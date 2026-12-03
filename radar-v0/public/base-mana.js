// Base real do Maná: etiqueta no topo (de quando é a foto) e importação da planilha pelo gestor.
// A importação substitui a base inteira; o servidor guarda só o banco e o índice, nunca a planilha.

import { $, esc, state, userId, pode, onUserChange, dateBR, toast } from './common.js';
import { icon } from './icons.js';

function pintarEtiqueta() {
  const b = $('#base-badge');
  const m = state.ctx?.base?.mana;
  b.classList.toggle('hidden', !m);
  if (!m) return;
  b.innerHTML = `${icon('files', { size: 14 })}Maná · ${dateBR(m.importadoEm)}`;
  b.title = `Base real do Maná (${m.projetos.toLocaleString('pt-BR')} propostas), importada em ${new Date(m.importadoEm).toLocaleString('pt-BR')}. É uma foto: não se atualiza sozinha. Uso exclusivo do MVP Radar.`;
  $('#versao').title = 'Notas da versão · base real do Maná';
}

export function initBaseMana() {
  const sync = () => $('[data-menu=mana]').classList.toggle('hidden', !pode('importarBase'));
  sync();
  onUserChange(sync);
  pintarEtiqueta();
}

const numero = (n) => Number(n ?? 0).toLocaleString('pt-BR');
const lista = (obj, max) => {
  const e = Object.entries(obj ?? {});
  return e.length ? `${e.slice(0, max).map(([k, n]) => `${esc(k)} (${numero(n)})`).join(', ')}${e.length > max ? '…' : ''}` : '—';
};

function resumo(r) {
  const rej = Object.entries(r.rejeitadas ?? {});
  const masc = (r.mascarados ?? []).map((m) => `${numero(m.quantidade)} ${m.tipo}`).join(', ');
  return `<dl class="mana-kv">
    <dt>Linhas lidas</dt><dd>${numero(r.linhas)} (aba "${esc(r.aba)}")</dd>
    <dt>Propostas importadas</dt><dd>${numero(r.projetos)}</dd>
    <dt>Por status</dt><dd>${Object.entries(r.status ?? {}).map(([s, n]) => `${esc(s)}: ${numero(n)}`).join(' · ')}</dd>
    ${r.repetidas ? `<dt>proposal_id repetido</dt><dd>${numero(r.repetidas)} (ficou a linha atualizada por último)</dd>` : ''}
    ${rej.length ? `<dt>Linhas ignoradas</dt><dd>${rej.map(([m, n]) => `${numero(n)} ${esc(m)}`).join('; ')}</dd>` : ''}
    <dt>Sem valor em R$</dt><dd>${numero(r.sem_valor_em_reais)} (vazio ou em outra moeda: ficam fora das somas)</dd>
    <dt>Segmentos</dt><dd>${lista(r.segmentos, 8)}</dd>
    ${r.contas ? `<dt>Contas</dt><dd>${numero(r.contas.total)}: ${numero(r.contas.inferidas)} com segmento deduzido, ${numero(r.contas.curadas)} pela lista do gestor, ${numero(r.contas.sem_pistas)} sem segmento</dd>` : ''}
    <dt>Serviços</dt><dd>${lista(r.servicos, 8)}</dd>
    ${Object.values(r.multivalorados ?? {}).some(Boolean) ? `<dt>Células com vários valores</dt><dd>${Object.entries(r.multivalorados).filter(([, n]) => n).map(([c, n]) => `${esc(c)}: ${numero(n)}`).join(' · ')}</dd>` : ''}
    ${r.ofertas_nao_mapeadas?.length ? `<dt>Ofertas sem tradução</dt><dd>${r.ofertas_nao_mapeadas.slice(0, 15).map((t) => `${esc(t.termo)} (${numero(t.n)})`).join(', ')}${r.ofertas_nao_mapeadas.length > 15 ? '…' : ''} <span class="muted">(ficam só no texto da ficha)</span></dd>` : ''}
    <dt>Dados mascarados</dt><dd>${masc || 'nenhum'}</dd>
    ${r.documentos_preservados ? `<dt>Documentos mantidos</dt><dd>${numero(r.documentos_preservados)} enviados por usuários</dd>` : ''}
    ${r.colunas_ignoradas?.length ? `<dt>Colunas não usadas</dt><dd>${r.colunas_ignoradas.map(esc).join(', ')}</dd>` : ''}
    <dt>Tempo</dt><dd>${r.segundos} s</dd>
  </dl>`;
}

