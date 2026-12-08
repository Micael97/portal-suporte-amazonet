const SHEET_ID = '18_IbqsgdguStBp39QOHUjRzH2kc3iPfXv0GueAQDtl0';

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

// Regras de negócio (Metas e Pesos oficiais)
const RULES = {
  globalMeta: 80.0,
  amostragemPiso: 0.50, // 50%
  helpdesk: {
    peso: 20.0, // 5 pilares x 20% = 100%
    metaDiaChats: 48,
    metaNota: 4.5,
    metaTmrMin: 2.0,  // 00:02:00
    metaTmaMin: 30.0  // 00:30:00
  },
  tele: {
    peso: 100 / 6, // 6 pilares x 16,67% = 100%
    metaDiaRec: 8.3,
    metaDiaEfe: 25.0,
    metaNota: 4.5,
    metaTmaMin: 5.0 // 00:05:00 (TMA Ligações Recebidas — padrão PABX)
  }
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

// Teleoperadores: Segunda a Sábado (exclui domingo)
function countWorkdaysMonSat(keys) {
  let c = 0;
  for (const k of keys) {
    const [y, m, d] = k.split('-').map(Number);
    if (new Date(y, m - 1, d).getDay() !== 0) c++;
  }
  return Math.max(c, 1);
}

function fmtHMS(mins) {
  if (!mins || mins <= 0 || Number.isNaN(mins)) return '00:00:00';
  const sec = Math.round(mins * 60);
  return [Math.floor(sec / 3600), Math.floor((sec % 3600) / 60), sec % 60]
    .map(n => String(n).padStart(2, '0')).join(':');
}

const fmtPct = (v) => `${(Number(v) || 0).toFixed(1)}%`;
const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));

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

const findHeaderIdx = (cols, kws) => {
  const lb = (cols || []).map(c => norm(c.label));
  for (const kw of kws) {
    const i = lb.findIndex(l => l.includes(kw));
    if (i >= 0) return i;
  }
  return -1;
};

function scanDatesInfo(rows, colIndex) {
  let maxISO = '';
  let invalidCount = 0;
  for (const r of (rows || [])) {
    const dt = parseDate(r.c?.[colIndex]);
    if (!dt) continue;
    if (dt.getFullYear() < 2020 || dt.getFullYear() > 2100) {
      invalidCount++;
      continue;
    }
    const dk = toISO(dt);
    if (dk > maxISO) maxISO = dk;
  }
  return { maxISO, invalidCount };
}

