// Dados estáticos, calendário e validação de regras da Escala Mensal

export const MONTHS_CONFIG_DOC_ID = '_config_meses';

export const BASE_MONTHS = [
  { key: '2026-12', visibleNow: true },
  { key: '2026-11', visibleNow: true }
];

export const FIXED_HOLIDAYS = new Set([
  '01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'
]);

export const DOW_LETTERS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
export const MONTH_SHORT = { 0: 'Jan', 1: 'Fev', 2: 'Mar', 3: 'Abr', 4: 'Mai', 5: 'Jun', 6: 'Jul', 7: 'Ago', 8: 'Set', 9: 'Out', 10: 'Nov', 11: 'Dez' };
export const MONTH_FULL = { 0: 'Janeiro', 1: 'Fevereiro', 2: 'Março', 3: 'Abril', 4: 'Maio', 5: 'Junho', 6: 'Julho', 7: 'Agosto', 8: 'Setembro', 9: 'Outubro', 10: 'Novembro', 11: 'Dezembro' };

export const MAX_FEMALE_SUNDAYS_PER_COMPETENCE = 2;

export const SHIFT_HOURS = {
  M: '07:00 às 16:24',
  Inter: '09:00 às 18:24',
  N: '12:36 às 22:00',
  'N→Inter': '12:36–22:00 (até 14/12) / 09:00–18:24 (15/12+)',
  M1: '07:00 às 13:20',
  M2: '08:00 às 14:20',
  Inter1: '12:00 às 18:20',
  Inter2: '12:40 às 19:00',
  N1: '14:00 às 20:20',
  Madrugada: '00:00 às 06:20',
  Comercial: '08:00 às 18:00'
};

export const CODE_LABELS = {
  '': 'Vazio',
  E: 'E (Escalado)',
  F: 'F (Folga)',
  HE: 'HE (Hora Extra)',
  FE: 'FE (Feriado)',
  FER: 'FER (Férias)'
};

