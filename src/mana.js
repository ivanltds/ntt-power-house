// Base real do Maná (planilha radar_mvp_mana.xlsx, aba "data", entregue pelo IBISA).
// A importação SUBSTITUI a base do ambiente (dados simulados ou importação anterior): monta um banco novo ao lado,
// indexa e só então troca os arquivos. A planilha não é guardada: só o banco e o índice derivados, em DATA_DIR.
// Regras de uso do IBISA que este módulo atende:
//   - nada vai para o git nem para a imagem: tudo fica em DATA_DIR (na Azure, o /home do App Service);
//   - e-mails, telefones e documentos que aparecem nos textos livres são mascarados antes de gravar;
//   - valores e margens ficam só nas colunas do projeto (mesma regra de "ver valores" do resto do Radar);
//   - "apagar" remove o banco, o índice e o marcador ao fim do MVP (o Radar volta aos dados simulados).
// Uso (linha de comando, no servidor):
//   node src/mana.js importar <arquivo.xlsx>
//   node src/mana.js apagar

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { readZip } from './extract/zip.js';
import { decodeEntities } from './extract/formats.js';
import { Repo } from './db/repo.js';
import { buildIndex, trechoRows } from './ingest.js';
import { maskSensitive, somar } from './sensitive.js';
import { normalize } from './text.js';
import { SEGMENTS, TECHNOLOGIES, SERVICES } from './lexicon.js';
import { SEED_DIR, DATA_DIR, DB_PATH, STORE_PATH } from './config.js';
import * as TX from './taxonomia-mana.js';

export const MARCADOR_PATH = path.join(DATA_DIR, 'base.json');
export const MAX_PLANILHA_BYTES = 80 * 1024 * 1024;
export const ABA = 'data';
export const COLUNAS = ['proposal_id', 'account_id', 'razao_social', 'cnpj_id_fiscal', 'nome_da_proposta', 'descricao_proposta', 'status', 'stage', 'owner',
  'area_owner', 'data_de_criacao', 'fechamento_previsto', 'moeda', 'valor_total', 'margem_praticada', 'source_system', 'ultima_atualizacao', 'inicio_previsto',
  'fim_previsto', 'inicio_real', 'fim_real', 'desconto', 'stack_tecnologias', 'fechamento_real', 'motivo_perda_cancelamento'];
// Sem estas, a linha não vira projeto.
const OBRIGATORIAS = ['proposal_id', 'nome_da_proposta', 'status'];

// "status" do Maná (derivado do stage pelo IBISA) -> status da proposta no Radar.
export const STATUS_MANA = { ganha: 'Vendida', perdida: 'Perdida', cancelada: 'Cancelada', 'no bid': 'No Bid', 'em andamento': 'Em negociação' };
const MOEDA_REAL = /^(brl|r\$|real|reais)?$/i;

// Marcador da base ativa: lido pela tela (rótulo), pelo provedor de IA e pela hospedagem de imagens.
export function baseAtiva(dir = DATA_DIR) {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, 'base.json'), 'utf8'));
  } catch {
    return null;
  }
}
export const baseReal = (dir) => baseAtiva(dir)?.fonte === 'mana';

// ---------- Leitura da planilha (XLSX, só com módulos nativos) ----------

const col = (ref) => [...ref.replace(/\d+/g, '')].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
const textos = (xml) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => decodeEntities(m[1])).join('');

