const SHEET_ID = '18_IbqsgdguStBp39QOHUjRzH2kc3iPfXv0GueAQDtl0';
const CACHE_PREFIX = 'amz_relatorio_v1_';

// Ajuste aqui se o nome exato de alguma aba na planilha for diferente
const SHEETS = {
  chat: 'CHAT',
  chatNota: 'CHAT NOTA',
  ligRecebida: 'LIG. RECEBIDA',
  ligEfetuada: 'LIG. EFETUADA',
  ligTabulacao: 'LIG. TABULAÇÃO',
  ligNota: 'LIG. NOTA',
  hubsoft: 'HUBSOFT'
};

const HELPDESK_AGENTS = [
  'domingos farias', 'iane brito', 'lucas bentes', 'luis amaral',
  'matheus tavares', 'murilo costa', 'rodolfo silva', 'giovanna galvao',
  'geovana galvao', 'juan santos', 'jesue leao', 'jesue silva'
];

const TELE_AGENTS = [
  'antonio freitas', 'evely castro', 'jean silva',
  'matheus jovino', 'vitoria silva', 'lucas fonseca'
];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const readCache = (k) => { try { const r = localStorage.getItem(k); return r ? JSON.parse(r) : null; } catch { return null; } };
const writeCache = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

function matchesTeam(name, list) {
  const n = norm(name);
  if (!n) return false;
  return list.some(t => {
    if (n.includes(t) || t.includes(n)) return true;
    const p = t.split(' ');
    return p.length >= 2 && n.includes(p[0]) && n.includes(p[p.length - 1]);
  });
}

async function ensureChartJS() {
  if (window.Chart) return window.Chart;
  await new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.4/dist/chart.umd.min.js';
    s.onload = res;
    s.onerror = () => rej(new Error('Falha ao carregar Chart.js.'));
    document.head.appendChild(s);
  });
  return window.Chart;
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
  const br = txt.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (br) return new Date(br[3].length === 2 ? 2000 + +br[3] : +br[3], +br[2] - 1, +br[1], +(br[4] || 0), +(br[5] || 0));
  const iso = txt.match(/(\d{4})-(\d{2})-(\d{2})/);
  return iso ? new Date(+iso[1], +iso[2] - 1, +iso[3]) : null;
}

function parseMins(cell) {
  if (!cell) return null;
  if (Array.isArray(cell.v) && cell.v.length >= 2) return (+cell.v[0] || 0) * 60 + (+cell.v[1] || 0) + (+cell.v[2] || 0) / 60;
  if (typeof cell.v === 'string') {
    const g = cell.v.match(/Date\(\d+,\d+,\d+,(\d+),(\d+),(\d+)\)/);
    if (g) return +g[1] * 60 + +g[2] + +g[3] / 60;
  }
  const m = String(cell.f || cell.v || '').trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (m) return +m[1] * 60 + +m[2] + (+(m[3] || 0) / 60);
  const n = Number(cell.v);
  return (!Number.isNaN(n) && n > 0 && n < 1) ? n * 1440 : null;
}

function fmtHMS(mins) {
  if (!mins || mins <= 0) return '00:00:00';
  const sec = Math.round(mins * 60);
  return [Math.floor(sec / 3600), Math.floor((sec % 3600) / 60), sec % 60].map(n => String(n).padStart(2, '0')).join(':');
}

const dayKey = (dt) => dt ? `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}` : '';
const dayBR = (k) => { const [y, m, d] = k.split('-'); return `${d}/${m}/${y}`; };
const colIdx = (cols, kws) => { const lb = cols.map(c => norm(c.label)); for (const kw of kws) { const i = lb.findIndex(l => l.includes(kw)); if (i >= 0) return i; } return -1; };
const cTxt = (r, i) => (i < 0 || !r?.c?.[i]) ? '' : String(r.c[i].f ?? r.c[i].v ?? '').trim();
const cNum = (r, i) => { if (i < 0 || !r?.c?.[i]) return null; const v = r.c[i].v; if (typeof v === 'number') return v; const n = parseFloat(String(v || '').replace(',', '.')); return Number.isNaN(n) ? null : n; };
const topN = (obj, n = 10) => Object.entries(obj).filter(([k, v]) => k && v > 0).sort((a, b) => b[1] - a[1]).slice(0, n);

