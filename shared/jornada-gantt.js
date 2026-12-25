import { esc, norm } from './utils.js';
import { formatFirstLastName } from './escala-slim-ui.js';

export const DAY_MINUTES = 24 * 60;

/**
 * Converte horário "HH:MM" ou "HH:MM:SS" em minutos desde 00:00 (0..1440).
 */
export function parseTimeToMin(val) {
  const m = String(val || '').trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!m) return null;
  const hh = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  if (hh === 24 && mm === 0) return DAY_MINUTES;
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

export function formatMinToHHMM(min) {
  if (min == null || Number.isNaN(min)) return '—';
  const normMin = ((Math.round(min) % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  const hh = Math.floor(normMin / 60);
  const mm = normMin % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function formatDurationLabel(mins) {
  const m = Math.max(0, Math.round(mins || 0));
  if (!m) return '0min';
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h && r) return `${h}h${String(r).padStart(2, '0')}`;
  if (h) return `${h}h`;
  return `${r}min`;
}

/**
 * Extrai todos os intervalos/pausas de texto livre, suportando:
 * - "Almoço: 11:00–12:00"
 * - "1º: 09:00–09:10 | 2º: 11:00–11:20 | 3º: 12:50–13:00"
 * - "1º: 07:30–07:40 ou 08:10–08:20 | 2º: 10:20–10:40 | 3º: 11:50–12:00"
 */
export function parseIntervalSegments(intervalText) {
  const raw = String(intervalText || '').trim();
  if (!raw) return [];

  const parts = raw.split(/\s*\|\s*/).filter(Boolean);
  const out = [];

  parts.forEach((part, partIdx) => {
    const labelMatch = part.match(/^([^:]+):(.*)$/);
    const rawLabel = labelMatch ? labelMatch[1].trim() : '';
    const body = labelMatch ? labelMatch[2].trim() : part.trim();
    const isAlmoco = norm(rawLabel).includes('almoc') || norm(part).includes('almoc');

    // Suporta opções alternativas separadas por " ou "
    const alternatives = body.split(/\s+ou\s+/i).map(s => s.trim()).filter(Boolean);
    alternatives.forEach((altStr, altIdx) => {
      const rangeRegex = /(\d{1,2}:\d{2})(?::\d{2})?\s*(?:–|—|-|às|as|\/)\s*(\d{1,2}:\d{2})(?::\d{2})?/gi;
      let match;
      let foundInAlt = false;
      while ((match = rangeRegex.exec(altStr)) !== null) {
        const startMin = parseTimeToMin(match[1]);
        let endMin = parseTimeToMin(match[2]);
        if (startMin === null || endMin === null) continue;
        if (endMin <= startMin) endMin = Math.min(DAY_MINUTES, startMin + 15);
        const duration = endMin - startMin;
        const kind = (isAlmoco || duration >= 45) ? 'almoco' : 'pausa';
        const baseLabel = rawLabel || (kind === 'almoco' ? 'Almoço' : `${partIdx + 1}º Int.`);
        out.push({
          label: altIdx > 0 ? `${baseLabel} (opção)` : baseLabel,
          shortLabel: kind === 'almoco' ? 'Almoço' : (rawLabel || `${partIdx + 1}º`),
          kind,
          optional: altIdx > 0,
          startMin,
          endMin,
          duration,
          startStr: formatMinToHHMM(startMin),
          endStr: formatMinToHHMM(endMin)
        });
        foundInAlt = true;
      }
      if (!foundInAlt && altIdx === 0) {
        // Caso tenha apenas horário único (ex.: "12:00"), ignora silenciosamente sem quebrar
      }
    });
  });

  return out.sort((a, b) => a.startMin - b.startMin);
}

/**
 * Gera os segmentos de trabalho (descontando os intervalos principais) + metadados
 * para renderização em Timeline Gantt 24h.
 */
export function buildJornadaTimelineItem(row, nowMin = null) {
  const startMin = parseTimeToMin(row?.entrada);
  const rawEndMin = parseTimeToMin(row?.saida);
  const intervals = parseIntervalSegments(row?.intervalo);

  const workSpans = [];
  let crossesMidnight = false;
  if (startMin !== null && rawEndMin !== null) {
    if (rawEndMin > startMin) {
      workSpans.push({ startMin, endMin: rawEndMin });
    } else if (rawEndMin < startMin) {
      crossesMidnight = true;
      workSpans.push({ startMin, endMin: DAY_MINUTES });
      if (rawEndMin > 0) workSpans.push({ startMin: 0, endMin: rawEndMin });
    }
  }

  const totalSpanMin = workSpans.reduce((acc, s) => acc + (s.endMin - s.startMin), 0);
  const primaryBreakMin = intervals
    .filter(b => !b.optional)
    .reduce((acc, b) => acc + b.duration, 0);
  const netWorkMin = Math.max(0, totalSpanMin - primaryBreakMin);

  // Status ao vivo no minuto atual (nowMin)
  let liveStatus = 'off'; // 'working' | 'break' | 'off'
  let activeBreak = null;
  if (nowMin !== null && workSpans.length) {
    const inWork = workSpans.some(s => nowMin >= s.startMin && nowMin < s.endMin);
    if (inWork) {
      activeBreak = intervals.find(b => !b.optional && nowMin >= b.startMin && nowMin < b.endMin) || null;
      liveStatus = activeBreak ? 'break' : 'working';
    }
  }

  const sortMin = startMin !== null ? startMin : 9999;

  return {
    row,
    shortName: formatFirstLastName(row?.name || ''),
    startMin,
    endMin: rawEndMin,
    crossesMidnight,
    workSpans,
    intervals,
    totalSpanMin,
    primaryBreakMin,
    netWorkMin,
    liveStatus,
    activeBreak,
    sortMin
  };
}

/**
 * Calcula quantos colaboradores estão ativos (e em intervalo) em cada hora (0..23).
 */
export function computeHourlyCoverage(items) {
  const hours = [];
  for (let h = 0; h < 24; h++) {
    const hStart = h * 60;
    const hEnd = (h + 1) * 60;
    const mid = hStart + 30;
    let working = 0;
    let onBreak = 0;
    let totalInShift = 0;

    items.forEach(item => {
      const overlapsShift = item.workSpans.some(s => s.startMin < hEnd && s.endMin > hStart);
      if (!overlapsShift) return;
      totalInShift++;
      const inMidBreak = item.intervals.some(b => !b.optional && mid >= b.startMin && mid < b.endMin);
      const coversEntireHourBreak = item.intervals.some(b => !b.optional && b.startMin <= hStart && b.endMin >= hEnd);
      if (coversEntireHourBreak || inMidBreak) {
        onBreak++;
      } else {
        working++;
      }
    });

    hours.push({ hour: h, working, onBreak, totalInShift });
  }
  return hours;
}

export function getFuncaoPalette(funcao) {
  const f = norm(funcao);
  if (f.includes('helpdesk')) {
    return {
      barCls: 'bg-sky-500/80 border-sky-300/70 text-sky-50',
      badgeCls: 'bg-sky-500/20 border-sky-500/40 text-sky-300',
      accentText: 'text-sky-300'
    };
  }
  if (f.includes('ligac') || f.includes('tele')) {
    return {
      barCls: 'bg-emerald-500/75 border-emerald-300/70 text-emerald-50',
      badgeCls: 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300',
      accentText: 'text-emerald-300'
    };
  }
  if (f.includes('lider')) {
    return {
      barCls: 'bg-violet-500/80 border-violet-300/70 text-violet-50',
      badgeCls: 'bg-violet-500/20 border-violet-500/40 text-violet-300',
      accentText: 'text-violet-300'
    };
  }
  if (f.includes('superv')) {
    return {
      barCls: 'bg-cyan-500/80 border-cyan-300/70 text-cyan-50',
      badgeCls: 'bg-cyan-500/20 border-cyan-500/40 text-cyan-300',
      accentText: 'text-cyan-300'
    };
  }
  return {
    barCls: 'bg-blue-500/75 border-blue-300/70 text-blue-50',
    badgeCls: 'bg-slate-800 border-slate-700 text-slate-300',
    accentText: 'text-blue-300'
  };
}

function getStatusMeta(liveStatus, activeBreak) {
  if (liveStatus === 'working') {
    return {
      dotCls: 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.85)]',
      label: 'Em atendimento agora',
      pillCls: 'bg-emerald-500/20 border-emerald-500/45 text-emerald-200'
    };
  }
  if (liveStatus === 'break') {
    return {
      dotCls: 'bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.85)]',
      label: activeBreak ? `Em ${activeBreak.shortLabel} (${activeBreak.startStr}–${activeBreak.endStr})` : 'Em intervalo agora',
      pillCls: 'bg-amber-500/20 border-amber-500/45 text-amber-200'
    };
  }
  return {
    dotCls: 'bg-slate-600',
    label: 'Fora do expediente',
    pillCls: 'bg-slate-800/80 border-slate-700 text-slate-400'
  };
}

