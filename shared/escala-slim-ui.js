// Helpers de interface Slim 3 (Card Horizontal Retrátil + Cobertura) e Escala Geral de Folgas (Liderança)
import { esc, norm } from './utils.js';
import {
  SECTORS,
  SHIFT_HOURS,
  CODE_LABELS,
  MONTH_SHORT,
  gridUsesExplicitE,
  gridHasAnyData
} from './escala-data.js';

export const GENERAL_OFF_SECTOR_KEY = 'geral_folgas';
export const GENERAL_OFF_SECTORS = ['helpdesk', 'teleoperadores', 'lideranca'];

const GENERAL_SECTOR_META = {
  helpdesk: { short: 'HD', label: 'Helpdesk', badgeCls: 'bg-sky-500/20 text-sky-300 border-sky-500/35' },
  teleoperadores: { short: 'Tele', label: 'Teleoperadores', badgeCls: 'bg-amber-500/20 text-amber-300 border-amber-500/35' },
  lideranca: { short: 'Lid', label: 'Liderança', badgeCls: 'bg-purple-500/20 text-purple-300 border-purple-500/35' }
};

export function isOffCode(code) {
  return code === 'F' || code === 'FE' || code === 'FER';
}

export function isWorkingCode(code, useImplicitE = false) {
  if (code === 'E' || code === 'HE') return true;
  if (!code && useImplicitE) return true;
  return false;
}

/**
 * Formata nome completo exibindo somente o primeiro e o último nome.
 */
export function formatFirstLastName(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 2) return parts.join(' ');
  return `${parts[0]} ${parts[parts.length - 1]}`;
}

/**
 * Converte o código de turno (ex.: M, Inter, N) no horário compacto do agente (ex.: 07:00–16:24).
 */
export function formatCompactHours(turno) {
  const key = String(turno || '').trim();
  if (!key) return '—';
  if (key === 'N→Inter') return '12:36→09:00';
  const raw = SHIFT_HOURS[key];
  if (!raw) return key;
  return raw.replace(/\s+às\s+/i, '–');
}

export function getSlimCellBadgeClasses(code, softE = true) {
  if (code === 'E') {
    return softE
      ? 'bg-slate-950/35 text-emerald-400/55 font-semibold'
      : 'bg-emerald-500/20 text-emerald-300 font-extrabold';
  }
  if (code === 'F') return 'bg-rose-500/25 text-rose-300 font-extrabold';
  if (code === 'HE') return 'bg-amber-500/25 text-amber-300 font-extrabold';
  if (code === 'FE') return 'bg-blue-500/25 text-blue-300 font-extrabold';
  if (code === 'FER') return 'bg-purple-500/30 text-purple-200 font-extrabold';
  return 'bg-slate-950/40 text-slate-600';
}

export function getCoverageToneClass(count, totalStaff) {
  if (totalStaff <= 0) return 'text-slate-500';
  const ratio = count / totalStaff;
  if (count === 0 || ratio < 0.45) return 'text-rose-400';
  if (ratio < 0.65) return 'text-amber-300';
  return 'text-emerald-400';
}

export function getOffToneClass(offCount, totalStaff) {
  if (offCount === 0) return 'text-slate-500';
  if (totalStaff > 0 && offCount / totalStaff >= 0.4) return 'text-rose-400 font-extrabold';
  if (offCount >= 3) return 'text-amber-300 font-bold';
  return 'text-rose-300 font-semibold';
}

export function getShiftGroupKey(person, sectorCfg) {
  const raw = String(person.turno || '').trim();
  const baseShifts = Array.isArray(sectorCfg?.shifts) ? sectorCfg.shifts : [];
  if (baseShifts.includes(raw)) return raw;
  const matched = baseShifts.find(sh => raw.includes(sh));
  return matched || raw || 'Outros';
}

export function computeSectorDayStats(sectorCfg, grid, dayKey, staffFilterList = null) {
  const list = Array.isArray(staffFilterList) ? staffFilterList : (sectorCfg?.staff || []);
  const hasExplicitE = gridUsesExplicitE(grid);
  const useImplicitE = !hasExplicitE && gridHasAnyData(grid);

  let working = 0;
  let off = 0;
  let fCount = 0;
  let feCount = 0;
  let ferCount = 0;
  let heCount = 0;
  let empty = 0;
  const byShift = {};

  (sectorCfg?.shifts || []).forEach(sh => {
    byShift[sh] = { working: 0, total: 0, off: 0 };
  });

  list.forEach(person => {
    const code = (grid?.[person.id] || {})[dayKey] || '';
    const shKey = getShiftGroupKey(person, sectorCfg);
    if (!byShift[shKey]) byShift[shKey] = { working: 0, total: 0, off: 0 };
    byShift[shKey].total++;

    if (isOffCode(code)) {
      off++;
      byShift[shKey].off++;
      if (code === 'F') fCount++;
      else if (code === 'FE') feCount++;
      else if (code === 'FER') ferCount++;
    } else if (isWorkingCode(code, useImplicitE)) {
      working++;
      byShift[shKey].working++;
      if (code === 'HE') heCount++;
    } else {
      empty++;
    }
  });

  return {
    working,
    off,
    fCount,
    feCount,
    ferCount,
    heCount,
    empty,
    total: list.length,
    byShift,
    useImplicitE
  };
}

/**
 * Renderiza o Card Horizontal de Plantão (acima da tabela) para um setor individual.
 */
