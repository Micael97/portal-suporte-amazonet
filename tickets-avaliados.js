const SHEET_ID = '18_IbqsgdguStBp39QOHUjRzH2kc3iPfXv0GueAQDtl0';
const SHEET_NAME = 'CHAT NOTA';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, m => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[m]));

const norm = (s) => String(s ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/\s+/g, ' ')
  .trim();

const toISO = (dt) => dt
  ? `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
  : '';

const dayBR = (iso) => (iso && iso.includes('-')) ? iso.split('-').reverse().join('/') : '—';

function addDaysISO(iso, delta) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + delta);
  return toISO(dt);
}

function parseGviz(text) {
  const a = text.indexOf('{'), b = text.lastIndexOf('}');
  if (a === -1 || b === -1) throw new Error('Resposta inválida do Google Sheets.');
  const json = JSON.parse(text.slice(a, b + 1));
  if (json.status === 'error') throw new Error(json.errors?.[0]?.detailed_message || 'Erro no Sheets.');
  return json.table || { cols: [], rows: [] };
}

function parseDate(cell) {
  if (!cell) return null;
  if (typeof cell.v === 'string') {
    const g = cell.v.match(/Date\((\d+),(\d+),(\d+)(?:,(\d+),(\d+),(\d+))?\)/);
    if (g) return new Date(+g[1], +g[2], +g[3], +(g[4] || 0), +(g[5] || 0), +(g[6] || 0));
  }
  const txt = String(cell.f || cell.v || '').trim();
  const br = txt.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (br) return new Date(br[3].length === 2 ? 2000 + +br[3] : +br[3], +br[2] - 1, +br[1]);
  const iso = txt.match(/(\d{4})-(\d{2})-(\d{2})/);
  return iso ? new Date(+iso[1], +iso[2] - 1, +iso[3]) : null;
}

const cTxt = (r, i) => (i < 0 || !r?.c?.[i]) ? '' : String(r.c[i].f ?? r.c[i].v ?? '').trim();

function parseNota(cell) {
  if (!cell) return null;
  if (typeof cell.v === 'number' && cell.v >= 1 && cell.v <= 5) return Math.round(cell.v);
  const txt = String(cell.f ?? cell.v ?? '').trim();
  const m = txt.match(/[1-5]/);
  return m ? Number(m[0]) : null;
}

function findColIdx(cols, keywords, fallback = -1) {
  const labels = (cols || []).map(c => norm(c.label));
  for (const kw of keywords) {
    const idx = labels.findIndex(l => l.includes(kw));
    if (idx >= 0) return idx;
  }
  return fallback;
}

async function fetchChatNotas(startISO, endISO, force = false) {
  const bust = force ? `&_=${Date.now()}` : '';
  const base = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(SHEET_NAME)}`;

  const metaRes = await fetch(`${base}&tq=${encodeURIComponent('select C limit 1')}${bust}`);
  const dType = parseGviz(await metaRes.text()).cols?.[0]?.type || 'string';
  const endNextISO = addDaysISO(endISO, 1);

  let q = 'select *';
  let serverFiltered = false;
  if (dType === 'date') {
    q = `select * where C >= date '${startISO}' and C <= date '${endISO}'`;
    serverFiltered = true;
  } else if (dType === 'datetime') {
    q = `select * where C >= datetime '${startISO} 00:00:00' and C < datetime '${endNextISO} 00:00:00'`;
    serverFiltered = true;
  }

  let table = parseGviz(await (await fetch(`${base}&tq=${encodeURIComponent(q)}${bust}`)).text());
  if (serverFiltered && !table.rows.length) {
    const fb = parseGviz(await (await fetch(`${base}&tq=${encodeURIComponent('select * limit 15000')}${bust}`)).text());
    if (fb.rows.length) table = fb;
  }
  return table;
}

