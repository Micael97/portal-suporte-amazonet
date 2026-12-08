const SHEET_ID = '18_IbqsgdguStBp39QOHUjRzH2kc3iPfXv0GueAQDtl0';
const PHOTOS_CACHE_KEY = 'amz_gamef_photos_v4';

const SHEETS = {
  agentesBase: 'AGENTES BASE',
  fotosAgentes: 'FOTOS AGENTES',
  historicoPodio: 'HISTORICO PODIO',
  chat: 'CHAT',
  chatNota: 'CHAT NOTA',
  ligRecebida: 'LIG. RECEBIDA',
  ligEfetuada: 'LIG. EFETUADA',
  ligTabulacao: 'LIG. TABULAÇÃO',
  ligNota: 'LIG. NOTA',
  hubsoft: 'HUBSOFT'
};

const RULES = {
  amostragemPiso: 0.50,
  helpdesk: { peso: 20.0, metaDiaChats: 48, metaNota: 4.5, metaTmrMin: 2.0, metaTmaMin: 30.0 },
  tele: { peso: 100 / 6, metaDiaRec: 8.3, metaDiaEfe: 25.0, metaNota: 4.5, metaTmaMin: 5.0 }
};

const PANELS = [
  { id: 'teleoperadores', label: 'Gameficação Teleoperadores', title: '🏆 ARENA DE GAMEFICAÇÃO • TELEOPERADORES' },
  { id: 'helpdesk', label: 'Gameficação Helpdesk', title: '🏆 ARENA DE GAMEFICAÇÃO • HELPDESK' },
  { id: 'campeoes', label: 'Histórico de Campeões', title: '🏆 HISTÓRICO DE CAMPEÕES' }
];

const MONTHS_2026 = [
  { key: '2026-01', label: 'Jan/26', start: '2026-01-01', end: '2026-01-31' },
  { key: '2026-02', label: 'Fev/26', start: '2026-02-01', end: '2026-02-28' },
  { key: '2026-03', label: 'Mar/26', start: '2026-03-01', end: '2026-03-31' },
  { key: '2026-04', label: 'Abr/26', start: '2026-04-01', end: '2026-04-30' },
  { key: '2026-05', label: 'Mai/26', start: '2026-05-01', end: '2026-05-31' },
  { key: '2026-06', label: 'Jun/26', start: '2026-06-01', end: '2026-06-30' },
  { key: '2026-07', label: 'Jul/26', start: '2026-07-01', end: '2026-07-31' },
  { key: '2026-08', label: 'Ago/26', start: '2026-08-01', end: '2026-08-31' },
  { key: '2026-09', label: 'Set/26', start: '2026-09-01', end: '2026-09-30' },
  { key: '2026-10', label: 'Out/26', start: '2026-10-01', end: '2026-10-31' },
  { key: '2026-11', label: 'Nov/26', start: '2026-11-01', end: '2026-11-30' },
  { key: '2026-12', label: 'Dez/26', start: '2026-12-01', end: '2026-12-31' }
];

const PATENTES = [
  { min: 100, label: 'Campeão', icon: '👑', cls: 'bg-yellow-500/20 text-yellow-300 border-yellow-400/50' },
  { min: 86,  label: 'Diamante', icon: '💎', cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50' },
  { min: 71,  label: 'Platina', icon: '💠', cls: 'bg-sky-500/20 text-sky-300 border-sky-400/50' },
  { min: 51,  label: 'Ouro', icon: '🥇', cls: 'bg-amber-500/20 text-amber-300 border-amber-400/50' },
  { min: 26,  label: 'Prata', icon: '🥈', cls: 'bg-slate-400/20 text-slate-200 border-slate-400/50' },
  { min: 0,   label: 'Bronze', icon: '🥉', cls: 'bg-orange-600/20 text-orange-300 border-orange-500/50' }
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
const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));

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

