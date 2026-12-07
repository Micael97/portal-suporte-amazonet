const SHEET_ID = '18_IbqsgdguStBp39QOHUjRzH2kc3iPfXv0GueAQDtl0';

const SHEETS = {
  agentesBase: 'AGENTES BASE',
  chat: 'CHAT',
  chatNota: 'CHAT NOTA',
  ligRecebida: 'LIG. RECEBIDA',
  ligEfetuada: 'LIG. EFETUADA',
  ligNota: 'LIG. NOTA',
  hubsoft: 'HUBSOFT'
};

const LEADERS = ['TODAS', 'MICAEL', 'LEONARDO', 'WILL', 'LUCAS GABRIEL'];
const TEAMS = [
  { id: 'TODAS', label: 'Todas as Equipes' },
  { id: 'MICAEL', label: 'Equipe Micael / Equipe 2' },
  { id: 'LEONARDO', label: 'Equipe Leonardo / Equipe 1' }
];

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

function buildDateKeys(startISO, endISO) {
  const keys = [];
  if (!startISO || !endISO || startISO > endISO) return keys;
  const [sy, sm, sd] = startISO.split('-').map(Number);
  const [ey, em, ed] = endISO.split('-').map(Number);
  const endDt = new Date(ey, em - 1, ed);
  for (let cur = new Date(sy, sm - 1, sd); cur <= endDt; cur.setDate(cur.getDate() + 1)) {
    keys.push(toISO(cur));
    if (keys.length > 366) break;
  }
  return keys;
}

function isSunday(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).getDay() === 0;
}

function fmtHMS(mins) {
  if (!mins || mins <= 0 || Number.isNaN(mins)) return '00:00:00';
  const sec = Math.round(mins * 60);
  return [Math.floor(sec / 3600), Math.floor((sec % 3600) / 60), sec % 60]
    .map(n => String(n).padStart(2, '0')).join(':');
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

function parseMins(cell) {
  if (!cell) return null;
  if (Array.isArray(cell.v) && cell.v.length >= 2) {
    return (+cell.v[0] || 0) * 60 + (+cell.v[1] || 0) + (+cell.v[2] || 0) / 60;
  }
  if (typeof cell.v === 'string') {
    const g = cell.v.match(/Date\(\d+,\d+,\d+,(\d+),(\d+),(\d+)\)/);
    if (g) return +g[1] * 60 + +g[2] + +g[3] / 60;
  }
  const txt = String(cell.f || cell.v || '').trim();
  const hms = txt.match(/^(\d{1,3}):(\d{2}):(\d{2})$/);
  if (hms) return +hms[1] * 60 + +hms[2] + (+hms[3] / 60);
  const hm = txt.match(/^(\d{1,2}):(\d{2})$/);
  if (hm) return +hm[1] * 60 + +hm[2];
  const n = typeof cell.v === 'number' ? cell.v : parseFloat(txt.replace(',', '.'));
  if (!Number.isNaN(n) && n > 0) return n < 1 ? n * 1440 : n;
  return null;
}

const cTxt = (r, i) => (i < 0 || !r?.c?.[i]) ? '' : String(r.c[i].f ?? r.c[i].v ?? '').trim();
const cNum = (r, i) => {
  if (i < 0 || !r?.c?.[i]) return null;
  const v = r.c[i].v;
  if (typeof v === 'number') return v;
  const raw = String(r.c[i].f ?? v ?? '').trim();
  if (!raw) return null;
  const n = parseFloat(raw.replace(/\./g, '').replace(',', '.').replace(/[^\d.-]/g, ''));
  return Number.isNaN(n) ? null : n;
};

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

async function fetchAgentsBase(force = false) {
  const bust = force ? `&_=${Date.now()}` : '';
  const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(SHEETS.agentesBase)}&tq=${encodeURIComponent('select B, C, D')}${bust}`;
  const table = parseGviz(await (await fetch(url)).text());
  const seen = new Set();
  const list = [];
  (table.rows || []).forEach(r => {
    const nome = cTxt(r, 0);
    const lider = cTxt(r, 1);
    const funcao = cTxt(r, 2);
    const n = norm(nome);
    if (!n || n === 'nome' || n === 'agente' || n === 'bot service account' || seen.has(n)) return;
    seen.add(n);
    list.push({ nome, normNome: n, lider: norm(lider), funcao: norm(funcao) });
  });
  return list.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

async function fetchRange(sheetName, selectCols, dateCol, startISO, endISO, force = false) {
  const bust = force ? `&_=${Date.now()}` : '';
  const base = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(sheetName)}`;
  const meta = parseGviz(await (await fetch(`${base}&tq=${encodeURIComponent(`select ${dateCol} limit 1`)}${bust}`)).text());
  const dType = meta.cols?.[0]?.type || 'string';
  const endNextISO = addDaysISO(endISO, 1);

  let q = `select ${selectCols} limit 15000`;
  let server = false;
  if (dType === 'date') {
    q = `select ${selectCols} where ${dateCol} >= date '${startISO}' and ${dateCol} <= date '${endISO}'`;
    server = true;
  } else if (dType === 'datetime') {
    q = `select ${selectCols} where ${dateCol} >= datetime '${startISO} 00:00:00' and ${dateCol} < datetime '${endNextISO} 00:00:00'`;
    server = true;
  }

  let table = parseGviz(await (await fetch(`${base}&tq=${encodeURIComponent(q)}${bust}`)).text());
  if (server && !table.rows.length) {
    const fb = parseGviz(await (await fetch(`${base}&tq=${encodeURIComponent(`select ${selectCols} limit 15000`)}${bust}`)).text());
    if (fb.rows.length) { table = fb; server = false; }
  }
  return { table, meta: { sheetName, rows: table.rows.length, dType, server } };
}