// Devolve { cabecalho, linhas } da aba pedida (ou da primeira), respeitando células vazias omitidas no XML.
export function lerPlanilha(buffer, aba = ABA) {
  let entries;
  try {
    entries = readZip(buffer);
  } catch {
    throw new Error('O arquivo não é uma planilha .xlsx válida.');
  }
  if (!entries.has('xl/workbook.xml')) throw new Error('O arquivo não é uma planilha .xlsx válida.');
  const wb = entries.get('xl/workbook.xml')().toString('utf8');
  const rels = entries.get('xl/_rels/workbook.xml.rels')?.().toString('utf8') ?? '';
  const alvo = new Map([...rels.matchAll(/<Relationship [^>]*?Id="([^"]+)"[^>]*?Target="([^"]+)"/g)].map((m) => [m[1], m[2]]));
  for (const m of rels.matchAll(/<Relationship [^>]*?Target="([^"]+)"[^>]*?Id="([^"]+)"/g)) alvo.set(m[2], m[1]);
  const abas = [...wb.matchAll(/<sheet [^>]*?name="([^"]+)"[^>]*?r:id="([^"]+)"/g)].map((m) => ({ nome: decodeEntities(m[1]), rid: m[2] }));
  const escolhida = abas.find((a) => a.nome.trim().toLowerCase() === aba) ?? abas[0];
  if (!escolhida) throw new Error('A planilha não tem abas.');
  const destino = (alvo.get(escolhida.rid) ?? 'worksheets/sheet1.xml').replace(/^\/?(xl\/)?/, '');
  const arquivo = `xl/${destino}`;
  if (!entries.has(arquivo)) throw new Error(`Aba "${escolhida.nome}" não encontrada no arquivo.`);

  const shared = (entries.get('xl/sharedStrings.xml')?.().toString('utf8') ?? '').split(/<\/si>/).slice(0, -1).map(textos);
  const xml = entries.get(arquivo)().toString('utf8');
  const linhas = [];
  for (const r of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const linha = [];
    let pos = 0;
    for (const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = c[1].match(/\br="([A-Z]+)\d+"/)?.[1];
      const i = ref ? col(ref) : pos;
      pos = i + 1;
      const inner = c[2] ?? '';
      const tipo = c[1].match(/\bt="([^"]+)"/)?.[1];
      let v;
      if (tipo === 's') v = shared[Number(inner.match(/<v>(\d+)<\/v>/)?.[1])] ?? '';
      else if (tipo === 'inlineStr') v = textos(inner);
      else v = decodeEntities(inner.match(/<v>([^<]*)<\/v>/)?.[1] ?? '');
      linha[i] = v;
    }
    if (linha.some((v) => String(v ?? '').trim())) linhas.push(Array.from(linha, (v) => (v == null ? '' : String(v))));
  }
  const [cabecalho = [], ...dados] = linhas;
  return { aba: escolhida.nome, cabecalho: cabecalho.map((h) => h.trim().toLowerCase()), linhas: dados };
}

// ---------- Conversão de cada linha ----------

// Datas: número serial do Excel, ISO (2025-03-10) ou brasileiro (10/03/2025).
export function data(v) {
  const s = String(v ?? '').trim();
  if (!s) return null;
  if (/^\d+(\.\d+)?$/.test(s)) {
    const n = Number(s);
    if (n < 20000 || n > 80000) return null;
    return new Date(Math.round((n - 25569) * 86400000)).toISOString().slice(0, 10);
  }
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return null;
}

// Números: "1234.5", "1.234,50", "R$ 1.234,50", "23%".
export function numero(v) {
  let s = String(v ?? '').trim().replace(/[^\d,.-]/g, '');
  if (!s || s === '-') return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

// Margem: 0,23 ou 23 (%) -> 0,23. Fora de -100%..100% é descartada (o banco não aceita).
export function margem(v) {
  const n = numero(v);
  if (n == null) return null;
  const f = Math.abs(n) > 1 ? n / 100 : n;
  return f >= -1 && f <= 1 ? Math.round(f * 10000) / 10000 : null;
}

function meses(ini, fim) {
  if (!ini || !fim) return null;
  const d = (new Date(fim) - new Date(ini)) / (30.44 * 86400000);
  return d > 0 ? Math.round(d * 10) / 10 : null;
}

// Texto normalizado entre espaços, sem a pontuação que gruda no fim das palavras ("banco." -> "banco").
const comoPalavras = (texto) => ` ${normalize(texto).replace(/[.]+(?=\s|$)/g, ' ')} `;

function termos(texto, dicionario) {
  const norm = comoPalavras(texto);
  return Object.entries(dicionario).filter(([, ts]) => ts.some((t) => norm.includes(` ${t} `))).map(([canonico]) => canonico);
}

// Pistas de segmento de um texto: { segmento: pontos } (cada palavra encontrada vale `peso`).
function pistasDoTexto(texto, peso, pistas = {}) {
  const norm = comoPalavras(texto);
  for (const [nome, ts] of Object.entries(TX.SEGMENTOS)) {
    const n = ts.filter((t) => norm.includes(` ${t} `)).length;
    if (n) pistas[nome] = (pistas[nome] ?? 0) + n * peso;
  }
  return pistas;
}
const vencedor = (pistas) => Object.entries(pistas).sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))[0]?.[0] ?? null;