function extractYearFromMonthLabel(mesLabel) {
  const s = String(mesLabel || '').trim();
  const m4 = s.match(/(20\d{2})/);
  if (m4) return m4[1];
  const m2 = s.match(/\/(\d{2})$/);
  if (m2) return `20${m2[1]}`;
  return '';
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

const findHeaderIdx = (cols, kws) => {
  const lb = (cols || []).map(c => norm(c.label));
  for (const kw of kws) {
    const i = lb.findIndex(l => l.includes(kw));
    if (i >= 0) return i;
  }
  return -1;
};

function matchAgentName(rawName, targetNorm) {
  const n = norm(rawName);
  if (!n || !targetNorm) return false;
  if (n === targetNorm || n.includes(targetNorm) || targetNorm.includes(n)) return true;
  const p = targetNorm.split(' ').filter(Boolean);
  return p.length >= 2 && n.includes(p[0]) && n.includes(p[p.length - 1]);
}

function normalizeImageUrl(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!/^https?:\/\//i.test(url)) return '';
  const driveFile = url.match(/drive\.google\.com\/file\/d\/([^/]+)/i);
  if (driveFile) return `https://lh3.googleusercontent.com/d/${driveFile[1]}`;
  const driveId = url.match(/drive\.google\.com\/(?:open|uc)\?.*id=([^&]+)/i);
  if (driveId) return `https://lh3.googleusercontent.com/d/${driveId[1]}`;
  return url;
}

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getPatente(pctNum) {
  return PATENTES.find(p => pctNum >= p.min) || PATENTES[PATENTES.length - 1];
}

// Modal único no document.body para expandir imagem do colaborador sem recorte de overflow/z-index
function getOrCreatePhotoModal() {
  let modal = document.getElementById('gamef-photo-modal');
  if (modal) return modal;

  modal = document.createElement('div');
  modal.id = 'gamef-photo-modal';
  modal.className = 'hidden fixed inset-0 z-[90] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4';
  modal.innerHTML = `
    <div class="relative max-w-md w-full rounded-2xl border border-sky-400/25 bg-[#071022]/95 shadow-2xl p-4 space-y-3">
      <div class="flex items-center justify-between gap-3">
        <h3 id="gamef-modal-name" class="text-sm font-extrabold text-white truncate"></h3>
        <button id="gamef-modal-close" type="button" title="Fechar (Esc)"
          class="w-8 h-8 rounded-full bg-slate-800/80 hover:bg-slate-700 text-slate-200 flex items-center justify-center text-lg leading-none transition">×</button>
      </div>
      <div class="rounded-xl overflow-hidden bg-slate-950/90 border border-slate-800 flex items-center justify-center max-h-[75vh] p-2">
        <img id="gamef-modal-img" src="" alt="" referrerpolicy="no-referrer"
          class="max-h-[72vh] w-auto max-w-full object-contain rounded-lg" />
      </div>
    </div>
  `;

  const closeModal = () => {
    modal.classList.add('hidden');
    const img = modal.querySelector('#gamef-modal-img');
    if (img) img.src = '';
  };

  modal.addEventListener('click', (e) => {
    if (e.target === modal || e.target.closest('#gamef-modal-close')) closeModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.classList.contains('hidden')) closeModal();
  });

  document.body.appendChild(modal);
  return modal;
}

function openPhotoModal(src, name) {
  if (!src) return;
  const modal = getOrCreatePhotoModal();
  const img = modal.querySelector('#gamef-modal-img');
  const title = modal.querySelector('#gamef-modal-name');
  title.textContent = name || 'Colaborador';
  img.alt = name || 'Colaborador';
  img.src = src;
  modal.classList.remove('hidden');
}

let memoryPhotos = null;
try { memoryPhotos = JSON.parse(localStorage.getItem(PHOTOS_CACHE_KEY) || 'null'); } catch {}

async function loadPhotosMap(force = false) {
  if (memoryPhotos && !force) return memoryPhotos;
  const map = {};
  try {
    const bust = force ? `&_=${Date.now()}` : '';
    const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(SHEETS.fotosAgentes)}${bust}`;
    const table = parseGviz(await (await fetch(url)).text());
    (table.rows || []).forEach(r => {
      const cells = (r.c || []).map(c => String(c?.f ?? c?.v ?? '').trim());
      const urlCell = cells.find(c => /^https?:\/\//i.test(c));
      if (!urlCell) return;
      const imgUrl = normalizeImageUrl(urlCell);
      cells.filter(c => c && !/^https?:\/\//i.test(c)).forEach(tc => {
        const key = norm(tc);
        if (key.length >= 3 && !key.includes('foto') && !key.includes('link')) map[key] = imgUrl;
      });
    });
  } catch (err) {
    console.warn('Erro ao ler FOTOS AGENTES:', err);
  }
  memoryPhotos = map;
  try { localStorage.setItem(PHOTOS_CACHE_KEY, JSON.stringify(map)); } catch {}
  return map;
}

let memoryPodiumHistory = null;

async function fetchPodiumHistory(force = false) {
  if (memoryPodiumHistory && !force) return memoryPodiumHistory;
  const list = [];
  try {
    const bust = force ? `&_=${Date.now()}` : '';
    const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(SHEETS.historicoPodio)}&tq=${encodeURIComponent('select A, B, C, D, E')}${bust}`;
    const res = await fetch(url);
    if (res.ok) {
      const table = parseGviz(await res.text());
      (table.rows || []).forEach(r => {
        const mes = cTxt(r, 0);
        const setorRaw = norm(cTxt(r, 1));
        if (!mes || norm(mes) === 'mes' || !setorRaw) return;
        const sector = setorRaw.includes('help') ? 'helpdesk' : setorRaw.includes('tele') ? 'teleoperadores' : '';
        if (!sector) return;
        list.push({
          mes,
          year: extractYearFromMonthLabel(mes),
          sector,
          first: cTxt(r, 2),
          second: cTxt(r, 3),
          third: cTxt(r, 4)
        });
      });
    }
  } catch (err) {
    console.warn('Aba HISTORICO PODIO ainda não disponível:', err.message);
  }
  memoryPodiumHistory = list;
  return list;
}

// Conta troféus da temporada anual (targetYear), zerando a cada ano
function countAgentTrophies(agentName, sectorId, historyList, targetYear) {
  const target = norm(agentName);
  const yearStr = String(targetYear || '');
  const yearSuffix = yearStr ? `/${yearStr.slice(-2)}` : '';
  let gold = 0, silver = 0, bronze = 0;

  for (const row of (historyList || [])) {
    if (row.sector !== sectorId) continue;
    if (yearStr) {
      const mesStr = String(row.mes || '');
      const matchesYear = row.year === yearStr || mesStr.includes(yearSuffix) || mesStr.includes(yearStr);
      if (!matchesYear) continue;
    }
    if (row.first && matchAgentName(row.first, target)) gold++;
    if (row.second && matchAgentName(row.second, target)) silver++;
    if (row.third && matchAgentName(row.third, target)) bronze++;
  }
  return { gold, silver, bronze };
}