function matchLeader(val, filter) {
  if (!filter || filter === 'TODAS') return true;
  const v = norm(val), f = norm(filter);
  if (f === 'will') return v.includes('will') || v.includes('wilkem');
  return v.includes(f);
}

function matchAgentName(rawName, targetNorm) {
  const n = norm(rawName);
  if (!n || !targetNorm) return false;
  if (n === targetNorm || n.includes(targetNorm) || targetNorm.includes(n)) return true;
  const p = targetNorm.split(' ');
  return p.length >= 2 && n.includes(p[0]) && n.includes(p[p.length - 1]);
}

function filterAgents(agentsBase, funcaoKeyword, leaderFilter, teamFilter) {
  const effectiveLeader = teamFilter !== 'TODAS' ? teamFilter : leaderFilter;
  return agentsBase.filter(a => {
    if (funcaoKeyword && !a.funcao.includes(norm(funcaoKeyword))) return false;
    if (!matchLeader(a.lider, effectiveLeader)) return false;
    return true;
  });
}

function buildHelpdeskModel(tables, agents, filters) {
  const { startISO, endISO, operacao, agenteInd, exibicao } = filters;
  const seriesStart = startISO === endISO ? addDaysISO(endISO, -6) : startISO;
  const rangeKeys = new Set(buildDateKeys(startISO, endISO));
  const seriesKeys = buildDateKeys(seriesStart, endISO).filter(k => !isSunday(k));
  const seriesSet = new Set(seriesKeys);
  const opNorm = norm(operacao);

  const stats = {};
  agents.forEach(a => {
    stats[a.normNome] = {
      nome: a.nome, liq: 0, tr: 0, tot: 0,
      tm1rS: 0, tm1rC: 0, tmaS: 0, tmaC: 0, tmeS: 0, tmeC: 0,
      notaS: 0, notaC: 0, hub: 0, hubRes: 0, hubPen: 0, hubAgu: 0
    };
  });

  const findStat = (raw) => {
    const k = Object.keys(stats).find(sn => matchAgentName(raw, sn));
    return k ? stats[k] : null;
  };

  const daily = Object.fromEntries(seriesKeys.map(k => [k, { liq: 0, tr: 0, tmaS: 0, tmaC: 0 }]));
  const indNorm = agenteInd !== 'TODOS' ? norm(agenteInd) : null;

  (tables.chat?.rows || []).forEach(r => {
    const dk = toISO(parseDate(r.c?.[1]));
    if (!dk || (!rangeKeys.has(dk) && !seriesSet.has(dk))) return;
    if (opNorm && opNorm !== 'todas' && !norm(cTxt(r, 2)).includes(opNorm)) return;

    const ag = cTxt(r, 0);
    const st = findStat(ag);
    if (!st) return;

    const tab = cTxt(r, 3);
    const isTr = norm(tab) === 'transferencia' || norm(tab).includes('transfer');
    const tme = parseMins(r.c?.[4]);
    const tm1r = parseMins(r.c?.[5]);
    const tma = parseMins(r.c?.[6]);

    if (rangeKeys.has(dk)) {
      if (isTr) st.tr++; else st.liq++;
      st.tot++;
      if (tm1r > 0) { st.tm1rS += tm1r; st.tm1rC++; }
      if (tma > 0) { st.tmaS += tma; st.tmaC++; }
      if (tme > 0) { st.tmeS += tme; st.tmeC++; }
    }

    if (seriesSet.has(dk)) {
      const useInSeries = (exibicao === 'INDIVIDUAL' && indNorm) ? matchAgentName(ag, indNorm) : true;
      if (useInSeries) {
        if (isTr) daily[dk].tr++; else daily[dk].liq++;
        if (tma > 0) { daily[dk].tmaS += tma; daily[dk].tmaC++; }
      }
    }
  });

  (tables.chatNota?.rows || []).forEach(r => {
    const dk = toISO(parseDate(r.c?.[1]));
    if (!rangeKeys.has(dk)) return;
    const st = findStat(cTxt(r, 0));
    if (!st) return;
    let v = cNum(r, 2);
    if (v === null) { const m = cTxt(r, 2).match(/[1-5]/); if (m) v = +m[0]; }
    if (v > 0 && v <= 5) { st.notaS += v; st.notaC++; }
  });

  (tables.hubsoft?.rows || []).forEach(r => {
    const dk = toISO(parseDate(r.c?.[1]));
    if (!rangeKeys.has(dk)) return;
    const st = findStat(cTxt(r, 0));
    if (!st) return;
    st.hub++;
    const status = norm(cTxt(r, 2));
    if (status.includes('resolvid')) st.hubRes++;
    else if (status.includes('pendent')) st.hubPen++;
    else if (status.includes('aguardand')) st.hubAgu++;
  });

  const rows = Object.values(stats)
    .map(s => ({
      ...s,
      tm1r: s.tm1rC ? s.tm1rS / s.tm1rC : 0,
      tma: s.tmaC ? s.tmaS / s.tmaC : 0,
      tme: s.tmeC ? s.tmeS / s.tmeC : 0,
      nota: s.notaC ? s.notaS / s.notaC : 0
    }))
    .sort((a, b) => b.tot - a.tot);

  const avgPos = (arr) => { const v = arr.filter(x => x > 0); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; };
  const nAg = rows.length || 1;

  const equipe = {
    liq: rows.reduce((a, b) => a + b.liq, 0),
    tr: rows.reduce((a, b) => a + b.tr, 0),
    tot: rows.reduce((a, b) => a + b.tot, 0),
    tm1r: avgPos(rows.map(r => r.tm1r)),
    tma: avgPos(rows.map(r => r.tma)),
    tme: avgPos(rows.map(r => r.tme)),
    nota: avgPos(rows.map(r => r.nota)),
    hub: rows.reduce((a, b) => a + b.hub, 0)
  };

  const media = {
    liq: equipe.liq / nAg, tr: equipe.tr / nAg, tot: equipe.tot / nAg,
    tm1r: equipe.tm1r, tma: equipe.tma, tme: equipe.tme, nota: equipe.nota, hub: equipe.hub / nAg
  };

  const indRow = indNorm ? rows.find(r => matchAgentName(r.nome, indNorm)) : null;
  return {
    rows, equipe, media, individual: indRow || equipe,
    series: seriesKeys.map(k => ({
      label: dayBR(k).slice(0, 5),
      liq: daily[k].liq,
      tr: daily[k].tr,
      tma: daily[k].tmaC ? +(daily[k].tmaS / daily[k].tmaC).toFixed(2) : 0
    }))
  };
}

