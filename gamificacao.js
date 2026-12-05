const SHEET_ID = '18_IbqsgdguStBp39QOHUjRzH2kc3iPfXv0GueAQDtl0';
const BASE_PUB = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vR5Ao0V0RvT69fgbL_0GXG8p2hiDJLZVqOEdaeq0kPTAmK-eOXlciKu66Vwir8azGUILYyeXIhAm6TV';

const CACHE_PREFIX = 'amz_gamif_v2_';
const PHOTOS_CACHE_KEY = 'amz_gamif_photos_v2';

// Opcional: fallback manual
const FOTOS_EQUIPE = {};

const PANELS = [
  {
    id: 'teleoperadores',
    label: 'Gamificação Teleoperadores',
    gid: '1153310090',
    sheetName: 'GAMEFICAÇÃO TELEOPERADOR'
  },
  {
    id: 'helpdesk',
    label: 'Gamificação Helpdesk',
    gid: '1676522043',
    sheetName: 'GAMEFICAÇÃO HELPDESK'
  }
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
  } catch {
    // Ignora se o storage estiver cheio ou bloqueado
  }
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
  let trilhaText = '';
  let periodoInfo = [];
  const kpis = [];

  for (let i = 0; i < topRows.length; i++) {
    const nonEmpty = topRows[i].filter(Boolean);
    const joinedNorm = nonEmpty.map(norm).join(' ');

    if (!arenaTitle && (joinedNorm.includes('arena') || joinedNorm.includes('gamifica') || joinedNorm.includes('gamefica'))) {
      arenaTitle = nonEmpty.join(' • ');
      continue;
    }
    if (!trilhaText && (joinedNorm.includes('trilha') || joinedNorm.includes('bronze'))) {
      trilhaText = nonEmpty.join(' ');
      continue;
    }
    if (joinedNorm.includes('data inicial') || joinedNorm.includes('total')) {
      periodoInfo = nonEmpty;
      continue;
    }
    if (joinedNorm.includes('lider da arena') || joinedNorm.includes('media ipc')) {
      const labels = nonEmpty;
      const values = (topRows[i + 1] || []).filter(Boolean);
      const subs = (topRows[i + 2] || []).filter(Boolean);
      labels.forEach((lbl, idx) => {
        kpis.push({ label: lbl, value: values[idx] || '—', sub: subs[idx] || '' });
      });
      i += 2;
    }
  }

  if (headerIdx === -1) {
    return { arenaTitle, trilhaText, periodoInfo, kpis, items: [], ipcCols: [], hasPontos: false, debugRows: rows.slice(0, 15) };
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

  return { arenaTitle, trilhaText, periodoInfo, kpis, items, ipcCols, hasPontos: idxPontos >= 0, debugRows: rows.slice(0, 15) };
}