function notaBadge(nota) {
  if (nota === 5) return '<span class="px-2 py-0.5 rounded bg-emerald-950/70 border border-emerald-700 text-emerald-300 font-bold">★ 5</span>';
  if (nota === 4) return '<span class="px-2 py-0.5 rounded bg-sky-950/70 border border-sky-700 text-sky-300 font-bold">★ 4</span>';
  if (nota === 3) return '<span class="px-2 py-0.5 rounded bg-amber-950/70 border border-amber-700 text-amber-300 font-bold">★ 3</span>';
  if (nota === 2 || nota === 1) return `<span class="px-2 py-0.5 rounded bg-rose-950/70 border border-rose-700 text-rose-300 font-bold">★ ${nota}</span>`;
  return '<span class="text-slate-500">—</span>';
}

export function initTicketsAvaliados({ container }) {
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

  container.innerHTML = `
    <div class="space-y-4">
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div>
            <h2 class="text-sm font-extrabold text-white uppercase tracking-wide">Tickets Avaliados — Helpdesk (Chat Nota)</h2>
            <p class="text-[11px] text-slate-400">Consulta exclusiva da liderança com todas as avaliações registradas na aba CHAT NOTA.</p>
          </div>
          <button id="ta-refresh" type="button" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
            Atualizar
          </button>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 items-end">
          <div>
            <label for="ta-start" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Data Inicial</label>
            <input id="ta-start" type="date" value="${state.startISO}" class="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100" />
          </div>
          <div>
            <label for="ta-end" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Data Final</label>
            <input id="ta-end" type="date" value="${state.endISO}" class="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100" />
          </div>
          <div>
            <label for="ta-agent" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Agente</label>
            <select id="ta-agent" class="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100">
              <option value="TODOS">Todos os Agentes</option>
            </select>
          </div>
          <div>
            <label for="ta-nota" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Nota</label>
            <select id="ta-nota" class="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100">
              <option value="TODAS">Todas as Notas</option>
              <option value="5">★ 5 Estrelas</option>
              <option value="4">★ 4 Estrelas</option>
              <option value="3">★ 3 Estrelas</option>
              <option value="2">★ 2 Estrelas</option>
              <option value="1">★ 1 Estrela</option>
              <option value="BAIXAS">Críticas (1 a 3 ★)</option>
            </select>
          </div>
          <div>
            <label for="ta-search" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Buscar</label>
            <input id="ta-search" type="text" placeholder="Ticket, cliente, texto..." class="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100" />
          </div>
          <div>
            <button id="ta-apply" type="button" class="w-full px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white transition">
              Consultar
            </button>
          </div>
        </div>
      </div>

      <div id="ta-kpis" class="grid grid-cols-2 lg:grid-cols-4 gap-3"></div>
      <div id="ta-body"></div>
    </div>
  `;

  const inpStart = container.querySelector('#ta-start');
  const inpEnd = container.querySelector('#ta-end');
  const selAgent = container.querySelector('#ta-agent');
  const selNota = container.querySelector('#ta-nota');
  const inpSearch = container.querySelector('#ta-search');
  const kpisEl = container.querySelector('#ta-kpis');
  const bodyEl = container.querySelector('#ta-body');

  function renderTable() {
    const q = norm(state.search);
    const filtered = state.records.filter(r => {
      if (state.agentFilter !== 'TODOS' && r.agente !== state.agentFilter) return false;
      if (state.notaFilter === 'BAIXAS' && (r.nota === null || r.nota > 3)) return false;
      if (['1', '2', '3', '4', '5'].includes(state.notaFilter) && String(r.nota) !== state.notaFilter) return false;
      if (q && !norm(`${r.agente} ${r.ticket} ${r.cliente} ${r.tabulacao} ${r.comentario}`).includes(q)) return false;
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
              <th class="py-2.5 px-3">Cliente</th>
              <th class="py-2.5 px-3 text-center">Nota</th>
              <th class="py-2.5 px-3">Tabulação / Motivo</th>
              <th class="py-2.5 px-3">Comentário</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/80">
            ${filtered.map(r => `
              <tr class="hover:bg-slate-800/40 transition">
                <td class="py-2 px-3 text-slate-300 whitespace-nowrap">${esc(r.dataBR)}</td>
                <td class="py-2 px-3 font-semibold text-white whitespace-nowrap">${esc(r.agente)}</td>
                <td class="py-2 px-3 text-cyan-300 font-mono whitespace-nowrap">${esc(r.ticket || '—')}</td>
                <td class="py-2 px-3 text-slate-300 max-w-[180px] truncate" title="${esc(r.cliente)}">${esc(r.cliente || '—')}</td>
                <td class="py-2 px-3 text-center whitespace-nowrap">${notaBadge(r.nota)}</td>
                <td class="py-2 px-3 text-slate-400 max-w-[180px] truncate" title="${esc(r.tabulacao)}">${esc(r.tabulacao || '—')}</td>
                <td class="py-2 px-3 text-slate-300 max-w-[260px] truncate" title="${esc(r.comentario)}">${esc(r.comentario || '—')}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  async function load(force = false) {
    state.startISO = inpStart.value;
    state.endISO = inpEnd.value;
    bodyEl.innerHTML = `<div class="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-xs text-slate-400">Carregando tickets avaliados (${dayBR(state.startISO)} a ${dayBR(state.endISO)})...</div>`;

    try {
      const table = await fetchChatNotas(state.startISO, state.endISO, force);
      const cols = table.cols || [];

      const idxAgente = findColIdx(cols, ['agente', 'atendente', 'analista', 'usuario', 'operador'], 0);
      const idxData = findColIdx(cols, ['data', 'inicio', 'criacao', 'abertura'], 2);
      const idxNota = findColIdx(cols, ['nota', 'avaliacao', 'estrela', 'csat'], 20);
      const idxTicket = findColIdx(cols, ['protocolo', 'ticket', 'chamado', 'codigo', 'id'], 1);
      const idxCliente = findColIdx(cols, ['cliente', 'contato', 'consumidor', 'nome cliente'], -1);
      const idxTab = findColIdx(cols, ['tabulacao', 'motivo', 'assunto', 'categoria'], 9);
      const idxComent = findColIdx(cols, ['comentario', 'observacao', 'feedback', 'justificativa', 'mensagem'], -1);

      const records = [];
      const agentsSet = new Set();

      (table.rows || []).forEach(r => {
        const dt = parseDate(r.c?.[idxData]);
        const iso = toISO(dt);
        if (!iso || iso < state.startISO || iso > state.endISO) return;

        const agente = cTxt(r, idxAgente);
        if (!agente || norm(agente) === 'bot service account') return;

        const nota = parseNota(r.c?.[idxNota]);
        if (nota === null) return;

        agentsSet.add(agente);
        records.push({
          iso,
          dataBR: dayBR(iso),
          agente,
          ticket: idxTicket >= 0 ? cTxt(r, idxTicket) : '',
          cliente: idxCliente >= 0 ? cTxt(r, idxCliente) : '',
          nota,
          tabulacao: idxTab >= 0 ? cTxt(r, idxTab) : '',
          comentario: idxComent >= 0 ? cTxt(r, idxComent) : ''
        });
      });

      records.sort((a, b) => b.iso.localeCompare(a.iso) || a.agente.localeCompare(b.agente, 'pt-BR'));
      state.records = records;

      const prevAgent = selAgent.value;
      const agentsSorted = [...agentsSet].sort((a, b) => a.localeCompare(b, 'pt-BR'));
      selAgent.innerHTML = `<option value="TODOS">Todos os Agentes (${agentsSorted.length})</option>` +
        agentsSorted.map(a => `<option value="${esc(a)}">${esc(a)}</option>`).join('');
      if (agentsSorted.includes(prevAgent)) selAgent.value = prevAgent;
      else state.agentFilter = 'TODOS';

      renderTable();
    } catch (err) {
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