function buildTeleModel(tables, agents, filters) {
  const { startISO, endISO, lideranca, equipe: teamFilter, agenteInd, exibicao } = filters;
  const effectiveLeader = teamFilter !== 'TODAS' ? teamFilter : lideranca;
  const seriesStart = startISO === endISO ? addDaysISO(endISO, -6) : startISO;
  const rangeKeys = new Set(buildDateKeys(startISO, endISO));
  const seriesKeys = buildDateKeys(seriesStart, endISO);
  const seriesSet = new Set(seriesKeys);
  const indNorm = agenteInd !== 'TODOS' ? norm(agenteInd) : null;

  const stats = {};
  const createStat = (nome) => ({
    nome, rec: 0, efe: 0, tot: 0,
    tRecM: 0, tEfeM: 0, tEspM: 0, notaS: 0, notaC: 0, hub: 0
  });

  agents.forEach(a => { stats[a.normNome] = createStat(a.nome); });

  // Busca na base; se o nome tiver grafia diferente na aba de ligação mas passar na Liderança (Col C), inclui dinamicamente
  const getOrAddStat = (rawName, rowLeader) => {
    const n = norm(rawName);
    if (!n || n === 'bot service account') return null;
    const key = Object.keys(stats).find(sn => matchAgentName(rawName, sn));
    if (key) return stats[key];
    if (matchLeader(rowLeader, effectiveLeader)) {
      stats[n] = createStat(rawName);
      return stats[n];
    }
    return null;
  };

  const daily = Object.fromEntries(seriesKeys.map(k => [k, { recS: 0, efeS: 0, recD: 0, efeD: 0, tmaSecS: 0, tmaSecC: 0 }]));

  // LIG. RECEBIDA: A(0), B(1), C(2), E(3), G(4), J(5), P(6)
  (tables.ligRecebida?.rows || []).forEach(r => {
    const dk = toISO(parseDate(r.c?.[0]));
    if (!dk || (!rangeKeys.has(dk) && !seriesSet.has(dk))) return;
    const ag = cTxt(r, 1);
    const st = getOrAddStat(ag, cTxt(r, 2));
    if (!st) return;

    const qty = cNum(r, 3) ?? 0;
    const tTot = parseMins(r.c?.[4]) || 0;
    const tEsp = parseMins(r.c?.[5]) || 0;
    const tmaSec = cNum(r, 6) || 0;

    if (rangeKeys.has(dk) && qty > 0) {
      st.rec += qty; st.tot += qty;
      st.tRecM += tTot; st.tEspM += tEsp;
    }
    if (seriesSet.has(dk) && qty > 0) {
      const use = (exibicao === 'INDIVIDUAL' && indNorm) ? matchAgentName(ag, indNorm) : true;
      if (use) {
        if (isSunday(dk)) daily[dk].recD += qty; else daily[dk].recS += qty;
        if (tmaSec > 0) { daily[dk].tmaSecS += tmaSec; daily[dk].tmaSecC++; }
      }
    }
  });

  // LIG. EFETUADA: A(0), B(1), C(2), E(3), G(4)
  (tables.ligEfetuada?.rows || []).forEach(r => {
    const dk = toISO(parseDate(r.c?.[0]));
    if (!dk || (!rangeKeys.has(dk) && !seriesSet.has(dk))) return;
    const ag = cTxt(r, 1);
    const st = getOrAddStat(ag, cTxt(r, 2));
    if (!st) return;

    const qty = cNum(r, 3) ?? 0;
    const tTot = parseMins(r.c?.[4]) || 0;

    if (rangeKeys.has(dk) && qty > 0) {
      st.efe += qty; st.tot += qty;
      st.tEfeM += tTot;
    }
    if (seriesSet.has(dk) && qty > 0) {
      const use = (exibicao === 'INDIVIDUAL' && indNorm) ? matchAgentName(ag, indNorm) : true;
      if (use) {
        if (isSunday(dk)) daily[dk].efeD += qty; else daily[dk].efeS += qty;
      }
    }
  });

  // LIG. NOTA: A(0), B(1), C(2), E(3)
  (tables.ligNota?.rows || []).forEach(r => {
    const dk = toISO(parseDate(r.c?.[0]));
    if (!rangeKeys.has(dk)) return;
    const st = getOrAddStat(cTxt(r, 1), cTxt(r, 2));
    if (!st) return;
    const v = cNum(r, 3);
    if (v > 0 && v <= 5) { st.notaS += v; st.notaC++; }
  });

  // HUBSOFT: A(0), H(1)
  (tables.hubsoft?.rows || []).forEach(r => {
    const dk = toISO(parseDate(r.c?.[1]));
    if (!rangeKeys.has(dk)) return;
    const key = Object.keys(stats).find(sn => matchAgentName(cTxt(r, 0), sn));
    if (key) stats[key].hub++;
  });

  const rows = Object.values(stats)
    .map(s => ({
      ...s,
      tma: s.tot > 0 ? (s.tRecM + s.tEfeM) / s.tot : 0,
      tme: s.rec > 0 ? s.tEspM / s.rec : 0,
      nota: s.notaC > 0 ? s.notaS / s.notaC : 0
    }))
    .sort((a, b) => b.tot - a.tot);

  const nAg = rows.length || 1;
  const totRec = rows.reduce((a, b) => a + b.rec, 0);
  const totEfe = rows.reduce((a, b) => a + b.efe, 0);
  const totLig = totRec + totEfe;
  const totTRec = rows.reduce((a, b) => a + b.tRecM, 0);
  const totTEfe = rows.reduce((a, b) => a + b.tEfeM, 0);
  const totTEsp = rows.reduce((a, b) => a + b.tEspM, 0);
  const totNotaS = rows.reduce((a, b) => a + b.notaS, 0);
  const totNotaC = rows.reduce((a, b) => a + b.notaC, 0);
  const totHub = rows.reduce((a, b) => a + b.hub, 0);

  const equipe = {
    rec: totRec, efe: totEfe, tot: totLig,
    tma: totLig > 0 ? (totTRec + totTEfe) / totLig : 0,
    tme: totRec > 0 ? totTEsp / totRec : 0,
    nota: totNotaC > 0 ? totNotaS / totNotaC : 0,
    hub: totHub
  };

  const media = {
    rec: totRec / nAg, efe: totEfe / nAg, tot: totLig / nAg,
    tma: equipe.tma, tme: equipe.tme, nota: equipe.nota, hub: totHub / nAg
  };

  const indRow = indNorm ? rows.find(r => matchAgentName(r.nome, indNorm)) : null;
  return {
    rows, equipe, media, individual: indRow || equipe,
    series: seriesKeys.map(k => ({
      label: dayBR(k).slice(0, 5),
      recS: daily[k].recS, efeS: daily[k].efeS,
      recD: daily[k].recD, efeD: daily[k].efeD,
      tma: daily[k].tmaSecC ? +((daily[k].tmaSecS / daily[k].tmaSecC) / 60).toFixed(2) : 0
    }))
  };
}