export const SECTORS = {
  helpdesk: {
    label: 'Helpdesk',
    headerTitle: 'RELACIONAMENTO AO CLIENTE — SANTARÉM PA',
    regime: 'BASE 5x2',
    shifts: ['M', 'Inter', 'N'],
    hasTeam: true,
    staff: [
      { id: 'hd1', team: '01', turno: 'M', name: 'Lucas Mota Bentes', gender: 'M' },
      { id: 'hd2', team: '01', turno: 'Inter', name: 'Iane Brito de Azevedo', gender: 'F' },
      { id: 'hd3', team: '01', turno: 'N', name: 'Rodolfo Tavares da Silva', gender: 'M' },
      { id: 'hd4', team: '01', turno: 'N', name: 'Luis Henrique Leal Amaral', gender: 'M' },
      { id: 'hd5', team: '01', turno: 'N', name: 'Giovanna Seixas Galvao', gender: 'F' },
      { id: 'hd6', team: '02', turno: 'M', name: 'Murilo Marinho Costa', gender: 'M' },
      { id: 'hd7', team: '02', turno: 'Inter', name: 'Matheus de Medeiros Tavares', gender: 'M' },
      { id: 'hd8', team: '02→01', turno: 'N→Inter', name: 'Domingos Azevedo Farias', gender: 'M' },
      { id: 'hd9', team: '02', turno: 'N', name: 'Juan Victor Sousa dos Santos', gender: 'M' },
      { id: 'hd10', team: '02', turno: 'N', name: 'Jesue Rebelo Da Silva', gender: 'M' }
    ]
  },
  teleoperadores: {
    label: 'Teleoperadores',
    headerTitle: 'RELACIONAMENTO AO CLIENTE — SANTARÉM PA',
    regime: 'BASE 5x2',
    shifts: ['M1', 'M2', 'Inter1', 'Inter2', 'N1', 'Madrugada'],
    hasTeam: false,
    staff: [
      { id: 'tp1', turno: 'Madrugada', name: 'Lucas Lobato da Fonseca', gender: 'M' },
      { id: 'tp2', turno: 'M1', name: 'Antonio David Palheta de Freitas', gender: 'M' },
      { id: 'tp3', turno: 'M2', name: 'Matheus Jovino da Costa Rodrigues', gender: 'M' },
      { id: 'tp4', turno: 'M2', name: 'Evely da Silva Castro', gender: 'F' },
      { id: 'tp5', turno: 'Inter2', name: 'Jean Batista Silva', gender: 'M' },
      { id: 'tp6', turno: 'N1', name: 'Vitoria Nogueira da Silva', gender: 'F' }
    ]
  },
  sucesso_cliente: {
    label: 'Sucesso do Cliente',
    headerTitle: 'SUCESSO DO CLIENTE — SANTARÉM PA',
    regime: 'HORÁRIO COMERCIAL (08:00–18:00)',
    shifts: ['Comercial'],
    hasTeam: false,
    staff: [
      { id: 'cs1', turno: 'Comercial', name: 'Adria Tamiles Lima Paulo', aliases: ['Adria Paulo', 'Adria'], gender: 'F' },
      { id: 'cs2', turno: 'Comercial', name: 'Geraldo Figueira dos Santos', aliases: ['Geraldo'], gender: 'M' },
      { id: 'cs3', turno: 'Comercial', name: 'Gisele Paz Alves', aliases: ['Gisele Paz', 'Gisele'], gender: 'F' },
      { id: 'cs4', turno: 'Comercial', name: 'José Neto Lemos Nascimento', aliases: ['Neto Nascimento', 'Jose Neto', 'Neto'], gender: 'M' },
      { id: 'cs5', turno: 'Comercial', name: 'Phelipe Cunha Moreira', aliases: ['Phelipe Moreira', 'Phelipe'], gender: 'M' },
      { id: 'cs6', turno: 'Comercial', name: 'Raíssa Victória Palheta de Freitas', aliases: ['Raissa', 'Raissa Victoria'], gender: 'F' },
      { id: 'cs7', turno: 'Comercial', name: 'Rosenilda Vieira Lima', aliases: ['Rosenilda'], gender: 'F' }
    ]
  },
  lideranca: {
    label: 'Liderança',
    headerTitle: 'LIDERANÇA — SANTARÉM PA',
    regime: 'BASE 5x2',
    shifts: ['M', 'N', 'Comercial'],
    hasTeam: false,
    staff: [
      { id: 'ld1', turno: 'M', name: 'Micael Alexander', aliases: ['Micael'], gender: 'M' },
      { id: 'ld2', turno: 'N', name: 'Leonardo Sarmento', aliases: ['Leonardo'], gender: 'M' },
      { id: 'ld3', turno: 'Comercial', name: 'Lucas Gabriel Vieira Batista', aliases: ['Lucas Gabriel', 'Lucas Batista', 'Lucas Gabriel Vieira Batisa'], gender: 'M' },
      { id: 'ld4', turno: 'Comercial', name: 'Wilkem Duarte', aliases: ['Wilkem', 'Wilken', 'Wilken Duarte', 'Will'], gender: 'M', fixedOffDays: [0, 6] }
    ]
  }
};

function makeRange(start, end, code) {
  const obj = {};
  for (let d = start; d <= end; d++) obj[String(d).padStart(2, '0')] = code;
  return obj;
}

function fillDefaultWithE(scheduleMap, daysCount) {
  const filled = {};
  Object.entries(scheduleMap).forEach(([staffId, overrides]) => {
    filled[staffId] = {};
    for (let d = 1; d <= daysCount; d++) {
      const dk = String(d).padStart(2, '0');
      filled[staffId][dk] = overrides[dk] || 'E';
    }
  });
  return filled;
}

