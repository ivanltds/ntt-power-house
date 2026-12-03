// V0.0.4: correções do roteiro de testes da V0.0.3 (tickets CR-001 a CR-021) junto com a base do Maná.
import './setup.js';
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ingest, ROOT, STORE_PATH } from '../src/ingest.js';
import { RadarEngine, trocaDeSegmento } from '../src/search.js';
import { MockLLM } from '../src/llm.js';
import { temaDaPergunta } from '../src/intents.js';
import { acaoComAnexo, resumirAnexos } from '../src/skills/anexo.js';
import { QualityStore, versaoAnterior } from '../src/qualidade.js';

let engine;
before(() => {
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'generate-corpus.js')]);
  ingest({ reset: true });
  engine = new RadarEngine({ storePath: STORE_PATH });
});

// Conversa de várias perguntas, com o histórico como o servidor monta.
async function conversa(e, userId, perguntas) {
  const turnos = [];
  const history = () => turnos.map((t) => ({
    pergunta: t.q, consulta: t.r.entendimento?.consulta ?? t.q, intencao: t.r.entendimento?.intencao, tipoResposta: t.r.tipoResposta ?? null,
    filtros: t.r.dados?.filtros ?? null, mostrados: [...t.r.resultados.map((x) => x.projeto_id), ...(t.r.dados?.itens ?? []).map((i) => i.projeto_id)],
  }));
  for (const q of perguntas) turnos.push({ q, r: await e.search(q, { userId, history: history() }) });
  return turnos.map((t) => t.r);
}

test('CR-019 / CR-001: contagem e consolidado respeitam o tema da pergunta', async () => {
  assert.equal(temaDaPergunta('quantos projetos de churn temos?'), 'churn');
  assert.equal(temaDaPergunta('faça um consolidado dos projetos de fraude em seguros'), 'fraude');
  assert.equal(temaDaPergunta('faça um consolidado de todos os projetos'), '');
  const r = await engine.search('quantos projetos de churn temos?', { userId: 'u-gestor' });
  assert.equal(r.tipoResposta, 'listagem');
  assert.equal(r.dados.filtros.texto, 'churn');
  const tela = engine.repo.searchProjects({ q: 'churn', modoTexto: 'todas', segmentos: [], status: [], tecnologias: [], servicos: [], tiposDocumento: [], cliente: '' }, engine.user('u-gestor'), { todos: true });
  assert.equal(r.dados.total, tela.total, 'o chat conta o mesmo que a busca da tela de Projetos');
  assert.ok(r.dados.total < engine.tools.visible(engine.user('u-gestor')).total, 'não é o total da base');
  assert.match(r.resposta, /sobre “churn”/);
  const c = await engine.search('faça um consolidado dos projetos de fraude em seguros', { userId: 'u-gestor' });
  assert.equal(c.tipoResposta, 'listagem');
  assert.deepEqual(c.dados.filtros.segmentos, ['Seguros']);
  assert.equal(c.dados.filtros.texto, 'fraude');
  // Sem tema, o consolidado continua sendo a base inteira.
  const tudo = await engine.search('faça um consolidado de todos os projetos', { userId: 'u-gestor' });
  assert.equal(tudo.tipoResposta, 'listagem');
  assert.equal(tudo.dados.filtros.texto, undefined);
});

test('CR-017: "e em varejo?" mantém o tema e só traz o segmento novo', async () => {
  assert.deepEqual(trocaDeSegmento('e em varejo?', [{ intencao: 'buscar', consulta: 'projetos de churn em telecom' }]), { segmento: 'Varejo', consulta: 'projetos de churn em Varejo' });
  assert.equal(trocaDeSegmento('e o prazo?', [{ intencao: 'buscar', consulta: 'projetos de churn em telecom' }]), null);
  assert.equal(trocaDeSegmento('e em varejo?', [{ intencao: 'listar', tipoResposta: 'listagem', consulta: 'liste os projetos' }]), null);
  const [, r] = await conversa(engine, 'u-consultor', ['projetos de churn em telecom', 'e em varejo?']);
  assert.ok(r.resultados.length, 'achou projetos');
  assert.ok(r.resultados.every((x) => x.segmento === 'Varejo'), 'nenhum projeto de outro segmento');
  assert.match(r.entendimento.consulta, /churn/);
  assert.match(r.resposta, /^Entendi como projetos de churn em Varejo\./);
});

test('CR-004: "compare os dois" depois de uma lista compara, mesmo se a IA quiser perguntar de volta', async () => {
  const indecisa = new (class extends MockLLM {
    async understand(a) {
      const u = await super.understand(a);
      return /compare/.test(a.query) ? { ...u, intencao: 'esclarecer', confianca: 0.3, opcoes: ['Quais projetos?', 'Quer que eu liste?'] } : u;
    }
  })();
  const e = new RadarEngine({ storePath: STORE_PATH, repo: engine.repo, llm: indecisa });
  const [lista, comp] = await conversa(e, 'u-gestor', ['mostre todos os projetos de varejo', 'compare os dois']);
  assert.equal(lista.tipoResposta, 'listagem');
  assert.equal(comp.tipoResposta, 'comparacao');
  assert.deepEqual(comp.dados.fichas.map((f) => f.projeto_id), lista.dados.itens.slice(0, 2).map((i) => i.projeto_id));
});

