import { esc, norm, toISO, dayBR, addDaysISO, validateDateRange } from './shared/utils.js';
import { loadHybridTicketsForRange } from './shared/bi-hybrid.js';
import { isLikelyDateOrNumber } from './shared/bi-firebase.js';

function parseNota(cell) {
  if (!cell) return null;
  if (typeof cell.v === 'number') {
    return (cell.v >= 1 && cell.v <= 5) ? Math.round(cell.v) : null;
  }
  const txt = String(cell.f ?? cell.v ?? '').trim();
  const m = txt.match(/(?:^|[^\d])([1-5])(?:[.,]\d+)?(?:[^\d]|$)/);
  return m ? Math.round(Number(m[1])) : null;
}

function notaBadge(nota) {
  if (nota === 5) return '<span class="px-2 py-0.5 rounded bg-emerald-950/70 border border-emerald-700 text-emerald-300 font-bold">★ 5</span>';
  if (nota === 4) return '<span class="px-2 py-0.5 rounded bg-sky-950/70 border border-sky-700 text-sky-300 font-bold">★ 4</span>';
  if (nota === 3) return '<span class="px-2 py-0.5 rounded bg-amber-950/70 border border-amber-700 text-amber-300 font-bold">★ 3</span>';
  if (nota === 2 || nota === 1) return `<span class="px-2 py-0.5 rounded bg-rose-950/70 border border-rose-700 text-rose-300 font-bold">★ ${nota}</span>`;
  return '<span class="text-slate-500">—</span>';
}

let activeStopper = null;

export function stopTicketsAvaliados() {
  if (typeof activeStopper === 'function') {
    activeStopper();
    activeStopper = null;
  }
}