function resolvePhoto(nome, photosMap) {
  if (!photosMap) return '';
  const key = norm(nome);
  if (photosMap[key]) return photosMap[key];
  const parts = key.split(' ').filter(Boolean);
  if (parts.length >= 2) {
    const fk = Object.keys(photosMap).find(k => k.includes(parts[0]) && k.includes(parts[parts.length - 1]));
    if (fk) return photosMap[fk];
  }
  return '';
}

function renderAvatar(nome, photosMap, sizeClass = 'w-8 h-8 text-[11px]') {
  const initials = esc(getInitials(nome));
  const url = resolvePhoto(nome, photosMap);
  if (url) {
    return `
      <button type="button" data-zoom-src="${esc(url)}" data-zoom-name="${esc(nome)}" title="Clique para ampliar a imagem de ${esc(nome)}"
        class="gamef-avatar-zoom group relative ${sizeClass} rounded-full overflow-hidden bg-slate-800 border border-slate-700 hover:border-sky-400/80 shrink-0 flex items-center justify-center font-bold text-blue-300 cursor-zoom-in transition focus:outline-none">
        <img src="${esc(url)}" alt="${esc(nome)}" loading="lazy" decoding="async" referrerpolicy="no-referrer"
          class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-150"
          onerror="this.style.display='none'; this.nextElementSibling.style.display='flex'; const b=this.closest('button'); if(b){ b.removeAttribute('data-zoom-src'); b.classList.remove('cursor-zoom-in'); b.classList.add('cursor-default'); }" />
        <span style="display:none" class="w-full h-full items-center justify-center">${initials}</span>
      </button>`;
  }
  return `
    <div class="${sizeClass} rounded-full bg-gradient-to-br from-blue-600/30 to-slate-800 border border-blue-500/30 shrink-0 flex items-center justify-center font-bold text-blue-300">
      ${initials}
    </div>`;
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
    list.push({ nome, normNome: n, lider, funcao, normFuncao: norm(funcao) });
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
  return table;
}

// Helpdesk conta todos os dias do período (Seg–Dom, incluindo domingo)
function computeHelpdeskRanking(tables, agents, rangeKeys) {
  const keySet = new Set(rangeKeys);
  const periodAllDays = Math.max(rangeKeys.length, 1);
  const stats = {};
  agents.forEach(a => {
    stats[a.normNome] = {
      nome: a.nome, lider: a.lider || '—',
      liq: 0, tr: 0, tmrS: 0, tmrC: 0, tmaS: 0, tmaC: 0, notaS: 0, notaC: 0, hub: 0
    };
  });
  const findStat = (raw) => {
    const k = Object.keys(stats).find(sn => matchAgentName(raw, sn));
    return k ? stats[k] : null;
  };

  (tables.chat?.rows || []).forEach(r => {
    if (!keySet.has(toISO(parseDate(r.c?.[1])))) return;
    const st = findStat(cTxt(r, 0));
    if (!st) return;
    const isTr = norm(cTxt(r, 2)).includes('transfer');
    if (isTr) st.tr++; else st.liq++;
    const tmr = parseMins(r.c?.[3]), tma = parseMins(r.c?.[4]);
    if (tmr > 0) { st.tmrS += tmr; st.tmrC++; }
    if (tma > 0) { st.tmaS += tma; st.tmaC++; }
  });

  (tables.chatNota?.rows || []).forEach(r => {
    if (!keySet.has(toISO(parseDate(r.c?.[1])))) return;
    const st = findStat(cTxt(r, 0));
    if (!st) return;
    let v = cNum(r, 2);
    if (v === null) { const m = cTxt(r, 2).match(/[1-5]/); if (m) v = +m[0]; }
    if (v > 0 && v <= 5) { st.notaS += v; st.notaC++; }
  });

  (tables.hubsoft?.rows || []).forEach(r => {
    if (!keySet.has(toISO(parseDate(r.c?.[1])))) return;
    const st = findStat(cTxt(r, 0));
    if (st) st.hub++;
  });

  const cfg = RULES.helpdesk;
  const metaVol = cfg.metaDiaChats * periodAllDays;
  const metaNotasPiso = metaVol * RULES.amostragemPiso;

  return Object.values(stats).map(s => {
    const tmr = s.tmrC ? s.tmrS / s.tmrC : 0;
    const tma = s.tmaC ? s.tmaS / s.tmaC : 0;
    const nota = s.notaC ? s.notaS / s.notaC : 0;
    const pctHub = s.liq > 0 ? Math.min(1, s.hub / s.liq) : 0;

    const pProd = clamp01(s.liq / metaVol);
    const pQual = nota > 0 ? clamp01(nota / cfg.metaNota) : 0;
    const pPron = s.tmrC > 0 ? clamp01(tmr <= cfg.metaTmrMin ? 1 : cfg.metaTmrMin / tmr) : 0;
    const pEfic = s.tmaC > 0 ? clamp01(tma <= cfg.metaTmaMin ? 1 : cfg.metaTmaMin / tma) : 0;
    const pHub = clamp01(pctHub);

    const ipcBruto = (pProd + pQual + pPron + pEfic + pHub) * cfg.peso;
    const pctAmostMeta = clamp01(metaNotasPiso > 0 ? s.notaC / metaNotasPiso : 0);
    const penalidade = (1 - pctAmostMeta) * cfg.peso;
    const ipcFinal = Math.max(0, ipcBruto - penalidade);

    return {
      nome: s.nome, lider: s.lider, ipcNum: ipcFinal,
      patente: getPatente(ipcFinal),
      metrics: [String(s.liq), fmtHMS(tmr), fmtHMS(tma), s.notaC ? nota.toFixed(1).replace('.', ',') : '—', `${Math.round(pctHub * 100)}%`]
    };
  }).sort((a, b) => b.ipcNum - a.ipcNum);
}

