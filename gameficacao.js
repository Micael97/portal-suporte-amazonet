import {
  esc,
  norm,
  toISO,
  dayBR,
  addDaysISO,
  buildDateKeys,
  validateDateRange,
  fmtHMS,
  buildYearMonths,
  readCache,
  writeCache
} from './shared/utils.js';
import {
  SHEET_ID,
  SHEETS,
  cTxt,
  fetchGvizTable,
  fetchAgentsBase,
  matchAgentName,
  matchesSector
} from './shared/sheets-api.js';
import {
  fetchIpcHelpdeskTables,
  fetchIpcTeleTables,
  computeIpcHelpdesk,
  computeIpcTele
} from './shared/ipc-engine.js';
import { getBiConfig } from './shared/bi-firebase.js';

const PHOTOS_CACHE_KEY = 'amz_gamef_photos_v5';
const PHOTOS_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

const PANELS = [
  { id: 'teleoperadores', label: 'Gameficação Teleoperadores', title: '🏆 ARENA DE GAMEFICAÇÃO • TELEOPERADORES' },
  { id: 'helpdesk', label: 'Gameficação Helpdesk', title: '🏆 ARENA DE GAMEFICAÇÃO • HELPDESK' },
  { id: 'campeoes', label: 'Histórico de Campeões', title: '🏆 HISTÓRICO DE CAMPEÕES' }
];