test('CR-005: "liste … e compare os dois" responde em etapas, sem valores para o consultor', async () => {
  for (const userId of ['u-gestor', 'u-consultor']) {
    const r = await engine.search('liste os projetos de varejo e compare os dois', { userId });
    assert.equal(r.tipoResposta, 'composta');
    assert.deepEqual(r.ferramentas.map((f) => f.ferramenta), ['listar_projetos', 'ficha_projeto', 'ficha_projeto']);
    const fichas = r.dados.blocos.filter((b) => b.tipo === 'ficha').map((b) => b.dados.ficha);
    assert.equal(fichas.length, 2);
    assert.ok(fichas.every((f) => f.campos.find((c) => c.campo === 'segmento').valor === 'Varejo'));
    if (userId === 'u-consultor') {
      assert.ok(fichas.every((f) => f.campos.find((c) => c.campo === 'valor').restrito), 'consultor não vê valor');
      assert.doesNotMatch(r.resposta, /R\$/);
    }
  }
});

test('CR-018 / CR-021: busca de parecidos com o arquivo não pergunta de volta; RFP e "comparar" contam como arquivo', async () => {
  const anexos = [{}];
  assert.equal(acaoComAnexo('O que esta RFP pede e quais projetos nossos já fizeram algo parecido?', { anexos }), 'parecidos');
  assert.equal(acaoComAnexo('compare a RFP anexada com o que já fizemos', { anexos }), 'parecidos');
  assert.equal(acaoComAnexo('Tem algo parecido com esses arquivos na base?', { anexos }), 'parecidos');
  assert.equal(acaoComAnexo('compare o P001 com o P002', { anexos }), null);
  // A IA lê o tema do arquivo como pedido ambíguo: com forcarBusca, vai direto para os parecidos.
  const ambigua = new (class extends MockLLM {
    async understand(a) { return { ...(await super.understand(a)), intencao: 'esclarecer', confianca: 0.2, opcoes: ['A?', 'B?'] }; }
  })();
  const e = new RadarEngine({ storePath: STORE_PATH, repo: engine.repo, llm: ambigua });
  const r = await e.search('Detecção de fraude em transações PIX com streaming. Kafka, Databricks', { userId: 'u-gestor', forcarBusca: true });
  assert.notEqual(r.tipoResposta, 'esclarecimento');
  assert.ok(r.resultados.length > 0);
});

test('CR-010: dois arquivos anexados, dois resumos', async () => {
  const a = (id, nome, titulo) => ({ id, nome, formato: 'txt', truncado: false, texto: `${titulo}. Texto do arquivo ${nome} com detalhes suficientes para o resumo.`, analise: { tipo: 'proposta comercial', titulo } });
  const r = await resumirAnexos({ anexos: [a('a1', 'um.docx', 'Antifraude'), a('a2', 'dois.xlsx', 'Estimativa')], llm: new MockLLM() });
  assert.deepEqual(r.dados.arquivos.map((x) => x.anexo.nome), ['um.docx', 'dois.xlsx']);
  assert.match(r.resposta, /Li os 2 arquivos/);
  assert.match(r.resposta, /um\.docx/);
  assert.match(r.resposta, /dois\.xlsx/);
});

test('tickets: códigos repetidos entre versões não validam ticket de outro cenário; os validados por engano reabrem', () => {
  assert.ok(versaoAnterior('V0.0.3', 'V0.0.4') && versaoAnterior('V0.0.9', 'V0.0.10') && !versaoAnterior('V0.0.4', 'V0.0.4'));
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'radar-q4-')), 'qualidade.json');
  const q = new QualityStore(file);
  // Ticket desta versão aberto pela falha do C14; o roteiro lista o mesmo código num cenário de outra versão.
  const t = q.abrir({ nome: 'Ana', texto: 'compare os dois perguntou de volta', versao: 'V0.0.3', origem: 'roteiro', cenario: 'C14' });
  assert.deepEqual(q.validarPorCenario({ id: 'C28', tickets: [t.codigo] }, { versao: 'V0.0.3', autor: 'Bia' }), [], 'cenário de outro assunto não valida ticket da mesma versão');
  assert.equal(q.ticket(t.codigo).status, 'aberto');
  // O próprio cenário valida; e, na versão seguinte, o cenário de reteste que lista um ticket de feedback também.
  assert.deepEqual(q.validarPorCenario({ id: 'C14' }, { versao: 'V0.0.3', autor: 'Bia' }), [t.codigo]);
  const fb = q.abrir({ nome: 'Van', texto: 'quantos projetos de churn trouxe a base toda', versao: 'V0.0.3' });
  assert.deepEqual(q.validarPorCenario({ id: 'C28', tickets: [fb.codigo] }, { versao: 'V0.0.3', autor: 'Bia' }), [], 'feedback da mesma versão não é validado pela lista antiga');
  assert.deepEqual(q.validarPorCenario({ id: 'R19', tickets: [fb.codigo] }, { versao: 'V0.0.4', autor: 'Bia' }), [fb.codigo]);
  // Arquivo antigo com uma validação errada: ao abrir, o ticket volta para "aberto" com nota no histórico.
  const errado = q.abrir({ nome: 'Ana', texto: 'painel sem o filtro marcado', versao: 'V0.0.3', origem: 'roteiro', cenario: 'C06' });
  const x = q.data.tickets.find((y) => y.codigo === errado.codigo);
  x.historico.push({ em: new Date().toISOString(), autor: 'Pedro', de: 'aberto', para: 'validado', texto: 'Validado automaticamente: o cenário C44 passou (OK) no roteiro da V0.0.3.', versao: 'V0.0.3' });
  x.status = 'validado';
  q.save();
  const reaberto = new QualityStore(file).ticket(errado.codigo);
  assert.equal(reaberto.status, 'aberto');
  assert.match(reaberto.historico.at(-1).texto, /cenário C44, que não tem relação/);
  // Validação certa (pelo próprio cenário) fica como está.
  assert.equal(new QualityStore(file).ticket(t.codigo).status, 'validado');
});