// Campos com vários valores numa célula ("Fulano / Ciclano", "Data; Cloud").
// Nomes que levam barra no próprio nome (S/4HANA, CI/CD, S/A...) não são cortados.
const COM_BARRA = /\b(n\/a|s\/4\s?hana|s\/4|r\/3|ci\/cd|i\/o|e\/s|ti\/ot|it\/ot|b2b\/b2c|a\/b|s\/a)\b/gi;
export function separar(valor, { virgula = true } = {}) {
  const protegido = [];
  const t = String(valor ?? '').replace(COM_BARRA, (m) => `\u0000${protegido.push(m) - 1}\u0000`);
  const sep = virgula ? /\s*(?:[\/;|\n\r•]|,(?!\d))\s*|\s+-\s+|\s+e\s+(?=[A-Z])/ : /\s*[\/;|\n\r•]\s*/;
  const vistos = new Set();
  return t.split(sep)
    .map((x) => x.replace(/\u0000(\d+)\u0000/g, (_, i) => protegido[i]).trim())
    .filter((x) => x && !/^(n\/?a|-+|tbd|na|nenhum[ao]?|null)$/i.test(x) && !vistos.has(x.toLowerCase()) && vistos.add(x.toLowerCase()));
}

// stack_tecnologias do Maná: códigos de oferta separados por "|" (vírgula e "&" fazem parte do rótulo). Sem repetição.
export function ofertas(valor) {
  const vistos = new Set();
  return String(valor ?? '').split(/\s*[|;\n\r]\s*/).map((x) => x.trim().replace(/\s+/g, ' '))
    .filter((x) => x && !/^(n\/?a|-+|tbd|null)$/i.test(x) && !vistos.has(x.toUpperCase()) && vistos.add(x.toUpperCase()));
}

// Nomes de pessoas depois de rótulos como "Client Manager:" nas descrições (o e-mail ao lado já sai pela máscara).
const acentos = (t) => t.replace(/a/g, '[aáàâã]').replace(/e/g, '[eéê]').replace(/i/g, '[ií]').replace(/o/g, '[oóôõ]').replace(/u/g, '[uú]').replace(/c(?![eéê\]])/g, '[cç]');
const ROTULOS_RE = TX.ROTULOS_DE_PESSOA.map(acentos).join('|');
const PESSOA_RE = new RegExp(`(\\b(?:${ROTULOS_RE})\\b[^:\\n]{0,40}:[ \\t]*)([^\\n;|:]{2,80}?)(?=[ \\t]*(?:$|\\n|;|\\||\\(|\\[|<|-|[\\w.+-]+@|\\b(?:${ROTULOS_RE})\\b))`, 'gim');
const ROTULO_INICIO = new RegExp(`^(?:${ROTULOS_RE})\\b`, 'i');
export function removerPessoas(texto) {
  let n = 0;
  const out = String(texto ?? '').replace(PESSOA_RE, (m, rotulo, nome) => {
    if (!/[A-Za-zÀ-ú]{2}/.test(nome) || /removid/.test(nome)) return m;
    n++;
    return `${rotulo}[nome removido]`;
  });
  return { texto: out, n };
}

// Título legível: o nome no Maná é "OPP-NNNNNN-ÁREA"; nesse caso usa a primeira frase útil da descrição.
const PREFIXO_GENERICO = /^(escopo( resumido)?|objetivo|descri[cç][aã]o|resumo|projeto)\s*[:\-–]\s*/i;
export function tituloLegivel(nome, descricao) {
  if (nome && !/^OPP-\d+/i.test(nome.trim())) return nome;
  const frases = String(descricao ?? '').split(/\n+|(?<=[.!?])\s+/).map((f) => f.replace(PREFIXO_GENERICO, '').replace(/\s+/g, ' ').trim());
  const boa = frases.find((f) => f.split(' ').length >= 3 && !/removid|^\W|:\s*$/.test(f) && !ROTULO_INICIO.test(f));
  if (!boa) return nome;
  const t = boa.replace(/[.;:,]+$/, '');
  return t.length <= 90 ? t : `${t.slice(0, 88).replace(/\s+\S*$/, '')}…`;
}