const PATENTES = [
  { min: 100, label: 'Campeão', icon: '👑', cls: 'bg-yellow-500/20 text-yellow-300 border-yellow-400/50' },
  { min: 86,  label: 'Diamante', icon: '💎', cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50' },
  { min: 71,  label: 'Platina', icon: '💠', cls: 'bg-sky-500/20 text-sky-300 border-sky-400/50' },
  { min: 51,  label: 'Ouro', icon: '🥇', cls: 'bg-amber-500/20 text-amber-300 border-amber-400/50' },
  { min: 26,  label: 'Prata', icon: '🥈', cls: 'bg-slate-400/20 text-slate-200 border-slate-400/50' },
  { min: 0,   label: 'Bronze', icon: '🥉', cls: 'bg-orange-600/20 text-orange-300 border-orange-500/50' }
];

function extractYearFromMonthLabel(mesLabel) {
  const s = String(mesLabel || '').trim();
  const m4 = s.match(/(20\d{2})/);
  if (m4) return m4[1];
  const m2 = s.match(/\/(\d{2})$/);
  if (m2) return `20${m2[1]}`;
  return '';
}

function normalizeImageUrl(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!/^https?:\/\//i.test(url)) return '';
  const driveFile = url.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i);
  if (driveFile) return `https://lh3.googleusercontent.com/d/${driveFile[1]}`;
  const driveId = url.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([^&#]+)/i);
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

let memoryPhotos = readCache(PHOTOS_CACHE_KEY, PHOTOS_CACHE_TTL_MS);

async function loadPhotosMap(force = false) {
  if (memoryPhotos && !force) return memoryPhotos;
  const map = {};
  try {
    const biCfg = await getBiConfig(force);
    if (biCfg?.fotosAgentes?.length) {
      biCfg.fotosAgentes.forEach(item => {
        const key = norm(item.agente);
        const imgUrl = normalizeImageUrl(item.imagem);
        if (key.length >= 3 && imgUrl) map[key] = imgUrl;
      });
      if (Object.keys(map).length) {
        memoryPhotos = map;
        writeCache(PHOTOS_CACHE_KEY, map);
        return map;
      }
    }
  } catch { /* fallback para Sheets */ }

  try {
    const bust = force ? `&_=${Date.now()}` : '';
    const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(SHEETS.fotosAgentes)}${bust}`;
    const table = await fetchGvizTable(url);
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
    memoryPhotos = map;
    writeCache(PHOTOS_CACHE_KEY, map);
    return map;
  } catch (err) {
    console.warn('Erro ao ler FOTOS AGENTES:', err);
    return memoryPhotos || map;
  }
}

let memoryPodiumHistory = null;

async function fetchPodiumHistory(force = false) {
  if (memoryPodiumHistory && !force) return memoryPodiumHistory;
  try {
    const biCfg = await getBiConfig(force);
    if (biCfg?.historicoPodio?.length) {
      memoryPodiumHistory = biCfg.historicoPodio.map(it => ({
        mes: it.mes || '',
        year: it.year || extractYearFromMonthLabel(it.mes),
        sector: it.sector || '',
        first: it.first || '',
        second: it.second || '',
        third: it.third || ''
      })).filter(it => it.mes && it.sector);
      if (memoryPodiumHistory.length) return memoryPodiumHistory;
    }
  } catch { /* fallback para Sheets */ }

  const list = [];
  try {
    const bust = force ? `&_=${Date.now()}` : '';
    const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(SHEETS.historicoPodio)}&tq=${encodeURIComponent('select A, B, C, D, E')}${bust}`;
    const table = await fetchGvizTable(url);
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
    memoryPodiumHistory = list;
    return list;
  } catch (err) {
    console.warn('Aba HISTORICO PODIO ainda não disponível:', err.message);
    return memoryPodiumHistory || list;
  }
}

function countAgentTrophies(agentName, sectorId, historyList, targetYear) {
  const target = norm(agentName);
  const yearStr = String(targetYear || '');
  const yearSuffix = yearStr ? `/${yearStr.slice(-2)}` : '';
  let gold = 0, silver = 0, bronze = 0;

  for (const row of (historyList || [])) {
    if (row.sector !== sectorId) continue;
    if (yearStr) {
      const mesStr = String(row.mes || '');
      const matchesYear = row.year
        ? row.year === yearStr
        : (mesStr.includes(yearSuffix) || mesStr.includes(yearStr));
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
  const fk = Object.keys(photosMap).find(k => matchAgentName(k, key));
  return fk ? photosMap[fk] : '';
}

function renderAvatar(nome, photosMap, sizeClass = 'w-8 h-8 text-[11px]') {
  const initials = esc(getInitials(nome));
  const url = resolvePhoto(nome, photosMap);
  if (url) {
    return `
      <button type="button" data-zoom-src="${esc(url)}" data-zoom-name="${esc(nome)}" title="Clique para ampliar a imagem de ${esc(nome)}"
        class="gamef-avatar-zoom group relative ${sizeClass} rounded-full overflow-hidden bg-slate-800 border border-slate-700 hover:border-sky-400/80 shrink-0 flex items-center justify-center font-bold text-blue-300 cursor-zoom-in transition focus:outline-none">
        <img src="${esc(url)}" alt="${esc(nome)}" loading="lazy" decoding="async" referrerpolicy="no-referrer"
          class="gamef-avatar-img w-full h-full object-cover group-hover:scale-105 transition-transform duration-150" />
        <span style="display:none" class="w-full h-full items-center justify-center">${initials}</span>
      </button>`;
  }
  return `
    <div class="${sizeClass} rounded-full bg-gradient-to-br from-blue-600/30 to-slate-800 border border-blue-500/30 shrink-0 flex items-center justify-center font-bold text-blue-300">
      ${initials}
    </div>`;
}

function formatRankingRows(rawRows, panelId) {
  return rawRows.map(r => {
    const metrics = panelId === 'helpdesk'
      ? [String(r.liq), fmtHMS(r.tmr), fmtHMS(r.tma), r.notaC ? r.nota.toFixed(1).replace('.', ',') : '—', `${Math.round(r.pctHub)}%`]
      : [String(r.rec), String(r.efe), fmtHMS(r.tma), r.notaC ? r.nota.toFixed(1).replace('.', ',') : '—', `${Math.round(r.pctTab)}%`, `${Math.round(r.pctHub)}%`];
    return {
      nome: r.nome,
      lider: r.lider,
      ipcNum: r.ipcFinal,
      patente: getPatente(r.ipcFinal),
      metrics
    };
  });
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
    <div class="hidden lg:block rounded-xl border border-slate-800 bg-slate-900/70 overflow-x-auto">
      <table class="w-full min-w-[820px] xl:min-w-0 table-fixed border-collapse text-left">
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
    <div class="lg:hidden space-y-3">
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
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-1.5 pt-2 border-t border-slate-800">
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

  // Agrupa variações do mesmo nome usando o mesmo matching estrito do pódio
  const tallyList = [];
  const addMedal = (name, type) => {
    const clean = String(name || '').trim();
    if (!clean) return;
    let entry = tallyList.find(t => matchAgentName(clean, t.normNome));
    if (!entry) {
      entry = { nome: clean, normNome: norm(clean), gold: 0, silver: 0, bronze: 0 };
      tallyList.push(entry);
    } else if (clean.length > entry.nome.length) {
      entry.nome = clean;
      entry.normNome = norm(clean);
    }
    entry[type]++;
  };
  rows.forEach(r => {
    addMedal(r.first, 'gold');
    addMedal(r.second, 'silver');
    addMedal(r.third, 'bronze');
  });

  const ranking = tallyList.sort((a, b) =>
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

        <div class="flex flex-wrap items-center gap-1.5">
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
          <div class="overflow-x-auto">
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

let activeStopper = null;

export function stopGameficacao() {
  if (typeof activeStopper === 'function') {
    activeStopper();
    activeStopper = null;
  }
}

export function initGameficacao(arg) {
  stopGameficacao();
  const container = (arg && arg.nodeType === 1) ? arg : arg?.container;
  if (!container) return;

  const today = new Date();
  const yesterdayISO = addDaysISO(toISO(today), -1);
  const defaultYear = Number(yesterdayISO.slice(0, 4));
  const defaultMonthKey = yesterdayISO.slice(0, 7);
  const yearMonths = buildYearMonths(defaultYear);

  const state = {
    panel: 'teleoperadores',
    activeMonth: defaultMonthKey,
    startISO: `${defaultMonthKey}-01`,
    endISO: yesterdayISO,
    histSector: 'teleoperadores',
    histYear: 'TODOS'
  };

  let agentsBase = [];
  let requestId = 0;
  let disposed = false;

  // Modal de foto montado localmente com limpeza garantida no logout
  const modal = document.createElement('div');
  modal.id = 'gamef-photo-modal';
  modal.className = 'hidden fixed inset-0 z-[90] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.innerHTML = `
    <div class="relative max-w-md w-full rounded-2xl border border-sky-400/25 bg-[#071022]/95 shadow-2xl p-4 space-y-3">
      <div class="flex items-center justify-between gap-3">
        <h3 id="gamef-modal-name" class="text-sm font-extrabold text-white truncate"></h3>
        <button id="gamef-modal-close" type="button" title="Fechar (Esc)"
          class="w-8 h-8 rounded-full bg-slate-800/80 hover:bg-slate-700 text-slate-200 flex items-center justify-center text-lg leading-none transition">×</button>
      </div>
      <div class="rounded-xl overflow-hidden bg-slate-950/90 border border-slate-800 flex items-center justify-center max-h-[75vh] p-2">
        <img id="gamef-modal-img" alt="" referrerpolicy="no-referrer"
          class="max-h-[72vh] w-auto max-w-full object-contain rounded-lg" />
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const closePhotoModal = () => {
    modal.classList.add('hidden');
    modal.querySelector('#gamef-modal-img')?.removeAttribute('src');
  };

  const openPhotoModal = (src, name) => {
    if (!src) return;
    const img = modal.querySelector('#gamef-modal-img');
    const title = modal.querySelector('#gamef-modal-name');
    title.textContent = name || 'Colaborador';
    img.alt = name || 'Colaborador';
    img.src = src;
    modal.classList.remove('hidden');
  };

  modal.addEventListener('click', (e) => {
    if (e.target === modal || e.target.closest('#gamef-modal-close')) closePhotoModal();
  });

  const onKeyDown = (e) => {
    if (e.key === 'Escape' && !modal.classList.contains('hidden')) closePhotoModal();
  };
  document.addEventListener('keydown', onKeyDown);

  activeStopper = () => {
    disposed = true;
    requestId++;
    document.removeEventListener('keydown', onKeyDown);
    modal.remove();
  };

  container.innerHTML = `
    <div class="space-y-4">
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5 space-y-3">
        <div class="flex flex-wrap items-end justify-between gap-2 border-b border-slate-800">
          <div id="gamef-tabs" class="flex items-center gap-1 overflow-x-auto overflow-y-hidden whitespace-nowrap amz-no-scrollbar max-w-full">
            ${PANELS.map(p => `
              <button type="button" data-panel="${p.id}" class="gamef-tab-btn px-3.5 py-2 text-xs transition shrink-0">${esc(p.label)}</button>
            `).join('')}
          </div>

          <div id="gamef-date-controls" class="flex flex-wrap items-center gap-2 pb-2">
            <input id="gamef-start" type="date" value="${state.startISO}" class="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100" />
            <span class="text-xs text-slate-500">até</span>
            <input id="gamef-end" type="date" value="${state.endISO}" class="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100" />
            <button id="gamef-consultar" type="button" class="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white transition">Consultar</button>
          </div>
          <button id="gamef-refresh-champs" type="button" class="hidden mb-2 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white transition">Atualizar Histórico</button>
        </div>

        <div id="gamef-months" class="flex items-center gap-1 overflow-x-auto overflow-y-hidden whitespace-nowrap amz-no-scrollbar border-b border-slate-800/80">
          <span class="text-[10px] font-bold uppercase text-slate-500 mr-1.5 shrink-0">${defaultYear}:</span>
          ${yearMonths.map(m => `
            <button type="button" data-mkey="${m.key}" class="gamef-month-btn px-2.5 py-1.5 text-[11px] transition shrink-0">${esc(m.label)}</button>
          `).join('')}
        </div>
      </div>

      <div id="gamef-body" class="space-y-4"></div>
    </div>
  `;

  const bodyEl = container.querySelector('#gamef-body');
  const dateControlsEl = container.querySelector('#gamef-date-controls');
  const refreshChampsBtn = container.querySelector('#gamef-refresh-champs');
  const monthsBarEl = container.querySelector('#gamef-months');
  const inpStart = container.querySelector('#gamef-start');
  const inpEnd = container.querySelector('#gamef-end');

  // Delegação única para zoom e fallback seguro de imagem quebrada (sem inline onerror)
  bodyEl.addEventListener('click', (e) => {
    const chSectorBtn = e.target.closest('.ch-sector-btn');
    if (chSectorBtn) { state.histSector = chSectorBtn.dataset.chsector; load(false); return; }
    const chYearBtn = e.target.closest('.ch-year-btn');
    if (chYearBtn) { state.histYear = chYearBtn.dataset.chyear; load(false); return; }

    const btn = e.target.closest('.gamef-avatar-zoom[data-zoom-src]');
    if (!btn) return;
    openPhotoModal(btn.dataset.zoomSrc, btn.dataset.zoomName);
  });

  bodyEl.addEventListener('error', (e) => {
    const img = e.target;
    if (!img || !img.classList?.contains('gamef-avatar-img')) return;
    img.style.display = 'none';
    if (img.nextElementSibling) img.nextElementSibling.style.display = 'flex';
    const btn = img.closest('button');
    if (btn) {
      btn.removeAttribute('data-zoom-src');
      btn.classList.remove('cursor-zoom-in');
      btn.classList.add('cursor-default');
    }
  }, true);

  function syncButtons() {
    const isChamp = state.panel === 'campeoes';
    dateControlsEl.classList.toggle('hidden', isChamp);
    refreshChampsBtn.classList.toggle('hidden', !isChamp);
    monthsBarEl.classList.toggle('hidden', isChamp);

    container.querySelectorAll('.gamef-tab-btn').forEach(b => {
      const act = b.dataset.panel === state.panel;
      b.className = act
        ? 'gamef-tab-btn px-3.5 py-2 text-xs transition border-b-2 border-sky-400 text-white font-semibold shrink-0'
        : 'gamef-tab-btn px-3.5 py-2 text-xs transition border-b-2 border-transparent text-slate-400 hover:text-slate-200 font-medium shrink-0';
    });
    container.querySelectorAll('.gamef-month-btn').forEach(b => {
      const act = b.dataset.mkey === state.activeMonth;
      b.className = act
        ? 'gamef-month-btn px-2.5 py-1.5 text-[11px] transition border-b-2 border-sky-400 text-white font-semibold shrink-0'
        : 'gamef-month-btn px-2.5 py-1.5 text-[11px] transition border-b-2 border-transparent text-slate-400 hover:text-slate-200 font-medium shrink-0';
    });
  }

  async function load(force = false) {
    const myReq = ++requestId;
    const targetPanel = state.panel;
    const reqStart = inpStart.value;
    const reqEnd = inpEnd.value;
    syncButtons();

    if (targetPanel !== 'campeoes') {
      const dateErr = validateDateRange(reqStart, reqEnd);
      if (dateErr) {
        bodyEl.innerHTML = `<div class="rounded-xl border border-amber-700 bg-amber-950/40 p-5 text-xs text-amber-200">${esc(dateErr)}</div>`;
        return;
      }
      state.startISO = reqStart;
      state.endISO = reqEnd;
    }

    const panelCfg = PANELS.find(p => p.id === targetPanel) || PANELS[0];
    bodyEl.innerHTML = `<div class="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-xs text-slate-400">Carregando ${esc(panelCfg.label)}...</div>`;

    try {
      if (targetPanel === 'campeoes') {
        const [photosMap, podiumHistory] = await Promise.all([
          loadPhotosMap(force),
          fetchPodiumHistory(force)
        ]);
        if (disposed || myReq !== requestId) return;
        bodyEl.innerHTML = renderChampionsHistoryView(podiumHistory, photosMap, state.histSector, state.histYear);
        return;
      }

      const [agents, photosMap, podiumHistory] = await Promise.all([
        agentsBase.length && !force ? agentsBase : fetchAgentsBase(force),
        loadPhotosMap(force),
        fetchPodiumHistory(force)
      ]);
      if (disposed || myReq !== requestId) return;
      agentsBase = agents;

      const rangeKeys = buildDateKeys(reqStart, reqEnd);
      const targetYear = (reqStart || '').slice(0, 4) || String(defaultYear);
      let items = [];
      let metricCols = [];

      if (targetPanel === 'helpdesk') {
        const hdAgents = agents.filter(a => matchesSector(a.normFuncao || a.funcao, 'helpdesk'));
        const { tables } = await fetchIpcHelpdeskTables(reqStart, reqEnd, force);
        if (disposed || myReq !== requestId) return;
        items = formatRankingRows(computeIpcHelpdesk(tables, hdAgents, rangeKeys, 'periodo'), 'helpdesk');
        metricCols = ['Chats', 'TMR', 'TMA', 'Nota', 'Hubsoft'];
      } else {
        const tpAgents = agents.filter(a => matchesSector(a.normFuncao || a.funcao, 'teleoperadores'));
        const { tables } = await fetchIpcTeleTables(reqStart, reqEnd, force);
        if (disposed || myReq !== requestId) return;
        items = formatRankingRows(computeIpcTele(tables, tpAgents, rangeKeys, 'periodo'), 'teleoperadores');
        metricCols = ['Rec.', 'Efe.', 'TMA', 'Nota', 'Tab.', 'Hub.'];
      }

      bodyEl.innerHTML = `
        <div class="rounded-xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950/30 p-3.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-sm md:text-base font-extrabold text-white tracking-wide">${esc(panelCfg.title)}</h2>
            <div class="flex items-center gap-1.5">
              <span class="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-950/80 border border-slate-700 text-slate-200">Início: ${dayBR(reqStart)}</span>
              <span class="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-950/80 border border-slate-700 text-slate-200">Fim: ${dayBR(reqEnd)}</span>
            </div>
          </div>
        </div>
        ${renderPodium(items, photosMap, podiumHistory, targetPanel, targetYear)}
        ${renderDesktopTable(items, metricCols, photosMap)}
        ${renderMobileCards(items, metricCols, photosMap)}
      `;
    } catch (err) {
      if (disposed || myReq !== requestId) return;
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
    const mObj = yearMonths.find(m => m.key === b.dataset.mkey);
    if (!mObj) return;
    const nowYesterday = addDaysISO(toISO(new Date()), -1);
    state.activeMonth = mObj.key;
    inpStart.value = mObj.start;
    // Garante que meses futuros não gerem intervalo invertido (start > end)
    inpEnd.value = (mObj.start <= nowYesterday && mObj.end > nowYesterday) ? nowYesterday : mObj.end;
    load(false);
  });

  container.querySelector('#gamef-consultar').addEventListener('click', () => {
    state.activeMonth = '';
    load(true);
  });

  refreshChampsBtn.addEventListener('click', () => {
    load(true);
  });

  load(false);
}
