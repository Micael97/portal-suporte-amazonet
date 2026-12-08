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

        if (type === 'line') {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
          if (typeof ctx.roundRect === 'function') {
            ctx.beginPath();
            ctx.roundRect(x1, y1, w, h, 3);
            ctx.fill();
          } else {
            ctx.fillRect(x1, y1, w, h);
          }
        }

        ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = baseline;
        ctx.fillText(text, x, y);
      });
    });
    ctx.restore();
  }
};

async function ensureChartJS() {
  if (!window.Chart) {
    await new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.4/dist/chart.umd.min.js';
      s.onload = res; s.onerror = () => rej(new Error('Falha ao carregar Chart.js.'));
      document.head.appendChild(s);
    });
  }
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
  let totRec = 0, totEfe = 0, tempoRecMin = 0, tempoEfeMin = 0, tempoEspMin = 0;

  recRows.forEach(r => {
    const dk = toISO(parseDate(r.c?.[0]));
    if (!keySet.has(dk)) return;
    const ag = cTxt(r, 1);
    if (!allowRecord(ag, cTxt(r, 2), 'todos', leaderFilter, agentsBase)) return;
    const qty = cNum(r, 3) ?? 0;
    if (qty > 0) { byDay[dk].rec += qty; totRec += qty; if (ag) byAgent[ag] = (byAgent[ag] || 0) + qty; }
    const tTot = parseMins(r.c?.[4]); if (tTot > 0) tempoRecMin += tTot;
    const tEsp = parseMins(r.c?.[5]); if (tEsp > 0) tempoEspMin += tEsp;
    const tmaSec = cNum(r, 6); if (tmaSec > 0) { byDay[dk].tmaSecSum += tmaSec; byDay[dk].tmaSecCnt++; }
  });

  efeRows.forEach(r => {
    const dk = toISO(parseDate(r.c?.[0]));
    if (!keySet.has(dk)) return;
    const ag = cTxt(r, 1);
    if (!allowRecord(ag, cTxt(r, 2), 'todos', leaderFilter, agentsBase)) return;
    const qty = cNum(r, 3) ?? 0;
    if (qty > 0) { byDay[dk].efe += qty; totEfe += qty; if (ag) byAgent[ag] = (byAgent[ag] || 0) + qty; }
    const tTot = parseMins(r.c?.[4]); if (tTot > 0) tempoEfeMin += tTot;
  });

  const stars = { '5 Estrelas': 0, '4 Estrelas': 0, '3 Estrelas': 0, '2 Estrelas': 0, '1 Estrela': 0 };
  let notaSum = 0, notaCnt = 0;
  notaRows.forEach(r => {
    if (!keySet.has(toISO(parseDate(r.c?.[0])))) return;
    if (!allowRecord(cTxt(r, 1), cTxt(r, 2), 'todos', leaderFilter, agentsBase)) return;
    const v = cNum(r, 3);
    if (v > 0 && v <= 5) {
      const rd = Math.round(v);
      stars[rd === 1 ? '1 Estrela' : `${rd} Estrelas`]++;
      notaSum += v; notaCnt++;
    }
  });

  const tabTbl = tables.ligTabulacao || { cols: [], rows: [] };
  const tDateIdx = findHeaderIdx(tabTbl.cols, ['data', 'dia', 'inicio']);
  const tNameIdx = findHeaderIdx(tabTbl.cols, ['tabula', 'motivo', 'assunto', 'categoria']);
  const byTab = {};
  (tabTbl.rows || []).forEach(r => {
    if (!keySet.has(toISO(parseDate(r.c?.[tDateIdx >= 0 ? tDateIdx : 0])))) return;
    const lb = cTxt(r, tNameIdx);
    if (lb && !/^\d{2}\/\d{2}\/\d{4}/.test(lb)) byTab[lb] = (byTab[lb] || 0) + 1;
  });

  const hub = aggHubsoft(tables.hubsoft || { cols: [], rows: [] }, keySet, 'teleoperadores', leaderFilter, agentsBase);
  const totLig = totRec + totEfe;
  const tmaMedioMin = totLig > 0 ? (tempoRecMin + tempoEfeMin) / totLig : 0;
  const tmeMedioMin = totRec > 0 ? tempoEspMin / totRec : 0;

  return {
    mode: 'tele', startISO, endISO, lastDates,
    kpis: [
      { label: 'Lig. Recebidas', value: totRec.toLocaleString('pt-BR'), sub: `TME Médio: ${fmtHMS(tmeMedioMin)}`, accent: 'text-orange-300' },
      { label: 'Lig. Efetuadas', value: totEfe.toLocaleString('pt-BR'), sub: 'Contatos ativos', accent: 'text-blue-300' },
      { label: 'Total Ligações', value: totLig.toLocaleString('pt-BR'), sub: `Hubsoft: ${hub.total.toLocaleString('pt-BR')}`, accent: 'text-white' },
      { label: 'TMA Médio', value: fmtHMS(tmaMedioMin), sub: '(Tempo Rec + Efe) / Total', accent: 'text-rose-300' },
      { label: 'Avaliação Média', value: notaCnt ? `${(notaSum / notaCnt).toFixed(2)} ★` : '—', sub: `${notaCnt} avaliações`, accent: 'text-emerald-300' }
    ],
    daily: keys.map(k => ({
      label: dayBR(k).slice(0, 5), rec: byDay[k].rec, efe: byDay[k].efe,
      tma: byDay[k].tmaSecCnt ? +((byDay[k].tmaSecSum / byDay[k].tmaSecCnt) / 60).toFixed(2) : 0
    })),
    byAgent: topN(byAgent, 12), stars, starsTotal: notaCnt, byTab: topN(byTab, 10), hub
  };
}