function renderArenaHeader(data) {
  const periodoBadges = [];
  for (let i = 0; i < data.periodoInfo.length; i++) {
    const cur = data.periodoInfo[i];
    const next = data.periodoInfo[i + 1];
    if (norm(cur).includes('data inicial') && next) {
      periodoBadges.push(`Início: ${next}`);
      i++;
    } else if (norm(cur).includes('data final') && next) {
      periodoBadges.push(`Fim: ${next}`);
      i++;
    } else if (norm(cur) !== 'todas') {
      periodoBadges.push(cur);
    }
  }

  return `
    <div class="rounded-xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950/30 p-4 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-sm md:text-base font-extrabold text-white tracking-wide">
          ${esc(data.arenaTitle || '🏆 ARENA DE GAMIFICAÇÃO')}
        </h2>
        ${periodoBadges.length ? `
          <div class="flex flex-wrap items-center gap-1.5">
            ${periodoBadges.map(b => `<span class="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-950/80 border border-slate-700 text-slate-200">${esc(b)}</span>`).join('')}
          </div>` : ''}
      </div>

      <div class="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-800/80">
        <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">Trilha:</span>
        ${[...PATENTES].reverse().map(p => {
          const range = p.min === 100 ? '≥100%' : p.min === 86 ? '86–99%' : p.min === 71 ? '71–85%' : p.min === 51 ? '51–70%' : p.min === 26 ? '26–50%' : '0–25%';
          return `<span class="text-[10px] font-semibold px-2 py-0.5 rounded-full border ${p.cls}">${p.icon} ${p.label} (${range})</span>`;
        }).join('')}
      </div>

      ${data.kpis.length ? `
        <div class="grid grid-cols-2 md:grid-cols-5 gap-2.5 pt-1">
          ${data.kpis.map(k => `
            <div class="rounded-lg bg-slate-950/70 border border-slate-800 p-3 flex flex-col justify-between">
              <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400 truncate">${esc(k.label)}</p>
              <p class="text-sm md:text-base font-extrabold text-white mt-1 truncate">${esc(k.value)}</p>
              ${k.sub ? `<p class="text-[10px] text-slate-400 mt-0.5 truncate">${esc(k.sub)}</p>` : ''}
            </div>`).join('')}
        </div>` : ''}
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
            ${ipcCols.map(c => `<th class="py-3 px-3 text-center whitespace-nowrap">${esc(c.label)}</th>`).join('')}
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
                ${item.ipc.map(m => `<td class="py-2.5 px-3 text-center text-slate-300 whitespace-nowrap">${esc(m.value)}</td>`).join('')}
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
            ${item.ipc.length ? `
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

export function initGamificacao(container) {
  if (!container) return;

  let activeId = PANELS[0].id;

  container.innerHTML = `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div id="gamif-tabs" class="flex flex-wrap items-center gap-2"></div>
        <div class="flex items-center gap-2">
          <span id="gamif-sync-badge" class="hidden text-[11px] text-slate-400"></span>
          <button id="gamif-refresh" type="button"
            class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
            Atualizar
          </button>
          <a id="gamif-open-external" href="#" target="_blank" rel="noopener noreferrer"
            class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
            Planilha Original ↗
          </a>
        </div>
      </div>

      <div id="gamif-body" class="space-y-4"></div>
    </div>
  `;

  const tabsEl = container.querySelector('#gamif-tabs');
  const bodyEl = container.querySelector('#gamif-body');
  const extLinkEl = container.querySelector('#gamif-open-external');
  const refreshBtn = container.querySelector('#gamif-refresh');
  const syncBadge = container.querySelector('#gamif-sync-badge');

  function renderPanelBody(data, photosMap) {
    if (!data.items.length) {
      const preview = (data.debugRows || [])
        .map((r, i) => `Linha ${i + 1}: ${r.filter(Boolean).join(' | ')}`)
        .join('\n');
      bodyEl.innerHTML = `
        ${renderArenaHeader(data)}
        <div class="rounded-xl border border-amber-800/60 bg-amber-950/30 p-5 text-xs text-amber-200 space-y-2">
          <p class="font-bold">Tabela de ranking não reconhecida nesta aba.</p>
          <pre class="bg-slate-950/80 border border-slate-800 rounded-lg p-3 text-[11px] text-slate-300 overflow-x-auto whitespace-pre-wrap">${esc(preview || '(resposta vazia)')}</pre>
        </div>`;
      return;
    }

    bodyEl.innerHTML = `
      ${renderArenaHeader(data)}
      ${renderPodium(data.items, data.hasPontos, photosMap)}
      ${renderDesktopTable(data.items, data.ipcCols, data.hasPontos, photosMap)}
      ${renderMobileCards(data.items, data.hasPontos, photosMap)}
    `;
  }

  function prefetchOthers(currentId) {
    PANELS.filter(p => p.id !== currentId).forEach(p => {
      if (!memoryPanels[p.id]) {
        fetchPanelData(p, false).catch(() => {});
      }
    });
  }

  async function loadPanel(id, force = false) {
    const panel = PANELS.find(p => p.id === id) || PANELS[0];
    activeId = panel.id;

    tabsEl.innerHTML = PANELS.map(p => `
      <button data-panel="${esc(p.id)}" class="gamif-tab-btn px-4 py-2 rounded-lg text-xs transition ${
        p.id === activeId
          ? 'font-bold bg-blue-600 text-white'
          : 'font-semibold bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
      }">
        ${esc(p.label)}
      </button>
    `).join('');

    extLinkEl.href = `${BASE_PUB}/pubhtml?gid=${panel.gid}&single=true`;

    // 1. Renderização instantânea se houver cache em memória ou localStorage
    const cached = !force ? (memoryPanels[panel.id] || readCache(CACHE_PREFIX + panel.id)) : null;
    if (cached) {
      memoryPanels[panel.id] = cached;
      renderPanelBody(cached, memoryPhotos || {});
      syncBadge.textContent = 'Sincronizando...';
      syncBadge.classList.remove('hidden');
    } else {
      bodyEl.innerHTML = `<div class="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-xs text-slate-400">Carregando ${esc(panel.label)}...</div>`;
    }

    // 2. Busca atualizada em segundo plano (sem travar quem já tem cache)
    try {
      const [freshData, photosMap] = await Promise.all([
        fetchPanelData(panel, force),
        loadPhotosMap(force)
      ]);
      if (activeId === panel.id) {
        renderPanelBody(freshData, photosMap);
        syncBadge.textContent = 'Atualizado';
        syncBadge.classList.remove('hidden');
        setTimeout(() => syncBadge.classList.add('hidden'), 1800);
      }
      prefetchOthers(panel.id);
    } catch (err) {
      syncBadge.classList.add('hidden');
      if (cached) return; // Mantém o cache na tela se a atualização em segundo plano falhar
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
    const btn = e.target.closest('.gamif-tab-btn');
    if (btn && btn.dataset.panel !== activeId) loadPanel(btn.dataset.panel, false);
  });

  refreshBtn.addEventListener('click', () => {
    memoryPhotos = null;
    loadPanel(activeId, true);
  });

  loadPanel(activeId, false);
}