function pct(min) {
  return ((Math.max(0, Math.min(DAY_MINUTES, min)) / DAY_MINUTES) * 100).toFixed(4);
}

function renderGanttTrackInner(item, nowMin, compact = false) {
  const pal = getFuncaoPalette(item.row.funcao);
  const workHtml = item.workSpans.map(s => {
    const left = pct(s.startMin);
    const width = pct(s.endMin - s.startMin);
    const hasSpace = !compact && (s.endMin - s.startMin) >= 180;
    const nearStartBreak = item.intervals.some(b => b.startMin < s.startMin + 55 && b.endMin > s.startMin);
    const nearEndBreak = item.intervals.some(b => b.endMin > s.endMin - 55 && b.startMin < s.endMin);
    const showStartLbl = hasSpace && !nearStartBreak;
    const showEndLbl = hasSpace && !nearEndBreak;
    const tip = `${item.row.name} • Expediente: ${formatMinToHHMM(s.startMin)}–${formatMinToHHMM(s.endMin)} (${formatDurationLabel(item.netWorkMin)} líq.)`;
    return `
      <div class="absolute top-1/2 -translate-y-1/2 ${compact ? 'h-5' : 'h-6'} rounded-md border ${pal.barCls} shadow-sm flex items-center justify-between px-1.5 overflow-hidden"
        style="left:${left}%;width:${width}%;" title="${esc(tip)}">
        <span class="text-[9px] font-mono font-extrabold text-white/95 drop-shadow-sm select-none">${showStartLbl ? esc(formatMinToHHMM(s.startMin)) : ''}</span>
        <span class="text-[9px] font-mono font-extrabold text-white/95 drop-shadow-sm select-none">${showEndLbl ? esc(formatMinToHHMM(s.endMin)) : ''}</span>
      </div>`;
  }).join('');

  const breaksHtml = item.intervals.map(b => {
    const left = pct(b.startMin);
    const rawWidthPct = ((b.endMin - b.startMin) / DAY_MINUTES) * 100;
    const widthStr = rawWidthPct.toFixed(4);
    const isAlmoco = b.kind === 'almoco';
    const cls = b.optional
      ? 'bg-amber-400/35 border border-dashed border-amber-200 text-amber-100'
      : (isAlmoco
        ? 'bg-amber-400/95 border border-amber-950/60 text-slate-950 font-extrabold shadow-sm'
        : 'bg-rose-400/95 border border-rose-950/70 text-slate-950 font-extrabold shadow-sm');
    const showInnerLbl = !compact && isAlmoco && b.duration >= 55;
    const tip = `${item.row.name} • ${b.label}: ${b.startStr}–${b.endStr} (${formatDurationLabel(b.duration)})${b.optional ? ' — Horário alternativo' : ''}`;
    return `
      <div class="absolute top-1/2 -translate-y-1/2 ${compact ? 'h-5' : 'h-6'} rounded-[4px] ${cls} flex items-center justify-center overflow-hidden z-[2]"
        style="left:${left}%;width:${widthStr}%;min-width:${compact ? '5px' : '7px'};" title="${esc(tip)}">
        ${showInnerLbl ? `<span class="text-[8.5px] font-mono leading-none px-0.5 truncate select-none">${esc(b.startStr.slice(0, 2))}h</span>` : ''}
      </div>`;
  }).join('');

  const nowNeedle = nowMin !== null
    ? `<div class="absolute top-0 bottom-0 w-[1.5px] bg-rose-400/90 z-[3] pointer-events-none" style="left:${pct(nowMin)}%;"></div>`
    : '';

  return `${workHtml}${breaksHtml}${nowNeedle}`;
}