export function initRelatorioLideranca(container) {
  if (!container) return;

  const todayISO = toISO(new Date());
  const yesterdayISO = addDaysISO(todayISO, -1);

  const state = {
    panel: 'helpdesk',
    startISO: addDaysISO(yesterdayISO, -6),
    endISO: yesterdayISO,
    operacao: 'TODAS',
    lideranca: 'TODAS',
    equipe: 'TODAS',
    agente: 'TODOS',
    exibicao: 'EQUIPE'
  };

  let agentsBase = [];
  let charts = [];

  container.innerHTML = `
    <div class="space-y-4">
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div id="rl-panel-tabs" class="flex items-center gap-2">
            <button type="button" data-panel="helpdesk" class="rl-tab-btn px-4 py-2 rounded-lg text-xs font-bold bg-blue-600 text-white transition">Gráficos Helpdesk</button>
            <button type="button" data-panel="teleoperador" class="rl-tab-btn px-4 py-2 rounded-lg text-xs font-semibold bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800 transition">Gráfico Teleoperador</button>
          </div>
          <div class="flex items-center gap-2">
            <button id="rl-diag-btn" type="button" class="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[11px] font-semibold text-slate-300 transition">
              Status da Planilha
            </button>
            <button id="rl-refresh" type="button" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
              Atualizar Bases
            </button>
          </div>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5 items-end">
          <div>
            <label for="rl-start" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Data Inicial</label>
            <input id="rl-start" type="date" value="${state.startISO}" class="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100" />
          </div>
          <div>
            <label for="rl-end" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Data Final</label>
            <input id="rl-end" type="date" value="${state.endISO}" class="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100" />
          </div>
          <div id="rl-op-wrap">
            <label for="rl-op" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Operação</label>
            <input id="rl-op" type="text" value="TODAS" placeholder="TODAS ou filtro..." class="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100" />
          </div>
          <div>
            <label for="rl-lider" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Liderança</label>
            <select id="rl-lider" class="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100">
              ${LEADERS.map(l => `<option value="${l}">${esc(l)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label for="rl-equipe" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Equipe</label>
            <select id="rl-equipe" class="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100">
              ${TEAMS.map(t => `<option value="${t.id}">${esc(t.label)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label for="rl-agente" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Agente Individual</label>
            <select id="rl-agente" class="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100">
              <option value="TODOS">TODOS</option>
            </select>
          </div>
          <div>
            <label for="rl-exib" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Exibição</label>
            <div class="flex gap-1.5">
              <select id="rl-exib" class="flex-1 px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100">
                <option value="EQUIPE">EQUIPE</option>
                <option value="INDIVIDUAL">INDIVIDUAL</option>
              </select>
              <button id="rl-apply" type="button" class="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white transition">Aplicar</button>
            </div>
          </div>
        </div>

        <div id="rl-diag" class="hidden rounded-lg bg-slate-950 border border-slate-800 p-3 text-[11px] text-slate-300 space-y-1"></div>
      </div>

      <div id="rl-body" class="space-y-4"></div>
    </div>
  `;

  const bodyEl = container.querySelector('#rl-body');
  const diagEl = container.querySelector('#rl-diag');
  const opWrap = container.querySelector('#rl-op-wrap');
  const inpStart = container.querySelector('#rl-start');
  const inpEnd = container.querySelector('#rl-end');
  const inpOp = container.querySelector('#rl-op');
  const selLider = container.querySelector('#rl-lider');
  const selEquipe = container.querySelector('#rl-equipe');
  const selAgente = container.querySelector('#rl-agente');
  const selExib = container.querySelector('#rl-exib');

  const clearCharts = () => { charts.forEach(c => { try { c.destroy(); } catch {} }); charts = []; };

  function populateAgentsSelect() {
    const fnKey = state.panel === 'helpdesk' ? 'helpdesk' : 'teleoperador';
    const filtered = filterAgents(agentsBase, fnKey, state.lideranca, state.equipe);
    const prev = state.agente;
    selAgente.innerHTML = `<option value="TODOS">TODOS (${filtered.length})</option>` +
      filtered.map(a => `<option value="${esc(a.nome)}">${esc(a.nome)}</option>`).join('');
    if (filtered.some(a => a.nome === prev)) selAgente.value = prev;
    else { state.agente = 'TODOS'; selAgente.value = 'TODOS'; }
    return filtered;
  }

  function compCard(title, eqVal, medVal, indVal, accent = 'text-white') {
    return `
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-3 space-y-2">
        <p class="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 truncate">${esc(title)}</p>
        <div class="grid grid-cols-3 gap-1.5 text-center">
          <div class="rounded-lg bg-slate-950/80 p-1.5 border border-slate-800">
            <p class="text-[9px] text-slate-500 uppercase">Equipe</p>
            <p class="text-xs font-extrabold ${accent}">${esc(eqVal)}</p>
          </div>
          <div class="rounded-lg bg-slate-950/80 p-1.5 border border-slate-800">
            <p class="text-[9px] text-slate-500 uppercase">Média</p>
            <p class="text-xs font-bold text-slate-200">${esc(medVal)}</p>
          </div>
          <div class="rounded-lg bg-blue-950/30 p-1.5 border border-blue-900/50">
            <p class="text-[9px] text-blue-300 uppercase">Indiv.</p>
            <p class="text-xs font-extrabold text-blue-200">${esc(indVal)}</p>
          </div>
        </div>
      </div>`;
  }

  async function renderHelpdesk(model) {
    const Chart = await ensureChartJS();
    clearCharts();
    const { equipe: e, media: m, individual: i, rows, series } = model;

    bodyEl.innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        ${compCard('Vol. Atendimento (Líquido)', e.liq.toLocaleString('pt-BR'), m.liq.toFixed(1), i.liq.toLocaleString('pt-BR'), 'text-cyan-300')}
        ${compCard('Vol. Transferido', e.tr.toLocaleString('pt-BR'), m.tr.toFixed(1), i.tr.toLocaleString('pt-BR'), 'text-amber-300')}
        ${compCard('Vol. Total Chat', e.tot.toLocaleString('pt-BR'), m.tot.toFixed(1), i.tot.toLocaleString('pt-BR'), 'text-white')}
        ${compCard('Registros Hubsoft', e.hub.toLocaleString('pt-BR'), m.hub.toFixed(1), i.hub.toLocaleString('pt-BR'), 'text-sky-300')}
        ${compCard('1º TMR Médio', fmtHMS(e.tm1r), fmtHMS(m.tm1r), fmtHMS(i.tm1r), 'text-emerald-300')}
        ${compCard('TMA Médio', fmtHMS(e.tma), fmtHMS(m.tma), fmtHMS(i.tma), 'text-blue-300')}
        ${compCard('TME Médio', fmtHMS(e.tme), fmtHMS(m.tme), fmtHMS(i.tme), 'text-indigo-300')}
        ${compCard('Nota Média', e.nota ? e.nota.toFixed(2) : '—', m.nota ? m.nota.toFixed(2) : '—', i.nota ? i.nota.toFixed(2) : '—', 'text-amber-300')}
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div class="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <h3 class="text-xs font-extrabold uppercase text-white mb-1">Atendimentos vs TMA (Seg–Sáb)</h3>
          <p class="text-[11px] text-slate-400 mb-2">Modo: ${esc(state.exibicao)}${state.agente !== 'TODOS' ? ` • ${esc(state.agente)}` : ''}</p>
          <div class="relative h-72"><canvas id="rl-hd-combo"></canvas></div>
        </div>
        <div class="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <h3 class="text-xs font-extrabold uppercase text-white mb-1">Operadores × Status Hubsoft</h3>
          <p class="text-[11px] text-slate-400 mb-2">Resolvido, Pendente e Aguardando (ordenado por volume)</p>
          <div class="relative h-72"><canvas id="rl-hd-hub"></canvas></div>
        </div>
      </div>

      <div class="rounded-xl border border-slate-800 bg-slate-900 overflow-x-auto">
        <table class="w-full text-left border-collapse text-xs">
          <thead>
            <tr class="bg-slate-800/80 text-slate-300 text-[10px] uppercase">
              <th class="py-2.5 px-3">Agente</th>
              <th class="py-2.5 px-2 text-right">Líquido</th>
              <th class="py-2.5 px-2 text-right">Transf.</th>
              <th class="py-2.5 px-2 text-right">Total</th>
              <th class="py-2.5 px-2 text-center">1º TMR</th>
              <th class="py-2.5 px-2 text-center">TMA</th>
              <th class="py-2.5 px-2 text-center">TME</th>
              <th class="py-2.5 px-2 text-center">Nota (Qtd)</th>
              <th class="py-2.5 px-3 text-right">Hubsoft</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/80">
            ${rows.map(r => `
              <tr class="hover:bg-slate-800/40">
                <td class="py-2 px-3 font-semibold text-white whitespace-nowrap">${esc(r.nome)}</td>
                <td class="py-2 px-2 text-right text-cyan-300 font-bold">${r.liq}</td>
                <td class="py-2 px-2 text-right text-amber-300">${r.tr}</td>
                <td class="py-2 px-2 text-right text-white font-bold">${r.tot}</td>
                <td class="py-2 px-2 text-center text-slate-300">${fmtHMS(r.tm1r)}</td>
                <td class="py-2 px-2 text-center text-blue-300">${fmtHMS(r.tma)}</td>
                <td class="py-2 px-2 text-center text-slate-300">${fmtHMS(r.tme)}</td>
                <td class="py-2 px-2 text-center text-emerald-300">${r.notaC ? `${r.nota.toFixed(2)} (${r.notaC})` : '—'}</td>
                <td class="py-2 px-3 text-right text-sky-300 font-bold">${r.hub}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
    `;

    charts.push(new Chart(container.querySelector('#rl-hd-combo'), {
      type: 'bar',
      data: {
        labels: series.map(s => s.label),
        datasets: [
          { label: 'Líquido', data: series.map(s => s.liq), backgroundColor: '#06b6d4', borderRadius: 4, yAxisID: 'y' },
          { label: 'Transferência', data: series.map(s => s.tr), backgroundColor: '#f59e0b', borderRadius: 4, yAxisID: 'y' },
          { label: 'TMA', data: series.map(s => s.tma), type: 'line', borderColor: '#38bdf8', backgroundColor: '#38bdf8', tension: 0.3, yAxisID: 'y1', pointRadius: 3 }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: '#cbd5e1', font: { size: 11 } } },
          tooltip: { callbacks: { label: ctx => ctx.dataset.label === 'TMA' ? `TMA: ${fmtHMS(ctx.parsed.y)}` : `${ctx.dataset.label}: ${ctx.parsed.y}` } }
        },
        scales: {
          x: { grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
          y: { position: 'left', grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
          y1: { position: 'right', grid: { display: false }, ticks: { color: '#38bdf8', font: { size: 10 }, callback: v => fmtHMS(v) } }
        }
      }
    }));

    const hubRows = rows.filter(r => r.hub > 0);
    charts.push(new Chart(container.querySelector('#rl-hd-hub'), {
      type: 'bar',
      data: {
        labels: hubRows.map(r => r.nome),
        datasets: [
          { label: 'Resolvido', data: hubRows.map(r => r.hubRes), backgroundColor: '#22c55e', borderRadius: 3 },
          { label: 'Pendente', data: hubRows.map(r => r.hubPen), backgroundColor: '#f59e0b', borderRadius: 3 },
          { label: 'Aguardando', data: hubRows.map(r => r.hubAgu), backgroundColor: '#38bdf8', borderRadius: 3 }
        ]
      },
      options: {
        indexAxis: 'y', responsive: true, maintainAspectRatio: false,
        plugins: { legend: { labels: { color: '#cbd5e1', font: { size: 10 } } } },
        scales: {
          x: { stacked: true, grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
          y: { stacked: true, grid: { display: false }, ticks: { color: '#e2e8f0', font: { size: 10 } } }
        }
      }
    }));
  }

  async function renderTele(model) {
    const Chart = await ensureChartJS();
    clearCharts();
    const { equipe: e, media: m, individual: i, rows, series } = model;

    bodyEl.innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        ${compCard('Lig. Recebidas', e.rec.toLocaleString('pt-BR'), m.rec.toFixed(1), i.rec.toLocaleString('pt-BR'), 'text-orange-300')}
        ${compCard('Lig. Efetuadas', e.efe.toLocaleString('pt-BR'), m.efe.toFixed(1), i.efe.toLocaleString('pt-BR'), 'text-blue-300')}
        ${compCard('Total Ligações', e.tot.toLocaleString('pt-BR'), m.tot.toFixed(1), i.tot.toLocaleString('pt-BR'), 'text-white')}
        ${compCard('Registros Hubsoft', e.hub.toLocaleString('pt-BR'), m.hub.toFixed(1), i.hub.toLocaleString('pt-BR'), 'text-sky-300')}
        ${compCard('TMA Médio', fmtHMS(e.tma), fmtHMS(m.tma), fmtHMS(i.tma), 'text-rose-300')}
        ${compCard('TME Médio', fmtHMS(e.tme), fmtHMS(m.tme), fmtHMS(i.tme), 'text-amber-300')}
        ${compCard('Nota Média', e.nota ? e.nota.toFixed(2) : '—', m.nota ? m.nota.toFixed(2) : '—', i.nota ? i.nota.toFixed(2) : '—', 'text-emerald-300')}
      </div>

      <div class="rounded-xl border border-slate-800 bg-slate-900 p-4">
        <h3 class="text-xs font-extrabold uppercase text-white mb-1">Recebidas e Efetuadas (Seg–Sáb vs. Domingo) + TMA Médio</h3>
        <p class="text-[11px] text-slate-400 mb-2">TMA diário extraído de LIG. RECEBIDA!P (em duração HH:MM:SS)</p>
        <div class="relative h-80"><canvas id="rl-tp-combo"></canvas></div>
      </div>

      <div class="rounded-xl border border-slate-800 bg-slate-900 overflow-x-auto">
        <table class="w-full text-left border-collapse text-xs">
          <thead>
            <tr class="bg-slate-800/80 text-slate-300 text-[10px] uppercase">
              <th class="py-2.5 px-3">Teleoperador</th>
              <th class="py-2.5 px-2 text-right">Recebidas</th>
              <th class="py-2.5 px-2 text-right">Efetuadas</th>
              <th class="py-2.5 px-2 text-right">Total</th>
              <th class="py-2.5 px-2 text-center">TMA</th>
              <th class="py-2.5 px-2 text-center">TME</th>
              <th class="py-2.5 px-2 text-center">Nota (Qtd)</th>
              <th class="py-2.5 px-3 text-right">Hubsoft</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/80">
            ${rows.map(r => `
              <tr class="hover:bg-slate-800/40">
                <td class="py-2 px-3 font-semibold text-white whitespace-nowrap">${esc(r.nome)}</td>
                <td class="py-2 px-2 text-right text-orange-300 font-bold">${r.rec}</td>
                <td class="py-2 px-2 text-right text-blue-300 font-bold">${r.efe}</td>
                <td class="py-2 px-2 text-right text-white font-bold">${r.tot}</td>
                <td class="py-2 px-2 text-center text-rose-300">${fmtHMS(r.tma)}</td>
                <td class="py-2 px-2 text-center text-amber-300">${fmtHMS(r.tme)}</td>
                <td class="py-2 px-2 text-center text-emerald-300">${r.notaC ? `${r.nota.toFixed(2)} (${r.notaC})` : '—'}</td>
                <td class="py-2 px-3 text-right text-sky-300 font-bold">${r.hub}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
    `;

    charts.push(new Chart(container.querySelector('#rl-tp-combo'), {
      type: 'bar',
      data: {
        labels: series.map(s => s.label),
        datasets: [
          { label: 'Rec. (Seg–Sáb)', data: series.map(s => s.recS), backgroundColor: '#f97316', borderRadius: 4, yAxisID: 'y' },
          { label: 'Efe. (Seg–Sáb)', data: series.map(s => s.efeS), backgroundColor: '#2563eb', borderRadius: 4, yAxisID: 'y' },
          { label: 'Rec. (Dom)', data: series.map(s => s.recD), backgroundColor: '#fb923c', borderRadius: 4, yAxisID: 'y' },
          { label: 'Efe. (Dom)', data: series.map(s => s.efeD), backgroundColor: '#60a5fa', borderRadius: 4, yAxisID: 'y' },
          { label: 'TMA Médio', data: series.map(s => s.tma), type: 'line', borderColor: '#f43f5e', backgroundColor: '#f43f5e', tension: 0.3, yAxisID: 'y1', pointRadius: 3 }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: '#cbd5e1', font: { size: 11 } } },
          tooltip: { callbacks: { label: ctx => ctx.dataset.label === 'TMA Médio' ? `TMA: ${fmtHMS(ctx.parsed.y)}` : `${ctx.dataset.label}: ${ctx.parsed.y}` } }
        },
        scales: {
          x: { grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
          y: { position: 'left', grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
          y1: { position: 'right', grid: { display: false }, ticks: { color: '#f43f5e', font: { size: 10 }, callback: v => fmtHMS(v) } }
        }
      }
    }));
  }

  async function load(force = false) {
    state.startISO = inpStart.value;
    state.endISO = inpEnd.value;
    state.operacao = inpOp.value.trim() || 'TODAS';
    state.lideranca = selLider.value;
    state.equipe = selEquipe.value;
    state.agente = selAgente.value;
    state.exibicao = selExib.value;

    opWrap.classList.toggle('hidden', state.panel !== 'helpdesk');
    container.querySelectorAll('.rl-tab-btn').forEach(b => {
      const act = b.dataset.panel === state.panel;
      b.className = act
        ? 'rl-tab-btn px-4 py-2 rounded-lg text-xs font-bold bg-blue-600 text-white transition'
        : 'rl-tab-btn px-4 py-2 rounded-lg text-xs font-semibold bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800 transition';
    });

    bodyEl.innerHTML = `<div class="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-xs text-slate-400">Carregando painel de liderança (${dayBR(state.startISO)} a ${dayBR(state.endISO)})...</div>`;

    try {
      if (!agentsBase.length || force) agentsBase = await fetchAgentsBase(force);
      const filteredAgents = populateAgentsSelect();
      const queryStart = state.startISO === state.endISO ? addDaysISO(state.endISO, -6) : state.startISO;
      const diagLines = [`<div><strong class="text-emerald-300">AGENTES BASE:</strong> ${agentsBase.length} total (${filteredAgents.length} filtrados)</div>`];

      if (state.panel === 'helpdesk') {
        const [chat, chatNota, hubsoft] = await Promise.all([
          fetchRange(SHEETS.chat, 'A, C, F, J, P, R, S', 'C', queryStart, state.endISO, force),
          fetchRange(SHEETS.chatNota, 'A, C, U', 'C', state.startISO, state.endISO, force),
          fetchRange(SHEETS.hubsoft, 'A, H, O', 'H', state.startISO, state.endISO, force)
        ]);
        [chat, chatNota, hubsoft].forEach(r => {
          diagLines.push(`<div><strong class="text-blue-300">${esc(r.meta.sheetName)}:</strong> ${r.meta.rows} linhas • Tipo data: ${esc(r.meta.dType)} • Servidor: ${r.meta.server ? 'Sim' : 'Local'}</div>`);
        });
        diagEl.innerHTML = diagLines.join('');
        await renderHelpdesk(buildHelpdeskModel({ chat: chat.table, chatNota: chatNota.table, hubsoft: hubsoft.table }, filteredAgents, state));
      } else {
        const [ligRecebida, ligEfetuada, ligNota, hubsoft] = await Promise.all([
          fetchRange(SHEETS.ligRecebida, 'A, B, C, E, G, J, P', 'A', queryStart, state.endISO, force),
          fetchRange(SHEETS.ligEfetuada, 'A, B, C, E, G', 'A', queryStart, state.endISO, force),
          fetchRange(SHEETS.ligNota, 'A, B, C, E', 'A', state.startISO, state.endISO, force),
          fetchRange(SHEETS.hubsoft, 'A, H', 'H', state.startISO, state.endISO, force)
        ]);
        [ligRecebida, ligEfetuada, ligNota, hubsoft].forEach(r => {
          diagLines.push(`<div><strong class="text-blue-300">${esc(r.meta.sheetName)}:</strong> ${r.meta.rows} linhas • Tipo data: ${esc(r.meta.dType)} • Servidor: ${r.meta.server ? 'Sim' : 'Local'}</div>`);
        });
        diagEl.innerHTML = diagLines.join('');
        await renderTele(buildTeleModel({ ligRecebida: ligRecebida.table, ligEfetuada: ligEfetuada.table, ligNota: ligNota.table, hubsoft: hubsoft.table }, filteredAgents, state));
      }
    } catch (err) {
      bodyEl.innerHTML = `<div class="rounded-xl border border-rose-800 bg-rose-950/40 p-5 text-xs text-rose-200"><strong>Erro ao carregar Relatório Liderança:</strong> ${esc(err.message)}</div>`;
    }
  }

  // Eventos de todos os botões e filtros (recarregamento imediato)
  container.querySelector('#rl-panel-tabs').addEventListener('click', e => {
    const b = e.target.closest('.rl-tab-btn');
    if (b && b.dataset.panel !== state.panel) {
      state.panel = b.dataset.panel;
      state.agente = 'TODOS';
      load(false);
    }
  });

  container.querySelector('#rl-apply').addEventListener('click', () => load(false));
  container.querySelector('#rl-refresh').addEventListener('click', () => load(true));
  container.querySelector('#rl-diag-btn').addEventListener('click', () => diagEl.classList.toggle('hidden'));

  selLider.addEventListener('change', () => { state.lideranca = selLider.value; populateAgentsSelect(); load(false); });
  selEquipe.addEventListener('change', () => { state.equipe = selEquipe.value; populateAgentsSelect(); load(false); });
  selAgente.addEventListener('change', () => load(false));
  selExib.addEventListener('change', () => load(false));
  inpOp.addEventListener('keydown', (e) => { if (e.key === 'Enter') load(false); });

  load(false);
}