const rotuloArea = (a) => TX.AREAS[a.toUpperCase()] ?? a;
const etapa = (s) => TX.ETAPAS[s.toLowerCase()] ?? s;
const motivoLegivel = (m) => TX.MOTIVOS[m.toLowerCase()] ?? m;

export const idProjeto = (proposalId) => `MANA-${String(proposalId).trim().replace(/[^\w.-]/g, '_')}`;

// Uma linha da aba "data" -> { projeto, documento, achados, pistas, conta, definirSegmento } ou { erro }.
export function converterLinha(r) {
  for (const c of OBRIGATORIAS) if (!String(r[c] ?? '').trim()) return { erro: `sem ${c}` };
  const achados = [];
  const limpo = (v) => {
    const t = String(v ?? '').trim();
    if (!t) return '';
    const m = maskSensitive(t);
    achados.push(...m.achados);
    return m.texto;
  };
  const statusOrigem = String(r.status).trim();
  const status = STATUS_MANA[statusOrigem.toLowerCase()];
  if (!status) return { erro: `status desconhecido "${statusOrigem}"` };

  const id = idProjeto(r.proposal_id);
  const codigo = limpo(r.nome_da_proposta).slice(0, 300);
  const conta = String(r.account_id ?? '').trim() || null;
  const cliente = limpo(r.razao_social) || `Conta ${conta ?? 'sem identificação'}`;
  const semPessoas = removerPessoas(r.descricao_proposta);
  if (semPessoas.n) achados.push({ tipo: 'nome de pessoa', quantidade: semPessoas.n });
  // "xx" é o marcador de "a preencher" do Maná ("alocação de xx profissionais").
  const descricao = limpo(semPessoas.texto).replace(/\bxx\b/gi, '…');
  const titulo = tituloLegivel(codigo, descricao);
  const codigos = ofertas(limpo(r.stack_tecnologias));
  const donos = separar(limpo(r.owner), { virgula: false });
  // area_owner: a barra é hierarquia ("SOLUTIONS/LAUNCH"); a área do projeto é o primeiro nível.
  const niveis = separar(limpo(r.area_owner), { virgula: false });
  const motivoOrigem = limpo(r.motivo_perda_cancelamento);
  const motivo = motivoOrigem && motivoLegivel(motivoOrigem);
  const stage = limpo(r.stage);
  const moeda = String(r.moeda ?? '').trim();
  const valorBruto = numero(r.valor_total);
  // Valores em outra moeda ficam fora das somas em R$ (não há câmbio na base).
  const valor = valorBruto != null && valorBruto >= 0 && MOEDA_REAL.test(moeda) ? valorBruto : null;
  const datas = {
    criacao: data(r.data_de_criacao), fechamentoPrevisto: data(r.fechamento_previsto), fechamentoReal: data(r.fechamento_real),
    inicioPrevisto: data(r.inicio_previsto), fimPrevisto: data(r.fim_previsto), inicioReal: data(r.inicio_real), fimReal: data(r.fim_real),
    atualizacao: data(r.ultima_atualizacao),
  };
  const texto = `${titulo} ${descricao}`;
  const doCodigo = (indice, lista) => [...new Set(lista.flatMap((c) => indice.get(c.toUpperCase()) ?? []))];
  const comArea = [...codigos, ...niveis];
  const tecnologias = [...new Set([...doCodigo(TX.OFERTA_PRODUTOS, codigos), ...termos(texto, TECHNOLOGIES)])];
  const servicos = [...new Set([...doCodigo(TX.OFERTA_SERVICOS, comArea), ...termos(texto, SERVICES)])];
  // Pistas de segmento desta proposta (somadas por conta na importação).
  const pistas = pistasDoTexto(cliente, TX.PESOS.razao_social);
  for (const s of doCodigo(TX.CODIGO_INDUSTRIA, comArea)) pistas[s] = (pistas[s] ?? 0) + TX.PESOS.industria;
  pistasDoTexto(descricao, TX.PESOS.descricao, pistas);

  const projeto = {
    id, cliente, titulo: titulo || `Proposta ${r.proposal_id}`, segmento: vencedor(pistas), area: niveis[0] ? rotuloArea(niveis[0]) : null, dono: donos.join(', ') || null,
    status_proposta: status, confidencialidade: 'interna',
    prazo_meses: meses(datas.inicioReal ?? datas.inicioPrevisto, datas.fimReal ?? datas.fimPrevisto),
    valor, margem: margem(r.margem_praticada),
    data_referencia: datas.fechamentoReal ?? datas.fechamentoPrevisto ?? datas.criacao,
    descricao: descricao || null, objetivo: null, link_sharepoint: null, tecnologias, servicos,
  };

  // Ficha pesquisável. Sem valores nem margens: esses ficam nas colunas do projeto, que respeitam "ver valores".
  const br = (d) => (d ? d.split('-').reverse().join('/') : null);
  let origemSegmento = 'inferido';
  const documento = {
    id: `${id}#ficha`, projeto_id: id, titulo: projeto.titulo, tipo_documental: 'registro_mana', status_documento: statusOrigem, nivel_confianca: 3,
    confidencialidade: 'interna', arquivo: `mana/${id}`, formato: 'xlsx', tamanho_bytes: 0, idioma: 'pt',
    data_conteudo: datas.atualizacao ?? datas.criacao, resumo: (descricao || projeto.titulo).slice(0, 400), palavras_chave: [],
    contem_pii: achados.length > 0, texto: '', origem: 'mana', link_origem: String(r.source_system ?? '').trim() || null,
  };
  const montar = () => {
    const seg = projeto.segmento;
    documento.texto = [
      `# ${projeto.titulo}`,
      [`**Proposta no Maná:** ${codigo}`, `**Cliente:** ${cliente}`, seg && `**Segmento (${origemSegmento}):** ${seg}`,
        `**Status:** ${statusOrigem}${stage && normalize(etapa(stage)) !== normalize(statusOrigem) ? ` (etapa: ${etapa(stage)})` : ''}`].filter(Boolean).join('\n'),
      [projeto.dono && `**Responsável comercial:** ${projeto.dono}`, niveis.length && `**Área:** ${niveis.map(rotuloArea).join(' / ')}`].filter(Boolean).join('\n'),
      [
        datas.criacao && `Criada em ${br(datas.criacao)}`,
        datas.fechamentoReal ? `fechada em ${br(datas.fechamentoReal)}` : datas.fechamentoPrevisto && `fechamento previsto para ${br(datas.fechamentoPrevisto)}`,
        datas.inicioPrevisto && datas.fimPrevisto && `execução prevista de ${br(datas.inicioPrevisto)} a ${br(datas.fimPrevisto)}`,
      ].filter(Boolean).join('; '),
      descricao && `## Descrição\n${descricao}`,
      codigos.length && `## Ofertas (Maná)\n${codigos.join(' · ')}`,
      (servicos.length || tecnologias.length) && [servicos.length && `**Serviços:** ${servicos.join(', ')}`, tecnologias.length && `**Tecnologias:** ${tecnologias.join(', ')}`].filter(Boolean).join('\n'),
      // Mesmo formato que a skill "por que perdemos" lê (src/skills/perdas.js).
      motivo && `## Motivo ${status === 'Cancelada' ? 'do cancelamento' : status === 'No Bid' ? 'de não participar (No Bid)' : 'da perda'}\nMotivo principal registrado: ${motivo}`,
    ].filter(Boolean).join('\n\n');
    documento.tamanho_bytes = Buffer.byteLength(documento.texto);
  };
  montar();
  const definirSegmento = (seg, origem = 'inferido') => {
    if (seg === projeto.segmento && origem === origemSegmento) return;
    projeto.segmento = seg ?? null;
    origemSegmento = origem;
    montar();
  };
  const multiplos = { owner: donos.length > 1, area_owner: niveis.length > 1 };
  return { projeto, documento, achados, codigos, pistas, conta, multiplos, definirSegmento };
}