/**
 * Renderiza o bloco completo do Timeline Gantt (Desktop 24h + Cards Mobile + Resumo ao vivo).
 */
export function renderJornadaGanttView({ items, nowMin, nowLabel, liveFilter = 'all' }) {
  const workingNow = items.filter(i => i.liveStatus === 'working').length;
  const breakNow = items.filter(i => i.liveStatus === 'break').length;
  const offNow = items.filter(i => i.liveStatus === 'off').length;

  const visibleItems = liveFilter === 'all'
    ? items
    : items.filter(i => i.liveStatus === liveFilter);

  const coverage = computeHourlyCoverage(visibleItems);
  const maxCov = Math.max(1, ...coverage.map(c => c.working));
  const nowHour = nowMin !== null ? Math.floor(nowMin / 60) : -1;

  // Grade de fundo vertical 24h (linhas de hora em hora)
  const gridLinesBg = Array.from({ length: 24 }, (_, h) => {
    const isMajor = h % 3 === 0;
    const isCurrentH = h === nowHour;
    return `<div class="h-full border-l ${isMajor ? 'border-slate-700/70' : 'border-slate-800/55'} ${isCurrentH ? 'bg-sky-500/[0.06]' : ''}" style="width:${(100 / 24).toFixed(4)}%;"></div>`;
  }).join('');

  const hoursHeader = Array.from({ length: 24 }, (_, h) => {
    const isCurrentH = h === nowHour;
    const isMajor = h % 2 === 0;
    return `
      <div class="text-center border-l ${h % 3 === 0 ? 'border-slate-700/80' : 'border-slate-800/60'} py-1.5 select-none ${
        isCurrentH ? 'bg-rose-500/20 text-rose-200 font-extrabold' : (isMajor ? 'text-slate-300 font-bold' : 'text-slate-500')
      } text-[9.5px] font-mono tabular-nums" style="width:${(100 / 24).toFixed(4)}%;">
        ${String(h).padStart(2, '0')}h
      </div>`;
  }).join('');

  const desktopRowsHtml = visibleItems.length ? visibleItems.map(item => {
    const pal = getFuncaoPalette(item.row.funcao);
    const st = getStatusMeta(item.liveStatus, item.activeBreak);
    return `
      <div data-jt-id="${esc(item.row.id)}" class="jt-row-open group flex items-stretch border-b border-slate-800/75 hover:bg-slate-800/40 transition cursor-pointer">
        <!-- Coluna esquerda fixa -->
        <div class="w-56 lg:w-64 shrink-0 px-3 py-1.5 border-r border-slate-800 bg-slate-900/95 group-hover:bg-slate-800/60 flex items-center justify-between gap-2 transition">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="w-2 h-2 rounded-full shrink-0 ${st.dotCls}" title="${esc(st.label)}"></span>
              <span class="font-bold text-slate-100 text-[11.5px] truncate group-hover:text-sky-300 transition" title="${esc(item.row.name)}">${esc(item.shortName)}</span>
            </div>
            <div class="flex items-center gap-1.5 mt-0.5 text-[10px] text-slate-400">
              ${item.row.funcao ? `<span class="px-1.5 py-0.2 rounded border text-[9px] font-bold ${pal.badgeCls}">${esc(item.row.funcao)}</span>` : ''}
              <span class="font-mono tabular-nums text-slate-300">${esc(item.row.entrada || '—')}–${esc(item.row.saida || '—')}</span>
            </div>
          </div>
          <span class="text-[9.5px] text-slate-500 group-hover:text-slate-300 font-mono shrink-0" title="Carga líquida">${esc(formatDurationLabel(item.netWorkMin))}</span>
        </div>

        <!-- Faixa Timeline 24h -->
        <div class="relative flex-1 min-h-[42px] overflow-hidden">
          <div class="absolute inset-0 flex pointer-events-none">${gridLinesBg}</div>
          ${renderGanttTrackInner(item, nowMin, false)}
        </div>
      </div>`;
  }).join('') : `
    <div class="py-8 text-center text-xs text-slate-500">
      Nenhum colaborador encontrado para este filtro.
    </div>`;

  // Rodapé de Cobertura por Hora
  const covCellsHtml = coverage.map(c => {
    const isCurrentH = c.hour === nowHour;
    const ratio = c.working / maxCov;
    const tone = c.working === 0
      ? 'text-slate-600'
      : (ratio >= 0.65 ? 'text-emerald-300 font-extrabold' : (ratio >= 0.35 ? 'text-sky-300 font-bold' : 'text-amber-300 font-bold'));
    const tip = `${String(c.hour).padStart(2, '0')}h–${String((c.hour + 1) % 24).padStart(2, '0')}h: ${c.working} em atendimento${c.onBreak ? ` • ${c.onBreak} em intervalo/almoço` : ''}`;
    return `
      <div class="text-center border-l ${c.hour % 3 === 0 ? 'border-slate-700/80' : 'border-slate-800/60'} py-1.5 text-[10px] font-mono tabular-nums ${isCurrentH ? 'bg-rose-500/15' : ''} ${tone}"
        style="width:${(100 / 24).toFixed(4)}%;" title="${esc(tip)}">
        ${c.working}${c.onBreak ? `<span class="block text-[8px] text-amber-400/90 leading-none">-${c.onBreak}</span>` : ''}
      </div>`;
  }).join('');

  // Cards responsivos para celular (< md)
  const mobileCardsHtml = visibleItems.length ? visibleItems.map(item => {
    const pal = getFuncaoPalette(item.row.funcao);
    const st = getStatusMeta(item.liveStatus, item.activeBreak);
    return `
      <button type="button" data-jt-id="${esc(item.row.id)}"
        class="jt-row-open w-full text-left rounded-xl border border-slate-800 bg-slate-950/75 hover:border-sky-500/50 p-3 space-y-2 transition">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5">
              <span class="w-2 h-2 rounded-full shrink-0 ${st.dotCls}"></span>
              <p class="text-xs font-bold text-white truncate">${esc(item.shortName)}</p>
            </div>
            <div class="flex flex-wrap items-center gap-1.5 mt-1">
              ${item.row.funcao ? `<span class="px-1.5 py-0.2 rounded border text-[9px] font-bold ${pal.badgeCls}">${esc(item.row.funcao)}</span>` : ''}
              ${item.row.turno ? `<span class="px-1.5 py-0.2 rounded bg-slate-900 border border-slate-700 text-[9px] text-slate-300 font-semibold">${esc(item.row.turno)}</span>` : ''}
            </div>
          </div>
          <div class="text-right shrink-0">
            <p class="text-xs font-mono font-extrabold text-emerald-300 tabular-nums">
              ${esc(item.row.entrada || '—')} <span class="text-slate-500">→</span> <span class="text-amber-300">${esc(item.row.saida || '—')}</span>
            </p>
            <p class="text-[9.5px] text-slate-400 font-mono">${esc(formatDurationLabel(item.netWorkMin))} líq.</p>
          </div>
        </div>

        <!-- Mini Timeline 24h -->
        <div class="space-y-1">
          <div class="relative h-6 rounded-md bg-slate-900 border border-slate-800 overflow-hidden">
            <div class="absolute inset-0 flex pointer-events-none">
              <div class="w-1/4 h-full border-r border-slate-800/70"></div>
              <div class="w-1/4 h-full border-r border-slate-800/70"></div>
              <div class="w-1/4 h-full border-r border-slate-800/70"></div>
              <div class="w-1/4 h-full"></div>
            </div>
            ${renderGanttTrackInner(item, nowMin, true)}
          </div>
          <div class="flex justify-between text-[8.5px] font-mono text-slate-500 px-0.5">
            <span>00h</span><span>06h</span><span>12h</span><span>18h</span><span>24h</span>
          </div>
        </div>

        <!-- Chips de Intervalo -->
        ${item.intervals.length ? `
          <div class="flex flex-wrap gap-1 pt-0.5">
            ${item.intervals.map(b => `
              <span class="px-1.5 py-0.5 rounded text-[9.5px] font-mono border ${
                b.optional
                  ? 'border-dashed border-amber-400/60 bg-amber-950/30 text-amber-200'
                  : (b.kind === 'almoco'
                    ? 'border-amber-500/45 bg-amber-500/15 text-amber-200 font-bold'
                    : 'border-rose-500/40 bg-rose-500/15 text-rose-200 font-semibold')
              }">
                ${esc(b.shortLabel)}: ${esc(b.startStr)}–${esc(b.endStr)}
              </span>`).join('')}
          </div>` : (item.row.intervalo ? `<p class="text-[10px] text-slate-400">${esc(item.row.intervalo)}</p>` : '')}
      </button>`;
  }).join('') : `
    <div class="py-6 text-center text-xs text-slate-500">Nenhum colaborador encontrado para este filtro.</div>`;

  const filterPill = (key, label, count, activeCls) => {
    const isAct = liveFilter === key;
    return `
      <button type="button" data-live-filter="${key}"
        class="jt-live-filter-btn px-2.5 py-1 rounded-lg border text-[11px] font-bold transition ${
          isAct ? activeCls : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:bg-slate-800'
        }">
        ${label} <span class="font-mono">(${count})</span>
      </button>`;
  };

  return `
    <!-- Faixa Ao Vivo + Legenda -->
    <div class="px-3.5 py-2.5 bg-slate-950/70 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-1.5">
        <span class="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/45 text-rose-200 text-[10px] font-mono font-extrabold">
          ● AGORA ${esc(nowLabel)}
        </span>
        ${filterPill('all', 'Todos', items.length, 'border-sky-500 bg-sky-600/25 text-white')}
        ${filterPill('working', '🟢 Ativos', workingNow, 'border-emerald-500 bg-emerald-600/25 text-emerald-100')}
        ${filterPill('break', '☕ Intervalo', breakNow, 'border-amber-500 bg-amber-600/25 text-amber-100')}
        ${filterPill('off', '⚫ Fora', offNow, 'border-slate-600 bg-slate-800 text-slate-100')}
      </div>

      <div class="flex flex-wrap items-center gap-2.5 text-[10px] text-slate-300">
        <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm bg-sky-500/80 border border-sky-300/60"></span>Helpdesk</span>
        <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm bg-emerald-500/75 border border-emerald-300/60"></span>Ligação</span>
        <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm bg-violet-500/80 border border-violet-300/60"></span>Liderança</span>
        <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm bg-amber-400"></span>Almoço</span>
        <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm bg-rose-400"></span>Pausa (10/20m)</span>
        <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm border border-dashed border-amber-300 bg-amber-400/30"></span>Opção</span>
      </div>
    </div>

    <!-- Gantt Desktop (md+) -->
    <div class="hidden md:block overflow-x-auto">
      <div class="min-w-[920px]">
        <!-- Cabeçalho 24h -->
        <div class="flex items-stretch bg-slate-950/90 border-b border-slate-800">
          <div class="w-56 lg:w-64 shrink-0 px-3 py-1.5 border-r border-slate-800 text-[10px] font-extrabold uppercase text-slate-400 flex items-center justify-between">
            <span>Colaborador / Horário</span>
            <span>Líq.</span>
          </div>
          <div class="relative flex-1 flex">
            ${hoursHeader}
            ${nowMin !== null ? `<div class="absolute top-0 bottom-0 w-[1.5px] bg-rose-400 z-[4] pointer-events-none" style="left:${pct(nowMin)}%;"></div>` : ''}
          </div>
        </div>

        <!-- Linhas dos colaboradores -->
        <div>${desktopRowsHtml}</div>

        <!-- Rodapé Cobertura por Hora -->
        <div class="flex items-stretch bg-slate-950/95 border-t-2 border-slate-700">
          <div class="w-56 lg:w-64 shrink-0 px-3 py-1.5 border-r border-slate-800 flex flex-col justify-center">
            <span class="text-[10px] font-extrabold uppercase text-emerald-300">Cobertura / hora</span>
            <span class="text-[9px] text-slate-500">Ativos (- em intervalo)</span>
          </div>
          <div class="relative flex-1 flex">
            ${covCellsHtml}
            ${nowMin !== null ? `<div class="absolute top-0 bottom-0 w-[1.5px] bg-rose-400/80 z-[4] pointer-events-none" style="left:${pct(nowMin)}%;"></div>` : ''}
          </div>
        </div>
      </div>
    </div>

    <!-- Cards Mobile (< md) -->
    <div class="md:hidden p-2.5 space-y-2">
      ${mobileCardsHtml}
    </div>
  `;
}

