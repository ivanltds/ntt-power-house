import { $, $$, esc, md, pct, brl, api, state, userId, currentUser, tipoLabel, openTab, openDoc, onTab, notifyUserChange, trustBadge, matchLabel, copyText, toast, pode, iconeSegmento, nomeIA } from './common.js';
import { enviarParaProjeto, toBase64 } from './upload.js';
import { cartoesDeEnvio, abrirRevisao } from './revisao.js';
import { icon, hydrateIcons } from './icons.js';
import { initProjects, openProject, openProjectForm } from './projetos.js';
import { initUploads } from './upload.js';
import { initInsights, abrirInsights } from './insights.js';
import { initPainel } from './painel.js';
import { showGuide, showTech } from './ajuda.js';
import { showSdlc } from './sdlc.js';
import { VERSAO, showReleaseNotes, showFeedback } from './versao.js';
import { initActivities } from './atividades.js';
import { welcomeOnFirstVisit, showPolicy } from './aviso.js';
import { renderTyped, bindTyped, typeTag, citeNames } from './respostas.js';
import { openOnePage, openApresentacao } from './onepage.js';
import { initBaseMana, showImportarMana } from './base-mana.js';

// Status de projeto ganho (Vendida, Em execução, Entregue): só eles viram case (CR-075, R1P4).
const GANHO = ['Vendida', 'Em execução', 'Entregue'];

// Sugestões por tipo de pedido (adendo 5, opção E): parecidos, listagem, contagem, ficha e comparação.
const SUGESTOES = {
  consultor: ['Já fizemos fraude em seguros?', 'Quais segmentos já atendemos?', 'Liste os projetos entregues em 2025', 'Compare o P001 com o P002'],
  gestor: ['Propostas perdidas e o que aprendemos', 'Quantos projetos por status?', 'Qual o prazo, o valor e a margem do P001?', 'Liste os projetos de varejo e compare os dois'],
};
const INTRO = [
  ['message', 'Pergunte', 'Descreva a proposta que você está montando. O Radar mostra projetos parecidos e de onde veio cada informação.'],
  ['briefcase', 'Dê contexto', 'No ícone de alvo, na ponta esquerda da caixa de pergunta (“Proposta em foco”), escolha o projeto que você está montando e as respostas passam a considerar aquele cliente.'],
  ['folder', 'Explore', 'Em Projetos, filtre por segmento, tecnologia ou status e abra os documentos originais.'],
  ['upload', 'Alimente', 'Envie propostas, atas e cases. O Radar extrai os dados e você só confere.'],
];
const MOTIVOS = ['Não é parecido', 'Informação errada', 'Desatualizado', 'Outro'];
const INTRO_KEY = 'radar.intro.visto';

async function init() {
  hydrateIcons();
  state.ctx = await api('/api/contexto');
  const reloadContext = async () => { state.ctx = { ...state.ctx, ...(await api(`/api/contexto?userId=${userId()}`)) }; };
  $('#user').innerHTML = state.ctx.usuarios.map((u) => `<option value="${u.id}">${esc(u.perfil.charAt(0).toUpperCase() + u.perfil.slice(1))}</option>`).join('');
  // CR-031: o botão de conta (canto superior direito) mostra sempre quem está ativo — iniciais, primeiro nome e perfil —,
  // como em qualquer app; clicar abre o menu, com o "Ver como" no topo para trocar de perfil.
  const pintarVisao = () => {
    const u = state.ctx.usuarios.find((x) => x.id === $('#user').value);
    const perfil = $('#user').selectedOptions[0]?.textContent ?? '';
    const nome = u?.pessoa ?? perfil;
    const iniciais = nome.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
    $('#conta-av').textContent = iniciais;
    $('#conta-av-2').textContent = iniciais;
    $('#conta-nome').textContent = nome.split(/\s+/)[0];
    $('#conta-nome-2').textContent = nome;
    $('#conta-perfil').textContent = perfil;
    $('#conta-perfil-2').textContent = `${perfil} · demonstração`;
    $('#conta-btn').title = `${nome} · ${perfil} (demonstração). Clique para trocar de perfil.`;
  };
  pintarVisao();
  $('#user').onchange = async () => { pintarVisao(); await reloadContext(); setFocus(null); newConversation(); loadDocs(); loadConversations(); notifyUserChange(); toast(`Agora você vê o Radar como ${$('#user').selectedOptions[0]?.textContent}.`); };
  setupFocus();
  setupTheme();
  // A IA só aparece no topo quando está fora do ar: ligada é o normal.
  const ia = Boolean(nomeIA(state.ctx.base.llmProvedor));
  if (!ia) {
    $('#ia-badge').innerHTML = `${icon('cpu', { size: 14 })}Modo regras`;
    $('#ia-badge').title = 'Neste ambiente, as respostas usam as regras e a busca por palavras do Radar.';
    $('#ia-badge').classList.remove('hidden');
  }
  $$('.tabs button').forEach((b) => (b.onclick = () => openTab(b.dataset.tab)));
  $('#ask').onsubmit = onAsk;
  let docsTimer = null;
  $('#filter').oninput = () => { clearTimeout(docsTimer); docsTimer = setTimeout(loadDocs, 250); };
  setupMenu();
  initBaseMana();
  setupViews();
  setupConversations();
  initProjects();
  initUploads();
  initInsights();
  initPainel();
  // A faixa da campanha "Desbloqueie a próxima fase do Radar" foi encerrada em 2026-11-13 (public/campanha.js).
  initActivities();
  newConversation();
  loadConversations();
  // Links "Política de dados" em qualquer tela.
  document.addEventListener('click', (e) => { const a = e.target.closest('[data-politica-link]'); if (a) { e.preventDefault(); showPolicy(); } });
  welcomeOnFirstVisit().catch(() => {});
  // O endereço antigo /insights-novo abre a aba Insights nas visões (as visões viraram a aba principal no CR-069).
  // Aceita também a barra dupla ("//insights-novo") e limpa o endereço para não reabrir a aba no F5.
  if (/^\/+insig(ht|th)s-novo\/?$/.test(location.pathname)) { history.replaceState(null, '', '/'); abrirInsights('visoes'); }
}