const contarPor = (lista, chave) => Object.fromEntries([...lista.reduce((m, x) => m.set(chave(x), (m.get(chave(x)) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1]));

function codigosNaoMapeados(convertidas, limite = 40) {
  const conta = new Map();
  for (const c of convertidas) for (const t of c.codigos) if (!TX.codigoConhecido(t.toUpperCase())) conta.set(t, (conta.get(t) ?? 0) + 1);
  return [...conta].sort((a, b) => b[1] - a[1]).slice(0, limite).map(([termo, n]) => ({ termo, n }));
}

// Segmento por conta: lista curada pelo gestor (conta -> segmento) ou a soma das pistas de todas as propostas da conta.
// Propostas sem account_id ficam com o segmento das próprias pistas.
export function segmentarPorConta(convertidas, curados = {}) {
  const porConta = new Map();
  for (const c of convertidas) {
    if (!c.conta) continue;
    const g = porConta.get(c.conta) ?? { cliente: c.projeto.cliente, pistas: {}, n: 0 };
    for (const [s, p] of Object.entries(c.pistas)) g.pistas[s] = (g.pistas[s] ?? 0) + p;
    g.n++;
    porConta.set(c.conta, g);
  }
  const contas = [];
  for (const [conta, g] of porConta) {
    const curado = curados[conta];
    g.segmento = curado || vencedor(g.pistas);
    g.origem = curado ? 'curado' : g.segmento ? 'inferido' : 'sem pistas';
    contas.push({ account_id: conta, cliente: g.cliente, propostas: g.n, segmento: g.segmento ?? '', origem: g.origem });
  }
  for (const c of convertidas) {
    const g = c.conta && porConta.get(c.conta);
    if (g) c.definirSegmento(g.segmento, g.origem === 'curado' ? 'curado' : 'inferido');
  }
  return contas.sort((a, b) => b.propostas - a.propostas);
}

// Lista conta -> segmento (CSV "account_id;segmento", com ou sem cabeçalho; vírgula ou tab também servem).
// Aceita o próprio CSV baixado do Radar (account_id;cliente;propostas;origem;segmento): vale a última coluna.
export function lerSegmentosCsv(texto) {
  const validos = new Map(Object.keys(SEGMENTS).map((s) => [normalize(s), s]));
  const mapa = {};
  const desconhecidos = new Map();
  for (const linha of String(texto ?? '').replace(/^﻿/, '').split(/\r?\n/)) {
    const campos = linha.split(/[;\t]/).length > 1 ? linha.split(/[;\t]/) : linha.split(',');
    const [conta, ...resto] = campos.map((x) => x.trim().replace(/^"|"$/g, ''));
    const seg = resto.at(-1);
    if (!conta || !seg || /^account/i.test(conta)) continue;
    const canonico = validos.get(normalize(seg));
    if (canonico) mapa[conta] = canonico;
    else desconhecidos.set(seg, (desconhecidos.get(seg) ?? 0) + 1);
  }
  return { mapa, desconhecidos: Object.fromEntries(desconhecidos) };
}

export function lerCurados(dir = DATA_DIR) {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, 'segmentos-por-conta.json'), 'utf8'));
  } catch {
    return {};
  }
}
export function gravarCurados(mapa, dir = DATA_DIR) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'segmentos-por-conta.json'), JSON.stringify(mapa, null, 1));
}
// Contas da última importação, para o gestor revisar o segmento. Tem nomes de clientes: só para quem importa a base.
export function contasCsv(dir = DATA_DIR) {
  let contas;
  try {
    contas = JSON.parse(fs.readFileSync(path.join(dir, 'contas-mana.json'), 'utf8'));
  } catch {
    return null;
  }
  const q = (v) => (/[;"\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  return `﻿account_id;cliente;propostas;origem;segmento\n${contas.map((c) => [c.account_id, c.cliente, c.propostas, c.origem, c.segmento].map(q).join(';')).join('\n')}\n`;
}

// ---------- Importação ----------

function trocar(de, para) {
  for (const s of ['', '-wal', '-shm', '-journal']) fs.rmSync(`${para}${s}`, { force: true });
  fs.renameSync(de, para);
}

// Lê a planilha, monta banco e índice novos em arquivos temporários e só então troca pelos atuais.
// Documentos enviados por usuários para projetos do Maná sobrevivem a uma reimportação.
export function importarMana(buffer, { nomeArquivo = 'radar_mvp_mana.xlsx', usuario = null, dbPath = DB_PATH, storePath = STORE_PATH, dir = DATA_DIR, aoTrocar = null, curados = null } = {}) {
  const t0 = Date.now();
  const { aba, cabecalho, linhas } = lerPlanilha(buffer);
  const faltando = OBRIGATORIAS.filter((c) => !cabecalho.includes(c));
  if (faltando.length) throw new Error(`A aba "${aba}" não tem as colunas obrigatórias: ${faltando.join(', ')}.`);
  const ignoradas = cabecalho.filter((c) => c && !COLUNAS.includes(c));

  const convertidas = [];
  const rejeitadas = new Map();
  const posicao = new Map();
  let repetidas = 0;
  linhas.forEach((l) => {
    const r = Object.fromEntries(cabecalho.map((c, i) => [c, l[i] ?? '']));
    const c = converterLinha(r);
    if (c.erro) { rejeitadas.set(c.erro, (rejeitadas.get(c.erro) ?? 0) + 1); return; }
    // proposal_id repetido: fica a linha com a última atualização mais recente.
    if (posicao.has(c.projeto.id)) {
      repetidas++;
      const i = posicao.get(c.projeto.id);
      if ((c.documento.data_conteudo ?? '') >= (convertidas[i].documento.data_conteudo ?? '')) convertidas[i] = c;
      return;
    }
    posicao.set(c.projeto.id, convertidas.length);
    convertidas.push(c);
  });
  if (!convertidas.length) throw new Error('Nenhuma linha válida na planilha.');
  const listaCurada = curados ?? lerCurados(dir);
  const contas = segmentarPorConta(convertidas, listaCurada);

  const anterior = baseAtiva(dir);
  const dbNovo = `${dbPath}.novo`;
  const storeNovo = `${storePath}.novo`;
  for (const f of [dbNovo, `${dbNovo}-wal`, `${dbNovo}-shm`, `${dbNovo}-journal`, storeNovo]) fs.rmSync(f, { force: true });
  const repo = new Repo(dbNovo);
  let preservados = 0;
  let indice;
  try {
    const users = JSON.parse(fs.readFileSync(path.join(SEED_DIR, 'usuarios.json'), 'utf8'));
    repo.tx(() => {
      for (const n of Object.keys(SEGMENTS)) repo.termId('segmento', n);
      for (const n of Object.keys(TECHNOLOGIES)) repo.termId('tecnologia', n);
      for (const n of Object.keys(SERVICES)) repo.termId('servico', n);
      for (const u of users) repo.upsertUser(u);
      for (const { projeto, documento } of convertidas) {
        repo.insertProject(projeto, { origem: 'mana' });
        repo.insertDocument(documento, { trechos: trechoRows(documento.texto) });
      }
    });
    // Reimportação: traz os documentos enviados por usuários aos projetos do Maná que continuam na planilha.
    if (anterior?.fonte === 'mana' && fs.existsSync(dbPath)) {
      repo.db.exec(`ATTACH DATABASE '${dbPath.replace(/'/g, "''")}' AS antigo`);
      try {
        repo.tx(() => {
          const r = repo.db.prepare(`INSERT OR IGNORE INTO documento SELECT * FROM antigo.documento d
            WHERE d.origem <> 'mana' AND d.projeto_id IN (SELECT id FROM projeto)`).run();
          preservados = Number(r.changes);
          repo.db.exec(`INSERT OR IGNORE INTO trecho (id, documento_id, ordem, texto, contem_valores)
              SELECT t.id, t.documento_id, t.ordem, t.texto, t.contem_valores FROM antigo.trecho t WHERE t.documento_id IN (SELECT id FROM documento WHERE origem <> 'mana');
            INSERT INTO documento_entidade (documento_id, tipo, valor, valor_normalizado, trecho, confianca, metodo)
              SELECT e.documento_id, e.tipo, e.valor, e.valor_normalizado, e.trecho, e.confianca, e.metodo FROM antigo.documento_entidade e
              WHERE e.documento_id IN (SELECT id FROM documento WHERE origem <> 'mana');`);
        });
      } finally {
        repo.db.exec('DETACH DATABASE antigo');
      }
    }
    indice = buildIndex(repo, storeNovo);
  } finally {
    repo.close();
  }

  // Troca: quem segura o banco aberto (o servidor) fecha antes e reabre depois.
  aoTrocar?.('fechar');
  trocar(dbNovo, dbPath);
  fs.mkdirSync(path.dirname(storePath), { recursive: true });
  trocar(storeNovo, storePath);
  const resumo = {
    fonte: 'mana', arquivo: path.basename(nomeArquivo), aba, importado_em: new Date().toISOString(), importado_por: usuario,
    linhas: linhas.length, projetos: convertidas.length, repetidas, rejeitadas: Object.fromEntries(rejeitadas), colunas_ignoradas: ignoradas,
    sem_valor_em_reais: convertidas.filter((c) => c.projeto.valor == null).length,
    sem_segmento: convertidas.filter((c) => !c.projeto.segmento).length,
    segmentos: contarPor(convertidas, (c) => c.projeto.segmento ?? 'sem segmento'),
    contas: { total: contas.length, curadas: contas.filter((c) => c.origem === 'curado').length, inferidas: contas.filter((c) => c.origem === 'inferido').length,
      sem_pistas: contas.filter((c) => c.origem === 'sem pistas').length },
    servicos: contarPor(convertidas.flatMap((c) => c.projeto.servicos.map((s) => ({ s }))), (x) => x.s),
    // Células com vários valores (separados por barra, ponto e vírgula...): quantas linhas, por coluna.
    multivalorados: Object.fromEntries(['owner', 'area_owner'].map((k) => [k, convertidas.filter((c) => c.multiplos[k]).length])),
    // Códigos de oferta (stack_tecnologias) que a taxonomia ainda não traduz (src/taxonomia-mana.js).
    ofertas_nao_mapeadas: codigosNaoMapeados(convertidas),
    mascarados: somar(convertidas.flatMap((c) => c.achados)), documentos_preservados: preservados,
    status: Object.fromEntries(Object.entries(convertidas.reduce((m, c) => ({ ...m, [c.projeto.status_proposta]: (m[c.projeto.status_proposta] ?? 0) + 1 }), {}))),
    trechos: indice.chunks, segundos: Math.round((Date.now() - t0) / 100) / 10,
  };
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'base.json'), JSON.stringify(resumo, null, 1));
  // Contas com o segmento atribuído (tem nomes de clientes: fica só em DATA_DIR, para o gestor revisar).
  fs.writeFileSync(path.join(dir, 'contas-mana.json'), JSON.stringify(contas));
  aoTrocar?.('abrir');
  return resumo;
}