async function fetchSheet(sheetName, force = false) {
  const bust = force ? `&_=${Date.now()}` : '';
  const base = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(sheetName)}`;
  const meta = parseGviz(await (await fetch(`${base}&tq=${encodeURIComponent('select * limit 1')}${bust}`)).text());
  const dIdx = colIdx(meta.cols, ['data', 'inicio', 'criacao', 'dia', 'abertura', 'fechamento']);
  const dCol = dIdx >= 0 ? meta.cols[dIdx] : null;

  let q = 'select *';
  if (dCol && (dCol.type === 'date' || dCol.type === 'datetime')) {
    const cut = new Date(); cut.setDate(cut.getDate() - 40);
    q = `select * where ${dCol.id} >= date '${dayKey(cut)}'`;
  }
  const tbl = parseGviz(await (await fetch(`${base}&tq=${encodeURIComponent(q)}${bust}`)).text());
  if (!tbl.rows.length && q !== 'select *') {
    return parseGviz(await (await fetch(`${base}&tq=${encodeURIComponent('select *')}${bust}`)).text());
  }
  return tbl;
}

function getWindow(dates, period) {
  const sorted = [...new Set(dates.filter(Boolean))].sort();
  if (!sorted.length) return { keys: [], start: '', end: '' };
  const end = sorted[sorted.length - 1];
  const [y, m, d] = end.split('-').map(Number);
  const endDt = new Date(y, m - 1, d);
  const startDt = new Date(endDt);
  startDt.setDate(startDt.getDate() - (period === 'diario' ? 0 : period === 'semanal' ? 6 : 30));
  const keys = [];
  for (let cur = new Date(startDt); cur <= endDt; cur.setDate(cur.getDate() + 1)) keys.push(dayKey(cur));
  return { keys, start: dayKey(startDt), end };
}

function aggHubsoft(hub, keySet, teamList) {
  const hDate = colIdx(hub.cols, ['data', 'abertura', 'criacao', 'dia']);
  const hAg = colIdx(hub.cols, ['agente', 'atendente', 'usuario', 'operador', 'responsavel', 'nome']);
  const hTp = colIdx(hub.cols, ['tipo', 'assunto', 'categoria']);
  const hMt = colIdx(hub.cols, ['motivo', 'fechamento', 'solucao']);
  const hCd = colIdx(hub.cols, ['cidade', 'municipio', 'local']);

  const agent = {}, tipo = {}, motivo = {}, cidade = {};
  let total = 0;
  hub.rows.forEach(r => {
    if (!keySet.has(dayKey(parseDate(r.c?.[hDate])))) return;
    const ag = cTxt(r, hAg);
    if (ag && !matchesTeam(ag, teamList)) return;
    total++;
    if (ag) agent[ag] = (agent[ag] || 0) + 1;
    const tp = cTxt(r, hTp); if (tp) tipo[tp] = (tipo[tp] || 0) + 1;
    const mt = cTxt(r, hMt); if (mt) motivo[mt] = (motivo[mt] || 0) + 1;
    const cd = cTxt(r, hCd); if (cd) cidade[cd] = (cidade[cd] || 0) + 1;
  });
  return { total, agent: topN(agent, 12), tipo: topN(tipo), motivo: topN(motivo), cidade: topN(cidade) };
}

function aggStars(tbl, keySet) {
  const nDate = colIdx(tbl.cols, ['data', 'dia', 'abertura', 'inicio']);
  const nVal = colIdx(tbl.cols, ['nota', 'avalia', 'estrela', 'csat']);
  const stars = { '5 Estrelas': 0, '4 Estrelas': 0, '3 Estrelas': 0, '2 Estrelas': 0, '1 Estrela': 0 };
  let sum = 0, cnt = 0;
  tbl.rows.forEach(r => {
    if (!keySet.has(dayKey(parseDate(r.c?.[nDate])))) return;
    const v = cNum(r, nVal);
    if (v === null || v < 1 || v > 5) return;
    const rd = Math.round(v);
    stars[rd === 1 ? '1 Estrela' : `${rd} Estrelas`]++;
    sum += v; cnt++;
  });
  return { stars, avg: cnt ? (sum / cnt).toFixed(2) : '—', cnt };
}

function buildHelpdesk(tables, period) {
  const chat = tables.chat || { cols: [], rows: [] };
  const cDate = colIdx(chat.cols, ['data', 'inicio', 'abertura', 'dia']);
  const cHour = colIdx(chat.cols, ['hora', 'horario']);
  const cAgent = colIdx(chat.cols, ['agente', 'atendente', 'analista', 'operador', 'usuario', 'nome']);
  const cTab = colIdx(chat.cols, ['tabula', 'motivo', 'assunto', 'categoria', 'tag']);
  const cTma = colIdx(chat.cols, ['tma', 'duracao', 'tempo medio atendimento']);
  const cTmr = colIdx(chat.cols, ['tmr', 'tme', 'espera', 'primeira resposta']);

  const rows = [];
  chat.rows.forEach(r => {
    const dt = parseDate(r.c?.[cDate]);
    const dk = dayKey(dt);
    if (!dk) return;
    let hr = dt ? dt.getHours() : null;
    if (cHour >= 0 && r.c?.[cHour]) {
      const m = parseMins(r.c[cHour]);
      if (m !== null) hr = Math.floor(m / 60);
      else { const hm = cTxt(r, cHour).match(/(\d{1,2})[:h]/); if (hm) hr = +hm[1]; }
    }
    rows.push({ dk, hr, agent: cTxt(r, cAgent), tab: cTxt(r, cTab), tma: parseMins(r.c?.[cTma]), tmr: parseMins(r.c?.[cTmr]) });
  });

  const win = getWindow(rows.map(r => r.dk), period);
  const keySet = new Set(win.keys);
  const byDay = Object.fromEntries(win.keys.map(k => [k, { liq: 0, tr: 0, tmaS: 0, tmaC: 0, tmrS: 0, tmrC: 0 }]));
  const byHour = {};
  for (let h = 7; h <= 22; h++) byHour[`${String(h).padStart(2, '0')}h`] = 0;

  const byAgent = {}, byTab = {};
  let liq = 0, tr = 0, slaOk = 0, slaTot = 0, tmaS = 0, tmaC = 0, tmrS = 0, tmrC = 0;

  rows.forEach(r => {
    if (!keySet.has(r.dk)) return;
    const isTr = norm(r.tab).includes('transfer');
    if (isTr) { byDay[r.dk].tr++; tr++; } else { byDay[r.dk].liq++; liq++; }
    if (r.tma !== null && r.tma >= 0) {
      byDay[r.dk].tmaS += r.tma; byDay[r.dk].tmaC++; tmaS += r.tma; tmaC++; slaTot++;
      if (r.tma <= 30) slaOk++;
    }
    if (r.tmr !== null && r.tmr >= 0) {
      byDay[r.dk].tmrS += r.tmr; byDay[r.dk].tmrC++; tmrS += r.tmr; tmrC++;
    }
    if (r.hr !== null && r.hr >= 7 && r.hr <= 22) byHour[`${String(r.hr).padStart(2, '0')}h`]++;
    if (r.agent) {
      if (!byAgent[r.agent]) byAgent[r.agent] = { liq: 0, tr: 0 };
      if (isTr) byAgent[r.agent].tr++; else byAgent[r.agent].liq++;
    }
    if (r.tab) byTab[r.tab] = (byTab[r.tab] || 0) + 1;
  });

  const aval = aggStars(tables.chatNota || { cols: [], rows: [] }, keySet);
  const hub = aggHubsoft(tables.hubsoft || { cols: [], rows: [] }, keySet, HELPDESK_AGENTS);
  const bruto = liq + tr;

  return {
    win,
    kpis: [
      { label: 'Atendimento Líquido', value: liq.toLocaleString('pt-BR'), sub: bruto ? `${((liq / bruto) * 100).toFixed(1)}% do bruto` : '—', accent: 'text-cyan-300' },
      { label: 'Transferências', value: tr.toLocaleString('pt-BR'), sub: bruto ? `${((tr / bruto) * 100).toFixed(1)}% do bruto` : '—', accent: 'text-amber-300' },
      { label: 'Total Bruto Chat', value: bruto.toLocaleString('pt-BR'), sub: `Hubsoft: ${hub.total.toLocaleString('pt-BR')}`, accent: 'text-white' },
      { label: 'TMA Médio', value: fmtHMS(tmaC ? tmaS / tmaC : 0), sub: slaTot ? `SLA ≤30m: ${((slaOk / slaTot) * 100).toFixed(1)}%` : '—', accent: 'text-blue-300' },
      { label: 'TMR Médio', value: fmtHMS(tmrC ? tmrS / tmrC : 0), sub: aval.cnt ? `Nota média: ${aval.avg}` : 'Sem notas', accent: 'text-emerald-300' }
    ],
    daily: win.keys.map(k => ({
      label: dayBR(k).slice(0, 5),
      liq: byDay[k].liq,
      tr: byDay[k].tr,
      tma: byDay[k].tmaC ? +(byDay[k].tmaS / byDay[k].tmaC).toFixed(2) : 0,
      tmr: byDay[k].tmrC ? +(byDay[k].tmrS / byDay[k].tmrC).toFixed(2) : 0
    })),
    byHour,
    agentList: Object.entries(byAgent).sort((a, b) => (b[1].liq + b[1].tr) - (a[1].liq + a[1].tr)),
    stars: aval.stars,
    byTab: topN(byTab),
    hub
  };
}

function buildTele(tables, period) {
  const rec = tables.ligRecebida || { cols: [], rows: [] };
  const efe = tables.ligEfetuada || { cols: [], rows: [] };
  const tab = tables.ligTabulacao || { cols: [], rows: [] };

  const extractCalls = (tbl) => {
    const dI = colIdx(tbl.cols, ['data', 'dia', 'inicio']);
    const aI = colIdx(tbl.cols, ['agente', 'operador', 'atendente', 'usuario', 'nome']);
    const tI = colIdx(tbl.cols, ['tma', 'duracao', 'tempo']);
    return tbl.rows.map(r => ({ dk: dayKey(parseDate(r.c?.[dI])), ag: cTxt(r, aI), tma: parseMins(r.c?.[tI]) })).filter(x => x.dk);
  };

  const recRows = extractCalls(rec);
  const efeRows = extractCalls(efe);
  const win = getWindow([...recRows, ...efeRows].map(r => r.dk), period);
  const keySet = new Set(win.keys);
  const byDay = Object.fromEntries(win.keys.map(k => [k, { rec: 0, efe: 0, tmaS: 0, tmaC: 0 }]));
  const byAgent = {};
  let totRec = 0, totEfe = 0, tmaS = 0, tmaC = 0;

  const acc = (list, field) => list.forEach(r => {
    if (!keySet.has(r.dk)) return;
    byDay[r.dk][field]++;
    if (field === 'rec') totRec++; else totEfe++;
    if (r.tma !== null && r.tma >= 0) { byDay[r.dk].tmaS += r.tma; byDay[r.dk].tmaC++; tmaS += r.tma; tmaC++; }
    if (r.ag) byAgent[r.ag] = (byAgent[r.ag] || 0) + 1;
  });
  acc(recRows, 'rec');
  acc(efeRows, 'efe');

  const tDate = colIdx(tab.cols, ['data', 'dia', 'inicio']);
  const tName = colIdx(tab.cols, ['tabula', 'motivo', 'assunto', 'categoria']);
  const byTab = {};
  tab.rows.forEach(r => {
    if (!keySet.has(dayKey(parseDate(r.c?.[tDate])))) return;
    const lb = cTxt(r, tName);
    if (lb) byTab[lb] = (byTab[lb] || 0) + 1;
  });

  const aval = aggStars(tables.ligNota || { cols: [], rows: [] }, keySet);
  const hub = aggHubsoft(tables.hubsoft || { cols: [], rows: [] }, keySet, TELE_AGENTS);

  return {
    win,
    kpis: [
      { label: 'Lig. Recebidas', value: totRec.toLocaleString('pt-BR'), sub: 'Atendimentos receptivos', accent: 'text-orange-300' },
      { label: 'Lig. Efetuadas', value: totEfe.toLocaleString('pt-BR'), sub: 'Contatos ativos', accent: 'text-blue-300' },
      { label: 'Total Ligações', value: (totRec + totEfe).toLocaleString('pt-BR'), sub: `Hubsoft: ${hub.total.toLocaleString('pt-BR')}`, accent: 'text-white' },
      { label: 'TMA Médio', value: fmtHMS(tmaC ? tmaS / tmaC : 0), sub: 'Tempo médio de ligação', accent: 'text-rose-300' },
      { label: 'Avaliação Média', value: aval.avg, sub: `${aval.cnt} avaliações`, accent: 'text-emerald-300' }
    ],
    daily: win.keys.map(k => ({
      label: dayBR(k).slice(0, 5),
      rec: byDay[k].rec,
      efe: byDay[k].efe,
      tma: byDay[k].tmaC ? +(byDay[k].tmaS / byDay[k].tmaC).toFixed(2) : 0
    })),
    byAgent: topN(byAgent, 12),
    stars: aval.stars,
    byTab: topN(byTab),
    hub
  };
}

export function initRelatorio(container) {
  if (!container) return;

  let activeSector = 'helpdesk';
  let activePeriod = 'semanal';
  let charts = [];
  const rawCache = {};

  container.innerHTML = `
    <div class="space-y-4">
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-3 flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2">
          <div id="rel-sector-tabs" class="flex items-center gap-1.5">
            <button data-sector="helpdesk" class="rel-sec-btn px-4 py-2 rounded-lg text-xs font-bold bg-blue-600 text-white transition">Helpdesk</button>
            <button data-sector="teleoperadores" class="rel-sec-btn px-4 py-2 rounded-lg text-xs font-semibold bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800 transition">Teleoperadores</button>
          </div>
          <div class="h-5 w-px bg-slate-800 hidden sm:block"></div>
          <div id="rel-period-tabs" class="flex items-center gap-1.5">
            <button data-period="diario" class="rel-per-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800 transition">Diário</button>
            <button data-period="semanal" class="rel-per-btn px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-800 text-blue-300 border border-blue-500/60 transition">Semanal (7d)</button>
            <button data-period="mensal" class="rel-per-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800 transition">Mensal (31d)</button>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <span id="rel-period-badge" class="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-300"></span>
          <button id="rel-refresh" type="button" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">Atualizar</button>
        </div>
      </div>
      <div id="rel-alert" class="hidden rounded-xl border px-4 py-3 text-xs"></div>
      <div id="rel-body" class="space-y-4"></div>
    </div>`;

  const bodyEl = container.querySelector('#rel-body');
  const alertEl = container.querySelector('#rel-alert');
  const badgeEl = container.querySelector('#rel-period-badge');

  const clearCharts = () => { charts.forEach(c => { try { c.destroy(); } catch {} }); charts = []; };
  const card = (id, title, sub = '', full = false) => `
    <div class="rounded-xl border border-slate-800 bg-slate-900 p-4 flex flex-col gap-2 ${full ? 'lg:col-span-2' : ''}">
      <div><h3 class="text-xs font-extrabold uppercase tracking-wider text-white">${esc(title)}</h3>${sub ? `<p class="text-[11px] text-slate-400">${esc(sub)}</p>` : ''}</div>
      <div class="relative w-full ${full ? 'h-72' : 'h-64'}"><canvas id="${id}"></canvas></div>
    </div>`;

  const addChart = (Chart, id, cfg) => {
    const el = container.querySelector(`#${id}`);
    if (el) charts.push(new Chart(el, cfg));
  };

  const hBar = (Chart, id, entries, color) => addChart(Chart, id, {
    type: 'bar',
    data: { labels: entries.map(e => e[0]), datasets: [{ data: entries.map(e => e[1]), backgroundColor: color, borderRadius: 4, maxBarThickness: 22 }] },
    options: {
      indexAxis: 'y', responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { x: { grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } }, y: { grid: { display: false }, ticks: { color: '#e2e8f0', font: { size: 10 } } } }
    }
  });

  const doughnut = (Chart, id, stars) => addChart(Chart, id, {
    type: 'doughnut',
    data: { labels: Object.keys(stars), datasets: [{ data: Object.values(stars), backgroundColor: ['#22c55e', '#38bdf8', '#facc15', '#fb923c', '#ef4444'], borderColor: '#0f172a', borderWidth: 2 }] },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'right', labels: { color: '#cbd5e1', font: { size: 11 }, boxWidth: 12 } } } }
  });

  async function render(ds) {
    const Chart = await ensureChartJS();
    clearCharts();
    badgeEl.textContent = ds.win.start ? `Período: ${dayBR(ds.win.start)} a ${dayBR(ds.win.end)}` : 'Sem datas';

    const kpis = `<div class="grid grid-cols-2 md:grid-cols-5 gap-3">${ds.kpis.map(k => `
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
        <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400 truncate">${esc(k.label)}</p>
        <p class="text-lg font-extrabold ${k.accent} mt-1 truncate">${esc(k.value)}</p>
        <p class="text-[10px] text-slate-400 mt-0.5 truncate">${esc(k.sub)}</p>
      </div>`).join('')}</div>`;

    if (activeSector === 'helpdesk') {
      bodyEl.innerHTML = `${kpis}<div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        ${card('ch-main', 'Atendimento Líquido × Transferência + TMA / TMR', 'Duas barras separadas: somente líquido vs. somente transferência', true)}
        ${card('ch-hour', 'Distribuição por Hora (07h às 22h)', 'Volume de atendimentos por faixa horária')}
        ${card('ch-stars', 'Avaliação (Estrelas)', 'Notas registradas na aba CHAT NOTA')}
        ${card('ch-agent', 'Atendimento Chat por Agente', 'Líquido vs. Transferência por colaborador')}
        ${card('ch-hub-ag', 'Atendimento Hubsoft por Agente', 'Equipe Helpdesk na aba HUBSOFT')}
        ${card('ch-tab', 'Tabulação (Top 10)', 'Principais motivos tabulados')}
        ${card('ch-cid', 'Atendimento por Cidade Hubsoft (Top 10)', 'Demanda por município')}
        ${card('ch-tipo', 'Tipo de Atendimento Hubsoft (Top 10)', 'Classificação dos chamados')}
        ${card('ch-mot', 'Motivo de Fechamento Hubsoft (Top 10)', 'Causas de encerramento')}
      </div>`;

      addChart(Chart, 'ch-main', {
        type: 'bar',
        data: {
          labels: ds.daily.map(d => d.label),
          datasets: [
            { label: 'Atendimento Líquido', data: ds.daily.map(d => d.liq), backgroundColor: '#06b6d4', borderRadius: 4, yAxisID: 'y' },
            { label: 'Transferência', data: ds.daily.map(d => d.tr), backgroundColor: '#f59e0b', borderRadius: 4, yAxisID: 'y' },
            { label: 'TMA (min)', data: ds.daily.map(d => d.tma), type: 'line', borderColor: '#38bdf8', backgroundColor: '#38bdf8', tension: 0.3, yAxisID: 'y1', pointRadius: 3 },
            { label: 'TMR (min)', data: ds.daily.map(d => d.tmr), type: 'line', borderColor: '#10b981', backgroundColor: '#10b981', tension: 0.3, yAxisID: 'y1', pointRadius: 3 }
          ]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: { legend: { labels: { color: '#cbd5e1', font: { size: 11 } } } },
          scales: {
            x: { grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
            y: { position: 'left', grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
            y1: { position: 'right', grid: { display: false }, ticks: { color: '#38bdf8', font: { size: 10 }, callback: v => `${v}m` } }
          }
        }
      });

      addChart(Chart, 'ch-hour', {
        type: 'bar',
        data: { labels: Object.keys(ds.byHour), datasets: [{ data: Object.values(ds.byHour), backgroundColor: '#06b6d4', borderRadius: 4 }] },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false }, ticks: { color: '#94a3b8', font: { size: 10 } } }, y: { grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } } } }
      });

      doughnut(Chart, 'ch-stars', ds.stars);

      addChart(Chart, 'ch-agent', {
        type: 'bar',
        data: {
          labels: ds.agentList.map(a => a[0]),
          datasets: [
            { label: 'Líquido', data: ds.agentList.map(a => a[1].liq), backgroundColor: '#06b6d4', borderRadius: 4 },
            { label: 'Transferência', data: ds.agentList.map(a => a[1].tr), backgroundColor: '#f59e0b', borderRadius: 4 }
          ]
        },
        options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { color: '#cbd5e1', font: { size: 10 } } } }, scales: { x: { grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } }, y: { grid: { display: false }, ticks: { color: '#e2e8f0', font: { size: 10 } } } } }
      });

      hBar(Chart, 'ch-hub-ag', ds.hub.agent, '#0ea5e9');
      hBar(Chart, 'ch-tab', ds.byTab, '#0891b2');
      hBar(Chart, 'ch-cid', ds.hub.cidade, '#06b6d4');
      hBar(Chart, 'ch-tipo', ds.hub.tipo, '#38bdf8');
      hBar(Chart, 'ch-mot', ds.hub.motivo, '#0e7490');
    } else {
      bodyEl.innerHTML = `${kpis}<div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        ${card('ch-main', 'Atendimento Lig. Recebida e Efetuada + TMA', 'Comparativo de ligações receptivas, ativas e TMA médio', true)}
        ${card('ch-stars', 'Avaliação (Estrelas)', 'Notas registradas na aba LIG. NOTA')}
        ${card('ch-agent', 'Atendimento por Agente', 'Total de ligações por teleoperador')}
        ${card('ch-hub-ag', 'Atendimento Hubsoft por Agente', 'Equipe Teleoperadores na aba HUBSOFT')}
        ${card('ch-tab', 'Tabulação (Top 10)', 'Principais motivos tabulados')}
        ${card('ch-cid', 'Atendimento por Cidade Hubsoft (Top 10)', 'Demanda por município')}
        ${card('ch-tipo', 'Tipo de Atendimento Hubsoft (Top 10)', 'Classificação dos chamados')}
        ${card('ch-mot', 'Motivo de Fechamento Hubsoft (Top 10)', 'Causas de encerramento')}
      </div>`;

      addChart(Chart, 'ch-main', {
        type: 'bar',
        data: {
          labels: ds.daily.map(d => d.label),
          datasets: [
            { label: 'Lig. Recebida', data: ds.daily.map(d => d.rec), backgroundColor: '#f97316', borderRadius: 4, yAxisID: 'y' },
            { label: 'Lig. Efetuada', data: ds.daily.map(d => d.efe), backgroundColor: '#2563eb', borderRadius: 4, yAxisID: 'y' },
            { label: 'TMA (min)', data: ds.daily.map(d => d.tma), type: 'line', borderColor: '#f43f5e', backgroundColor: '#f43f5e', tension: 0.3, yAxisID: 'y1', pointRadius: 3 }
          ]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: { legend: { labels: { color: '#cbd5e1', font: { size: 11 } } } },
          scales: {
            x: { grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
            y: { position: 'left', grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
            y1: { position: 'right', grid: { display: false }, ticks: { color: '#f43f5e', font: { size: 10 }, callback: v => `${v}m` } }
          }
        }
      });

      doughnut(Chart, 'ch-stars', ds.stars);
      hBar(Chart, 'ch-agent', ds.byAgent, '#f97316');
      hBar(Chart, 'ch-hub-ag', ds.hub.agent, '#fb923c');
      hBar(Chart, 'ch-tab', ds.byTab, '#ea580c');
      hBar(Chart, 'ch-cid', ds.hub.cidade, '#f97316');
      hBar(Chart, 'ch-tipo', ds.hub.tipo, '#fb923c');
      hBar(Chart, 'ch-mot', ds.hub.motivo, '#c2410c');
    }
  }

  function syncButtons() {
    container.querySelectorAll('.rel-sec-btn').forEach(b => {
      const act = b.dataset.sector === activeSector;
      b.className = act ? 'rel-sec-btn px-4 py-2 rounded-lg text-xs font-bold bg-blue-600 text-white transition' : 'rel-sec-btn px-4 py-2 rounded-lg text-xs font-semibold bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800 transition';
    });
    container.querySelectorAll('.rel-per-btn').forEach(b => {
      const act = b.dataset.period === activePeriod;
      b.className = act ? 'rel-per-btn px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-800 text-blue-300 border border-blue-500/60 transition' : 'rel-per-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800 transition';
    });
  }

  async function load(force = false) {
    syncButtons();
    alertEl.classList.add('hidden');
    const cKey = `${CACHE_PREFIX}${activeSector}_${activePeriod}`;
    const cached = !force ? readCache(cKey) : null;
    if (cached) await render(cached);
    else { clearCharts(); bodyEl.innerHTML = `<div class="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-xs text-slate-400">Carregando bases de ${activeSector === 'helpdesk' ? 'Helpdesk' : 'Teleoperadores'}...</div>`; }

    try {
      const keys = activeSector === 'helpdesk' ? ['chat', 'chatNota', 'hubsoft'] : ['ligRecebida', 'ligEfetuada', 'ligTabulacao', 'ligNota', 'hubsoft'];
      const warns = [];
      await Promise.all(keys.map(async k => {
        if (!force && rawCache[k]) return;
        try { rawCache[k] = await fetchSheet(SHEETS[k], force); }
        catch (e) { warns.push(`Aba "${SHEETS[k]}": ${e.message}`); rawCache[k] = { cols: [], rows: [] }; }
      }));

      const ds = activeSector === 'helpdesk' ? buildHelpdesk(rawCache, activePeriod) : buildTele(rawCache, activePeriod);
      writeCache(cKey, ds);
      await render(ds);

      if (warns.length) {
        alertEl.className = 'rounded-xl border border-amber-700 bg-amber-950/40 text-amber-200 px-4 py-3 text-xs';
        alertEl.innerHTML = `<strong>Atenção:</strong> ${esc(warns.join(' | '))}. Ajuste os nomes em <code>SHEETS</code> no topo de <code>relatorio.js</code>.`;
        alertEl.classList.remove('hidden');
      }
    } catch (e) {
      if (!cached) bodyEl.innerHTML = `<div class="rounded-xl border border-rose-800 bg-rose-950/40 p-5 text-xs text-rose-200"><strong>Erro:</strong> ${esc(e.message)}</div>`;
    }
  }

  container.querySelector('#rel-sector-tabs').addEventListener('click', e => { const b = e.target.closest('.rel-sec-btn'); if (b && b.dataset.sector !== activeSector) { activeSector = b.dataset.sector; load(false); } });
  container.querySelector('#rel-period-tabs').addEventListener('click', e => { const b = e.target.closest('.rel-per-btn'); if (b && b.dataset.period !== activePeriod) { activePeriod = b.dataset.period; load(false); } });
  container.querySelector('#rel-refresh').addEventListener('click', () => load(true));
  load(false);
}
