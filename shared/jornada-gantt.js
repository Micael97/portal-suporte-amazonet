import { esc, norm } from './utils.js';
import {
  SECTORS,
  SHIFT_HOURS,
  CODE_LABELS,
  buildMonthCfg,
  gridUsesExplicitE,
  gridHasAnyData
} from './escala-data.js';
import {
  formatFirstLastName,
  isOffCode,
  matchSpecialRowToStaff,
  buildMonthSpecialIndex,
  formatISODateBR
} from './escala-slim-ui.js';

export const DAY_MINUTES = 24 * 60;
export const LINKED_SCHEDULE_SECTORS = ['helpdesk', 'teleoperadores', 'lideranca'];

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

function parseShiftStartEnd(turnoKey, dayNum = 15) {
  const raw = SHIFT_HOURS[turnoKey] || '';
  if (!raw) return { entrada: '', saida: '' };
  // Caso especial "12:36–22:00 (até 14/12) / 09:00–18:24 (15/12+)"
  if (raw.includes('/')) {
    const parts = raw.split('/');
    const target = dayNum <= 14 ? parts[0] : (parts[1] || parts[0]);
    const m = target.match(/(\d{2}:\d{2})\s*(?:–|-|às)\s*(\d{2}:\d{2})/);
    if (m) return { entrada: m[1], saida: m[2] };
  }
  const m = raw.match(/(\d{2}:\d{2})\s*(?:–|-|às)\s*(\d{2}:\d{2})/);
  return m ? { entrada: m[1], saida: m[2] } : { entrada: '', saida: '' };
}

function mapShiftKeyToTurnoLabel(turnoKey) {
  const k = String(turnoKey || '').trim();
  if (k === 'M' || k === 'M1' || k === 'M2') return 'Manhã';
  if (k === 'Inter') return 'Inter';
  if (k === 'Inter1' || k === 'Inter2' || k === 'N1') return 'Tarde';
  if (k === 'N' || k === 'N→Inter') return 'Noite';
  if (k === 'Madrugada') return 'Madrugada';
  if (k === 'Comercial') return 'Comercial';
  return k || '—';
}

function inferPreferredSectors(funcao) {
  const f = norm(funcao);
  if (f.includes('helpdesk')) return ['helpdesk'];
  if (f.includes('ligac') || f.includes('tele')) return ['teleoperadores'];
  if (f.includes('lider') || f.includes('superv')) return ['lideranca'];
  return ['helpdesk', 'teleoperadores', 'lideranca'];
}

function formatSpecialRowIntervalText(spRow, isTele) {
  if (!spRow) return '';
  if (isTele) {
    const parts = [];
    (spRow.intsFmt || []).forEach((val, idx) => {
      if (val && val !== '—') {
        const startMin = parseTimeToMin(val);
        if (startMin !== null) {
          const dur = idx === 1 ? 20 : 10;
          parts.push(`${idx + 1}º: ${formatMinToHHMM(startMin)}–${formatMinToHHMM(startMin + dur)}`);
        }
      }
    });
    return parts.join(' | ');
  }
  const rawInt = String(spRow.intervaloFmt || '').trim();
  if (!rawInt || rawInt === '—') return '';
  // Ex.: "12:00 / 13:00" -> "Almoço: 12:00–13:00"
  const m = rawInt.match(/(\d{1,2}:\d{2})\s*(?:\/|–|-|às)\s*(\d{1,2}:\d{2})/);
  if (m) return `Almoço: ${m[1]}–${m[2]}`;
  return `Intervalo: ${rawInt}`;
}

/**
 * Vincula as linhas da Jornada de Trabalho às escalas reais de Helpdesk,
 * Teleoperadores (e Liderança) + Escalas Especiais para a data selecionada.
 * Também inclui automaticamente colaboradores da escala de Helpdesk/Teleoperadores
 * que ainda não estejam cadastrados na lista fixa da Jornada.
 */
