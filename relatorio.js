const SHEET_ID = '18_IbqsgdguStBp39QOHUjRzH2kc3iPfXv0GueAQDtl0';
const CACHE_PREFIX = 'amz_relatorio_v7_';

const SHEETS = {
  agentesBase: 'AGENTES BASE',
  chat: 'CHAT',
  chatNota: 'CHAT NOTA',
  ligRecebida: 'LIG. RECEBIDA',
  ligEfetuada: 'LIG. EFETUADA',
  ligTabulacao: 'LIG. TABULAÇÃO',
  ligNota: 'LIG. NOTA',
  hubsoft: 'HUBSOFT'
};

const SECTORS = [
  { id: 'helpdesk', label: 'Helpdesk' },
  { id: 'teleoperadores', label: 'Teleoperadores' },
  { id: 'sucesso_cliente', label: 'Sucesso do Cliente' },
  { id: 'todos', label: 'Todos' }
];

const LEADERS = [
  { id: 'TODOS', label: 'Todos' },
  { id: 'MICAEL', label: 'Micael' },
  { id: 'LEONARDO', label: 'Leonardo' },
  { id: 'WILL', label: 'Will' },
  { id: 'LUCAS GABRIEL', label: 'Lucas Gabriel' }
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

const readCache = (k) => { try { const r = localStorage.getItem(k); return r ? JSON.parse(r) : null; } catch { return null; } };
const writeCache = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

function fmtHMS(mins) {
  if (!mins || mins <= 0 || Number.isNaN(mins)) return '00:00:00';
  const sec = Math.round(mins * 60);
  return [Math.floor(sec / 3600), Math.floor((sec % 3600) / 60), sec % 60]
    .map(n => String(n).padStart(2, '0')).join(':');
}

const amzDataLabelsPlugin = {
  id: 'amzDataLabels',
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    const isHorizontal = chart.options?.indexAxis === 'y';
    const drawnBoxes = [];
    const overlaps = (box) => drawnBoxes.some(b => !(box.x2 < b.x1 || box.x1 > b.x2 || box.y2 < b.y1 || box.y1 > b.y2));

    ctx.save();
    ctx.font = '700 10px system-ui, -apple-system, sans-serif';

    chart.data.datasets.forEach((ds, dsIdx) => {
      const meta = chart.getDatasetMeta(dsIdx);
      if (meta.hidden) return;
      const type = meta.type || chart.config.type;
      const total = (type === 'doughnut' || type === 'pie') ? ds.data.reduce((a, b) => a + (Number(b) || 0), 0) : 0;

      meta.data.forEach((el, i) => {
        const raw = Number(ds.data[i]);
        if (!raw || Number.isNaN(raw)) return;

        let text = '', x = el.x, y = el.y, align = 'center', baseline = 'bottom', color = '#e2e8f0';
        if (type === 'doughnut' || type === 'pie') {
          if (total && (raw / total) < 0.05) return;
          const pos = el.tooltipPosition();
          text = `${raw} (${((raw / total) * 100).toFixed(1)}%)`;
          x = pos.x; y = pos.y; baseline = 'middle'; color = '#ffffff';
        } else {
          text = ds.valueFormat === 'duration' ? fmtHMS(raw) : raw.toLocaleString('pt-BR');
          if (type === 'line') {
            color = ds.borderColor || '#e2e8f0';
            y = ds.labelPosition === 'bottom' ? el.y + 13 : el.y - 8;
            baseline = ds.labelPosition === 'bottom' ? 'top' : 'bottom';
          } else if (isHorizontal) {
            x = el.x + 5; align = 'left'; baseline = 'middle';
          } else {
            y = el.y - 4;
          }
        }

        const w = ctx.measureText(text).width + 6, h = 13;
        const x1 = align === 'left' ? x : x - w / 2;
        const y1 = baseline === 'middle' ? y - h / 2 : (baseline === 'top' ? y : y - h);
        const box = { x1, y1, x2: x1 + w, y2: y1 + h };
        if (overlaps(box)) return;
        drawnBoxes.push(box);

        ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = baseline;
        ctx.fillText(text, x, y);
      });
    });
    ctx.restore();
  }
};

async function ensureChartJS() {
  if (window.Chart) return window.Chart;
  await new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.4/dist/chart.umd.min.js';
    s.onload = res; s.onerror = () => rej(new Error('Falha ao carregar Chart.js.'));
    document.head.appendChild(s);
  });
  if (!window.Chart.registry.plugins.get('amzDataLabels')) window.Chart.register(amzDataLabelsPlugin);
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
  const txt = String(cell.f || cell.v || '').trim();
  const hms = txt.match(/^(\d{1,3}):(\d{2}):(\d{2})$/);
  if (hms) return +hms[1] * 60 + +hms[2] + (+hms[3] / 60);
  const hm = txt.match(/^(\d{1,2}):(\d{2})$/);
  if (hm) return +hm[1] * 60 + +hm[2];
  const n = typeof cell.v === 'number' ? cell.v : parseFloat(txt.replace(',', '.'));
  return (!Number.isNaN(n) && n > 0) ? (n < 1 ? n * 1440 : n) : null;
}