// Teleoperadores conta Segunda a Sábado (exclui domingo), TMA padrão PABX = apenas Recebidas
function computeTeleRanking(tables, agents, rangeKeys) {
  const keySet = new Set(rangeKeys);
  const workdays = countWorkdaysMonSat(rangeKeys);
  const stats = {};
  agents.forEach(a => {
    stats[a.normNome] = {
      nome: a.nome, lider: a.lider || '—',
      rec: 0, efe: 0, tot: 0,
      tRecM: 0, tEfeM: 0, notaS: 0, notaC: 0, avalTotal: 0, tab: 0, hub: 0
    };
  });
  const findStat = (raw) => {
    const k = Object.keys(stats).find(sn => matchAgentName(raw, sn));
    return k ? stats[k] : null;
  };

  (tables.ligRecebida?.rows || []).forEach(r => {
    if (!keySet.has(toISO(parseDate(r.c?.[0])))) return;
    const st = findStat(cTxt(r, 1));
    if (!st) return;
    const qty = cNum(r, 2) ?? 0;
    if (qty > 0) { st.rec += qty; st.tot += qty; }
    st.tRecM += parseMins(r.c?.[3]) || 0;
  });

  (tables.ligEfetuada?.rows || []).forEach(r => {
    if (!keySet.has(toISO(parseDate(r.c?.[0])))) return;
    const st = findStat(cTxt(r, 1));
    if (!st) return;
    const qty = cNum(r, 2) ?? 0;
    if (qty > 0) { st.efe += qty; st.tot += qty; }
    st.tEfeM += parseMins(r.c?.[3]) || 0;
  });

  (tables.ligNota?.rows || []).forEach(r => {
    if (!keySet.has(toISO(parseDate(r.c?.[0])))) return;
    const st = findStat(cTxt(r, 1));
    if (!st) return;
    st.avalTotal++;
    const v = cNum(r, 2);
    if (v > 0 && v <= 5) { st.notaS += v; st.notaC++; }
  });

  const tabTbl = tables.ligTabulacao || { cols: [], rows: [] };
  const tDateIdx = findHeaderIdx(tabTbl.cols, ['data', 'dia', 'inicio']);
  const tAgIdx = findHeaderIdx(tabTbl.cols, ['agente', 'operador', 'atendente', 'usuario', 'nome']);
  (tabTbl.rows || []).forEach(r => {
    if (!keySet.has(toISO(parseDate(r.c?.[tDateIdx >= 0 ? tDateIdx : 0])))) return;
    const st = findStat(cTxt(r, tAgIdx >= 0 ? tAgIdx : 1));
    if (st) st.tab++;
  });

  (tables.hubsoft?.rows || []).forEach(r => {
    if (!keySet.has(toISO(parseDate(r.c?.[1])))) return;
    const st = findStat(cTxt(r, 0));
    if (st) st.hub++;
  });

  const cfg = RULES.tele;
  const metaRec = cfg.metaDiaRec * workdays;
  const metaEfe = cfg.metaDiaEfe * workdays;

  return Object.values(stats).map(s => {
    const tma = s.rec > 0 ? s.tRecM / s.rec : 0;
    const nota = s.notaC ? s.notaS / s.notaC : 0;
    const pctAval = s.rec > 0 ? s.avalTotal / s.rec : 0;
    const pctTab = s.tot > 0 ? Math.min(1, s.tab / s.tot) : 0;
    const pctHub = s.tot > 0 ? Math.min(1, s.hub / s.tot) : 0;

    const pRec = clamp01(s.rec / metaRec);
    const pEfe = clamp01(s.efe / metaEfe);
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
      nome: s.nome, lider: s.lider, ipcNum: ipcFinal,
      patente: getPatente(ipcFinal),
      metrics: [String(s.rec), String(s.efe), fmtHMS(tma), s.notaC ? nota.toFixed(1).replace('.', ',') : '—', `${Math.round(pctTab * 100)}%`, `${Math.round(pctHub * 100)}%`]
    };
  }).sort((a, b) => b.ipcNum - a.ipcNum);
}