export function renderSlimTodayDrawer({
  sectorCfg,
  grid,
  dayObj,
  isTodaySelected,
  hasTodayInMonth,
  blockedOp,
  violatedStaff = {},
  activeShiftFilter = null
}) {
  if (blockedOp) {
    return `
      <div class="rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span class="font-bold text-amber-300">Plantão do Dia</span>
        <span class="text-[11px] text-slate-400">Resumo indisponível enquanto a escala está em atualização pela liderança.</span>
      </div>
    `;
  }

  const stats = computeSectorDayStats(sectorCfg, grid, dayObj.key);
  const groups = new Map();
  (sectorCfg.shifts || []).forEach(sh => groups.set(sh, []));

  sectorCfg.staff.forEach(person => {
    const shKey = getShiftGroupKey(person, sectorCfg);
    if (!groups.has(shKey)) groups.set(shKey, []);
    const code = (grid?.[person.id] || {})[dayObj.key] || '';
    const effectiveWorking = isWorkingCode(code, stats.useImplicitE);
    groups.get(shKey).push({
      ...person,
      code,
      effectiveWorking,
      hasViolation: (violatedStaff[person.id] || []).length > 0
    });
  });

  const activeGroups = [...groups.entries()].filter(([, members]) => members.length > 0);
  const gridColsCls = activeGroups.length <= 1
    ? 'grid-cols-1'
    : (activeGroups.length === 2
      ? 'grid-cols-1 md:grid-cols-2'
      : (activeGroups.length === 3
        ? 'grid-cols-1 md:grid-cols-3'
        : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5'));

  const headingLabel = isTodaySelected
    ? `Plantão HOJE • ${dayObj.d}/${dayObj.m}`
    : `Plantão • ${dayObj.d}/${dayObj.m} (${dayObj.dow})`;

  const sectionsHtml = activeGroups.map(([shKey, members]) => {
    const onlineCnt = members.filter(m => m.effectiveWorking).length;
    const isFiltered = activeShiftFilter === shKey;
    const hoursLbl = formatCompactHours(shKey);
    const fullHours = SHIFT_HOURS[shKey] || shKey;

    return `
      <div class="rounded-lg border ${isFiltered ? 'border-sky-400/70 bg-sky-950/20' : 'border-slate-800/90 bg-slate-950/60'} p-2 space-y-1.5 min-w-0">
        <button type="button" data-shift="${esc(shKey)}"
          class="esc-shift-btn w-full flex items-center justify-between gap-2 pb-1 border-b border-slate-800/80 text-[11px] transition hover:text-white"
          title="Filtrar grade por horário ${esc(fullHours)}">
          <span class="font-extrabold text-sky-300 truncate">${esc(hoursLbl)}</span>
          <span class="shrink-0 px-1.5 py-0.2 rounded text-[10px] font-extrabold ${
            onlineCnt > 0
              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
              : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
          }">${onlineCnt}/${members.length} on</span>
        </button>

        <div class="flex flex-wrap gap-1">
          ${members.map(m => {
            const badgeTxt = m.code || (stats.useImplicitE ? 'E' : '·');
            const badgeCls = m.code === 'F'
              ? 'bg-rose-500/20 text-rose-300 border-rose-500/35'
              : (m.code === 'FER'
                ? 'bg-purple-500/25 text-purple-200 border-purple-500/40'
                : (m.code === 'FE'
                  ? 'bg-blue-500/20 text-blue-300 border-blue-500/35'
                  : (m.code === 'HE'
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/35'
                    : (m.effectiveWorking
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : 'bg-slate-800 text-slate-500 border-slate-700'))));
            return `
              <button type="button" data-staffid="${esc(m.id)}"
                class="esc-staff-cell inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] transition ${
                  m.hasViolation
                    ? 'esc-staff-violated border-rose-500/80'
                    : 'border-slate-800 bg-slate-900/90 hover:bg-slate-800'
                }"
                title="${esc(m.name)} (${esc(SHIFT_HOURS[m.turno] || m.turno)}) — ${esc(CODE_LABELS[m.code] || badgeTxt)}">
                <span class="font-medium ${m.hasViolation ? 'esc-name-violated' : 'text-slate-200'}">${esc(formatFirstLastName(m.name))}</span>
                <span class="px-1 rounded border text-[9px] font-extrabold ${badgeCls}">${esc(badgeTxt)}</span>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="rounded-xl border border-slate-800 bg-slate-900/95 p-2.5 space-y-2 text-xs shadow-lg">
      <div class="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-slate-800/80">
        <div class="flex flex-wrap items-center gap-2 min-w-0">
          <span class="font-extrabold text-sky-300 text-[11px] uppercase tracking-wide">${esc(headingLabel)}</span>
          <span class="text-[11px] text-slate-400">
            <strong class="text-emerald-300">${stats.working}</strong> escalados •
            <strong class="text-rose-300">${stats.off}</strong> ausentes${stats.empty ? ` • ${stats.empty} vazios` : ''}
          </span>
        </div>
        ${hasTodayInMonth && !isTodaySelected ? `
          <button type="button" id="esc-jump-today-btn"
            class="shrink-0 px-2 py-0.5 rounded bg-sky-600/80 hover:bg-sky-500 text-[10px] font-bold text-white transition"
            title="Voltar para o dia de hoje">
            Voltar p/ Hoje
          </button>
        ` : `
          <span class="shrink-0 px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[10px] font-extrabold">
            ${stats.working}/${stats.total} online
          </span>
        `}
      </div>
      <div class="grid ${gridColsCls} gap-2">
        ${sectionsHtml}
      </div>
    </div>
  `;
}

/**
 * Renderiza o chip slim de inspeção do dia selecionado (usando horários compactos).
 */
export function renderSlimDayInspectorHtml(sectorCfg, grid, dayObj, blockedOp) {
  if (blockedOp) {
    return `<span class="text-amber-300 font-bold">Em Produção / Manutenção</span>`;
  }
  const stats = computeSectorDayStats(sectorCfg, grid, dayObj.key);
  const shiftChips = Object.entries(stats.byShift)
    .filter(([, s]) => s.total > 0)
    .map(([sh, s]) => `<span class="text-slate-300">${esc(formatCompactHours(sh))}: <strong class="${s.working > 0 ? 'text-emerald-300' : 'text-rose-300'}">${s.working}</strong></span>`)
    .join('<span class="text-slate-600">•</span>');

  return `
    <span class="font-bold text-amber-300">${esc(dayObj.d)}/${esc(dayObj.m)} (${esc(dayObj.dow)}):</span>
    <span class="text-slate-200">Escalados <strong class="${getCoverageToneClass(stats.working, stats.total)}">${stats.working}/${stats.total}</strong></span>
    ${shiftChips ? `<span class="text-slate-600 hidden lg:inline">|</span><span class="hidden lg:inline-flex items-center gap-1.5">${shiftChips}</span>` : ''}
    <span class="text-slate-600">•</span>
    <span class="text-slate-300">Ausentes: <strong class="text-rose-300">${stats.off}</strong></span>
  `;
}

// =============================================================================
// ESCALA GERAL DE FOLGAS (EXCLUSIVO LIDERANÇA: HELPDESK + TELEOPERADORES + LIDERANÇA)
// =============================================================================

function matchesGeneralOffFilter(code, mode) {
  if (mode === 'all_off') return isOffCode(code);
  if (mode === 'F') return code === 'F';
  if (mode === 'FE') return code === 'FE';
  if (mode === 'FER') return code === 'FER';
  return true; // 'full'
}

export function computeGeneralDaySummary(generalGrids, dayKey, sectorFilter = 'all', offMode = 'all_off') {
  const sectorsToInclude = sectorFilter === 'all' ? GENERAL_OFF_SECTORS : [sectorFilter];
  let totalOff = 0;
  let totalWorking = 0;
  let totalStaff = 0;
  const bySector = {};

  sectorsToInclude.forEach(secKey => {
    const secCfg = SECTORS[secKey];
    if (!secCfg) return;
    const grid = generalGrids?.[secKey] || {};
    const stats = computeSectorDayStats(secCfg, grid, dayKey);
    const offList = [];
    secCfg.staff.forEach(person => {
      const code = (grid[person.id] || {})[dayKey] || '';
      const isMatch = offMode === 'full' ? isOffCode(code) : matchesGeneralOffFilter(code, offMode);
      if (isMatch) {
        offList.push({ ...person, code, sectorKey: secKey });
      }
    });
    bySector[secKey] = {
      ...stats,
      offList,
      filteredOffCount: offList.length
    };
    totalOff += offList.length;
    totalWorking += stats.working;
    totalStaff += stats.total;
  });

  return { totalOff, totalWorking, totalStaff, bySector };
}

/**
 * Renderiza o Card Horizontal de Folgas (acima da tabela) na Escala Geral da Liderança.
 */
export function renderGeneralOffDrawer({
  generalGrids,
  generalMeta = {},
  dayObj,
  isTodaySelected,
  hasTodayInMonth,
  sectorFilter = 'all',
  offMode = 'all_off'
}) {
  const summary = computeGeneralDaySummary(generalGrids, dayObj.key, sectorFilter, offMode);
  const sectorsToShow = sectorFilter === 'all' ? GENERAL_OFF_SECTORS : [sectorFilter];
  const headingLabel = isTodaySelected
    ? `Folgas HOJE • ${dayObj.d}/${dayObj.m}`
    : `Folgas • ${dayObj.d}/${dayObj.m} (${dayObj.dow})`;
  const colsCls = sectorsToShow.length <= 1 ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-3';

  const groupsHtml = sectorsToShow.map(secKey => {
    const secMeta = GENERAL_SECTOR_META[secKey] || { label: secKey, badgeCls: '' };
    const info = summary.bySector[secKey] || { offList: [], working: 0, total: 0 };
    const isDraft = Boolean(generalMeta?.[secKey]?.isDraft);
    return `
      <div class="rounded-lg border border-slate-800/90 bg-slate-950/60 p-2 space-y-1.5 min-w-0">
        <div class="flex items-center justify-between gap-1.5 pb-1 border-b border-slate-800/80 text-[11px]">
          <span class="font-bold text-slate-200 truncate">
            ${esc(secMeta.label)}
            ${isDraft ? '<span class="ml-1 text-[9px] text-amber-300">(Rasc.)</span>' : ''}
          </span>
          <span class="shrink-0 font-extrabold ${info.offList.length > 0 ? 'text-rose-300' : 'text-emerald-300'}">
            ${info.offList.length} ${info.offList.length === 1 ? 'folga' : 'folgas'}
          </span>
        </div>
        ${info.offList.length ? `
          <div class="flex flex-wrap gap-1">
            ${info.offList.map(p => {
              const badgeCls = p.code === 'F'
                ? 'bg-rose-500/20 text-rose-300 border-rose-500/35'
                : (p.code === 'FER'
                  ? 'bg-purple-500/25 text-purple-200 border-purple-500/40'
                  : 'bg-blue-500/20 text-blue-300 border-blue-500/35');
              const hrs = formatCompactHours(p.turno);
              return `
                <button type="button" data-gen-sector="${esc(secKey)}" data-gen-staffid="${esc(p.id)}"
                  class="esc-gen-staff-btn inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-slate-800 bg-slate-900/90 hover:bg-slate-800 text-[11px] transition"
                  title="${esc(p.name)} • ${esc(secMeta.label)} (${esc(hrs)}) — ${esc(CODE_LABELS[p.code] || p.code)}">
                  <span class="font-medium text-slate-100">${esc(formatFirstLastName(p.name))}</span>
                  <span class="text-[9px] text-slate-400">${esc(hrs)}</span>
                  <span class="px-1 rounded border text-[9px] font-extrabold ${badgeCls}">${esc(p.code)}</span>
                </button>
              `;
            }).join('')}
          </div>
        ` : `<p class="text-[10px] text-emerald-400/80 py-0.5 italic">Sem folgas neste dia ✓</p>`}
      </div>
    `;
  }).join('');

  return `
    <div class="rounded-xl border border-slate-800 bg-slate-900/95 p-2.5 space-y-2 text-xs shadow-lg">
      <div class="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-slate-800/80">
        <div class="flex flex-wrap items-center gap-2 min-w-0">
          <span class="font-extrabold text-rose-300 text-[11px] uppercase tracking-wide">${esc(headingLabel)}</span>
          <span class="text-[11px] text-slate-400">
            <strong class="text-rose-300">${summary.totalOff}</strong> ausentes •
            <strong class="text-emerald-300">${summary.totalWorking}</strong> escalados
          </span>
        </div>
        ${hasTodayInMonth && !isTodaySelected ? `
          <button type="button" id="esc-jump-today-btn"
            class="shrink-0 px-2 py-0.5 rounded bg-sky-600/80 hover:bg-sky-500 text-[10px] font-bold text-white transition">
            Voltar p/ Hoje
          </button>
        ` : `
          <span class="shrink-0 px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-200 text-[10px] font-extrabold">
            ${summary.totalOff} de folga/ausência
          </span>
        `}
      </div>
      <div class="grid ${colsCls} gap-2">
        ${groupsHtml}
      </div>
    </div>
  `;
}

export function renderGeneralOffInspectorHtml(generalGrids, dayObj, sectorFilter = 'all', offMode = 'all_off') {
  const summary = computeGeneralDaySummary(generalGrids, dayObj.key, sectorFilter, offMode);
  const parts = (sectorFilter === 'all' ? GENERAL_OFF_SECTORS : [sectorFilter]).map(secKey => {
    const meta = GENERAL_SECTOR_META[secKey];
    const cnt = summary.bySector[secKey]?.filteredOffCount || 0;
    return `<span class="text-slate-300">${esc(meta.short)}: <strong class="${cnt > 0 ? 'text-rose-300' : 'text-slate-500'}">${cnt}</strong></span>`;
  }).join('<span class="text-slate-600">•</span>');

  return `
    <span class="font-bold text-amber-300">${esc(dayObj.d)}/${esc(dayObj.m)} (${esc(dayObj.dow)}):</span>
    <span class="text-slate-200">Folgas/Ausências <strong class="text-rose-300">${summary.totalOff}</strong></span>
    <span class="text-slate-600 hidden sm:inline">|</span>
    <span class="hidden sm:inline-flex items-center gap-1.5">${parts}</span>
    <span class="text-slate-600">•</span>
    <span class="text-slate-300">Escalados: <strong class="text-emerald-300">${summary.totalWorking}</strong></span>
  `;
}

/**
 * Constrói a tabela consolidada (Desktop) e os cartões (Mobile) da Escala Geral.
 */
export function buildGeneralOffViews({
  generalGrids,
  generalMeta = {},
  visibleDays,
  selectedDayKey,
  todayKeyInMonth = null,
  search = '',
  sectorFilter = 'all',
  offMode = 'full',
  onlyWithOff = false,
  softE = true,
  specialDocs = null,
  monthCfg = null,
  isLeader = false
}) {
  const sectorsToInclude = sectorFilter === 'all' ? GENERAL_OFF_SECTORS : [sectorFilter];
  const isCompactMonth = visibleDays.length > 15;
  const normalizedSearch = norm(search);

  const specialBySector = {};
  if (specialDocs && monthCfg) {
    sectorsToInclude.forEach(secKey => {
      specialBySector[secKey] = buildMonthSpecialIndex({
        specialDocs,
        sectorKey: secKey,
        monthCfg,
        isLeader,
        staffList: SECTORS[secKey]?.staff || []
      });
    });
  }
  const anySpecialByDay = {};
  visibleDays.forEach(d => {
    for (const secKey of sectorsToInclude) {
      const sp = specialBySector[secKey]?.[d.key];
      if (sp) {
        anySpecialByDay[d.key] = sp;
        break;
      }
    }
  });

  const horarioColPx = 82;
  const nomeColPx = isCompactMonth ? 148 : 176;
  const qtdColPx = 38;

  let colgroup = '<colgroup>';
  colgroup += `<col style="width: ${horarioColPx}px;" />`;
  colgroup += `<col style="width: ${nomeColPx}px;" />`;
  colgroup += `<col style="width: ${qtdColPx}px;" />`;
  visibleDays.forEach(() => { colgroup += '<col />'; });
  colgroup += '</colgroup>';

  let html = colgroup + '<thead><tr class="bg-slate-800 text-slate-200 border-b border-slate-700">';
  html += '<th rowspan="2" class="border border-slate-700 py-1 text-[10px] font-bold">Horário</th>';
  html += '<th rowspan="2" class="esc-sticky-col bg-slate-800 border border-slate-700 py-1 px-2 text-left text-[10px] font-bold">Colaborador</th>';
  html += '<th rowspan="2" class="border border-slate-700 py-1 text-[10px] font-bold text-rose-300" title="Quantidade de folgas/ausências no período exibido">Aus.</th>';

  visibleDays.forEach((d, idx) => {
    const wkSep = idx > 0 && d.weekNum !== visibleDays[idx - 1].weekNum ? 'esc-wk-sep' : '';
    const isToday = todayKeyInMonth === d.key;
    const spHdr = anySpecialByDay[d.key];
    const bg = spHdr
      ? 'bg-amber-600/85 text-slate-950 font-extrabold'
      : (isToday
        ? 'bg-sky-600 text-white font-extrabold'
        : (d.red
          ? 'bg-rose-900/70 text-rose-200'
          : (d.seventh ? 'bg-amber-900/60 text-amber-200' : 'bg-slate-800 text-slate-200')));
    const sel = selectedDayKey === d.key ? 'ring-1 ring-inset ring-amber-400' : '';
    const hdrTitle = spHdr
      ? `★ Escala Especial (${d.d}/${d.m}): ${spHdr.title}`
      : `Selecionar dia ${d.d}/${d.m}`;
    html += `<th data-daykey="${d.key}" class="esc-day-hdr border border-slate-700 py-1 ${wkSep} ${bg} ${sel} cursor-pointer hover:brightness-125 text-[10px] font-bold" title="${esc(hdrTitle)}">${spHdr ? `★${d.d}` : d.d}</th>`;
  });
  html += '</tr><tr class="bg-slate-800/80 text-slate-400">';
  visibleDays.forEach((d, idx) => {
    const wkSep = idx > 0 && d.weekNum !== visibleDays[idx - 1].weekNum ? 'esc-wk-sep' : '';
    const isToday = todayKeyInMonth === d.key;
    const spHdr = anySpecialByDay[d.key];
    const bg = spHdr
      ? 'bg-amber-900/75 text-amber-200 font-bold'
      : (isToday
        ? 'bg-sky-700/90 text-sky-100 font-bold'
        : (d.red
          ? 'bg-rose-900/50 text-rose-300'
          : (d.seventh ? 'bg-amber-900/45 text-amber-300' : 'bg-slate-800/80 text-slate-400')));
    html += `<th data-daykey="${d.key}" class="esc-day-hdr border border-slate-700 py-0.5 ${wkSep} ${bg} cursor-pointer text-[9px]">${isToday ? 'HOJ' : (spHdr ? 'ESP' : d.dow)}</th>`;
  });
  html += '</tr></thead><tbody>';

  const mobileCards = [];
  let visibleRowCount = 0;

  sectorsToInclude.forEach(secKey => {
    const secCfg = SECTORS[secKey];
    const secMeta = GENERAL_SECTOR_META[secKey];
    if (!secCfg || !secMeta) return;
    const grid = generalGrids?.[secKey] || {};
    const isDraft = Boolean(generalMeta?.[secKey]?.isDraft);
    const daySummary = computeGeneralDaySummary(generalGrids, selectedDayKey, secKey, offMode);
    const offTodaySec = daySummary.bySector[secKey]?.filteredOffCount || 0;

    const matchedPeople = secCfg.staff.filter(person => {
      const pSched = grid[person.id] || {};
      const hrs = formatCompactHours(person.turno);
      const matchSearch = !normalizedSearch ||
        norm(person.name).includes(normalizedSearch) ||
        norm(person.turno).includes(normalizedSearch) ||
        norm(hrs).includes(normalizedSearch) ||
        norm(secMeta.label).includes(normalizedSearch);
      if (!matchSearch) return false;
      if (onlyWithOff) {
        return visibleDays.some(d => {
          const c = pSched[d.key] || '';
          return offMode === 'full' ? isOffCode(c) : matchesGeneralOffFilter(c, offMode);
        });
      }
      return true;
    });

    if (!matchedPeople.length) return;

    // Linha divisora slim por setor
    html += `
      <tr class="bg-slate-950/95 border-y border-slate-700/80">
        <td colspan="${visibleDays.length + 3}" class="px-2.5 py-1 text-left">
          <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div class="flex items-center gap-2">
              <span class="px-2 py-0.5 rounded border font-extrabold uppercase tracking-wider text-[10px] ${secMeta.badgeCls}">${esc(secMeta.label)}</span>
              <span class="text-slate-400">${matchedPeople.length} colaborador(es)</span>
              ${isDraft ? '<span class="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-200 text-[10px] font-bold">Rascunho não publicado</span>' : ''}
            </div>
            <div class="flex items-center gap-2">
              <span class="text-[10px] text-slate-300">No dia selecionado: <strong class="text-rose-300">${offTodaySec} ausente(s)</strong></span>
              <button type="button" data-jump-sector="${esc(secKey)}"
                class="esc-jump-sector-btn px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] font-semibold text-sky-300 transition">
                Abrir aba ${esc(secMeta.label)} →
              </button>
            </div>
          </div>
        </td>
      </tr>
    `;

    matchedPeople.forEach(person => {
      visibleRowCount++;
      const pSched = grid[person.id] || {};
      const shortName = formatFirstLastName(person.name);
      const compactHours = formatCompactHours(person.turno);
      const fullHours = SHIFT_HOURS[person.turno] || person.turno;
      const offCountPeriod = visibleDays.reduce((acc, d) => {
        const c = pSched[d.key] || '';
        const match = offMode === 'full' ? isOffCode(c) : matchesGeneralOffFilter(c, offMode);
        return acc + (match ? 1 : 0);
      }, 0);

      html += '<tr class="hover:bg-slate-800/35 transition">';
      html += `<td class="border border-slate-800 bg-slate-900 text-center font-bold text-sky-300 text-[10px] tabular-nums truncate px-1" title="${esc(fullHours)}">${esc(compactHours)}</td>`;
      html += `<td data-gen-sector="${esc(secKey)}" data-gen-staffid="${esc(person.id)}"
        class="esc-gen-staff-btn esc-sticky-col border border-slate-800 bg-slate-900 hover:bg-slate-800 text-left px-2 py-1 font-semibold text-slate-100 text-[11px] cursor-pointer truncate"
        title="${esc(person.name)} • ${esc(secMeta.label)} (${esc(fullHours)})">
        ${esc(shortName)}
      </td>`;
      html += `<td class="border border-slate-800 bg-slate-900/90 text-center text-[10px] font-extrabold ${offCountPeriod > 0 ? 'text-rose-300' : 'text-slate-600'}">${offCountPeriod}</td>`;

      visibleDays.forEach((d, idx) => {
        const rawCode = pSched[d.key] || '';
        const spDay = specialBySector[secKey]?.[d.key] || null;
        const spRow = spDay ? (spDay.byStaffId?.[person.id] || null) : null;
        const code = rawCode || (spRow ? 'E' : '');
        const isSpecialGold = Boolean(spDay && (code === 'E' || code === 'HE'));
        const wkSep = idx > 0 && d.weekNum !== visibleDays[idx - 1].weekNum ? 'esc-wk-sep' : '';
        const isToday = todayKeyInMonth === d.key;
        const isSel = selectedDayKey === d.key;
        const showThisCode = offMode === 'full'
          ? Boolean(code)
          : matchesGeneralOffFilter(code, offMode);

        let cls = 'bg-slate-950/35 text-slate-700';
        let disp = '';
        if (showThisCode) {
          cls = isSpecialGold
            ? 'bg-amber-500/30 text-amber-200 font-extrabold'
            : getSlimCellBadgeClasses(code, softE);
          disp = isCompactMonth && code === 'FER' ? 'FR' : code;
        } else if (code === 'E') {
          cls = 'bg-slate-950/25 text-slate-700/60';
          disp = '·';
        }
        const selRing = isSel ? 'ring-1 ring-inset ring-amber-400' : '';
        const colTint = anySpecialByDay[d.key] ? 'esc-special-col' : (isToday ? 'esc-today-col' : '');
        const titleTxt = spRow
          ? `★ ESCALA ESPECIAL (${d.d}/${d.m}) — ${person.name} (${secMeta.label} • ${code}): Ent ${spRow.entradaFmt} • Int ${spRow.intervaloFmt} • Sai ${spRow.saidaFmt}`
          : (isSpecialGold
            ? `★ Dia de Escala Especial (${d.d}/${d.m}) — ${person.name} (${secMeta.label}): ${CODE_LABELS[code] || code}`
            : `${person.name} (${secMeta.label}) • ${d.d}/${d.m}: ${CODE_LABELS[code] || code || 'Vazio'}`);
        html += `<td data-daykey="${d.key}" class="esc-gen-day-cell border border-slate-800 text-center py-1 ${wkSep} ${colTint} ${cls} ${selRing} ${isCompactMonth ? 'text-[9px]' : 'text-[11px]'} cursor-pointer select-none" title="${esc(titleTxt)}">${esc(disp)}</td>`;
      });
      html += '</tr>';

      // Mobile card
      const mobileChips = visibleDays.reduce((acc, d) => {
        const rawCode = pSched[d.key] || '';
        const spDay = specialBySector[secKey]?.[d.key] || null;
        const spRow = spDay ? (spDay.byStaffId?.[person.id] || null) : null;
        const code = rawCode || (spRow ? 'E' : '');
        const isSpecialGold = Boolean(spDay && (code === 'E' || code === 'HE'));
        const isOffMatch = offMode === 'full' ? isOffCode(code) : matchesGeneralOffFilter(code, offMode);
        if (isOffMatch) {
          acc.push({ d, code, isSpecialGold: false, spDay });
        } else if (offMode === 'full' && isSpecialGold) {
          acc.push({ d, code, isSpecialGold: true, spDay });
        }
        return acc;
      }, []);

      mobileCards.push(`
        <div class="rounded-xl border border-slate-800 bg-slate-950/75 p-2.5 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <button type="button" data-gen-sector="${esc(secKey)}" data-gen-staffid="${esc(person.id)}" class="esc-gen-staff-btn text-left min-w-0" title="${esc(person.name)}">
              <div class="flex items-center gap-1.5">
                <span class="px-1.5 py-0.5 rounded border text-[9px] font-extrabold ${secMeta.badgeCls}">${esc(secMeta.short)}</span>
                <p class="text-xs font-bold text-white truncate">${esc(shortName)}</p>
              </div>
              <p class="text-[10px] text-slate-400 mt-0.5">Horário <strong class="text-sky-300 tabular-nums">${esc(compactHours)}</strong></p>
            </button>
            <span class="text-[10px] px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/35 text-rose-200 font-bold shrink-0">
              ${offCountPeriod} ${offCountPeriod === 1 ? 'folga' : 'folgas'}
            </span>
          </div>
          ${mobileChips.length ? `
            <div class="flex flex-wrap gap-1">
              ${mobileChips.map(({ d, code, isSpecialGold, spDay }) => {
                const isSel = selectedDayKey === d.key;
                const chipCls = isSpecialGold
                  ? 'border-amber-500/70 bg-amber-500/30 text-amber-200 font-extrabold'
                  : `border-slate-800 ${getSlimCellBadgeClasses(code, false)}`;
                return `
                  <button type="button" data-daykey="${d.key}"
                    class="esc-gen-day-cell px-2 py-0.5 rounded-md border ${chipCls} ${isSel ? 'ring-1 ring-amber-400' : ''} text-[10px]">
                    ${spDay ? '★' : ''}${d.d}/${d.m} (${d.dow}) • ${esc(code)}
                  </button>
                `;
              }).join('')}
            </div>
          ` : '<p class="text-[10px] text-slate-500 italic">Sem folgas/ausências neste filtro.</p>'}
        </div>
      `);
    });
  });

  if (visibleRowCount === 0) {
    html += `<tr><td colspan="${visibleDays.length + 3}" class="py-8 text-center text-xs text-slate-500">Nenhum colaborador encontrado para este filtro.</td></tr>`;
  }

  html += '</tbody>';

  // Rodapé Consolidado: Folgas/dia + Escalados/dia
  const offRowCells = visibleDays.map((d, idx) => {
    const sum = computeGeneralDaySummary(generalGrids, d.key, sectorFilter, offMode);
    const wkSep = idx > 0 && d.weekNum !== visibleDays[idx - 1].weekNum ? 'esc-wk-sep' : '';
    const isToday = todayKeyInMonth === d.key;
    const isSel = selectedDayKey === d.key;
    const spHdr = anySpecialByDay[d.key];
    const colTint = spHdr ? 'esc-special-col' : (isToday ? 'esc-today-col' : '');
    const tone = getOffToneClass(sum.totalOff, sum.totalStaff);
    return `
      <td class="py-1 px-0.5 text-center border border-slate-800 ${wkSep} ${colTint}">
        <button type="button" data-cov-daykey="${d.key}"
          class="esc-cov-day-btn w-full h-5 rounded text-[10px] tabular-nums transition ${
            isSel ? 'bg-rose-500 text-white font-extrabold' : `${tone} hover:bg-slate-800`
          }"
          title="Dia ${d.d}/${d.m}: ${sum.totalOff} de folga/ausência • Clique para ver no card de plantão">
          ${sum.totalOff}
        </button>
      </td>`;
  }).join('');

  const workRowCells = visibleDays.map((d, idx) => {
    const sum = computeGeneralDaySummary(generalGrids, d.key, sectorFilter, offMode);
    const wkSep = idx > 0 && d.weekNum !== visibleDays[idx - 1].weekNum ? 'esc-wk-sep' : '';
    const isToday = todayKeyInMonth === d.key;
    const isSel = selectedDayKey === d.key;
    const spHdr = anySpecialByDay[d.key];
    const colTint = spHdr ? 'esc-special-col' : (isToday ? 'esc-today-col' : '');
    const tone = spHdr ? 'text-amber-300' : getCoverageToneClass(sum.totalWorking, sum.totalStaff);
    return `
      <td class="py-1 px-0.5 text-center border border-slate-800 ${wkSep} ${colTint}">
        <button type="button" data-cov-daykey="${d.key}"
          class="esc-cov-day-btn w-full h-5 rounded text-[10px] tabular-nums font-bold transition ${
            isSel ? (spHdr ? 'bg-amber-500 text-slate-950 font-extrabold' : 'bg-sky-600 text-white font-extrabold') : `${tone} hover:bg-slate-800`
          }"
          title="${spHdr ? `★ Escala Especial (${d.d}/${d.m}): ` : `Dia ${d.d}/${d.m}: `}${sum.totalWorking}/${sum.totalStaff} escalados">
          ${sum.totalWorking}
        </button>
      </td>`;
  }).join('');

  html += `
    <tfoot>
      <tr class="bg-slate-950/90 border-t-2 border-slate-700">
        <td colspan="3" class="esc-sticky-col bg-slate-950 py-1 px-2.5 text-left border-r border-slate-700 text-[10px] font-extrabold text-rose-300 uppercase">
          Folgas / Ausências (dia)
        </td>
        ${offRowCells}
      </tr>
      <tr class="bg-slate-950/80 border-t border-slate-800">
        <td colspan="3" class="esc-sticky-col bg-slate-950 py-1 px-2.5 text-left border-r border-slate-700 text-[10px] font-bold text-emerald-300 uppercase">
          Escalados / dia (Geral)
        </td>
        ${workRowCells}
      </tr>
    </tfoot>
  `;

  return { tableHtml: html, mobileHtml: mobileCards.join('') };
}

/**
 * Gera CSV consolidado de folgas (Helpdesk + Teleoperadores + Liderança) para o mês selecionado.
 */
export function buildGeneralOffCSV(monthCfg, generalGrids, days) {
  const escCell = (val) => {
    const str = String(val ?? '');
    if (/[;,"\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
    return str;
  };
  const header = [
    'Setor',
    'Horário',
    'Colaborador',
    'Total Folgas/Ausências',
    ...days.map(d => `${d.key}/${MONTH_SHORT[monthCfg.month]}`)
  ];
  const lines = [header.map(escCell).join(';')];

  GENERAL_OFF_SECTORS.forEach(secKey => {
    const secCfg = SECTORS[secKey];
    const grid = generalGrids?.[secKey] || {};
    if (!secCfg) return;
    secCfg.staff.forEach(person => {
      const pSched = grid[person.id] || {};
      let offCnt = 0;
      const dayCols = days.map(d => {
        const c = pSched[d.key] || '';
        if (isOffCode(c)) {
          offCnt++;
          return c;
        }
        return c || '';
      });
      lines.push([secCfg.label, formatCompactHours(person.turno), person.name, offCnt, ...dayCols].map(escCell).join(';'));
    });
  });

  return '\uFEFF' + lines.join('\r\n');
}

// =============================================================================
// INTEGRAÇÃO ESCALAS ESPECIAIS → ESCALA MENSAL (MODELO E — 1 COLUNA + HE)
// =============================================================================

const IGNORE_NAME_TOKENS = new Set(['da', 'de', 'do', 'dos', 'das', 'e']);

export function formatShortTime(val) {
  const s = String(val || '').trim();
  if (!s) return '—';
  const m = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (m) return `${m[1].padStart(2, '0')}:${m[2]}`;
  return s.replace(/(\d{1,2}:\d{2}):\d{2}/g, '$1');
}

function timeToMinutes(val) {
  const s = formatShortTime(val);
  const m = s.match(/^(\d{2}):(\d{2})$/);
  if (!m) return 9999;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

/**
 * Resolve a data (YYYY-MM-DD) de uma Escala Especial:
 * 1) Usa `sched.eventDate` se preenchido.
 * 2) Caso contrário, detecta automaticamente DD/MM/YYYY ou DD/MM/YY no título ou descrição.
 */
export function resolveSpecialScheduleDate(sched) {
  if (!sched || typeof sched !== 'object') return '';
  const explicit = String(sched.eventDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(explicit)) return explicit;

  const sources = [String(sched.title || ''), String(sched.description || '')];
  for (const src of sources) {
    const m = src.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/);
    if (m) {
      const dd = parseInt(m[1], 10);
      const mm = parseInt(m[2], 10);
      let yy = parseInt(m[3], 10);
      if (yy < 100) yy += 2000;
      if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31 && yy >= 2020 && yy <= 2099) {
        return `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
      }
    }
  }
  return '';
}