/**
 * Renderiza o conteúdo do modal detalhado do colaborador com mini-Gantt ampliado no turno dele.
 */
export function renderJornadaDetailModalBody(item, nowMin) {
  const pal = getFuncaoPalette(item.row.funcao);
  const st = getStatusMeta(item.liveStatus, item.activeBreak);

  // Zoom no turno do colaborador (da entrada até a saída) para deixar pausas de 10min super visíveis
  let zoomBarHtml = '';
  if (item.startMin !== null && item.endMin !== null && item.endMin > item.startMin) {
    const span = item.endMin - item.startMin;
    const zPct = (m) => (((m - item.startMin) / span) * 100).toFixed(3);
    const zW = (d) => ((d / span) * 100).toFixed(3);

    const zBreaks = item.intervals
      .filter(b => b.endMin > item.startMin && b.startMin < item.endMin)
      .map(b => {
        const s = Math.max(item.startMin, b.startMin);
        const e = Math.min(item.endMin, b.endMin);
        const isAlmoco = b.kind === 'almoco';
        const cls = b.optional
          ? 'bg-amber-400/40 border border-dashed border-amber-200 text-amber-100'
          : (isAlmoco
            ? 'bg-amber-400 border border-amber-950/60 text-slate-950 font-extrabold'
            : 'bg-rose-400 border border-rose-950/60 text-slate-950 font-extrabold');
        return `
          <div class="absolute inset-y-0.5 rounded ${cls} flex items-center justify-center overflow-hidden px-0.5"
            style="left:${zPct(s)}%;width:${zW(e - s)}%;min-width:14px;"
            title="${esc(`${b.label}: ${b.startStr}–${b.endStr} (${formatDurationLabel(b.duration)})`)}">
            <span class="text-[8.5px] font-mono leading-none truncate">${esc(b.shortLabel)}</span>
          </div>`;
      }).join('');

    const showNowInZoom = nowMin !== null && nowMin >= item.startMin && nowMin <= item.endMin;

    zoomBarHtml = `
      <div class="space-y-1.5">
        <div class="flex items-center justify-between text-[10px] text-slate-400 font-semibold">
          <span>Linha do tempo ampliada do turno</span>
          <span class="font-mono text-slate-300">${esc(formatDurationLabel(item.netWorkMin))} trabalhadas • ${esc(formatDurationLabel(item.primaryBreakMin))} pausa</span>
        </div>
        <div class="relative h-9 rounded-lg border ${pal.barCls} overflow-hidden shadow-inner">
          ${zBreaks}
          ${showNowInZoom ? `<div class="absolute top-0 bottom-0 w-0.5 bg-rose-300 shadow-[0_0_6px_#fb7185] z-[4]" style="left:${zPct(nowMin)}%;"></div>` : ''}
        </div>
        <div class="flex items-center justify-between text-[10px] font-mono">
          <span class="text-emerald-300 font-bold">Ent. ${esc(item.row.entrada)}</span>
          <span class="text-amber-300 font-bold">Saí. ${esc(item.row.saida)}</span>
        </div>
      </div>`;
  }

  return `
    <div class="rounded-xl border border-slate-800 bg-slate-950/85 p-3.5 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-1.5">
          ${item.row.funcao ? `<span class="px-2 py-0.5 rounded border text-[10px] font-bold ${pal.badgeCls}">${esc(item.row.funcao)}</span>` : ''}
          ${item.row.turno ? `<span class="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-200">${esc(item.row.turno)}</span>` : ''}
        </div>
        <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[10px] font-bold ${st.pillCls}">
          <span class="w-1.5 h-1.5 rounded-full ${st.dotCls}"></span>
          ${esc(st.label)}
        </span>
      </div>

      <div>
        <p class="text-base font-extrabold text-white">${esc(item.row.name)}</p>
      </div>

      <div class="grid grid-cols-3 gap-2">
        <div class="rounded-lg border border-emerald-500/35 bg-emerald-950/25 p-2.5 text-center">
          <p class="text-[9px] uppercase font-bold text-emerald-300/80">Entrada</p>
          <p class="text-base font-mono font-extrabold text-emerald-300 tabular-nums mt-0.5">${esc(item.row.entrada || '—')}</p>
        </div>
        <div class="rounded-lg border border-sky-500/30 bg-sky-950/25 p-2.5 text-center">
          <p class="text-[9px] uppercase font-bold text-sky-300/80">Carga Líq.</p>
          <p class="text-base font-mono font-extrabold text-sky-200 tabular-nums mt-0.5">${esc(formatDurationLabel(item.netWorkMin))}</p>
        </div>
        <div class="rounded-lg border border-amber-500/40 bg-amber-950/25 p-2.5 text-center">
          <p class="text-[9px] uppercase font-bold text-amber-300/80">Saída</p>
          <p class="text-base font-mono font-extrabold text-amber-300 tabular-nums mt-0.5">${esc(item.row.saida || '—')}</p>
        </div>
      </div>

      ${zoomBarHtml}

      <div class="space-y-1.5 pt-1">
        <p class="text-[10px] uppercase font-extrabold text-slate-400 tracking-wide">Intervalos / Pausas</p>
        ${item.intervals.length ? `
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            ${item.intervals.map(b => `
              <div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border ${
                b.optional
                  ? 'border-dashed border-amber-400/55 bg-amber-950/25 text-amber-100'
                  : (b.kind === 'almoco'
                    ? 'border-amber-500/45 bg-amber-500/15 text-amber-100'
                    : 'border-rose-500/40 bg-rose-500/15 text-rose-100')
              }">
                <span class="text-[11px] font-bold">${esc(b.label)}</span>
                <span class="text-[11px] font-mono font-extrabold tabular-nums">${esc(b.startStr)}–${esc(b.endStr)} <span class="text-[9.5px] opacity-75">(${esc(formatDurationLabel(b.duration))})</span></span>
              </div>`).join('')}
          </div>` : `
          <p class="text-xs text-slate-400">${esc(item.row.intervalo || 'Sem intervalos cadastrados.')}</p>`}
      </div>
    </div>
  `;
}