function renderPodium(items, photosMap, podiumHistory, sectorId, targetYear) {
  const top3 = items.slice(0, 3);
  if (!top3.length) return '';
  const styles = [
    { badge: '🥇 1º Lugar', ring: 'border-amber-400/60 bg-amber-500/10', text: 'text-amber-300', bar: 'bg-amber-400', order: 'md:order-2 md:-mt-2' },
    { badge: '🥈 2º Lugar', ring: 'border-slate-400/50 bg-slate-500/10', text: 'text-slate-200', bar: 'bg-slate-300', order: 'md:order-1' },
    { badge: '🥉 3º Lugar', ring: 'border-orange-500/50 bg-orange-500/10', text: 'text-orange-300', bar: 'bg-orange-400', order: 'md:order-3' }
  ];

  return `
    <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
      ${top3.map((item, i) => {
        const st = styles[i];
        const tr = countAgentTrophies(item.nome, sectorId, podiumHistory, targetYear);
        return `
          <div class="rounded-xl border ${st.ring} p-4 flex flex-col justify-between gap-3 ${st.order}">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] font-extrabold uppercase tracking-wider ${st.text}">${st.badge}</span>
              <span class="text-[10px] font-bold px-2 py-0.5 rounded-full border ${item.patente.cls}">${item.patente.icon} ${item.patente.label}</span>
            </div>
            <div class="flex items-center gap-3">
              ${renderAvatar(item.nome, photosMap, 'w-11 h-11 text-xs')}
              <div class="min-w-0 flex-1">
                <p class="font-bold text-white text-sm truncate">${esc(item.nome)}</p>
                <div class="flex items-center gap-1.5 text-xs text-slate-400 mt-0.5">
                  <span>IPC: <strong class="text-white">${item.ipcNum.toFixed(1).replace('.', ',')}%</strong></span>
                  <span class="truncate">• ${esc(item.lider)}</span>
                </div>
                <div class="flex items-center gap-1.5 mt-1.5" title="Conquistas na temporada ${esc(targetYear)} (meses fechados)">
                  <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-[10px] font-bold text-amber-300">🏆 ${tr.gold}</span>
                  <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-400/15 border border-slate-400/40 text-[10px] font-bold text-slate-200">🥈 ${tr.silver}</span>
                  <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-orange-500/15 border border-orange-400/40 text-[10px] font-bold text-orange-300">🥉 ${tr.bronze}</span>
                  <span class="text-[9px] text-slate-500 ml-0.5">${esc(targetYear)}</span>
                </div>
              </div>
            </div>
            <div class="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
              <div class="h-full ${st.bar} rounded-full" style="width:${Math.min(100, item.ipcNum)}%"></div>
            </div>
          </div>`;
      }).join('')}
    </div>`;
}

function renderDesktopTable(items, metricCols, photosMap) {
  return `
    <div class="hidden md:block rounded-xl border border-slate-800 bg-slate-900/70 overflow-hidden">
      <table class="w-full table-fixed border-collapse text-left">
        <thead>
          <tr class="border-b border-slate-800 bg-slate-900 text-[10px] uppercase tracking-wider text-slate-400">
            <th class="py-2.5 px-1.5 text-center w-11">Pos.</th>
            <th class="py-2.5 px-2 w-[23%]">Colaborador</th>
            <th class="py-2.5 px-1.5 w-[11%]">Líder</th>
            <th class="py-2.5 px-1.5 text-center w-[12%]">Patente</th>
            <th class="py-2.5 px-1.5 text-center w-[10%]">IPC Final</th>
            ${metricCols.map(c => `<th class="py-2.5 px-1 text-center leading-tight">${esc(c)}</th>`).join('')}
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-800/70 text-[11px]">
          ${items.map((item, idx) => {
            const pctColor = item.ipcNum >= 71 ? 'text-emerald-400' : item.ipcNum >= 51 ? 'text-amber-300' : 'text-rose-400';
            const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : '';
            return `
              <tr class="hover:bg-slate-800/40 transition">
                <td class="py-2 px-1.5 text-center font-bold ${idx < 3 ? 'text-amber-300' : 'text-slate-400'}">${medal || `${idx + 1}º`}</td>
                <td class="py-2 px-2">
                  <div class="flex items-center gap-2 min-w-0">
                    ${renderAvatar(item.nome, photosMap, 'w-7 h-7 text-[10px]')}
                    <span class="font-semibold text-slate-100 truncate" title="${esc(item.nome)}">${esc(item.nome)}</span>
                  </div>
                </td>
                <td class="py-2 px-1.5 text-slate-400 truncate" title="${esc(item.lider)}">${esc(item.lider)}</td>
                <td class="py-2 px-1.5 text-center">
                  <span class="inline-block text-[10px] font-bold px-1.5 py-0.5 rounded-full border truncate max-w-full ${item.patente.cls}">${item.patente.icon} ${item.patente.label}</span>
                </td>
                <td class="py-2 px-1.5 text-center font-extrabold ${pctColor}">${item.ipcNum.toFixed(1).replace('.', ',')}%</td>
                ${item.metrics.map(m => `<td class="py-2 px-1 text-center text-slate-300 truncate">${esc(m)}</td>`).join('')}
              </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;
}