const toISO = (dt) => dt ? `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}` : '';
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

const topN = (obj, n = 10) => Object.entries(obj).filter(([k, v]) => k && v > 0).sort((a, b) => b[1] - a[1]).slice(0, n);
const findHeaderIdx = (cols, kws) => { const lb = cols.map(c => norm(c.label)); for (const kw of kws) { const i = lb.findIndex(l => l.includes(kw)); if (i >= 0) return i; } return -1; };

function maxDateFromRows(rows, colIndex) {
  let maxISO = '';
  for (const r of (rows || [])) {
    const dk = toISO(parseDate(r.c?.[colIndex]));
    if (dk && dk > maxISO) maxISO = dk;
  }
  return maxISO;
}

async function fetchAgentsBase(force = false) {
  const bust = force ? `&_=${Date.now()}` : '';
  const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(SHEETS.agentesBase)}&tq=${encodeURIComponent('select B, C, D')}${bust}`;
  const table = parseGviz(await (await fetch(url)).text());
  const list = [];
  (table.rows || []).forEach(r => {
    const nome = cTxt(r, 0), lider = cTxt(r, 1), funcao = cTxt(r, 2);
    if (!nome || norm(nome) === 'nome' || norm(nome) === 'agente') return;
    list.push({ nome, normNome: norm(nome), lider: norm(lider), funcao: norm(funcao) });
  });
  return list;
}

function findAgentInfo(agentName, agentsBase) {
  const n = norm(agentName);
  if (!n || !agentsBase.length) return null;
  let found = agentsBase.find(a => a.normNome === n) || agentsBase.find(a => a.normNome.includes(n) || n.includes(a.normNome));
  if (found) return found;
  const parts = n.split(' ').filter(Boolean);
  return parts.length >= 2 ? (agentsBase.find(a => a.normNome.includes(parts[0]) && a.normNome.includes(parts[parts.length - 1])) || null) : null;
}

function matchesLeader(leaderText, selectedLeader) {
  if (!selectedLeader || selectedLeader === 'TODOS') return true;
  const l = norm(leaderText), t = norm(selectedLeader);
  if (!l) return false;
  return t === 'will' ? (l.includes('will') || l.includes('wilkem')) : l.includes(t);
}

function matchesSector(funcaoText, selectedSector) {
  if (selectedSector === 'todos') return true;
  const f = norm(funcaoText);
  if (!f) return false;
  if (selectedSector === 'helpdesk') return f.includes('helpdesk') || f.includes('chat') || f.includes('suporte');
  if (selectedSector === 'teleoperadores') return f.includes('teleoperador') || f.includes('ligac');
  if (selectedSector === 'sucesso_cliente') return f.includes('sucesso') || f.includes('cs') || f.includes('relacionamento');
  return true;
}

function allowRecord(agentName, rowLeader, sector, leaderFilter, agentsBase) {
  if (norm(agentName) === 'bot service account') return false;
  const info = findAgentInfo(agentName, agentsBase);
  if (sector !== 'todos' && (!info || !matchesSector(info.funcao, sector))) return false;
  if (leaderFilter !== 'TODOS') {
    const eff = rowLeader || (info ? info.lider : '');
    if (!matchesLeader(eff, leaderFilter)) return false;
  }
  return true;
}

// Consulta otimizada: abas leves (fullLocal=true) baixam tudo para nunca perder datas salvas como texto
async function fetchSheetSmart(sheetName, selectCols, dateColLetter, dateIdxInSelect, startISO, endISO, { fullLocal = false, force = false } = {}) {
  const bust = force ? `&_=${Date.now()}` : '';
  const base = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(sheetName)}`;

  if (fullLocal) {
    const res = await fetch(`${base}&tq=${encodeURIComponent(`select ${selectCols}`)}${bust}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const table = parseGviz(await res.text());
    const lastDateISO = maxDateFromRows(table.rows, dateIdxInSelect);
    return { table, meta: { sheetName, rows: table.rows.length, dateCol: `${dateColLetter} (local)`, filteredServer: false, lastDateISO } };
  }

  const [metaRes, maxRes] = await Promise.all([
    fetch(`${base}&tq=${encodeURIComponent(`select ${dateColLetter} limit 1`)}${bust}`),
    fetch(`${base}&tq=${encodeURIComponent(`select max(${dateColLetter})`)}${bust}`).catch(() => null)
  ]);
  if (!metaRes.ok) throw new Error(`HTTP ${metaRes.status}`);
  const meta = parseGviz(await metaRes.text());
  const dType = meta.cols?.[0]?.type || 'string';

  let serverMaxISO = '';
  if (maxRes && maxRes.ok) {
    try {
      const maxTbl = parseGviz(await maxRes.text());
      serverMaxISO = toISO(parseDate(maxTbl.rows?.[0]?.c?.[0]));
    } catch {}
  }

  const endNextISO = addDaysISO(endISO, 1);
  let filteredServer = false;
  let query = `select ${selectCols} limit 15000`;
  if (dType === 'date') {
    query = `select ${selectCols} where ${dateColLetter} >= date '${startISO}' and ${dateColLetter} <= date '${endISO}'`;
    filteredServer = true;
  } else if (dType === 'datetime') {
    query = `select ${selectCols} where ${dateColLetter} >= datetime '${startISO} 00:00:00' and ${dateColLetter} < datetime '${endNextISO} 00:00:00'`;
    filteredServer = true;
  }

  let res = await fetch(`${base}&tq=${encodeURIComponent(query)}${bust}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  let table = parseGviz(await res.text());

  if (filteredServer && !table.rows.length) {
    const fbRes = await fetch(`${base}&tq=${encodeURIComponent(`select ${selectCols} limit 15000`)}${bust}`);
    if (fbRes.ok) {
      const fbTbl = parseGviz(await fbRes.text());
      if (fbTbl.rows.length) { table = fbTbl; filteredServer = false; }
    }
  }

  const rowsMaxISO = maxDateFromRows(table.rows, dateIdxInSelect);
  const lastDateISO = rowsMaxISO > serverMaxISO ? rowsMaxISO : serverMaxISO;
  return { table, meta: { sheetName, rows: table.rows.length, dateCol: `${dateColLetter} (${dType})`, filteredServer, lastDateISO } };
}

function aggHubsoft(hubTable, keySet, sector, leaderFilter, agentsBase) {
  const cols = hubTable.cols || [];
  const idxTipo = findHeaderIdx(cols, ['tipo', 'assunto', 'categoria']);
  const idxMotivo = findHeaderIdx(cols, ['motivo', 'fechamento', 'solucao']);
  const idxCidade = findHeaderIdx(cols, ['cidade', 'municipio', 'local']);

  const agent = {}, status = {}, tipo = {}, motivo = {}, cidade = {};
  let total = 0;

  (hubTable.rows || []).forEach(r => {
    if (!keySet.has(toISO(parseDate(r.c?.[7])))) return;
    const ag = cTxt(r, 0);
    if (!allowRecord(ag, '', sector, leaderFilter, agentsBase)) return;
    total++;
    if (ag) agent[ag] = (agent[ag] || 0) + 1;
    const st = cTxt(r, 14); if (st) status[st] = (status[st] || 0) + 1;
    const tp = cTxt(r, idxTipo); if (tp) tipo[tp] = (tipo[tp] || 0) + 1;
    const mt = cTxt(r, idxMotivo); if (mt) motivo[mt] = (motivo[mt] || 0) + 1;
    const cd = cTxt(r, idxCidade); if (cd) cidade[cd] = (cidade[cd] || 0) + 1;
  });

  return { total, agent: topN(agent, 12), status: topN(status, 8), tipo: topN(tipo, 10), motivo: topN(motivo, 10), cidade: topN(cidade, 10) };
}

function buildChatDataset(tables, startISO, endISO, sector, leaderFilter, agentsBase, lastDates) {
  const chatRows = tables.chat?.rows || [];
  const notaRows = tables.chatNota?.rows || [];
  const keys = buildDateKeys(startISO, endISO);
  const keySet = new Set(keys);
  const byDay = Object.fromEntries(keys.map(k => [k, { liq: 0, tr: 0, tmaS: 0, tmaC: 0, tmrS: 0, tmrC: 0 }]));
  const byHour = {};
  for (let h = 7; h <= 22; h++) byHour[`${String(h).padStart(2, '0')}h`] = 0;

  const byAgent = {}, byTab = {};
  let liq = 0, tr = 0, slaOk = 0, slaTot = 0, tmaS = 0, tmaC = 0, tmrS = 0, tmrC = 0;

  chatRows.forEach(r => {
    const dt = parseDate(r.c?.[1]);
    const dk = toISO(dt);
    if (!keySet.has(dk)) return;
    const agent = cTxt(r, 0);
    if (!allowRecord(agent, '', sector, leaderFilter, agentsBase)) return;

    const tab = cTxt(r, 3);
    const tmr = parseMins(r.c?.[5]);
    const tma = parseMins(r.c?.[6]);
    const isTr = norm(tab) === 'transferencia' || norm(tab).includes('transfer');

    if (isTr) { byDay[dk].tr++; tr++; } else { byDay[dk].liq++; liq++; }
    if (tma > 0) { byDay[dk].tmaS += tma; byDay[dk].tmaC++; tmaS += tma; tmaC++; slaTot++; if (tma <= 30) slaOk++; }
    if (tmr > 0) { byDay[dk].tmrS += tmr; byDay[dk].tmrC++; tmrS += tmr; tmrC++; }
    const hr = dt ? dt.getHours() : null;
    if (hr !== null && hr >= 7 && hr <= 22) byHour[`${String(hr).padStart(2, '0')}h`]++;
    if (agent) {
      if (!byAgent[agent]) byAgent[agent] = { liq: 0, tr: 0 };
      if (isTr) byAgent[agent].tr++; else byAgent[agent].liq++;
    }
    if (tab) byTab[tab] = (byTab[tab] || 0) + 1;
  });

  const stars = { '5 Estrelas': 0, '4 Estrelas': 0, '3 Estrelas': 0, '2 Estrelas': 0, '1 Estrela': 0 };
  let notaSum = 0, notaCnt = 0;
  notaRows.forEach(r => {
    if (!keySet.has(toISO(parseDate(r.c?.[1])))) return;
    if (!allowRecord(cTxt(r, 0), '', sector, leaderFilter, agentsBase)) return;
    let v = cNum(r, 2);
    if (v === null) { const m = cTxt(r, 2).match(/[1-5]/); if (m) v = +m[0]; }
    if (v > 0 && v <= 5) {
      const rd = Math.round(v);
      stars[rd === 1 ? '1 Estrela' : `${rd} Estrelas`]++;
      notaSum += v; notaCnt++;
    }
  });

  const hub = aggHubsoft(tables.hubsoft || { cols: [], rows: [] }, keySet, sector, leaderFilter, agentsBase);
  const bruto = liq + tr;

  return {
    mode: 'chat', startISO, endISO, lastDates,
    kpis: [
      { label: 'Atendimento Líquido', value: liq.toLocaleString('pt-BR'), sub: bruto ? `${((liq / bruto) * 100).toFixed(1)}% do bruto` : 'Sem registros', accent: 'text-cyan-300' },
      { label: 'Transferências', value: tr.toLocaleString('pt-BR'), sub: bruto ? `${((tr / bruto) * 100).toFixed(1)}% do bruto` : 'Sem registros', accent: 'text-amber-300' },
      { label: 'Total Bruto Chat', value: bruto.toLocaleString('pt-BR'), sub: `Hubsoft: ${hub.total.toLocaleString('pt-BR')}`, accent: 'text-white' },
      { label: 'TMA Médio', value: fmtHMS(tmaC ? tmaS / tmaC : 0), sub: slaTot ? `SLA ≤30m: ${((slaOk / slaTot) * 100).toFixed(1)}%` : '—', accent: 'text-blue-300' },
      { label: '1º TMR / Nota', value: notaCnt ? `${(notaSum / notaCnt).toFixed(2)} ★` : '—', sub: `1º TMR: ${fmtHMS(tmrC ? tmrS / tmrC : 0)} • ${notaCnt} notas`, accent: 'text-emerald-300' }
    ],
    daily: keys.map(k => ({
      label: dayBR(k).slice(0, 5), liq: byDay[k].liq, tr: byDay[k].tr,
      tma: byDay[k].tmaC ? +(byDay[k].tmaS / byDay[k].tmaC).toFixed(2) : 0,
      tmr: byDay[k].tmrC ? +(byDay[k].tmrS / byDay[k].tmrC).toFixed(2) : 0
    })),
    byHour,
    agentList: Object.entries(byAgent).sort((a, b) => (b[1].liq + b[1].tr) - (a[1].liq + a[1].tr)),
    stars, starsTotal: notaCnt, byTab: topN(byTab, 10), hub
  };
}

function buildTeleDataset(tables, startISO, endISO, leaderFilter, agentsBase, lastDates) {
  const recRows = tables.ligRecebida?.rows || [];
  const efeRows = tables.ligEfetuada?.rows || [];
  const notaRows = tables.ligNota?.rows || [];
  const keys = buildDateKeys(startISO, endISO);
  const keySet = new Set(keys);
  const byDay = Object.fromEntries(keys.map(k => [k, { rec: 0, efe: 0, tmaSecSum: 0, tmaSecCnt: 0 }]));
  const byAgent = {};
 }
