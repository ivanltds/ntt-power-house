// Base real do Maná: leitura da planilha, conversão, substituição da base, reimportação e exclusão.
// Usa só a planilha FALSA de scripts/mana-falsa.js (nenhum dado real nos testes).
import './setup.js';
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ingest, ROOT, STORE_PATH, relatedProjects, documentVectors, LIMITE_COMPARACAO_TOTAL } from '../src/ingest.js';
import { DB_PATH, DATA_DIR } from '../src/config.js';
import { Repo } from '../src/db/repo.js';
import { RadarEngine } from '../src/search.js';
import { HashingEmbedder } from '../src/embedder.js';
import { lerPlanilha, converterLinha, importarMana, apagarMana, baseAtiva, data, numero, margem, separar, ofertas, removerPessoas, tituloLegivel, segmentarPorConta, lerSegmentosCsv, contasCsv, COLUNAS } from '../src/mana.js';
import { sugerirMotivos } from '../src/motivos.js';
import { planilha, linhasFalsas } from '../scripts/mana-falsa.js';
import { createLLM } from '../src/deepseek.js';

before(() => {
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'generate-corpus.js')]);
  ingest({ reset: true });
});

const linha = (extra = {}) => ({ ...linhasFalsas(1)[0], ...extra });

test('planilha: escolhe a aba "data" e respeita células vazias omitidas', () => {
  const l = linha({ cnpj_id_fiscal: '', descricao_proposta: 'Texto com "aspas" & <tags>' });
  const r = lerPlanilha(planilha([l]));
  assert.equal(r.aba, 'data');
  assert.deepEqual(r.cabecalho, COLUNAS);
  const obj = Object.fromEntries(r.cabecalho.map((c, i) => [c, r.linhas[0][i]]));
  assert.equal(obj.cnpj_id_fiscal, '');
  assert.equal(obj.nome_da_proposta, l.nome_da_proposta);
  assert.equal(obj.descricao_proposta, 'Texto com "aspas" & <tags>');
  assert.throws(() => lerPlanilha(Buffer.from('não é xlsx')), /xlsx válida/);
});

test('conversão: datas, números e margem em formatos diferentes', () => {
  assert.equal(data(45292), '2024-01-01');
  assert.equal(data('2025-03-10T00:00:00'), '2025-03-10');
  assert.equal(data('5/3/2025'), '2025-03-05');
  assert.equal(data('lixo'), null);
  assert.equal(numero('R$ 1.234,50'), 1234.5);
  assert.equal(numero('1234.5'), 1234.5);
  assert.equal(margem('23%'), 0.23);
  assert.equal(margem(0.18), 0.18);
  assert.equal(margem(250), null);
});