// Fim do MVP: apaga banco, índice e marcador. Na próxima partida o Radar volta aos dados simulados.
export function apagarMana({ dbPath = DB_PATH, storePath = STORE_PATH, dir = DATA_DIR } = {}) {
  const arquivos = [dbPath, `${dbPath}-wal`, `${dbPath}-shm`, `${dbPath}-journal`, `${dbPath}.novo`, storePath, `${storePath}.novo`, path.join(dir, 'base.json'),
    path.join(dir, 'contas-mana.json'), path.join(dir, 'segmentos-por-conta.json')];
  const apagados = arquivos.filter((f) => fs.existsSync(f));
  for (const f of apagados) fs.rmSync(f, { force: true });
  return apagados;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [cmd, arq] = process.argv.slice(2);
  if (cmd === 'importar' && arq) {
    const r = importarMana(fs.readFileSync(arq), { nomeArquivo: arq, usuario: 'linha de comando' });
    console.log(JSON.stringify(r, null, 1));
    console.log('Reinicie o servidor para ele carregar a base nova.');
  } else if (cmd === 'apagar') {
    const r = apagarMana();
    console.log(r.length ? `Apagados:\n${r.join('\n')}` : 'Nada a apagar.');
    console.log('Reinicie o servidor: ele monta de novo a base de dados simulados.');
  } else {
    console.log('Uso: node src/mana.js importar <arquivo.xlsx> | node src/mana.js apagar');
    process.exitCode = 1;
  }
}