function renderLastDatesBar(lastDates, refEndISO) {
  if (!lastDates || !lastDates.length) return '';
  return `
    <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80">
      <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Última data lançada:</span>
      ${lastDates.map(item => {
        const dt = item.lastDateISO;
        const isBehind = !dt || (refEndISO && dt < refEndISO);
        const cls = !dt
          ? 'bg-rose-950/60 border-rose-800 text-rose-300'
          : isBehind
            ? 'bg-amber-950/50 border-amber-700/80 text-amber-200'
            : 'bg-emerald-950/40 border-emerald-800/70 text-emerald-300';
        return `<span class="px-2 py-0.5 rounded-md border text-[10px] font-semibold ${cls}">${esc(item.label)}: ${dt ? dayBR(dt) : 'Sem data'}${isBehind ? ' ⚠' : ''}</span>`;
      }).join('')}
    </div>`;
}

export function initRelatorio(container) {
  if (!container) return;

  const todayISO = toISO(new Date());
  const yesterdayISO = addDaysISO(todayISO, -1);

  let activeSector = 'helpdesk';
  let activeLeader = 'TODOS';
  let activePreset = 'semanal';
  let startISO = addDaysISO(yesterdayISO, -6);
  let endISO = yesterdayISO;
  let charts = [];
  let cachedAgentsBase = null;

  container.innerHTML = `
    <div class="space-y-4">
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div id="rel-sector-tabs" class="flex flex-wrap items-center gap-1.5">
            ${SECTORS.map(s => `<button type="button" data-sector="${s.id}" class="rel-sec-btn px-3.5 py-2 rounded-lg text-xs font-semibold transition">${esc(s.label)}</button>`).join('')}
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <div class="flex items-center gap-1.5">
              <label for="rel-leader-select" class="text-[10px] font-bold uppercase text-slate-400">Liderança:</label>
              <select id="rel-leader-select" class="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs font-semibold text-slate-100">
                ${LEADERS.map(l => `<option value="${l.id}">${esc(l.label)}</option>`).join('')}
              </select>
            </div>
            <button id="rel-diag-toggle" type="button" class="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[11px] font-semibold text-slate-300 transition">Status da Planilha</button>
            <button id="rel-refresh" type="button" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">Atualizar</button>
          </div>
        </div>

        <div class="flex flex-wrap items-end justify-between gap-3">
          <div class="flex flex-wrap items-end gap-2">
            <div>
              <label for="rel-date-start" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Data Inicial</label>
              <input id="rel-date-start" type="date" value="${startISO}" class="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100" />
            </div>
            <div>
              <label for="rel-date-end" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Data Final</label>
              <input id="rel-date-end" type="date" value="${endISO}" class="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100" />
            </div>
            <button id="rel-apply-dates" type="button" class="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white transition">Aplicar</button>
          </div>
          <div id="rel-presets" class="flex flex-wrap items-center gap-1.5">
            <button type="button" data-preset="diario" class="rel-pre-btn px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition">Ontem</button>
            <button type="button" data-preset="semanal" class="rel-pre-btn px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition">7 dias</button>
            <button type="button" data-preset="mensal" class="rel-pre-btn px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition">31 dias</button>
            <button type="button" data-preset="mes_atual" class="rel-pre-btn px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition">Mês Atual</button>
          </div>
        </div>

        <div id="rel-last-dates"></div>
        <div id="rel-diag-panel" class="hidden rounded-lg bg-slate-950 border border-slate-800 p-3 text-[11px] text-slate-300 space-y-1"></div>
      </div>

      <div id="rel-alert" class="hidden rounded-xl border px-4 py-3 text-xs"></div>
      <div id="rel-body" class="space-y-4"></div>
    </div>`;

  const bodyEl = container.querySelector('#rel-body');
  const alertEl = container.querySelector('#rel-alert');
  const diagEl = container.querySelector('#rel-diag-panel');
  const lastDatesEl = container.querySelector('#rel-last-dates');
  const inpStart = container.querySelector('#rel-date-start');
  const inpEnd = container.querySelector('#rel-date-end');
  const selLeader = container.querySelector('#rel-leader-select');

  const clearCharts = () => { charts.forEach(c => { try { c.destroy(); } catch {} }); charts = []; };
  const addChart = (Chart, id, cfg) => {
    const el = container.querySelector(`#${id}`);
    if (!el) return;
    const localPlugins = Array.isArray(cfg.plugins) ? [...cfg.plugins, amzDataLabelsPlugin] : [amzDataLabelsPlugin];
    charts.push(new Chart(el, { ...cfg, plugins: localPlugins }));
  };

  const card = (id, title, sub = '', full = false, empty = false) => `
    <div class="rounded-xl border border-slate-800 bg-slate-900 p-4 flex flex-col gap-2 ${full ? 'lg:col-span-2' : ''}">
      <div><h3 class="text-xs font-extrabold uppercase tracking-wider text-white">${esc(title)}</h3>${sub ? `<p class="text-[11px] text-slate-400">${esc(sub)}</p>` : ''}</div>
      ${empty
        ? `<div class="h-56 flex items-center justify-center rounded-lg bg-slate-950/60 border border-slate-800/80 text-xs text-slate-500">Sem registros para este gráfico no período/filtro selecionado.</div>`
        : `<div class="relative w-full ${full ? 'h-80' : 'h-64'}"><canvas id="${id}"></canvas></div>`}
    </div>`;

  const hBar = (Chart, id, entries, color) => {
    if (!entries.length) return;
    addChart(Chart, id, {
      type: 'bar',
      data: { labels: entries.map(e => e[0]), datasets: [{ data: entries.map(e => e[1]), backgroundColor: color, borderRadius: 4, maxBarThickness: 22 }] },
      options: {
        indexAxis: 'y', responsive: true, maintainAspectRatio: false, layout: { padding: { right: 42 } }, plugins: { legend: { display: false } },
        scales: { x: { grace: '12%', grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } }, y: { grid: { display: false }, ticks: { color: '#e2e8f0', font: { size: 10 } } } }
      }
    });
  };

  const doughnut = (Chart, id, stars, total) => {
    if (!total) return;
    addChart(Chart, id, {
      type: 'doughnut',
      data: { labels: Object.keys(stars), datasets: [{ data: Object.values(stars), backgroundColor: ['#22c55e', '#38bdf8', '#facc15', '#fb923c', '#ef4444'], borderColor: '#0f172a', borderWidth: 2 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'right', labels: { color: '#cbd5e1', font: { size: 11 }, boxWidth: 12 } } } }
    });
  };

  async function render(ds) {
    const Chart = await ensureChartJS();
    clearCharts();
    lastDatesEl.innerHTML = renderLastDatesBar(ds.lastDates, ds.endISO);

    const kpis = `<div class="grid grid-cols-2 md:grid-cols-5 gap-3">${ds.kpis.map(k => `
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
        <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400 truncate">${esc(k.label)}</p>
        <p class="text-lg font-extrabold ${k.accent} mt-1 truncate">${esc(k.value)}</p>
        <p class="text-[10px] text-slate-400 mt-0.5 truncate">${esc(k.sub)}</p>
      </div>`).join('')}</div>`;

    const durationTooltip = {
      callbacks: { label: ctx => ctx.dataset.valueFormat === 'duration' ? `${ctx.dataset.label}: ${fmtHMS(ctx.parsed.y)}` : `${ctx.dataset.label}: ${Number(ctx.parsed.y).toLocaleString('pt-BR')}` }
    };

    if (ds.mode === 'chat') {
      const hasDaily = ds.daily.some(d => d.liq > 0 || d.tr > 0);
      const hasHour = Object.values(ds.byHour).some(v => v > 0);
      const sectorLabel = SECTORS.find(s => s.id === activeSector)?.label || 'Helpdesk';

      bodyEl.innerHTML = `${kpis}<div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        ${card('ch-main', `Atendimento Líquido × Transferência + TMA / 1º TMR (${sectorLabel})`, `Período: ${dayBR(ds.startISO)} a ${dayBR(ds.endISO)} • Tempos em duração (HH:MM:SS)`, true, !hasDaily)}
        ${card('ch-hour', 'Distribuição por Hora (07h às 22h)', 'Volume por faixa horária', false, !hasHour)}
        ${card('ch-stars', 'Avaliação (Estrelas)', 'Scores > 0 na aba CHAT NOTA', false, !ds.starsTotal)}
        ${card('ch-agent', 'Atendimento Chat por Agente', 'Líquido vs. Transferência', false, !ds.agentList.length)}
        ${card('ch-hub-ag', 'Atendimento Hubsoft por Agente', 'Registros na aba HUBSOFT', false, !ds.hub.agent.length)}
        ${card('ch-tab', 'Tabulação Chat (Top 10)', 'Coluna J da aba CHAT', false, !ds.byTab.length)}
        ${card('ch-hub-st', 'Status Hubsoft', 'Coluna O da aba HUBSOFT', false, !ds.hub.status.length)}
        ${card('ch-cid', 'Atendimento por Cidade Hubsoft (Top 10)', 'Demanda por município', false, !ds.hub.cidade.length)}
        ${card('ch-tipo', 'Tipo de Atendimento Hubsoft (Top 10)', 'Classificação dos chamados', false, !ds.hub.tipo.length)}
        ${card('ch-mot', 'Motivo de Fechamento Hubsoft (Top 10)', 'Causas de encerramento', false, !ds.hub.motivo.length)}
      </div>`;

      if (hasDaily) {
        const maxTmr = Math.max(...ds.daily.map(d => d.tmr), 1);
        addChart(Chart, 'ch-main', {
          type: 'bar',
          data: {
            labels: ds.daily.map(d => d.label),
            datasets: [
              { label: 'Atendimento Líquido', data: ds.daily.map(d => d.liq), backgroundColor: '#06b6d4', borderRadius: 4, yAxisID: 'y' },
              { label: 'Transferência', data: ds.daily.map(d => d.tr), backgroundColor: '#f59e0b', borderRadius: 4, yAxisID: 'y' },
              { label: 'TMA', data: ds.daily.map(d => d.tma), valueFormat: 'duration', labelPosition: 'top', type: 'line', borderColor: '#38bdf8', backgroundColor: '#38bdf8', borderWidth: 1.5, pointRadius: 2.5, tension: 0.3, yAxisID: 'y1' },
              { label: '1º TMR', data: ds.daily.map(d => d.tmr), valueFormat: 'duration', labelPosition: 'top', type: 'line', borderColor: '#10b981', backgroundColor: '#10b981', borderWidth: 1.5, pointRadius: 2.5, tension: 0.3, yAxisID: 'y2' }
            ]
          },
          options: {
            responsive: true, maintainAspectRatio: false, layout: { padding: { top: 24 } },
            plugins: { legend: { labels: { color: '#cbd5e1', font: { size: 11 } } }, tooltip: durationTooltip },
            scales: {
              x: { grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
              y: { position: 'left', grace: '20%', grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
              y1: { position: 'right', grace: '20%', grid: { display: false }, ticks: { color: '#38bdf8', font: { size: 10 }, callback: v => fmtHMS(v) } },
              y2: { display: false, min: 0, suggestedMax: Math.max(5, Math.ceil(maxTmr * 2.8)) }
            }
          }
        });
      }
      if (hasHour) {
        addChart(Chart, 'ch-hour', {
          type: 'bar',
          data: { labels: Object.keys(ds.byHour), datasets: [{ data: Object.values(ds.byHour), backgroundColor: '#06b6d4', borderRadius: 4 }] },
          options: { responsive: true, maintainAspectRatio: false, layout: { padding: { top: 20 } }, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false }, ticks: { color: '#94a3b8', font: { size: 10 } } }, y: { grace: '15%', grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } } } }
        });
      }
      doughnut(Chart, 'ch-stars', ds.stars, ds.starsTotal);
      if (ds.agentList.length) {
        addChart(Chart, 'ch-agent', {
          type: 'bar',
          data: { labels: ds.agentList.map(a => a[0]), datasets: [{ label: 'Líquido', data: ds.agentList.map(a => a[1].liq), backgroundColor: '#06b6d4', borderRadius: 4 }, { label: 'Transferência', data: ds.agentList.map(a => a[1].tr), backgroundColor: '#f59e0b', borderRadius: 4 }] },
          options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, layout: { padding: { right: 42 } }, plugins: { legend: { labels: { color: '#cbd5e1', font: { size: 10 } } } }, scales: { x: { grace: '12%', grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } }, y: { grid: { display: false }, ticks: { color: '#e2e8f0', font: { size: 10 } } } } }
        });
      }
      hBar(Chart, 'ch-hub-ag', ds.hub.agent, '#0ea5e9');
      hBar(Chart, 'ch-tab', ds.byTab, '#0891b2');
      hBar(Chart, 'ch-hub-st', ds.hub.status, '#6366f1');
      hBar(Chart, 'ch-cid', ds.hub.cidade, '#06b6d4');
      hBar(Chart, 'ch-tipo', ds.hub.tipo, '#38bdf8');
      hBar(Chart, 'ch-mot', ds.hub.motivo, '#0e7490');
    } else {
      const hasDaily = ds.daily.some(d => d.rec > 0 || d.efe > 0);
      bodyEl.innerHTML = `${kpis}<div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        ${card('ch-main', 'Atendimento Lig. Recebida e Efetuada + TMA', `Período: ${dayBR(ds.startISO)} a ${dayBR(ds.endISO)} • TMA em duração (HH:MM:SS)`, true, !hasDaily)}
        ${card('ch-stars', 'Avaliação (Estrelas)', 'Notas > 0 na aba LIG. NOTA', false, !ds.starsTotal)}
        ${card('ch-agent', 'Atendimento por Agente', 'Recebidas + Efetuadas', false, !ds.byAgent.length)}
        ${card('ch-hub-ag', 'Atendimento Hubsoft por Agente', 'Registros na aba HUBSOFT', false, !ds.hub.agent.length)}
        ${card('ch-tab', 'Tabulação (Top 10)', 'Aba LIG. TABULAÇÃO', false, !ds.byTab.length)}
        ${card('ch-cid', 'Atendimento por Cidade Hubsoft (Top 10)', 'Demanda por município', false, !ds.hub.cidade.length)}
        ${card('ch-tipo', 'Tipo de Atendimento Hubsoft (Top 10)', 'Classificação dos chamados', false, !ds.hub.tipo.length)}
        ${card('ch-mot', 'Motivo de Fechamento Hubsoft (Top 10)', 'Causas de encerramento', false, !ds.hub.motivo.length)}
      </div>`;

      if (hasDaily) {
        addChart(Chart, 'ch-main', {
          type: 'bar',
          data: {
            labels: ds.daily.map(d => d.label),
            datasets: [
              { label: 'Lig. Recebida', data: ds.daily.map(d => d.rec), backgroundColor: '#f97316', borderRadius: 4, yAxisID: 'y' },
              { label: 'Lig. Efetuada', data: ds.daily.map(d => d.efe), backgroundColor: '#2563eb', borderRadius: 4, yAxisID: 'y' },
              { label: 'TMA', data: ds.daily.map(d => d.tma), valueFormat: 'duration', labelPosition: 'top', type: 'line', borderColor: '#f43f5e', backgroundColor: '#f43f5e', borderWidth: 1.5, pointRadius: 2.5, tension: 0.3, yAxisID: 'y1' }
            ]
          },
          options: {
            responsive: true, maintainAspectRatio: false, layout: { padding: { top: 24 } },
            plugins: { legend: { labels: { color: '#cbd5e1', font: { size: 11 } } }, tooltip: durationTooltip },
            scales: {
              x: { grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
              y: { position: 'left', grace: '20%', grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
              y1: { position: 'right', grace: '20%', grid: { display: false }, ticks: { color: '#f43f5e', font: { size: 10 }, callback: v => fmtHMS(v) } }
            }
          }
        });
      }
      doughnut(Chart, 'ch-stars', ds.stars, ds.starsTotal);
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
      b.className = act ? 'rel-sec-btn px-3.5 py-2 rounded-lg text-xs font-bold bg-blue-600 text-white transition' : 'rel-sec-btn px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800 transition';
    });
    container.querySelectorAll('.rel-pre-btn').forEach(b => {
      const act = b.dataset.preset === activePreset;
      b.className = act ? 'rel-pre-btn px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-800 text-blue-300 border border-blue-500/60 transition' : 'rel-pre-btn px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800 transition';
    });
  }

  async function load(force = false) {
    syncButtons();
    alertEl.classList.add('hidden');
    if (!startISO || !endISO || startISO > endISO) {
      alertEl.className = 'rounded-xl border border-amber-700 bg-amber-950/40 text-amber-200 px-4 py-3 text-xs';
      alertEl.textContent = 'Selecione uma Data Inicial menor ou igual à Data Final.';
      alertEl.classList.remove('hidden');
      return;
    }

    const cKey = `${CACHE_PREFIX}${activeSector}_${activeLeader}_${startISO}_${endISO}`;
    const cached = !force ? readCache(cKey) : null;
    if (cached) await render(cached);
    else { clearCharts(); bodyEl.innerHTML = `<div class="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-xs text-slate-400">Consultando Relatório Oficial © (${dayBR(startISO)} a ${dayBR(endISO)})...</div>`; }

    try {
      if (!cachedAgentsBase || force) {
        try { cachedAgentsBase = await fetchAgentsBase(force); } catch { cachedAgentsBase = []; }
      }

      const isTele = activeSector === 'teleoperadores';
      const jobs = isTele
        ? [
            { k: 'ligRecebida', label: 'Lig. Recebida', s: SHEETS.ligRecebida, cols: 'A, B, C, E, G, J, P', d: 'A', di: 0, fullLocal: true },
            { k: 'ligEfetuada', label: 'Lig. Efetuada', s: SHEETS.ligEfetuada, cols: 'A, B, C, E, G', d: 'A', di: 0, fullLocal: true },
            { k: 'ligNota', label: 'Lig. Nota', s: SHEETS.ligNota, cols: 'A, B, C, E', d: 'A', di: 0, fullLocal: false },
            { k: 'ligTabulacao', label: 'Tabulação', s: SHEETS.ligTabulacao, cols: '*', d: 'A', di: 0, fullLocal: false },
            { k: 'hubsoft', label: 'Hubsoft', s: SHEETS.hubsoft, cols: '*', d: 'H', di: 7, fullLocal: false }
          ]
        : [
            { k: 'chat', label: 'Chat', s: SHEETS.chat, cols: 'A, C, F, J, P, R, S', d: 'C', di: 1, fullLocal: false },
            { k: 'chatNota', label: 'Chat Nota', s: SHEETS.chatNota, cols: 'A, C, U', d: 'C', di: 1, fullLocal: false },
            { k: 'hubsoft', label: 'Hubsoft', s: SHEETS.hubsoft, cols: '*', d: 'H', di: 7, fullLocal: false }
          ];

      const tables = {};
      const lastDates = [];
      const diagLines = [`<div><strong class="text-emerald-300">AGENTES BASE:</strong> ${cachedAgentsBase.length} agentes</div>`];
      const warns = [];

      await Promise.all(jobs.map(async job => {
        try {
          const res = await fetchSheetSmart(job.s, job.cols, job.d, job.di, startISO, endISO, { fullLocal: job.fullLocal, force });
          tables[job.k] = res.table;
          lastDates.push({ label: job.label, lastDateISO: res.meta.lastDateISO });
          diagLines.push(`<div><strong class="text-blue-300">${esc(res.meta.sheetName)}:</strong> ${res.meta.rows} linhas • Última data: ${dayBR(res.meta.lastDateISO)} • Modo: ${res.meta.filteredServer ? 'Servidor' : 'Local'}</div>`);
        } catch (e) {
          warns.push(`${job.s}: ${e.message}`);
          tables[job.k] = { cols: [], rows: [] };
          lastDates.push({ label: job.label, lastDateISO: '' });
          diagLines.push(`<div class="text-rose-300"><strong>${esc(job.s)}:</strong> Falha (${esc(e.message)})</div>`);
        }
      }));

      diagEl.innerHTML = `<p class="font-bold text-white mb-1">Status da Planilha (${dayBR(startISO)} a ${dayBR(endISO)})</p>${diagLines.join('')}`;
      const ds = isTele
        ? buildTeleDataset(tables, startISO, endISO, activeLeader, cachedAgentsBase, lastDates)
        : buildChatDataset(tables, startISO, endISO, activeSector, activeLeader, cachedAgentsBase, lastDates);

      writeCache(cKey, ds);
      await render(ds);

      if (warns.length) {
        alertEl.className = 'rounded-xl border border-amber-700 bg-amber-950/40 text-amber-200 px-4 py-3 text-xs';
        alertEl.innerHTML = `<strong>Atenção na leitura:</strong> ${esc(warns.join(' | '))}`;
        alertEl.classList.remove('hidden');
      }
    } catch (e) {
      if (!cached) bodyEl.innerHTML = `<div class="rounded-xl border border-rose-800 bg-rose-950/40 p-5 text-xs text-rose-200"><strong>Erro:</strong> ${esc(e.message)}</div>`;
    }
  }

  container.querySelector('#rel-sector-tabs').addEventListener('click', e => { const b = e.target.closest('.rel-sec-btn'); if (b && b.dataset.sector !== activeSector) { activeSector = b.dataset.sector; load(false); } });
  selLeader.addEventListener('change', () => { activeLeader = selLeader.value; load(false); });
  container.querySelector('#rel-presets').addEventListener('click', e => {
    const b = e.target.closest('.rel-pre-btn');
    if (!b) return;
    activePreset = b.dataset.preset;
    if (activePreset === 'diario') { startISO = yesterdayISO; endISO = yesterdayISO; }
    else if (activePreset === 'semanal') { startISO = addDaysISO(yesterdayISO, -6); endISO = yesterdayISO; }
    else if (activePreset === 'mensal') { startISO = addDaysISO(yesterdayISO, -30); endISO = yesterdayISO; }
    else if (activePreset === 'mes_atual') { startISO = `${todayISO.slice(0, 7)}-01`; endISO = todayISO; }
    inpStart.value = startISO; inpEnd.value = endISO; load(false);
  });
  container.querySelector('#rel-apply-dates').addEventListener('click', () => { activePreset = 'custom'; startISO = inpStart.value; endISO = inpEnd.value; load(false); });
  container.querySelector('#rel-diag-toggle').addEventListener('click', () => diagEl.classList.toggle('hidden'));
  container.querySelector('#rel-refresh').addEventListener('click', () => load(true));

  load(false);
}