export function initTicketsAvaliados({ container }) {
  stopTicketsAvaliados();
  if (!container) return;

  const todayISO = toISO(new Date());
  const yesterdayISO = addDaysISO(todayISO, -1);

  const state = {
    startISO: addDaysISO(yesterdayISO, -6),
    endISO: yesterdayISO,
    agentFilter: 'TODOS',
    notaFilter: 'TODAS',
    search: '',
    records: []
  };

  let requestId = 0;
  let disposed = false;

  activeStopper = () => {
    disposed = true;
    requestId++;
  };

  container.innerHTML = `
    <div class="space-y-4">
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="text-sm font-extrabold text-white uppercase tracking-wide">Tickets Avaliados</h2>
              <span id="ta-source-badge" class="hidden inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border"></span>
            </div>
            <p class="text-[11px] text-slate-400">Avaliações registradas em CHAT NOTA.</p>
          </div>
          <button id="ta-refresh" type="button" class="h-8 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
            Atualizar
          </button>
        </div>

        <div class="flex flex-wrap items-end gap-2">
          <div class="flex items-end gap-1.5">
            <div>
              <label for="ta-start" class="block text-[10px] font-bold uppercase text-slate-400 mb-0.5">Início</label>
              <input id="ta-start" type="date" value="${state.startISO}" class="w-[126px] h-8 px-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100" />
            </div>
            <span class="text-[11px] text-slate-500 pb-1.5">a</span>
            <div>
              <label for="ta-end" class="block text-[10px] font-bold uppercase text-slate-400 mb-0.5">Fim</label>
              <input id="ta-end" type="date" value="${state.endISO}" class="w-[126px] h-8 px-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100" />
            </div>
          </div>
          <div>
            <label for="ta-agent" class="block text-[10px] font-bold uppercase text-slate-400 mb-0.5">Agente</label>
            <select id="ta-agent" class="w-[150px] h-8 px-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100">
              <option value="TODOS">Todos</option>
            </select>
          </div>
          <div>
            <label for="ta-nota" class="block text-[10px] font-bold uppercase text-slate-400 mb-0.5">Nota</label>
            <select id="ta-nota" class="w-[132px] h-8 px-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100">
              <option value="TODAS">Todas</option>
              <option value="5">★ 5 Estrelas</option>
              <option value="4">★ 4 Estrelas</option>
              <option value="3">★ 3 Estrelas</option>
              <option value="2">★ 2 Estrelas</option>
              <option value="1">★ 1 Estrela</option>
              <option value="BAIXAS">Críticas (1–3 ★)</option>
            </select>
          </div>
          <div class="flex-1 min-w-[160px]">
            <label for="ta-search" class="block text-[10px] font-bold uppercase text-slate-400 mb-0.5">Buscar</label>
            <input id="ta-search" type="text" placeholder="Ticket, agente ou comentário..." class="w-full h-8 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100" />
          </div>
          <button id="ta-apply" type="button" class="h-8 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white transition">
            Consultar
          </button>
        </div>
      </div>

      <div id="ta-notice" class="hidden rounded-xl border border-amber-700/60 bg-amber-950/35 px-4 py-3 text-xs text-amber-200"></div>
      <div id="ta-kpis" class="grid grid-cols-2 lg:grid-cols-4 gap-3"></div>
      <div id="ta-body"></div>
    </div>
  `;

  const inpStart = container.querySelector('#ta-start');
  const inpEnd = container.querySelector('#ta-end');
  const selAgent = container.querySelector('#ta-agent');
  const selNota = container.querySelector('#ta-nota');
  const inpSearch = container.querySelector('#ta-search');
  const sourceBadgeEl = container.querySelector('#ta-source-badge');
  const noticeEl = container.querySelector('#ta-notice');
  const kpisEl = container.querySelector('#ta-kpis');
  const bodyEl = container.querySelector('#ta-body');

  function updateSourceBadge({ source, fbMaxDate, fbCount, sheetsCount }) {
    if (!sourceBadgeEl) return;
    if (source === 'firebase') {
      sourceBadgeEl.className = 'inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
      sourceBadgeEl.textContent = `⚡ Firebase${fbMaxDate ? ` • até ${dayBR(fbMaxDate)}` : ''}`;
    } else if (source === 'hybrid') {
      sourceBadgeEl.className = 'inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border bg-sky-500/15 text-sky-300 border-sky-500/35';
      sourceBadgeEl.textContent = `⚡ Firebase (${fbCount}) + Planilha (${sheetsCount})`;
    } else {
      sourceBadgeEl.className = 'inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border bg-slate-800 text-slate-300 border-slate-700';
      sourceBadgeEl.textContent = '📄 Planilha (mês ainda não importado)';
    }
  }

  function renderTable() {
    const q = norm(state.search);
    const filtered = state.records.filter(r => {
      if (state.agentFilter !== 'TODOS' && r.agente !== state.agentFilter) return false;
      if (state.notaFilter === 'BAIXAS' && (r.nota === null || r.nota > 3)) return false;
      if (['1', '2', '3', '4', '5'].includes(state.notaFilter) && String(r.nota) !== state.notaFilter) return false;
      if (q && !norm(`${r.agente} ${r.ticket} ${r.comentario}`).includes(q)) return false;
      return true;
    });

    const total = filtered.length;
    const validNotas = filtered.filter(r => r.nota !== null);
    const media = validNotas.length ? (validNotas.reduce((a, b) => a + b.nota, 0) / validNotas.length) : 0;
    const positivas = validNotas.filter(r => r.nota >= 4).length;
    const criticas = validNotas.filter(r => r.nota <= 3).length;

    kpisEl.innerHTML = `
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
        <p class="text-[10px] font-bold uppercase text-slate-400">Tickets Avaliados</p>
        <p class="text-xl font-extrabold text-white mt-1">${total}</p>
        <p class="text-[10px] text-slate-400">${dayBR(state.startISO)} a ${dayBR(state.endISO)}</p>
      </div>
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
        <p class="text-[10px] font-bold uppercase text-slate-400">Nota Média</p>
        <p class="text-xl font-extrabold ${media >= 4.5 ? 'text-emerald-300' : media >= 4 ? 'text-amber-300' : 'text-rose-300'} mt-1">${validNotas.length ? media.toFixed(2) : '—'}</p>
        <p class="text-[10px] text-slate-400">Meta Helpdesk: ≥ 4,50</p>
      </div>
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
        <p class="text-[10px] font-bold uppercase text-slate-400">Positivas (4–5 ★)</p>
        <p class="text-xl font-extrabold text-emerald-300 mt-1">${positivas}</p>
        <p class="text-[10px] text-slate-400">${validNotas.length ? `${((positivas / validNotas.length) * 100).toFixed(0)}%` : '0%'} das notas</p>
      </div>
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
        <p class="text-[10px] font-bold uppercase text-slate-400">Críticas (1–3 ★)</p>
        <p class="text-xl font-extrabold ${criticas > 0 ? 'text-rose-300' : 'text-emerald-300'} mt-1">${criticas}</p>
        <p class="text-[10px] text-slate-400">Prioridade para auditoria</p>
      </div>
    `;

    if (!filtered.length) {
      bodyEl.innerHTML = `<div class="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-xs text-slate-400">Nenhum ticket avaliado encontrado para os filtros aplicados.</div>`;
      return;
    }

    bodyEl.innerHTML = `
      <div class="rounded-xl border border-slate-800 bg-slate-900 overflow-x-auto">
        <table class="w-full text-left border-collapse text-xs">
          <thead>
            <tr class="bg-slate-800/80 text-slate-300 text-[10px] uppercase">
              <th class="py-2.5 px-3">Data</th>
              <th class="py-2.5 px-3">Agente</th>
              <th class="py-2.5 px-3">Ticket / Protocolo</th>
              <th class="py-2.5 px-3 text-center">Nota</th>
              <th class="py-2.5 px-3">Comentário</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/80">
            ${filtered.map(r => `
              <tr class="hover:bg-slate-800/40 transition">
                <td class="py-2 px-3 text-slate-300 whitespace-nowrap">${esc(r.dataBR)}</td>
                <td class="py-2 px-3 font-semibold text-white whitespace-nowrap">${esc(r.agente)}</td>
                <td class="py-2 px-3 text-cyan-300 font-mono whitespace-nowrap">${esc(r.ticket || '—')}</td>
                <td class="py-2 px-3 text-center whitespace-nowrap">${notaBadge(r.nota)}</td>
                <td class="py-2 px-3 text-slate-300 max-w-[360px] truncate" title="${esc(r.comentario)}">${esc(r.comentario || '—')}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  async function load(force = false) {
    const myReq = ++requestId;
    const startISO = inpStart.value;
    const endISO = inpEnd.value;
    const dateErr = validateDateRange(startISO, endISO);
    if (dateErr) {
      kpisEl.innerHTML = '';
      noticeEl.classList.add('hidden');
      bodyEl.innerHTML = `<div class="rounded-xl border border-amber-700 bg-amber-950/40 p-5 text-xs text-amber-200">${esc(dateErr)}</div>`;
      return;
    }

    state.startISO = startISO;
    state.endISO = endISO;
    noticeEl.classList.add('hidden');
    bodyEl.innerHTML = `<div class="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-xs text-slate-400">Carregando tickets avaliados (${dayBR(startISO)} a ${dayBR(endISO)})...</div>`;

    try {
      const res = await loadHybridTicketsForRange(startISO, endISO, { force });
      if (disposed || myReq !== requestId) return;

      updateSourceBadge(res);

      const badDays = res.unresolvedCorruptedDays || [];
      if (badDays.length) {
        const listBR = badDays.map(dayBR).join(', ');
        noticeEl.innerHTML = `<strong>Reenvio necessário no Firebase (${esc(listBR)}):</strong> esse(s) dia(s) foram gravados antes da correção com a data no lugar do nome do agente e foram ocultados automaticamente. Basta subir novamente a planilha <strong>CHAT NOTA</strong> desse dia em <em>Importar Dados</em> (modo Mesclar) para gravar os nomes corretos no Firebase.`;
        noticeEl.classList.remove('hidden');
      } else {
        noticeEl.classList.add('hidden');
      }

      const records = (res.records || []).filter(r => r.agente && !isLikelyDateOrNumber(r.agente));
      const agentsSet = new Set();
      records.forEach(r => { if (r.agente) agentsSet.add(r.agente); });

      state.records = records;

      const prevAgent = selAgent.value;
      const agentsSorted = [...agentsSet].sort((a, b) => a.localeCompare(b, 'pt-BR'));
      selAgent.innerHTML = `<option value="TODOS">Todos os Agentes (${agentsSorted.length})</option>` +
        agentsSorted.map(a => `<option value="${esc(a)}">${esc(a)}</option>`).join('');
      if (agentsSorted.includes(prevAgent)) selAgent.value = prevAgent;
      else state.agentFilter = 'TODOS';

      renderTable();
    } catch (err) {
      if (disposed || myReq !== requestId) return;
      kpisEl.innerHTML = '';
      bodyEl.innerHTML = `<div class="rounded-xl border border-rose-800 bg-rose-950/40 p-5 text-xs text-rose-200"><strong>Erro ao carregar Tickets Avaliados:</strong> ${esc(err.message)}</div>`;
    }
  }

  container.querySelector('#ta-apply').addEventListener('click', () => load(false));
  container.querySelector('#ta-refresh').addEventListener('click', () => load(true));
  selAgent.addEventListener('change', () => { state.agentFilter = selAgent.value; renderTable(); });
  selNota.addEventListener('change', () => { state.notaFilter = selNota.value; renderTable(); });
  inpSearch.addEventListener('input', () => { state.search = inpSearch.value; renderTable(); });

  load(false);
}