test('conversão: status do Maná, moeda, mascaramento e ficha sem valores', () => {
  const ganha = converterLinha(linha({ status: 'Ganha', moeda: 'BRL', valor_total: 1000000, margem_praticada: 0.25 }));
  assert.equal(ganha.projeto.status_proposta, 'Vendida');
  assert.equal(ganha.projeto.valor, 1000000);
  assert.equal(ganha.projeto.margem, 0.25);
  assert.equal(converterLinha(linha({ status: 'Em andamento' })).projeto.status_proposta, 'Em negociação');
  assert.equal(converterLinha(linha({ status: 'No Bid' })).projeto.status_proposta, 'No Bid');
  assert.match(converterLinha(linha({ status: 'Talvez' })).erro, /status desconhecido/);
  assert.match(converterLinha(linha({ proposal_id: '' })).erro, /sem proposal_id/);
  // Outra moeda: sem câmbio, o valor fica fora das somas em R$.
  assert.equal(converterLinha(linha({ moeda: 'USD', valor_total: 50000 })).projeto.valor, null);
  const c = converterLinha(linha({ status: 'Perdida', descricao_proposta: 'Falar com ana.teste@exemplo.com ou (11) 98765-4321.', motivo_perda_cancelamento: 'Preço', valor_total: 777777 }));
  assert.match(c.projeto.descricao, /\[e-mail removido\].*\[telefone removido\]/);
  assert.doesNotMatch(c.documento.texto, /exemplo\.com|98765/);
  assert.match(c.documento.texto, /## Motivo da perda\nMotivo principal registrado: Preço/);
  assert.doesNotMatch(c.documento.texto, /777/, 'valor não vai para o texto pesquisável');
  assert.equal(c.documento.contem_pii, true);
});

test('valores múltiplos na célula: barra, ponto e vírgula, barra vertical; S/4HANA, CI/CD, S/A e N/A inteiros', () => {
  assert.deepEqual(separar('Azure/Databricks'), ['Azure', 'Databricks']);
  assert.deepEqual(separar('SAP S/4HANA / Power BI'), ['SAP S/4HANA', 'Power BI']);
  assert.deepEqual(separar('Kafka; Python | AWS'), ['Kafka', 'Python', 'AWS']);
  assert.deepEqual(separar('CI/CD, Kubernetes'), ['CI/CD', 'Kubernetes']);
  assert.deepEqual(separar('Azure / N/A / azure'), ['Azure']);
  assert.deepEqual(separar('Empresa X S/A', { virgula: false }), ['Empresa X S/A']);
  assert.deepEqual(separar('Silva, Ana / Souza, Bia', { virgula: false }), ['Silva, Ana', 'Souza, Bia']);
  const c = converterLinha(linha({ owner: 'Ana Teste / Bruno Exemplo', area_owner: 'SOLUTIONS/LAUNCH', nome_da_proposta: 'Projeto neutro', descricao_proposta: 'Texto neutro.' }));
  assert.equal(c.projeto.dono, 'Ana Teste, Bruno Exemplo');
  assert.equal(c.projeto.area, 'SOLUTIONS', 'a barra em area_owner é hierarquia: vale o primeiro nível');
  assert.match(c.documento.texto, /\*\*Área:\*\* SOLUTIONS \/ LAUNCH/);
  assert.deepEqual(c.multiplos, { owner: true, area_owner: true });
});

test('stack_tecnologias do Maná: códigos de oferta separados por "|" viram serviços, produtos e pistas de segmento', () => {
  assert.deepEqual(ofertas('FINANCE, RISK & COMPLIANCE | S&O | s&o'), ['FINANCE, RISK & COMPLIANCE', 'S&O'], 'vírgula e & fazem parte do rótulo');
  const c = converterLinha(linha({ stack_tecnologias: 'CRM | CRM | SALESFORCE', area_owner: 'APPLICATIO SERV (AS)', razao_social: 'Empresa Neutra', nome_da_proposta: 'OPP-1-X', descricao_proposta: 'Texto neutro sem pistas.' }));
  assert.deepEqual(c.codigos, ['CRM', 'SALESFORCE']);
  assert.ok(c.projeto.servicos.includes('CRM') && c.projeto.servicos.includes('Desenvolvimento de Aplicações'));
  assert.deepEqual(c.projeto.tecnologias, ['Salesforce']);
  assert.equal(c.projeto.area, 'Application Services (AS)', 'nome de área cortado no Maná sai por extenso');
  assert.match(c.documento.texto, /## Ofertas \(Maná\)\nCRM · SALESFORCE/);
  const b = converterLinha(linha({ stack_tecnologias: 'BANKING FINANCIAL SERVICES | DA | DA', razao_social: 'Empresa Neutra', descricao_proposta: 'Texto neutro.' }));
  assert.equal(b.projeto.segmento, 'Serviços Financeiros', 'código de indústria é pista de segmento');
});

test('descrição: nomes depois de "Client Manager:" saem; título vem da descrição quando o nome é só o código', () => {
  const r = removerPessoas('Client Manager: Fulano de Tal fulano@x.com\nResponsável Técnico: Ciclano Silva; Governança Comercial Cliente: Maria (Diretoria)\nEscopo: migração de dados');
  assert.equal(r.n, 3);
  assert.doesNotMatch(r.texto, /Fulano|Ciclano|Maria/);
  assert.match(r.texto, /Escopo: migração de dados/);
  assert.equal(tituloLegivel('OPP-123456-BANKING', 'Client Manager: [nome removido]\nEscopo resumido: Sustentação do portal de crédito por 12 meses. Outra frase.'), 'Sustentação do portal de crédito por 12 meses');
  assert.equal(tituloLegivel('Nome bom da proposta', 'qualquer'), 'Nome bom da proposta');
  const c = converterLinha(linha({ nome_da_proposta: 'OPP-100001-DS&BA', descricao_proposta: 'Plataforma de dados para o varejo. Client Manager: Fulano Teste fulano.teste@exemplo.com' }));
  assert.equal(c.projeto.titulo, 'Plataforma de dados para o varejo');
  assert.match(c.documento.texto, /\*\*Proposta no Maná:\*\* OPP-100001-DS&BA/);
  assert.doesNotMatch(c.documento.texto, /Fulano|exemplo\.com/);
  assert.ok(c.achados.some((a) => a.tipo === 'nome de pessoa'));
});

test('motivos e datas do Maná: motivo em inglês vira o rótulo da skill de perdas; ano 2999 é "sem data"', () => {
  const mot = (m) => converterLinha(linha({ status: 'Perdida', motivo_perda_cancelamento: m })).documento.texto.match(/Motivo principal registrado: (.+)/)[1];
  assert.equal(mot('Commercial Proposal'), 'Proposta comercial (preço e condições)');
  assert.equal(mot('Techinical Solution'), 'Solução técnica (capacidade técnica)');
  assert.equal(mot('Others'), 'Outros (não especificado)');
  assert.deepEqual(sugerirMotivos('Proposta comercial (preço e condições)').map((m) => m.motivo)[0], 'comercial');
  assert.deepEqual(sugerirMotivos('Outros (não especificado)').map((m) => m.motivo), ['outros']);
  assert.equal(data(401768), null);
});

test('segmento por conta: soma as pistas das propostas da conta; a lista curada pelo gestor manda', () => {
  const base = { stack_tecnologias: 'MAPPS | MAPPS | MAPPS', area_owner: 'TECHNOLOGY', descricao_proposta: 'Texto neutro.' };
  const cs = [
    converterLinha(linha({ ...base, proposal_id: 'A1', account_id: 1, razao_social: 'Grupo Neutro', descricao_proposta: 'Sistema para as agências do banco.' })),
    converterLinha(linha({ ...base, proposal_id: 'A2', account_id: 1, razao_social: 'Grupo Neutro' })),
    converterLinha(linha({ ...base, proposal_id: 'B1', account_id: 2, razao_social: 'Outro Grupo' })),
  ];
  assert.equal(cs[1].projeto.segmento, null);
  const contas = segmentarPorConta(cs, { 2: 'Varejo' });
  assert.equal(cs[1].projeto.segmento, 'Serviços Financeiros', 'herda da conta');
  assert.equal(cs[2].projeto.segmento, 'Varejo');
  assert.match(cs[2].documento.texto, /\*\*Segmento \(curado\):\*\* Varejo/);
  assert.deepEqual(contas.map((c) => c.origem).sort(), ['curado', 'inferido']);
  const csv = lerSegmentosCsv('account_id;cliente;propostas;origem;segmento\n1;X;3;inferido;serviços financeiros\n2;Y;1;inferido;Mineração lunar\n3,Saúde');
  assert.deepEqual(csv.mapa, { 1: 'Serviços Financeiros', 3: 'Saúde' });
  assert.deepEqual(csv.desconhecidos, { 'Mineração lunar': 1 });
});

test('importação: substitui os dados simulados, troca o banco e grava o marcador', () => {
  const antes = new Repo(DB_PATH);
  assert.ok(antes.get("SELECT count(*) AS n FROM projeto WHERE origem = 'seed'").n > 0);
  antes.close();
  const linhas = [...linhasFalsas(30), linha({ proposal_id: 'OPP-100003', ultima_atualizacao: 99999 }), linha({ status: 'Desconhecido', proposal_id: 'X' })];
  const fases = [];
  const r = importarMana(planilha(linhas), { nomeArquivo: 'teste.xlsx', aoTrocar: (f) => fases.push(f) });
  assert.deepEqual(fases, ['fechar', 'abrir']);
  assert.equal(r.linhas, 32);
  assert.equal(r.projetos, 30);
  assert.equal(r.repetidas, 1);
  assert.deepEqual(r.rejeitadas, { 'status desconhecido "Desconhecido"': 1 });
  assert.equal(baseAtiva().fonte, 'mana');
  assert.ok('area_owner' in r.multivalorados);
  assert.ok(Array.isArray(r.ofertas_nao_mapeadas) && r.ofertas_nao_mapeadas.some((o) => o.termo === 'MAPPS'), 'MAPPS ainda não tem tradução');
  assert.equal(r.contas.total, 12);
  assert.ok(r.segmentos['Serviços Financeiros'] > 0);
  assert.match(contasCsv(), /^﻿account_id;cliente;propostas;origem;segmento\n/);

  const repo = new Repo(DB_PATH);
  try {
    assert.equal(repo.get("SELECT count(*) AS n FROM projeto WHERE origem <> 'mana'").n, 0, 'nada da base simulada sobra');
    assert.equal(repo.get('SELECT count(*) AS n FROM projeto').n, 30);
    assert.equal(repo.get('SELECT count(*) AS n FROM historico_alteracao').n, 0, 'a carga não enche o registro de atividades');
  } finally {
    repo.close();
  }
  const engine = new RadarEngine({ storePath: STORE_PATH });
  const consultor = engine.user('u-consultor');
  const res = engine.tools.visible(consultor);
  assert.equal(res.itens.length, 30);
  engine.repo.close();
});

test('reimportação: mantém documentos enviados por usuários às propostas que continuam', () => {
  const repo = new Repo(DB_PATH);
  const pid = repo.get("SELECT id FROM projeto ORDER BY id LIMIT 1").id;
  repo.insertDocument({ id: 'DOC-UP-1', projeto_id: pid, titulo: 'Anexo', tipo_documental: 'outro', nivel_confianca: 3, confidencialidade: 'interna', arquivo: 'uploads/x.md', formato: 'md', texto: 'Texto enviado por um usuário sobre o projeto.', origem: 'upload' }, { trechos: [{ texto: 'Texto enviado por um usuário sobre o projeto.', contem_valores: false }] });
  repo.close();
  const r = importarMana(planilha(linhasFalsas(30)), {});
  assert.equal(r.documentos_preservados, 1);
  const depois = new Repo(DB_PATH);
  try {
    assert.equal(depois.get("SELECT projeto_id FROM documento WHERE id = 'DOC-UP-1'").projeto_id, pid);
    assert.equal(depois.get("SELECT count(*) AS n FROM trecho WHERE documento_id = 'DOC-UP-1'").n, 1);
  } finally {
    depois.close();
  }
});

test('base real: DeepSeek desligado; Azure OpenAI continua', () => {
  assert.equal(createLLM({ LLM_PROVIDER: 'deepseek', DEEPSEEK_API_KEY: 'x' }, { baseReal: true }).provider, 'mock');
  assert.equal(createLLM({ LLM_PROVIDER: 'deepseek', DEEPSEEK_API_KEY: 'x' }).provider, 'deepseek');
  assert.equal(createLLM({ AZURE_OPENAI_ENDPOINT: 'https://x.openai.azure.com', AZURE_OPENAI_DEPLOYMENT: 'd', AZURE_OPENAI_API_KEY: 'k' }, { baseReal: true }).provider, 'azure');
});

test('relacionados em base grande: pré-seleção acha os mesmos vizinhos óbvios', () => {
  const metas = Array.from({ length: LIMITE_COMPARACAO_TOTAL + 50 }, (_, i) => ({ id: `D${i}`, projeto_id: `P${i}`, cliente: `C${i % 40}`, titulo: `Projeto ${i}`, segmento: 'Varejo', tecnologias: [] }));
  const corpo = (i) => (i < 2 ? 'migracao sap s4hana financeiro controladoria fechamento contabil' : `tema ${i % 97} assunto ${i % 89} variado ${i}`);
  const docs = metas.map((meta, i) => ({ meta, body: corpo(i) }));
  const emb = new HashingEmbedder().fit(docs.map((d) => d.body));
  const { projectVectors } = documentVectors(emb, docs);
  const t0 = Date.now();
  const rel = relatedProjects(projectVectors);
  assert.ok(Date.now() - t0 < 20000);
  assert.equal(rel.find((r) => r.projeto_id === 'P0')?.relacionado_id, 'P1');
});

test('fim do MVP: apagar remove banco, índice e marcador', () => {
  const apagados = apagarMana();
  assert.ok(apagados.some((f) => f.endsWith('radar.db')));
  assert.equal(baseAtiva(), null);
  assert.equal(fs.existsSync(DB_PATH), false);
  assert.equal(fs.existsSync(path.join(DATA_DIR, 'base.json')), false);
});