export function formatISODateBR(isoDate) {
  const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

export function getTodayLocalISO(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isPastSpecialSchedule(sched, todayISO = getTodayLocalISO()) {
  const iso = resolveSpecialScheduleDate(sched);
  return Boolean(iso && iso < todayISO);
}

export function getEyeOffIconSvg(sizeClass = 'w-3.5 h-3.5') {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="inline-block ${sizeClass} align-[-2px] shrink-0" aria-hidden="true"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/></svg>`;
}

function significantTokens(name) {
  return norm(name)
    .split(/[^a-z0-9]+/)
    .filter(t => t.length >= 2 && !IGNORE_NAME_TOKENS.has(t));
}

/**
 * Faz o vínculo inteligente entre o nome digitado na Escala Especial
 * (ex.: "Lucas Bentes", "Antônio Freitas", "Jesue Leão") e o colaborador oficial do setor.
 */
export function matchSpecialRowToStaff(rowName, staffList = []) {
  const targetNorm = norm(rowName);
  if (!targetNorm || !Array.isArray(staffList) || !staffList.length) return null;

  // 1. Match exato por nome ou alias
  for (const person of staffList) {
    if (norm(person.name) === targetNorm) return person;
    if (Array.isArray(person.aliases) && person.aliases.some(a => norm(a) === targetNorm)) {
      return person;
    }
  }

  // 2. Todos os tokens relevantes da linha existem no nome completo oficial (ou vice-versa)
  const rowTokens = significantTokens(rowName);
  if (rowTokens.length) {
    const candidates = staffList.filter(person => {
      const pTokens = new Set(significantTokens(person.name));
      return rowTokens.every(tok => pTokens.has(tok));
    });
    if (candidates.length === 1) return candidates[0];
  }

  // 3. Fallback seguro: primeiro nome único dentro do setor
  if (rowTokens.length >= 1) {
    const firstTok = rowTokens[0];
    const firstMatches = staffList.filter(person => {
      const pTokens = significantTokens(person.name);
      return pTokens[0] === firstTok;
    });
    if (firstMatches.length === 1) return firstMatches[0];
  }

  // 4. Fallback por maior sobreposição única de sobrenome/tokens (ex.: "Victória Nogueira" -> "Vitoria Nogueira da Silva")
  if (rowTokens.length >= 2) {
    let bestScore = 0;
    let bestCandidates = [];
    for (const person of staffList) {
      const pTokens = new Set(significantTokens(person.name));
      const score = rowTokens.reduce((acc, tok) => acc + (pTokens.has(tok) ? 1 : 0), 0);
      if (score > bestScore) {
        bestScore = score;
        bestCandidates = [person];
      } else if (score > 0 && score === bestScore) {
        bestCandidates.push(person);
      }
    }
    if (bestScore >= 1 && bestCandidates.length === 1) return bestCandidates[0];
  }

  return null;
}

/**
 * Indexa as Escalas Especiais do mês por dayKey ('01'..'31') para o setor atual.
 */
export function buildMonthSpecialIndex({
  specialDocs = {},
  sectorKey,
  monthCfg,
  isLeader = false,
  staffList = []
}) {
  const index = {};
  if (!monthCfg || !monthCfg.key) return index;

  let docKey = null;
  let rowsProp = 'helpdeskRows';
  let isTele = false;

  if (sectorKey === 'helpdesk') {
    docKey = 'relacionamento';
    rowsProp = 'helpdeskRows';
  } else if (sectorKey === 'teleoperadores') {
    docKey = 'relacionamento';
    rowsProp = 'teleRows';
    isTele = true;
  } else if (sectorKey === 'sucesso_cliente') {
    docKey = 'sucesso_cliente';
    rowsProp = 'helpdeskRows';
  } else {
    return index;
  }

  const rawList = Array.isArray(specialDocs[docKey]) ? specialDocs[docKey] : [];
  const eligible = rawList.filter(s => s && (Boolean(s.active) || isLeader));

  // Prioriza escalas liberadas (active === true) se houver duas na mesma data
  const ordered = [...eligible].sort((a, b) => Number(Boolean(b.active)) - Number(Boolean(a.active)));

  ordered.forEach(sched => {
    const resolvedDate = resolveSpecialScheduleDate(sched);
    if (!resolvedDate || !resolvedDate.startsWith(`${monthCfg.key}-`)) return;
    const dayKey = resolvedDate.slice(8, 10);
    if (index[dayKey]) return;

    const rawRows = Array.isArray(sched[rowsProp]) ? sched[rowsProp] : [];
    const visibleRows = rawRows.filter(r => r && !r.hidden && String(r.name || '').trim());
    if (!visibleRows.length) return;

    const byStaffId = {};
    const enrichedRows = visibleRows.map(r => {
      const matched = matchSpecialRowToStaff(r.name, staffList);
      const entradaFmt = formatShortTime(r.entrada);
      const saidaFmt = formatShortTime(r.saida);
      const intsFmt = isTele
        ? [formatShortTime(r.int1), formatShortTime(r.int2), formatShortTime(r.int3)]
        : [];
      const intervaloFmt = isTele
        ? (intsFmt.filter(x => x !== '—').join(' · ') || '—')
        : formatShortTime(r.intervalo);

      const entry = {
        rawName: String(r.name || '').trim(),
        displayName: formatFirstLastName(matched ? matched.name : r.name),
        fullName: matched ? matched.name : String(r.name || '').trim(),
        staffId: matched ? matched.id : null,
        entradaFmt,
        saidaFmt,
        intervaloFmt,
        intsFmt,
        sortMin: timeToMinutes(r.entrada)
      };
      if (matched) byStaffId[matched.id] = entry;
      return entry;
    }).sort((a, b) => a.sortMin - b.sortMin);

    index[dayKey] = {
      scheduleId: String(sched.id || ''),
      docSector: docKey,
      title: String(sched.title || 'ESCALA ESPECIAL').trim(),
      description: String(sched.description || '').trim(),
      active: Boolean(sched.active),
      eventDate: resolvedDate,
      isTele,
      rows: enrichedRows,
      byStaffId
    };
  });

  return index;
}

/**
 * Renderiza o Card Horizontal de Escala Especial no Topo — Modelo E em 1 Coluna Slim
 * (Colaborador | Ent. | Intervalo(s) | Saída) + faixa compacta de Folgas/Férias e atalho PDF.
 */
export function renderSpecialScheduleTopCard({
  specialEntry,
  sectorCfg,
  grid,
  dayObj,
  isTodaySelected,
  hasTodayInMonth,
  isLeader = false,
  violatedStaff = {}
}) {
  if (!specialEntry) return '';

  const offPeople = (sectorCfg?.staff || [])
    .filter(p => !specialEntry.byStaffId[p.id])
    .map(p => ({
      ...p,
      code: (grid?.[p.id] || {})[dayObj.key] || 'F'
    }));

  const isTele = Boolean(specialEntry.isTele);
  const hiddenTag = !specialEntry.active && isLeader
    ? `<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800 border border-amber-500/40 text-amber-200 text-[10px] font-bold">${getEyeOffIconSvg('w-3 h-3')}<span>Oculta p/ agentes</span></span>`
    : '';

  const rowsHtml = specialEntry.rows.map((r, rowIdx) => {
    const hasViol = r.staffId && (violatedStaff[r.staffId] || []).length > 0;
    const rawCode = r.staffId ? String((grid?.[r.staffId] || {})[dayObj.key] || '').trim().toUpperCase() : '';
    const effCode = rawCode === 'HE' ? 'HE' : 'E';
    const codeBadge = `<span class="ml-1.5 px-1 py-0.2 rounded bg-amber-500/25 border border-amber-400/55 text-amber-200 text-[9px] font-extrabold align-middle">${esc(effCode)}</span>`;
    const nameEl = r.staffId
      ? `<button type="button" data-staffid="${esc(r.staffId)}" class="esc-staff-cell text-left font-bold hover:text-sky-300 transition ${hasViol ? 'esc-name-violated' : 'text-slate-100'}" title="Clique para ver o horário do dia especial — ${esc(r.fullName)}">${esc(r.displayName)}</button>${codeBadge}`
      : `<button type="button" data-sp-daykey="${esc(dayObj.key)}" data-sp-idx="${rowIdx}" class="esc-special-unmatched-btn text-left font-bold text-slate-100 hover:text-amber-200 transition" title="Clique para ver o horário do dia especial — ${esc(r.fullName)}">${esc(r.displayName)}</button>${codeBadge}`;

    return `
      <tr class="hover:bg-slate-800/40 transition">
        <td class="py-1 px-2.5 text-left">${nameEl}</td>
        <td class="py-1 px-2 text-center font-mono font-bold text-emerald-300 tabular-nums">${esc(r.entradaFmt)}</td>
        ${isTele ? `
          <td class="py-1 px-2 text-center font-mono text-sky-200/90 tabular-nums">${esc(r.intsFmt[0] || '—')}</td>
          <td class="py-1 px-2 text-center font-mono text-sky-200/90 tabular-nums">${esc(r.intsFmt[1] || '—')}</td>
          <td class="py-1 px-2 text-center font-mono text-sky-200/90 tabular-nums">${esc(r.intsFmt[2] || '—')}</td>
        ` : `
          <td class="py-1 px-2 text-center font-mono text-sky-200/90 tabular-nums">${esc(r.intervaloFmt)}</td>
        `}
        <td class="py-1 px-2 text-center font-mono font-bold text-amber-300 tabular-nums">${esc(r.saidaFmt)}</td>
      </tr>
    `;
  }).join('');

  return `
    <div class="rounded-xl border border-amber-500/50 bg-slate-900/95 p-2.5 space-y-2 text-xs shadow-lg" style="background-image: linear-gradient(180deg, rgba(245,158,11,0.09) 0%, rgba(7,16,34,0) 45%);">
      <div class="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-amber-500/25">
        <div class="flex flex-wrap items-center gap-2 min-w-0">
          <span class="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 font-extrabold text-[10px] uppercase tracking-wide shrink-0">
            ★ ${esc(specialEntry.title)} • ${esc(dayObj.d)}/${esc(dayObj.m)}
          </span>
          ${hiddenTag}
          <span class="text-[11px] text-slate-300">
            <strong class="text-amber-300">${specialEntry.rows.length}</strong> escalados •
            <strong class="text-rose-300">${offPeople.length}</strong> folga/férias
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-1.5 shrink-0">
          ${hasTodayInMonth && !isTodaySelected ? `
            <button type="button" id="esc-jump-today-btn"
              class="px-2 py-0.5 rounded bg-sky-600/80 hover:bg-sky-500 text-[10px] font-bold text-white transition">
              Voltar p/ Hoje
            </button>` : ''}
          <button type="button" id="esc-open-special-tab-btn"
            class="px-2.5 py-0.5 rounded-md bg-amber-600 hover:bg-amber-500 text-[10px] font-bold text-white transition"
            title="Abrir aba Escalas Especiais para visualizar ou imprimir o documento oficial (RH)">
            🖨️ Escala Especial (PDF)
          </button>
        </div>
      </div>

      ${specialEntry.description ? `
        <p class="text-[11px] text-slate-300 leading-snug px-1">
          <strong class="text-amber-300">Aviso:</strong> ${esc(specialEntry.description)}
        </p>` : ''}

      <!-- Modelo E em 1 Coluna Slim -->
      <div class="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950/70">
        <table class="w-full border-collapse text-[11px]">
          <thead>
            <tr class="bg-slate-900/90 border-b border-slate-800 text-[10px] uppercase text-slate-400">
              <th class="py-1.5 px-2.5 text-left font-bold">Colaborador</th>
              <th class="py-1.5 px-2 text-center font-bold text-emerald-300">Ent.</th>
              ${isTele ? `
                <th class="py-1.5 px-2 text-center font-bold text-sky-300">1º Int.</th>
                <th class="py-1.5 px-2 text-center font-bold text-sky-300">2º Int.</th>
                <th class="py-1.5 px-2 text-center font-bold text-sky-300">3º Int.</th>
              ` : `
                <th class="py-1.5 px-2 text-center font-bold text-sky-300">Intervalo</th>
              `}
              <th class="py-1.5 px-2 text-center font-bold text-amber-300">Saída</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/70">
            ${rowsHtml}
          </tbody>
        </table>
      </div>

      ${offPeople.length ? `
        <div class="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px]">
          <span class="text-[10px] font-bold uppercase text-slate-400">Folga / Férias (${esc(dayObj.d)}/${esc(dayObj.m)}):</span>
          ${offPeople.map(o => {
            const isFer = o.code === 'FER';
            const badge = isFer ? 'FR' : (o.code === 'FE' ? 'FE' : 'F');
            const badgeCls = isFer
              ? 'bg-purple-500/25 text-purple-200 border-purple-500/40'
              : (o.code === 'FE'
                ? 'bg-blue-500/20 text-blue-300 border-blue-500/35'
                : 'bg-rose-500/20 text-rose-300 border-rose-500/35');
            return `
              <button type="button" data-staffid="${esc(o.id)}"
                class="esc-staff-cell inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-800 bg-slate-950/70 hover:bg-slate-800 text-[11px] transition"
                title="${esc(o.name)}">
                <span class="text-slate-300">${esc(formatFirstLastName(o.name))}</span>
                <span class="px-1 rounded border text-[9px] font-extrabold ${badgeCls}">${esc(badge)}</span>
              </button>`;
          }).join('')}
        </div>` : ''}
    </div>
  `;
}