export function showImportarMana() {
  let dlg = $('#dlg-mana');
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.id = 'dlg-mana';
    dlg.className = 'wide';
    dlg.setAttribute('aria-labelledby', 'mana-h');
    document.body.append(dlg);
  }
  const atual = state.ctx?.base?.mana;
  dlg.innerHTML = `<form method="dialog">
    <header class="dlg-head"><div><span class="sub">Base do Radar</span><h3 id="mana-h">Importar base do Maná</h3></div><button type="submit" class="icon-btn" title="Fechar">${icon('x')}</button></header>
    <p>Envie o arquivo <b>radar_mvp_mana.xlsx</b> da pasta do IBISA. A importação <b>substitui a base inteira</b> deste ambiente${atual ? ` (hoje: ${numero(atual.projetos)} propostas, importadas em ${dateBR(atual.importadoEm)})` : ' (hoje: dados simulados)'}.</p>
    <ul class="muted small">
      <li>O Radar guarda só o banco e o índice de busca. A planilha não fica no servidor.</li>
      <li>E-mails, telefones e documentos nos textos são mascarados antes de gravar.</li>
      <li>Valores e margens aparecem só para quem pode ver valores.</li>
      <li>Documentos já enviados para propostas do Maná continuam numa nova importação.</li>
    </ul>
    <label class="mana-arquivo">Planilha (.xlsx)<input type="file" id="mana-arquivo" accept=".xlsx" required></label>
    <div id="mana-saida" aria-live="polite"></div>
    <details class="mana-segmentos"${atual ? '' : ' hidden'}>
      <summary>Segmento por conta</summary>
      <p class="muted small">O Maná não tem segmento: o Radar deduz um por conta, pelo nome do cliente, pela área e pelas ofertas. Para corrigir,
        baixe a lista, ajuste a coluna <b>segmento</b> e envie de volta. Vale na próxima importação. A lista tem nomes de clientes: não a compartilhe.</p>
      <div class="dialog-actions">
        <a class="btn" id="mana-contas" href="/api/admin/contas-mana?userId=${encodeURIComponent(userId())}">${icon('download', { size: 16 })}Baixar contas (.csv)</a>
        <label class="btn">${icon('upload', { size: 16 })}Enviar lista corrigida<input type="file" id="mana-seg" accept=".csv,.txt" hidden></label>
      </div>
      <div id="mana-seg-saida" aria-live="polite"></div>
    </details>
    <div class="dialog-actions">
      <button type="submit" class="btn">Fechar</button>
      <button type="button" class="btn primary" id="mana-enviar">${icon('upload', { size: 16 })}Importar e substituir</button>
    </div>
  </form>`;
  const saida = $('#mana-saida', dlg);
  const btn = $('#mana-enviar', dlg);
  $('#mana-seg', dlg).onchange = async (ev) => {
    const f = ev.target.files[0];
    const out = $('#mana-seg-saida', dlg);
    if (!f) return;
    try {
      const res = await fetch(`/api/admin/segmentos-conta?userId=${encodeURIComponent(userId())}`, { method: 'POST', headers: { 'Content-Type': 'text/csv' }, body: f });
      const r = await res.json().catch(() => ({ erro: `O servidor respondeu ${res.status}.` }));
      if (!res.ok) throw new Error(r.erro ?? `O servidor respondeu ${res.status}.`);
      const fora = Object.keys(r.desconhecidos ?? {});
      out.innerHTML = `<p><b>${numero(r.contas)} contas</b> com segmento definido (${numero(r.total)} no total). Importe a planilha de novo para aplicar.</p>${fora.length ? `<p class="error">Segmentos não reconhecidos, ignorados: ${fora.map(esc).join(', ')}.</p>` : ''}`;
    } catch (err) {
      out.innerHTML = `<p class="error">${esc(err.message)}</p>`;
    }
    ev.target.value = '';
  };
  btn.onclick = async () => {
    const f = $('#mana-arquivo', dlg).files[0];
    if (!f) { saida.innerHTML = '<p class="error">Escolha a planilha.</p>'; return; }
    btn.disabled = true;
    btn.textContent = 'Importando… (pode levar alguns minutos)';
    saida.innerHTML = '';
    try {
      const res = await fetch(`/api/admin/importar-mana?userId=${encodeURIComponent(userId())}&nome=${encodeURIComponent(f.name)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: f,
      });
      const r = await res.json().catch(() => ({ erro: `O servidor respondeu ${res.status}.` }));
      if (!res.ok) throw new Error(r.erro ?? `O servidor respondeu ${res.status}.`);
      saida.innerHTML = `<p><b>Base substituída.</b> Recarregue a página para ver os dados novos.</p>${resumo(r)}`;
      btn.textContent = 'Recarregar a página';
      btn.disabled = false;
      btn.onclick = () => location.reload();
      toast('Base do Maná importada.');
    } catch (err) {
      saida.innerHTML = `<p class="error">${esc(err.message)}</p>`;
      btn.disabled = false;
      btn.innerHTML = `${icon('upload', { size: 16 })}Importar e substituir`;
    }
  };
  dlg.showModal();
}