// ---- Menu "Mais opções": perfil de demonstração, documentos, métricas e ajuda ----
// Tema: Auto (sistema), Claro ou Escuro; tema.js aplica e guarda a escolha.
function setupTheme() {
  const paint = () => $$('[data-tema]').forEach((b) => { const on = b.dataset.tema === window.radarTema.get(); b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
  $$('[data-tema]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); window.radarTema.set(b.dataset.tema); }));
  document.addEventListener('radar:tema', paint);
  paint();
}

// Botão de conta (perfil): só o "Ver como". Independente do menu ⋮ (opções gerais).
function setupConta() {
  const btn = $('#conta-btn');
  const pop = $('#conta-pop');
  const toggle = (open = pop.classList.contains('hidden')) => { pop.classList.toggle('hidden', !open); btn.setAttribute('aria-expanded', open); };
  btn.onclick = (e) => { e.stopPropagation(); $('#menu').classList.add('hidden'); toggle(); };
  document.addEventListener('click', (e) => { if (!e.target.closest('.conta')) toggle(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') toggle(false); });
}

function setupMenu() {
  setupConta();
  const btn = $('#menu-btn');
  const pop = $('#menu');
  const toggle = (open = pop.classList.contains('hidden')) => { pop.classList.toggle('hidden', !open); btn.setAttribute('aria-expanded', open); };
  btn.onclick = (e) => { e.stopPropagation(); $('#conta-pop').classList.add('hidden'); toggle(); };
  const v = $('#versao');
  v.textContent = VERSAO;
  v.onclick = () => showReleaseNotes();
  document.addEventListener('click', (e) => { if (!e.target.closest('.menu')) toggle(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') toggle(false); });
  // CR-006: botão X no menu (depois de trocar o "Ver como" o menu fica aberto para mostrar as opções do perfil).
  // CR-026: Ajuda, versão e feedback visíveis na lateral das conversas (antes só no menu ⋮).
  $$('[data-side]').forEach((b) => (b.onclick = () => ({ ajuda: showGuide, feedback: showFeedback })[b.dataset.side]()));
  $('#menu-fechar').onclick = (e) => { e.stopPropagation(); toggle(false); btn.focus(); };
  $$('[data-menu]', pop).forEach((b) => (b.onclick = () => {
    toggle(false);
    if (b.dataset.menu === 'docs') { openTab('projetos'); showView('docs'); }
    if (b.dataset.menu === 'metricas') abrirInsights('metricas'); // agora é uma aba dentro de Insights
    if (b.dataset.menu === 'atividades') openTab('atividades');
    if (b.dataset.menu === 'mana') showImportarMana();
    if (b.dataset.menu === 'sobre') showGuide();
    if (b.dataset.menu === 'tecnico') showTech();
    if (b.dataset.menu === 'sdlc') showSdlc();
    if (b.dataset.menu === 'politica') showPolicy();
    if (b.dataset.menu === 'notas') showReleaseNotes();
    if (b.dataset.menu === 'sair') fetch('/api/logout', { method: 'POST' }).then(() => location.replace('/login'));
  }));
  // 'Sair' só faz sentido quando o servidor exige login.
  api('/api/sessao').then((s) => $('[data-menu=sair]', pop).classList.toggle('hidden', !s.login)).catch(() => {});
}

const introSteps = () => `<ol class="intro">${INTRO.map(([ic, t, d]) => `<li>${icon(ic, { size: 18 })}<div><b>${t}</b><span>${d}</span></div></li>`).join('')}</ol>`;

// ---- Projetos | Documentos na mesma aba ----
function setupViews() {
  $$('.segmented [data-view]').forEach((b) => (b.onclick = () => showView(b.dataset.view)));
}

function showView(name) {
  $$('.segmented [data-view]').forEach((b) => { b.classList.toggle('on', b.dataset.view === name); b.setAttribute('aria-selected', b.dataset.view === name); });
  $('#proj-view').classList.toggle('hidden', name !== 'projetos');
  $('#docs-view').classList.toggle('hidden', name !== 'docs');
  if (name === 'docs') loadDocs();
}

// ---- Foco do chat: um projeto qualquer da base vira o contexto das respostas ----

// f: { id, cliente, titulo, ... } ou null para busca geral.
function setFocus(f) {
  state.foco = f;
  // "Proposta em foco" fica na caixa de pergunta, ao lado do clipe: é contexto do chat.
  $('#focus-label').textContent = f ? `Foco: ${f.cliente}` : 'Proposta em foco';
  $('#focus-btn').classList.toggle('on', Boolean(f));
  $('#focus-clear').classList.toggle('hidden', !f);
  $('#focus-btn').title = f ? `Proposta em foco: ${f.cliente} · ${f.titulo}` : 'Escolha a proposta que você está montando: as respostas passam a considerar esse projeto';
  renderBriefing();
}

function setupFocus() {
  const btn = $('#focus-btn');
  const pop = $('#focus-pop');
  const q = $('#focus-q');
  let timer;
  let itens = [];
  let ativo = 0;
  const toggle = (open = pop.classList.contains('hidden')) => {
    pop.classList.toggle('hidden', !open);
    btn.setAttribute('aria-expanded', open);
    if (open) { q.value = ''; load(); q.focus(); }
  };
  const choose = (f) => { toggle(false); setFocus(f); if (!state.conv) newConversation(); btn.focus(); };
  const paint = () => {
    const opcoes = [{ id: '', geral: true }, ...itens];
    $('#focus-list').innerHTML = opcoes.map((p, i) => (p.geral
      ? `<li role="option" data-i="${i}" class="geral${state.foco ? '' : ' sel'}${i === ativo ? ' ativo' : ''}" aria-selected="${!state.foco}">${icon('search', { size: 15 })}<span><b>Sem foco</b><small>busca geral em toda a base</small></span></li>`
      : `${i === 1 || (p.emAndamento !== opcoes[i - 1].emAndamento) ? `<li class="grupo" role="presentation">${p.emAndamento ? 'Em andamento' : 'Outros projetos'}</li>` : ''}
        <li role="option" data-i="${i}" class="${state.foco?.id === p.id ? 'sel' : ''}${i === ativo ? ' ativo' : ''}" aria-selected="${state.foco?.id === p.id}">
          <i class="dot s-${esc(p.status_proposta).replace(/\s/g, '')}" title="${esc(p.status_proposta)}"></i><span><b>${esc(p.cliente)}</b><small>${esc(p.titulo)} · ${esc(p.id)}</small></span></li>`)).join('')
      + (itens.length ? '' : `<li class="vazio" role="presentation">Nenhum projeto com “${esc(q.value)}”</li>`);
    $$('[data-i]', $('#focus-list')).forEach((li) => {
      li.onclick = () => { const p = opcoes[Number(li.dataset.i)]; choose(p.geral ? null : p); };
    });
    $('#focus-list .ativo')?.scrollIntoView({ block: 'nearest' });
  };
  const load = async () => {
    itens = await api(`/api/foco?userId=${userId()}&q=${encodeURIComponent(q.value)}`);
    ativo = q.value ? 1 : 0;
    if (ativo > itens.length) ativo = 0;
    paint();
  };
  btn.onclick = (e) => { e.stopPropagation(); toggle(); };
  $('#focus-clear').onclick = (e) => { e.stopPropagation(); setFocus(null); if (!state.conv) newConversation(); $('#query').focus(); };
  q.oninput = () => { clearTimeout(timer); timer = setTimeout(load, 150); };
  // Setas navegam, Enter escolhe, Esc fecha.
  q.onkeydown = (e) => {
    const total = itens.length + 1;
    if (e.key === 'ArrowDown') { e.preventDefault(); ativo = (ativo + 1) % total; paint(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); ativo = (ativo - 1 + total) % total; paint(); }
    if (e.key === 'Enter') { e.preventDefault(); choose(ativo === 0 ? null : itens[ativo - 1]); }
  };
  document.addEventListener('click', (e) => { if (!e.target.closest('.focus')) toggle(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !pop.classList.contains('hidden')) { toggle(false); btn.focus(); } });
}

function renderBriefing() {
  const o = state.foco;
  $('#briefing').classList.toggle('hidden', !o);
  if (o) {
    $('#briefing').innerHTML = `${icon('briefcase', { size: 16 })}<span title="${esc(o.descricao ?? '')}">Respondendo com foco em <strong>${esc(o.cliente)}</strong> · ${esc(o.titulo)}</span>
      <button class="icon-btn sm" title="Tirar o foco: voltar à busca geral">${icon('x', { size: 14 })}</button>`;
    $('#briefing button').onclick = () => { setFocus(null); if (!state.conv) newConversation(); };
  }
}

// ---- CR-049 / CR-050 e adendo 6 (UC15): arquivos pelo chat ----
// O clipe anexa arquivos à conversa. Ao enviar a mensagem, eles são registrados como CONTEXTO da conversa: o Radar lê,
// resume e responde sobre eles, sem colocá-los na base. Para a base, só por pedido explícito ("coloca no projeto P003"),
// e quem decide o destino é a skill "enviar_arquivo" no servidor. Os arquivos ficam no navegador até lá (state.anexos).
async function registrarAnexos() {
  const novos = (state.anexos ?? []).filter((f) => !f._ctx);
  for (const f of novos) {
    try {
      const r = await api('/api/conversa/anexo', { nome: f.name, conteudoBase64: toBase64(await f.arrayBuffer()), userId: userId(), opportunityId: state.foco?.id || undefined, conversaId: state.conv?.id });
      f._ctx = r.anexo.id;
      state.conv = state.conv?.id === r.conversa.id ? state.conv : r.conversa;
    } catch (err) {
      // CR-006: o arquivo que não pôde ser lido sai da conversa e o motivo aparece no próprio chat.
      if (err.data?.conversa?.id && !state.conv) state.conv = { id: err.data.conversa.id, turnos: 0 };
      state.anexos.splice(state.anexos.indexOf(f), 1);
      avisarNoChat(`Não consegui ler <b>${esc(f.name)}</b>: ${esc(err.message)}`);
    }
  }
  pintarAnexos();
}

// Aviso do Radar dentro da conversa (formato não aceito, arquivo que não abriu), em vez de uma notificação solta.
function avisarNoChat(html) {
  $('#chat .welcome')?.remove();
  const m = addMsg('bot', `<p class="answer aviso-chat">${icon('alert', { size: 15 })}<span>${html}</span></p>`);
  m.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// Separa os arquivos que o Radar lê dos de formato não aceito (ex.: imagens), avisando estes no chat (CR-006).
function filtrarFormatos(files) {
  const aceitos = (state.ctx?.catalogo?.formatosUpload ?? []).map((f) => f.toLowerCase());
  if (!aceitos.length) return files;
  const ok = files.filter((f) => aceitos.includes(f.name.split('.').pop().toLowerCase()));
  const fora = files.filter((f) => !ok.includes(f));
  if (fora.length) avisarNoChat(`${fora.length === 1 ? `O arquivo <b>${esc(fora[0].name)}</b> não pode ser lido` : `Os arquivos ${fora.map((f) => `<b>${esc(f.name)}</b>`).join(', ')} não podem ser lidos`}: formato não aceito. Formatos aceitos: ${esc(aceitos.join(', ').toUpperCase())}. Nada foi anexado${ok.length ? ' além dos outros arquivos' : ''}.`);
  return ok;
}

// Destino do envio decidido pelo servidor (skill enviar_arquivo): envia direto, oferece opções ou pergunta o projeto.
function destinoDoEnvio(container, d = {}) {
  const alvo = $('.envio-destino', container);
  if (!alvo) return;
  if (!state.anexos?.length) { alvo.innerHTML = `<p class="muted small">${icon('info', { size: 14 })}Não há arquivo esperando envio nesta conversa. Anexe pelo clipe e diga o projeto.</p>`; return; }
  if (d.projeto) {
    const arquivos = state.anexos.splice(0);
    pintarAnexos();
    enviarParaConversa(d.projeto, arquivos);
    return;
  }
  const opcoes = d.opcoes ?? [];
  alvo.innerHTML = `<div class="resp-acoes confirma-proj">${opcoes.map((p) => `<button type="button" class="chip-btn" data-destino="${esc(p.id)}" title="${esc(p.titulo)}">${icon('folder', { size: 14 })}${esc(p.cliente)} · ${esc(p.titulo.length > 48 ? `${p.titulo.slice(0, 48)}…` : p.titulo)}</button>`).join('')}
    ${opcoes.length ? `<button type="button" class="chip-btn ghost" data-destino="">${icon('x', { size: 14 })}Nenhum destes</button>` : ''}
    ${d.podeCriar ? `<button type="button" class="chip-btn" data-criar-proj>${icon('plus', { size: 14 })}Criar projeto com este arquivo</button>` : ''}</div>`;
  $$('[data-destino]', alvo).forEach((b) => (b.onclick = async () => {
    $$('[data-destino]', alvo).forEach((x) => { x.disabled = true; });
    if (!b.dataset.destino) { perguntarProjeto(); return; }
    const p = opcoes.find((x) => x.id === b.dataset.destino);
    const arquivos = state.anexos.splice(0);
    pintarAnexos();
    await enviarParaConversa({ id: p.id, titulo: p.titulo, cliente: p.cliente }, arquivos);
  }));
  $('[data-criar-proj]', alvo)?.addEventListener('click', () => criarProjetoComArquivo(container));
}

function pintarAnexos() {
  const a = state.anexos ?? [];
  $('#anexos').innerHTML = a.map((f, i) => `<span class="anexo">${icon('paperclip', { size: 13 })}${esc(f.name)}<button type="button" data-tirar-anexo="${i}" title="Tirar o anexo" aria-label="Tirar ${esc(f.name)}">${icon('x', { size: 12 })}</button></span>`).join('');
  $('#anexos').classList.toggle('hidden', !a.length);
  $$('[data-tirar-anexo]').forEach((b) => (b.onclick = () => { state.anexos.splice(Number(b.dataset.tirarAnexo), 1); pintarAnexos(); }));
  atualizarEnviar();
}
// Envia os anexos para um projeto e mostra, na conversa, um cartão por arquivo para aprovar (V0.0.2).
async function enviarParaConversa(projeto, arquivos) {
  const bot = addMsg('bot', `<p class="answer"><span class="ans-par">${icon('loader', { size: 14, cls: 'spin' })}Enviando para <b>${esc(projeto.titulo)}</b> (${esc(projeto.cliente)})</span></p>`);
  const ids = await enviarParaProjeto(arquivos, projeto.id);
  if (!ids.length) { bot.innerHTML = '<p class="error">Nenhum arquivo foi enviado.</p>'; return; }
  bot.innerHTML = `<p class="answer"><span class="ans-par">${ids.length > 1 ? `${ids.length} arquivos enviados` : 'Arquivo enviado'} para <b>${esc(projeto.titulo)}</b> (${esc(projeto.cliente)}). Confira e aprove abaixo: ${ids.length > 1 ? 'eles só entram' : 'ele só entra'} na base depois disso.</span></p><div class="chat-envios"></div>`;
  cartoesDeEnvio($('.chat-envios', bot), ids);
  bot.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Sem projeto definido: pergunta qual é; o gestor também pode criar um projeto novo a partir do arquivo.
function perguntarProjeto() {
  const n = state.anexos.length;
  const bot = addMsg('bot', `<p class="answer"><span class="ans-par">Para qual projeto ${n > 1 ? `vão os ${n} arquivos` : `vai o arquivo <b>${esc(state.anexos[0].name)}</b>`}? Diga o cliente ou o código (ex.: "é do projeto P003", "coloca no projeto da Energisul") ou escolha um em "Proposta em foco". Até lá ${n > 1 ? 'eles ficam' : 'ele fica'} só nesta conversa, fora da base.</span>
    ${pode('cadastrarProjeto') ? '<span class="ans-par">Se for um projeto que ainda não existe:</span>' : '<span class="ans-par muted">Se for um projeto que ainda não existe, peça ao gestor para cadastrá-lo e envie depois.</span>'}</p>
    ${pode('cadastrarProjeto') ? `<div class="resp-acoes"><button type="button" class="chip-btn" data-criar-proj>${icon('plus', { size: 14 })}Criar projeto com ${n > 1 ? 'o primeiro arquivo' : 'este arquivo'}</button></div>` : ''}`);
  $('[data-criar-proj]', bot)?.addEventListener('click', () => criarProjetoComArquivo(bot));
}

// Projeto novo a partir de arquivo (só gestor): o Radar lê o arquivo e preenche os campos do projeto para conferir.
export async function criarProjetoComArquivo(bot, arquivos = state.anexos.splice(0, 1)) {
  pintarAnexos();
  const ids = await enviarParaProjeto(arquivos, null);
  if (!ids.length) return;
  abrirRevisao(ids, { criarProjeto: true, onFim: async (info) => {
    if (!info?.documento) return;
    const projetoId = info.documento.replace(/-[^-]+$/, '');
    state.ctx = await api(`/api/contexto?userId=${userId()}`);
    bot?.insertAdjacentHTML('beforeend', `<p class="answer"><span class="ans-par">${icon('checkCircle', { size: 14 })}Projeto criado com o arquivo. <a href="#" data-abrir-novo="${esc(projetoId)}">Abrir projeto</a>${state.anexos.length ? '. Os outros arquivos continuam anexados: diga "coloca no projeto" para enviá-los a ele.' : ''}</span></p>`);
    $('[data-abrir-novo]', bot)?.addEventListener('click', (e) => { e.preventDefault(); openProject(projetoId); });
  } });
}


async function onAsk(e) {
  e?.preventDefault();
  // Só o arquivo, sem texto: vale como "resuma o arquivo" (UC15.1).
  const query = $('#query').value.trim() || (state.anexos?.length ? 'Resuma o arquivo anexado' : '');
  if (!query) return;
  // CR-044: editar a última pergunta — a pergunta e a resposta anteriores saem da conversa e a nova entra no lugar.
  if (state.editando && state.conv?.id) {
    try { await api('/api/conversa/desfazer-ultima', { id: state.conv.id, userId: userId() }); } catch { /* conversa nova: segue como pergunta normal */ }
    const ultimas = $$('#chat .msg');
    ultimas.slice(-2).forEach((m) => m.remove());
    state.conv.turnos = Math.max(0, (state.conv.turnos ?? 1) - 1);
  }
  pararEdicao();
  $('#query').value = '';
  atualizarEnviar();
  $('#chat .welcome')?.remove();
  $$('#chat .msg.user .msg-editar').forEach((b) => b.remove());
  const novosAnexos = (state.anexos ?? []).filter((f) => !f._mostrado);
  novosAnexos.forEach((f) => { f._mostrado = true; });
  const msgUser = addMsg('user', `${esc(query)}${novosAnexos.length ? `<span class="anexos-msg">${novosAnexos.map((f) => `${icon('paperclip', { size: 12 })}${esc(f.name)}`).join(' ')}</span>` : ''}`);
  msgUser.insertAdjacentHTML('beforeend', `<button type="button" class="icon-btn sm msg-editar" title="Editar esta pergunta e reenviar" aria-label="Editar a última pergunta">${icon('edit', { size: 14 })}</button>`);
  $('.msg-editar', msgUser).onclick = () => editarUltima(query);
  const lendo = (state.anexos ?? []).some((f) => !f._ctx);
  const pending = addMsg('bot', `<span class="typing">${icon('loader', { cls: 'spin' })}${lendo ? 'Lendo o arquivo…' : 'Buscando…'}</span>`);
  try {
    if (lendo) await registrarAnexos();
    if (lendo && !state.anexos?.length && query === 'Resuma o arquivo anexado') { pending.remove(); return; }
    const r = await api('/api/buscar', { query, userId: userId(), opportunityId: state.foco?.id || undefined, conversaId: state.conv?.id, pendentes: state.anexos?.length ?? 0 });
    pending.innerHTML = renderAnswer(r);
    bindAnswer(pending, r);
    state.conv = r.conversa;
    renderConvBar();
    renderMemory();
    loadConversations();
  } catch (err) {
    pending.innerHTML = `<p class="error">${icon('alert', { size: 16 })}${esc(err.message)}</p>`;
  }
  pending.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// CR-044: a última pergunta tem um lápis; ao editar, a caixa de texto recebe a pergunta e um aviso com "Cancelar".
function editarUltima(texto) {
  state.editando = true;
  $('#query').value = texto;
  atualizarEnviar();
  $('#editando').classList.remove('hidden');
  $('#query').focus();
  $('#query').select();
}
function pararEdicao() {
  state.editando = false;
  $('#editando')?.classList.add('hidden');
}
// CR-037: enviar só fica habilitado com texto de verdade (não vale vazio nem só espaços).
function atualizarEnviar() {
  const vazio = !$('#query').value.trim() && !state.anexos?.length;
  $('#ask .send').disabled = vazio;
  $('#ask .send').title = vazio ? 'Escreva uma pergunta para enviar' : 'Enviar';
}

function addMsg(kind, html) {
  const el = document.createElement('div');
  el.className = `msg ${kind}`;
  el.innerHTML = html;
  $('#chat').appendChild(el);
  return el;
}

// Citações [P001] da resposta da IA viram etiquetas com o nome do cliente. Se dois projetos citados forem do mesmo
// cliente, a etiqueta leva também o código ("ConectaFibra Telecom · P008"), para não parecer o mesmo projeto (CR-062).
function renderText(r) {
  const names = citeNames(r);
  const texto = String(r.resposta ?? '');
  const citados = [...new Set([...texto.matchAll(/\[(P\d{3})\]/g)].map((m) => m[1]))];
  const porCliente = citados.reduce((m, id) => m.set(names.get(id) ?? id, (m.get(names.get(id) ?? id) ?? 0) + 1), new Map());
  const rotulo = (id) => { const c = names.get(id) ?? id; return porCliente.get(c) > 1 ? `${c} · ${id}` : c; };
  return texto.split(/\n\s*\n/).map((bloco) => `<span class="ans-par">${esc(bloco.trim())
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/\[(P\d{3})\]/g, (m, id) => `<span class="cite" title="${id}">${esc(rotulo(id))}</span>`)}</span>`).join('');
}

function renderAnswer(r) {
  const e = r.entendimento ?? {};
  const reescrita = e.consulta && e.consulta.trim().toLowerCase() !== r.query.trim().toLowerCase();
  const info = `${r.candidatosAvaliados ? `${r.candidatosAvaliados} projetos avaliados · ` : ''}${r.tempoMs} ms · IA: ${r.ia?.fallback ? 'regras do Radar' : nomeIA(r.ia?.provedor) ?? 'regras'}${reescrita ? `\nEntendi como: ${e.consulta}` : ''}`;
  const opp = state.foco;
  const tipado = renderTyped(r);
  return `
    <div class="answer-head">
      ${typeTag(r)}
      ${e.continuacao ? `<span class="tag ctx" title="${esc(reescrita ? `Entendi como: ${e.consulta}` : 'Usei as perguntas anteriores desta conversa')}">${icon('layers', { size: 14 })}continuando a conversa</span>` : ''}
      ${r.ia?.fallback ? `<span class="tag" title="Resposta montada pelas regras e pela busca por palavras do Radar">${icon('cpu', { size: 14 })}resposta direta da base</span>` : ''}
      <span class="info" title="${esc(info)}">${icon('info', { size: 15 })}</span>
    </div>
    <p class="answer">${renderText(r)}</p>
    ${tipado !== null ? tipado : r.resultados.length ? `<div class="rcards">${r.resultados.map(renderCard).join('')}</div>` : `
      <div class="noresult">
        <span>Tente:</span>
        ${(r.sugestoes ?? []).map((q) => `<button type="button" class="chip-btn" data-ask="${esc(q)}">${icon('search', { size: 14 })}${esc(q)}</button>`).join('')}
        <button type="button" class="chip-btn" data-act="explorar">${icon('folder', { size: 14 })}Explorar projetos</button>
        ${opp ? `<button type="button" class="chip-btn" data-act="sem-contexto">${icon('x', { size: 14 })}Perguntar sem o foco em ${esc(opp?.cliente ?? '')}</button>` : ''}
        ${state.conv?.turnos ? `<button type="button" class="chip-btn" data-act="nova">${icon('plus', { size: 14 })}Nova conversa, sem o contexto anterior</button>` : ''}
      </div>`}
    ${r.complementares.length ? `<p class="also" title="Serviços que aparecem com frequência em projetos parecidos">${icon('grid', { size: 15 })}Também costumam entrar: ${r.complementares.slice(0, 3).map((c) => `<b>${esc(c.servico)}</b>`).join(', ')}</p>` : ''}`;
}

const statusDot = (s) => `<i class="dot s-${esc(s).replace(/\s/g, '')}"></i>${esc(s)}`;

// Card do projeto na resposta (V0.0.2):
// CR-030: hierarquia nova — o que importa para decidir vem primeiro (cliente, segmento, status, prazo, por que é parecido,
// resumo); tecnologias aparecem uma vez só, no fim, discretas e clicáveis (CR-013: abrem Projetos filtrado).
// CR-029: itens que abrem e fecham com setinha (chevron) e um aberto por vez (atributo name do <details>).
// CR-028: cada barra de "Por que apareceu" é a contribuição do critério para este projeto, numa escala única de 0 a 100%.
// CR-051: o que fica oculto para o consultor é o preço e a margem da proposta, não os resultados em reais.
const acordeon = (grupo, ic, titulo, corpo) => `<details class="acc" name="${grupo}"><summary>${icon(ic, { size: 14 })}<span>${titulo}</span><span class="acc-chev">${icon('chevronDown', { size: 15 })}</span></summary><div class="acc-body">${corpo}</div></details>`;

function renderCard(x) {
  const d = x.detalhes;
  const grupo = `acc-${x.projeto_id}`;
  const fatores = x.fatores.map((f) => ({ ...f, contribuicao: f.valor * f.peso }));
  return `
  <article class="rcard" data-projeto="${x.projeto_id}">
    <div class="rhead" data-toggle>
      <span class="seg-ico lg" title="${esc(x.segmento)}" aria-hidden="true">${icon(iconeSegmento(x.segmento), { size: 18 })}</span>
      <div class="rt"><h4>${esc(x.titulo)}</h4><span class="sub">${matchLabel(x.score)} ${esc(x.cliente)} · ${statusDot(x.status)}</span></div>
      <span class="fb">
        <button class="icon-btn sm" data-util="1" title="Útil" aria-label="Útil">${icon('thumbsUp', { size: 16 })}</button>
        <button class="icon-btn sm" data-util="0" title="Não ajudou" aria-label="Não ajudou">${icon('thumbsDown', { size: 16 })}</button>
      </span>
      <span class="chev">${icon('chevronDown', { size: 18 })}</span>
    </div>
    <div class="fb-why hidden"><span>O que não ajudou?</span>${MOTIVOS.map((m) => `<button type="button" class="pick" data-motivo="${esc(m)}">${esc(m)}</button>`).join('')}</div>
    <div class="rbody">
      <div class="facts">
        <span title="Segmento">${icon(iconeSegmento(x.segmento), { size: 15 })}${esc(x.segmento)}</span>
        <span title="Prazo">${icon('clock', { size: 15 })}${d.prazoMeses ? `${d.prazoMeses} meses` : '—'}</span>
        ${d.valor ? `<span title="Preço da proposta">${icon('money', { size: 15 })}${brl(d.valor)}</span>` : d.valor === undefined ? `<span title="O preço e a margem da proposta não aparecem para o seu perfil. Resultados dos cases (ex.: economia gerada para o cliente) aparecem para todos.">${icon('lock', { size: 15 })}preço e margem restritos</span>` : ''}
      </div>
      <p class="why">${esc(x.justificativa)}</p>
      ${x.contatos?.length ? `<p class="contato">${icon('users', { size: 15 })}<span>Quem pode te contar como foi: ${x.contatos.map((c) => `<b>${esc(c.nome)}</b> <small>${esc([c.papel, c.area, c.segmento && `setor ${c.segmento}`].filter(Boolean).join(' · '))}</small>`).join('; ')}</span>
        <button type="button" class="link-btn" data-contato="${esc(x.contatos[0].nome)}" title="Copia uma mensagem pronta para mandar no Teams ou por e-mail">${icon('copy', { size: 13 })}Copiar mensagem</button></p>` : ''}
      ${x.resumo ? `<p class="resumo">${esc(x.resumo)}</p>` : ''}
      <div class="reuse">
        <button type="button" class="btn sm" data-reuse="abrir">${icon('folder', { size: 15 })}Abrir projeto</button>
        ${d.escopo ? `<button type="button" class="btn sm" data-reuse="copiar">${icon('copy', { size: 15 })}Copiar escopo</button>` : ''}
        ${pode('cadastrarProjeto') ? `<button type="button" class="btn sm" data-reuse="base">${icon('duplicate', { size: 15 })}Usar como base</button>` : ''}
        ${GANHO.includes(x.status) ? `<button type="button" class="btn sm" data-reuse="onepage" title="Gerar a one page deste case (cliente anônimo por padrão)">${icon('star', { size: 15 })}One page</button>` : ''}
      </div>
      <div class="accs">
        ${d.resultados || d.licoes || d.escopo ? acordeon(grupo, 'bulb', 'Escopo, resultados e lições', `${d.escopo ? `<h5>Escopo</h5><p>${md(d.escopo)}</p>` : ''}${d.resultados ? `<h5>Resultados</h5><p>${md(d.resultados)}</p>` : ''}${d.licoes ? `<h5>Lições</h5><p>${md(d.licoes)}</p>` : ''}`) : ''}
        ${acordeon(grupo, 'eye', 'Trechos que sustentam a resposta', x.evidencias.map((e) => `<blockquote><small>${esc(tipoLabel(e.tipo))}</small>${md(e.trecho)}</blockquote>`).join(''))}
        ${acordeon(grupo, 'chart', 'Por que apareceu nesta posição', `<p class="muted small">Quanto cada critério somou para a semelhança de ${pct(x.score)} deste projeto.</p>
          <div class="factors">${fatores.map((f) => `<span>${esc(f.fator)}</span><div class="bar" title="${esc(`${f.fator}: nota ${pct(f.valor)} × peso ${pct(f.peso)} = ${pct(f.contribuicao)}`)}"><div style="width:${pct(f.contribuicao)}"></div></div><em>${pct(f.contribuicao)}</em>`).join('')}</div>`)}
      </div>
      ${x.tecnologias.length ? `<div class="tec-tags"><span class="muted small">Tecnologias:</span>${x.tecnologias.map((t) => `<button type="button" class="tec-tag" data-tec="${esc(t)}" title="Ver projetos com ${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}
      <div class="sources"><span class="muted">Fontes:</span>${x.fontes.map((f) => `<a href="#" data-doc="${f.doc_id}" title="${esc(f.arquivo)}">${icon('file', { size: 14 })}${esc(tipoLabel(f.tipo))}</a>`).join('')}</div>
    </div>
  </article>`;
}

function bindAnswer(container, r) {
  bindTyped(container, {
    ask: (q) => { $('#query').value = q; onAsk(); },
    // Links para a ajuda citada na resposta (UC14.2 / UC14.3).
    ajuda: (tipo, secao) => (tipo === 'tecnico' ? showTech(secao) : tipo === 'notas' ? showReleaseNotes(secao) : showGuide(secao)),
    feedback: () => showFeedback(),
    anexar: () => $('#anexar').click(),
    acaoAnexo: (acao, alvo) => {
      if (acao === 'focar') $('#query').focus();
      if (acao === 'enviar') { if (state.anexos?.length) perguntarProjeto(); else toast('O arquivo já foi enviado ou não está mais anexado.'); }
      if (acao === 'criar') { if (state.anexos?.length) criarProjetoComArquivo(alvo); else toast('O arquivo não está mais anexado. Anexe de novo pelo clipe.'); }
    },
  });
  if (r.tipoResposta === 'enviar_arquivo') destinoDoEnvio(container, r.dados);
  $$('.noresult [data-ask]', container).forEach((b) => (b.onclick = () => { $('#query').value = b.dataset.ask; onAsk(); }));
  $$('[data-act]', container).forEach((b) => (b.onclick = () => {
    const last = $$('#chat .msg.user').pop()?.textContent ?? '';
    if (b.dataset.act === 'explorar') { openTab('projetos'); showView('projetos'); }
    if (b.dataset.act === 'sem-contexto') { setFocus(null); $('#query').value = last; onAsk(); }
    if (b.dataset.act === 'nova') { newConversation(); $('#query').value = last; onAsk(); }
  }));
  $$('.rcard', container).forEach((card) => {
    const projeto_id = card.dataset.projeto;
    const x = r.resultados.find((y) => y.projeto_id === projeto_id);
    const evento = (tipo, extra = {}) => api('/api/evento', { tipo, turnoId: r.turnoId, projeto_id, userId: userId(), ...extra });
    let opened = false;
    $('[data-toggle]', card).onclick = (e) => {
      if (e.target.closest('[data-util]')) return;
      card.classList.toggle('open');
      if (card.classList.contains('open') && !opened) { opened = true; evento('abrir_detalhe'); }
    };
    if (x?.expandir) card.classList.add('open');
    $$('[data-doc]', card).forEach((a) => (a.onclick = (e) => {
      e.preventDefault();
      evento('abrir_fonte', { doc_id: a.dataset.doc });
      openDoc(a.dataset.doc);
    }));
    $$('[data-util]', card).forEach((b) => (b.onclick = async () => {
      const util = b.dataset.util === '1';
      await evento('feedback', { util });
      $$('[data-util]', card).forEach((y) => y.classList.toggle('on', y === b));
      $('.fb-why', card).classList.toggle('hidden', util);
      if (util) toast('Obrigado! Isso melhora as próximas buscas.');
    }));
    $$('[data-motivo]', card).forEach((b) => (b.onclick = async () => {
      await evento('feedback_motivo', { motivo: b.dataset.motivo });
      $('.fb-why', card).classList.add('hidden');
      toast('Obrigado! Vamos usar isso para ajustar a busca.');
    }));
    // R19-05: mensagem pronta para falar com quem conduziu o projeto parecido (conta como uso de qualidade nas métricas).
    $$('[data-contato]', card).forEach((b) => (b.onclick = async () => {
      const foco = state.foco;
      await copyText(`Oi, ${b.dataset.contato}! Vi no Radar o projeto "${x.titulo}" (${x.cliente}). Estou ${foco ? `montando a proposta para ${foco.cliente}` : 'preparando uma proposta parecida'} e queria entender como foi: por que ganhamos, o que pesou no preço e o que doeu entre vender e entregar. Podemos conversar 15 minutos?`);
      evento('reaproveitar', { acao: 'contato' });
      toast('Mensagem copiada: cole no Teams ou no e-mail');
    }));
    $$('[data-tec]', card).forEach((b) => (b.onclick = () => { openTab('projetos'); document.dispatchEvent(new CustomEvent('radar:filtrar', { detail: { tecnologias: [b.dataset.tec] } })); }));
    $$('[data-reuse]', card).forEach((b) => (b.onclick = async () => {
      const acao = b.dataset.reuse;
      evento('reaproveitar', { acao });
      if (acao === 'abrir') openProject(projeto_id);
      if (acao === 'copiar') { await copyText(`${x.titulo} (${x.cliente})\n\n${x.detalhes.escopo}`); toast('Escopo copiado'); }
      if (acao === 'base') useAsBase(projeto_id);
      if (acao === 'onepage') openOnePage(projeto_id);
    }));
  });
}

// "Usar como base": abre o cadastro de projeto novo já com segmento, tecnologias, serviços e escopo do projeto escolhido.
async function useAsBase(id) {
  const { projeto: p } = await api(`/api/projeto?id=${encodeURIComponent(id)}&userId=${userId()}`);
  const o = state.foco;
  openProjectForm({
    cliente: o?.cliente ?? '',
    titulo: o?.titulo ?? '',
    segmento: p.segmento,
    tecnologias: p.tecnologias,
    servicos: p.servicos,
    prazo_meses: p.prazo_meses,
    objetivo: p.objetivo,
    descricao: `Baseado em ${p.id} — ${p.titulo} (${p.cliente}).`,
  }, { base: p });
}

// V0.0.4: o filtro roda no servidor e a tabela mostra no máximo 200 linhas (a base do Maná tem milhares de documentos).
// Só carrega com a lista de Documentos aberta; só a resposta da busca mais recente é desenhada.
let docsPedido = 0;
async function loadDocs() {
  if ($('#docs-view').classList.contains('hidden')) return;
  const n = ++docsPedido;
  const f = $('#filter').value.trim();
  const r = await api(`/api/documentos?userId=${userId()}&q=${encodeURIComponent(f)}`);
  if (n !== docsPedido) return;
  state.docs = r;
  renderDocs();
}

function renderDocs() {
  const f = $('#filter').value.trim();
  const { itens: docs = [], total = 0 } = state.docs ?? {};
  $('#docs-total').textContent = total > docs.length ? `Mostrando ${docs.length} de ${total.toLocaleString('pt-BR')} documentos. Escreva no filtro para achar o que procura.` : `${total.toLocaleString('pt-BR')} documento${total === 1 ? '' : 's'}`;
  $('#docs').innerHTML = docs.length ? docs
    .map((d) => `<tr>
      <td><a href="#" data-doc="${d.id}" class="doc-link">${icon('file', { size: 16 })}<span>${esc(d.documento ?? tipoLabel(d.tipo))}<small>${esc(d.cliente)}</small></span></a></td>
      <td><a href="#" data-proj="${d.projeto_id}" class="mono" title="Abrir projeto">${d.projeto_id}</a></td>
      <td>${esc(tipoLabel(d.tipo))}${d.origem === 'upload' ? ` <span title="Enviado por upload">${icon('upload', { size: 13 })}</span>` : ''}</td>
      <td>${trustBadge(d.confianca)}</td></tr>`)
    .join('') : `<tr><td colspan="4" class="empty-state">${icon('search', { size: 28 })}<p>Nenhum documento com “${esc(f)}”</p></td></tr>`;
  $$('[data-doc]', $('#docs')).forEach((a) => (a.onclick = (e) => { e.preventDefault(); openDoc(a.dataset.doc); }));
  $$('[data-proj]', $('#docs')).forEach((a) => (a.onclick = (e) => { e.preventDefault(); openProject(a.dataset.proj); }));
}


// ---- Conversas: memória, salvamento automático (UC05) e favoritas (UC06) ----

// Arquivos ainda anexados valem para a conversa em que foram lidos: numa conversa nova (ou outra), são lidos de novo.
const reanexar = () => (state.anexos ?? []).forEach((f) => { delete f._ctx; delete f._mostrado; });

function newConversation() {
  state.conv = null;
  reanexar();
  pararEdicao();
  const perfil = currentUser()?.perfil;
  const o = state.foco;
  const sugestoes = o
    ? [`Projetos parecidos com ${o.titulo}`, `O que já fizemos para ${o.cliente}?`, 'Que riscos costumam aparecer nesse tipo de projeto?']
    : SUGESTOES[perfil] ?? SUGESTOES.consultor;
  const primeiraVez = !localStorage.getItem(INTRO_KEY);
  const b = state.ctx.base;
  $('#chat').innerHTML = `<div class="welcome">${icon('radar', { size: 44 })}<h2>${o ? `Montando a proposta para ${esc(o.cliente)}?` : 'O que você procura?'}</h2>
    <p class="lead-in">Encontre propostas, cases e lições de ${b.projetos} projetos, sempre com as fontes.</p>
    ${primeiraVez ? `<div class="intro-card">${introSteps()}<div class="intro-actions"><button type="button" id="intro-guide" class="link-btn">${icon('info', { size: 15 })}Ver o guia completo</button><button type="button" id="intro-ok" class="btn sm">${icon('check', { size: 15 })}Entendi</button></div></div>` : ''}
    <div class="suggest">${sugestoes.map((s) => `<button type="button" class="chip-btn">${esc(s)}</button>`).join('')}</div>
    <p class="hint-tipos">${icon('sparkles', { size: 14 })}Peça projetos parecidos, listas, contagens, a ficha de um projeto ou comparações. Anexe um arquivo pelo clipe para eu ler, ou pergunte como usar o Radar.</p></div>`;
  $$('#chat .suggest .chip-btn').forEach((btn) => (btn.onclick = () => { $('#query').value = btn.textContent; onAsk(); }));
  if (primeiraVez) $('#intro-guide').onclick = () => showGuide();
  if (primeiraVez) $('#intro-ok').onclick = () => { localStorage.setItem(INTRO_KEY, '1'); $('.intro-card').remove(); };
  renderMemory();
  renderConvBar();
  highlightConv();
  $('#query').focus();
}

function renderConvBar() {
  const c = state.conv;
  $('#edit-title').disabled = !c;
  $('#conv-title').value = c?.titulo ?? '';
  $('#conv-title').dataset.original = c?.titulo ?? '';
  $('#conv-title').placeholder = 'Nova conversa';
  $('#conv-title').disabled = !c;
  $('#fav-conv').disabled = !c;
  $('#fav-conv').classList.toggle('on', Boolean(c?.favorita));
  $('#fav-conv').title = c?.favorita ? 'Remover dos favoritos' : 'Favoritar';
  $('#fav-conv').setAttribute('aria-pressed', Boolean(c?.favorita));
}

// A memória vale para as próximas perguntas da conversa; "esquecer" começa uma conversa nova.
function renderMemory() {
  const n = Math.min(state.conv?.turnos ?? 0, 8);
  $('#memory').classList.toggle('hidden', !n);
  // Etiqueta compacta (comentário do C19): só o ícone e o número; a explicação fica na dica.
  const txt = `Lembrando ${n} pergunta${n > 1 ? 's' : ''}: as próximas respostas consideram o que já foi perguntado nesta conversa. O X esquece e começa do zero.`;
  $('#memory').innerHTML = `${icon('layers', { size: 13 })}<span class="n">${n}</span><button type="button" class="forget" title="Esquecer e começar do zero" aria-label="Esquecer e começar do zero">${icon('x', { size: 11 })}</button>`;
  $('#memory').title = txt;
  $('#memory').setAttribute('aria-label', txt);
  $('#memory .forget').onclick = newConversation;
}

async function renameConversation() {
  if (!state.conv) return;
  const r = await api('/api/conversa/salvar', { id: state.conv.id, userId: userId(), titulo: $('#conv-title').value });
  Object.assign(state.conv, r);
  renderConvBar();
  loadConversations();
  toast('Conversa renomeada');
}

async function toggleFavorite(id, favorita) {
  const r = await api('/api/conversa/favoritar', { id, userId: userId(), favorita });
  if (state.conv?.id === id) { Object.assign(state.conv, r); renderConvBar(); }
  loadConversations();
}

// Lista de conversas (V0.0.2):
// CR-017: caixas separadas, nesta ordem: Favoritas, Grupos (um por cliente ou proposta, nome livre, recolhíveis), Arquivadas (recolhida) e Recentes (sem grupo).
// CR-004: a estrela só aparece ao passar o mouse, e fica fixa (colorida) nas favoritas.
// CR-018: menu ⋯ de cada conversa com Renomear, Mover para grupo, Arquivar e Excluir.
// CR-035: excluir pede confirmação num diálogo com o título da conversa.
let conversas = [];
const GRUPOS_KEY = 'radar.conversas.gruposAbertos';
const CAIXAS_KEY = 'radar.conversas.caixasAbertas';
const caixasAbertas = () => { try { return new Set(JSON.parse(localStorage.getItem(CAIXAS_KEY)) ?? []); } catch { return new Set(); } };
const gruposAbertos = () => { try { return new Set(JSON.parse(localStorage.getItem(GRUPOS_KEY)) ?? []); } catch { return new Set(); } };
async function loadConversations() {
  const params = new URLSearchParams({ userId: userId(), busca: $('#conv-search').value });
  conversas = await api(`/api/conversas?${params}`);
  const item = (c) => `
      <li data-id="${c.id}" class="${c.favorita ? 'fav' : ''}" title="${c.turnos} pergunta${c.turnos > 1 ? 's' : ''} · ${new Date(c.atualizadaEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}">
        <a href="#" class="open">${c.projetoId ? `<span class="conv-proj" title="Conversa aberta na ficha do projeto ${esc(c.projetoId)}">${esc(c.projetoId)}</span>` : ''}${esc(c.titulo)}</a>
        <button class="icon-btn sm star${c.favorita ? ' on' : ''}" data-fav="${c.favorita ? 0 : 1}" title="${c.favorita ? 'Remover dos favoritos' : 'Favoritar'}" aria-pressed="${c.favorita}">${icon('star', { size: 15 })}</button>
        <button class="icon-btn sm mais" title="Mais opções" aria-label="Mais opções da conversa ${esc(c.titulo)}" aria-haspopup="menu">${icon('more', { size: 15 })}</button>
      </li>`;
  const ativas = conversas.filter((c) => !c.arquivada);
  const favs = ativas.filter((c) => c.favorita);
  // Favorita que está num grupo aparece nos dois lugares: em Favoritas e no bloco do grupo.
  const grupos = [...new Set(ativas.filter((c) => c.grupo).map((c) => c.grupo))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const avulsas = ativas.filter((c) => !c.favorita && !c.grupo);
  const arquivadas = conversas.filter((c) => c.arquivada);
  // Grupos de conversa recolhem e vêm fechados; os abertos ficam guardados no navegador. O grupo da conversa atual abre sozinho.
  const blocoGrupo = (g) => {
    const itens = ativas.filter((c) => c.grupo === g);
    const aberto = gruposAbertos().has(g) || itens.some((c) => c.id === state.conv?.id);
    return `<li class="conv-grupo-sec" role="presentation"><details data-grupo-sec="${esc(g)}"${aberto ? ' open' : ''}><summary>${icon('folder', { size: 14 })}<span>${esc(g)}</span><span class="conv-chev">${icon('chevronDown', { size: 14 })}</span></summary><ul>${itens.map(item).join('')}</ul></details></li>`;
  };
  // Um componente (caixa) para cada tipo: Favoritas, Grupos, Arquivadas (recolhida) e Recentes.
  const caixa = (ic, titulo, n, corpo, extra = '') => `<li class="conv-box${extra}" role="presentation"><div class="conv-box-head">${icon(ic, { size: 14 })}<span>${titulo}</span></div><ul class="conv-box-list">${corpo}</ul></li>`;
  // Favoritas, Grupos e Arquivadas recolhem e começam fechadas (o navegador lembra as abertas); com busca, abrem todas.
  // Recentes fica sempre aberta e ocupa o espaço que sobra, com rolagem própria, para nunca sumir da tela.
  const buscando = Boolean($('#conv-search').value.trim());
  // A caixa que tem a conversa aberta na tela abre sozinha (ex.: conversa de um grupo ou arquivada).
  const contemAtual = (chave) => Boolean(state.conv?.id) && ({ fav: favs, grupos: ativas.filter((c) => c.grupo), arq: arquivadas }[chave] ?? []).some((c) => c.id === state.conv.id);
  const caixaRecolhivel = (chave, ic, titulo, n, corpo) => `<li class="conv-box box-${chave} recolhe" role="presentation"><details data-caixa="${chave}"${buscando || caixasAbertas().has(chave) || contemAtual(chave) ? ' open' : ''}><summary class="conv-box-head">${icon(ic, { size: 14 })}<span>${titulo}</span><span class="conv-chev">${icon('chevronDown', { size: 14 })}</span></summary><ul class="conv-box-list">${corpo}</ul></details></li>`;
  $('#conv-list').innerHTML = conversas.length
    ? (favs.length ? caixaRecolhivel('fav', 'star', 'Favoritas', favs.length, favs.map(item).join('')) : '')
      + (grupos.length ? caixaRecolhivel('grupos', 'folder', 'Grupos', grupos.length, grupos.map(blocoGrupo).join('')) : '')
      + (arquivadas.length ? caixaRecolhivel('arq', 'archive', 'Arquivadas', arquivadas.length, arquivadas.map(item).join('')) : '')
      + (avulsas.length ? caixa('clock', 'Recentes', avulsas.length, avulsas.map(item).join(''), ' box-rec') : '')
    : `<li class="empty">${icon('message', { size: 16 })}${$('#conv-search').value ? 'Nenhuma conversa com essa busca' : 'Suas conversas aparecem aqui'}</li>`;
  $$('#conv-list [data-caixa]').forEach((d) => d.addEventListener('toggle', () => {
    if (buscando) return;
    const abertas = caixasAbertas();
    if (d.open) abertas.add(d.dataset.caixa); else abertas.delete(d.dataset.caixa);
    try { localStorage.setItem(CAIXAS_KEY, JSON.stringify([...abertas])); } catch { /* navegação privada */ }
  }));
  $$('#conv-list [data-grupo-sec]').forEach((d) => d.addEventListener('toggle', () => {
    const abertos = gruposAbertos();
    if (d.open) abertos.add(d.dataset.grupoSec); else abertos.delete(d.dataset.grupoSec);
    try { localStorage.setItem(GRUPOS_KEY, JSON.stringify([...abertos])); } catch { /* navegação privada */ }
  }));
  $$('#conv-list li[data-id]').forEach((li) => {
    const id = li.dataset.id;
    $('.open', li).onclick = (e) => { e.preventDefault(); openConversation(id); };
    $('.star', li).onclick = (e) => toggleFavorite(id, e.currentTarget.dataset.fav === '1');
    $('.mais', li).onclick = (e) => { e.stopPropagation(); abrirMenuConversa(id, e.currentTarget); };
  });
  highlightConv();
}

function fecharMenuConversa() {
  $('#conv-menu')?.remove();
  document.removeEventListener('click', fecharMenuConversa);
}

function abrirMenuConversa(id, botao) {
  fecharMenuConversa();
  const c = conversas.find((x) => x.id === id);
  if (!c) return;
  const grupos = [...new Set(conversas.map((x) => x.grupo).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const menu = document.createElement('div');
  menu.id = 'conv-menu';
  menu.className = 'conv-menu';
  menu.setAttribute('role', 'menu');
  menu.innerHTML = `
    <button type="button" role="menuitem" data-m="renomear">${icon('edit', { size: 14 })}Renomear</button>
    <div class="conv-menu-sec" role="group" aria-label="Mover para grupo"><span>${icon('folder', { size: 14 })}Mover para grupo</span>
      ${grupos.map((g) => `<button type="button" role="menuitemradio" aria-checked="${c.grupo === g}" data-grupo="${esc(g)}">${c.grupo === g ? icon('check', { size: 13 }) : '<i class="sp"></i>'}${esc(g)}</button>`).join('')}
      ${c.grupo ? `<button type="button" role="menuitem" data-grupo="">${'<i class="sp"></i>'}Tirar do grupo</button>` : ''}
      <form class="conv-novo-grupo"><input name="g" maxlength="40" placeholder="Novo grupo (ex.: cliente ou proposta)" aria-label="Nome do novo grupo"><button type="submit" class="icon-btn sm" title="Criar grupo e mover">${icon('plus', { size: 14 })}</button></form>
    </div>
    <button type="button" role="menuitem" data-m="arquivar">${icon('archive', { size: 14 })}${c.arquivada ? 'Desarquivar' : 'Arquivar'}</button>
    <button type="button" role="menuitem" data-m="excluir" class="perigo">${icon('trash', { size: 14 })}Excluir</button>`;
  document.body.appendChild(menu);
  const r = botao.getBoundingClientRect();
  menu.style.top = `${Math.min(r.bottom + 4, innerHeight - menu.offsetHeight - 8)}px`;
  menu.style.left = `${Math.max(8, Math.min(r.right - menu.offsetWidth, innerWidth - menu.offsetWidth - 8))}px`;
  menu.onclick = (e) => e.stopPropagation();
  menu.onkeydown = (e) => { if (e.key === 'Escape') { fecharMenuConversa(); botao.focus(); } };
  setTimeout(() => document.addEventListener('click', fecharMenuConversa), 0);
  const mover = async (grupo) => {
    await api('/api/conversa/grupo', { id, userId: userId(), grupo });
    fecharMenuConversa();
    toast(grupo ? `Conversa movida para "${grupo}"` : 'Conversa tirada do grupo');
    loadConversations();
  };
  $$('[data-grupo]', menu).forEach((b) => (b.onclick = () => mover(b.dataset.grupo)));
  $('.conv-novo-grupo', menu).onsubmit = (e) => { e.preventDefault(); const g = e.target.g.value.trim(); if (g) mover(g); };
  $('[data-m="renomear"]', menu).onclick = () => { fecharMenuConversa(); renomearNaLista(id, botao.closest('li')); };
  $('[data-m="arquivar"]', menu).onclick = async () => {
    await api('/api/conversa/arquivar', { id, userId: userId(), arquivada: !c.arquivada });
    fecharMenuConversa();
    toast(c.arquivada ? 'Conversa desarquivada' : 'Conversa arquivada');
    loadConversations();
  };
  $('[data-m="excluir"]', menu).onclick = () => { fecharMenuConversa(); confirmarExclusao(c); };
  $('button', menu).focus();
}

// Renomear direto na lista: Enter salva, Esc cancela.
// A conversa pode aparecer duas vezes (favorita e no grupo): edita a linha cujo menu foi aberto.
function renomearNaLista(id, linha) {
  const li = linha?.isConnected ? linha : $(`#conv-list li[data-id="${id}"]`);
  const a = li && $('.open', li);
  if (!a) return;
  const input = Object.assign(document.createElement('input'), { value: a.textContent, maxLength: 80, className: 'conv-rename' });
  input.setAttribute('aria-label', 'Novo nome da conversa');
  a.replaceWith(input);
  input.focus();
  input.select();
  let feito = false;
  const fim = async (salvar) => {
    if (feito) return;
    feito = true;
    if (salvar && input.value.trim() && input.value.trim() !== a.textContent) {
      const r = await api('/api/conversa/salvar', { id, userId: userId(), titulo: input.value });
      if (state.conv?.id === id) { Object.assign(state.conv, r); renderConvBar(); }
      toast('Conversa renomeada');
    }
    loadConversations();
  };
  input.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); fim(true); } if (e.key === 'Escape') { e.preventDefault(); fim(false); } };
  input.onblur = () => fim(true);
}

function confirmarExclusao(c) {
  const dlg = $('#dlg-excluir-conv');
  $('#dlg-excluir-titulo', dlg).textContent = c.titulo;
  dlg.returnValue = '';
  dlg.showModal();
  $('[value="cancelar"]', dlg).focus();
  dlg.onclose = async () => {
    if (dlg.returnValue !== 'excluir') return;
    await api('/api/conversa/excluir', { id: c.id, userId: userId() });
    if (state.conv?.id === c.id) newConversation();
    toast('Conversa excluída');
    loadConversations();
  };
}

function highlightConv() {
  $$('#conv-list li[data-id]').forEach((li) => li.classList.toggle('active', li.dataset.id === state.conv?.id));
}

// Reabre a conversa salva com todo o histórico; a memória continua valendo nas próximas perguntas.
async function openConversation(id) {
  const c = await api(`/api/conversa?id=${encodeURIComponent(id)}&userId=${userId()}`);
  state.conv = { id: c.id, titulo: c.titulo, salva: c.salva, favorita: c.favorita, turnos: c.turnos.length };
  reanexar();
  setFocus(c.oportunidadeId ? await api(`/api/foco?id=${encodeURIComponent(c.oportunidadeId)}&userId=${userId()}`).catch(() => null) : null);
  $('#chat').innerHTML = '';
  for (const t of c.turnos) {
    addMsg('user', esc(t.pergunta));
    const el = addMsg('bot', '');
    const r = { ...t.resultado, turnoId: t.turnoId };
    el.innerHTML = renderAnswer(r);
    bindAnswer(el, r);
  }
  renderMemory();
  renderConvBar();
  highlightConv();
  openTab('busca');
}

// "Nova conversa" começa do zero de verdade (CR-007): sem a proposta em foco e sem os arquivos da conversa anterior.
function novaConversaLimpa() {
  setFocus(null);
  state.anexos = [];
  pintarAnexos();
  newConversation();
}

// Outras telas abrem uma conversa nova na aba Perguntar (CR-016, CR-020): opcionalmente com um projeto em foco,
// a pergunta já escrita e, com enviar, já enviada. detail: { foco?, pergunta?, enviar? }
function abrirNovaConversa({ foco = null, pergunta = '', enviar = false } = {}) {
  openTab('busca');
  novaConversaLimpa();
  if (foco) { setFocus(foco); newConversation(); }
  $('#query').value = pergunta;
  atualizarEnviar();
  if (enviar && pergunta.trim()) onAsk();
  else { const q = $('#query'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
}

function setupConversations() {
  $('#new-conv').onclick = novaConversaLimpa;
  document.addEventListener('radar:nova-conversa', (e) => abrirNovaConversa(e.detail ?? {}));
  // CR-077: a conversa da ficha do projeto abre aqui em tela cheia; perguntas feitas na ficha atualizam a lista.
  document.addEventListener('radar:abrir-conversa', (e) => openConversation(e.detail.id));
  document.addEventListener('radar:conversas-mudaram', () => loadConversations());
  $('#fav-conv').onclick = () => state.conv && toggleFavorite(state.conv.id, !state.conv.favorita);
  const layout = $('.chat-layout');
  $('#toggle-convs').onclick = () => layout.classList.toggle('no-side');
  // No celular a lista de conversas é uma gaveta: fecha ao escolher uma conversa ou tocar fora dela.
  const mobile = matchMedia('(max-width: 720px)');
  layout.addEventListener('click', (e) => {
    if (mobile.matches && (e.target === layout || e.target.closest('#new-conv, #conv-list .open'))) layout.classList.remove('no-side');
  });
  // Renomear (CR-034): lápis ao lado do título; Enter salva, Esc cancela e volta o nome anterior.
  $('#conv-title').onkeydown = (e) => {
    if (e.key === 'Enter' && state.conv) { e.preventDefault(); renameConversation(); e.target.blur(); }
    if (e.key === 'Escape') { e.preventDefault(); e.target.value = e.target.dataset.original ?? ''; e.target.blur(); }
  };
  $('#edit-title').onclick = () => { $('#conv-title').focus(); $('#conv-title').select(); };
  // CR-037: botão enviar só com texto; Enter com a caixa vazia não faz nada.
  $('#query').addEventListener('input', atualizarEnviar);
  atualizarEnviar();
  // Com uma proposta em foco, os arquivos anexados já sobem para esse projeto; sem foco, ficam anexados até dizer o projeto.
  $('#anexar').onchange = async (e) => {
    const files = filtrarFormatos([...e.target.files]);
    e.target.value = '';
    if (!files.length) return;
    if (state.foco) {
      $('#chat .welcome')?.remove();
      addMsg('user', `<span class="anexos-msg">${files.map((f) => `${icon('paperclip', { size: 12 })}${esc(f.name)}`).join(' ')}</span>`);
      await enviarParaConversa({ id: state.foco.id, titulo: state.foco.titulo, cliente: state.foco.cliente }, files);
      return;
    }
    state.anexos = [...(state.anexos ?? []), ...files];
    pintarAnexos();
    $('#query').focus();
  };
  $('#editando-cancelar').onclick = () => { pararEdicao(); $('#query').value = ''; atualizarEnviar(); };
  // CR-035: clicar fora do diálogo de excluir cancela.
  $('#dlg-excluir-conv').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close('cancelar'); });
  $('#conv-search').oninput = loadConversations;
}

init();