export function resolveJornadaWithSchedules({
  rows = [],
  selectedDateISO,
  scheduleGrids = {},
  scheduleMeta = {},
  specialDocs = {},
  isLeader = false
}) {
  const m = String(selectedDateISO || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const monthKey = m ? `${m[1]}-${m[2]}` : '';
  const dayKey = m ? m[3] : '';
  const dayNum = m ? parseInt(m[3], 10) : 15;
  const monthCfg = monthKey ? buildMonthCfg(monthKey, true) : null;

  const specialBySector = {};
  const implicitEBySector = {};
  LINKED_SCHEDULE_SECTORS.forEach(secKey => {
    const grid = scheduleGrids?.[secKey] || {};
    implicitEBySector[secKey] = !gridUsesExplicitE(grid) && gridHasAnyData(grid);
    specialBySector[secKey] = monthCfg
      ? buildMonthSpecialIndex({
          specialDocs,
          sectorKey: secKey,
          monthCfg,
          isLeader,
          staffList: SECTORS[secKey]?.staff || []
        })
      : {};
  });

  const activeSpecialTitles = new Set();
  const matchedStaffKeys = new Set();

  function resolveForStaff(secKey, person) {
    const blocked = Boolean(scheduleMeta?.[secKey]?.maintenanceMode) && !isLeader;
    if (blocked || !dayKey) {
      return {
        linkedSector: secKey,
        linkedStaffId: person.id,
        scheduleCode: '',
        scheduleBlocked: blocked,
        isSpecial: false,
        offOnSpecial: false,
        specialTitle: '',
        specialDescription: '',
        specialRow: null,
        specialIsTele: false
      };
    }

    const grid = scheduleGrids?.[secKey] || {};
    const rawCell = String(grid?.[person.id]?.[dayKey] || '').trim().toUpperCase();
    const rawCode = rawCell || (implicitEBySector[secKey] ? 'E' : '');
    const spDay = specialBySector[secKey]?.[dayKey] || null;
    const spRow = spDay ? (spDay.byStaffId?.[person.id] || null) : null;

    if (spDay) activeSpecialTitles.add(spDay.title);

    if (spRow) {
      const specialCode = rawCode === 'HE' ? 'HE' : (rawCode && !isOffCode(rawCode) ? rawCode : 'E');
      return {
        linkedSector: secKey,
        linkedStaffId: person.id,
        scheduleCode: specialCode,
        scheduleBlocked: false,
        isSpecial: true,
        offOnSpecial: false,
        specialTitle: spDay.title,
        specialDescription: spDay.description || '',
        specialRow: spRow,
        specialIsTele: Boolean(spDay.isTele)
      };
    }

    if (spDay) {
      return {
        linkedSector: secKey,
        linkedStaffId: person.id,
        scheduleCode: isOffCode(rawCode) ? rawCode : 'F',
        scheduleBlocked: false,
        isSpecial: false,
        offOnSpecial: true,
        specialTitle: spDay.title,
        specialDescription: spDay.description || '',
        specialRow: null,
        specialIsTele: Boolean(spDay.isTele)
      };
    }

    return {
      linkedSector: secKey,
      linkedStaffId: person.id,
      scheduleCode: rawCode,
      scheduleBlocked: false,
      isSpecial: false,
      offOnSpecial: false,
      specialTitle: '',
      specialDescription: '',
      specialRow: null,
      specialIsTele: false
    };
  }

  const enrichedRows = rows.map(row => {
    const preferred = inferPreferredSectors(row.funcao);
    let matchedSec = null;
    let matchedPerson = null;
    for (const secKey of preferred) {
      const p = matchSpecialRowToStaff(row.name, SECTORS[secKey]?.staff || []);
      if (p) {
        matchedSec = secKey;
        matchedPerson = p;
        break;
      }
    }

    if (!matchedPerson || !matchedSec) {
      return {
        ...row,
        scheduleMeta: {
          linkedSector: null,
          linkedStaffId: null,
          scheduleCode: '',
          scheduleBlocked: false,
          isSpecial: false,
          offOnSpecial: false,
          specialTitle: '',
          specialDescription: '',
          specialRow: null,
          specialIsTele: false,
          fromScheduleOnly: false
        }
      };
    }

    matchedStaffKeys.add(`${matchedSec}:${matchedPerson.id}`);
    const info = resolveForStaff(matchedSec, matchedPerson);

    if (info.isSpecial && info.specialRow) {
      return {
        ...row,
        regularEntrada: row.entrada,
        regularSaida: row.saida,
        regularIntervalo: row.intervalo,
        entrada: info.specialRow.entradaFmt !== '—' ? info.specialRow.entradaFmt : row.entrada,
        saida: info.specialRow.saidaFmt !== '—' ? info.specialRow.saidaFmt : row.saida,
        intervalo: formatSpecialRowIntervalText(info.specialRow, info.specialIsTele),
        scheduleMeta: { ...info, fromScheduleOnly: false }
      };
    }

    return {
      ...row,
      scheduleMeta: { ...info, fromScheduleOnly: false }
    };
  });

  // Auto-inclui colaboradores presentes na escala de Helpdesk e Teleoperadores que não estejam cadastrados na Jornada
  ['helpdesk', 'teleoperadores'].forEach(secKey => {
    const staffList = SECTORS[secKey]?.staff || [];
    staffList.forEach(person => {
      if (matchedStaffKeys.has(`${secKey}:${person.id}`)) return;
      const info = resolveForStaff(secKey, person);
      const baseShift = parseShiftStartEnd(person.turno, dayNum);
      const baseRow = {
        id: `esc_${person.id}`,
        name: person.name,
        funcao: secKey === 'helpdesk' ? 'Helpdesk' : 'Ligação',
        turno: mapShiftKeyToTurnoLabel(person.turno),
        entrada: baseShift.entrada,
        saida: baseShift.saida,
        intervalo: ''
      };

      if (info.isSpecial && info.specialRow) {
        enrichedRows.push({
          ...baseRow,
          regularEntrada: baseRow.entrada,
          regularSaida: baseRow.saida,
          regularIntervalo: '',
          entrada: info.specialRow.entradaFmt !== '—' ? info.specialRow.entradaFmt : baseRow.entrada,
          saida: info.specialRow.saidaFmt !== '—' ? info.specialRow.saidaFmt : baseRow.saida,
          intervalo: formatSpecialRowIntervalText(info.specialRow, info.specialIsTele),
          scheduleMeta: { ...info, fromScheduleOnly: true }
        });
      } else {
        enrichedRows.push({
          ...baseRow,
          scheduleMeta: { ...info, fromScheduleOnly: true }
        });
      }
    });
  });

  return {
    rows: enrichedRows,
    activeSpecialTitles: [...activeSpecialTitles]
  };
}

/**
 * Monta as linhas da grade fixa (Base 5x2 padrão, sem aplicar folgas, férias
 * ou sobrescritas de Escala Especial), incluindo automaticamente colaboradores
 * presentes em Helpdesk e Teleoperadores que ainda não estejam na lista fixa.
 */
export function buildFixedJornadaRows(rows = []) {
  const matchedStaffKeys = new Set();
  const baseRows = rows.map(row => {
    const preferred = inferPreferredSectors(row.funcao);
    for (const secKey of preferred) {
      const p = matchSpecialRowToStaff(row.name, SECTORS[secKey]?.staff || []);
      if (p) {
        matchedStaffKeys.add(`${secKey}:${p.id}`);
        break;
      }
    }
    return {
      ...row,
      scheduleMeta: {
        linkedSector: null,
        linkedStaffId: null,
        scheduleCode: '',
        scheduleBlocked: false,
        isSpecial: false,
        offOnSpecial: false,
        specialTitle: '',
        specialDescription: '',
        specialRow: null,
        specialIsTele: false,
        fromScheduleOnly: false
      }
    };
  });

  ['helpdesk', 'teleoperadores'].forEach(secKey => {
    const staffList = SECTORS[secKey]?.staff || [];
    staffList.forEach(person => {
      if (matchedStaffKeys.has(`${secKey}:${person.id}`)) return;
      const baseShift = parseShiftStartEnd(person.turno, 15);
      baseRows.push({
        id: `esc_${person.id}`,
        name: person.name,
        funcao: secKey === 'helpdesk' ? 'Helpdesk' : 'Ligação',
        turno: mapShiftKeyToTurnoLabel(person.turno),
        entrada: baseShift.entrada,
        saida: baseShift.saida,
        intervalo: '',
        scheduleMeta: {
          linkedSector: secKey,
          linkedStaffId: person.id,
          scheduleCode: '',
          scheduleBlocked: false,
          isSpecial: false,
          offOnSpecial: false,
          specialTitle: '',
          specialDescription: '',
          specialRow: null,
          specialIsTele: false,
          fromScheduleOnly: true
        }
      });
    });
  });

  return baseRows;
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
      }
    });
  });

  return out.sort((a, b) => a.startMin - b.startMin);
}

