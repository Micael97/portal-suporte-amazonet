const SHEET_ID = '18_IbqsgdguStBp39QOHUjRzH2kc3iPfXv0GueAQDtl0';
const CACHE_PREFIX = 'amz_rel_lid_v3_';

const SHEETS = {
  agentesBase: 'AGENTES BASE',
  chat: 'CHAT',
  chatNota: 'CHAT NOTA',
  hubsoft: 'HUBSOFT'
};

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

// Gera todos os dias do intervalo (Seg–Dom, incluindo domingos)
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

// Plugin local de rótulos (não polui outros gráficos do portal)
const lidDataLabelsPlugin = {
  id: 'lidDataLabels',
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    const isHorizontal = chart.options?.indexAxis === 'y';
    const isStacked = Boolean(chart.options?.scales?.x?.stacked || chart.options?.scales?.y?.stacked);
    const drawnBoxes = [];
    const overlaps = (b) => drawnBoxes.some(o => !(b.x2 < o.x1 || b.x1 > o.x2 || b.y2 < o.y1 || b.y1 > o.y2));

    ctx.save();
    ctx.font = '700 10px system-ui, -apple-system, sans-serif';

    if (isHorizontal && isStacked) {
      const dsList = chart.data.datasets || [];
      const rowCount = chart.data.labels?.length || 0;

      dsList.forEach((ds, dsIdx) => {
        const meta = chart.getDatasetMeta(dsIdx);
        if (meta.hidden) return;
        meta.data.forEach((el, i) => {
          const val = Number(ds.data[i]) || 0;
          if (val <= 0) return;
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
      });

      // Total acumulado na ponta direita de cada barra empilhada
      for (let i = 0; i < rowCount; i++) {
        let sum = 0;
        let lastEl = null;
        dsList.forEach((ds, dsIdx) => {
          const meta = chart.getDatasetMeta(dsIdx);
          if (meta.hidden) return;
          const v = Number(ds.data[i]) || 0;
          if (v > 0) {
            sum += v;
            lastEl = meta.data[i];
          }
        });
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

    // Barras agrupadas + Linha de TMA
    chart.data.datasets.forEach((ds, dsIdx) => {
      const meta = chart.getDatasetMeta(dsIdx);
      if (meta.hidden) return;
      const type = meta.type || chart.config.type;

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
          ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
          if (typeof ctx.roundRect === 'function') {
            ctx.beginPath();
            ctx.roundRect(box.x1, box.y1, w, h, 3);
            ctx.fill();
          } else {
            ctx.fillRect(box.x1, box.y1, w, h);
          }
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

async function fetchSmart(sheetName, selectCols, dateCol, startISO, endISO, force = false) {
  const bust = force ? `&_=${Date.now()}` : '';
  const base = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(sheetName)}`;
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
  if (!s) return 'resolvido';
  if (s.includes('aguard')) return 'aguardando';
  if (s.includes('pendent') || s.includes('andament') || s.includes('abert')) return 'pendente';
  return 'resolvido';
}

function buildLeadershipDataset(tables, agents, startISO, endISO, modeLabel) {
  const keys = buildDateKeys(startISO, endISO);
  const keySet = new Set(keys);
  const byDay = Object.fromEntries(keys.map(k => [k, { liq: 0, tr: 0, tmaS: 0, tmaC: 0 }]));

  const agentStats = {};
  agents.forEach(a => {
    agentStats[a.normNome] = {
      nome: a.nome,
      lider: a.lider,
      liq: 0,
      tr: 0,
      tmaS: 0,
      tmaC: 0,
      notaS: 0,
      notaC: 0,
      resolvido: 0,
      pendente: 0,
      aguardando: 0
    };
  });

  const findAgent = (raw) => {
    const k = Object.keys(agentStats).find(sn => matchAgentName(raw, sn));
    return k ? agentStats[k] : null;
  };

  let totLiq = 0, totTr = 0, tmaS = 0, tmaC = 0, notaS = 0, notaC = 0;

  // CHAT: A(0), C(1), J(2), S(3)
  (tables.chat?.rows || []).forEach(r => {
    const dk = toISO(parseDate(r.c?.[1]));
    if (!keySet.has(dk)) return;
    const st = findAgent(cTxt(r, 0));
    if (!st) return;

    const isTr = norm(cTxt(r, 2)).includes('transfer');
    const tma = parseMins(r.c?.[3]);

    if (isTr) {
      byDay[dk].tr++;
      st.tr++;
      totTr++;
    } else {
      byDay[dk].liq++;
      st.liq++;
      totLiq++;
    }

    if (tma > 0) {
      byDay[dk].tmaS += tma;
      byDay[dk].tmaC++;
      st.tmaS += tma;
      st.tmaC++;
      tmaS += tma;
      tmaC++;
    }
  });

  // CHAT NOTA: A(0), C(1), U(2)
  (tables.chatNota?.rows || []).forEach(r => {
    if (!keySet.has(toISO(parseDate(r.c?.[1])))) return;
    const st = findAgent(cTxt(r, 0));
    if (!st) return;
    let v = cNum(r, 2);
    if (v === null) {
      const m = cTxt(r, 2).match(/[1-5]/);
      if (m) v = +m[0];
    }
    if (v > 0 && v <= 5) {
      st.notaS += v;
      st.notaC++;
      notaS += v;
      notaC++;
    }
  });

  // HUBSOFT: A(0), H(1), O(2)
  let hubRes = 0, hubPen = 0, hubAgu = 0;
  (tables.hubsoft?.rows || []).forEach(r => {
    if (!keySet.has(toISO(parseDate(r.c?.[1])))) return;
    const st = findAgent(cTxt(r, 0));
    if (!st) return;
    const bucket = classifyHubStatus(cTxt(r, 2));
    st[bucket]++;
    if (bucket === 'resolvido') hubRes++;
    else if (bucket === 'pendente') hubPen++;
    else hubAgu++;
  });

  const rows = Object.values(agentStats).sort((a, b) => (b.liq + b.tr) - (a.liq + a.tr));
  const hubAgents = [...rows]
    .filter(r => (r.resolvido + r.pendente + r.aguardando) > 0)
    .sort((a, b) => (b.resolvido + b.pendente + b.aguardando) - (a.resolvido + a.pendente + a.aguardando));

  const hubTotal = hubRes + hubPen + hubAgu;

  return {
    startISO,
    endISO,
    modeLabel,
    kpis: [
      { label: 'Atendimento Líquido', value: totLiq.toLocaleString('pt-BR'), sub: `Bruto: ${(totLiq + totTr).toLocaleString('pt-BR')}`, accent: 'text-cyan-300' },
      { label: 'Transferências', value: totTr.toLocaleString('pt-BR'), sub: (totLiq + totTr) ? `${((totTr / (totLiq + totTr)) * 100).toFixed(1)}% do bruto` : '—', accent: 'text-amber-300' },
      { label: 'TMA Médio', value: fmtHMS(tmaC ? tmaS / tmaC : 0), sub: 'Seg–Dom (todos os dias)', accent: 'text-blue-300' },
      { label: 'Nota Média (CSAT)', value: notaC ? `${(notaS / notaC).toFixed(2)} ★` : '—', sub: `${notaC} avaliações`, accent: 'text-emerald-300' },
      { label: 'Hubsoft Total', value: hubTotal.toLocaleString('pt-BR'), sub: `Res: ${hubRes} • Pen: ${hubPen} • Agu: ${hubAgu}`, accent: 'text-sky-300' }
    ],
    daily: keys.map(k => ({
      label: dayBR(k).slice(0, 5),
      liq: byDay[k].liq,
      tr: byDay[k].tr,
      tma: byDay[k].tmaC ? +(byDay[k].tmaS / byDay[k].tmaC).toFixed(2) : 0
    })),
    hubAgents,
    rows
  };
}

export function initRelatorioLideranca(container) {
  if (!container) return;

  const todayISO = toISO(new Date());
  const yesterdayISO = addDaysISO(todayISO, -1);

  const state = {
    startISO: addDaysISO(yesterdayISO, -6),
    endISO: yesterdayISO,
    leader: 'TODOS',
    agent: 'TODOS',
    preset: 'semanal'
  };

  let agentsBase = [];
  let charts = [];
  let requestId = 0;

  container.innerHTML = `
    <div class="space-y-4">
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div>
            <h2 class="text-sm font-extrabold uppercase tracking-wide text-white">Relatório Executivo da Liderança — Helpdesk</h2>
            <p class="text-[11px] text-slate-400">Acompanhamento consolidado de atendimentos diários (Seg–Dom), TMA e status Hubsoft por operador.</p>
          </div>
          <button id="lid-refresh" type="button" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
            Atualizar
          </button>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 items-end">
          <div>
            <label for="lid-start" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Data Inicial</label>
            <input id="lid-start" type="date" value="${state.startISO}" class="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100" />
          </div>
          <div>
            <label for="lid-end" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Data Final</label>
            <input id="lid-end" type="date" value="${state.endISO}" class="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100" />
          </div>
          <div>
            <label for="lid-leader" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Liderança</label>
            <select id="lid-leader" class="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100">
              ${LEADERS.map(l => `<option value="${l.id}">${esc(l.label)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label for="lid-agent" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Operador</label>
            <select id="lid-agent" class="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100">
              <option value="TODOS">Equipe Completa</option>
            </select>
          </div>
          <div class="col-span-2 flex flex-wrap items-center gap-1.5 justify-end">
            <button type="button" data-preset="diario" class="lid-pre-btn px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800 transition">Ontem</button>
            <button type="button" data-preset="semanal" class="lid-pre-btn px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-800 text-blue-300 border border-blue-500/60 transition">7 dias</button>
            <button type="button" data-preset="mensal" class="lid-pre-btn px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800 transition">31 dias</button>
            <button id="lid-apply" type="button" class="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white transition">Aplicar</button>
          </div>
        </div>
      </div>

      <div id="lid-body" class="space-y-4"></div>
    </div>
  `;

  const bodyEl = container.querySelector('#lid-body');
  const inpStart = container.querySelector('#lid-start');
  const inpEnd = container.querySelector('#lid-end');
  const selLeader = container.querySelector('#lid-leader');
  const selAgent = container.querySelector('#lid-agent');

  const clearCharts = () => { charts.forEach(c => { try { c.destroy(); } catch {} }); charts = []; };

  function syncPresetButtons() {
    container.querySelectorAll('.lid-pre-btn').forEach(b => {
      const act = b.dataset.preset === state.preset;
      b.className = act
        ? 'lid-pre-btn px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-800 text-blue-300 border border-blue-500/60 transition'
        : 'lid-pre-btn px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800 transition';
    });
  }

  function populateAgentSelect(hdAgents) {
    const filtered = hdAgents.filter(a => matchLeader(a.normLider, state.leader));
    const prev = selAgent.value;
    selAgent.innerHTML = `<option value="TODOS">Equipe Completa (${filtered.length})</option>` +
      filtered.map(a => `<option value="${esc(a.normNome)}">${esc(a.nome)}</option>`).join('');
    if (filtered.some(a => a.normNome === prev)) {
      selAgent.value = prev;
    } else {
      selAgent.value = 'TODOS';
      state.agent = 'TODOS';
    }
  }

  async function renderDashboard(ds) {
    const Chart = await ensureChartJS();
    clearCharts();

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

    const hasDaily = ds.daily.some(d => d.liq > 0 || d.tr > 0);
    const hasHub = ds.hubAgents.length > 0;
    const hubHeight = Math.max(280, ds.hubAgents.length * 34 + 64);

    bodyEl.innerHTML = `
      ${kpiHtml}

      <!-- Gráfico Superior: Atendimentos vs TMA (Seg–Dom) -->
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-2">
        <div>
          <h3 class="text-xs font-extrabold uppercase tracking-wider text-white">Atendimentos vs TMA</h3>
          <p class="text-[11px] text-slate-400">Modo: ${esc(ds.modeLabel)} • Período: ${dayBR(ds.startISO)} a ${dayBR(ds.endISO)} (inclui domingos)</p>
        </div>
        ${hasDaily
          ? `<div class="relative w-full h-80"><canvas id="lid-ch-daily"></canvas></div>`
          : `<div class="h-56 flex items-center justify-center rounded-lg bg-slate-950/60 border border-slate-800 text-xs text-slate-500">Sem atendimentos registrados neste período.</div>`
        }
      </div>

      <!-- Gráfico Inferior: Operadores × Status Hubsoft -->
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

      <!-- Tabela Consolidada por Operador -->
      <div class="rounded-xl border border-slate-800 bg-slate-900 overflow-x-auto">
        <table class="w-full text-left border-collapse text-xs">
          <thead>
            <tr class="bg-slate-800/80 text-slate-300 text-[10px] uppercase">
              <th class="py-2.5 px-3">Operador</th>
              <th class="py-2.5 px-2">Liderança</th>
              <th class="py-2.5 px-2 text-right">Líquido</th>
              <th class="py-2.5 px-2 text-right">Transf.</th>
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
                  <td class="py-2 px-2 text-center text-blue-300">${fmtHMS(r.tmaC ? r.tmaS / r.tmaC : 0)}</td>
                  <td class="py-2 px-2 text-center text-emerald-300">${r.notaC ? `${(r.notaS / r.notaC).toFixed(2)} (${r.notaC})` : '—'}</td>
                  <td class="py-2 px-2 text-right text-emerald-300">${r.resolvido}</td>
                  <td class="py-2 px-2 text-right text-amber-300">${r.pendente}</td>
                  <td class="py-2 px-2 text-right text-sky-300">${r.aguardando}</td>
                  <td class="py-2 px-3 text-right font-extrabold text-white">${hubTot}</td>
                </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;

    if (hasDaily) {
      charts.push(new Chart(container.querySelector('#lid-ch-daily'), {
        type: 'bar',
        plugins: [lidDataLabelsPlugin],
        data: {
          labels: ds.daily.map(d => d.label),
          datasets: [
            { label: 'Líquido', data: ds.daily.map(d => d.liq), backgroundColor: '#06b6d4', borderRadius: 4, yAxisID: 'y' },
            { label: 'Transferência', data: ds.daily.map(d => d.tr), backgroundColor: '#f59e0b', borderRadius: 4, yAxisID: 'y' },
            {
              label: 'TMA',
              data: ds.daily.map(d => d.tma),
              valueFormat: 'duration',
              type: 'line',
              borderColor: '#38bdf8',
              backgroundColor: '#38bdf8',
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
            y1: { position: 'right', grace: '20%', grid: { display: false }, ticks: { color: '#38bdf8', font: { size: 10 }, callback: v => fmtHMS(v) } }
          }
        }
      }));
    }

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
  }

  async function load(force = false) {
    const myReq = ++requestId;
    state.startISO = inpStart.value;
    state.endISO = inpEnd.value;
    state.leader = selLeader.value;
    syncPresetButtons();

    const cKey = `${CACHE_PREFIX}${state.leader}_${state.agent}_${state.startISO}_${state.endISO}`;
    const cached = !force ? readCache(cKey) : null;
    if (cached) {
      await renderDashboard(cached);
    } else {
      clearCharts();
      bodyEl.innerHTML = `<div class="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-xs text-slate-400">Carregando Relatório Liderança (${dayBR(state.startISO)} a ${dayBR(state.endISO)})...</div>`;
    }

    try {
      if (!agentsBase.length || force) {
        agentsBase = await fetchAgentsBase(force);
      }
      if (myReq !== requestId) return;

      const hdAll = agentsBase.filter(a => a.normFuncao.includes('helpdesk'));
      populateAgentSelect(hdAll);
      state.agent = selAgent.value;

      let targetAgents = hdAll.filter(a => matchLeader(a.normLider, state.leader));
      if (state.agent !== 'TODOS') {
        targetAgents = targetAgents.filter(a => a.normNome === state.agent);
      }

      const modeLabel = state.agent !== 'TODOS'
        ? (targetAgents[0]?.nome || 'INDIVIDUAL')
        : (state.leader !== 'TODOS' ? `EQUIPE ${state.leader}` : 'EQUIPE');

      const [chat, chatNota, hubsoft] = await Promise.all([
        fetchSmart(SHEETS.chat, 'A, C, J, S', 'C', state.startISO, state.endISO, force),
        fetchSmart(SHEETS.chatNota, 'A, C, U', 'C', state.startISO, state.endISO, force),
        fetchSmart(SHEETS.hubsoft, 'A, H, O', 'H', state.startISO, state.endISO, force)
      ]);
      if (myReq !== requestId) return;

      const ds = buildLeadershipDataset({ chat, chatNota, hubsoft }, targetAgents, state.startISO, state.endISO, modeLabel);
      writeCache(cKey, ds);
      await renderDashboard(ds);
    } catch (err) {
      if (myReq !== requestId) return;
      if (!cached) {
        bodyEl.innerHTML = `<div class="rounded-xl border border-rose-800 bg-rose-950/40 p-5 text-xs text-rose-200"><strong>Erro ao carregar Relatório Liderança:</strong> ${esc(err.message)}</div>`;
      }
    }
  }

  selLeader.addEventListener('change', () => {
    state.leader = selLeader.value;
    state.agent = 'TODOS';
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