export const DEFAULT_SCHEDULES = {
  '2026-12_helpdesk': fillDefaultWithE({
    hd1: { '06': 'F', '07': 'F', '13': 'F', '18': 'F', '20': 'F', '21': 'F', '25': 'F', '28': 'F' },
    hd2: { '01': 'F', '06': 'F', '10': 'F', '13': 'F', ...makeRange(15, 31, 'FER') },
    hd3: { '03': 'F', '06': 'F', '07': 'F', '11': 'F', '13': 'F', ...makeRange(15, 31, 'FER') },
    hd4: { '02': 'F', '06': 'F', '12': 'F', '13': 'F', '15': 'F', '20': 'F', '22': 'F', '31': 'F' },
    hd5: { '04': 'F', '06': 'F', '10': 'F', '13': 'F', '17': 'F', '20': 'F', '21': 'F', '23': 'F' },
    hd6: { '01': 'F', '05': 'F', '11': 'F', '13': 'F', '14': 'F', '18': 'F', '22': 'F', '27': 'F', '29': 'F' },
    hd7: { '02': 'F', '03': 'F', '08': 'F', '13': 'F', '15': 'F', '19': 'F', '23': 'F', '27': 'F', '30': 'F' },
    hd8: { '04': 'F', '10': 'F', '13': 'F', '17': 'F', '20': 'F', '24': 'F', '29': 'F' },
    hd9: { '01': 'F', '05': 'F', '11': 'F', '13': 'F', '15': 'F', '19': 'F', '22': 'F', '27': 'F', '28': 'F' },
    hd10: { '02': 'F', '03': 'F', '10': 'F', '13': 'F', '16': 'F', '19': 'F', '23': 'F', '27': 'F', '31': 'F' }
  }, 31),
  '2026-12_teleoperadores': fillDefaultWithE({
    tp1: { '06': 'F', '08': 'HE', '13': 'F', '16': 'F', '20': 'F', ...makeRange(22, 31, 'FER') },
    tp2: { '06': 'F', '08': 'HE', '13': 'F', ...makeRange(15, 31, 'FER') },
    tp3: { '06': 'F', '08': 'HE', '13': 'F', '15': 'F', '20': 'F', '21': 'F', '25': 'HE', '27': 'F', '30': 'F' },
    tp4: { '06': 'F', '08': 'HE', '13': 'F', '16': 'F', '20': 'F', '23': 'F', '25': 'HE', '27': 'F', '31': 'F' },
    tp5: { '06': 'F', '08': 'HE', '13': 'F', '18': 'F', '20': 'F', '25': 'HE', '26': 'F', '27': 'F', '29': 'F' },
    tp6: { '06': 'F', '08': 'HE', '13': 'F', '19': 'F', '20': 'F', '22': 'F', '25': 'HE', '27': 'F', '28': 'F' }
  }, 31)
};