/**
 * Gera os segmentos de trabalho + status de escala + status ao vivo
 * para renderização em Timeline Gantt 24h.
 */
export function buildJornadaTimelineItem(row, nowMin = null) {
  const startMin = parseTimeToMin(row?.entrada);
  const rawEndMin = parseTimeToMin(row?.saida);
  const intervals = parseIntervalSegments(row?.intervalo);
  const sm = row?.scheduleMeta || {};
  const scheduleCode = String(sm.scheduleCode || '').toUpperCase();
  const isOffToday = isOffCode(scheduleCode);
  const isSpecial = Boolean(sm.isSpecial);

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
  const netWorkMin = isOffToday ? 0 : Math.max(0, totalSpanMin - primaryBreakMin);

  // Status ao vivo no minuto atual (nowMin), respeitando folga/férias/feriado da escala
  let liveStatus = 'off'; // 'working' | 'break' | 'off' | 'off_schedule'
  let activeBreak = null;
  if (isOffToday) {
    liveStatus = 'off_schedule';
  } else if (nowMin !== null && workSpans.length) {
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
    scheduleCode,
    isOffToday,
    isSpecial,
    scheduleMeta: sm,
    liveStatus,
    activeBreak,
    sortMin
  };
}

/**
 * Calcula quantos colaboradores ESCALADOS estão ativos (e em intervalo) em cada hora (0..23).
 * Exclui automaticamente quem está de Folga (F), Férias (FER) ou Feriado (FE).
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
      if (item.isOffToday) return;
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

export function getScheduleBadgeInfo(item) {
  const code = item.scheduleCode;
  if (item.isSpecial) {
    const isRealHE = code === 'HE';
    return {
      short: isRealHE ? '★HE' : '★E',
      long: isRealHE ? 'Escala Especial (HE)' : 'Escala Especial (E)',
      cls: 'bg-amber-500/25 border-amber-400/60 text-amber-200 font-extrabold',
      offBarCls: ''
    };
  }
  if (code === 'F') {
    return {
      short: 'F',
      long: 'Folga (F)',
      cls: 'bg-rose-500/25 border-rose-500/50 text-rose-200 font-extrabold',
      offBarCls: 'bg-rose-950/35 border-dashed border-rose-500/50 text-rose-300'
    };
  }
  if (code === 'FER') {
    return {
      short: 'FER',
      long: 'Férias (FER)',
      cls: 'bg-purple-500/25 border-purple-400/50 text-purple-200 font-extrabold',
      offBarCls: 'bg-purple-950/35 border-dashed border-purple-400/50 text-purple-200'
    };
  }
  if (code === 'FE') {
    return {
      short: 'FE',
      long: 'Feriado (FE)',
      cls: 'bg-blue-500/25 border-blue-400/50 text-blue-200 font-extrabold',
      offBarCls: 'bg-blue-950/35 border-dashed border-blue-400/50 text-blue-200'
    };
  }
  if (code === 'HE') {
    return {
      short: 'HE',
      long: 'Hora Extra (HE)',
      cls: 'bg-amber-500/25 border-amber-400/50 text-amber-200 font-extrabold',
      offBarCls: ''
    };
  }
  if (code === 'E') {
    return {
      short: 'E',
      long: 'Escalado (E)',
      cls: 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300 font-bold',
      offBarCls: ''
    };
  }
  return null;
}

function getStatusMeta(item, isTodayView) {
  if (item.liveStatus === 'off_schedule') {
    const b = getScheduleBadgeInfo(item);
    const dotCls = item.scheduleCode === 'FER'
      ? 'bg-purple-400'
      : (item.scheduleCode === 'FE' ? 'bg-blue-400' : 'bg-rose-400');
    return {
      dotCls,
      label: b ? `${b.long} na escala` : 'Folga / Ausência',
      pillCls: b ? b.cls : 'bg-rose-500/20 border-rose-500/45 text-rose-200'
    };
  }
  if (!isTodayView) {
    const spLbl = item.scheduleCode === 'HE' ? 'Escalado em Dia Especial (HE)' : 'Escalado em Dia Especial (E)';
    return {
      dotCls: item.isSpecial ? 'bg-amber-400' : 'bg-emerald-400',
      label: item.isSpecial ? spLbl : 'Escalado neste dia',
      pillCls: item.isSpecial
        ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
        : 'bg-emerald-500/20 border-emerald-500/45 text-emerald-200'
    };
  }
  if (item.liveStatus === 'working') {
    return {
      dotCls: 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.85)]',
      label: item.isSpecial ? 'Em atendimento (Dia Especial)' : 'Em atendimento agora',
      pillCls: 'bg-emerald-500/20 border-emerald-500/45 text-emerald-200'
    };
  }
  if (item.liveStatus === 'break') {
    return {
      dotCls: 'bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.85)]',
      label: item.activeBreak
        ? `Em ${item.activeBreak.shortLabel} (${item.activeBreak.startStr}–${item.activeBreak.endStr})`
        : 'Em intervalo agora',
      pillCls: 'bg-amber-500/20 border-amber-500/45 text-amber-200'
    };
  }
  return {
    dotCls: 'bg-slate-600',
    label: 'Escalado hoje (fora do turno agora)',
    pillCls: 'bg-slate-800/80 border-slate-700 text-slate-300'
  };
}

function pct(min) {
  return ((Math.max(0, Math.min(DAY_MINUTES, min)) / DAY_MINUTES) * 100).toFixed(4);
}

function renderGanttTrackInner(item, nowMin, compact = false) {
  const nowNeedle = nowMin !== null
    ? `<div class="absolute top-0 bottom-0 w-[1.5px] bg-rose-400/90 z-[3] pointer-events-none" style="left:${pct(nowMin)}%;"></div>`
    : '';

  if (item.isOffToday) {
    const badge = getScheduleBadgeInfo(item);
    const spans = item.workSpans.length ? item.workSpans : [{ startMin: 8 * 60, endMin: 18 * 60 }];
    const offHtml = spans.map(s => {
      const left = pct(s.startMin);
      const width = pct(s.endMin - s.startMin);
      const tip = `${item.row.name} • ${badge?.long || 'Ausente'} na escala`;
      return `
        <div class="absolute top-1/2 -translate-y-1/2 ${compact ? 'h-5' : 'h-6'} rounded-md border ${badge?.offBarCls || 'bg-rose-950/35 border-dashed border-rose-500/50 text-rose-300'} flex items-center justify-center px-2 overflow-hidden"
          style="left:${left}%;width:${width}%;" title="${esc(tip)}">
          <span class="text-[9px] font-extrabold uppercase tracking-wider truncate select-none">${esc(badge?.long || 'Folga')}</span>
        </div>`;
    }).join('');
    return `${offHtml}${nowNeedle}`;
  }

  const pal = item.isSpecial
    ? { barCls: 'bg-amber-500/75 border-amber-300/80 text-slate-950' }
    : getFuncaoPalette(item.row.funcao);

  const workHtml = item.workSpans.map(s => {
    const left = pct(s.startMin);
    const width = pct(s.endMin - s.startMin);
    const hasSpace = !compact && (s.endMin - s.startMin) >= 180;
    const nearStartBreak = item.intervals.some(b => b.startMin < s.startMin + 55 && b.endMin > s.startMin);
    const nearEndBreak = item.intervals.some(b => b.endMin > s.endMin - 55 && b.startMin < s.endMin);
    const showStartLbl = hasSpace && !nearStartBreak;
    const showEndLbl = hasSpace && !nearEndBreak;
    const tip = `${item.row.name} • ${item.isSpecial ? '★ Escala Especial: ' : 'Expediente: '}${formatMinToHHMM(s.startMin)}–${formatMinToHHMM(s.endMin)} (${formatDurationLabel(item.netWorkMin)} líq.)`;
    const txtCls = item.isSpecial ? 'text-slate-950 font-black' : 'text-white/95 font-extrabold drop-shadow-sm';
    return `
      <div class="absolute top-1/2 -translate-y-1/2 ${compact ? 'h-5' : 'h-6'} rounded-md border ${pal.barCls} shadow-sm flex items-center justify-between px-1.5 overflow-hidden"
        style="left:${left}%;width:${width}%;" title="${esc(tip)}">
        <span class="text-[9px] font-mono ${txtCls} select-none">${showStartLbl ? esc(formatMinToHHMM(s.startMin)) : ''}</span>
        <span class="text-[9px] font-mono ${txtCls} select-none">${showEndLbl ? esc(formatMinToHHMM(s.endMin)) : ''}</span>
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
        ? (item.isSpecial
          ? 'bg-slate-900/90 border border-amber-200/80 text-amber-200 font-extrabold shadow-sm'
          : 'bg-amber-400/95 border border-amber-950/60 text-slate-950 font-extrabold shadow-sm')
        : 'bg-rose-400/95 border border-rose-950/70 text-slate-950 font-extrabold shadow-sm');
    const showInnerLbl = !compact && isAlmoco && b.duration >= 55;
    const tip = `${item.row.name} • ${b.label}: ${b.startStr}–${b.endStr} (${formatDurationLabel(b.duration)})${b.optional ? ' — Horário alternativo' : ''}`;
    return `
      <div class="absolute top-1/2 -translate-y-1/2 ${compact ? 'h-5' : 'h-6'} rounded-[4px] ${cls} flex items-center justify-center overflow-hidden z-[2]"
        style="left:${left}%;width:${widthStr}%;min-width:${compact ? '5px' : '7px'};" title="${esc(tip)}">
        ${showInnerLbl ? `<span class="text-[8.5px] font-mono leading-none px-0.5 truncate select-none">${esc(b.startStr.slice(0, 2))}h</span>` : ''}
      </div>`;
  }).join('');

  return `${workHtml}${breaksHtml}${nowNeedle}`;
}

/**
 * Renderiza o bloco completo do Timeline Gantt (Desktop 24h + Cards Mobile + Resumo ao vivo + Escala).
 */