function renderMobileCards(items, metricCols, photosMap) {
  return `
    <div class="md:hidden space-y-3">
      ${items.map((item, idx) => {
        const pctColor = item.ipcNum >= 71 ? 'text-emerald-400' : item.ipcNum >= 51 ? 'text-amber-300' : 'text-rose-400';
        return `
          <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5 space-y-3">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2.5 min-w-0">
                <span class="text-xs font-extrabold ${idx < 3 ? 'text-amber-300' : 'text-slate-400'}">${idx + 1}º</span>
                ${renderAvatar(item.nome, photosMap, 'w-9 h-9 text-xs')}
                <div class="min-w-0">
                  <p class="text-sm font-bold text-white truncate">${esc(item.nome)}</p>
                  <span class="text-[10px] font-bold px-1.5 py-0.5 rounded-full border ${item.patente.cls}">${item.patente.icon} ${item.patente.label}</span>
                </div>
              </div>
              <span class="text-sm font-extrabold ${pctColor}">${item.ipcNum.toFixed(1).replace('.', ',')}%</span>
            </div>
            <div class="grid grid-cols-3 gap-1.5 pt-2 border-t border-slate-800">
              ${item.metrics.map((val, i) => `
                <div class="bg-slate-950/70 rounded-lg px-2 py-1 text-center">
                  <p class="text-[9px] text-slate-500 uppercase truncate">${esc(metricCols[i])}</p>
                  <p class="text-[11px] font-semibold text-slate-200">${esc(val)}</p>
                </div>`).join('')}
            </div>
          </div>`;
      }).join('')}
    </div>`;
}