export function getCurrentYM() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function getNextYM(baseKey = getCurrentYM()) {
  const [y, m] = String(baseKey).split('-').map(Number);
  const dt = new Date(y, m || 1, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export function buildMonthCfg(key, visibleNow = false) {
  const m = String(key || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return null;
  const year = parseInt(m[1], 10);
  const monthIdx = parseInt(m[2], 10) - 1;
  if (monthIdx < 0 || monthIdx > 11) return null;
  const daysCount = new Date(year, monthIdx + 1, 0).getDate();
  return {
    key,
    year,
    month: monthIdx,
    daysCount,
    visibleNow: Boolean(visibleNow),
    baseLabel: `${MONTH_FULL[monthIdx]} ${year}`
  };
}

export function formatMonthOptionLabel(mCfg, isLeaderView) {
  const curYM = getCurrentYM();
  if (mCfg.key === curYM) return `${mCfg.baseLabel} (Atual)`;
  if (mCfg.key < curYM) return `${mCfg.baseLabel} (Histórico)`;
  if (isLeaderView) {
    return mCfg.visibleNow
      ? `${mCfg.baseLabel} (Liberado p/ Operadores)`
      : `${mCfg.baseLabel} (Em aprovação — Oculto)`;
  }
  return mCfg.baseLabel;
}

export function getNextCode(currentCode) {
  const c = String(currentCode || '').trim().toUpperCase();
  if (!c) return 'E';
  if (c === 'E') return 'F';
  if (c === 'F') return 'HE';
  if (c === 'HE') return 'FE';
  if (c === 'FE') return 'FER';
  return '';
}

export function getGoogleWeekNumber(year, month, day) {
  const startUTC = Date.UTC(year, 0, 1);
  const currentUTC = Date.UTC(year, month, day);
  const dayOfYear = Math.floor((currentUTC - startUTC) / 86400000) + 1;
  const jan1Dow = new Date(year, 0, 1).getDay();
  return Math.floor((dayOfYear - 1 + jan1Dow) / 7) + 1;
}

export function getAdjacentMonthInfo(year, month, delta) {
  const dt = new Date(year, month + delta, 1);
  const y = dt.getFullYear();
  const m = dt.getMonth();
  const daysCount = new Date(y, m + 1, 0).getDate();
  return {
    key: `${y}-${String(m + 1).padStart(2, '0')}`,
    year: y,
    month: m,
    daysCount
  };
}

export function buildMonthDays(monthCfg) {
  const days = [];
  for (let d = 1; d <= monthCfg.daysCount; d++) {
    const dt = new Date(monthCfg.year, monthCfg.month, d);
    const dowIdx = dt.getDay();
    const mmdd = `${String(monthCfg.month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    days.push({
      key: String(d).padStart(2, '0'),
      d: String(d),
      dow: DOW_LETTERS[dowIdx],
      dowIdx,
      weekNum: getGoogleWeekNumber(monthCfg.year, monthCfg.month, d),
      m: MONTH_SHORT[monthCfg.month],
      red: dowIdx === 0 || FIXED_HOLIDAYS.has(mmdd),
      seventh: d % 7 === 0
    });
  }
  return days;
}

export function getWeekRanges(days) {
  const ranges = [];
  let start = 0;
  for (let i = 0; i < days.length; i++) {
    if (days[i].dowIdx === 6 || i === days.length - 1) {
      const wNum = days[start].weekNum;
      ranges.push({
        id: `w${wNum}`,
        label: `Sem ${wNum} (${days[start].key}–${days[i].key})`,
        days: days.slice(start, i + 1)
      });
      start = i + 1;
    }
  }
  return ranges;
}

export function gridUsesExplicitE(grid) {
  return Object.values(grid || {}).some(row => Object.values(row || {}).includes('E'));
}

export function gridHasAnyData(grid) {
  return Object.values(grid || {}).some(row => Object.values(row || {}).some(v => Boolean(String(v || '').trim())));
}

export function evaluateFemaleSundayViolations(sectorCfg, monthCfg, activeGrid, neighborGrids) {
  const prevInfo = getAdjacentMonthInfo(monthCfg.year, monthCfg.month, -1);
  const nextInfo = getAdjacentMonthInfo(monthCfg.year, monthCfg.month, +1);

  const prevGrid = neighborGrids?.prev || {};
  const nextGrid = neighborGrids?.next || {};

  const comp1Label = `21/${String(prevInfo.month + 1).padStart(2, '0')} a 20/${String(monthCfg.month + 1).padStart(2, '0')}`;
  const comp2Label = `21/${String(monthCfg.month + 1).padStart(2, '0')} a 20/${String(nextInfo.month + 1).padStart(2, '0')}`;

  const violations = [];
  const violatedCells = {};
  const violatedStaff = {};

  const collectWorkedSundays = (gridObj, staffId, y, m, startD, endD, isCurrentMonth) => {
    const pSched = (gridObj && gridObj[staffId]) || {};
    const usesExplicitE = gridUsesExplicitE(gridObj);
    // Só trata células vazias como 'E' implícito em escalas legadas preenchidas (>= 4 registros do colaborador sem nenhum 'E' no setor)
    const filledKeysCount = Object.values(pSched).filter(v => Boolean(String(v || '').trim())).length;
    const isLegacyImplicit = !usesExplicitE && filledKeysCount >= 4;
    const list = [];
    for (let d = startD; d <= endD; d++) {
      if (new Date(y, m, d).getDay() !== 0) continue;
      const dk = String(d).padStart(2, '0');
      const code = pSched[dk] || '';
      const workedAsE = code === 'E' || (!code && isLegacyImplicit);
      if (workedAsE) {
        list.push({
          dayKey: dk,
          dateLabel: `${dk}/${String(m + 1).padStart(2, '0')}`,
          isCurrentMonth
        });
      }
    }
    return list;
  };

  sectorCfg.staff.forEach(person => {
    if (person.gender !== 'F') return;

    const c1Prev = collectWorkedSundays(prevGrid, person.id, prevInfo.year, prevInfo.month, 21, prevInfo.daysCount, false);
    const c1Curr = collectWorkedSundays(activeGrid, person.id, monthCfg.year, monthCfg.month, 1, Math.min(20, monthCfg.daysCount), true);
    const c1All = [...c1Prev, ...c1Curr];

    if (c1All.length > MAX_FEMALE_SUNDAYS_PER_COMPETENCE) {
      const detail = {
        staffId: person.id,
        staffName: person.name,
        compLabel: comp1Label,
        count: c1All.length,
        dates: c1All.map(x => x.dateLabel)
      };
      violations.push(detail);
      if (!violatedStaff[person.id]) violatedStaff[person.id] = [];
      violatedStaff[person.id].push(detail);
      c1Curr.forEach(item => {
        violatedCells[`${person.id}_${item.dayKey}`] =
          `Regra Violada: ${c1All.length} domingos (E) na competência ${comp1Label} (${detail.dates.join(', ')}). Limite: ${MAX_FEMALE_SUNDAYS_PER_COMPETENCE}.`;
      });
    }

    const c2Curr = collectWorkedSundays(activeGrid, person.id, monthCfg.year, monthCfg.month, 21, monthCfg.daysCount, true);
    const c2Next = collectWorkedSundays(nextGrid, person.id, nextInfo.year, nextInfo.month, 1, Math.min(20, nextInfo.daysCount), false);
    const c2All = [...c2Curr, ...c2Next];

    if (c2All.length > MAX_FEMALE_SUNDAYS_PER_COMPETENCE) {
      const detail = {
        staffId: person.id,
        staffName: person.name,
        compLabel: comp2Label,
        count: c2All.length,
        dates: c2All.map(x => x.dateLabel)
      };
      violations.push(detail);
      if (!violatedStaff[person.id]) violatedStaff[person.id] = [];
      violatedStaff[person.id].push(detail);
      c2Curr.forEach(item => {
        violatedCells[`${person.id}_${item.dayKey}`] =
          `Regra Violada: ${c2All.length} domingos (E) na competência ${comp2Label} (${detail.dates.join(', ')}). Limite: ${MAX_FEMALE_SUNDAYS_PER_COMPETENCE}.`;
      });
    }
  });

  return { violations, violatedCells, violatedStaff };
}

/**
 * Preenche automaticamente escalas de colaboradores com folga fixa semanal
 * (ex.: fixedOffDays: [0, 6] => Sábado e Domingo = 'F', Seg–Sex = 'E')
 * nos dias ainda não preenchidos explicitamente no Firestore.
 * Qualquer alteração manual salva no banco (ex.: FER, FE, HE) é preservada.
 */
export function applyFixedStaffDefaults(grid, sectorKey, monthCfg) {
  const sectorCfg = SECTORS[sectorKey];
  if (!sectorCfg || !monthCfg) return grid || {};
  const fixedStaff = (sectorCfg.staff || []).filter(p => Array.isArray(p.fixedOffDays) && p.fixedOffDays.length);
  if (!fixedStaff.length) return grid || {};

  const out = {};
  Object.entries(grid || {}).forEach(([k, v]) => {
    out[k] = v && typeof v === 'object' ? { ...v } : {};
  });

  const days = buildMonthDays(monthCfg);
  fixedStaff.forEach(person => {
    const offSet = new Set(person.fixedOffDays);
    const existing = out[person.id] || {};
    const merged = { ...existing };
    days.forEach(d => {
      if (!merged[d.key]) {
        merged[d.key] = offSet.has(d.dowIdx) ? 'F' : 'E';
      }
    });
    out[person.id] = merged;
  });
  return out;
}

// ---------- Gerenciamento Dinâmico de Colaboradores por Setor (Firestore) ----------

export const SECTOR_STAFF_KEYS = ['helpdesk', 'teleoperadores', 'sucesso_cliente', 'lideranca'];

const STAFF_ID_PREFIX = {
  helpdesk: 'hd',
  teleoperadores: 'tp',
  sucesso_cliente: 'cs',
  lideranca: 'ld'
};

function cloneStaffMember(p) {
  const copy = {
    id: String(p.id || '').trim(),
    turno: String(p.turno || '').trim(),
    name: String(p.name || '').trim(),
    gender: p.gender === 'F' ? 'F' : 'M'
  };
  if (p.team) copy.team = String(p.team).trim();
  if (Array.isArray(p.aliases) && p.aliases.length) {
    copy.aliases = p.aliases.map(a => String(a || '').trim()).filter(Boolean);
  }
  if (Array.isArray(p.fixedOffDays) && p.fixedOffDays.length) {
    copy.fixedOffDays = [...new Set(p.fixedOffDays.map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 6))].sort((a, b) => a - b);
  }
  return copy;
}

const DEFAULT_SECTOR_STAFF = Object.fromEntries(
  SECTOR_STAFF_KEYS.map(k => [k, (SECTORS[k]?.staff || []).map(cloneStaffMember)])
);

const staffChangeListeners = new Set();

export function getStaffConfigDocId(sectorKey) {
  // Nota: "_staff_sucesso_cliente" casa com ".*_sucesso_cliente$" nas regras do Firestore,
  // preservando o isolamento de permissão por setor sem alterar nenhuma Security Rule.
  return `_staff_${sectorKey}`;
}

export function getDefaultSectorStaff(sectorKey) {
  return (DEFAULT_SECTOR_STAFF[sectorKey] || []).map(cloneStaffMember);
}

export function generateNewStaffId(sectorKey, existingStaff = []) {
  const prefix = STAFF_ID_PREFIX[sectorKey] || 'st';
  const used = new Set((existingStaff || []).map(p => String(p?.id || '').trim()).filter(Boolean));
  let maxNum = 0;
  used.forEach(id => {
    const m = id.match(new RegExp(`^${prefix}(\\d+)$`));
    if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  });
  let candidate = `${prefix}${maxNum + 1}`;
  while (used.has(candidate)) {
    maxNum += 1;
    candidate = `${prefix}${maxNum + 1}`;
  }
  return candidate;
}

export function normalizeStaffList(rawList, sectorKey) {
  const secCfg = SECTORS[sectorKey];
  if (!secCfg || !Array.isArray(rawList)) return [];
  const defaultShift = secCfg.shifts?.[0] || 'Comercial';
  const usedIds = new Set();
  const out = [];

  rawList.forEach(raw => {
    const name = String(raw?.name || '').trim();
    if (!name) return;
    let id = String(raw?.id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
    if (!id || usedIds.has(id)) {
      id = generateNewStaffId(sectorKey, [...out, ...[...usedIds].map(x => ({ id: x }))]);
    }
    usedIds.add(id);

    const turno = String(raw?.turno || '').trim() || defaultShift;
    const gender = String(raw?.gender || '').trim().toUpperCase() === 'F' ? 'F' : 'M';
    const item = { id, turno, name, gender };

    if (secCfg.hasTeam) {
      const team = String(raw?.team || '').trim() || '01';
      item.team = team;
    }

    const aliases = Array.isArray(raw?.aliases)
      ? raw.aliases.map(a => String(a || '').trim()).filter(Boolean)
      : typeof raw?.aliases === 'string'
        ? raw.aliases.split(/[,\n;]+/).map(a => a.trim()).filter(Boolean)
        : [];
    if (aliases.length) item.aliases = [...new Set(aliases)];

    const fixedOffDays = Array.isArray(raw?.fixedOffDays)
      ? [...new Set(raw.fixedOffDays.map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 6))].sort((a, b) => a - b)
      : [];
    if (fixedOffDays.length) item.fixedOffDays = fixedOffDays;

    out.push(item);
  });

  return out;
}

export function applySectorStaffOverride(sectorKey, rawList) {
  if (!SECTORS[sectorKey]) return;
  const normalized = Array.isArray(rawList) && rawList.length
    ? normalizeStaffList(rawList, sectorKey)
    : (Array.isArray(rawList) ? [] : getDefaultSectorStaff(sectorKey));
  SECTORS[sectorKey].staff = normalized;
  staffChangeListeners.forEach(fn => {
    try { fn(sectorKey, normalized); } catch (err) { console.warn('Erro em listener de staff:', err); }
  });
}

export function subscribeStaffChanges(listener) {
  if (typeof listener !== 'function') return () => {};
  staffChangeListeners.add(listener);
  return () => staffChangeListeners.delete(listener);
}


