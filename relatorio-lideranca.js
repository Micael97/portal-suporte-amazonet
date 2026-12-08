const SHEET_ID = '18_IbqsgdguStBp39QOHUjRzH2kc3iPfXv0GueAQDtl0';
const CACHE_PREFIX = 'amz_rel_lid_v6_';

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
  { id: 'teleoperadores', label: 'Teleoperadores' }
];

const LEADERS = [
  { id: 'TODOS', label: 'Todas as Lideranças' },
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

// Todos os dias do intervalo (Seg–Dom)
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
    if (g) {
      const y = +g[1];
      if (y < 2020 || y > 2100) return null;
      return new Date(y, +g[2], +g[3], +(g[4] || 0), +(g[5] || 0), +(g[6] || 0));
    }
  }
  const txt = String(cell.f || cell.v || '').trim();
  const br = txt.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (br) {
    const y = br[3].length === 2 ? 2000 + +br[3] : +br[3];
    if (y < 2020 || y > 2100) return null;
    return new Date(y, +br[2] - 1, +br[1], +(br[4] || 0), +(br[5] || 0), +(br[6] || 0));
  }
  const iso = txt.match(/(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (iso) {
    const y = +iso[1];
    if (y < 2020 || y > 2100) return null;
    return new Date(y, +iso[2] - 1, +iso[3], +(iso[4] || 0), +(iso[5] || 0), +(iso[6] || 0));
  }
  return null;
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
  return (!Number.isNaN(n) && n > 0) ? (n < 1 ? n * 1440 : n) : null;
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

const topN = (obj, n = 10) => Object.entries(obj)
  .filter(([k, v]) => k && v > 0)
  .sort((a, b) => b[1] - a[1])
  .slice(0, n);

const findHeaderIdx = (cols, kws) => {
  const lb = (cols || []).map(c => norm(c.label));
  for (const kw of kws) {
    const i = lb.findIndex(l => l.includes(kw));
    if (i >= 0) return i;
  }
  return -1;
};

// Localiza coluna pela letra exata do Google Sheets (ex.: 'O' -> Coluna O)
const findColByLetter = (cols, letter, fallback) => {
  const target = String(letter || '').toUpperCase();
  const idx = (cols || []).findIndex(c => String(c?.id || '').toUpperCase() === target);
  return idx >= 0 ? idx : fallback;
};

function drawRoundedBg(ctx, x, y, w, h, r, fillStyle) {
  ctx.fillStyle = fillStyle;
  if (typeof ctx.roundRect === 'function') {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  } else {
    ctx.fillRect(x, y, w, h);
  }
}

// Plugin local de rótulos (isolado por gráfico — sem conflito com IPC ou Relatório)
const lidDataLabelsPlugin = {
  id: 'lidDataLabels',
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    const chartType = chart.config.type;
    const isHorizontal = chart.options?.indexAxis === 'y';
    const isStacked = Boolean(chart.options?.scales?.x?.stacked || chart.options?.scales?.y?.stacked);
    const drawnBoxes = [];
    const overlaps = (b) => drawnBoxes.some(o => !(b.x2 < o.x1 || b.x1 > o.x2 || b.y2 < o.y1 || b.y1 > o.y2));

    ctx.save();
    ctx.font = '700 10px system-ui, -apple-system, sans-serif';

    // 1. Pizza / Rosca
    if (chartType === 'pie' || chartType === 'doughnut') {
      const ds = chart.data.datasets?.[0];
      const meta = chart.getDatasetMeta(0);
      if (ds && meta && !meta.hidden) {
        const total = ds.data.reduce((a, b) => a + (Number(b) || 0), 0);
        meta.data.forEach((el, i) => {
          const raw = Number(ds.data[i]) || 0;
          if (!raw || !total || (raw / total) < 0.04) return;
          const pos = el.tooltipPosition();
          const txt = `${raw.toLocaleString('pt-BR')} (${((raw / total) * 100).toFixed(1)}%)`;
          const w = ctx.measureText(txt).width + 8;
          const h = 15;
          drawRoundedBg(ctx, pos.x - w / 2, pos.y - h / 2, w, h, 3, 'rgba(15, 23, 42, 0.78)');
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(txt, pos.x, pos.y);
        });
      }
      ctx.restore();
      return;
    }

    // 2. Barras horizontais empilhadas (Operadores × Status Hubsoft)
    if (isHorizontal && isStacked) {
      const dsList = chart.data.datasets || [];
      const rowCount = chart.data.labels?.length || 0;

      for (let i = 0; i < rowCount; i++) {
        let sum = 0;
        let activeSegs = 0;
        let lastEl = null;

        dsList.forEach((ds, dsIdx) => {
          const meta = chart.getDatasetMeta(dsIdx);
          if (meta.hidden) return;
          const v = Number(ds.data[i]) || 0;
          if (v > 0) {
            sum += v;
            activeSegs++;
            lastEl = meta.data[i];
          }
        });

        // Mostra rótulos internos apenas quando há 2+ status distintos (evita duplicar o total)
        if (activeSegs > 1) {
          dsList.forEach((ds, dsIdx) => {
            const meta = chart.getDatasetMeta(dsIdx);
            if (meta.hidden) return;
            const val = Number(ds.data[i]) || 0;
            if (val <= 0) return;
            const el = meta.data[i];
            const segWidth = Math.abs(el.x - el.base);
            const txt = val.toLocaleString('pt-BR');
            const tw = ctx.measureText(txt).width;
            if (segWidth >= tw + 8) {
              ctx.fillStyle = '#0f172a';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(txt, (el.base + el.x) / 2, el.y);
            }
          });
        }

        if (sum > 0 && lastEl) {
          ctx.fillStyle = '#f8fafc';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(sum.toLocaleString('pt-BR'), lastEl.x + 7, lastEl.y);
        }
      }

      ctx.restore();
      return;
    }

    // 3. Barras horizontais simples (Tabulações, Tipo Hubsoft, Motivo Hubsoft)
    if (isHorizontal) {
      chart.data.datasets.forEach((ds, dsIdx) => {
        const meta = chart.getDatasetMeta(dsIdx);
        if (meta.hidden) return;
        meta.data.forEach((el, i) => {
          const raw = Number(ds.data[i]);
          if (!raw || Number.isNaN(raw)) return;
          ctx.fillStyle = '#e2e8f0';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(raw.toLocaleString('pt-BR'), el.x + 6, el.y);
        });
      });
      ctx.restore();
      return;
    }

    // 4. Barras verticais (Diário / Horário) + Linha de TMA
    chart.data.datasets.forEach((ds, dsIdx) => {
      const meta = chart.getDatasetMeta(dsIdx);
      if (meta.hidden) return;
      const type = meta.type || chartType;

      meta.data.forEach((el, i) => {
        const raw = Number(ds.data[i]);
        if (!raw || Number.isNaN(raw)) return;

        const isDur = ds.valueFormat === 'duration';
        const text = isDur ? fmtHMS(raw) : raw.toLocaleString('pt-BR');
        const x = el.x;
        const y = type === 'line' ? el.y - 8 : el.y - 4;
        const color = type === 'line' ? (ds.borderColor || '#38bdf8') : '#e2e8f0';

        const w = ctx.measureText(text).width + 6;
        const h = 13;
        const box = { x1: x - w / 2, y1: y - h, x2: x + w / 2, y2: y };
        if (overlaps(box)) return;
        drawnBoxes.push(box);

        if (type === 'line') {
          drawRoundedBg(ctx, box.x1, box.y1, w, h, 3, 'rgba(15, 23, 42, 0.85)');
        }

        ctx.fillStyle = color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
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
      s.onload = res;
      s.onerror = () => rej(new Error('Falha ao carregar Chart.js.'));
      document.head.appendChild(s);
    });
  }
  return window.Chart;
}

function matchAgentName(rawName, targetNorm) {
  const n = norm(rawName);
  if (!n || !targetNorm) return false;
  if (n === targetNorm || n.includes(targetNorm) || targetNorm.includes(n)) return true;
  const p = targetNorm.split(' ').filter(Boolean);
  return p.length >= 2 && n.includes(p[0]) && n.includes(p[p.length - 1]);
}

function matchLeader(val, filter) {
  if (!filter || filter === 'TODOS') return true;
  const v = norm(val), f = norm(filter);
  return f === 'will' ? (v.includes('will') || v.includes('wilkem')) : v.includes(f);
}

async function fetchAgentsBase(force = false) {
  const bust = force ? `&_=${Date.now()}` : '';
  const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(SHEETS.agentesBase)}&tq=${encodeURIComponent('select B, C, D')}${bust}`;
  const table = parseGviz(await (await fetch(url)).text());
  const seen = new Set(), list = [];
  (table.rows || []).forEach(r => {
    const nome = cTxt(r, 0), lider = cTxt(r, 1), funcao = cTxt(r, 2);
    const n = norm(nome);
    if (!n || n === 'nome' || n === 'agente' || n === 'bot service account' || seen.has(n)) return;
    seen.add(n);
    list.push({ nome, normNome: n, lider: lider || '—', normLider: norm(lider), funcao, normFuncao: norm(funcao) });
  });
  return list.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

async function fetchSmart(sheetName, selectCols, dateCol, startISO, endISO, { fullLocal = false, force = false } = {}) {
  const bust = force ? `&_=${Date.now()}` : '';
  const base = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(sheetName)}`;

  if (fullLocal) {
    return parseGviz(await (await fetch(`${base}&tq=${encodeURIComponent(`select ${selectCols}`)}${bust}`)).text());
  }

  const metaRes = await fetch(`${base}&tq=${encodeURIComponent(`select ${dateCol} limit 1`)}${bust}`);
  const dType = parseGviz(await metaRes.text()).cols?.[0]?.type || 'string';
  const endNextISO = addDaysISO(endISO, 1);

  let q = `select ${selectCols} limit 15000`, server = false;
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
    if (fb.rows.length) table = fb;
  }
  return table;
}

function classifyHubStatus(rawStatus) {
  const s = norm(rawStatus);
  if (!s) return null;
  if (s.includes('aguard')) return 'aguardando';
  if (s.includes('pendent') || s.includes('andament') || s.includes('abert') || s.includes('reabert') || s.includes('atras')) return 'pendente';
  return 'resolvido';
}

function processHubsoft(hubTable, keySet, findAgent) {
  const cols = hubTable?.cols || [];
  const idxAg = findColByLetter(cols, 'A', 0);
  const idxDt = findColByLetter(cols, 'H', 7);
  // Travado na Coluna O (Status Hubsoft) para não colidir com colunas anteriores
  const idxStatus = findColByLetter(cols, 'O', 14);
  const idxTipo = findHeaderIdx(cols, ['tipo', 'assunto', 'categoria']);
  const idxMotivo = findHeaderIdx(cols, ['motivo', 'fechamento', 'solucao']);

  const tipoMap = {}, motivoMap = {};
  let res = 0, pen = 0, agu = 0;

  (hubTable?.rows || []).forEach(r => {
    if (!keySet.has(toISO(parseDate(r.c?.[idxDt])))) return;
    const st = findAgent(cTxt(r, idxAg));
    if (!st) return;

    const bucket = classifyHubStatus(cTxt(r, idxStatus));
    if (bucket) {
      st[bucket]++;
      if (bucket === 'resolvido') res++;
      else if (bucket === 'pendente') pen++;
      else agu++;
    }

    const tp = cTxt(r, idxTipo);
    if (tp) tipoMap[tp] = (tipoMap[tp] || 0) + 1;

    const mt = cTxt(r, idxMotivo);
    if (mt) motivoMap[mt] = (motivoMap[mt] || 0) + 1;
  });

  return {
    res, pen, agu,
    total: res + pen + agu,
    tipo: topN(tipoMap, 10),
    motivo: topN(motivoMap, 10)
  };
}

function buildHelpdeskDataset(tables, agents, startISO, endISO, modeLabel) {
  const keys = buildDateKeys(startISO, endISO);
  const keySet = new Set(keys);
  const byDay = Object.fromEntries(keys.map(k => [k, { liq: 0, tr: 0, tmaS: 0, tmaC: 0 }]));
  const byHour = {};
  for (let h = 7; h <= 22; h++) byHour[`${String(h).padStart(2, '0')}h`] = 0;

  const agentStats = {};
  agents.forEach(a => {
    agentStats[a.normNome] = {
      nome: a.nome, lider: a.lider,
      liq: 0, tr: 0, tmrS: 0, tmrC: 0, tmaS: 0, tmaC: 0,
      notaS: 0, notaC: 0, resolvido: 0, pendente: 0, aguardando: 0
    };
  });

  const findAgent = (raw) => {
    const k = Object.keys(agentStats).find(sn => matchAgentName(raw, sn));
    return k ? agentStats[k] : null;
  };

  const tabMap = {};
  let totLiq = 0, totTr = 0, tmrS = 0, tmrC = 0, tmaS = 0, tmaC = 0;

  // CHAT: A(0), C(1), J(2), R(3), S(4)
  (tables.chat?.rows || []).forEach(r => {
    const dt = parseDate(r.c?.[1]);
    const dk = toISO(dt);
    if (!keySet.has(dk)) return;
    const st = findAgent(cTxt(r, 0));
    if (!st) return;

    const tab = cTxt(r, 2);
    const isTr = norm(tab).includes('transfer');
    const tmr = parseMins(r.c?.[3]);
    const tma = parseMins(r.c?.[4]);

    if (isTr) { byDay[dk].tr++; st.tr++; totTr++; }
    else { byDay[dk].liq++; st.liq++; totLiq++; }

    if (tab) tabMap[tab] = (tabMap[tab] || 0) + 1;

    const hr = dt ? dt.getHours() : null;
    if (hr !== null && hr >= 7 && hr <= 22) byHour[`${String(hr).padStart(2, '0')}h`]++;

    if (tmr > 0) { st.tmrS += tmr; st.tmrC++; tmrS += tmr; tmrC++; }
    if (tma > 0) { byDay[dk].tmaS += tma; byDay[dk].tmaC++; st.tmaS += tma; st.tmaC++; tmaS += tma; tmaC++; }
  });

  // CHAT NOTA: A(0), C(1), U(2)
  const stars = { '5 Estrelas': 0, '4 Estrelas': 0, '3 Estrelas': 0, '2 Estrelas': 0, '1 Estrela': 0 };
  let notaS = 0, notaC = 0;
  (tables.chatNota?.rows || []).forEach(r => {
    if (!keySet.has(toISO(parseDate(r.c?.[1])))) return;
    const st = findAgent(cTxt(r, 0));
    if (!st) return;
    let v = cNum(r, 2);
    if (v === null) { const m = cTxt(r, 2).match(/[1-5]/); if (m) v = +m[0]; }
    if (v > 0 && v <= 5) {
      const rd = Math.round(v);
      stars[rd === 1 ? '1 Estrela' : `${rd} Estrelas`]++;
      st.notaS += v; st.notaC++; notaS += v; notaC++;
    }
  });

  const hub = processHubsoft(tables.hubsoft, keySet, findAgent);
  const rows = Object.values(agentStats).sort((a, b) => (b.liq + b.tr) - (a.liq + a.tr));
  const hubAgents = [...rows]
    .filter(r => (r.resolvido + r.pendente + r.aguardando) > 0)
    .sort((a, b) => (b.resolvido + b.pendente + b.aguardando) - (a.resolvido + a.pendente + a.aguardando));

  const bruto = totLiq + totTr;

  return {
    sector: 'helpdesk',
    startISO,
    endISO,
    modeLabel,
    kpis: [
      { label: 'Atendimento Líquido', value: totLiq.toLocaleString('pt-BR'), sub: `Bruto: ${bruto.toLocaleString('pt-BR')}`, accent: 'text-cyan-300' },
      { label: 'Transferências', value: totTr.toLocaleString('pt-BR'), sub: bruto ? `${((totTr / bruto) * 100).toFixed(1)}% do bruto` : '—', accent: 'text-amber-300' },
      { label: 'TMA Médio', value: fmtHMS(tmaC ? tmaS / tmaC : 0), sub: `1º TMR: ${fmtHMS(tmrC ? tmrS / tmrC : 0)}`, accent: 'text-blue-300' },
      { label: 'Nota Média (CSAT)', value: notaC ? `${(notaS / notaC).toFixed(2)} ★` : '—', sub: `${notaC} avaliações`, accent: 'text-emerald-300' },
      { label: 'Hubsoft Total', value: hub.total.toLocaleString('pt-BR'), sub: `Res: ${hub.res} • Pen: ${hub.pen} • Agu: ${hub.agu}`, accent: 'text-sky-300' }
    ],
    daily: keys.map(k => ({
      label: dayBR(k).slice(0, 5),
      bar1: byDay[k].liq,
      bar2: byDay[k].tr,
      tma: byDay[k].tmaC ? +(byDay[k].tmaS / byDay[k].tmaC).toFixed(2) : 0
    })),
    byHour,
    stars,
    starsTotal: notaC,
    byTab: topN(tabMap, 10),
    hubTipo: hub.tipo,
    hubMotivo: hub.motivo,
    hubAgents,
    rows
  };
}

function buildTeleDataset(tables, agents, startISO, endISO, modeLabel) {
  const keys = buildDateKeys(startISO, endISO);
  const keySet = new Set(keys);
  const byDay = Object.fromEntries(keys.map(k => [k, { rec: 0, efe: 0, tRecM: 0 }]));

  const agentStats = {};
  agents.forEach(a => {
    agentStats[a.normNome] = {
      nome: a.nome, lider: a.lider,
      rec: 0, efe: 0, tRecM: 0, tEspM: 0,
      notaS: 0, notaC: 0, tab: 0,
      resolvido: 0, pendente: 0, aguardando: 0
    };
  });

  const findAgent = (raw) => {
    const k = Object.keys(agentStats).find(sn => matchAgentName(raw, sn));
    return k ? agentStats[k] : null;
  };

  let totRec = 0, totEfe = 0, totRecM = 0, totEspM = 0, totTab = 0;

  // LIG. RECEBIDA: A(0), B(1), E(2), G(3), J(4)
  (tables.ligRecebida?.rows || []).forEach(r => {
    const dk = toISO(parseDate(r.c?.[0]));
    if (!keySet.has(dk)) return;
    const st = findAgent(cTxt(r, 1));
    if (!st) return;
    const qty = cNum(r, 2) ?? 0;
    const tTot = parseMins(r.c?.[3]) || 0;
    const tEsp = parseMins(r.c?.[4]) || 0;
    if (qty > 0) { byDay[dk].rec += qty; st.rec += qty; totRec += qty; }
    if (tTot > 0) { byDay[dk].tRecM += tTot; st.tRecM += tTot; totRecM += tTot; }
    if (tEsp > 0) { st.tEspM += tEsp; totEspM += tEsp; }
  });

  // LIG. EFETUADA: A(0), B(1), E(2)
  (tables.ligEfetuada?.rows || []).forEach(r => {
    const dk = toISO(parseDate(r.c?.[0]));
    if (!keySet.has(dk)) return;
    const st = findAgent(cTxt(r, 1));
    if (!st) return;
    const qty = cNum(r, 2) ?? 0;
    if (qty > 0) { byDay[dk].efe += qty; st.efe += qty; totEfe += qty; }
  });

  // LIG. NOTA: A(0), B(1), E(2)
  const stars = { '5 Estrelas': 0, '4 Estrelas': 0, '3 Estrelas': 0, '2 Estrelas': 0, '1 Estrela': 0 };
  let notaS = 0, notaC = 0;
  (tables.ligNota?.rows || []).forEach(r => {
    if (!keySet.has(toISO(parseDate(r.c?.[0])))) return;
    const st = findAgent(cTxt(r, 1));
    if (!st) return;
    const v = cNum(r, 2);
    if (v > 0 && v <= 5) {
      const rd = Math.round(v);
      stars[rd === 1 ? '1 Estrela' : `${rd} Estrelas`]++;
      st.notaS += v; st.notaC++; notaS += v; notaC++;
    }
  });

  // LIG. TABULAÇÃO (detecção automática de Data, Agente e Nome da Tabulação)
  const tabTbl = tables.ligTabulacao || { cols: [], rows: [] };
  const tDateIdx = findHeaderIdx(tabTbl.cols, ['data', 'dia', 'inicio']);
  const tAgIdx = findHeaderIdx(tabTbl.cols, ['agente', 'operador', 'atendente', 'usuario', 'nome']);
  const tNameIdx = findHeaderIdx(tabTbl.cols, ['tabula', 'motivo', 'assunto', 'categoria']);
  const tabMap = {};
  (tabTbl.rows || []).forEach(r => {
    if (!keySet.has(toISO(parseDate(r.c?.[tDateIdx >= 0 ? tDateIdx : 0])))) return;
    const st = findAgent(cTxt(r, tAgIdx >= 0 ? tAgIdx : 1));
    if (!st) return;
    st.tab++;
    totTab++;
    const lb = cTxt(r, tNameIdx);
    if (lb && !/^\d{2}\/\d{2}\/\d{4}/.test(lb)) tabMap[lb] = (tabMap[lb] || 0) + 1;
  });

  const hub = processHubsoft(tables.hubsoft, keySet, findAgent);
  const rows = Object.values(agentStats).sort((a, b) => (b.rec + b.efe) - (a.rec + a.efe));
  const hubAgents = [...rows]
    .filter(r => (r.resolvido + r.pendente + r.aguardando) > 0)
    .sort((a, b) => (b.resolvido + b.pendente + b.aguardando) - (a.resolvido + a.pendente + a.aguardando));

  const totLig = totRec + totEfe;
  const tmaPabx = totRec > 0 ? totRecM / totRec : 0;
  const tmeMedio = totRec > 0 ? totEspM / totRec : 0;

  return {
    sector: 'teleoperadores',
    startISO,
    endISO,
    modeLabel,
    kpis: [
      { label: 'Lig. Recebidas', value: totRec.toLocaleString('pt-BR'), sub: `TME Médio: ${fmtHMS(tmeMedio)}`, accent: 'text-orange-300' },
      { label: 'Lig. Efetuadas', value: totEfe.toLocaleString('pt-BR'), sub: `Total Ligações: ${totLig.toLocaleString('pt-BR')}`, accent: 'text-blue-300' },
      { label: 'TMA Médio (PABX)', value: fmtHMS(tmaPabx), sub: 'Apenas Ligações Recebidas', accent: 'text-rose-300' },
      { label: 'Nota / Tabulação', value: notaC ? `${(notaS / notaC).toFixed(2)} ★` : '—', sub: `${notaC} notas • ${totTab} tabul.`, accent: 'text-emerald-300' },
      { label: 'Hubsoft Total', value: hub.total.toLocaleString('pt-BR'), sub: `Res: ${hub.res} • Pen: ${hub.pen} • Agu: ${hub.agu}`, accent: 'text-sky-300' }
    ],
    daily: keys.map(k => ({
      label: dayBR(k).slice(0, 5),
      bar1: byDay[k].rec,
      bar2: byDay[k].efe,
      tma: byDay[k].rec > 0 ? +(byDay[k].tRecM / byDay[k].rec).toFixed(2) : 0
    })),
    byHour: null,
    stars,
    starsTotal: notaC,
    byTab: topN(tabMap, 10),
    hubTipo: hub.tipo,
    hubMotivo: hub.motivo,
    hubAgents,
    rows
  };
}

export function initRelatorioLideranca(arg) {
  const container = (arg && arg.nodeType === 1) ? arg : arg?.container;
  if (!container) return;

  const todayISO = toISO(new Date());
  const yesterdayISO = addDaysISO(todayISO, -1);

  const state = {
    sector: 'helpdesk',
    viewMode: 'equipe',
    startISO: addDaysISO(yesterdayISO, -6),
    endISO: yesterdayISO,
    leader: 'TODOS',
    agent: '',
    preset: 'semanal'
  };

  let agentsBase = [];
  let charts = [];
  let requestId = 0;

  container.innerHTML = `
    <div class="space-y-4">
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div id="lid-sector-tabs" class="flex flex-wrap items-center gap-2">
            ${SECTORS.map(s => `
              <button type="button" data-sector="${s.id}" class="lid-sec-btn px-4 py-2 rounded-lg text-xs transition">${esc(s.label)}</button>
            `).join('')}
          </div>

          <button id="lid-refresh" type="button" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
            Atualizar
          </button>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 items-end">
          <div>
            <label for="lid-start" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Data Inicial</label>
            <input id="lid-start" type="date" value="${state.startISO}" class="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100" />
          </div>
          <div>
            <label for="lid-end" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Data Final</label>
            <input id="lid-end" type="date" value="${state.endISO}" class="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100" />
          </div>
          <div>
            <label for="lid-view-mode" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Exibição</label>
            <select id="lid-view-mode" class="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100">
              <option value="equipe" selected>Equipe</option>
              <option value="individual">Individual</option>
            </select>
          </div>
          <div>
            <label for="lid-leader" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Liderança</label>
            <select id="lid-leader" class="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100">
              ${LEADERS.map(l => `<option value="${l.id}">${esc(l.label)}</option>`).join('')}
            </select>
          </div>
          <div id="lid-agent-wrap" class="hidden">
            <label for="lid-agent" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Operador</label>
            <select id="lid-agent" class="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100"></select>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" data-preset="diario" class="lid-pre-btn px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition">Ontem</button>
            <button type="button" data-preset="semanal" class="lid-pre-btn px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition">7 dias</button>
            <button type="button" data-preset="mensal" class="lid-pre-btn px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition">31 dias</button>
            <button type="button" data-preset="mes_atual" class="lid-pre-btn px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition">Mês Atual</button>
          </div>
          <button id="lid-apply" type="button" class="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white transition">Aplicar</button>
        </div>
      </div>

      <div id="lid-body" class="space-y-4"></div>
    </div>
  `;

  const bodyEl = container.querySelector('#lid-body');
  const inpStart = container.querySelector('#lid-start');
  const inpEnd = container.querySelector('#lid-end');
  const selViewMode = container.querySelector('#lid-view-mode');
  const selLeader = container.querySelector('#lid-leader');
  const agentWrap = container.querySelector('#lid-agent-wrap');
  const selAgent = container.querySelector('#lid-agent');

  const clearCharts = () => { charts.forEach(c => { try { c.destroy(); } catch {} }); charts = []; };

  function syncButtons() {
    agentWrap.classList.toggle('hidden', state.viewMode !== 'individual');

    container.querySelectorAll('.lid-sec-btn').forEach(b => {
      const act = b.dataset.sector === state.sector;
      b.className = act
        ? 'lid-sec-btn px-4 py-2 rounded-lg text-xs font-bold bg-blue-600 text-white transition'
        : 'lid-sec-btn px-4 py-2 rounded-lg text-xs font-semibold bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800 transition';
    });
    container.querySelectorAll('.lid-pre-btn').forEach(b => {
      const act = b.dataset.preset === state.preset;
      b.className = act
        ? 'lid-pre-btn px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-800 text-blue-300 border border-blue-500/60 transition'
        : 'lid-pre-btn px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800 transition';
    });
  }

  function populateAgentSelect(sectorAgents) {
    const filtered = sectorAgents.filter(a => matchLeader(a.normLider, state.leader));
    if (!filtered.length) {
      selAgent.innerHTML = '<option value="">Nenhum operador encontrado</option>';
      state.agent = '';
      return filtered;
    }

    selAgent.innerHTML = filtered
      .map(a => `<option value="${esc(a.normNome)}">${esc(a.nome)}</option>`)
      .join('');

    if (filtered.some(a => a.normNome === state.agent)) {
      selAgent.value = state.agent;
    } else {
      state.agent = filtered[0].normNome;
      selAgent.value = state.agent;
    }
    return filtered;
  }

  function renderHBar(Chart, canvasId, entries, color) {
    const el = container.querySelector(`#${canvasId}`);
    if (!el || !entries.length) return;
    charts.push(new Chart(el, {
      type: 'bar',
      plugins: [lidDataLabelsPlugin],
      data: {
        labels: entries.map(e => e[0]),
        datasets: [{ data: entries.map(e => e[1]), backgroundColor: color, borderRadius: 4, maxBarThickness: 22 }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { right: 48 } },
        plugins: { legend: { display: false }, datalabels: { display: false } },
        scales: {
          x: { grace: '12%', grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
          y: { grid: { display: false }, ticks: { color: '#e2e8f0', font: { size: 10 } } }
        }
      }
    }));
  }

  async function renderDashboard(ds) {
    const Chart = await ensureChartJS();
    clearCharts();

    const isHd = ds.sector === 'helpdesk';
    const hasDaily = ds.daily.some(d => d.bar1 > 0 || d.bar2 > 0);
    const hasHub = ds.hubAgents.length > 0;
    const hasHour = Boolean(ds.byHour && Object.values(ds.byHour).some(v => v > 0));
    const hubHeight = Math.max(220, ds.hubAgents.length * 36 + 64);

    const kpiHtml = `
      <div class="grid grid-cols-2 md:grid-cols-5 gap-3">
        ${ds.kpis.map(k => `
          <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
            <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400 truncate">${esc(k.label)}</p>
            <p class="text-lg font-extrabold ${k.accent} mt-1 truncate">${esc(k.value)}</p>
            <p class="text-[10px] text-slate-400 mt-0.5 truncate">${esc(k.sub)}</p>
          </div>`).join('')}
      </div>
    `;

    const chartCard = (id, title, sub, hasData, emptyMsg = 'Sem registros para este filtro.', heightClass = 'h-64') => `
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-2">
        <div>
          <h3 class="text-xs font-extrabold uppercase tracking-wider text-white">${esc(title)}</h3>
          <p class="text-[11px] text-slate-400">${esc(sub)}</p>
        </div>
        ${hasData
          ? `<div class="relative w-full ${heightClass}"><canvas id="${id}"></canvas></div>`
          : `<div class="h-56 flex items-center justify-center rounded-lg bg-slate-950/60 border border-slate-800 text-xs text-slate-500 text-center px-4">${esc(emptyMsg)}</div>`
        }
      </div>
    `;

    const tableHtml = isHd
      ? `
        <table class="w-full text-left border-collapse text-xs">
          <thead>
            <tr class="bg-slate-800/80 text-slate-300 text-[10px] uppercase">
              <th class="py-2.5 px-3">Operador</th>
              <th class="py-2.5 px-2">Liderança</th>
              <th class="py-2.5 px-2 text-right">Líquido</th>
              <th class="py-2.5 px-2 text-right">Transf.</th>
              <th class="py-2.5 px-2 text-center">1º TMR</th>
              <th class="py-2.5 px-2 text-center">TMA Médio</th>
              <th class="py-2.5 px-2 text-center">Nota (CSAT)</th>
              <th class="py-2.5 px-2 text-right text-emerald-300">Resolvido</th>
              <th class="py-2.5 px-2 text-right text-amber-300">Pendente</th>
              <th class="py-2.5 px-2 text-right text-sky-300">Aguardando</th>
              <th class="py-2.5 px-3 text-right">Total Hubsoft</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/80">
            ${ds.rows.map(r => {
              const hubTot = r.resolvido + r.pendente + r.aguardando;
              return `
                <tr class="hover:bg-slate-800/40">
                  <td class="py-2 px-3 font-semibold text-white whitespace-nowrap">${esc(r.nome)}</td>
                  <td class="py-2 px-2 text-slate-400 whitespace-nowrap">${esc(r.lider)}</td>
                  <td class="py-2 px-2 text-right font-bold text-cyan-300">${r.liq}</td>
                  <td class="py-2 px-2 text-right text-amber-300">${r.tr}</td>
                  <td class="py-2 px-2 text-center text-slate-300">${fmtHMS(r.tmrC ? r.tmrS / r.tmrC : 0)}</td>
                  <td class="py-2 px-2 text-center text-blue-300">${fmtHMS(r.tmaC ? r.tmaS / r.tmaC : 0)}</td>
                  <td class="py-2 px-2 text-center text-emerald-300">${r.notaC ? `${(r.notaS / r.notaC).toFixed(2)} (${r.notaC})` : '—'}</td>
                  <td class="py-2 px-2 text-right text-emerald-300">${r.resolvido}</td>
                  <td class="py-2 px-2 text-right text-amber-300">${r.pendente}</td>
                  <td class="py-2 px-2 text-right text-sky-300">${r.aguardando}</td>
                  <td class="py-2 px-3 text-right font-extrabold text-white">${hubTot}</td>
                </tr>`;
            }).join('')}
          </tbody>
        </table>`
      : `
        <table class="w-full text-left border-collapse text-xs">
          <thead>
            <tr class="bg-slate-800/80 text-slate-300 text-[10px] uppercase">
              <th class="py-2.5 px-3">Teleoperador</th>
              <th class="py-2.5 px-2">Liderança</th>
              <th class="py-2.5 px-2 text-right">Recebidas</th>
              <th class="py-2.5 px-2 text-right">Efetuadas</th>
              <th class="py-2.5 px-2 text-center">TMA (Rec.)</th>
              <th class="py-2.5 px-2 text-center">Nota (CSAT)</th>
              <th class="py-2.5 px-2 text-right">Tabul.</th>
              <th class="py-2.5 px-2 text-right text-emerald-300">Resolvido</th>
              <th class="py-2.5 px-2 text-right text-amber-300">Pendente</th>
              <th class="py-2.5 px-2 text-right text-sky-300">Aguardando</th>
              <th class="py-2.5 px-3 text-right">Total Hubsoft</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/80">
            ${ds.rows.map(r => {
              const hubTot = r.resolvido + r.pendente + r.aguardando;
              return `
                <tr class="hover:bg-slate-800/40">
                  <td class="py-2 px-3 font-semibold text-white whitespace-nowrap">${esc(r.nome)}</td>
                  <td class="py-2 px-2 text-slate-400 whitespace-nowrap">${esc(r.lider)}</td>
                  <td class="py-2 px-2 text-right font-bold text-orange-300">${r.rec}</td>
                  <td class="py-2 px-2 text-right font-bold text-blue-300">${r.efe}</td>
                  <td class="py-2 px-2 text-center text-rose-300">${fmtHMS(r.rec > 0 ? r.tRecM / r.rec : 0)}</td>
                  <td class="py-2 px-2 text-center text-emerald-300">${r.notaC ? `${(r.notaS / r.notaC).toFixed(2)} (${r.notaC})` : '—'}</td>
                  <td class="py-2 px-2 text-right text-amber-300">${r.tab}</td>
                  <td class="py-2 px-2 text-right text-emerald-300">${r.resolvido}</td>
                  <td class="py-2 px-2 text-right text-amber-300">${r.pendente}</td>
                  <td class="py-2 px-2 text-right text-sky-300">${r.aguardando}</td>
                  <td class="py-2 px-3 text-right font-extrabold text-white">${hubTot}</td>
                </tr>`;
            }).join('')}
          </tbody>
        </table>`;

    bodyEl.innerHTML = `
      ${kpiHtml}

      <!-- 1. Gráfico Superior: Atendimentos vs TMA -->
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-2">
        <div>
          <h3 class="text-xs font-extrabold uppercase tracking-wider text-white">Atendimentos vs TMA</h3>
          <p class="text-[11px] text-slate-400">
            Modo: ${esc(ds.modeLabel)} • Período: ${dayBR(ds.startISO)} a ${dayBR(ds.endISO)} • ${isHd ? 'Helpdesk (Seg–Dom)' : 'Teleoperadores (TMA padrão PABX — Recebidas)'}
          </p>
        </div>
        ${hasDaily
          ? `<div class="relative w-full h-80"><canvas id="lid-ch-daily"></canvas></div>`
          : `<div class="h-56 flex items-center justify-center rounded-lg bg-slate-950/60 border border-slate-800 text-xs text-slate-500">Sem atendimentos registrados neste período.</div>`
        }
      </div>

      <!-- 2. Distribuição de Atendimento por Hora (07h às 22h) — acima de Operadores × Status Hubsoft -->
      ${isHd
        ? chartCard('lid-ch-hour', 'Distribuição de Atendimento por Hora (07h às 22h)', `Volume horário — ${ds.modeLabel}`, hasHour, 'Sem registros horários neste período.', 'h-64')
        : chartCard('lid-ch-hour', 'Distribuição de Atendimento por Hora (07h às 22h)', 'Indisponível para Teleoperadores', false, 'As abas LIG. RECEBIDA e LIG. EFETUADA consolidam apenas totais diários (sem horário por ligação).')
      }

      <!-- 3. Operadores × Status Hubsoft -->
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-2">
        <div>
          <h3 class="text-xs font-extrabold uppercase tracking-wider text-white">Operadores × Status Hubsoft</h3>
          <p class="text-[11px] text-slate-400">Resolvido, Pendente e Aguardando (${esc(ds.modeLabel)})</p>
        </div>
        ${hasHub
          ? `<div class="relative w-full" style="height:${hubHeight}px"><canvas id="lid-ch-hub"></canvas></div>`
          : `<div class="h-56 flex items-center justify-center rounded-lg bg-slate-950/60 border border-slate-800 text-xs text-slate-500">Sem registros Hubsoft para este filtro.</div>`
        }
      </div>

      <!-- 4. Grade 2x2: Notas (Pizza), Tabulações, Tipo Hubsoft e Motivo Hubsoft -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        ${chartCard('lid-ch-stars', 'Avaliação (Notas)', `${isHd ? 'Aba CHAT NOTA' : 'Aba LIG. NOTA'} • Total: ${ds.starsTotal} avaliações`, ds.starsTotal > 0, 'Sem avaliações registradas neste período.', 'h-72')}
        ${chartCard('lid-ch-tab', 'Tabulações (Top 10)', isHd ? 'Coluna J da aba CHAT' : 'Aba LIG. TABULAÇÃO', ds.byTab.length > 0, 'Sem tabulações registradas neste período.', 'h-72')}
        ${chartCard('lid-ch-tipo', 'Tipo de Atendimento (Hubsoft — Top 10)', `Classificação dos chamados (${ds.modeLabel})`, ds.hubTipo.length > 0, 'Sem registros de tipo de atendimento no Hubsoft.', 'h-72')}
        ${chartCard('lid-ch-motivo', 'Motivo de Fechamento (Hubsoft — Top 10)', `Causas de encerramento (${ds.modeLabel})`, ds.hubMotivo.length > 0, 'Sem registros de motivo de fechamento no Hubsoft.', 'h-72')}
      </div>

      <!-- 5. Tabela Consolidada -->
      <div class="rounded-xl border border-slate-800 bg-slate-900 overflow-x-auto">${tableHtml}</div>
    `;

    // Render: Atendimentos vs TMA
    if (hasDaily) {
      const lineColor = isHd ? '#38bdf8' : '#f43f5e';
      charts.push(new Chart(container.querySelector('#lid-ch-daily'), {
        type: 'bar',
        plugins: [lidDataLabelsPlugin],
        data: {
          labels: ds.daily.map(d => d.label),
          datasets: [
            {
              label: isHd ? 'Líquido' : 'Lig. Recebida',
              data: ds.daily.map(d => d.bar1),
              backgroundColor: isHd ? '#06b6d4' : '#f97316',
              borderRadius: 4,
              yAxisID: 'y'
            },
            {
              label: isHd ? 'Transferência' : 'Lig. Efetuada',
              data: ds.daily.map(d => d.bar2),
              backgroundColor: isHd ? '#f59e0b' : '#2563eb',
              borderRadius: 4,
              yAxisID: 'y'
            },
            {
              label: isHd ? 'TMA' : 'TMA (Rec.)',
              data: ds.daily.map(d => d.tma),
              valueFormat: 'duration',
              type: 'line',
              borderColor: lineColor,
              backgroundColor: lineColor,
              borderWidth: 1.5,
              pointRadius: 2.5,
              tension: 0.3,
              yAxisID: 'y1'
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          layout: { padding: { top: 24 } },
          plugins: {
            legend: { labels: { color: '#cbd5e1', font: { size: 11 } } },
            datalabels: { display: false },
            tooltip: {
              callbacks: {
                label: ctx => ctx.dataset.valueFormat === 'duration'
                  ? `${ctx.dataset.label}: ${fmtHMS(ctx.parsed.y)}`
                  : `${ctx.dataset.label}: ${Number(ctx.parsed.y).toLocaleString('pt-BR')}`
              }
            }
          },
          scales: {
            x: { grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
            y: { position: 'left', grace: '20%', grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
            y1: { position: 'right', grace: '20%', grid: { display: false }, ticks: { color: lineColor, font: { size: 10 }, callback: v => fmtHMS(v) } }
          }
        }
      }));
    }

    // Render: Distribuição por Hora (Helpdesk)
    if (isHd && hasHour) {
      charts.push(new Chart(container.querySelector('#lid-ch-hour'), {
        type: 'bar',
        plugins: [lidDataLabelsPlugin],
        data: {
          labels: Object.keys(ds.byHour),
          datasets: [{ data: Object.values(ds.byHour), backgroundColor: '#06b6d4', borderRadius: 4 }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          layout: { padding: { top: 20 } },
          plugins: { legend: { display: false }, datalabels: { display: false } },
          scales: {
            x: { grid: { display: false }, ticks: { color: '#94a3b8', font: { size: 10 } } },
            y: { grace: '15%', grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } }
          }
        }
      }));
    }

    // Render: Operadores × Status Hubsoft (Verde = Resolvido, Laranja = Pendente, Azul = Aguardando)
    if (hasHub) {
      charts.push(new Chart(container.querySelector('#lid-ch-hub'), {
        type: 'bar',
        plugins: [lidDataLabelsPlugin],
        data: {
          labels: ds.hubAgents.map(a => a.nome),
          datasets: [
            { label: 'Resolvido', data: ds.hubAgents.map(a => a.resolvido), backgroundColor: '#22c55e', borderRadius: 3, maxBarThickness: 22 },
            { label: 'Pendente', data: ds.hubAgents.map(a => a.pendente), backgroundColor: '#f59e0b', borderRadius: 3, maxBarThickness: 22 },
            { label: 'Aguardando', data: ds.hubAgents.map(a => a.aguardando), backgroundColor: '#38bdf8', borderRadius: 3, maxBarThickness: 22 }
          ]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          layout: { padding: { right: 54 } },
          plugins: {
            legend: { labels: { color: '#cbd5e1', font: { size: 11 } } },
            datalabels: { display: false }
          },
          scales: {
            x: { stacked: true, grace: '12%', grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
            y: { stacked: true, grid: { display: false }, ticks: { color: '#e2e8f0', font: { size: 10 } } }
          }
        }
      }));
    }

    // Render: Pizza de Notas
    if (ds.starsTotal > 0) {
      const starEntries = Object.entries(ds.stars);
      charts.push(new Chart(container.querySelector('#lid-ch-stars'), {
        type: 'pie',
        plugins: [lidDataLabelsPlugin],
        data: {
          labels: starEntries.map(([k, v]) => `${k}: ${v}`),
          datasets: [{
            data: starEntries.map(([, v]) => v),
            backgroundColor: ['#22c55e', '#38bdf8', '#facc15', '#fb923c', '#ef4444'],
            borderColor: '#0f172a',
            borderWidth: 2
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            datalabels: { display: false },
            legend: { position: 'right', labels: { color: '#cbd5e1', font: { size: 11 }, boxWidth: 12 } },
            tooltip: {
              callbacks: {
                label: ctx => {
                  const val = Number(ctx.parsed) || 0;
                  const pct = ds.starsTotal ? ((val / ds.starsTotal) * 100).toFixed(1) : '0.0';
                  return `${ctx.label} (${pct}%)`;
                }
              }
            }
          }
        }
      }));
    }

    // Render: Tabulações, Tipo Hubsoft e Motivo Hubsoft
    renderHBar(Chart, 'lid-ch-tab', ds.byTab, isHd ? '#0891b2' : '#ea580c');
    renderHBar(Chart, 'lid-ch-tipo', ds.hubTipo, isHd ? '#38bdf8' : '#fb923c');
    renderHBar(Chart, 'lid-ch-motivo', ds.hubMotivo, isHd ? '#0e7490' : '#c2410c');
  }

  async function load(force = false) {
    const myReq = ++requestId;
    const targetSector = state.sector;
    state.startISO = inpStart.value;
    state.endISO = inpEnd.value;
    state.viewMode = selViewMode.value;
    state.leader = selLeader.value;
    syncButtons();

    if (!state.startISO || !state.endISO || state.startISO > state.endISO) {
      clearCharts();
      bodyEl.innerHTML = `<div class="rounded-xl border border-amber-700 bg-amber-950/40 p-4 text-xs text-amber-200">Selecione uma Data Inicial menor ou igual à Data Final.</div>`;
      return;
    }

    clearCharts();
    bodyEl.innerHTML = `<div class="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-xs text-slate-400">Carregando Relatório Liderança — ${targetSector === 'helpdesk' ? 'Helpdesk' : 'Teleoperadores'} (${dayBR(state.startISO)} a ${dayBR(state.endISO)})...</div>`;

    try {
      if (!agentsBase.length || force) {
        agentsBase = await fetchAgentsBase(force);
      }
      if (myReq !== requestId) return;

      const fnKey = targetSector === 'helpdesk' ? 'helpdesk' : 'teleoperador';
      const sectorAgents = agentsBase.filter(a => a.normFuncao.includes(fnKey));
      const leaderFiltered = populateAgentSelect(sectorAgents);

      let targetAgents = leaderFiltered;
      let effectiveAgentKey = 'TODOS';
      if (state.viewMode === 'individual') {
        state.agent = selAgent.value;
        effectiveAgentKey = state.agent || 'NONE';
        targetAgents = leaderFiltered.filter(a => a.normNome === state.agent);
      }

      const cKey = `${CACHE_PREFIX}${targetSector}_${state.viewMode}_${state.leader}_${effectiveAgentKey}_${state.startISO}_${state.endISO}`;
      const cached = !force ? readCache(cKey) : null;
      if (cached) {
        await renderDashboard(cached);
        return;
      }

      const modeLabel = state.viewMode === 'individual'
        ? `INDIVIDUAL • ${targetAgents[0]?.nome || 'SEM OPERADOR'}`
        : (state.leader !== 'TODOS' ? `EQUIPE ${state.leader}` : 'EQUIPE');

      let ds;
      if (targetSector === 'helpdesk') {
        const [chat, chatNota, hubsoft] = await Promise.all([
          fetchSmart(SHEETS.chat, 'A, C, J, R, S', 'C', state.startISO, state.endISO, { force }),
          fetchSmart(SHEETS.chatNota, 'A, C, U', 'C', state.startISO, state.endISO, { force }),
          fetchSmart(SHEETS.hubsoft, '*', 'H', state.startISO, state.endISO, { force })
        ]);
        if (myReq !== requestId) return;
        ds = buildHelpdeskDataset({ chat, chatNota, hubsoft }, targetAgents, state.startISO, state.endISO, modeLabel);
      } else {
        const [ligRecebida, ligEfetuada, ligTabulacao, ligNota, hubsoft] = await Promise.all([
          fetchSmart(SHEETS.ligRecebida, 'A, B, E, G, J', 'A', state.startISO, state.endISO, { fullLocal: true, force }),
          fetchSmart(SHEETS.ligEfetuada, 'A, B, E', 'A', state.startISO, state.endISO, { fullLocal: true, force }),
          fetchSmart(SHEETS.ligTabulacao, '*', 'A', state.startISO, state.endISO, { fullLocal: true, force }),
          fetchSmart(SHEETS.ligNota, 'A, B, E', 'A', state.startISO, state.endISO, { fullLocal: true, force }),
          fetchSmart(SHEETS.hubsoft, '*', 'H', state.startISO, state.endISO, { force })
        ]);
        if (myReq !== requestId) return;
        ds = buildTeleDataset({ ligRecebida, ligEfetuada, ligTabulacao, ligNota, hubsoft }, targetAgents, state.startISO, state.endISO, modeLabel);
      }

      writeCache(cKey, ds);
      await renderDashboard(ds);
    } catch (err) {
      if (myReq !== requestId) return;
      bodyEl.innerHTML = `<div class="rounded-xl border border-rose-800 bg-rose-950/40 p-5 text-xs text-rose-200"><strong>Erro ao carregar Relatório Liderança:</strong> ${esc(err.message)}</div>`;
    }
  }

  container.querySelector('#lid-sector-tabs').addEventListener('click', e => {
    const b = e.target.closest('.lid-sec-btn');
    if (b && b.dataset.sector !== state.sector) {
      state.sector = b.dataset.sector;
      state.agent = '';
      load(false);
    }
  });

  selViewMode.addEventListener('change', () => {
    state.viewMode = selViewMode.value;
    load(false);
  });

  selLeader.addEventListener('change', () => {
    state.leader = selLeader.value;
    state.agent = '';
    load(false);
  });

  selAgent.addEventListener('change', () => {
    state.agent = selAgent.value;
    load(false);
  });

  container.querySelectorAll('.lid-pre-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.preset = btn.dataset.preset;
      if (state.preset === 'diario') { state.startISO = yesterdayISO; state.endISO = yesterdayISO; }
      else if (state.preset === 'semanal') { state.startISO = addDaysISO(yesterdayISO, -6); state.endISO = yesterdayISO; }
      else if (state.preset === 'mensal') { state.startISO = addDaysISO(yesterdayISO, -30); state.endISO = yesterdayISO; }
      else if (state.preset === 'mes_atual') { state.startISO = `${todayISO.slice(0, 7)}-01`; state.endISO = yesterdayISO; }
      inpStart.value = state.startISO;
      inpEnd.value = state.endISO;
      load(false);
    });
  });

  container.querySelector('#lid-apply').addEventListener('click', () => {
    state.preset = 'custom';
    load(false);
  });

  container.querySelector('#lid-refresh').addEventListener('click', () => load(true));

  load(false);
}