const ipcBarLabelsPlugin = {
  id: 'ipcBarLabels',
  afterDatasetsDraw(chart) {
    if (!chart.config.options?.plugins?.ipcBarLabels?.enabled) return;
    const { ctx } = chart;
    const isHorizontal = chart.options?.indexAxis === 'y';
    ctx.save();
    ctx.font = '700 11px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#e2e8f0';

    chart.data.datasets.forEach((ds, dsIdx) => {
      const meta = chart.getDatasetMeta(dsIdx);
      if (meta.hidden) return;
      meta.data.forEach((el, i) => {
        const val = Number(ds.data[i]);
        if (Number.isNaN(val)) return;
        const txt = `${val.toFixed(1)}%`;
        if (isHorizontal) {
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(txt, el.x + 6, el.y);
        } else {
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText(txt, el.x, el.y - 4);
        }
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
    list.push({ nome, normNome: n, lider, normLider: norm(lider), funcao, normFuncao: norm(funcao) });
  });
  return list.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

async function fetchSmart(sheetName, selectCols, dateCol, dateIdxInSelect, startISO, endISO, { fullLocal = false, force = false } = {}) {
  const bust = force ? `&_=${Date.now()}` : '';
  const base = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(sheetName)}`;

  if (fullLocal) {
    const table = parseGviz(await (await fetch(`${base}&tq=${encodeURIComponent(`select ${selectCols}`)}${bust}`)).text());
    const info = scanDatesInfo(table.rows, dateIdxInSelect);
    return { table, meta: { sheetName, rows: table.rows.length, lastDateISO: info.maxISO, invalidDates: info.invalidCount } };
  }

  const [metaRes, maxRes] = await Promise.all([
    fetch(`${base}&tq=${encodeURIComponent(`select ${dateCol} limit 1`)}${bust}`),
    fetch(`${base}&tq=${encodeURIComponent(`select max(${dateCol})`)}${bust}`).catch(() => null)
  ]);
  const dType = parseGviz(await metaRes.text()).cols?.[0]?.type || 'string';

  let serverMaxISO = '';
  if (maxRes && maxRes.ok) {
    try {
      const dt = parseDate(parseGviz(await maxRes.text()).rows?.[0]?.c?.[0]);
      if (dt && dt.getFullYear() >= 2020 && dt.getFullYear() <= 2100) serverMaxISO = toISO(dt);
    } catch {}
  }

  const endNextISO = addDaysISO(endISO, 1);
  let q = `select ${selectCols}`, server = false;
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

  const info = scanDatesInfo(table.rows, dateIdxInSelect);
  return {
    table,
    meta: {
      sheetName,
      rows: table.rows.length,
      lastDateISO: info.maxISO > serverMaxISO ? info.maxISO : serverMaxISO,
      invalidDates: info.invalidCount
    }
  };
}

function matchLeader(val, filter) {
  if (!filter || filter === 'TODAS') return true;
  const v = norm(val), f = norm(filter);
  return f === 'will' ? (v.includes('will') || v.includes('wilkem')) : v.includes(f);
}

function matchAgentName(rawName, targetNorm) {
  const n = norm(rawName);
  if (!n || !targetNorm) return false;
  if (n === targetNorm || n.includes(targetNorm) || targetNorm.includes(n)) return true;
  const p = targetNorm.split(' ').filter(Boolean);
  return p.length >= 2 && n.includes(p[0]) && n.includes(p[p.length - 1]);
}

function matchLoggedOperator(agentObj, userName, userEmail) {
  const nUser = norm(userName);
  const emailPrefix = norm(String(userEmail || '').split('@')[0].replace(/[._-]+/g, ' '));
  if (nUser && matchAgentName(agentObj.nome, nUser)) return true;
  if (emailPrefix && matchAgentName(agentObj.nome, emailPrefix)) return true;
  return false;
}

function renderLastDatesBar(lastDates, refEndISO) {
  if (!lastDates.length) return '';
  return `
    <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80">
      <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Última data lançada:</span>
      ${lastDates.map(item => {
        const dt = item.lastDateISO;
        const isBehind = !dt || (refEndISO && dt < refEndISO);
        const hasInv = item.invalidDates > 0;
        const cls = hasInv
          ? 'bg-rose-950/60 border-rose-700 text-rose-200'
          : !dt
            ? 'bg-rose-950/60 border-rose-800 text-rose-300'
            : isBehind
              ? 'bg-amber-950/50 border-amber-700/80 text-amber-200'
              : 'bg-emerald-950/40 border-emerald-800/70 text-emerald-300';
        return `<span class="px-2 py-0.5 rounded-md border text-[10px] font-semibold ${cls}">${esc(item.label)}: ${dt ? dayBR(dt) : 'Sem data'}${isBehind ? ' ⚠' : ''}${hasInv ? ` (${item.invalidDates} ano inválido)` : ''}</span>`;
      }).join('')}
    </div>`;
}

// Motor IPC Helpdesk (5 pilares x 20% = 100%, conta todos os dias Seg–Dom inclusive domingo)
function computeIpcHelpdesk(tables, agents, rangeKeys, dayMode) {
  const keySet = new Set(rangeKeys);
  const periodAllDays = Math.max(rangeKeys.length, 1);
  const stats = {};

  agents.forEach(a => {
    stats[a.normNome] = {
      nome: a.nome, lider: a.lider || '—', funcao: a.funcao || 'HELPDESK',
      liq: 0, tr: 0, bruto: 0, activeDays: new Set(),
      tmrS: 0, tmrC: 0, tmaS: 0, tmaC: 0, tmeS: 0, tmeC: 0,
      notaS: 0, notaC: 0, hub: 0
    };
  });

  const findStat = (raw) => {
    const k = Object.keys(stats).find(sn => matchAgentName(raw, sn));
    return k ? stats[k] : null;
  };

  // CHAT: A(0), C(1), J(2), P(3), R(4), S(5)
  (tables.chat?.rows || []).forEach(r => {
    const dk = toISO(parseDate(r.c?.[1]));
    if (!keySet.has(dk)) return;
    const st = findStat(cTxt(r, 0));
    if (!st) return;

    const tab = cTxt(r, 2);
    const isTr = norm(tab) === 'transferencia' || norm(tab).includes('transfer');
    const tme = parseMins(r.c?.[3]);
    const tmr = parseMins(r.c?.[4]);
    const tma = parseMins(r.c?.[5]);

    st.activeDays.add(dk);
    st.bruto++;
    if (isTr) st.tr++; else st.liq++;
    if (tme > 0) { st.tmeS += tme; st.tmeC++; }
    if (tmr > 0) { st.tmrS += tmr; st.tmrC++; }
    if (tma > 0) { st.tmaS += tma; st.tmaC++; }
  });

  // CHAT NOTA: A(0), C(1), U(2)
  (tables.chatNota?.rows || []).forEach(r => {
    if (!keySet.has(toISO(parseDate(r.c?.[1])))) return;
    const st = findStat(cTxt(r, 0));
    if (!st) return;
    let v = cNum(r, 2);
    if (v === null) { const m = cTxt(r, 2).match(/[1-5]/); if (m) v = +m[0]; }
    if (v > 0 && v <= 5) { st.notaS += v; st.notaC++; }
  });

  // HUBSOFT: A(0), H(1)
  (tables.hubsoft?.rows || []).forEach(r => {
    if (!keySet.has(toISO(parseDate(r.c?.[1])))) return;
    const st = findStat(cTxt(r, 0));
    if (st) st.hub++;
  });

  const cfg = RULES.helpdesk;
  return Object.values(stats).map(s => {
    const dias = dayMode === 'ativos' ? Math.max(s.activeDays.size, 1) : periodAllDays;
    const metaVol = cfg.metaDiaChats * dias;

    const tmr = s.tmrC ? s.tmrS / s.tmrC : 0;
    const tma = s.tmaC ? s.tmaS / s.tmaC : 0;
    const tme = s.tmeC ? s.tmeS / s.tmeC : 0;
    const nota = s.notaC ? s.notaS / s.notaC : 0;
    const pctAval = s.bruto > 0 ? s.notaC / s.bruto : 0;
    const pctHub = s.liq > 0 ? Math.min(1, s.hub / s.liq) : 0;

    // 5 Pilares (0% a 100% cada, peso 20%)
    const pProd = clamp01(metaVol > 0 ? s.liq / metaVol : 0);
    const pQual = nota > 0 ? clamp01(nota / cfg.metaNota) : 0;
    const pPron = s.tmrC > 0 ? clamp01(tmr <= cfg.metaTmrMin ? 1 : cfg.metaTmrMin / tmr) : 0;
    const pEfic = s.tmaC > 0 ? clamp01(tma <= cfg.metaTmaMin ? 1 : cfg.metaTmaMin / tma) : 0;
    const pHub = clamp01(pctHub);

    const ipcBruto = (pProd + pQual + pPron + pEfic + pHub) * cfg.peso;
    const metaNotasPiso = metaVol * RULES.amostragemPiso;
    const pctAmostMeta = clamp01(metaNotasPiso > 0 ? s.notaC / metaNotasPiso : 0);
    const penalidade = (1 - pctAmostMeta) * cfg.peso;
    const ipcFinal = Math.max(0, ipcBruto - penalidade);

    return {
      ...s,
      diasCount: s.activeDays.size,
      metaVol,
      tmr, tma, tme, nota,
      pctAval: pctAval * 100,
      pctHub: pctHub * 100,
      pilares: {
        prod: pProd * 100,
        qual: pQual * 100,
        pron: pPron * 100,
        efic: pEfic * 100,
        hub: pHub * 100
      },
      ipcBruto,
      penalidade,
      ipcFinal,
      status: ipcFinal >= RULES.globalMeta ? 'META' : 'ALERTA'
    };
  }).sort((a, b) => b.ipcFinal - a.ipcFinal);
}

// Motor IPC Teleoperadores (6 pilares x 16,67% = 100%, Seg–Sáb, TMA padrão PABX = apenas Recebidas)
function computeIpcTele(tables, agents, rangeKeys, dayMode) {
  const keySet = new Set(rangeKeys);
  const periodWorkdays = countWorkdaysMonSat(rangeKeys);
  const stats = {};

  agents.forEach(a => {
    stats[a.normNome] = {
      nome: a.nome, lider: a.lider || '—', funcao: a.funcao || 'TELEOPERADOR',
      rec: 0, efe: 0, tot: 0, activeDays: new Set(),
      tRecM: 0, tEfeM: 0, tEspM: 0,
      notaS: 0, notaC: 0, avalTotal: 0, tab: 0, hub: 0
    };
  });

  const findStat = (raw) => {
    const k = Object.keys(stats).find(sn => matchAgentName(raw, sn));
    return k ? stats[k] : null;
  };

  // LIG. RECEBIDA: A(0), B(1), C(2), E(3), G(4), J(5)
  (tables.ligRecebida?.rows || []).forEach(r => {
    const dk = toISO(parseDate(r.c?.[0]));
    if (!keySet.has(dk)) return;
    const st = findStat(cTxt(r, 1));
    if (!st) return;
    const qty = cNum(r, 3) ?? 0;
    if (qty > 0) { st.rec += qty; st.tot += qty; st.activeDays.add(dk); }
    const tTot = parseMins(r.c?.[4]) || 0;
    const tEsp = parseMins(r.c?.[5]) || 0;
    if (tTot > 0) st.tRecM += tTot;
    if (tEsp > 0) st.tEspM += tEsp;
  });

  // LIG. EFETUADA: A(0), B(1), C(2), E(3), G(4)
  (tables.ligEfetuada?.rows || []).forEach(r => {
    const dk = toISO(parseDate(r.c?.[0]));
    if (!keySet.has(dk)) return;
    const st = findStat(cTxt(r, 1));
    if (!st) return;
    const qty = cNum(r, 3) ?? 0;
    if (qty > 0) { st.efe += qty; st.tot += qty; st.activeDays.add(dk); }
    const tTot = parseMins(r.c?.[4]) || 0;
    if (tTot > 0) st.tEfeM += tTot;
  });

  // LIG. NOTA: A(0), B(1), C(2), E(3)
  (tables.ligNota?.rows || []).forEach(r => {
    if (!keySet.has(toISO(parseDate(r.c?.[0])))) return;
    const st = findStat(cTxt(r, 1));
    if (!st) return;
    st.avalTotal++;
    const v = cNum(r, 3);
    if (v > 0 && v <= 5) { st.notaS += v; st.notaC++; }
  });

  // LIG. TABULAÇÃO
  const tabTbl = tables.ligTabulacao || { cols: [], rows: [] };
  const tDateIdx = findHeaderIdx(tabTbl.cols, ['data', 'dia', 'inicio']);
  const tAgIdx = findHeaderIdx(tabTbl.cols, ['agente', 'operador', 'atendente', 'usuario', 'nome']);
  (tabTbl.rows || []).forEach(r => {
    const dk = toISO(parseDate(r.c?.[tDateIdx >= 0 ? tDateIdx : 0]));
    if (!keySet.has(dk)) return;
    const st = findStat(cTxt(r, tAgIdx >= 0 ? tAgIdx : 1));
    if (st) st.tab++;
  });

  // HUBSOFT: A(0), H(1)
  (tables.hubsoft?.rows || []).forEach(r => {
    if (!keySet.has(toISO(parseDate(r.c?.[1])))) return;
    const st = findStat(cTxt(r, 0));
    if (st) st.hub++;
  });

  const cfg = RULES.tele;
  return Object.values(stats).map(s => {
    const dias = dayMode === 'ativos' ? Math.max(s.activeDays.size, 1) : periodWorkdays;
    const metaRec = cfg.metaDiaRec * dias;
    const metaEfe = cfg.metaDiaEfe * dias;

    // TMA padrão PABX: apenas Ligações Recebidas
    const tma = s.rec > 0 ? s.tRecM / s.rec : 0;
    const tme = s.rec > 0 ? s.tEspM / s.rec : 0;
    const nota = s.notaC ? s.notaS / s.notaC : 0;
    const pctAval = s.rec > 0 ? s.avalTotal / s.rec : 0;
    const pctTab = s.tot > 0 ? Math.min(1, s.tab / s.tot) : 0;
    const pctHub = s.tot > 0 ? Math.min(1, s.hub / s.tot) : 0;

    // 6 Pilares (0% a 100% cada, peso 16,67%)
    const pRec = clamp01(metaRec > 0 ? s.rec / metaRec : 0);
    const pEfe = clamp01(metaEfe > 0 ? s.efe / metaEfe : 0);
    const pTma = s.rec > 0 && tma > 0 ? clamp01(tma <= cfg.metaTmaMin ? 1 : cfg.metaTmaMin / tma) : 0;
    const pNota = nota > 0 ? clamp01(nota / cfg.metaNota) : 0;
    const pTab = clamp01(pctTab);
    const pHub = clamp01(pctHub);

    const ipcBruto = (pRec + pEfe + pTma + pNota + pTab + pHub) * cfg.peso;
    const penalidade = pctAval < RULES.amostragemPiso
      ? ((RULES.amostragemPiso - pctAval) / RULES.amostragemPiso) * cfg.peso
      : 0;
    const ipcFinal = Math.max(0, ipcBruto - penalidade);

    return {
      ...s,
      diasCount: s.activeDays.size,
      metaRec, metaEfe,
      tma, tme, nota,
      pctAval: pctAval * 100,
      pctTab: pctTab * 100,
      pctHub: pctHub * 100,
      pilares: {
        rec: pRec * 100,
        efe: pEfe * 100,
        tma: pTma * 100,
        nota: pNota * 100,
        tab: pTab * 100,
        hub: pHub * 100
      },
      ipcBruto,
      penalidade,
      ipcFinal,
      status: ipcFinal >= RULES.globalMeta ? 'META' : 'ALERTA'
    };
  }).sort((a, b) => b.ipcFinal - a.ipcFinal);
}

export function initIpc({ container, isLeader = false, userName = '', userEmail = '' }) {
  if (!container) return;

  const todayISO = toISO(new Date());
  const yesterdayISO = addDaysISO(todayISO, -1);

  const state = {
    panel: 'helpdesk',
    startISO: addDaysISO(yesterdayISO, -6),
    endISO: yesterdayISO,
    lideranca: 'TODAS',
    equipe: 'TODAS',
    dayMode: 'uteis',
    autoDetectedSector: false
  };

  let agentsBase = [];
  let charts = [];
  let requestId = 0;

  container.innerHTML = `
    <div class="space-y-4">
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div id="ipc-panel-tabs" class="flex items-center gap-2">
            <button type="button" data-panel="helpdesk" class="ipc-tab-btn px-4 py-2 rounded-lg text-xs font-bold bg-blue-600 text-white transition">IPC Helpdesk</button>
            <button type="button" data-panel="teleoperador" class="ipc-tab-btn px-4 py-2 rounded-lg text-xs font-semibold bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800 transition">IPC Teleoperadores</button>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <span class="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[10px] font-bold uppercase ${isLeader ? 'text-blue-300' : 'text-emerald-300'}">
              ${isLeader ? 'Visão Liderança (Equipe Completa)' : `Visão Individual (${esc(userName || userEmail)})`}
            </span>
            <button id="ipc-rules-btn" type="button" class="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[11px] font-semibold text-slate-300 transition">Regras do Cálculo</button>
            <button id="ipc-refresh" type="button" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">Atualizar</button>
          </div>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-3 ${isLeader ? 'lg:grid-cols-6' : 'lg:grid-cols-3'} gap-2.5 items-end">
          <div>
            <label for="ipc-start" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Data Inicial</label>
            <input id="ipc-start" type="date" value="${state.startISO}" class="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100" />
          </div>
          <div>
            <label for="ipc-end" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Data Final</label>
            <input id="ipc-end" type="date" value="${state.endISO}" class="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100" />
          </div>
          ${isLeader ? `
            <div>
              <label for="ipc-lider" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Liderança</label>
              <select id="ipc-lider" class="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100">
                ${LEADERS.map(l => `<option value="${l}">${esc(l)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label for="ipc-equipe" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Equipe</label>
              <select id="ipc-equipe" class="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100">
                ${TEAMS.map(t => `<option value="${t.id}">${esc(t.label)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label for="ipc-daymode" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Base de Dias (Meta)</label>
              <select id="ipc-daymode" class="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100">
                <option value="uteis" selected>Todos os Dias (Seg–Dom)</option>
                <option value="ativos">Dias Ativos do Agente</option>
              </select>
            </div>
          ` : ''}
          <div>
            <button id="ipc-apply" type="button" class="w-full px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white transition">Aplicar</button>
          </div>
        </div>

        <div id="ipc-last-dates"></div>
        <div id="ipc-rules-box" class="hidden rounded-lg bg-slate-950 border border-slate-800 p-3 text-[11px] text-slate-300 space-y-1">
          <p class="font-bold text-white">Critérios oficiais aplicados no IPC:</p>
          <p><strong class="text-cyan-300">Helpdesk (5 pilares × 20% • Seg–Dom):</strong> Produtividade (48/dia), Qualidade (CSAT 4,5), Prontidão (TMR ≤ 00:02:00), Eficiência (TMA ≤ 00:30:00) e Hubsoft (100%). Penalidade Pro-Rata sobre 20% quando Qtd Notas &lt; 50% da Meta de Chats.</p>
          <p><strong class="text-orange-300">Teleoperadores (6 pilares × 16,67% • Seg–Sáb):</strong> Recebidas (8,3/dia), Efetuadas (25/dia), TMA Recebidas padrão PABX (≤ 00:05:00), Nota (4,5), Tabulação (100%) e Hubsoft (100%). Penalidade Pro-Rata sobre 16,67% quando % Avaliação &lt; 50%.</p>
          <p><strong class="text-amber-300">Meta Global:</strong> <strong>≥ 80,0%</strong>.</p>
        </div>
      </div>

      <div id="ipc-body" class="space-y-4"></div>
    </div>
  `;

  const bodyEl = container.querySelector('#ipc-body');
  const lastDatesEl = container.querySelector('#ipc-last-dates');
  const rulesBox = container.querySelector('#ipc-rules-box');
  const inpStart = container.querySelector('#ipc-start');
  const inpEnd = container.querySelector('#ipc-end');
  const selLider = container.querySelector('#ipc-lider');
  const selEquipe = container.querySelector('#ipc-equipe');
  const selDayMode = container.querySelector('#ipc-daymode');

  const clearCharts = () => { charts.forEach(c => { try { c.destroy(); } catch {} }); charts = []; };

  const statusBadge = (st) => st === 'META'
    ? '<span class="px-2 py-0.5 rounded bg-emerald-950/70 border border-emerald-700/80 text-emerald-300 text-[10px] font-bold">Meta Atingida</span>'
    : '<span class="px-2 py-0.5 rounded bg-amber-950/70 border border-amber-700/80 text-amber-300 text-[10px] font-bold">Alerta ⚠</span>';

  const ipcColor = (v) => v >= 80 ? '#22c55e' : v >= 65 ? '#f59e0b' : '#ef4444';

  async function renderDashboard(rows, panelType) {
    const Chart = await ensureChartJS();
    clearCharts();

    if (!rows.length) {
      bodyEl.innerHTML = `
        <div class="rounded-xl border border-amber-800/80 bg-amber-950/30 p-6 text-center text-xs text-amber-200 space-y-1">
          <p class="font-bold">Nenhum colaborador encontrado para este filtro.</p>
          ${!isLeader ? `<p class="text-slate-300">Verifique se o seu nome no cadastro do portal (<strong>${esc(userName || userEmail)}</strong>) corresponde ao nome registrado na aba <strong>AGENTES BASE</strong> para a função selecionada.</p>` : ''}
        </div>`;
      return;
    }

    const isHd = panelType === 'helpdesk';
    const avgIpc = rows.reduce((a, b) => a + b.ipcFinal, 0) / rows.length;
    const onTarget = rows.filter(r => r.ipcFinal >= RULES.globalMeta).length;
    const alertCnt = rows.length - onTarget;
    const topAgent = rows[0];

    const kpiHtml = isLeader
      ? `
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
            <p class="text-[10px] font-bold uppercase text-slate-400">IPC Médio da Equipe</p>
            <p class="text-xl font-extrabold ${avgIpc >= 80 ? 'text-emerald-300' : 'text-amber-300'} mt-1">${fmtPct(avgIpc)}</p>
            <p class="text-[10px] text-slate-400">Meta Global: ${fmtPct(RULES.globalMeta)}</p>
          </div>
          <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
            <p class="text-[10px] font-bold uppercase text-slate-400">Na Meta (≥ 80%)</p>
            <p class="text-xl font-extrabold text-emerald-300 mt-1">${onTarget} / ${rows.length}</p>
            <p class="text-[10px] text-slate-400">${((onTarget / rows.length) * 100).toFixed(0)}% da equipe</p>
          </div>
          <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
            <p class="text-[10px] font-bold uppercase text-slate-400">Em Alerta (&lt; 80%)</p>
            <p class="text-xl font-extrabold text-amber-300 mt-1">${alertCnt}</p>
            <p class="text-[10px] text-slate-400">Acompanhamento prioritário</p>
          </div>
          <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
            <p class="text-[10px] font-bold uppercase text-slate-400">Destaque no Período</p>
            <p class="text-sm font-extrabold text-cyan-300 mt-1 truncate">${esc(topAgent.nome)}</p>
            <p class="text-[10px] text-slate-400">IPC Final: ${fmtPct(topAgent.ipcFinal)}</p>
          </div>
        </div>`
      : `
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
            <p class="text-[10px] font-bold uppercase text-slate-400">Meu IPC Final</p>
            <p class="text-xl font-extrabold ${topAgent.ipcFinal >= 80 ? 'text-emerald-300' : 'text-amber-300'} mt-1">${fmtPct(topAgent.ipcFinal)}</p>
            <p class="text-[10px] text-slate-400">Meta Global: ${fmtPct(RULES.globalMeta)}</p>
          </div>
          <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
            <p class="text-[10px] font-bold uppercase text-slate-400">IPC Bruto</p>
            <p class="text-xl font-extrabold text-white mt-1">${fmtPct(topAgent.ipcBruto)}</p>
            <p class="text-[10px] text-slate-400">Soma ponderada dos pilares</p>
          </div>
          <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
            <p class="text-[10px] font-bold uppercase text-slate-400">Penalidade Pro-Rata</p>
            <p class="text-xl font-extrabold ${topAgent.penalidade > 0 ? 'text-rose-300' : 'text-emerald-300'} mt-1">-${fmtPct(topAgent.penalidade)}</p>
            <p class="text-[10px] text-slate-400">Amostragem CSAT: ${fmtPct(topAgent.pctAval)}</p>
          </div>
          <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
            <p class="text-[10px] font-bold uppercase text-slate-400">Status</p>
            <div class="mt-2">${statusBadge(topAgent.status)}</div>
            <p class="text-[10px] text-slate-400 mt-1">Dias ativos: ${topAgent.diasCount}</p>
          </div>
        </div>`;

    const pillarLabels = isHd
      ? ['Produtividade', 'Qualidade (CSAT)', 'Prontidão (TMR)', 'Eficiência (TMA)', 'Hubsoft']
      : ['Recebidas', 'Efetuadas', 'TMA (Rec.)', 'Nota (CSAT)', 'Tabulação', 'Hubsoft'];

    const pillarMeans = isHd
      ? [
          rows.reduce((a, r) => a + r.pilares.prod, 0) / rows.length,
          rows.reduce((a, r) => a + r.pilares.qual, 0) / rows.length,
          rows.reduce((a, r) => a + r.pilares.pron, 0) / rows.length,
          rows.reduce((a, r) => a + r.pilares.efic, 0) / rows.length,
          rows.reduce((a, r) => a + r.pilares.hub, 0) / rows.length
        ]
      : [
          rows.reduce((a, r) => a + r.pilares.rec, 0) / rows.length,
          rows.reduce((a, r) => a + r.pilares.efe, 0) / rows.length,
          rows.reduce((a, r) => a + r.pilares.tma, 0) / rows.length,
          rows.reduce((a, r) => a + r.pilares.nota, 0) / rows.length,
          rows.reduce((a, r) => a + r.pilares.tab, 0) / rows.length,
          rows.reduce((a, r) => a + r.pilares.hub, 0) / rows.length
        ];

    const tableHtml = isHd
      ? `
        <table class="w-full text-left border-collapse text-xs">
          <thead>
            <tr class="bg-slate-800/80 text-slate-300 text-[10px] uppercase">
              ${isLeader ? '<th class="py-2.5 px-2 text-center">#</th>' : ''}
              <th class="py-2.5 px-3">Agente</th>
              <th class="py-2.5 px-2">Liderança</th>
              <th class="py-2.5 px-2 text-right">Líquido (Meta)</th>
              <th class="py-2.5 px-2 text-right">Transf.</th>
              <th class="py-2.5 px-2 text-center">TMR</th>
              <th class="py-2.5 px-2 text-center">TMA</th>
              <th class="py-2.5 px-2 text-center">Nota (% Aval)</th>
              <th class="py-2.5 px-2 text-center">Hubsoft</th>
              <th class="py-2.5 px-2 text-right">Bruto</th>
              <th class="py-2.5 px-2 text-right">Penal.</th>
              <th class="py-2.5 px-2 text-right">IPC Final</th>
              <th class="py-2.5 px-3 text-center">Status</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/80">
            ${rows.map((r, idx) => `
              <tr class="hover:bg-slate-800/40">
                ${isLeader ? `<td class="py-2 px-2 text-center font-bold text-slate-400">${idx + 1}º</td>` : ''}
                <td class="py-2 px-3 font-semibold text-white whitespace-nowrap">${esc(r.nome)}</td>
                <td class="py-2 px-2 text-slate-400 whitespace-nowrap">${esc(r.lider)}</td>
                <td class="py-2 px-2 text-right text-cyan-300 font-bold">${r.liq} <span class="text-[10px] text-slate-500">(${Math.round(r.metaVol)})</span></td>
                <td class="py-2 px-2 text-right text-amber-300">${r.tr}</td>
                <td class="py-2 px-2 text-center text-slate-300">${fmtHMS(r.tmr)}</td>
                <td class="py-2 px-2 text-center text-blue-300">${fmtHMS(r.tma)}</td>
                <td class="py-2 px-2 text-center text-emerald-300">${r.notaC ? `${r.nota.toFixed(2)} (${r.pctAval.toFixed(0)}%)` : '—'}</td>
                <td class="py-2 px-2 text-center text-sky-300">${r.hub} (${r.pctHub.toFixed(0)}%)</td>
                <td class="py-2 px-2 text-right text-slate-300">${fmtPct(r.ipcBruto)}</td>
                <td class="py-2 px-2 text-right ${r.penalidade > 0 ? 'text-rose-300' : 'text-slate-500'}">-${fmtPct(r.penalidade)}</td>
                <td class="py-2 px-2 text-right font-extrabold ${r.ipcFinal >= 80 ? 'text-emerald-300' : 'text-amber-300'}">${fmtPct(r.ipcFinal)}</td>
                <td class="py-2 px-3 text-center whitespace-nowrap">${statusBadge(r.status)}</td>
              </tr>`).join('')}
          </tbody>
        </table>`
      : `
        <table class="w-full text-left border-collapse text-xs">
          <thead>
            <tr class="bg-slate-800/80 text-slate-300 text-[10px] uppercase">
              ${isLeader ? '<th class="py-2.5 px-2 text-center">#</th>' : ''}
              <th class="py-2.5 px-3">Teleoperador</th>
              <th class="py-2.5 px-2">Liderança</th>
              <th class="py-2.5 px-2 text-right">Rec. (Meta)</th>
              <th class="py-2.5 px-2 text-right">Efe. (Meta)</th>
              <th class="py-2.5 px-2 text-center">TMA (Rec.)</th>
              <th class="py-2.5 px-2 text-center">Nota (% Aval)</th>
              <th class="py-2.5 px-2 text-center">Tabul.</th>
              <th class="py-2.5 px-2 text-center">Hubsoft</th>
              <th class="py-2.5 px-2 text-right">Bruto</th>
              <th class="py-2.5 px-2 text-right">Penal.</th>
              <th class="py-2.5 px-2 text-right">IPC Final</th>
              <th class="py-2.5 px-3 text-center">Status</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/80">
            ${rows.map((r, idx) => `
              <tr class="hover:bg-slate-800/40">
                ${isLeader ? `<td class="py-2 px-2 text-center font-bold text-slate-400">${idx + 1}º</td>` : ''}
                <td class="py-2 px-3 font-semibold text-white whitespace-nowrap">${esc(r.nome)}</td>
                <td class="py-2 px-2 text-slate-400 whitespace-nowrap">${esc(r.lider)}</td>
                <td class="py-2 px-2 text-right text-orange-300 font-bold">${r.rec} <span class="text-[10px] text-slate-500">(${r.metaRec.toFixed(0)})</span></td>
                <td class="py-2 px-2 text-right text-blue-300 font-bold">${r.efe} <span class="text-[10px] text-slate-500">(${r.metaEfe.toFixed(0)})</span></td>
                <td class="py-2 px-2 text-center text-rose-300">${fmtHMS(r.tma)}</td>
                <td class="py-2 px-2 text-center text-emerald-300">${r.notaC ? `${r.nota.toFixed(2)} (${r.pctAval.toFixed(0)}%)` : '—'}</td>
                <td class="py-2 px-2 text-center text-amber-300">${r.tab} (${r.pctTab.toFixed(0)}%)</td>
                <td class="py-2 px-2 text-center text-sky-300">${r.hub} (${r.pctHub.toFixed(0)}%)</td>
                <td class="py-2 px-2 text-right text-slate-300">${fmtPct(r.ipcBruto)}</td>
                <td class="py-2 px-2 text-right ${r.penalidade > 0 ? 'text-rose-300' : 'text-slate-500'}">-${fmtPct(r.penalidade)}</td>
                <td class="py-2 px-2 text-right font-extrabold ${r.ipcFinal >= 80 ? 'text-emerald-300' : 'text-amber-300'}">${fmtPct(r.ipcFinal)}</td>
                <td class="py-2 px-3 text-center whitespace-nowrap">${statusBadge(r.status)}</td>
              </tr>`).join('')}
          </tbody>
        </table>`;

    bodyEl.innerHTML = `
      ${kpiHtml}
      <div class="grid grid-cols-1 ${isLeader ? 'lg:grid-cols-2' : ''} gap-4">
        ${isLeader ? `
          <div class="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <h3 class="text-xs font-extrabold uppercase text-white mb-1">Ranking IPC Final por Colaborador</h3>
            <p class="text-[11px] text-slate-400 mb-2">Verde ≥ 80% • Âmbar 65%–79% • Vermelho &lt; 65%</p>
            <div class="relative h-72"><canvas id="ipc-ch-rank"></canvas></div>
          </div>` : ''}
        <div class="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <h3 class="text-xs font-extrabold uppercase text-white mb-1">${isLeader ? 'Atingimento Médio por Pilar (Equipe)' : 'Meu Desempenho por Pilar (%)'}</h3>
          <p class="text-[11px] text-slate-400 mb-2">Período: ${dayBR(state.startISO)} a ${dayBR(state.endISO)}</p>
          <div class="relative h-72"><canvas id="ipc-ch-pillars"></canvas></div>
        </div>
      </div>
      <div class="rounded-xl border border-slate-800 bg-slate-900 overflow-x-auto">${tableHtml}</div>
    `;

    if (isLeader) {
      charts.push(new Chart(container.querySelector('#ipc-ch-rank'), {
        type: 'bar',
        plugins: [ipcBarLabelsPlugin],
        data: {
          labels: rows.map(r => r.nome),
          datasets: [{
            data: rows.map(r => +r.ipcFinal.toFixed(1)),
            backgroundColor: rows.map(r => ipcColor(r.ipcFinal)),
            borderRadius: 4,
            maxBarThickness: 22
          }]
        },
        options: {
          indexAxis: 'y', responsive: true, maintainAspectRatio: false,
          layout: { padding: { right: 48 } },
          plugins: {
            legend: { display: false },
            datalabels: { display: false },
            ipcBarLabels: { enabled: true }
          },
          scales: {
            x: { min: 0, max: 105, grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 }, callback: v => `${v}%` } },
            y: { grid: { display: false }, ticks: { color: '#e2e8f0', font: { size: 10 } } }
          }
        }
      }));
    }

    charts.push(new Chart(container.querySelector('#ipc-ch-pillars'), {
      type: 'bar',
      plugins: [ipcBarLabelsPlugin],
      data: {
        labels: pillarLabels,
        datasets: [{
          data: pillarMeans.map(v => +v.toFixed(1)),
          backgroundColor: pillarMeans.map(v => ipcColor(v)),
          borderRadius: 6,
          maxBarThickness: 42
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        layout: { padding: { top: 22 } },
        plugins: {
          legend: { display: false },
          datalabels: { display: false },
          ipcBarLabels: { enabled: true }
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: '#e2e8f0', font: { size: 11 } } },
          y: { min: 0, max: 110, grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 }, callback: v => `${v}%` } }
        }
      }
    }));
  }

  async function load(force = false) {
    const myReq = ++requestId;
    state.startISO = inpStart.value;
    state.endISO = inpEnd.value;
    if (selLider) state.lideranca = selLider.value;
    if (selEquipe) state.equipe = selEquipe.value;
    state.dayMode = selDayMode ? selDayMode.value : 'uteis';

    bodyEl.innerHTML = `<div class="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-xs text-slate-400">Calculando IPC (${dayBR(state.startISO)} a ${dayBR(state.endISO)})...</div>`;

    try {
      if (!agentsBase.length || force) agentsBase = await fetchAgentsBase(force);
      if (myReq !== requestId) return;

      if (!isLeader && !state.autoDetectedSector) {
        const self = agentsBase.find(a => matchLoggedOperator(a, userName, userEmail));
        if (self && self.normFuncao.includes('teleoperador')) state.panel = 'teleoperador';
        state.autoDetectedSector = true;
      }

      const targetPanel = state.panel;

      if (selDayMode && selDayMode.options?.[0]) {
        selDayMode.options[0].textContent = targetPanel === 'helpdesk'
          ? 'Todos os Dias (Seg–Dom)'
          : 'Dias Úteis (Seg–Sáb)';
      }

      container.querySelectorAll('.ipc-tab-btn').forEach(b => {
        const act = b.dataset.panel === targetPanel;
        b.className = act
          ? 'ipc-tab-btn px-4 py-2 rounded-lg text-xs font-bold bg-blue-600 text-white transition'
          : 'ipc-tab-btn px-4 py-2 rounded-lg text-xs font-semibold bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800 transition';
      });

      const fnKey = targetPanel === 'helpdesk' ? 'helpdesk' : 'teleoperador';
      const effLeader = state.equipe !== 'TODAS' ? state.equipe : state.lideranca;

      let targetAgents = agentsBase.filter(a => a.normFuncao.includes(fnKey));
      if (isLeader) {
        targetAgents = targetAgents.filter(a => matchLeader(a.normLider, effLeader));
      } else {
        targetAgents = targetAgents.filter(a => matchLoggedOperator(a, userName, userEmail));
      }

      const rangeKeys = buildDateKeys(state.startISO, state.endISO);
      const lastDates = [];

      if (targetPanel === 'helpdesk') {
        const [chat, chatNota, hubsoft] = await Promise.all([
          fetchSmart(SHEETS.chat, 'A, C, J, P, R, S', 'C', 1, state.startISO, state.endISO, { force }),
          fetchSmart(SHEETS.chatNota, 'A, C, U', 'C', 1, state.startISO, state.endISO, { force }),
          fetchSmart(SHEETS.hubsoft, 'A, H', 'H', 1, state.startISO, state.endISO, { force })
        ]);
        if (myReq !== requestId) return;
        [['Chat', chat], ['Chat Nota', chatNota], ['Hubsoft', hubsoft]].forEach(([lb, r]) => {
          lastDates.push({ label: lb, lastDateISO: r.meta.lastDateISO, invalidDates: r.meta.invalidDates });
        });
        lastDatesEl.innerHTML = renderLastDatesBar(lastDates, state.endISO);
        const rows = computeIpcHelpdesk({ chat: chat.table, chatNota: chatNota.table, hubsoft: hubsoft.table }, targetAgents, rangeKeys, state.dayMode);
        await renderDashboard(rows, targetPanel);
      } else {
        const [ligRecebida, ligEfetuada, ligTabulacao, ligNota, hubsoft] = await Promise.all([
          fetchSmart(SHEETS.ligRecebida, 'A, B, C, E, G, J', 'A', 0, state.startISO, state.endISO, { fullLocal: true, force }),
          fetchSmart(SHEETS.ligEfetuada, 'A, B, C, E, G', 'A', 0, state.startISO, state.endISO, { fullLocal: true, force }),
          fetchSmart(SHEETS.ligTabulacao, '*', 'A', 0, state.startISO, state.endISO, { fullLocal: true, force }),
          fetchSmart(SHEETS.ligNota, 'A, B, C, E', 'A', 0, state.startISO, state.endISO, { force }),
          fetchSmart(SHEETS.hubsoft, 'A, H', 'H', 1, state.startISO, state.endISO, { force })
        ]);
        if (myReq !== requestId) return;
        [['Lig. Recebida', ligRecebida], ['Lig. Efetuada', ligEfetuada], ['Tabulação', ligTabulacao], ['Lig. Nota', ligNota], ['Hubsoft', hubsoft]].forEach(([lb, r]) => {
          lastDates.push({ label: lb, lastDateISO: r.meta.lastDateISO, invalidDates: r.meta.invalidDates });
        });
        lastDatesEl.innerHTML = renderLastDatesBar(lastDates, state.endISO);
        const rows = computeIpcTele({
          ligRecebida: ligRecebida.table,
          ligEfetuada: ligEfetuada.table,
          ligTabulacao: ligTabulacao.table,
          ligNota: ligNota.table,
          hubsoft: hubsoft.table
        }, targetAgents, rangeKeys, state.dayMode);
        await renderDashboard(rows, targetPanel);
      }
    } catch (err) {
      if (myReq !== requestId) return;
      bodyEl.innerHTML = `<div class="rounded-xl border border-rose-800 bg-rose-950/40 p-5 text-xs text-rose-200"><strong>Erro ao carregar IPC:</strong> ${esc(err.message)}</div>`;
    }
  }

  container.querySelector('#ipc-panel-tabs').addEventListener('click', e => {
    const b = e.target.closest('.ipc-tab-btn');
    if (b && b.dataset.panel !== state.panel) { state.panel = b.dataset.panel; load(false); }
  });
  container.querySelector('#ipc-apply').addEventListener('click', () => load(false));
  container.querySelector('#ipc-refresh').addEventListener('click', () => load(true));
  container.querySelector('#ipc-rules-btn').addEventListener('click', () => rulesBox.classList.toggle('hidden'));
  if (selLider) selLider.addEventListener('change', () => load(false));
  if (selEquipe) selEquipe.addEventListener('change', () => load(false));
  if (selDayMode) selDayMode.addEventListener('change', () => load(false));

  load(false);
}