export function renderJornadaGanttView({
  items,
  nowMin,
  nowLabel,
  selectedDateISO,
  isTodayView = true,
  liveFilter = 'all',
  hideOff = false,
  activeSpecialTitles = [],
  fixedMode = false
}) {
  const workingNow = items.filter(i => i.liveStatus === 'working').length;
  const breakNow = items.filter(i => i.liveStatus === 'break').length;
  const offShiftNow = items.filter(i => i.liveStatus === 'off').length;
  const offScheduleCnt = items.filter(i => i.liveStatus === 'off_schedule').length;
  const scheduledCnt = items.length - offScheduleCnt;

  let visibleItems = items;
  if (liveFilter === 'scheduled') {
    visibleItems = items.filter(i => !i.isOffToday);
  } else if (liveFilter !== 'all') {
    visibleItems = items.filter(i => i.liveStatus === liveFilter);
  }
  if (!fixedMode && hideOff && liveFilter !== 'off_schedule') {
    visibleItems = visibleItems.filter(i => !i.isOffToday);
  }

  const coverage = computeHourlyCoverage(visibleItems);
  const maxCov = Math.max(1, ...coverage.map(c => c.working));
  const showLiveNow = fixedMode || isTodayView;
  const effectiveNowMin = showLiveNow ? nowMin : null;
  const nowHour = effectiveNowMin !== null ? Math.floor(effectiveNowMin / 60) : -1;

  // Grade de fundo vertical 24h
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
    const st = getStatusMeta(item, isTodayView);
    const schedBadge = getScheduleBadgeInfo(item);
    return `
      <div data-jt-id="${esc(item.row.id)}" class="jt-row-open group flex items-stretch border-b border-slate-800/75 ${item.isOffToday ? 'bg-slate-950/40' : ''} hover:bg-slate-800/40 transition cursor-pointer">
        <!-- Coluna esquerda fixa -->
        <div class="w-60 lg:w-64 shrink-0 px-3 py-1.5 border-r border-slate-800 bg-slate-900/95 group-hover:bg-slate-800/60 flex items-center justify-between gap-1.5 transition">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="w-2 h-2 rounded-full shrink-0 ${st.dotCls}" title="${esc(st.label)}"></span>
              <span class="font-bold ${item.isOffToday ? 'text-slate-400' : 'text-slate-100'} text-[11.5px] truncate group-hover:text-sky-300 transition" title="${esc(item.row.name)}">${esc(item.shortName)}</span>
              ${schedBadge ? `<span class="shrink-0 px-1 py-0.2 rounded border text-[8.5px] leading-tight ${schedBadge.cls}" title="${esc(schedBadge.long)}">${esc(schedBadge.short)}</span>` : ''}
            </div>
            <div class="flex items-center gap-1.5 mt-0.5 text-[10px] text-slate-400">
              ${item.row.funcao ? `<span class="px-1.5 py-0.2 rounded border text-[9px] font-bold ${pal.badgeCls}">${esc(item.row.funcao)}</span>` : ''}
              <span class="font-mono tabular-nums ${item.isOffToday ? 'text-slate-500 line-through' : (item.isSpecial ? 'text-amber-300 font-bold' : 'text-slate-300')}">${esc(item.row.entrada || '—')}–${esc(item.row.saida || '—')}</span>
            </div>
          </div>
          <span class="text-[9.5px] ${item.isOffToday ? 'text-slate-600' : 'text-slate-500 group-hover:text-slate-300'} font-mono shrink-0" title="${item.isOffToday ? 'Ausente na escala' : 'Carga líquida'}">${item.isOffToday ? '—' : esc(formatDurationLabel(item.netWorkMin))}</span>
        </div>

        <!-- Faixa Timeline 24h -->
        <div class="relative flex-1 min-h-[42px] overflow-hidden">
          <div class="absolute inset-0 flex pointer-events-none">${gridLinesBg}</div>
          ${renderGanttTrackInner(item, effectiveNowMin, false)}
        </div>
      </div>`;
  }).join('') : `
    <div class="py-8 text-center text-xs text-slate-500">
      Nenhum colaborador encontrado para este filtro.
    </div>`;

  // Rodapé de Cobertura por Hora (somente escalados)
  const covCellsHtml = coverage.map(c => {
    const isCurrentH = c.hour === nowHour;
    const ratio = c.working / maxCov;
    const tone = c.working === 0
      ? 'text-slate-600'
      : (ratio >= 0.65 ? 'text-emerald-300 font-extrabold' : (ratio >= 0.35 ? 'text-sky-300 font-bold' : 'text-amber-300 font-bold'));
    const tip = `${String(c.hour).padStart(2, '0')}h–${String((c.hour + 1) % 24).padStart(2, '0')}h: ${c.working} escalado(s) em atendimento${c.onBreak ? ` • ${c.onBreak} em intervalo/almoço` : ''}`;
    return `
      <div class="text-center border-l ${c.hour % 3 === 0 ? 'border-slate-700/80' : 'border-slate-800/60'} py-1.5 text-[10px] font-mono tabular-nums ${isCurrentH ? 'bg-rose-500/15' : ''} ${tone}"
        style="width:${(100 / 24).toFixed(4)}%;" title="${esc(tip)}">
        ${c.working}${c.onBreak ? `<span class="block text-[8px] text-amber-400/90 leading-none">-${c.onBreak}</span>` : ''}
      </div>`;
  }).join('');

  // Cards responsivos para celular (< md)
  const mobileCardsHtml = visibleItems.length ? visibleItems.map(item => {
    const pal = getFuncaoPalette(item.row.funcao);
    const st = getStatusMeta(item, isTodayView);
    const schedBadge = getScheduleBadgeInfo(item);
    return `
      <button type="button" data-jt-id="${esc(item.row.id)}"
        class="jt-row-open w-full text-left rounded-xl border ${item.isSpecial ? 'border-amber-500/50' : (item.isOffToday ? 'border-slate-800/80 opacity-85' : 'border-slate-800')} bg-slate-950/75 hover:border-sky-500/50 p-3 space-y-2 transition">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5">
              <span class="w-2 h-2 rounded-full shrink-0 ${st.dotCls}"></span>
              <p class="text-xs font-bold ${item.isOffToday ? 'text-slate-300' : 'text-white'} truncate">${esc(item.shortName)}</p>
              ${schedBadge ? `<span class="px-1.5 py-0.2 rounded border text-[9px] ${schedBadge.cls}">${esc(schedBadge.short)}</span>` : ''}
            </div>
            <div class="flex flex-wrap items-center gap-1.5 mt-1">
              ${item.row.funcao ? `<span class="px-1.5 py-0.2 rounded border text-[9px] font-bold ${pal.badgeCls}">${esc(item.row.funcao)}</span>` : ''}
              ${item.row.turno ? `<span class="px-1.5 py-0.2 rounded bg-slate-900 border border-slate-700 text-[9px] text-slate-300 font-semibold">${esc(item.row.turno)}</span>` : ''}
            </div>
          </div>
          <div class="text-right shrink-0">
            ${item.isOffToday ? `
              <p class="text-[11px] font-extrabold ${item.scheduleCode === 'FER' ? 'text-purple-300' : 'text-rose-300'}">${esc(schedBadge?.long || 'Folga')}</p>
              <p class="text-[9.5px] text-slate-500 font-mono line-through">${esc(item.row.entrada || '—')}–${esc(item.row.saida || '—')}</p>
            ` : `
              <p class="text-xs font-mono font-extrabold ${item.isSpecial ? 'text-amber-300' : 'text-emerald-300'} tabular-nums">
                ${esc(item.row.entrada || '—')} <span class="text-slate-500">→</span> <span class="text-amber-300">${esc(item.row.saida || '—')}</span>
              </p>
              <p class="text-[9.5px] text-slate-400 font-mono">${esc(formatDurationLabel(item.netWorkMin))} líq.</p>
            `}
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
            ${renderGanttTrackInner(item, effectiveNowMin, true)}
          </div>
          <div class="flex justify-between text-[8.5px] font-mono text-slate-500 px-0.5">
            <span>00h</span><span>06h</span><span>12h</span><span>18h</span><span>24h</span>
          </div>
        </div>

        <!-- Chips de Intervalo -->
        ${!item.isOffToday && item.intervals.length ? `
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
          </div>` : (!item.isOffToday && item.row.intervalo ? `<p class="text-[10px] text-slate-400">${esc(item.row.intervalo)}</p>` : '')}
      </button>`;
  }).join('') : `
    <div class="py-6 text-center text-xs text-slate-500">Nenhum colaborador encontrado para este filtro.</div>`;

  const filterPill = (key, label, count, activeCls) => {
    const isAct = liveFilter === key;
    return `
      <button type="button" data-live-filter="${key}"
        class="jt-live-filter-btn px-2 py-1 rounded-lg border text-[11px] font-bold transition ${
          isAct ? activeCls : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:bg-slate-800'
        }">
        ${label} <span class="font-mono">(${count})</span>
      </button>`;
  };

  const dateBR = formatISODateBR(selectedDateISO);

  return `
    ${!fixedMode && activeSpecialTitles.length ? `
      <div class="px-3.5 py-2 bg-amber-950/40 border-b border-amber-500/35 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div class="flex flex-wrap items-center gap-2">
          <span class="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 font-extrabold text-[10px] uppercase">★ Escala Especial Aplicada</span>
          <span class="font-bold text-amber-100">${esc(activeSpecialTitles.join(' • '))}</span>
        </div>
        <span class="text-[10px] text-amber-200/80">Horários e intervalos do dia especial carregados automaticamente</span>
      </div>` : ''}

    <!-- Faixa Ao Vivo + Escala do Dia + Legenda -->
    <div class="px-3.5 py-2.5 bg-slate-950/70 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-1.5">
        ${fixedMode ? `
          <span class="px-2 py-0.5 rounded bg-indigo-500/20 border border-indigo-400/50 text-indigo-200 text-[10px] font-mono font-extrabold">
            📌 FIXO • ${esc(nowLabel)}
          </span>
        ` : (isTodayView ? `
          <span class="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/45 text-rose-200 text-[10px] font-mono font-extrabold">
            ● HOJE ${esc(nowLabel)}
          </span>
        ` : `
          <span class="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400/50 text-sky-200 text-[10px] font-mono font-extrabold">
            📅 ${esc(dateBR)}
          </span>
        `)}
        ${filterPill('all', 'Todos', items.length, 'border-sky-500 bg-sky-600/25 text-white')}
        ${showLiveNow ? `
          ${filterPill('working', '🟢 Ativos', workingNow, 'border-emerald-500 bg-emerald-600/25 text-emerald-100')}
          ${filterPill('break', '☕ Intervalo', breakNow, 'border-amber-500 bg-amber-600/25 text-amber-100')}
          ${filterPill('off', '⚫ Fora turno', offShiftNow, 'border-slate-600 bg-slate-800 text-slate-100')}
        ` : `
          ${filterPill('scheduled', '🟢 Escalados', scheduledCnt, 'border-emerald-500 bg-emerald-600/25 text-emerald-100')}
        `}
        ${!fixedMode ? `
          ${filterPill('off_schedule', '🏖️ Folga/Férias', offScheduleCnt, 'border-rose-500 bg-rose-600/25 text-rose-100')}
          <label class="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border border-slate-800 bg-slate-950/80 text-[11px] text-slate-300 cursor-pointer select-none">
            <input id="jt-hide-off" type="checkbox" ${hideOff ? 'checked' : ''} class="accent-sky-500" />
            <span>Ocultar folgas</span>
          </label>
        ` : ''}
      </div>

      <div class="flex flex-wrap items-center gap-2.5 text-[10px] text-slate-300">
        <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm bg-sky-500/80 border border-sky-300/60"></span>Helpdesk</span>
        <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm bg-emerald-500/75 border border-emerald-300/60"></span>Ligação</span>
        <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm bg-violet-500/80 border border-violet-300/60"></span>Liderança</span>
        <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm bg-amber-400"></span>Almoço</span>
        <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm bg-rose-400"></span>Pausa</span>
        ${fixedMode
          ? '<span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm border border-dashed border-amber-300 bg-amber-400/30"></span>Opção</span>'
          : '<span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm border border-dashed border-rose-400 bg-rose-950/60"></span>Folga/Férias</span>'}
      </div>
    </div>

    <!-- Gantt Desktop (md+) -->
    <div class="hidden md:block overflow-x-auto">
      <div class="min-w-[960px]">
        <!-- Cabeçalho 24h -->
        <div class="flex items-stretch bg-slate-950/90 border-b border-slate-800">
          <div class="w-60 lg:w-64 shrink-0 px-3 py-1.5 border-r border-slate-800 text-[10px] font-extrabold uppercase text-slate-400 flex items-center justify-between">
            <span>${fixedMode ? 'Colaborador / Horário Fixo' : 'Colaborador / Escala'}</span>
            <span>Líq.</span>
          </div>
          <div class="relative flex-1 flex">
            ${hoursHeader}
            ${effectiveNowMin !== null ? `<div class="absolute top-0 bottom-0 w-[1.5px] bg-rose-400 z-[4] pointer-events-none" style="left:${pct(effectiveNowMin)}%;"></div>` : ''}
          </div>
        </div>

        <!-- Linhas dos colaboradores -->
        <div>${desktopRowsHtml}</div>

        <!-- Rodapé Cobertura por Hora -->
        <div class="flex items-stretch bg-slate-950/95 border-t-2 border-slate-700">
          <div class="w-60 lg:w-64 shrink-0 px-3 py-1.5 border-r border-slate-800 flex flex-col justify-center">
            <span class="text-[10px] font-extrabold uppercase ${fixedMode ? 'text-sky-300' : 'text-emerald-300'}">${fixedMode ? 'Cobertura / hora (Base Fixa)' : 'Cobertura / hora (Escalados)'}</span>
            <span class="text-[9px] text-slate-500">${fixedMode ? 'Grade fixa 5x2 • (- em pausa)' : 'Exclui folgas/férias • (- em pausa)'}</span>
          </div>
          <div class="relative flex-1 flex">
            ${covCellsHtml}
            ${effectiveNowMin !== null ? `<div class="absolute top-0 bottom-0 w-[1.5px] bg-rose-400/80 z-[4] pointer-events-none" style="left:${pct(effectiveNowMin)}%;"></div>` : ''}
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
 * Renderiza o conteúdo do modal detalhado do colaborador com status da escala + mini-Gantt ampliado.
 */
export function renderJornadaDetailModalBody(item, nowMin, selectedDateISO = '', isTodayView = true) {
  const pal = getFuncaoPalette(item.row.funcao);
  const st = getStatusMeta(item, isTodayView);
  const schedBadge = getScheduleBadgeInfo(item);
  const dateBR = formatISODateBR(selectedDateISO);
  const effectiveNowMin = isTodayView ? nowMin : null;

  let zoomBarHtml = '';
  if (!item.isOffToday && item.startMin !== null && item.endMin !== null && item.endMin > item.startMin) {
    const span = item.endMin - item.startMin;
    const zPct = (m) => (((m - item.startMin) / span) * 100).toFixed(3);
    const zW = (d) => ((d / span) * 100).toFixed(3);
    const barCls = item.isSpecial ? 'bg-amber-500/75 border-amber-300/80 text-slate-950' : pal.barCls;

    const zBreaks = item.intervals
      .filter(b => b.endMin > item.startMin && b.startMin < item.endMin)
      .map(b => {
        const s = Math.max(item.startMin, b.startMin);
        const e = Math.min(item.endMin, b.endMin);
        const isAlmoco = b.kind === 'almoco';
        const cls = b.optional
          ? 'bg-amber-400/40 border border-dashed border-amber-200 text-amber-100'
          : (isAlmoco
            ? (item.isSpecial
              ? 'bg-slate-900 border border-amber-200/80 text-amber-200 font-extrabold'
              : 'bg-amber-400 border border-amber-950/60 text-slate-950 font-extrabold')
            : 'bg-rose-400 border border-rose-950/60 text-slate-950 font-extrabold');
        return `
          <div class="absolute inset-y-0.5 rounded ${cls} flex items-center justify-center overflow-hidden px-0.5"
            style="left:${zPct(s)}%;width:${zW(e - s)}%;min-width:14px;"
            title="${esc(`${b.label}: ${b.startStr}–${b.endStr} (${formatDurationLabel(b.duration)})`)}">
            <span class="text-[8.5px] font-mono leading-none truncate">${esc(b.shortLabel)}</span>
          </div>`;
      }).join('');

    const showNowInZoom = effectiveNowMin !== null && effectiveNowMin >= item.startMin && effectiveNowMin <= item.endMin;

    zoomBarHtml = `
      <div class="space-y-1.5">
        <div class="flex items-center justify-between text-[10px] text-slate-400 font-semibold">
          <span>${item.isSpecial ? 'Linha do tempo ampliada (Dia Especial)' : 'Linha do tempo ampliada do turno'}</span>
          <span class="font-mono text-slate-300">${esc(formatDurationLabel(item.netWorkMin))} trabalhadas • ${esc(formatDurationLabel(item.primaryBreakMin))} pausa</span>
        </div>
        <div class="relative h-9 rounded-lg border ${barCls} overflow-hidden shadow-inner">
          ${zBreaks}
          ${showNowInZoom ? `<div class="absolute top-0 bottom-0 w-0.5 bg-rose-300 shadow-[0_0_6px_#fb7185] z-[4]" style="left:${zPct(effectiveNowMin)}%;"></div>` : ''}
        </div>
        <div class="flex items-center justify-between text-[10px] font-mono">
          <span class="text-emerald-300 font-bold">Ent. ${esc(item.row.entrada)}</span>
          <span class="text-amber-300 font-bold">Saí. ${esc(item.row.saida)}</span>
        </div>
      </div>`;
  }

  return `
    <div class="rounded-xl border ${item.isSpecial ? 'border-amber-500/50' : 'border-slate-800'} bg-slate-950/85 p-3.5 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-1.5">
          ${item.row.funcao ? `<span class="px-2 py-0.5 rounded border text-[10px] font-bold ${pal.badgeCls}">${esc(item.row.funcao)}</span>` : ''}
          ${item.row.turno ? `<span class="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-200">${esc(item.row.turno)}</span>` : ''}
          ${schedBadge ? `<span class="px-2 py-0.5 rounded border text-[10px] ${schedBadge.cls}">${esc(schedBadge.long)}${dateBR ? ` • ${esc(dateBR)}` : ''}</span>` : ''}
        </div>
        <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[10px] font-bold ${st.pillCls}">
          <span class="w-1.5 h-1.5 rounded-full ${st.dotCls}"></span>
          ${esc(st.label)}
        </span>
      </div>

      <div>
        <p class="text-base font-extrabold text-white">${esc(item.row.name)}</p>
        ${item.isSpecial && item.scheduleMeta?.specialTitle ? `
          <p class="text-[11px] font-bold text-amber-300 mt-0.5">★ ${esc(item.scheduleMeta.specialTitle)}</p>` : ''}
        ${item.scheduleMeta?.fromScheduleOnly ? `
          <p class="text-[10px] text-sky-300/80 mt-0.5">Reconhecido automaticamente pela Escala Mensal (${esc(item.row.funcao)}).</p>` : ''}
      </div>

      ${item.isOffToday ? `
        <div class="rounded-lg border ${schedBadge?.offBarCls || 'border-rose-500/50 bg-rose-950/35 text-rose-200'} p-3 text-center space-y-1">
          <p class="text-sm font-extrabold">${esc(CODE_LABELS[item.scheduleCode] || schedBadge?.long || 'Folga / Ausência')}</p>
          <p class="text-[11px] opacity-85">
            ${item.scheduleMeta?.offOnSpecial
              ? `Não escalado na Escala Especial (${esc(item.scheduleMeta.specialTitle)}) em ${esc(dateBR)}.`
              : `Colaborador de folga/ausência na escala do dia ${esc(dateBR)}.`}
          </p>
          <p class="text-[10px] text-slate-400 font-mono">Horário padrão: ${esc(item.row.entrada || '—')}–${esc(item.row.saida || '—')}</p>
        </div>
      ` : `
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

        ${item.isSpecial && item.row.regularEntrada ? `
          <p class="text-[10px] text-slate-400 font-mono">Horário padrão (dias comuns): ${esc(item.row.regularEntrada)}–${esc(item.row.regularSaida)}${item.row.regularIntervalo ? ` • ${esc(item.row.regularIntervalo)}` : ''}</p>
        ` : ''}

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

        ${item.isSpecial && item.scheduleMeta?.specialDescription ? `
          <div class="rounded-lg border border-amber-500/35 bg-amber-950/25 p-2.5 text-[11px] text-amber-100">
            <strong class="text-amber-300">Aviso:</strong> ${esc(item.scheduleMeta.specialDescription)}
          </div>` : ''}
      `}
    </div>
  `;
}
