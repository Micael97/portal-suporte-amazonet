import {
  doc,
  setDoc,
  deleteDoc,
  collection,
  getDocs
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const SHEET_ID = '18_IbqsgdguStBp39QOHUjRzH2kc3iPfXv0GueAQDtl0';
const BASE_PUB = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vR5Ao0V0RvT69fgbL_0GXG8p2hiDJLZVqOEdaeq0kPTAmK-eOXlciKu66Vwir8azGUILYyeXIhAm6TV';

const CACHE_PREFIX = 'amz_gamef_v3_';
const PHOTOS_CACHE_KEY = 'amz_gamef_photos_v3';

const FOTOS_EQUIPE = {};

const PANELS = [
  {
    id: 'teleoperadores',
    label: 'Gameficação Teleoperadores',
    shortLabel: 'Teleoperadores',
    gid: '1153310090',
    sheetName: 'GAMEFICAÇÃO TELEOPERADOR'
  },
  {
    id: 'helpdesk',
    label: 'Gameficação Helpdesk',
    shortLabel: 'Helpdesk',
    gid: '1676522043',
    sheetName: 'GAMEFICAÇÃO HELPDESK'
  }
];

const FIXED_MONTHS = [
  { key: '2026-01', label: 'Jan/26' },
  { key: '2026-02', label: 'Fev/26' },
  { key: '2026-03', label: 'Mar/26' },
  { key: '2026-04', label: 'Abr/26' },
  { key: '2026-05', label: 'Mai/26' },
  { key: '2026-06', label: 'Jun/26' },
  { key: '2026-07', label: 'Jul/26' },
  { key: '2026-08', label: 'Ago/26' },
  { key: '2026-09', label: 'Set/26' },
  { key: '2026-10', label: 'Out/26' },
  { key: '2026-11', label: 'Nov/26' },
  { key: '2026-12', label: 'Dez/26' }
];

const PATENTES = [
  { min: 100, label: 'Campeão', icon: '👑', cls: 'bg-yellow-500/20 text-yellow-300 border-yellow-400/50' },
  { min: 86,  label: 'Diamante', icon: '💎', cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50' },
  { min: 71,  label: 'Platina', icon: '💠', cls: 'bg-sky-500/20 text-sky-300 border-sky-400/50' },
  { min: 51,  label: 'Ouro', icon: '🥇', cls: 'bg-amber-500/20 text-amber-300 border-amber-400/50' },
  { min: 26,  label: 'Prata', icon: '🥈', cls: 'bg-slate-400/20 text-slate-200 border-slate-400/50' },
  { min: 0,   label: 'Bronze', icon: '🥉', cls: 'bg-orange-600/20 text-orange-300 border-orange-500/50' }
];

const esc = (str) => String(str ?? '').replace(/[&<>"']/g, m => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[m]));

const norm = (str) => String(str ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/\s+/g, ' ')
  .trim();

function readCache(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeCache(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && next === '\n') i++;
      row.push(field.trim());
      if (row.some(c => c !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field.trim());
    if (row.some(c => c !== '')) rows.push(row);
  }
  return rows;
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

let memoryPhotos = readCache(PHOTOS_CACHE_KEY);
const memoryPanels = {};

async function loadPhotosMap(force = false) {
  if (memoryPhotos && !force) return memoryPhotos;

  const map = {};
  Object.entries(FOTOS_EQUIPE).forEach(([k, v]) => {
    map[norm(k)] = normalizeImageUrl(v);
  });

  try {
    const bust = force ? `&_=${Date.now()}` : '';
    const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent('FOTOS AGENTES')}${bust}`;
    const res = await fetch(url);
    if (res.ok) {
      const text = await res.text();
      if (!/^\s*<!doctype|^\s*<html/i.test(text)) {
        const rows = parseCSV(text);
        for (const r of rows) {
          const urlCell = r.find(c => /^https?:\/\//i.test(c.trim()));
          if (!urlCell) continue;
          const imgUrl = normalizeImageUrl(urlCell);
          const textCells = r.filter(c => c.trim() && !/^https?:\/\//i.test(c.trim()));
          for (const tc of textCells) {
            const key = norm(tc);
            if (key.length >= 3 && !key.includes('foto') && !key.includes('link') && !key.includes('status')) {
              map[key] = imgUrl;
            }
          }
        }
      }
    }
  } catch (err) {
    console.warn('Não foi possível ler FOTOS AGENTES automaticamente:', err);
  }

  memoryPhotos = map;
  writeCache(PHOTOS_CACHE_KEY, map);
  return map;
}

function resolvePhoto(fotoCsv, nome, photosMap) {
  const direct = normalizeImageUrl(fotoCsv);
  if (direct) return direct;
  if (!photosMap) return '';

  const key = norm(nome);
  if (photosMap[key]) return photosMap[key];

  const parts = key.split(' ').filter(Boolean);
  if (parts.length >= 2) {
    const first = parts[0];
    const last = parts[parts.length - 1];
    const foundKey = Object.keys(photosMap).find(k => k.includes(first) && k.includes(last));
    if (foundKey) return photosMap[foundKey];
  }
  return '';
}

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function parsePercent(val) {
  const clean = String(val || '').replace('%', '').replace(',', '.').trim();
  const num = parseFloat(clean);
  if (Number.isNaN(num)) return null;
  return Math.max(0, Math.min(120, num));
}

function getPatente(pctNum) {
  if (pctNum === null) return null;
  return PATENTES.find(p => pctNum >= p.min) || PATENTES[PATENTES.length - 1];
}

function renderAvatar(foto, nome, photosMap, sizeClass = 'w-10 h-10 text-xs') {
  const initials = esc(getInitials(nome));
  const url = resolvePhoto(foto, nome, photosMap);
  if (url) {
    return `
      <div class="${sizeClass} rounded-full overflow-hidden bg-slate-800 border border-slate-700 shrink-0 flex items-center justify-center font-bold text-blue-300">
        <img src="${esc(url)}" alt="${esc(nome)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" class="w-full h-full object-cover"
          onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" />
        <span style="display:none" class="w-full h-full items-center justify-center">${initials}</span>
      </div>`;
  }
  return `
    <div class="${sizeClass} rounded-full bg-gradient-to-br from-blue-600/30 to-slate-800 border border-blue-500/30 shrink-0 flex items-center justify-center font-bold text-blue-300">
      ${initials}
    </div>`;
}

const isNameHeader = (h) =>
  h.includes('nome') || h.includes('agente') || h.includes('analista') ||
  h.includes('colaborador') || h.includes('operador') || h.includes('atendente');

const isMetricHeader = (h) =>
  h.includes('ipc final') || h.includes('tma') || h.includes('tmr') ||
  h.includes('nota') || h.includes('lig.') || h.includes('chat') ||
  h.includes('hubsoft') || h.includes('tabula');

function extractArenaData(rows) {
  let headerIdx = rows.findIndex(r => {
    const joined = r.map(norm);
    const metricHits = joined.filter(isMetricHeader).length;
    return metricHits >= 2 || (joined.some(isNameHeader) && metricHits >= 1);
  });

  if (headerIdx === -1) {
    headerIdx = rows.findIndex(r => {
      const joined = r.map(norm);
      return joined.some(isNameHeader) && joined.filter(Boolean).length >= 3;
    });
  }

  const topRows = headerIdx > 0 ? rows.slice(0, headerIdx) : rows.slice(0, 6);
  let arenaTitle = '';
  let periodoInfo = [];

  for (let i = 0; i < topRows.length; i++) {
    const nonEmpty = topRows[i].filter(Boolean);
    const joinedNorm = nonEmpty.map(norm).join(' ');

    if (!arenaTitle && (joinedNorm.includes('arena') || joinedNorm.includes('gamifica') || joinedNorm.includes('gamefica'))) {
      arenaTitle = nonEmpty.join(' • ').replace(/gamifica[cç][aã]o/gi, 'GAMEFICAÇÃO');
      continue;
    }
    if (joinedNorm.includes('data inicial') || joinedNorm.includes('data final')) {
      periodoInfo = nonEmpty;
      continue;
    }
  }

  if (headerIdx === -1) {
    return { arenaTitle, periodoInfo, items: [], ipcCols: [], hasPontos: false, debugRows: rows.slice(0, 15) };
  }

  const headers = rows[headerIdx] || [];
  const normHeaders = headers.map(norm);

  const idxPos = normHeaders.findIndex(h => h.includes('posi') || h === '#' || h === 'rank' || h === 'pos' || h === 'pos.');
  const idxFoto = normHeaders.findIndex(h => h.includes('foto') || h.includes('avatar') || h.includes('img'));
  let idxNome = normHeaders.findIndex(isNameHeader);
  const idxLider = normHeaders.findIndex(h => h.includes('lider'));
  const idxPontos = normHeaders.findIndex(h => h.includes('pontua') || h.includes('ponto') || h === 'pts');
  const idxPct = normHeaders.findIndex(h =>
    !h.includes('progresso') &&
    (h.includes('ipc final') || h.includes('porcent') || h === '%' || h === 'ipc')
  );

  if (idxNome === -1) {
    const sampleRow = rows[headerIdx + 1] || [];
    idxNome = sampleRow.findIndex((val, idx) =>
      idx !== idxPos && idx !== idxFoto && idx !== idxLider && idx !== idxPct &&
      /[a-zA-ZÀ-ÿ]{3,}/.test(val) && !val.includes('%') && !/^\d/.test(val.trim())
    );
  }

  const coreSet = new Set([idxPos, idxFoto, idxNome, idxLider, idxPontos, idxPct].filter(i => i >= 0));
  const ipcCols = headers
    .map((label, idx) => ({ label: label.trim(), idx, normLabel: norm(label) }))
    .filter(c => c.label !== '' && !coreSet.has(c.idx) && !c.normLabel.includes('progresso') && !c.normLabel.includes('patente'));

  const items = [];
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    const nome = idxNome >= 0 ? (r[idxNome] || '').trim() : '';
    const nomeNorm = norm(nome);
    if (!nome || nomeNorm === 'total' || nomeNorm === 'media' || nomeNorm.startsWith('trilha') || nomeNorm.includes('atualizado')) continue;

    const pct = idxPct >= 0 ? (r[idxPct] || '').trim() : '';
    const pctNum = parsePercent(pct);

    items.push({
      pos: idxPos >= 0 && r[idxPos] ? r[idxPos].trim() : `${items.length + 1}º`,
      foto: idxFoto >= 0 ? (r[idxFoto] || '').trim() : '',
      nome,
      lider: idxLider >= 0 ? (r[idxLider] || '').trim() : '',
      pontos: idxPontos >= 0 ? (r[idxPontos] || '').trim() : '',
      pct,
      pctNum,
      patente: getPatente(pctNum),
      ipc: ipcCols.map(c => ({ label: c.label, value: (r[c.idx] || '—').trim() || '—' }))
    });
  }

  return { arenaTitle, periodoInfo, items, ipcCols, hasPontos: idxPontos >= 0, debugRows: rows.slice(0, 15) };
}

function renderArenaHeader(data, extraBadge = '') {
  const periodoBadges = [];
  for (let i = 0; i < (data.periodoInfo || []).length; i++) {
    const cur = data.periodoInfo[i];
    const next = data.periodoInfo[i + 1];
    if (norm(cur).includes('data inicial') && next) {
      periodoBadges.push(`Início: ${next}`);
      i++;
    } else if (norm(cur).includes('data final') && next) {
      periodoBadges.push(`Fim: ${next}`);
      i++;
    }
  }

  const cleanTitle = (data.arenaTitle || '🏆 ARENA DE GAMEFICAÇÃO').replace(/gamifica[cç][aã]o/gi, 'GAMEFICAÇÃO');

  return `
    <div class="rounded-xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950/30 p-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-sm md:text-base font-extrabold text-white tracking-wide">
          ${esc(cleanTitle)}
        </h2>
        <div class="flex flex-wrap items-center gap-1.5">
          ${extraBadge ? `<span class="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-blue-950/80 border border-blue-700/70 text-blue-200">${esc(extraBadge)}</span>` : ''}
          ${periodoBadges.map(b => `<span class="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-950/80 border border-slate-700 text-slate-200">${esc(b)}</span>`).join('')}
        </div>
      </div>
    </div>`;
}

function renderPodium(items, hasPontos, photosMap) {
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
        const barWidth = item.pctNum !== null ? Math.min(100, item.pctNum) : 0;
        return `
          <div class="rounded-xl border ${st.ring} p-4 flex flex-col justify-between gap-3 ${st.order}">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] font-extrabold uppercase tracking-wider ${st.text}">${st.badge}</span>
              ${item.patente ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full border ${item.patente.cls}">${item.patente.icon} ${item.patente.label}</span>` : ''}
            </div>
            <div class="flex items-center gap-3">
              ${renderAvatar(item.foto, item.nome, photosMap, 'w-12 h-12 text-sm')}
              <div class="min-w-0 flex-1">
                <p class="font-bold text-white text-sm truncate">${esc(item.nome)}</p>
                <div class="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                  <span>IPC: <strong class="text-white">${esc(item.pct || '—')}</strong></span>
                  ${hasPontos && item.pontos ? `<span>• Pts: <strong class="text-white">${esc(item.pontos)}</strong></span>` : ''}
                  ${item.lider ? `<span class="truncate">• ${esc(item.lider)}</span>` : ''}
                </div>
              </div>
            </div>
            ${item.pctNum !== null ? `
              <div class="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                <div class="h-full ${st.bar} rounded-full transition-all" style="width:${barWidth}%"></div>
              </div>` : ''}
          </div>`;
      }).join('')}
    </div>`;
}

function renderDesktopTable(items, ipcCols, hasPontos, photosMap) {
  const hasLider = items.some(i => i.lider);
  return `
    <div class="hidden md:block rounded-xl border border-slate-800 bg-slate-900/70 overflow-x-auto">
      <table class="w-full text-left border-collapse">
        <thead>
          <tr class="border-b border-slate-800 bg-slate-900 text-[11px] uppercase tracking-wider text-slate-400">
            <th class="py-3 px-3 text-center">Pos.</th>
            <th class="py-3 px-3">Colaborador</th>
            ${hasLider ? `<th class="py-3 px-3">Líder</th>` : ''}
            <th class="py-3 px-3 text-center">Patente</th>
            ${hasPontos ? `<th class="py-3 px-3 text-right">Pontuação</th>` : ''}
            <th class="py-3 px-3 w-36">IPC Final</th>
            ${(ipcCols || []).map(c => `<th class="py-3 px-3 text-center whitespace-nowrap">${esc(c.label)}</th>`).join('')}
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-800/70 text-xs">
          ${items.map((item, idx) => {
            const pctNum = item.pctNum;
            const pctColor = pctNum === null ? 'text-slate-300' : pctNum >= 71 ? 'text-emerald-400' : pctNum >= 51 ? 'text-amber-300' : 'text-rose-400';
            const barColor = pctNum === null ? 'bg-slate-600' : pctNum >= 71 ? 'bg-emerald-500' : pctNum >= 51 ? 'bg-amber-400' : 'bg-rose-500';
            return `
              <tr class="hover:bg-slate-800/40 transition">
                <td class="py-2.5 px-3 text-center font-bold whitespace-nowrap ${idx < 3 ? 'text-amber-300' : 'text-slate-400'}">${esc(item.pos)}</td>
                <td class="py-2.5 px-3">
                  <div class="flex items-center gap-2.5">
                    ${renderAvatar(item.foto, item.nome, photosMap, 'w-8 h-8 text-[11px]')}
                    <span class="font-semibold text-slate-100 whitespace-nowrap">${esc(item.nome)}</span>
                  </div>
                </td>
                ${hasLider ? `<td class="py-2.5 px-3 text-slate-400 whitespace-nowrap">${esc(item.lider || '—')}</td>` : ''}
                <td class="py-2.5 px-3 text-center whitespace-nowrap">
                  ${item.patente ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full border ${item.patente.cls}">${item.patente.icon} ${item.patente.label}</span>` : '—'}
                </td>
                ${hasPontos ? `<td class="py-2.5 px-3 text-right font-bold text-white whitespace-nowrap">${esc(item.pontos || '—')}</td>` : ''}
                <td class="py-2.5 px-3">
                  <div class="flex items-center gap-2">
                    <span class="font-bold ${pctColor} w-12 text-right shrink-0">${esc(item.pct || '—')}</span>
                    <div class="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden min-w-[56px]">
                      <div class="h-full ${barColor} rounded-full" style="width:${pctNum !== null ? Math.min(100, pctNum) : 0}%"></div>
                    </div>
                  </div>
                </td>
                ${(item.ipc || []).map(m => `<td class="py-2.5 px-3 text-center text-slate-300 whitespace-nowrap">${esc(m.value)}</td>`).join('')}
              </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;
}

function renderMobileCards(items, hasPontos, photosMap) {
  return `
    <div class="md:hidden space-y-3">
      ${items.map((item, idx) => {
        const pctNum = item.pctNum;
        const pctColor = pctNum === null ? 'text-slate-300' : pctNum >= 71 ? 'text-emerald-400' : pctNum >= 51 ? 'text-amber-300' : 'text-rose-400';
        const barColor = pctNum === null ? 'bg-slate-600' : pctNum >= 71 ? 'bg-emerald-500' : pctNum >= 51 ? 'bg-amber-400' : 'bg-rose-500';
        return `
          <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5 space-y-3">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2.5 min-w-0">
                <span class="text-xs font-extrabold shrink-0 ${idx < 3 ? 'text-amber-300' : 'text-slate-400'}">${esc(item.pos)}</span>
                ${renderAvatar(item.foto, item.nome, photosMap, 'w-10 h-10 text-xs')}
                <div class="min-w-0">
                  <p class="text-sm font-bold text-white truncate">${esc(item.nome)}</p>
                  <div class="flex flex-wrap items-center gap-1.5 mt-0.5">
                    ${item.patente ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded-full border ${item.patente.cls}">${item.patente.icon} ${item.patente.label}</span>` : ''}
                    ${item.lider ? `<span class="text-[10px] text-slate-400">${esc(item.lider)}</span>` : ''}
                  </div>
                </div>
              </div>
              <div class="text-right shrink-0">
                <p class="text-sm font-extrabold ${pctColor}">${esc(item.pct || '—')}</p>
                ${hasPontos && item.pontos ? `<p class="text-[10px] text-slate-400">${esc(item.pontos)} pts</p>` : ''}
              </div>
            </div>
            ${pctNum !== null ? `
              <div class="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div class="h-full ${barColor} rounded-full" style="width:${Math.min(100, pctNum)}%"></div>
              </div>` : ''}
            ${(item.ipc || []).length ? `
              <div class="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800">
                ${item.ipc.map(m => `
                  <div class="bg-slate-950/70 rounded-lg px-2.5 py-1.5">
                    <p class="text-[10px] text-slate-500 uppercase truncate">${esc(m.label)}</p>
                    <p class="text-xs font-semibold text-slate-200">${esc(m.value)}</p>
                  </div>`).join('')}
              </div>` : ''}
          </div>`;
      }).join('')}
    </div>`;
}

async function fetchPanelData(panel, force = false) {
  const bust = force ? `&_=${Date.now()}` : '';
  const csvUrl = `${BASE_PUB}/pub?gid=${panel.gid}&single=true&output=csv${bust}`;
  const res = await fetch(csvUrl);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  if (/^\s*<!doctype|^\s*<html/i.test(text)) {
    throw new Error('HTML_RETURNED');
  }
  const rows = parseCSV(text);
  const data = extractArenaData(rows);
  memoryPanels[panel.id] = data;
  writeCache(CACHE_PREFIX + panel.id, data);
  return data;
}

export function initGameficacao(arg) {
  const isNode = arg && arg.nodeType === 1;
  const container = isNode ? arg : arg?.container;
  const db = isNode ? null : arg?.db;
  const isLeader = isNode ? false : Boolean(arg?.isLeader);

  if (!container) return;

  let activeTab = PANELS[0].id; // 'teleoperadores' | 'helpdesk' | 'historico'
  let histSector = 'helpdesk';
  let histMonthKey = '2026-12';
  let historyMap = {}; // { 'helpdesk_2026-12': docData }
  let historyLoaded = false;

  container.innerHTML = `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div id="gamef-tabs" class="flex flex-wrap items-center gap-2"></div>
        <div id="gamef-actions" class="flex flex-wrap items-center gap-2">
          ${isLeader && db ? `
            <div id="gamef-freeze-box" class="flex items-center gap-1.5 bg-slate-900 border border-slate-800 rounded-lg p-1">
              <select id="gamef-freeze-month" class="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-[11px] font-semibold text-slate-200">
                ${FIXED_MONTHS.map(m => `<option value="${m.key}" ${m.key === '2026-12' ? 'selected' : ''}>${esc(m.label)}</option>`).join('')}
              </select>
              <button id="gamef-freeze-btn" type="button"
                class="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-[11px] font-bold text-white transition">
                Fixar no Histórico
              </button>
            </div>` : ''}
          <span id="gamef-sync-badge" class="hidden text-[11px] text-slate-400"></span>
          <button id="gamef-refresh" type="button"
            class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
            Atualizar
          </button>
          <a id="gamef-open-external" href="#" target="_blank" rel="noopener noreferrer"
            class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
            Planilha Original ↗
          </a>
        </div>
      </div>

      <div id="gamef-body" class="space-y-4"></div>
    </div>
  `;

  const tabsEl = container.querySelector('#gamef-tabs');
  const bodyEl = container.querySelector('#gamef-body');
  const extLinkEl = container.querySelector('#gamef-open-external');
  const refreshBtn = container.querySelector('#gamef-refresh');
  const syncBadge = container.querySelector('#gamef-sync-badge');
  const freezeBox = container.querySelector('#gamef-freeze-box');
  const freezeMonthSel = container.querySelector('#gamef-freeze-month');
  const freezeBtn = container.querySelector('#gamef-freeze-btn');

  function renderTabs() {
    const allTabs = [
      ...PANELS.map(p => ({ id: p.id, label: p.label })),
      { id: 'historico', label: 'Histórico' }
    ];
    tabsEl.innerHTML = allTabs.map(t => `
      <button data-panel="${esc(t.id)}" class="gamef-tab-btn px-4 py-2 rounded-lg text-xs transition ${
        t.id === activeTab
          ? 'font-bold bg-blue-600 text-white'
          : 'font-semibold bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
      }">
        ${esc(t.label)}
      </button>
    `).join('');

    const isHist = activeTab === 'historico';
    if (freezeBox) freezeBox.classList.toggle('hidden', isHist);
    extLinkEl.classList.toggle('hidden', isHist);
  }

  function renderPanelBody(data, photosMap, extraBadge = '') {
    if (!data || !data.items || !data.items.length) {
      const preview = (data?.debugRows || [])
        .map((r, i) => `Linha ${i + 1}: ${r.filter(Boolean).join(' | ')}`)
        .join('\n');
      bodyEl.innerHTML = `
        ${renderArenaHeader(data || {}, extraBadge)}
        <div class="rounded-xl border border-amber-800/60 bg-amber-950/30 p-5 text-xs text-amber-200 space-y-2">
          <p class="font-bold">Tabela de ranking não reconhecida nesta aba.</p>
          <pre class="bg-slate-950/80 border border-slate-800 rounded-lg p-3 text-[11px] text-slate-300 overflow-x-auto whitespace-pre-wrap">${esc(preview || '(resposta vazia)')}</pre>
        </div>`;
      return;
    }

    bodyEl.innerHTML = `
      ${renderArenaHeader(data, extraBadge)}
      ${renderPodium(data.items, data.hasPontos, photosMap)}
      ${renderDesktopTable(data.items, data.ipcCols, data.hasPontos, photosMap)}
      ${renderMobileCards(data.items, data.hasPontos, photosMap)}
    `;
  }

  async function loadHistoryDocs(force = false) {
    if (!db) return;
    if (historyLoaded && !force) return;
    const snap = await getDocs(collection(db, 'gameficacao_historico'));
    const nextMap = {};
    snap.forEach(d => { nextMap[d.id] = d.data(); });
    historyMap = nextMap;
    historyLoaded = true;
  }

  async function renderHistoryView(force = false) {
    renderTabs();
    bodyEl.innerHTML = `<div class="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-xs text-slate-400">Carregando histórico fixo...</div>`;

    try {
      const [, photosMap] = await Promise.all([
        loadHistoryDocs(force),
        loadPhotosMap(false)
      ]);

      const docId = `${histSector}_${histMonthKey}`;
      const record = historyMap[docId];
      const monthObj = FIXED_MONTHS.find(m => m.key === histMonthKey) || FIXED_MONTHS[0];
      const sectorObj = PANELS.find(p => p.id === histSector) || PANELS[0];

      const controlsHtml = `
        <div class="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div class="flex items-center gap-2">
              ${PANELS.map(p => `
                <button type="button" data-hsector="${esc(p.id)}" class="hist-sector-btn px-3.5 py-1.5 rounded-lg text-xs transition ${
                  histSector === p.id
                    ? 'font-bold bg-blue-600 text-white'
                    : 'font-semibold bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800'
                }">${esc(p.shortLabel)}</button>
              `).join('')}
            </div>
            ${record && isLeader && db ? `
              <button id="hist-delete-btn" type="button"
                class="px-3 py-1.5 rounded-lg bg-rose-950/70 hover:bg-rose-700 border border-rose-800 text-xs font-semibold text-rose-200 transition">
                Excluir ${esc(monthObj.label)}
              </button>` : ''}
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            ${FIXED_MONTHS.map(m => {
              const hasData = Boolean(historyMap[`${histSector}_${m.key}`]);
              const active = histMonthKey === m.key;
              return `
                <button type="button" data-hmonth="${esc(m.key)}" class="hist-month-btn px-3 py-1.5 rounded-lg text-xs transition flex items-center gap-1.5 ${
                  active
                    ? 'font-bold bg-blue-600 text-white'
                    : hasData
                      ? 'font-semibold bg-emerald-950/40 text-emerald-200 border border-emerald-700/60 hover:bg-emerald-900/50'
                      : 'font-medium bg-slate-950 text-slate-400 border border-slate-800 hover:bg-slate-800'
                }">
                  <span>${esc(m.label)}</span>
                  ${hasData ? '<span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>' : ''}
                </button>`;
            }).join('')}
          </div>
        </div>
      `;

      if (!record || !record.data) {
        bodyEl.innerHTML = `
          ${controlsHtml}
          <div class="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-xs text-slate-400 space-y-1.5">
            <p class="font-bold text-slate-200">Sem histórico fixado para ${esc(sectorObj.shortLabel)} em ${esc(monthObj.label)}.</p>
            ${isLeader ? `<p>Para salvar este mês, abra a aba <strong>${esc(sectorObj.label)}</strong>, carregue o período desejado e clique em <strong>Fixar no Histórico</strong>.</p>` : ''}
          </div>`;
      } else {
        const savedDate = record.savedAt ? new Date(record.savedAt).toLocaleDateString('pt-BR') : '';
        const badge = `Histórico Fixo • ${monthObj.label}${savedDate ? ` (salvo em ${savedDate})` : ''}`;
        bodyEl.innerHTML = `
          ${controlsHtml}
          ${renderArenaHeader(record.data, badge)}
          ${renderPodium(record.data.items || [], Boolean(record.data.hasPontos), photosMap)}
          ${renderDesktopTable(record.data.items || [], record.data.ipcCols || [], Boolean(record.data.hasPontos), photosMap)}
          ${renderMobileCards(record.data.items || [], Boolean(record.data.hasPontos), photosMap)}
        `;
      }

      bodyEl.querySelectorAll('.hist-sector-btn').forEach(b => {
        b.addEventListener('click', () => { histSector = b.dataset.hsector; renderHistoryView(false); });
      });
      bodyEl.querySelectorAll('.hist-month-btn').forEach(b => {
        b.addEventListener('click', () => { histMonthKey = b.dataset.hmonth; renderHistoryView(false); });
      });
      const delBtn = bodyEl.querySelector('#hist-delete-btn');
      if (delBtn) {
        delBtn.addEventListener('click', async () => {
          if (!confirm(`Deseja excluir o histórico fixo de ${sectorObj.shortLabel} (${monthObj.label})?`)) return;
          try {
            await deleteDoc(doc(db, 'gameficacao_historico', docId));
            delete historyMap[docId];
            renderHistoryView(false);
          } catch (err) {
            alert('Erro ao excluir histórico: ' + err.message);
          }
        });
      }
    } catch (err) {
      bodyEl.innerHTML = `<div class="rounded-xl border border-rose-800 bg-rose-950/40 p-5 text-xs text-rose-200"><strong>Erro ao carregar histórico:</strong> ${esc(err.message)}</div>`;
    }
  }

  function prefetchOthers(currentId) {
    PANELS.filter(p => p.id !== currentId).forEach(p => {
      if (!memoryPanels[p.id]) {
        fetchPanelData(p, false).catch(() => {});
      }
    });
  }

  async function loadPanel(id, force = false) {
    activeTab = id;
    if (id === 'historico') {
      await renderHistoryView(force);
      return;
    }

    const panel = PANELS.find(p => p.id === id) || PANELS[0];
    activeTab = panel.id;
    renderTabs();

    extLinkEl.href = `${BASE_PUB}/pubhtml?gid=${panel.gid}&single=true`;

    const cached = !force ? (memoryPanels[panel.id] || readCache(CACHE_PREFIX + panel.id)) : null;
    if (cached) {
      memoryPanels[panel.id] = cached;
      renderPanelBody(cached, memoryPhotos || {});
      syncBadge.textContent = 'Sincronizando...';
      syncBadge.classList.remove('hidden');
    } else {
      bodyEl.innerHTML = `<div class="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-xs text-slate-400">Carregando ${esc(panel.label)}...</div>`;
    }

    try {
      const [freshData, photosMap] = await Promise.all([
        fetchPanelData(panel, force),
        loadPhotosMap(force)
      ]);
      if (activeTab === panel.id) {
        renderPanelBody(freshData, photosMap);
        syncBadge.textContent = 'Atualizado';
        syncBadge.classList.remove('hidden');
        setTimeout(() => syncBadge.classList.add('hidden'), 1800);
      }
      prefetchOthers(panel.id);
    } catch (err) {
      syncBadge.classList.add('hidden');
      if (cached) return;
      if (err.message === 'HTML_RETURNED') {
        bodyEl.innerHTML = `
          <div class="rounded-xl border border-rose-800 bg-rose-950/40 p-5 text-xs text-rose-200 space-y-1">
            <p class="font-bold">O Google Sheets retornou HTML em vez de CSV.</p>
            <p class="text-rose-300/80">Confirme em <strong>Arquivo → Compartilhar → Publicar na Web</strong> se a planilha está publicada.</p>
          </div>`;
      } else {
        bodyEl.innerHTML = `
          <div class="rounded-xl border border-rose-800 bg-rose-950/40 p-5 text-xs text-rose-200 space-y-1">
            <p class="font-bold">Não foi possível carregar os dados da planilha (${esc(err.message)}).</p>
            <p class="text-rose-300/80">Use o botão <strong>Planilha Original ↗</strong> acima ou tente novamente.</p>
          </div>`;
      }
    }
  }

  tabsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.gamef-tab-btn');
    if (btn && btn.dataset.panel !== activeTab) loadPanel(btn.dataset.panel, false);
  });

  refreshBtn.addEventListener('click', () => {
    memoryPhotos = null;
    loadPanel(activeTab, true);
  });

  if (freezeBtn && db && isLeader) {
    freezeBtn.addEventListener('click', async () => {
      const panel = PANELS.find(p => p.id === activeTab);
      if (!panel) return;
      const currentData = memoryPanels[panel.id];
      if (!currentData || !currentData.items?.length) {
        alert('Aguarde o carregamento do ranking antes de fixar no histórico.');
        return;
      }
      const mKey = freezeMonthSel.value;
      const mObj = FIXED_MONTHS.find(m => m.key === mKey);
      if (!confirm(`Fixar o ranking atual de ${panel.shortLabel} no histórico de ${mObj.label}?`)) return;

      freezeBtn.disabled = true;
      freezeBtn.textContent = 'Salvando...';
      try {
        const payload = {
          sector: panel.id,
          monthKey: mKey,
          monthLabel: mObj.label,
          savedAt: new Date().toISOString(),
          data: {
            arenaTitle: currentData.arenaTitle,
            periodoInfo: currentData.periodoInfo,
            items: currentData.items,
            ipcCols: currentData.ipcCols,
            hasPontos: currentData.hasPontos
          }
        };
        const docId = `${panel.id}_${mKey}`;
        await setDoc(doc(db, 'gameficacao_historico', docId), payload);
        historyMap[docId] = payload;
        alert(`Histórico de ${panel.shortLabel} (${mObj.label}) fixado com sucesso!`);
      } catch (err) {
        alert('Erro ao fixar histórico no Firestore: ' + err.message);
      } finally {
        freezeBtn.disabled = false;
        freezeBtn.textContent = 'Fixar no Histórico';
      }
    });
  }

  loadPanel(activeTab, false);
}