function renderChampionsHistoryView(podiumHistory, photosMap, histSector, histYear) {
  const years = [...new Set((podiumHistory || []).map(r => r.year).filter(Boolean))].sort().reverse();
  const rows = (podiumHistory || []).filter(r => {
    if (r.sector !== histSector) return false;
    if (histYear !== 'TODOS' && r.year !== histYear) return false;
    return true;
  });

  const tally = {};
  const addMedal = (name, type) => {
    const clean = String(name || '').trim();
    if (!clean) return;
    const key = norm(clean);
    if (!tally[key]) tally[key] = { nome: clean, gold: 0, silver: 0, bronze: 0 };
    tally[key][type]++;
  };
  rows.forEach(r => {
    addMedal(r.first, 'gold');
    addMedal(r.second, 'silver');
    addMedal(r.third, 'bronze');
  });

  const ranking = Object.values(tally).sort((a, b) =>
    (b.gold - a.gold) || (b.silver - a.silver) || (b.bronze - a.bronze) || a.nome.localeCompare(b.nome, 'pt-BR')
  );

  return `
    <div class="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <button type="button" data-chsector="teleoperadores" class="ch-sector-btn px-3.5 py-1.5 rounded-lg text-xs transition ${
            histSector === 'teleoperadores' ? 'font-bold bg-blue-600 text-white' : 'font-semibold bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800'
          }">Teleoperadores</button>
          <button type="button" data-chsector="helpdesk" class="ch-sector-btn px-3.5 py-1.5 rounded-lg text-xs transition ${
            histSector === 'helpdesk' ? 'font-bold bg-blue-600 text-white' : 'font-semibold bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800'
          }">Helpdesk</button>
        </div>

        <div class="flex items-center gap-1.5">
          <span class="text-[10px] font-bold uppercase text-slate-400">Temporada:</span>
          <button type="button" data-chyear="TODOS" class="ch-year-btn px-2.5 py-1 rounded-md text-[11px] transition ${
            histYear === 'TODOS' ? 'font-bold bg-blue-600 text-white' : 'font-medium bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800'
          }">Todos</button>
          ${years.map(y => `
            <button type="button" data-chyear="${esc(y)}" class="ch-year-btn px-2.5 py-1 rounded-md text-[11px] transition ${
              histYear === y ? 'font-bold bg-blue-600 text-white' : 'font-medium bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800'
            }">${esc(y)}</button>
          `).join('')}
        </div>
      </div>
    </div>

    ${!rows.length ? `
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-xs text-slate-400">
        Nenhum pódio fechado registrado na aba <strong>HISTORICO PODIO</strong> para este filtro.
      </div>
    ` : `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div class="lg:col-span-5 rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
          <div class="bg-slate-800/80 px-4 py-2.5 border-b border-slate-800">
            <h3 class="text-xs font-extrabold uppercase text-white">Quadro de Medalhas (${histYear === 'TODOS' ? 'Geral' : esc(histYear)})</h3>
          </div>
          <table class="w-full text-left border-collapse text-xs">
            <thead>
              <tr class="border-b border-slate-800 text-[10px] uppercase text-slate-400">
                <th class="py-2 px-3">Colaborador</th>
                <th class="py-2 px-2 text-center">🏆</th>
                <th class="py-2 px-2 text-center">🥈</th>
                <th class="py-2 px-2 text-center">🥉</th>
                <th class="py-2 px-2 text-center">Total</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/70">
              ${ranking.map(r => `
                <tr class="hover:bg-slate-800/40">
                  <td class="py-2 px-3">
                    <div class="flex items-center gap-2">
                      ${renderAvatar(r.nome, photosMap, 'w-7 h-7 text-[10px]')}
                      <span class="font-semibold text-slate-100 truncate">${esc(r.nome)}</span>
                    </div>
                  </td>
                  <td class="py-2 px-2 text-center font-bold text-amber-300">${r.gold}</td>
                  <td class="py-2 px-2 text-center font-bold text-slate-200">${r.silver}</td>
                  <td class="py-2 px-2 text-center font-bold text-orange-300">${r.bronze}</td>
                  <td class="py-2 px-2 text-center font-extrabold text-white">${r.gold + r.silver + r.bronze}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>

        <div class="lg:col-span-7 rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
          <div class="bg-slate-800/80 px-4 py-2.5 border-b border-slate-800">
            <h3 class="text-xs font-extrabold uppercase text-white">Pódios por Mês Fechado</h3>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse text-xs">
              <thead>
                <tr class="border-b border-slate-800 text-[10px] uppercase text-slate-400">
                  <th class="py-2 px-3">Mês</th>
                  <th class="py-2 px-3">🥇 1º Lugar</th>
                  <th class="py-2 px-3">🥈 2º Lugar</th>
                  <th class="py-2 px-3">🥉 3º Lugar</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/70">
                ${[...rows].reverse().map(r => `
                  <tr class="hover:bg-slate-800/40">
                    <td class="py-2 px-3 font-bold text-blue-300 whitespace-nowrap">${esc(r.mes)}</td>
                    <td class="py-2 px-3 font-semibold text-amber-200 whitespace-nowrap">${esc(r.first || '—')}</td>
                    <td class="py-2 px-3 text-slate-200 whitespace-nowrap">${esc(r.second || '—')}</td>
                    <td class="py-2 px-3 text-orange-200 whitespace-nowrap">${esc(r.third || '—')}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `}
  `;
}

export function initGameficacao(arg) {
  const container = (arg && arg.nodeType === 1) ? arg : arg?.container;
  if (!container) return;

  const yesterdayISO = addDaysISO(toISO(new Date()), -1);

  const state = {
    panel: 'teleoperadores',
    activeMonth: '2026-12',
    startISO: '2026-12-01',
    endISO: yesterdayISO,
    histSector: 'teleoperadores',
    histYear: 'TODOS'
  };

  let agentsBase = [];
  let requestId = 0;

  container.innerHTML = `
    <div class="space-y-4">
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div id="gamef-tabs" class="flex flex-wrap items-center gap-2">
            ${PANELS.map(p => `
              <button type="button" data-panel="${p.id}" class="gamef-tab-btn px-4 py-2 rounded-lg text-xs transition">${esc(p.label)}</button>
            `).join('')}
          </div>

          <div id="gamef-date-controls" class="flex flex-wrap items-center gap-2">
            <input id="gamef-start" type="date" value="${state.startISO}" class="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100" />
            <span class="text-xs text-slate-500">até</span>
            <input id="gamef-end" type="date" value="${state.endISO}" class="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100" />
            <button id="gamef-consultar" type="button" class="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white transition">Consultar</button>
          </div>
        </div>

        <div id="gamef-months" class="flex flex-wrap items-center gap-1.5">
          <span class="text-[10px] font-bold uppercase text-slate-400 mr-1">Meses:</span>
          ${MONTHS_2026.map(m => `
            <button type="button" data-mkey="${m.key}" class="gamef-month-btn px-2.5 py-1 rounded-md text-[11px] transition">${esc(m.label)}</button>
          `).join('')}
        </div>
      </div>

      <div id="gamef-body" class="space-y-4"></div>
    </div>
  `;

  const bodyEl = container.querySelector('#gamef-body');
  const dateControlsEl = container.querySelector('#gamef-date-controls');
  const monthsBarEl = container.querySelector('#gamef-months');
  const inpStart = container.querySelector('#gamef-start');
  const inpEnd = container.querySelector('#gamef-end');

  // Delegação única para expandir qualquer avatar clicável da Gameficação
  bodyEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.gamef-avatar-zoom[data-zoom-src]');
    if (!btn) return;
    openPhotoModal(btn.dataset.zoomSrc, btn.dataset.zoomName);
  });

  function syncButtons() {
    const isChamp = state.panel === 'campeoes';
    dateControlsEl.classList.toggle('hidden', isChamp);
    monthsBarEl.classList.toggle('hidden', isChamp);

    container.querySelectorAll('.gamef-tab-btn').forEach(b => {
      const act = b.dataset.panel === state.panel;
      b.className = act
        ? 'gamef-tab-btn px-4 py-2 rounded-lg text-xs font-bold bg-blue-600 text-white transition'
        : 'gamef-tab-btn px-4 py-2 rounded-lg text-xs font-semibold bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800 transition';
    });
    container.querySelectorAll('.gamef-month-btn').forEach(b => {
      const act = b.dataset.mkey === state.activeMonth;
      b.className = act
        ? 'gamef-month-btn px-2.5 py-1 rounded-md text-[11px] font-bold bg-blue-600 text-white transition'
        : 'gamef-month-btn px-2.5 py-1 rounded-md text-[11px] font-medium bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800 transition';
    });
  }

  async function load(force = false) {
    const myReq = ++requestId;
    const targetPanel = state.panel;
    state.startISO = inpStart.value;
    state.endISO = inpEnd.value;
    syncButtons();

    const panelCfg = PANELS.find(p => p.id === targetPanel) || PANELS[0];
    bodyEl.innerHTML = `<div class="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-xs text-slate-400">Carregando ${esc(panelCfg.label)}...</div>`;

    try {
      if (targetPanel === 'campeoes') {
        const [photosMap, podiumHistory] = await Promise.all([
          loadPhotosMap(force),
          fetchPodiumHistory(force)
        ]);
        if (myReq !== requestId) return;
        bodyEl.innerHTML = renderChampionsHistoryView(podiumHistory, photosMap, state.histSector, state.histYear);
        bodyEl.querySelectorAll('.ch-sector-btn').forEach(b => {
          b.addEventListener('click', () => { state.histSector = b.dataset.chsector; load(false); });
        });
        bodyEl.querySelectorAll('.ch-year-btn').forEach(b => {
          b.addEventListener('click', () => { state.histYear = b.dataset.chyear; load(false); });
        });
        return;
      }

      const [agents, photosMap, podiumHistory] = await Promise.all([
        agentsBase.length && !force ? agentsBase : fetchAgentsBase(force),
        loadPhotosMap(force),
        fetchPodiumHistory(force)
      ]);
      if (myReq !== requestId) return;
      agentsBase = agents;

      const rangeKeys = buildDateKeys(state.startISO, state.endISO);
      const targetYear = (state.startISO || '').slice(0, 4) || String(new Date().getFullYear());
      let items = [], metricCols = [];

      if (targetPanel === 'helpdesk') {
        const hdAgents = agents.filter(a => a.normFuncao.includes('helpdesk'));
        const [chat, chatNota, hubsoft] = await Promise.all([
          fetchSmart(SHEETS.chat, 'A, C, J, R, S', 'C', state.startISO, state.endISO, { force }),
          fetchSmart(SHEETS.chatNota, 'A, C, U', 'C', state.startISO, state.endISO, { force }),
          fetchSmart(SHEETS.hubsoft, 'A, H', 'H', state.startISO, state.endISO, { force })
        ]);
        if (myReq !== requestId) return;
        items = computeHelpdeskRanking({ chat, chatNota, hubsoft }, hdAgents, rangeKeys);
        metricCols = ['Chats', 'TMR', 'TMA', 'Nota', 'Hubsoft'];
      } else {
        const tpAgents = agents.filter(a => a.normFuncao.includes('teleoperador'));
        const [ligRecebida, ligEfetuada, ligTabulacao, ligNota, hubsoft] = await Promise.all([
          fetchSmart(SHEETS.ligRecebida, 'A, B, E, G', 'A', state.startISO, state.endISO, { fullLocal: true, force }),
          fetchSmart(SHEETS.ligEfetuada, 'A, B, E, G', 'A', state.startISO, state.endISO, { fullLocal: true, force }),
          fetchSmart(SHEETS.ligTabulacao, '*', 'A', state.startISO, state.endISO, { fullLocal: true, force }),
          fetchSmart(SHEETS.ligNota, 'A, B, E', 'A', state.startISO, state.endISO, { fullLocal: true, force }),
          fetchSmart(SHEETS.hubsoft, 'A, H', 'H', state.startISO, state.endISO, { force })
        ]);
        if (myReq !== requestId) return;
        items = computeTeleRanking({ ligRecebida, ligEfetuada, ligTabulacao, ligNota, hubsoft }, tpAgents, rangeKeys);
        metricCols = ['Rec.', 'Efe.', 'TMA', 'Nota', 'Tab.', 'Hub.'];
      }

      bodyEl.innerHTML = `
        <div class="rounded-xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950/30 p-3.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-sm md:text-base font-extrabold text-white tracking-wide">${esc(panelCfg.title)}</h2>
            <div class="flex items-center gap-1.5">
              <span class="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-950/80 border border-slate-700 text-slate-200">Início: ${dayBR(state.startISO)}</span>
              <span class="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-950/80 border border-slate-700 text-slate-200">Fim: ${dayBR(state.endISO)}</span>
            </div>
          </div>
        </div>
        ${renderPodium(items, photosMap, podiumHistory, targetPanel, targetYear)}
        ${renderDesktopTable(items, metricCols, photosMap)}
        ${renderMobileCards(items, metricCols, photosMap)}
      `;
    } catch (err) {
      if (myReq !== requestId) return;
      bodyEl.innerHTML = `<div class="rounded-xl border border-rose-800 bg-rose-950/40 p-5 text-xs text-rose-200"><strong>Erro ao consultar Gameficação:</strong> ${esc(err.message)}</div>`;
    }
  }

  container.querySelector('#gamef-tabs').addEventListener('click', e => {
    const b = e.target.closest('.gamef-tab-btn');
    if (b && b.dataset.panel !== state.panel) { state.panel = b.dataset.panel; load(false); }
  });

  container.querySelector('#gamef-months').addEventListener('click', e => {
    const b = e.target.closest('.gamef-month-btn');
    if (!b) return;
    const mObj = MONTHS_2026.find(m => m.key === b.dataset.mkey);
    if (!mObj) return;
    state.activeMonth = mObj.key;
    inpStart.value = mObj.start;
    inpEnd.value = mObj.end > yesterdayISO ? yesterdayISO : mObj.end;
    load(false);
  });

  container.querySelector('#gamef-consultar').addEventListener('click', () => {
    state.activeMonth = '';
    load(true);
  });

  load(false);
}
