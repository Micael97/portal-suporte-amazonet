import {
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  updateDoc,
  deleteField,
  arrayUnion
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const MONTHS_CONFIG_DOC_ID = '_config_meses';

const BASE_MONTHS = [
  { key: '2026-12', visibleNow: true },
  { key: '2026-11', visibleNow: true }
];

const FIXED_HOLIDAYS = new Set([
  '01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'
]);

const DOW_LETTERS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const MONTH_SHORT = { 0: 'Jan', 1: 'Fev', 2: 'Mar', 3: 'Abr', 4: 'Mai', 5: 'Jun', 6: 'Jul', 7: 'Ago', 8: 'Set', 9: 'Out', 10: 'Nov', 11: 'Dez' };
const MONTH_FULL = { 0: 'Janeiro', 1: 'Fevereiro', 2: 'Março', 3: 'Abril', 4: 'Maio', 5: 'Junho', 6: 'Julho', 7: 'Agosto', 8: 'Setembro', 9: 'Outubro', 10: 'Novembro', 11: 'Dezembro' };

const HEARTBEAT_MS = 25000;
const LOCK_TIMEOUT_MS = 90000;
const OBSERVER_TIMEOUT_MS = 120000;
const MAX_APPROVED_HISTORY = 200;
const MAX_FEMALE_SUNDAYS_PER_COMPETENCE = 2;

const SHIFT_HOURS = {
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

const CODE_LABELS = {
  '': 'Vazio',
  E: 'E (Escalado)',
  F: 'F (Folga)',
  HE: 'HE (Hora Extra)',
  FE: 'FE (Feriado)',
  FER: 'FER (Férias)'
};

const SECTORS = {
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
      { id: 'ld3', turno: 'Comercial', name: 'Lucas Gabriel Vieira Batisa', aliases: ['Lucas Gabriel', 'Lucas Batista'], gender: 'M' }
    ]
  }
};

function getCurrentYM() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function getNextYM(baseKey = getCurrentYM()) {
  const [y, m] = String(baseKey).split('-').map(Number);
  const dt = new Date(y, (m || 1), 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

function buildMonthCfg(key, visibleNow = false) {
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

function formatMonthOptionLabel(mCfg, isLeaderView) {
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

const DEFAULT_SCHEDULES = {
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

function cloneObj(obj) {
  return JSON.parse(JSON.stringify(obj || {}));
}

function getNextCode(currentCode) {
  const c = String(currentCode || '').trim().toUpperCase();
  if (!c) return 'E';
  if (c === 'E') return 'F';
  if (c === 'F') return 'HE';
  if (c === 'HE') return 'FE';
  if (c === 'FE') return 'FER';
  if (c === 'FER' || c === 'FR') return '';
  return '';
}

const esc = (str) => String(str ?? '').replace(/[&<>"']/g, m => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[m]));

const norm = (str) => String(str ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/\s+/g, ' ')
  .trim();

function fmtDateTimeBR(iso) {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  const d = String(dt.getDate()).padStart(2, '0');
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${d}/${m} às ${hh}:${mm}`;
}

function getFallbackUid() {
  try {
    let id = sessionStorage.getItem('amz_esc_fallback_uid');
    if (!id) {
      id = 'sess_' + Math.random().toString(36).slice(2, 10);
      sessionStorage.setItem('amz_esc_fallback_uid', id);
    }
    return id;
  } catch {
    return 'sess_' + Math.random().toString(36).slice(2, 10);
  }
}

function safeMapKey(uid) {
  return String(uid || '').replace(/[^a-zA-Z0-9_-]/g, '_');
}

function getGoogleWeekNumber(year, month, day) {
  const startUTC = Date.UTC(year, 0, 1);
  const currentUTC = Date.UTC(year, month, day);
  const dayOfYear = Math.floor((currentUTC - startUTC) / 86400000) + 1;
  const jan1Dow = new Date(year, 0, 1).getDay();
  return Math.floor((dayOfYear - 1 + jan1Dow) / 7) + 1;
}

function getAdjacentMonthInfo(year, month, delta) {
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

function buildMonthDays(monthCfg) {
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

function evaluateFemaleSundayViolations(sectorCfg, monthCfg, activeGrid, neighborGrids) {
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
    const list = [];
    for (let d = startD; d <= endD; d++) {
      if (new Date(y, m, d).getDay() !== 0) continue;
      const dk = String(d).padStart(2, '0');
      if (pSched[dk] === 'E') {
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

function getWeekRanges(days) {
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

function parseDelimitedText(text) {
  const firstLine = (text.split(/\r?\n/).find(l => l.trim()) || '');
  const sep = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ';'
    : (firstLine.match(/\t/g) || []).length > 2 ? '\t' : ',';

  const rows = [];
  let row = [], field = '', inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i], next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') { field += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else field += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === sep) {
      row.push(field.trim()); field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && next === '\n') i++;
      row.push(field.trim());
      if (row.some(c => c !== '')) rows.push(row);
      row = []; field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length) {
    row.push(field.trim());
    if (row.some(c => c !== '')) rows.push(row);
  }
  return rows;
}

async function ensureXLSX() {
  if (window.XLSX) return window.XLSX;
  await new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.full.min.js';
    s.onload = resolve;
    s.onerror = () => reject(new Error('Falha ao carregar leitor de Excel (SheetJS).'));
    document.head.appendChild(s);
  });
  return window.XLSX;
}

function normalizeScheduleCode(raw) {
  const v = norm(raw).toUpperCase();
  if (!v) return '';
  if (v === 'E' || v === 'ESC' || v === 'ESCALADO') return 'E';
  if (v === 'F' || v === 'FOLGA') return 'F';
  if (v === 'HE' || v.includes('EXTRA')) return 'HE';
  if (v === 'FE' || v.includes('FERIADO')) return 'FE';
  if (v === 'FER' || v === 'FR' || v.includes('FERIA')) return 'FER';
  return '';
}

function extractVacationDays(raw) {
  const v = norm(raw);
  if (!v.includes('feria')) return 0;
  const m = v.match(/(\d{1,2})\s*dia/);
  return m ? parseInt(m[1], 10) : 1;
}

function fillImportedGridWithE(rawGrid, staffList, monthCfg) {
  const validStaffIds = new Set(staffList.map(p => p.id));
  const out = {};
  Object.entries(rawGrid || {}).forEach(([staffId, dayMap]) => {
    if (!validStaffIds.has(staffId) || !dayMap || typeof dayMap !== 'object') return;
    out[staffId] = {};
    for (let d = 1; d <= monthCfg.daysCount; d++) {
      const dk = String(d).padStart(2, '0');
      const rawVal = dayMap[dk] ?? dayMap[String(d)] ?? '';
      const code = normalizeScheduleCode(rawVal);
      out[staffId][dk] = code || 'E';
    }
  });
  return out;
}

function selectBestMonthSegment(headerRow, dowRow, titleRow, monthCfg) {
  const cells = [];
  (headerRow || []).forEach((cell, cIdx) => {
    const m = String(cell ?? '').trim().match(/^0?([1-9]|[12]\d|3[01])$/);
    if (m) cells.push({ cIdx, dayNum: parseInt(m[1], 10) });
  });
  if (cells.length < 5) return null;

  const segments = [];
  let cur = [];
  cells.forEach(item => {
    if (cur.length && item.dayNum <= cur[cur.length - 1].dayNum) {
      segments.push(cur);
      cur = [];
    }
    cur.push(item);
  });
  if (cur.length) segments.push(cur);

  const targetMonthName = norm(MONTH_FULL[monthCfg.month] || '');
  let bestSeg = null;
  let bestScore = -Infinity;

  segments.forEach(seg => {
    const validSeg = seg.filter(item => item.dayNum >= 1 && item.dayNum <= monthCfg.daysCount);
    if (validSeg.length < 5) return;

    let dowMatches = 0;
    let dowTotal = 0;
    validSeg.forEach(({ cIdx, dayNum }) => {
      const lbl = dowRow && cIdx < dowRow.length ? norm(dowRow[cIdx]).toUpperCase() : '';
      if (['D', 'S', 'T', 'Q'].includes(lbl)) {
        dowTotal++;
        const expected = DOW_LETTERS[new Date(monthCfg.year, monthCfg.month, dayNum).getDay()];
        if (lbl === expected) dowMatches++;
      }
    });

    let score = validSeg.length * 2;
    if (dowTotal > 0) {
      if (dowMatches === dowTotal) {
        score += 100 + dowMatches * 5;
      } else {
        score -= (dowTotal - dowMatches) * 30;
      }
    } else if (titleRow && targetMonthName) {
      const minCol = validSeg[0].cIdx;
      const maxCol = validSeg[validSeg.length - 1].cIdx;
      const hasTitleMatch = titleRow.some((txt, idx) =>
        idx >= Math.max(0, minCol - 2) && idx <= maxCol && norm(txt).includes(targetMonthName)
      );
      if (hasTitleMatch) score += 50;
    }

    if (score > bestScore) {
      bestScore = score;
      bestSeg = validSeg;
    }
  });

  if (!bestSeg || bestScore < 0) return null;

  const dayColMap = {};
  bestSeg.forEach(({ cIdx, dayNum }) => {
    dayColMap[dayNum] = cIdx;
  });
  return dayColMap;
}

function findMatchingStaffInRow(rowNormCells, staffList) {
  const candidateCells = rowNormCells.filter(c => c && c.length >= 4 && !/^\d+$/.test(c));
  if (!candidateCells.length) return null;

  for (const person of staffList) {
    const exactTargets = [norm(person.name), ...(person.aliases || []).map(norm)].filter(Boolean);
    if (candidateCells.some(c => exactTargets.includes(c))) {
      return person;
    }
  }

  for (const cell of candidateCells) {
    const cellTokens = cell.split(' ').filter(t => t.length >= 3);
    if (!cellTokens.length) continue;

    const matches = staffList.filter(person => {
      const nameTokens = norm(person.name).split(' ').filter(Boolean);
      return cellTokens.every(ct => nameTokens.includes(ct));
    });

    if (matches.length === 1) {
      return matches[0];
    }
  }

  return null;
}

function mapRowsToSchedule(rows, staffList, monthCfg) {
  const headerMaps = new Map();

  for (let i = 0; i < rows.length; i++) {
    const dowRow = i + 1 < rows.length ? rows[i + 1] : null;
    const titleRow = i > 0 ? rows[i - 1] : null;
    const dayColMap = selectBestMonthSegment(rows[i], dowRow, titleRow, monthCfg);
    if (dayColMap) {
      headerMaps.set(i, dayColMap);
    }
  }

  if (!headerMaps.size) {
    throw new Error(
      `Não encontrei no arquivo colunas compatíveis com o calendário de ${MONTH_FULL[monthCfg.month]} de ${monthCfg.year}.`
    );
  }

  const newGrid = {};
  const matchedIds = new Set();
  let activeDayMap = null;
  let minDaySeen = Infinity;
  let maxDaySeen = 0;

  for (let i = 0; i < rows.length; i++) {
    if (headerMaps.has(i)) {
      activeDayMap = headerMaps.get(i);
      continue;
    }
    if (!activeDayMap) continue;

    const r = rows[i];
    const rowNormCells = r.map(norm);
    const person = findMatchingStaffInRow(rowNormCells, staffList);
    if (!person) continue;

    matchedIds.add(person.id);
    if (!newGrid[person.id]) newGrid[person.id] = {};

    const sortedDays = Object.entries(activeDayMap)
      .map(([d, cIdx]) => [parseInt(d, 10), cIdx])
      .filter(([d]) => d >= 1 && d <= monthCfg.daysCount)
      .sort((a, b) => a[0] - b[0]);

    if (sortedDays.length) {
      minDaySeen = Math.min(minDaySeen, sortedDays[0][0]);
      maxDaySeen = Math.max(maxDaySeen, sortedDays[sortedDays.length - 1][0]);
    }

    let vacRemain = 0;
    sortedDays.forEach(([dayNum, colIdx]) => {
      const rawVal = colIdx < r.length ? r[colIdx] : '';
      const code = normalizeScheduleCode(rawVal);
      const dk = String(dayNum).padStart(2, '0');

      if (code === 'FER') {
        newGrid[person.id][dk] = 'FER';
        const vDays = extractVacationDays(rawVal);
        if (vDays > 1) vacRemain = vDays - 1;
      } else if (code) {
        newGrid[person.id][dk] = code;
        vacRemain = 0;
      } else if (vacRemain > 0) {
        if (!String(rawVal ?? '').trim()) {
          newGrid[person.id][dk] = 'FER';
          vacRemain--;
        } else {
          vacRemain = 0;
        }
      } else {
        newGrid[person.id][dk] = 'E';
      }
    });
  }

  if (!matchedIds.size) {
    throw new Error('Nenhum colaborador deste setor foi identificado no arquivo enviado.');
  }

  const normalizedGrid = fillImportedGridWithE(newGrid, staffList, monthCfg);
  const dayRangeLabel = minDaySeen <= maxDaySeen
    ? `dias ${String(minDaySeen).padStart(2, '0')} a ${String(maxDaySeen).padStart(2, '0')}`
    : '';

  return { grid: normalizedGrid, matchedStaff: matchedIds.size, dayRangeLabel };
}

function csvCell(val) {
  const s = String(val ?? '');
  if (/[;"\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function buildScheduleCSV(sectorCfg, monthCfg, grid) {
  const days = buildMonthDays(monthCfg);
  const hasExplicitE = Object.values(grid || {}).some(r => Object.values(r || {}).includes('E'));

  const header1 = [];
  const header2 = [];
  if (sectorCfg.hasTeam) { header1.push('Equipe'); header2.push(''); }
  header1.push('Turno', 'Colaborador', ...days.map(d => d.key));
  header2.push('', `${MONTH_FULL[monthCfg.month]} ${monthCfg.year}`, ...days.map(d => d.dow));

  const lines = [
    header1.map(csvCell).join(';'),
    header2.map(csvCell).join(';')
  ];

  sectorCfg.staff.forEach(person => {
    const pSched = grid[person.id] || {};
    const row = [];
    if (sectorCfg.hasTeam) row.push(person.team || '');
    row.push(person.turno || '', person.name || '');

    days.forEach(d => {
      const raw = pSched[d.key] || '';
      const exportVal = (!raw && !hasExplicitE) ? 'E' : raw;
      row.push(exportVal);
    });

    lines.push(row.map(csvCell).join(';'));
  });

  return '\uFEFF' + lines.join('\r\n');
}

function gridUsesExplicitE(grid) {
  return Object.values(grid || {}).some(row => Object.values(row || {}).includes('E'));
}

let activeStopper = null;

export function stopEscalaHelpdesk() {
  if (typeof activeStopper === 'function') {
    const res = activeStopper();
    activeStopper = null;
    return res;
  }
  return Promise.resolve();
}

export function initEscalaHelpdesk({
  db,
  container,
  isLeader = false,
  isCreator = false,
  userRole = '',
  userSector = '',
  userUid = '',
  userName = '',
  userEmail = ''
}) {
  if (!container) return;
  stopEscalaHelpdesk();

  const myUid = String(userUid || getFallbackUid()).trim();
  const myObsKey = safeMapKey(myUid);
  const domName = document.getElementById('user-name')?.textContent?.trim();
  const myName = String(userName || domName || userEmail || 'Líder').trim();
  const normalizedRole = String(userRole || '').trim().toLowerCase();
  const normalizedSector = String(userSector || '').trim().toLowerCase();
  const isSupervisor = normalizedRole === 'supervisor';
  const canManageMonthConfig = isLeader && (isCreator || isSupervisor || normalizedSector !== 'sucesso_cliente');

  const initialSector = (normalizedSector && SECTORS[normalizedSector] && normalizedSector !== 'lideranca')
    ? normalizedSector
    : 'helpdesk';

  let unsubSnapshot = null;
  let unsubMonths = null;
  let heartbeatTimer = null;
  let clockCheckTimer = null;
  let observerTimer = null;
  let lastOpBlockedState = false;
  let neighborFetchToken = 0;

  const state = {
    sector: initialSector,
    monthsList: BASE_MONTHS.map(m => buildMonthCfg(m.key, m.visibleNow)).filter(Boolean),
    monthKey: '2026-12',
    periodFilter: 'all',
    search: '',
    codeFilter: null,
    shiftFilter: null,
    selectedDayKey: String(Math.min(new Date().getDate(), 31)).padStart(2, '0'),
    focusedCell: null,
    hoveredCell: null,
    docExists: false,
    officialGrid: {},
    draftGrid: null,
    neighborGrids: { prev: {}, next: {} },
    hasPendingDraft: false,
    editSession: null,
    observers: {},
    pendingHistory: [],
    approvedHistory: [],
    agentNotice: null,
    maintenanceMode: false,
    maintenanceBy: '',
    maintenanceAt: '',
    showInviteModal: false,
    showHistoryPanel: false,
    lastPingDocKey: ''
  };

  container.innerHTML = `
    <div class="space-y-3 w-full max-w-full overflow-x-hidden">
      <!-- Banner de Mês Futuro (visibilidade p/ operadores — somente Liderança) -->
      <div id="esc-future-month-bar" class="hidden rounded-xl border border-indigo-500/45 bg-indigo-950/40 px-4 py-2.5 text-xs text-indigo-100 flex flex-wrap items-center justify-between gap-2"></div>

      <!-- Banner de Em Produção / Manutenção (somente Operadores) -->
      <div id="esc-prod-banner" class="hidden rounded-xl border border-amber-400/50 bg-amber-950/50 px-4 py-3 text-xs text-amber-100"></div>

      <!-- Notificação para Agentes após aprovação -->
      <div id="esc-agent-notice" class="hidden rounded-xl border border-sky-500/45 bg-sky-950/50 px-4 py-3 text-xs text-sky-100 flex flex-wrap items-center justify-between gap-3"></div>

      <!-- Notificação ao vivo de edição / trava / convite / manutenção (somente Líderes) -->
      <div id="esc-collab-bar" class="hidden rounded-xl border px-4 py-3 text-xs space-y-2"></div>

      <!-- Alerta Visual de Regra Violada (Mulher > 2 domingos 'E' na competência 21 a 20) -->
      <div id="esc-rule-alert" class="hidden rounded-xl border border-rose-500/60 bg-rose-950/45 px-4 py-3 text-xs text-rose-100 space-y-1.5"></div>

      <!-- Barra principal -->
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-3 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
          <div id="esc-sector-tabs" class="flex flex-wrap items-center gap-1.5">
            ${Object.entries(SECTORS).map(([key, cfg]) => `
              <button data-sector="${key}" class="esc-sector-btn px-3 py-1.5 rounded-lg text-xs font-bold transition">
                ${esc(cfg.label)}
              </button>
            `).join('')}
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <select id="esc-month-select" class="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs font-semibold text-slate-200 focus:outline-none focus:border-blue-500"></select>

            ${canManageMonthConfig ? `
              <button id="esc-add-month-btn" type="button"
                class="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white transition"
                title="Criar escala para um novo mês (ex.: Janeiro 2027)">
                + Novo Mês
              </button>
            ` : ''}

            <select id="esc-period-select" class="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs font-semibold text-slate-200 focus:outline-none focus:border-blue-500"></select>

            <div class="relative flex items-center">
              <input id="esc-search" type="text" placeholder="Buscar colaborador..."
                class="w-36 sm:w-44 pl-2.5 pr-6 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500" />
              <button id="esc-clear-filters" type="button" title="Limpar filtros"
                class="hidden absolute right-2 text-slate-400 hover:text-white text-xs font-bold">✕</button>
            </div>

            ${isLeader ? `
              <button id="esc-toggle-edit" type="button"
                class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
                Editar Escala
              </button>
              <button id="esc-maintenance-btn" type="button"
                class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition"
                title="Clique único para ativar ou desativar o modo manutenção (borrado) para operadores neste mês/setor">
                Manutenção
              </button>
              <button id="esc-upload-btn" type="button"
                class="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition">
                Upload Arquivo
              </button>
              <button id="esc-export-csv-btn" type="button"
                class="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-xs font-semibold text-white transition"
                title="Exportar a escala exibida em CSV (com E para Escalado)">
                Exportar CSV
              </button>
              <button id="esc-history-btn" type="button"
                class="px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 transition">
                Histórico (0)
              </button>
              <input id="esc-upload-input" type="file" class="hidden" accept=".xlsx,.xls,.csv,.json,.txt,.tsv,.pdf,.png,.jpg,.jpeg" />
            ` : ''}
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="esc-header-title" class="text-xs sm:text-sm font-extrabold text-white tracking-wide uppercase"></h2>
            <p id="esc-subtitle" class="text-[11px] text-slate-400"></p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <span id="esc-save-status" class="text-[11px] font-bold text-emerald-300"></span>
            <button id="esc-open-day-btn" type="button"
              class="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 hover:border-blue-500 text-xs transition">
              <span class="text-slate-400">Dia:</span>
              <span id="esc-selected-day-lbl" class="font-bold text-amber-300"></span>
              <span id="esc-day-stats" class="px-1.5 py-0.5 rounded bg-slate-800 text-[11px] text-slate-200"></span>
            </button>
          </div>
        </div>

        <div id="esc-upload-feedback" class="hidden rounded-lg px-3 py-2 text-xs border"></div>
      </div>

      <!-- Grade + Legenda -->
      <div class="relative w-full">
        <div id="esc-content-blur-target" class="flex flex-col xl:flex-row gap-3 items-start w-full transition duration-200">
          <div class="w-full xl:flex-1 min-w-0 rounded-xl border border-slate-800 bg-slate-900 overflow-hidden shadow-xl">
            <div class="hidden md:block w-full overflow-hidden">
              <table id="esc-table" class="w-full table-fixed border-collapse"></table>
            </div>
            <div id="esc-mobile-cards" class="md:hidden p-3 space-y-3"></div>
          </div>

          <aside class="w-full xl:w-48 shrink-0 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-3">
            <div class="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
              <div class="bg-slate-800/90 text-white text-center font-extrabold text-xs py-1.5 uppercase tracking-wider">Legenda</div>
              <div class="bg-blue-600/20 border-b border-slate-800 text-blue-300 text-center font-semibold text-[10px] py-1">Clique para filtrar</div>
              <div class="p-2 space-y-1.5">
                <button data-code="E" class="esc-code-btn w-full flex items-center justify-between px-2 py-1.5 rounded-lg border border-slate-800 bg-slate-950/60 hover:bg-slate-800 text-xs transition">
                  <span class="font-extrabold text-emerald-300 w-8 text-center bg-emerald-500/15 rounded border border-emerald-500/35">E</span>
                  <span class="text-slate-300 flex-1 text-left pl-2">Escalado</span>
                  <span id="esc-cnt-E" class="text-[11px] font-bold text-slate-400">0</span>
                </button>
                <button data-code="F" class="esc-code-btn w-full flex items-center justify-between px-2 py-1.5 rounded-lg border border-slate-800 bg-slate-950/60 hover:bg-slate-800 text-xs transition">
                  <span class="font-extrabold text-rose-400 w-8 text-center bg-rose-500/15 rounded border border-rose-500/30">F</span>
                  <span class="text-slate-300 flex-1 text-left pl-2">Folga</span>
                  <span id="esc-cnt-F" class="text-[11px] font-bold text-slate-400">0</span>
                </button>
                <button data-code="HE" class="esc-code-btn w-full flex items-center justify-between px-2 py-1.5 rounded-lg border border-slate-800 bg-slate-950/60 hover:bg-slate-800 text-xs transition">
                  <span class="font-extrabold text-amber-300 w-8 text-center bg-amber-500/15 rounded border border-amber-500/30">HE</span>
                  <span class="text-slate-300 flex-1 text-left pl-2">Hora Extra</span>
                  <span id="esc-cnt-HE" class="text-[11px] font-bold text-slate-400">0</span>
                </button>
                <button data-code="FE" class="esc-code-btn w-full flex items-center justify-between px-2 py-1.5 rounded-lg border border-slate-800 bg-slate-950/60 hover:bg-slate-800 text-xs transition">
                  <span class="font-extrabold text-blue-300 w-8 text-center bg-blue-500/15 rounded border border-blue-500/30">FE</span>
                  <span class="text-slate-300 flex-1 text-left pl-2">Folga Feriado</span>
                  <span id="esc-cnt-FE" class="text-[11px] font-bold text-slate-400">0</span>
                </button>
                <button data-code="FER" class="esc-code-btn w-full flex items-center justify-between px-2 py-1.5 rounded-lg border border-slate-800 bg-slate-950/60 hover:bg-slate-800 text-xs transition">
                  <span class="font-extrabold text-purple-300 w-8 text-center bg-purple-500/15 rounded border border-purple-500/30">FER</span>
                  <span class="text-slate-300 flex-1 text-left pl-2">Férias</span>
                  <span id="esc-cnt-FER" class="text-[11px] font-bold text-slate-400">0</span>
                </button>
                <div class="pt-1.5 mt-1 border-t border-slate-800 space-y-1 text-[10px] text-slate-400">
                  <div class="flex items-center gap-1.5">
                    <span class="w-3 h-3 rounded bg-rose-900/80 border border-rose-500/40 shrink-0"></span>
                    <span>Domingo / Feriado</span>
                  </div>
                  <div class="flex items-center gap-1.5">
                    <span class="w-3 h-3 rounded bg-amber-900/70 border border-amber-400/50 shrink-0"></span>
                    <span>Limite 7º dia (7, 14, 21, 28)</span>
                  </div>
                  <div class="flex items-center gap-1.5">
                    <span class="w-3 h-3 rounded bg-rose-600/30 ring-1 ring-rose-400 shrink-0"></span>
                    <span>Regra Violada (&gt;2 dom. E)</span>
                  </div>
                </div>
              </div>
            </div>

            <div class="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
              <div id="esc-shifts-title" class="bg-slate-800/90 text-white text-center font-extrabold text-xs py-1.5 uppercase tracking-wider">Turnos</div>
              <div class="bg-blue-600/20 border-b border-slate-800 text-blue-300 text-center font-semibold text-[10px] py-1">Clique para filtrar</div>
              <div id="esc-shifts-list" class="p-2 space-y-1.5"></div>
            </div>
          </aside>
        </div>

        <!-- Overlay exibido sobre a escala borrada para operadores -->
        <div id="esc-content-overlay" class="hidden absolute inset-0 z-10 flex items-center justify-center p-4">
          <div class="max-w-md w-full rounded-2xl border border-amber-400/45 bg-[#061024]/92 backdrop-blur-md shadow-2xl p-6 text-center space-y-2.5">
            <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/50 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
              <span class="w-2 h-2 rounded-full bg-amber-400 animate-pulse"></span>
              Em Produção
            </span>
            <h3 id="esc-overlay-title" class="text-base font-extrabold text-white">Escala em Produção / Manutenção</h3>
            <p id="esc-overlay-desc" class="text-xs text-slate-300 leading-relaxed"></p>
          </div>
        </div>
      </div>

      <!-- Painel de Histórico de Movimentação -->
      ${isLeader ? `<div id="esc-history-panel" class="hidden rounded-xl border border-slate-800 bg-slate-900 overflow-hidden"></div>` : ''}
    </div>

    <!-- Modal de Dia / Colaborador -->
    <div id="esc-modal" class="hidden fixed inset-0 bg-slate-950/80 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div class="bg-slate-900 border border-slate-700 rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div class="bg-slate-800 px-4 py-3 flex items-center justify-between border-b border-slate-700">
          <h3 id="esc-modal-title" class="font-bold text-sm text-white"></h3>
          <button id="esc-modal-close" type="button" class="text-slate-400 hover:text-white font-bold text-base">✕</button>
        </div>
        <div id="esc-modal-body" class="p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs"></div>
      </div>
    </div>

    <!-- Modal de Convite para Coedição -->
    ${isLeader ? `
      <div id="esc-invite-modal" class="hidden fixed inset-0 bg-slate-950/80 backdrop-blur-xs z-[60] flex items-center justify-center p-4">
        <div class="bg-slate-900 border border-sky-500/35 rounded-xl shadow-2xl w-full max-w-md overflow-hidden">
          <div class="bg-slate-800 px-4 py-3 flex items-center justify-between border-b border-slate-700">
            <h3 class="font-bold text-sm text-white">Convidar Líderes para Edição</h3>
            <button id="esc-invite-close" type="button" class="text-slate-400 hover:text-white font-bold text-base">✕</button>
          </div>
          <div id="esc-invite-body" class="p-4 space-y-3 text-xs"></div>
        </div>
      </div>
    ` : ''}

    <!-- Modal + Novo Mês -->
    ${canManageMonthConfig ? `
      <div id="esc-new-month-modal" class="hidden fixed inset-0 bg-slate-950/80 backdrop-blur-xs z-[65] flex items-center justify-center p-4">
        <div class="bg-slate-900 border border-indigo-500/40 rounded-xl shadow-2xl w-full max-w-md overflow-hidden">
          <div class="bg-slate-800 px-4 py-3 flex items-center justify-between border-b border-slate-700">
            <h3 class="font-bold text-sm text-white">Adicionar Novo Mês de Escala</h3>
            <button id="esc-nm-close" type="button" class="text-slate-400 hover:text-white font-bold text-base">✕</button>
          </div>
          <form id="esc-nm-form" class="p-4 space-y-3 text-xs">
            <div>
              <label for="esc-nm-input" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Selecione o Mês e Ano</label>
              <input id="esc-nm-input" type="month" required
                class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100" />
            </div>
            <label class="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-800 bg-slate-950/60 cursor-pointer">
              <input id="esc-nm-visible" type="checkbox" class="mt-0.5 accent-emerald-500" />
              <span class="text-[11px] text-slate-300 leading-snug">
                <strong class="text-white block">Liberar imediatamente para operadores</strong>
                Desmarcado (padrão): o mês fica em aprovação apenas para a liderança e só aparece para operadores quando o mês começar ou quando você clicar em <strong>"Liberar p/ Operadores Agora"</strong>.
              </span>
            </label>
            <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button id="esc-nm-cancel" type="button" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold">Cancelar</button>
              <button type="submit" class="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold">Criar Mês</button>
            </div>
          </form>
        </div>
      </div>
    ` : ''}
  `;

  const tableEl = container.querySelector('#esc-table');
  const mobileEl = container.querySelector('#esc-mobile-cards');
  const monthSelect = container.querySelector('#esc-month-select');
  const addMonthBtn = container.querySelector('#esc-add-month-btn');
  const newMonthModal = container.querySelector('#esc-new-month-modal');
  const newMonthForm = container.querySelector('#esc-nm-form');
  const newMonthInput = container.querySelector('#esc-nm-input');
  const newMonthVisible = container.querySelector('#esc-nm-visible');
  const futureMonthBarEl = container.querySelector('#esc-future-month-bar');
  const periodSelect = container.querySelector('#esc-period-select');
  const shiftsListEl = container.querySelector('#esc-shifts-list');
  const shiftsTitleEl = container.querySelector('#esc-shifts-title');
  const headerTitleEl = container.querySelector('#esc-header-title');
  const subtitleEl = container.querySelector('#esc-subtitle');
  const feedbackEl = container.querySelector('#esc-upload-feedback');
  const saveStatusEl = container.querySelector('#esc-save-status');
  const prodBannerEl = container.querySelector('#esc-prod-banner');
  const collabBarEl = container.querySelector('#esc-collab-bar');
  const ruleAlertEl = container.querySelector('#esc-rule-alert');
  const agentNoticeEl = container.querySelector('#esc-agent-notice');
  const blurTargetEl = container.querySelector('#esc-content-blur-target');
  const overlayEl = container.querySelector('#esc-content-overlay');
  const overlayTitleEl = container.querySelector('#esc-overlay-title');
  const overlayDescEl = container.querySelector('#esc-overlay-desc');
  const openDayBtn = container.querySelector('#esc-open-day-btn');
  const historyPanelEl = container.querySelector('#esc-history-panel');
  const historyBtn = container.querySelector('#esc-history-btn');
  const editBtn = container.querySelector('#esc-toggle-edit');
  const maintBtn = container.querySelector('#esc-maintenance-btn');
  const uploadBtn = container.querySelector('#esc-upload-btn');
  const exportCsvBtn = container.querySelector('#esc-export-csv-btn');
  const uploadInput = container.querySelector('#esc-upload-input');
  const modalEl = container.querySelector('#esc-modal');
  const modalTitleEl = container.querySelector('#esc-modal-title');
  const modalBodyEl = container.querySelector('#esc-modal-body');
  const inviteModalEl = container.querySelector('#esc-invite-modal');
  const inviteBodyEl = container.querySelector('#esc-invite-body');

  const getDocKey = () => `${state.monthKey}_${state.sector}`;
  const getDocRef = (key = getDocKey()) => doc(db, 'escalas_mensais', key);
  const getSectorCfg = () => SECTORS[state.sector] || SECTORS.helpdesk;

  function getAvailableMonthsForUser() {
    const curYM = getCurrentYM();
    const list = state.monthsList.filter(m => isLeader || m.key <= curYM || m.visibleNow);
    return list.length ? list : [buildMonthCfg('2026-12', true)];
  }

  function getMonthCfg() {
    const avail = getAvailableMonthsForUser();
    return avail.find(m => m.key === state.monthKey) || avail[0];
  }

  function renderMonthSelector() {
    const avail = getAvailableMonthsForUser();
    if (!avail.some(m => m.key === state.monthKey)) {
      state.monthKey = avail[0].key;
    }
    monthSelect.innerHTML = avail
      .map(m => `<option value="${m.key}">${esc(formatMonthOptionLabel(m, isLeader))}</option>`)
      .join('');
    monthSelect.value = state.monthKey;
  }

  async function saveMonthsConfigToFirestore(nextMonthsArray) {
    if (!db || !canManageMonthConfig) return;
    const payload = {
      months: nextMonthsArray.map(m => ({
        key: m.key,
        visibleNow: Boolean(m.visibleNow)
      })),
      updatedBy: myName,
      updatedAt: new Date().toISOString()
    };
    await setDoc(doc(db, 'escalas_mensais', MONTHS_CONFIG_DOC_ID), payload, { merge: true });
  }

  async function createNewMonth(ymKey, visibleNow) {
    const cfg = buildMonthCfg(ymKey, visibleNow);
    if (!cfg) {
      showFeedback('err', 'Mês inválido.');
      return;
    }
    const map = new Map(state.monthsList.map(m => [m.key, m]));
    map.set(cfg.key, cfg);
    const merged = [...map.values()].sort((a, b) => b.key.localeCompare(a.key));

    try {
      await saveMonthsConfigToFirestore(merged);
      state.monthsList = merged;
      state.monthKey = cfg.key;
      state.periodFilter = 'all';
      renderMonthSelector();
      subscribeCurrentSchedule();
      showFeedback(
        'ok',
        visibleNow
          ? `Mês ${cfg.baseLabel} adicionado e já liberado para os operadores.`
          : `Mês ${cfg.baseLabel} adicionado em aprovação (oculto para operadores até o mês iniciar ou até você liberar).`
      );
    } catch (err) {
      showFeedback('err', `Erro ao salvar novo mês: ${err.message}`);
    }
  }

  async function toggleCurrentMonthVisibility() {
    if (!canManageMonthConfig) return;
    const mCfg = getMonthCfg();
    const nextVal = !mCfg.visibleNow;
    const updated = state.monthsList.map(m => (m.key === mCfg.key ? { ...m, visibleNow: nextVal } : m));
    try {
      await saveMonthsConfigToFirestore(updated);
      state.monthsList = updated;
      renderMonthSelector();
      render();
      showFeedback(
        nextVal ? 'ok' : 'warn',
        nextVal
          ? `${mCfg.baseLabel} liberado imediatamente para visualização dos operadores.`
          : `${mCfg.baseLabel} ocultado novamente para operadores (aparecerá automaticamente na virada do mês).`
      );
    } catch (err) {
      showFeedback('err', `Erro ao alterar visibilidade do mês: ${err.message}`);
    }
  }

  function subscribeMonthsConfig() {
    renderMonthSelector();
    if (!db) return;
    unsubMonths = onSnapshot(doc(db, 'escalas_mensais', MONTHS_CONFIG_DOC_ID), (snap) => {
      const map = new Map(BASE_MONTHS.map(m => [m.key, buildMonthCfg(m.key, m.visibleNow)]));
      if (snap.exists() && Array.isArray(snap.data()?.months)) {
        snap.data().months.forEach(item => {
          const parsed = buildMonthCfg(item.key, item.visibleNow);
          if (parsed) map.set(parsed.key, parsed);
        });
      }
      state.monthsList = [...map.values()].sort((a, b) => b.key.localeCompare(a.key));
      const prevKey = state.monthKey;
      renderMonthSelector();
      if (prevKey !== state.monthKey) {
        subscribeCurrentSchedule();
      } else {
        render();
      }
    }, (err) => {
      console.warn('Aviso ao ouvir _config_meses:', err.message);
    });
  }

  function renderFutureMonthBar() {
    if (!isLeader) {
      futureMonthBarEl.classList.add('hidden');
      return;
    }
    const mCfg = getMonthCfg();
    const isFuture = mCfg.key > getCurrentYM();
    if (!isFuture) {
      futureMonthBarEl.classList.add('hidden');
      return;
    }

    const firstDayLabel = `01/${String(mCfg.month + 1).padStart(2, '0')}/${mCfg.year}`;
    if (mCfg.visibleNow) {
      futureMonthBarEl.className = 'rounded-xl border border-emerald-500/45 bg-emerald-950/35 px-4 py-2.5 text-xs text-emerald-100 flex flex-wrap items-center justify-between gap-2';
      futureMonthBarEl.innerHTML = `
        <span>✅ <strong>${esc(mCfg.baseLabel)}</strong> está <strong>liberado antecipadamente</strong> no seletor dos operadores.</span>
        ${canManageMonthConfig ? `
          <button id="esc-toggle-month-vis" type="button"
            class="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] font-bold text-slate-200 transition">
            Ocultar até ${firstDayLabel}
          </button>` : ''}
      `;
    } else {
      futureMonthBarEl.className = 'rounded-xl border border-indigo-500/45 bg-indigo-950/40 px-4 py-2.5 text-xs text-indigo-100 flex flex-wrap items-center justify-between gap-2';
      futureMonthBarEl.innerHTML = `
        <span>🔒 <strong>${esc(mCfg.baseLabel)} (Em aprovação)</strong> — Oculto para operadores. Aparecerá automaticamente em <strong>${firstDayLabel}</strong> ou quando você liberar.</span>
        ${canManageMonthConfig ? `
          <button id="esc-toggle-month-vis" type="button"
            class="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[11px] font-bold text-white transition">
            Liberar p/ Operadores Agora
          </button>` : ''}
      `;
    }
    futureMonthBarEl.classList.remove('hidden');
    futureMonthBarEl.querySelector('#esc-toggle-month-vis')?.addEventListener('click', () => toggleCurrentMonthVisibility());
  }

  function canManageSector(sectorKey = state.sector) {
    if (!isLeader) return false;
    if (isCreator || isSupervisor) return true;
    if (sectorKey === 'sucesso_cliente') {
      return normalizedSector === 'sucesso_cliente';
    }
    return normalizedSector !== 'sucesso_cliente';
  }

  function isSessionAlive(sess = state.editSession) {
    if (!sess || !sess.active || !sess.holderUid) return false;
    const hb = Number(sess.lastHeartbeat) || 0;
    return (Date.now() - hb) < LOCK_TIMEOUT_MS;
  }

  function isSessionStale(sess = state.editSession) {
    if (!sess || !sess.active || !sess.holderUid) return false;
    const hb = Number(sess.lastHeartbeat) || 0;
    return (Date.now() - hb) >= LOCK_TIMEOUT_MS;
  }

  function isOperatorBlocked() {
    return !isLeader && (state.maintenanceMode || isSessionAlive());
  }

  function getMyRoleInSession() {
    if (!isLeader) return 'agent';
    if (!canManageSector()) return 'readonly_leader';
    const sess = state.editSession;
    if (!isSessionAlive(sess)) return 'idle';
    if (sess.holderUid === myUid) return 'holder';
    const invitedList = Array.isArray(sess.invited) ? sess.invited : [];
    const invitedUids = Array.isArray(sess.invitedUids) ? sess.invitedUids : [];
    const explicitlyInvited = invitedUids.includes(myUid) || invitedList.some(i => i.uid === myUid);
    if (sess.inviteAllLeaders || explicitlyInvited) return 'coeditor';
    return 'observer';
  }

  function canIEditNow() {
    const r = getMyRoleInSession();
    return r === 'holder' || r === 'coeditor';
  }

  function canToggleMaintenance() {
    if (!canManageSector()) return false;
    if (isCreator) return true;
    return getMyRoleInSession() !== 'observer';
  }

  function getDisplayedGrid() {
    if (canManageSector() && state.draftGrid) return state.draftGrid;
    return state.officialGrid;
  }

  function showFeedback(type, msg) {
    const styles = {
      ok: 'bg-emerald-950/50 border-emerald-700 text-emerald-200',
      warn: 'bg-amber-950/50 border-amber-700 text-amber-200',
      err: 'bg-rose-950/50 border-rose-700 text-rose-200'
    };
    feedbackEl.className = `rounded-lg px-3 py-2 text-xs border ${styles[type] || styles.warn}`;
    feedbackEl.textContent = msg;
    feedbackEl.classList.remove('hidden');
  }

  function setStatusText(txt, clearAfterMs = 0) {
    if (!saveStatusEl) return;
    saveStatusEl.textContent = txt;
    if (clearAfterMs > 0) {
      setTimeout(() => {
        if (saveStatusEl && saveStatusEl.textContent === txt) saveStatusEl.textContent = '';
      }, clearAfterMs);
    }
  }

  function stopTimers() {
    if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
    if (observerTimer) { clearInterval(observerTimer); observerTimer = null; }
  }

  function startHeartbeat(docKey) {
    stopTimers();
    if (!db || !canManageSector()) return;
    heartbeatTimer = setInterval(async () => {
      if (getDocKey() !== docKey || getMyRoleInSession() !== 'holder') {
        stopTimers();
        return;
      }
      try {
        await updateDoc(getDocRef(docKey), { 'editSession.lastHeartbeat': Date.now() });
      } catch (err) {
        console.warn('Falha no heartbeat da escala:', err.message);
      }
    }, HEARTBEAT_MS);
  }

  async function pingObserverPresence(docKey) {
    if (!db || !canManageSector() || !state.docExists) return;
    const role = getMyRoleInSession();
    if (role !== 'observer' && role !== 'coeditor') return;
    try {
      await updateDoc(getDocRef(docKey), {
        [`observers.${myObsKey}`]: { uid: myUid, name: myName, lastSeen: Date.now() }
      });
    } catch (err) {
      console.warn('Falha ao registrar presença de observador:', err.message);
    }
  }

  function syncObserverTimer() {
    const role = getMyRoleInSession();
    const docKey = getDocKey();
    if ((role === 'observer' || role === 'coeditor') && isSessionAlive()) {
      if (!observerTimer || state.lastPingDocKey !== docKey) {
        if (observerTimer) clearInterval(observerTimer);
        state.lastPingDocKey = docKey;
        pingObserverPresence(docKey);
        observerTimer = setInterval(() => pingObserverPresence(docKey), 45000);
      }
    } else if (observerTimer) {
      clearInterval(observerTimer);
      observerTimer = null;
      state.lastPingDocKey = '';
    }
  }

  async function loadNeighborMonths() {
    const token = ++neighborFetchToken;
    const monthCfg = getMonthCfg();
    const sector = state.sector;
    const prevKey = `${getAdjacentMonthInfo(monthCfg.year, monthCfg.month, -1).key}_${sector}`;
    const nextKey = `${getAdjacentMonthInfo(monthCfg.year, monthCfg.month, +1).key}_${sector}`;

    const extractGrid = (snap, fallbackKey) => {
      if (snap && snap.exists()) {
        const data = snap.data() || {};
        if (canManageSector(sector) && data.draftGrid) return cloneObj(data.draftGrid);
        if (data.grid) return cloneObj(data.grid);
      }
      return cloneObj(DEFAULT_SCHEDULES[fallbackKey] || {});
    };

    if (!db) {
      state.neighborGrids = {
        prev: cloneObj(DEFAULT_SCHEDULES[prevKey] || {}),
        next: cloneObj(DEFAULT_SCHEDULES[nextKey] || {})
      };
      render();
      return;
    }

    try {
      const [prevSnap, nextSnap] = await Promise.all([
        getDoc(getDocRef(prevKey)).catch(() => null),
        getDoc(getDocRef(nextKey)).catch(() => null)
      ]);
      if (token !== neighborFetchToken) return;
      state.neighborGrids = {
        prev: extractGrid(prevSnap, prevKey),
        next: extractGrid(nextSnap, nextKey)
      };
      render();
    } catch (err) {
      console.warn('Falha ao carregar meses vizinhos para competência:', err.message);
    }
  }

  async function toggleMaintenanceMode() {
    if (!db || !canManageSector()) return;
    if (!canToggleMaintenance()) {
      showFeedback('warn', `${state.editSession?.holderName || 'Outro líder'} está editando esta escala. Aguarde ou solicite convite.`);
      return;
    }

    const nextVal = !state.maintenanceMode;
    const nowISO = new Date().toISOString();
    const mCfg = getMonthCfg();
    const logEntry = {
      id: `${Date.now()}_maint`,
      at: nowISO,
      byUid: myUid,
      byName: myName,
      type: 'maintenance',
      staffName: 'Modo Manutenção',
      dayLabel: mCfg.baseLabel,
      from: state.maintenanceMode ? 'Ativo' : 'Desativado',
      to: nextVal ? 'Ativo' : 'Desativado',
      summary: nextVal
        ? `Ativou o modo manutenção (visualização borrada para operadores em ${getSectorCfg().label} — ${mCfg.baseLabel}).`
        : `Desativou o modo manutenção e liberou a visualização para operadores.`
    };

    const mergedHistory = [...(state.approvedHistory || []), logEntry].slice(-MAX_APPROVED_HISTORY);
    try {
      setStatusText(nextVal ? 'Ativando manutenção...' : 'Desativando manutenção...');
      if (state.docExists) {
        const updatePayload = {
          maintenanceMode: nextVal,
          history: mergedHistory,
          updatedAt: nowISO,
          maintenanceBy: nextVal ? myName : deleteField(),
          maintenanceAt: nextVal ? nowISO : deleteField()
        };
        await updateDoc(getDocRef(), updatePayload);
      } else {
        const createPayload = {
          monthKey: state.monthKey,
          sector: state.sector,
          grid: cloneObj(state.officialGrid),
          maintenanceMode: nextVal,
          history: mergedHistory,
          updatedAt: nowISO
        };
        if (nextVal) {
          createPayload.maintenanceBy = myName;
          createPayload.maintenanceAt = nowISO;
        }
        await setDoc(getDocRef(), createPayload);
        state.docExists = true;
      }
      setStatusText(nextVal ? 'Manutenção ativa ✓' : 'Visualização liberada ✓', 2200);
      showFeedback(
        nextVal ? 'warn' : 'ok',
        nextVal
          ? 'Modo Manutenção ativado: operadores veem a escala borrada e em produção neste mês/setor.'
          : 'Modo Manutenção desativado: visualização liberada para os operadores.'
      );
    } catch (err) {
      showFeedback('err', `Erro ao alterar modo manutenção: ${err.message}`);
      setStatusText('');
    }
  }

  async function startEditSession(forceTakeover = false) {
    if (!db || !canManageSector()) return;
    const docKey = getDocKey();
    const activeForeign = isSessionAlive() && state.editSession.holderUid !== myUid;

    if (activeForeign) {
      if (!forceTakeover || !isCreator) {
        showFeedback('warn', `${state.editSession.holderName} já está editando esta escala.`);
        return;
      }
      if (!window.confirm(
        `${state.editSession.holderName} está editando esta escala agora.\n\n` +
        `Como O Criador, deseja assumir a titularidade imediatamente? O rascunho atual será mantido sem perda de dados.`
      )) {
        return;
      }
    }

    const baseOfficial = cloneObj(state.officialGrid);
    const baseDraft = state.draftGrid ? cloneObj(state.draftGrid) : cloneObj(baseOfficial);
    const nowISO = new Date().toISOString();
    const prevHolderName = state.editSession?.holderName || 'outro líder';

    const actionMsg = activeForeign
      ? `${myName} (O Criador) assumiu a edição em andamento de ${prevHolderName}.`
      : forceTakeover
        ? `${myName} assumiu a edição após inatividade.`
        : `${myName} iniciou a edição da escala.`;

    const newSession = {
      active: true,
      holderUid: myUid,
      holderName: myName,
      startedAt: nowISO,
      lastHeartbeat: Date.now(),
      invited: [],
      invitedUids: [],
      inviteAllLeaders: false,
      requests: [],
      lastAction: actionMsg,
      lastActionBy: myName,
      lastActionAt: nowISO,
      lastCell: null
    };

    try {
      setStatusText('Abrindo edição...');
      if (state.docExists) {
        const updatePayload = {
          draftGrid: baseDraft,
          hasPendingDraft: state.hasPendingDraft || false,
          editSession: newSession,
          updatedAt: nowISO
        };
        if (activeForeign) {
          updatePayload.pendingHistory = arrayUnion({
            id: `${Date.now()}_takeover`,
            at: nowISO,
            byUid: myUid,
            byName: myName,
            type: 'takeover',
            staffName: 'Sessão de Edição',
            dayLabel: getMonthCfg().baseLabel,
            from: prevHolderName,
            to: myName,
            summary: actionMsg
          });
        }
        await updateDoc(getDocRef(docKey), updatePayload);
      } else {
        await setDoc(getDocRef(docKey), {
          monthKey: state.monthKey,
          sector: state.sector,
          grid: baseOfficial,
          draftGrid: baseDraft,
          hasPendingDraft: false,
          editSession: newSession,
          pendingHistory: [],
          history: [],
          updatedAt: nowISO
        });
        state.docExists = true;
      }
      startHeartbeat(docKey);
      setStatusText('Modo Edição ativo ✓', 2000);
    } catch (err) {
      showFeedback('err', `Erro ao iniciar edição: ${err.message}`);
      setStatusText('');
    }
  }

  async function pauseEditSession(targetDocKey = getDocKey()) {
    stopTimers();
    if (!db || !isLeader) return;
    const sess = state.editSession;
    if (!sess || !sess.active || sess.holderUid !== myUid) return;

    const nowISO = new Date().toISOString();
    try {
      await updateDoc(getDocRef(targetDocKey), {
        'editSession.active': false,
        'editSession.lastAction': `${myName} pausou a edição.`,
        'editSession.lastActionAt': nowISO,
        'editSession.lastCell': null,
        observers: deleteField()
      });
    } catch (err) {
      console.warn('Erro ao liberar trava da escala:', err.message);
    }
  }

  async function leaveCoEditing() {
    if (!db || !canManageSector() || !isSessionAlive()) return;
    const invited = (state.editSession.invited || []).filter(i => i.uid !== myUid);
    const invitedUids = invited.map(i => i.uid);
    try {
      await updateDoc(getDocRef(), {
        'editSession.invited': invited,
        'editSession.invitedUids': invitedUids,
        [`observers.${myObsKey}`]: deleteField()
      });
      showFeedback('ok', 'Você saiu da coedição.');
    } catch (err) {
      showFeedback('err', `Erro ao sair da coedição: ${err.message}`);
    }
  }

  async function requestEditInvite() {
    if (!db || !canManageSector() || !isSessionAlive()) return;
    const currentReqs = Array.isArray(state.editSession.requests) ? state.editSession.requests : [];
    if (currentReqs.some(r => r.uid === myUid)) {
      showFeedback('warn', 'Sua solicitação já foi enviada. Aguarde o líder titular aprovar.');
      return;
    }
    try {
      await updateDoc(getDocRef(), {
        'editSession.requests': arrayUnion({ uid: myUid, name: myName, at: new Date().toISOString() }),
        [`observers.${myObsKey}`]: { uid: myUid, name: myName, lastSeen: Date.now() }
      });
      showFeedback('ok', `Solicitação enviada para ${state.editSession.holderName}.`);
    } catch (err) {
      showFeedback('err', `Erro ao solicitar convite: ${err.message}`);
    }
  }

  async function inviteLeaderToEdit(targetUid, targetName) {
    if (!db || !canManageSector() || getMyRoleInSession() !== 'holder') return;
    const invited = Array.isArray(state.editSession.invited) ? [...state.editSession.invited] : [];
    if (!invited.some(i => i.uid === targetUid)) {
      invited.push({ uid: targetUid, name: targetName });
    }
    const invitedUids = invited.map(i => i.uid);
    const requests = (state.editSession.requests || []).filter(r => r.uid !== targetUid);
    try {
      await updateDoc(getDocRef(), {
        'editSession.invited': invited,
        'editSession.invitedUids': invitedUids,
        'editSession.requests': requests,
        'editSession.lastAction': `${myName} convidou ${targetName} para editar junto.`,
        'editSession.lastActionAt': new Date().toISOString()
      });
      showFeedback('ok', `${targetName} foi convidado(a) e já pode editar junto.`);
    } catch (err) {
      showFeedback('err', `Erro ao convidar líder: ${err.message}`);
    }
  }

  async function revokeLeaderInvite(targetUid, targetName) {
    if (!db || !canManageSector() || getMyRoleInSession() !== 'holder') return;
    const invited = (state.editSession.invited || []).filter(i => i.uid !== targetUid);
    const invitedUids = invited.map(i => i.uid);
    try {
      await updateDoc(getDocRef(), {
        'editSession.invited': invited,
        'editSession.invitedUids': invitedUids,
        'editSession.lastAction': `${myName} removeu ${targetName} da coedição.`,
        'editSession.lastActionAt': new Date().toISOString()
      });
    } catch (err) {
      showFeedback('err', `Erro ao remover coeditor: ${err.message}`);
    }
  }

  async function toggleInviteAllLeaders() {
    if (!db || !canManageSector() || getMyRoleInSession() !== 'holder') return;
    const nextVal = !state.editSession.inviteAllLeaders;
    try {
      await updateDoc(getDocRef(), {
        'editSession.inviteAllLeaders': nextVal,
        'editSession.lastAction': nextVal
          ? `${myName} liberou a coedição para os gestores autorizados deste setor.`
          : `${myName} fechou a coedição aberta.`,
        'editSession.lastActionAt': new Date().toISOString()
      });
    } catch (err) {
      showFeedback('err', `Erro ao alterar convite: ${err.message}`);
    }
  }

  async function applyCellChange(staffId, dayKey, forcedCode = undefined) {
    if (!db || !canIEditNow()) return;
    const sectorCfg = getSectorCfg();
    const monthCfg = getMonthCfg();
    const person = sectorCfg.staff.find(p => p.id === staffId);
    const staffName = person ? person.name : staffId;
    const dayLabel = `${dayKey}/${MONTH_SHORT[monthCfg.month]}`;

    const baseDraft = state.draftGrid ? cloneObj(state.draftGrid) : cloneObj(state.officialGrid);
    if (!baseDraft[staffId]) baseDraft[staffId] = {};
    const prevCode = baseDraft[staffId][dayKey] || '';
    const nextCode = forcedCode !== undefined ? forcedCode : getNextCode(prevCode);

    if (nextCode === prevCode) return;

    if (nextCode) baseDraft[staffId][dayKey] = nextCode;
    else delete baseDraft[staffId][dayKey];

    state.draftGrid = baseDraft;
    state.hasPendingDraft = true;
    render();

    const nowISO = new Date().toISOString();
    const fromLbl = CODE_LABELS[prevCode] ?? (prevCode || 'Vazio');
    const toLbl = CODE_LABELS[nextCode] ?? (nextCode || 'Vazio');
    const actionText = `${staffName} (${dayLabel}): ${fromLbl} → ${toLbl}`;

    const logEntry = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      at: nowISO,
      byUid: myUid,
      byName: myName,
      type: 'cell',
      staffName,
      dayLabel,
      from: fromLbl,
      to: toLbl,
      summary: actionText
    };

    try {
      setStatusText('Sincronizando...');
      await updateDoc(getDocRef(), {
        [`draftGrid.${staffId}.${dayKey}`]: nextCode ? nextCode : deleteField(),
        hasPendingDraft: true,
        'editSession.lastHeartbeat': Date.now(),
        'editSession.lastAction': `${myName} alterou ${actionText}`,
        'editSession.lastActionBy': myName,
        'editSession.lastActionAt': nowISO,
        'editSession.lastCell': { staffId, dayKey },
        pendingHistory: arrayUnion(logEntry),
        updatedAt: nowISO
      });
      setStatusText('Rascunho salvo ✓', 1500);
    } catch (err) {
      showFeedback('err', `Erro ao sincronizar alteração: ${err.message}`);
      setStatusText('Erro ao salvar');
    }
  }

  async function saveBulkDraft(newGrid, summaryText) {
    if (!db || !canManageSector()) return;
    if (isSessionAlive() && !canIEditNow()) {
      showFeedback('warn', `${state.editSession.holderName} está editando esta escala. ${isCreator ? 'Clique em "Sobrescrever e Assumir" antes de importar.' : 'Aguarde ou solicite convite.'}`);
      return;
    }

    const nowISO = new Date().toISOString();
    const logEntry = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      at: nowISO,
      byUid: myUid,
      byName: myName,
      type: 'bulk',
      staffName: 'Escala Completa',
      dayLabel: getMonthCfg().baseLabel,
      from: 'Anterior',
      to: 'Importado/Restaurado',
      summary: summaryText
    };

    const existingInvited = Array.isArray(state.editSession?.invited) ? state.editSession.invited : [];
    const sessionPayload = isSessionAlive()
      ? {
          ...state.editSession,
          invited: existingInvited,
          invitedUids: existingInvited.map(i => i.uid),
          lastHeartbeat: Date.now(),
          lastAction: `${myName}: ${summaryText}`,
          lastActionBy: myName,
          lastActionAt: nowISO,
          lastCell: null
        }
      : {
          active: true,
          holderUid: myUid,
          holderName: myName,
          startedAt: nowISO,
          lastHeartbeat: Date.now(),
          invited: [],
          invitedUids: [],
          inviteAllLeaders: false,
          requests: [],
          lastAction: `${myName}: ${summaryText}`,
          lastActionBy: myName,
          lastActionAt: nowISO,
          lastCell: null
        };

    try {
      setStatusText('Salvando rascunho...');
      if (state.docExists) {
        await updateDoc(getDocRef(), {
          monthKey: state.monthKey,
          sector: state.sector,
          draftGrid: cloneObj(newGrid),
          hasPendingDraft: true,
          editSession: sessionPayload,
          pendingHistory: arrayUnion(logEntry),
          updatedAt: nowISO
        });
      } else {
        await setDoc(getDocRef(), {
          monthKey: state.monthKey,
          sector: state.sector,
          grid: cloneObj(state.officialGrid),
          draftGrid: cloneObj(newGrid),
          hasPendingDraft: true,
          editSession: sessionPayload,
          pendingHistory: [logEntry],
          history: [],
          updatedAt: nowISO
        });
        state.docExists = true;
      }
      if (sessionPayload.holderUid === myUid) startHeartbeat(getDocKey());
      setStatusText('Rascunho pronto p/ aprovação ✓', 2500);
    } catch (err) {
      showFeedback('err', `Erro ao salvar rascunho: ${err.message}`);
      setStatusText('');
    }
  }

  async function approveAndPublish() {
    if (!db || !canManageSector()) return;
    const role = getMyRoleInSession();
    if (isSessionAlive() && role !== 'holder' && !isCreator) {
      showFeedback('warn', `Apenas ${state.editSession.holderName} (titular da edição) pode aprovar e publicar esta sessão.`);
      return;
    }

    const finalGrid = state.draftGrid ? cloneObj(state.draftGrid) : cloneObj(state.officialGrid);
    const pending = Array.isArray(state.pendingHistory) ? state.pendingHistory : [];
    const mCfg = getMonthCfg();
    const maintNote = state.maintenanceMode ? '\nO modo Manutenção será desativado automaticamente.' : '';

    if (!window.confirm(
      `Aprovar e publicar esta escala (${mCfg.baseLabel})?\n\n` +
      `Alterações registradas neste lote: ${pending.length}.${maintNote}`
    )) {
      return;
    }

    const nowISO = new Date().toISOString();
    const stamped = pending.map(item => ({
      ...item,
      approvedBy: myName,
      approvedAt: nowISO
    }));

    const approvalEntry = {
      id: `${Date.now()}_appr`,
      at: nowISO,
      byUid: myUid,
      byName: myName,
      type: 'approval',
      staffName: 'Publicação Oficial',
      dayLabel: mCfg.baseLabel,
      from: 'Rascunho',
      to: 'Aprovado',
      summary: `Escala aprovada e publicada por ${myName} (${pending.length} movimentação(ões))${state.maintenanceMode ? ' • Manutenção encerrada' : ''}.`,
      approvedBy: myName,
      approvedAt: nowISO
    };

    const mergedHistory = [...(state.approvedHistory || []), ...stamped, approvalEntry]
      .slice(-MAX_APPROVED_HISTORY);

    const affectedNames = [...new Set(pending.filter(p => p.type === 'cell').map(p => p.staffName).filter(Boolean))].slice(0, 6);
    const agentNotice = {
      id: `${Date.now()}`,
      approvedAt: nowISO,
      approvedBy: myName,
      sectorLabel: getSectorCfg().label,
      monthLabel: mCfg.baseLabel,
      changesCount: pending.length,
      affectedNames
    };

    const closedSession = {
      active: false,
      invited: [],
      invitedUids: [],
      inviteAllLeaders: false,
      requests: [],
      lastAction: `Aprovada e publicada por ${myName}`,
      lastActionAt: nowISO
    };

    stopTimers();
    try {
      setStatusText('Publicando...');
      if (state.docExists) {
        await updateDoc(getDocRef(), {
          monthKey: state.monthKey,
          sector: state.sector,
          grid: finalGrid,
          draftGrid: deleteField(),
          hasPendingDraft: false,
          maintenanceMode: false,
          maintenanceBy: deleteField(),
          maintenanceAt: deleteField(),
          editSession: closedSession,
          observers: deleteField(),
          pendingHistory: [],
          history: mergedHistory,
          agentNotice,
          updatedAt: nowISO
        });
      } else {
        await setDoc(getDocRef(), {
          monthKey: state.monthKey,
          sector: state.sector,
          grid: finalGrid,
          hasPendingDraft: false,
          maintenanceMode: false,
          editSession: closedSession,
          pendingHistory: [],
          history: mergedHistory,
          agentNotice,
          updatedAt: nowISO
        });
        state.docExists = true;
      }
      state.showInviteModal = false;
      if (inviteModalEl) inviteModalEl.classList.add('hidden');
      setStatusText('Aprovado e publicado ✓', 3000);
      showFeedback('ok', 'Escala aprovada com sucesso!');
    } catch (err) {
      showFeedback('err', `Erro ao aprovar e publicar: ${err.message}`);
      setStatusText('');
    }
  }

  async function discardDraft() {
    if (!db || !canManageSector()) return;
    const role = getMyRoleInSession();
    if (isSessionAlive() && role !== 'holder' && !isCreator) {
      showFeedback('warn', `Apenas ${state.editSession.holderName} pode descartar este rascunho.`);
      return;
    }
    if (!window.confirm('Descartar todas as alterações não aprovadas e voltar para a escala oficial atual?')) return;

    stopTimers();
    try {
      await updateDoc(getDocRef(), {
        draftGrid: deleteField(),
        hasPendingDraft: false,
        pendingHistory: [],
        'editSession.active': false,
        'editSession.invited': [],
        'editSession.invitedUids': [],
        'editSession.inviteAllLeaders': false,
        'editSession.requests': [],
        'editSession.lastAction': `Rascunho descartado por ${myName}`,
        'editSession.lastActionAt': new Date().toISOString(),
        'editSession.lastCell': null,
        observers: deleteField()
      });
      state.showInviteModal = false;
      if (inviteModalEl) inviteModalEl.classList.add('hidden');
      showFeedback('warn', 'Rascunho descartado. A escala oficial permanece inalterada.');
    } catch (err) {
      showFeedback('err', `Erro ao descartar rascunho: ${err.message}`);
    }
  }

  function exportCurrentScheduleCSV() {
    const sectorCfg = getSectorCfg();
    const monthCfg = getMonthCfg();
    const activeGrid = getDisplayedGrid();
    const csvContent = buildScheduleCSV(sectorCfg, monthCfg, activeGrid);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `escala_${state.sector}_${state.monthKey}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showFeedback('ok', `CSV exportado (${a.download}) com o status E para os dias escalados.`);
  }

  function populatePeriodOptions() {
    const days = buildMonthDays(getMonthCfg());
    const weeks = getWeekRanges(days);
    const options = [{ id: 'all', label: 'Mês inteiro' }, ...weeks];
    if (!options.some(o => o.id === state.periodFilter)) state.periodFilter = 'all';
    periodSelect.innerHTML = options.map(o => `<option value="${o.id}">${esc(o.label)}</option>`).join('');
    periodSelect.value = state.periodFilter;
  }

  function getVisibleDays() {
    const allDays = buildMonthDays(getMonthCfg());
    if (state.periodFilter === 'all') return allDays;
    const found = getWeekRanges(allDays).find(w => w.id === state.periodFilter);
    return found ? found.days : allDays;
  }

  function subscribeCurrentSchedule() {
    if (typeof unsubSnapshot === 'function') {
      unsubSnapshot();
      unsubSnapshot = null;
    }
    stopTimers();
    populatePeriodOptions();

    const docKey = getDocKey();
    state.docExists = false;
    state.officialGrid = cloneObj(DEFAULT_SCHEDULES[docKey] || {});
    state.draftGrid = null;
    state.neighborGrids = { prev: {}, next: {} };
    state.hasPendingDraft = false;
    state.editSession = null;
    state.observers = {};
    state.pendingHistory = [];
    state.approvedHistory = [];
    state.agentNotice = null;
    state.maintenanceMode = false;
    state.maintenanceBy = '';
    state.maintenanceAt = '';
    state.focusedCell = null;
    state.hoveredCell = null;
    if (!canManageSector()) state.showHistoryPanel = false;
    render();
    loadNeighborMonths();

    if (!db) return;
    try {
      unsubSnapshot = onSnapshot(getDocRef(docKey), (snap) => {
        if (snap.exists()) {
          const data = snap.data() || {};
          state.docExists = true;
          state.officialGrid = data.grid ? cloneObj(data.grid) : cloneObj(DEFAULT_SCHEDULES[docKey] || {});
          state.draftGrid = data.draftGrid ? cloneObj(data.draftGrid) : null;
          state.hasPendingDraft = Boolean(data.hasPendingDraft || data.draftGrid);
          state.editSession = data.editSession || null;
          state.observers = data.observers || {};
          state.pendingHistory = Array.isArray(data.pendingHistory) ? data.pendingHistory : [];
          state.approvedHistory = Array.isArray(data.history) ? data.history : [];
          state.agentNotice = data.agentNotice || null;
          state.maintenanceMode = Boolean(data.maintenanceMode);
          state.maintenanceBy = String(data.maintenanceBy || '');
          state.maintenanceAt = String(data.maintenanceAt || '');
        } else {
          state.docExists = false;
          state.officialGrid = cloneObj(DEFAULT_SCHEDULES[docKey] || {});
          state.draftGrid = null;
          state.hasPendingDraft = false;
          state.editSession = null;
          state.observers = {};
          state.pendingHistory = [];
          state.approvedHistory = [];
          state.agentNotice = null;
          state.maintenanceMode = false;
          state.maintenanceBy = '';
          state.maintenanceAt = '';
        }

        if (getMyRoleInSession() === 'holder' && !heartbeatTimer) {
          startHeartbeat(docKey);
        }
        syncObserverTimer();
        render();
      }, (err) => {
        console.warn('Escala em modo local (Firestore):', err.message);
      });
    } catch (err) {
      console.warn('Falha ao conectar escala ao Firestore:', err);
    }
  }

  function renderOperatorProductionState() {
    const blocked = isOperatorBlocked();
    lastOpBlockedState = blocked;

    if (!blocked) {
      prodBannerEl.classList.add('hidden');
      blurTargetEl.classList.remove('blur-md', 'pointer-events-none', 'select-none', 'opacity-40');
      overlayEl.classList.add('hidden');
      if (openDayBtn) {
        openDayBtn.disabled = false;
        openDayBtn.classList.remove('opacity-50', 'cursor-not-allowed');
      }
      return;
    }

    const isManualMaint = state.maintenanceMode;
    const sectorLbl = getSectorCfg().label;
    const monthLbl = getMonthCfg().baseLabel;
    const descMsg = isManualMaint
      ? `A escala de ${sectorLbl} (${monthLbl}) está em manutenção pela liderança para correção de ajustes. A visualização será liberada automaticamente assim que for aprovada.`
      : `A escala de ${sectorLbl} (${monthLbl}) está sendo editada pela liderança neste momento. Aguarde a publicação oficial para visualizar.`;

    prodBannerEl.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2.5 min-w-0">
          <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/25 border border-amber-400/60 text-[10px] font-extrabold uppercase tracking-wider text-amber-200 shrink-0">
            <span class="w-2 h-2 rounded-full bg-amber-300 animate-pulse"></span>
            Em Produção
          </span>
          <p class="text-xs font-semibold text-amber-100">
            ${isManualMaint ? 'Escala temporariamente em manutenção para correção.' : 'Escala em atualização pela liderança.'}
          </p>
        </div>
        <span class="text-[11px] text-amber-200/80 shrink-0">Visualização bloqueada até liberação</span>
      </div>
    `;
    prodBannerEl.classList.remove('hidden');

    overlayTitleEl.textContent = isManualMaint ? 'Escala em Manutenção' : 'Escala em Produção';
    overlayDescEl.textContent = descMsg;
    blurTargetEl.classList.add('blur-md', 'pointer-events-none', 'select-none', 'opacity-40');
    overlayEl.classList.remove('hidden');

    if (openDayBtn) {
      openDayBtn.disabled = true;
      openDayBtn.classList.add('opacity-50', 'cursor-not-allowed');
    }
    if (modalEl && !modalEl.classList.contains('hidden')) {
      modalEl.classList.add('hidden');
    }
  }

  function renderRuleAlertBanner(violations, blockedOp) {
    if (blockedOp || !violations.length) {
      ruleAlertEl.classList.add('hidden');
      return;
    }
    ruleAlertEl.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p class="font-extrabold text-rose-200 uppercase tracking-wide flex items-center gap-2">
          <span class="inline-block w-2.5 h-2.5 rounded-full bg-rose-400 animate-pulse"></span>
          Regra Violada — Limite de ${MAX_FEMALE_SUNDAYS_PER_COMPETENCE} domingos (E) na competência 21 a 20
        </p>
        <span class="text-[11px] text-rose-200/80">HE (100%) não entra na contagem</span>
      </div>
      <div class="flex flex-wrap gap-1.5">
        ${violations.map(v => `
          <span class="px-2.5 py-1 rounded-lg bg-rose-950/80 border border-rose-500/50 text-[11px] text-rose-100">
            <strong>${esc(v.staffName)}</strong>: ${v.count} domingos (${esc(v.dates.join(', '))}) na comp. <strong>${esc(v.compLabel)}</strong>
          </span>
        `).join('')}
      </div>
    `;
    ruleAlertEl.classList.remove('hidden');
  }

  function renderAgentNotice() {
    if (isLeader || isOperatorBlocked() || !state.agentNotice || !state.agentNotice.id) {
      agentNoticeEl.classList.add('hidden');
      return;
    }
    const seenKey = `esc_notice_seen_${getDocKey()}`;
    let seenId = '';
    try { seenId = localStorage.getItem(seenKey) || ''; } catch {}
    if (seenId === state.agentNotice.id) {
      agentNoticeEl.classList.add('hidden');
      return;
    }

    const n = state.agentNotice;
    const namesTxt = (n.affectedNames || []).length
      ? ` • Colaboradores movimentados: ${n.affectedNames.join(', ')}`
      : '';
    agentNoticeEl.innerHTML = `
      <div class="space-y-0.5 min-w-0">
        <p class="font-bold text-sky-200">
          🔔 Escala atualizada e aprovada em ${esc(fmtDateTimeBR(n.approvedAt))}
        </p>
        <p class="text-[11px] text-slate-300">
          Aprovada por <strong>${esc(n.approvedBy || 'Liderança')}</strong> (${n.changesCount || 0} movimentação(ões))${esc(namesTxt)}.
        </p>
      </div>
      <button id="esc-dismiss-notice" type="button"
        class="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white shrink-0 transition">
        Ciente
      </button>
    `;
    agentNoticeEl.classList.remove('hidden');
    agentNoticeEl.querySelector('#esc-dismiss-notice')?.addEventListener('click', () => {
      try { localStorage.setItem(seenKey, n.id); } catch {}
      agentNoticeEl.classList.add('hidden');
    });
  }

  function renderCollabBar() {
    if (!isLeader) {
      collabBarEl.classList.add('hidden');
      return;
    }

    const canManage = canManageSector();
    [editBtn, maintBtn, uploadBtn, exportCsvBtn, historyBtn].forEach(btn => {
      if (btn) btn.classList.toggle('hidden', !canManage);
    });

    if (!canManage) {
      const ownerDesc = state.sector === 'sucesso_cliente'
        ? 'Liderança de Sucesso do Cliente, Supervisão e O Criador'
        : 'Liderança de Relacionamento, Supervisão e O Criador';
      const extraStatus = state.maintenanceMode
        ? ' • <span class="text-rose-300 font-bold">Em manutenção para operadores</span>'
        : (isSessionAlive() ? ` • <span class="text-amber-300 font-bold">${esc(state.editSession.holderName)} está editando</span>` : '');

      collabBarEl.className = 'rounded-xl border border-slate-700/80 bg-slate-900/90 px-4 py-2.5 text-xs text-slate-300';
      collabBarEl.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p>
            <strong class="text-sky-300">Modo somente leitura</strong> — Edição da aba <strong>${esc(getSectorCfg().label)}</strong> restrita a: ${esc(ownerDesc)}.${extraStatus}
          </p>
        </div>
      `;
      collabBarEl.classList.remove('hidden');
      return;
    }

    const role = getMyRoleInSession();
    const sess = state.editSession || {};
    const pendingCnt = state.pendingHistory.length;
    const reqs = Array.isArray(sess.requests) ? sess.requests : [];
    const invited = Array.isArray(sess.invited) ? sess.invited : [];
    const stale = isSessionStale(sess);
    const maintAllowed = canToggleMaintenance();

    if (editBtn) {
      if (role === 'holder') {
        editBtn.disabled = false;
        editBtn.textContent = 'Pausar Edição';
        editBtn.className = 'px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-bold text-white transition';
      } else if (role === 'coeditor') {
        editBtn.disabled = false;
        editBtn.textContent = 'Sair da Coedição';
        editBtn.className = 'px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white transition';
      } else if (role === 'observer') {
        if (isCreator) {
          editBtn.disabled = false;
          editBtn.textContent = 'Assumir (O Criador)';
          editBtn.className = 'px-3 py-1.5 rounded-lg bg-amber-600/90 hover:bg-amber-500 text-xs font-bold text-white transition';
        } else {
          editBtn.disabled = true;
          editBtn.textContent = 'Bloqueado (Em Edição)';
          editBtn.className = 'px-3 py-1.5 rounded-lg bg-slate-800/60 border border-slate-700 text-xs font-semibold text-slate-500 cursor-not-allowed';
        }
      } else {
        editBtn.disabled = false;
        editBtn.textContent = state.hasPendingDraft ? 'Continuar Edição' : 'Editar Escala';
        editBtn.className = 'px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition';
      }
    }

    if (maintBtn) {
      maintBtn.disabled = !maintAllowed;
      if (!maintAllowed) {
        maintBtn.textContent = state.maintenanceMode ? 'Manutenção: ON' : 'Manutenção';
        maintBtn.className = 'px-3 py-1.5 rounded-lg bg-slate-800/60 border border-slate-700 text-xs font-semibold text-slate-500 cursor-not-allowed';
      } else if (state.maintenanceMode) {
        maintBtn.textContent = 'Manutenção: ON';
        maintBtn.className = 'px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 border border-rose-400/60 text-xs font-bold text-white transition';
      } else {
        maintBtn.textContent = 'Manutenção';
        maintBtn.className = 'px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition';
      }
    }

    if (uploadBtn) {
      const blocked = role === 'observer';
      uploadBtn.disabled = blocked;
      uploadBtn.className = blocked
        ? 'px-3 py-1.5 rounded-lg bg-slate-800/60 border border-slate-700 text-xs font-semibold text-slate-500 cursor-not-allowed'
        : 'px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition';
    }

    if (historyBtn) {
      const totalLogs = state.pendingHistory.length + state.approvedHistory.length;
      historyBtn.textContent = `Histórico (${totalLogs})`;
    }

    const maintTagHtml = state.maintenanceMode
      ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/25 border border-rose-400/50 text-[10px] font-bold text-rose-200 ml-1">🚧 Manutenção ativa p/ operadores</span>`
      : '';

    if (role === 'holder') {
      const inviteBadge = reqs.length
        ? `<span class="ml-1 px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px]">${reqs.length}</span>`
        : (invited.length || sess.inviteAllLeaders ? `<span class="ml-1 px-1.5 py-0.5 rounded-full bg-emerald-500/30 text-emerald-200 text-[10px]">${sess.inviteAllLeaders ? 'Aberto' : invited.length}</span>` : '');

      collabBarEl.className = 'rounded-xl border border-amber-500/45 bg-amber-950/35 px-4 py-3 text-xs text-amber-100 space-y-2';
      collabBarEl.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="space-y-0.5">
            <p class="font-extrabold text-amber-200">
              ✏️ Modo Edição Ao Vivo (Rascunho) — Clique ou use teclado (<strong class="text-emerald-300">E</strong>=Escalado, <strong class="text-rose-300">F</strong>=Folga, <strong class="text-amber-300">H</strong>=HE, <strong class="text-slate-200">Del</strong>=Vazio, <strong class="text-sky-300">Setas</strong>=Mover) ${maintTagHtml}
            </p>
            <p class="text-[11px] text-slate-300">
              Operadores veem a escala borrada como <strong>Em Produção</strong> enquanto você edita. Ao clicar em <strong>Aprovar e Publicar</strong>, a escala é liberada e a manutenção encerrada.
              ${pendingCnt ? ` • <strong class="text-amber-300">${pendingCnt} movimentação(ões) pendente(s)</strong>` : ''}
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button id="esc-open-invite" type="button"
              class="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-[11px] font-bold text-white transition">
              Convidar para Edição${inviteBadge}
            </button>
            <button id="esc-approve-btn" type="button"
              class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[11px] font-bold text-white transition">
              Aprovar e Publicar
            </button>
            <button id="esc-discard-btn" type="button"
              class="px-2.5 py-1.5 rounded-lg bg-rose-900/70 hover:bg-rose-800 border border-rose-700 text-[11px] font-bold text-rose-200 transition">
              Descartar Rascunho
            </button>
            ${DEFAULT_SCHEDULES[getDocKey()] ? `
              <button id="esc-restore-default" type="button"
                class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] font-semibold text-slate-200 transition">
                Restaurar Padrão Dez/26
              </button>` : ''}
          </div>
        </div>
        ${reqs.length ? `
          <div class="pt-2 border-t border-amber-500/25 flex flex-wrap items-center gap-2">
            <span class="text-[11px] font-bold text-sky-300">Solicitações de edição:</span>
            ${reqs.map(r => `
              <button type="button" data-accept-uid="${esc(r.uid)}" data-accept-name="${esc(r.name)}"
                class="esc-quick-accept px-2.5 py-1 rounded bg-emerald-600/80 hover:bg-emerald-500 text-[11px] font-bold text-white transition">
                Aceitar ${esc(r.name)}
              </button>
            `).join('')}
          </div>` : ''}
      `;
      collabBarEl.classList.remove('hidden');
      bindCollabEvents();
      if (state.showInviteModal) renderInviteModal();
      return;
    }

    if (role === 'coeditor') {
      collabBarEl.className = 'rounded-xl border border-emerald-500/45 bg-emerald-950/35 px-4 py-3 text-xs text-emerald-100 space-y-1';
      collabBarEl.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p class="font-extrabold text-emerald-300">
              ✅ Você foi convidado por ${esc(sess.holderName)} para editar ao vivo (Atalhos: E, F, H, Del e Setas) ${maintTagHtml}
            </p>
            <p class="text-[11px] text-slate-300">
              Operadores veem a escala borrada como <strong>Em Produção</strong>. A publicação final fica sob controle de <strong>${esc(sess.holderName)}</strong>${isCreator ? ' (ou O Criador)' : ''}.
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-[11px] px-2.5 py-1 rounded-lg bg-slate-950/70 border border-emerald-700/60 text-emerald-200">
              Última ação: ${esc(sess.lastAction || '—')}
            </span>
            ${isCreator ? `
              <button id="esc-approve-btn" type="button"
                class="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[11px] font-bold text-white transition">
                Aprovar e Publicar
              </button>` : ''}
          </div>
        </div>
      `;
      collabBarEl.classList.remove('hidden');
      bindCollabEvents();
      return;
    }

    if (role === 'observer') {
      const alreadyRequested = reqs.some(r => r.uid === myUid);
      collabBarEl.className = 'rounded-xl border border-rose-500/45 bg-rose-950/35 px-4 py-3 text-xs text-rose-100 space-y-1.5';
      collabBarEl.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="space-y-0.5">
            <p class="font-extrabold text-rose-200 flex items-center flex-wrap gap-2">
              <span class="inline-block w-2.5 h-2.5 rounded-full bg-rose-400 animate-pulse"></span>
              ${esc(sess.holderName)} está editando esta escala agora (acompanhando ao vivo) ${maintTagHtml}
            </p>
            <p class="text-[11px] text-slate-300">
              <strong>Última movimentação:</strong> ${esc(sess.lastAction || 'Em edição...')}
              ${sess.lastActionAt ? ` (${esc(fmtDateTimeBR(sess.lastActionAt))})` : ''}
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button id="esc-request-invite" type="button" ${alreadyRequested ? 'disabled' : ''}
              class="px-3 py-1.5 rounded-lg text-[11px] font-bold transition ${
                alreadyRequested
                  ? 'bg-slate-800 text-slate-400 border border-slate-700 cursor-not-allowed'
                  : 'bg-sky-600 hover:bg-sky-500 text-white'
              }">
              ${alreadyRequested ? 'Convite Solicitado ✓' : 'Solicitar Participação na Edição'}
            </button>
            ${isCreator ? `
              <button id="esc-creator-override" type="button"
                class="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-[11px] font-bold text-white transition">
                Sobrescrever e Assumir (O Criador)
              </button>` : ''}
          </div>
        </div>
      `;
      collabBarEl.classList.remove('hidden');
      bindCollabEvents();
      return;
    }

    if (stale || state.hasPendingDraft || state.maintenanceMode) {
      const isOnlyMaint = state.maintenanceMode && !stale && !state.hasPendingDraft;
      collabBarEl.className = isOnlyMaint
        ? 'rounded-xl border border-rose-500/45 bg-rose-950/35 px-4 py-3 text-xs text-rose-100'
        : 'rounded-xl border border-sky-500/40 bg-sky-950/35 px-4 py-3 text-xs text-sky-100';

      const headline = isOnlyMaint
        ? `🚧 Modo Manutenção ATIVO para operadores (${esc(getSectorCfg().label)} — ${esc(getMonthCfg().baseLabel)})`
        : stale
          ? `⚠️ A sessão de edição de ${esc(sess.holderName)} ficou inativa (sem sinal há mais de 90s). ${maintTagHtml}`
          : `📝 Rascunho salvo aguardando aprovação (${pendingCnt} movimentação(ões) pendente(s)). ${maintTagHtml}`;

      const subtext = isOnlyMaint
        ? `Ativado por <strong>${esc(state.maintenanceBy || 'Liderança')}</strong>${state.maintenanceAt ? ` em ${esc(fmtDateTimeBR(state.maintenanceAt))}` : ''}. Os operadores estão vendo a tela borrada como <strong>Em Produção</strong>.`
        : 'Os agentes ainda visualizam a escala oficial anterior (ou tela borrada se a manutenção estiver ligada) até clicar em <strong>Aprovar e Publicar</strong>.';

      collabBarEl.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="space-y-0.5">
            <p class="font-extrabold ${isOnlyMaint ? 'text-rose-200' : 'text-sky-200'}">${headline}</p>
            <p class="text-[11px] text-slate-300">${subtext}</p>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            ${state.maintenanceMode ? `
              <button id="esc-quick-disable-maint" type="button"
                class="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-[11px] font-bold text-white transition">
                Desativar Manutenção
              </button>` : ''}
            ${(stale || state.hasPendingDraft) ? `
              <button id="esc-takeover-btn" type="button"
                class="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-[11px] font-bold text-white transition">
                ${stale ? 'Assumir Edição' : 'Continuar Editando'}
              </button>
              <button id="esc-approve-btn" type="button"
                class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[11px] font-bold text-white transition">
                Aprovar e Publicar
              </button>
              <button id="esc-discard-btn" type="button"
                class="px-2.5 py-1.5 rounded-lg bg-rose-900/70 hover:bg-rose-800 border border-rose-700 text-[11px] font-bold text-rose-200 transition">
                Descartar Rascunho
              </button>` : ''}
          </div>
        </div>
      `;
      collabBarEl.classList.remove('hidden');
      bindCollabEvents();
      return;
    }

    collabBarEl.classList.add('hidden');
  }

  function bindCollabEvents() {
    collabBarEl.querySelector('#esc-open-invite')?.addEventListener('click', () => {
      state.showInviteModal = true;
      renderInviteModal();
      inviteModalEl?.classList.remove('hidden');
    });
    collabBarEl.querySelector('#esc-approve-btn')?.addEventListener('click', () => approveAndPublish());
    collabBarEl.querySelector('#esc-discard-btn')?.addEventListener('click', () => discardDraft());
    collabBarEl.querySelector('#esc-takeover-btn')?.addEventListener('click', () => startEditSession(true));
    collabBarEl.querySelector('#esc-creator-override')?.addEventListener('click', () => startEditSession(true));
    collabBarEl.querySelector('#esc-request-invite')?.addEventListener('click', () => requestEditInvite());
    collabBarEl.querySelector('#esc-quick-disable-maint')?.addEventListener('click', () => toggleMaintenanceMode());
    collabBarEl.querySelector('#esc-restore-default')?.addEventListener('click', () => {
      const def = DEFAULT_SCHEDULES[getDocKey()];
      if (!def) {
        showFeedback('warn', 'Não há base padrão pré-cadastrada para este mês/setor.');
        return;
      }
      if (!window.confirm(`Restaurar a tabela padrão fixa de Dezembro/2026 (${getSectorCfg().label}) no rascunho atual?`)) return;
      saveBulkDraft(def, `Restaurou a escala padrão fixa de Dezembro/2026 (${getSectorCfg().label})`);
    });
    collabBarEl.querySelectorAll('.esc-quick-accept').forEach(btn => {
      btn.addEventListener('click', () => inviteLeaderToEdit(btn.dataset.acceptUid, btn.dataset.acceptName));
    });
  }

  function renderInviteModal() {
    if (!inviteBodyEl || getMyRoleInSession() !== 'holder') return;
    const sess = state.editSession || {};
    const invited = Array.isArray(sess.invited) ? sess.invited : [];
    const reqs = Array.isArray(sess.requests) ? sess.requests : [];
    const now = Date.now();

    const activeObservers = Object.values(state.observers || {})
      .filter(o => o && o.uid && o.uid !== myUid && (now - (Number(o.lastSeen) || 0)) < OBSERVER_TIMEOUT_MS);

    inviteBodyEl.innerHTML = `
      <div class="rounded-lg border border-slate-800 bg-slate-950/70 p-3 flex items-center justify-between gap-3">
        <div>
          <p class="font-bold text-white">Liberar edição para gestores deste setor</p>
          <p class="text-[11px] text-slate-400">Permite que gestores autorizados nesta aba editem esta sessão com você.</p>
        </div>
        <button id="esc-toggle-open-invite" type="button"
          class="px-3 py-1.5 rounded-lg text-[11px] font-bold shrink-0 transition ${
            sess.inviteAllLeaders
              ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
              : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
          }">
          ${sess.inviteAllLeaders ? 'Liberado ✓' : 'Liberar'}
        </button>
      </div>

      ${reqs.length ? `
        <div class="space-y-1.5">
          <p class="text-[10px] font-bold uppercase text-amber-300">Solicitações Pendentes</p>
          ${reqs.map(r => `
            <div class="flex items-center justify-between rounded-lg border border-amber-700/50 bg-amber-950/30 px-3 py-2">
              <span class="font-semibold text-white">${esc(r.name)}</span>
              <button type="button" data-inv-uid="${esc(r.uid)}" data-inv-name="${esc(r.name)}"
                class="esc-do-invite px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-[11px] font-bold text-white">
                Convidar
              </button>
            </div>`).join('')}
        </div>` : ''}

      <div class="space-y-1.5">
        <p class="text-[10px] font-bold uppercase text-slate-400">Gestores observando agora (${activeObservers.length})</p>
        ${activeObservers.length ? activeObservers.map(o => {
          const isAlready = invited.some(i => i.uid === o.uid);
          return `
            <div class="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2">
              <span class="font-semibold text-slate-100">${esc(o.name)}</span>
              ${isAlready
                ? `<button type="button" data-rev-uid="${esc(o.uid)}" data-rev-name="${esc(o.name)}" class="esc-do-revoke px-2.5 py-1 rounded bg-rose-900/70 hover:bg-rose-800 text-[11px] font-bold text-rose-200">Remover</button>`
                : `<button type="button" data-inv-uid="${esc(o.uid)}" data-inv-name="${esc(o.name)}" class="esc-do-invite px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-[11px] font-bold text-white">Convidar</button>`
              }
            </div>`;
        }).join('') : '<p class="text-slate-500 italic">Nenhum outro gestor autorizado está com esta escala aberta no momento. Você pode usar a opção "Liberar" acima.</p>'}
      </div>

      ${invited.length ? `
        <div class="space-y-1.5 pt-2 border-t border-slate-800">
          <p class="text-[10px] font-bold uppercase text-emerald-300">Convidados ativos nesta sessão (${invited.length})</p>
          ${invited.map(i => `
            <div class="flex items-center justify-between rounded-lg border border-emerald-800/50 bg-emerald-950/20 px-3 py-1.5">
              <span class="font-semibold text-emerald-100">${esc(i.name)}</span>
              <button type="button" data-rev-uid="${esc(i.uid)}" data-rev-name="${esc(i.name)}"
                class="esc-do-revoke text-[11px] text-rose-300 hover:text-rose-200 font-semibold">Revogar</button>
            </div>`).join('')}
        </div>` : ''}
    `;

    inviteBodyEl.querySelector('#esc-toggle-open-invite')?.addEventListener('click', () => toggleInviteAllLeaders());
    inviteBodyEl.querySelectorAll('.esc-do-invite').forEach(b => {
      b.addEventListener('click', () => inviteLeaderToEdit(b.dataset.invUid, b.dataset.invName));
    });
    inviteBodyEl.querySelectorAll('.esc-do-revoke').forEach(b => {
      b.addEventListener('click', () => revokeLeaderInvite(b.dataset.revUid, b.dataset.revName));
    });
  }

  function renderHistoryPanel() {
    if (!isLeader || !historyPanelEl) return;
    if (!canManageSector() || !state.showHistoryPanel) {
      historyPanelEl.classList.add('hidden');
      return;
    }

    const pendingRev = [...state.pendingHistory].reverse();
    const approvedRev = [...state.approvedHistory].reverse();

    historyPanelEl.innerHTML = `
      <div class="bg-slate-800/80 px-4 py-2.5 border-b border-slate-800 flex items-center justify-between">
        <div>
          <h3 class="text-xs font-extrabold uppercase text-white">Histórico de Movimentação da Escala — ${esc(getSectorCfg().label)}</h3>
          <p class="text-[10px] text-slate-400">Registra quem editou, ativações de manutenção e quando foi aprovado para os agentes.</p>
        </div>
        <button id="esc-close-history" type="button" class="text-xs text-slate-400 hover:text-white font-bold">Fechar ✕</button>
      </div>
      <div class="p-4 space-y-4 max-h-96 overflow-y-auto text-xs">
        ${pendingRev.length ? `
          <div class="space-y-1.5">
            <p class="text-[10px] font-extrabold uppercase text-amber-300">Movimentações no Rascunho Atual (Aguardando Aprovação — ${pendingRev.length})</p>
            <div class="divide-y divide-slate-800/70 rounded-lg border border-amber-500/30 bg-amber-950/15">
              ${pendingRev.map(h => `
                <div class="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span class="font-bold text-amber-200">${esc(h.byName)}</span>
                    <span class="text-slate-300">• ${esc(h.summary)}</span>
                  </div>
                  <span class="text-[10px] text-slate-400">${esc(fmtDateTimeBR(h.at))}</span>
                </div>`).join('')}
            </div>
          </div>` : ''}

        <div class="space-y-1.5">
          <p class="text-[10px] font-extrabold uppercase text-emerald-300">Histórico Aprovado e Eventos (${approvedRev.length})</p>
          ${approvedRev.length ? `
            <div class="divide-y divide-slate-800/70 rounded-lg border border-slate-800 bg-slate-950/50">
              ${approvedRev.map(h => {
                const nameCls = h.type === 'approval'
                  ? 'text-emerald-300'
                  : (h.type === 'maintenance' ? 'text-rose-300' : (h.type === 'takeover' ? 'text-amber-300' : 'text-sky-300'));
                return `
                  <div class="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span class="font-bold ${nameCls}">${esc(h.byName)}</span>
                      <span class="text-slate-200">• ${esc(h.summary)}</span>
                      ${h.approvedBy && h.type !== 'approval' && h.type !== 'maintenance' ? `<span class="text-[10px] text-emerald-400/90 ml-1">(Aprovado por ${esc(h.approvedBy)})</span>` : ''}
                    </div>
                    <span class="text-[10px] text-slate-400">${esc(fmtDateTimeBR(h.at))}</span>
                  </div>`;
              }).join('')}
            </div>` : '<p class="text-slate-500 italic">Nenhuma movimentação aprovada registrada ainda para este mês/setor.</p>'}
        </div>
      </div>
    `;
    historyPanelEl.classList.remove('hidden');
    historyPanelEl.querySelector('#esc-close-history')?.addEventListener('click', () => {
      state.showHistoryPanel = false;
      historyPanelEl.classList.add('hidden');
    });
  }

  function getCellBadgeClasses(code) {
    if (code === 'E') return 'bg-emerald-500/20 text-emerald-300 font-extrabold';
    if (code === 'F') return 'bg-rose-500/20 text-rose-300 font-extrabold';
    if (code === 'HE') return 'bg-amber-500/20 text-amber-300 font-extrabold';
    if (code === 'FE') return 'bg-blue-500/20 text-blue-300 font-extrabold';
    if (code === 'FER') return 'bg-purple-500/25 text-purple-200 font-extrabold';
    return 'bg-slate-950/40 text-slate-600';
  }

  function render() {
    renderFutureMonthBar();
    renderOperatorProductionState();
    renderAgentNotice();
    renderCollabBar();
    renderHistoryPanel();

    const blockedOp = isOperatorBlocked();
    const monthCfg = getMonthCfg();
    const sectorCfg = getSectorCfg();
    const visibleDays = getVisibleDays();
    const activeGrid = getDisplayedGrid();
    const hasExplicitE = gridUsesExplicitE(activeGrid);
    const liveCell = (canManageSector() && isSessionAlive() && state.editSession?.lastCell) ? state.editSession.lastCell : null;
    const editableNow = canIEditNow();

    const { violations, violatedCells, violatedStaff } = blockedOp
      ? { violations: [], violatedCells: {}, violatedStaff: {} }
      : evaluateFemaleSundayViolations(sectorCfg, monthCfg, activeGrid, state.neighborGrids);

    renderRuleAlertBanner(violations, blockedOp);

    if (!visibleDays.some(d => d.key === state.selectedDayKey)) {
      state.selectedDayKey = visibleDays[0].key;
    }

    container.querySelectorAll('.esc-sector-btn').forEach(btn => {
      const active = btn.dataset.sector === state.sector;
      btn.className = active
        ? 'esc-sector-btn px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-600 text-white transition'
        : 'esc-sector-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800 transition';
    });

    headerTitleEl.textContent = sectorCfg.headerTitle || 'RELACIONAMENTO AO CLIENTE — SANTARÉM PA';
    const statusTag = blockedOp
      ? ' • EM PRODUÇÃO / MANUTENÇÃO'
      : ((canManageSector() && state.draftGrid) ? ' • VISUALIZANDO RASCUNHO (NÃO APROVADO)' : '');
    subtitleEl.textContent = `ESCALA ${sectorCfg.label.toUpperCase()} — ${MONTH_FULL[monthCfg.month].toUpperCase()} DE ${monthCfg.year} | ${sectorCfg.regime || 'BASE 5x2'}${statusTag}`;
    shiftsTitleEl.textContent = `Turnos ${sectorCfg.label}`;

    shiftsListEl.innerHTML = sectorCfg.shifts.map(sh => {
      const act = state.shiftFilter === sh;
      return `
        <button data-shift="${esc(sh)}" class="esc-shift-btn w-full flex items-center justify-between px-2 py-1.5 rounded-lg border text-[11px] transition ${
          act ? 'border-blue-500 bg-blue-600/20 text-white font-bold' : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:bg-slate-800'
        }">
          <span class="font-extrabold text-blue-300">${esc(sh)}</span>
          <span class="text-slate-400 text-[10px]">${esc(SHIFT_HOURS[sh] || '')}</span>
        </button>`;
    }).join('');

    const counts = { E: 0, F: 0, HE: 0, FE: 0, FER: 0 };
    const isCompactMonth = visibleDays.length > 15;

    const turnoColPct = sectorCfg.hasTeam ? 6 : 9;
    const nomeColPct = isCompactMonth ? 15.5 : (sectorCfg.hasTeam ? 22 : 21);
    const fixedPct = (sectorCfg.hasTeam ? 4.5 : 0) + turnoColPct + nomeColPct;

    let colgroup = '<colgroup>';
    if (sectorCfg.hasTeam) colgroup += '<col style="width: 4.5%;" />';
    colgroup += `<col style="width: ${turnoColPct}%;" />`;
    colgroup += `<col style="width: ${nomeColPct}%;" />`;
    const dayPct = ((100 - fixedPct) / visibleDays.length).toFixed(3);
    visibleDays.forEach(() => { colgroup += `<col style="width: ${dayPct}%;" />`; });
    colgroup += '</colgroup>';

    let html = colgroup + '<thead><tr class="bg-slate-800 text-slate-200 border-b border-slate-700">';
    if (sectorCfg.hasTeam) html += '<th rowspan="2" class="border border-slate-700 py-1 text-[10px] font-bold">Eq.</th>';
    html += '<th rowspan="2" class="border border-slate-700 py-1 text-[10px] font-bold">Turno</th>';
    html += '<th rowspan="2" class="border border-slate-700 py-1 px-2 text-left text-[10px] font-bold">Colaborador</th>';
    visibleDays.forEach(d => {
      const bg = d.red
        ? (d.seventh ? 'bg-rose-900/70 text-rose-200 border-b-amber-400' : 'bg-rose-900/70 text-rose-200')
        : (d.seventh ? 'bg-amber-900/60 text-amber-200' : 'bg-slate-800 text-slate-200');
      const sel = (!blockedOp && state.selectedDayKey === d.key) ? 'ring-1 ring-inset ring-amber-400' : '';
      const hdrTitle = d.seventh ? `Ver plantão ${d.d}/${d.m} (Limite 7º dia)` : `Ver plantão ${d.d}/${d.m}`;
      html += `<th data-daykey="${d.key}" class="esc-day-hdr border border-slate-700 py-1 ${bg} ${sel} cursor-pointer hover:brightness-125 text-[10px] font-bold" title="${hdrTitle}">${d.d}</th>`;
    });
    html += '</tr><tr class="bg-slate-800/80 text-slate-400">';
    visibleDays.forEach(d => {
      const bg = d.red
        ? 'bg-rose-900/50 text-rose-300'
        : (d.seventh ? 'bg-amber-900/45 text-amber-300' : 'bg-slate-800/80 text-slate-400');
      html += `<th data-daykey="${d.key}" class="esc-day-hdr border border-slate-700 py-0.5 ${bg} cursor-pointer text-[9px]">${d.dow}</th>`;
    });
    html += '</tr></thead><tbody>';

    const mobileCards = [];

    sectorCfg.staff.forEach((person) => {
      const pSched = blockedOp ? {} : (activeGrid[person.id] || {});
      const personViolations = violatedStaff[person.id] || [];
      if (!blockedOp) {
        visibleDays.forEach(d => {
          const c = pSched[d.key];
          if (counts[c] !== undefined) counts[c]++;
        });
      }

      const matchSearch = !state.search ||
        norm(person.name).includes(norm(state.search)) ||
        norm(person.turno).includes(norm(state.search));
      const matchShift = !state.shiftFilter || person.turno.includes(state.shiftFilter);
      const matchCode = blockedOp || !state.codeFilter || visibleDays.some(d => pSched[d.key] === state.codeFilter);
      const isVisible = matchSearch && matchShift && matchCode;
      const dimmed = isVisible ? '' : 'dimmed-row';

      const staffAlertBadge = personViolations.length
        ? `<span class="ml-1 px-1 py-0.2 rounded bg-rose-600/30 border border-rose-400/60 text-[8.5px] font-extrabold text-rose-200 uppercase" title="${esc(personViolations.map(v => `Comp. ${v.compLabel}: ${v.count} domingos (${v.dates.join(', ')})`).join(' | '))}">Regra Violada</span>`
        : '';

      html += `<tr class="${dimmed} transition-opacity">`;
      if (sectorCfg.hasTeam) {
        html += `<td class="border border-slate-800 bg-slate-900 text-center font-bold text-slate-400 text-[10px] truncate px-0.5">${esc(person.team)}</td>`;
      }
      html += `<td class="border border-slate-800 bg-slate-900 text-center font-bold text-blue-300 text-[10px] truncate px-0.5" title="${esc(SHIFT_HOURS[person.turno] || '')}">${esc(person.turno)}</td>`;
      html += `<td data-staffid="${person.id}" class="esc-staff-cell border border-slate-800 bg-slate-900 hover:bg-slate-800 text-left px-2 py-1.5 font-semibold text-slate-100 text-[11px] truncate cursor-pointer" title="${esc(person.name)}">${esc(person.name)}${staffAlertBadge}</td>`;

      visibleDays.forEach(d => {
        const code = blockedOp ? '' : (pSched[d.key] || '');
        const violationMsg = violatedCells[`${person.id}_${d.key}`];
        const cls = violationMsg
          ? 'bg-rose-600/35 text-rose-100 font-extrabold'
          : getCellBadgeClasses(code);
        const isFocused = editableNow && state.focusedCell && state.focusedCell.staffId === person.id && state.focusedCell.dayKey === d.key;
        const isLiveFocus = liveCell && liveCell.staffId === person.id && liveCell.dayKey === d.key;
        const sel = isFocused
          ? 'ring-2 ring-inset ring-cyan-400'
          : (violationMsg
            ? 'ring-2 ring-inset ring-rose-400'
            : (isLiveFocus
              ? 'ring-2 ring-inset ring-sky-400 animate-pulse'
              : ((!blockedOp && state.selectedDayKey === d.key) ? 'ring-1 ring-inset ring-amber-400' : '')));
        const hi = (!blockedOp && state.codeFilter && code === state.codeFilter) ? 'ring-1 ring-blue-400' : '';
        const disp = blockedOp ? '·' : (isCompactMonth && code === 'FER' ? 'FR' : code);
        const titleTxt = blockedOp
          ? 'Em produção / manutenção'
          : (violationMsg || `${person.name} • ${d.d}/${d.m}: ${CODE_LABELS[code] || code || 'Vazio'}`);
        html += `<td data-daykey="${d.key}" data-staffid="${person.id}" title="${esc(titleTxt)}" class="esc-cell border border-slate-800 text-center py-1 ${cls} ${sel} ${hi} ${isCompactMonth ? 'text-[9px]' : 'text-[11px]'} cursor-pointer hover:brightness-125 select-none">${esc(disp)}</td>`;
      });
      html += '</tr>';

      if (isVisible) {
        mobileCards.push(`
          <div class="rounded-xl border ${personViolations.length ? 'border-rose-500/60' : 'border-slate-800'} bg-slate-950/70 p-3 space-y-2.5">
            <div class="flex items-center justify-between gap-2">
              <button type="button" data-staffid="${person.id}" class="esc-staff-cell text-left min-w-0">
                <p class="text-xs font-bold text-white truncate">${esc(person.name)}${staffAlertBadge}</p>
                <p class="text-[10px] text-slate-400">${person.team ? `Eq. ${esc(person.team)} • ` : ''}Turno <strong class="text-blue-300">${esc(person.turno)}</strong></p>
              </button>
              <span class="text-[10px] px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-400 shrink-0">
                ${blockedOp ? '—' : `${visibleDays.filter(d => ['F', 'FE', 'FER'].includes(pSched[d.key])).length} ausências`}
              </span>
            </div>
            <div class="grid grid-cols-7 gap-1">
              ${visibleDays.map(d => {
                const code = blockedOp ? '' : (pSched[d.key] || '');
                const violationMsg = violatedCells[`${person.id}_${d.key}`];
                const cls = violationMsg
                  ? 'bg-rose-600/35 text-rose-100 font-extrabold'
                  : (code ? getCellBadgeClasses(code) : 'bg-slate-900 text-slate-400');
                const isLiveFocus = liveCell && liveCell.staffId === person.id && liveCell.dayKey === d.key;
                const sel = violationMsg
                  ? 'ring-2 ring-rose-400'
                  : (isLiveFocus
                    ? 'ring-2 ring-sky-400 animate-pulse'
                    : ((!blockedOp && state.selectedDayKey === d.key) ? 'ring-1 ring-amber-400' : ''));
                const borderClr = d.red ? 'border-rose-900/70' : (d.seventh ? 'border-amber-600/70' : 'border-slate-800');
                return `
                  <button type="button" data-daykey="${d.key}" data-staffid="${person.id}" title="${esc(violationMsg || '')}"
                    class="esc-cell rounded-md border ${borderClr} ${cls} ${sel} py-1 flex flex-col items-center justify-center leading-tight">
                    <span class="text-[9px] opacity-75">${d.d}${d.dow}</span>
                    <span class="text-[10px] font-extrabold">${esc(code || '·')}</span>
                  </button>`;
              }).join('')}
            </div>
          </div>
        `);
      }
    });

    html += '</tbody>';
    tableEl.innerHTML = html;
    mobileEl.innerHTML = mobileCards.length
      ? mobileCards.join('')
      : '<p class="text-center text-xs text-slate-500 py-6">Nenhum colaborador encontrado para este filtro.</p>';

    ['E', 'F', 'HE', 'FE', 'FER'].forEach(c => {
      const el = container.querySelector(`#esc-cnt-${c}`);
      if (el) el.textContent = blockedOp ? '—' : counts[c];
    });

    container.querySelectorAll('.esc-code-btn').forEach(btn => {
      const act = !blockedOp && state.codeFilter === btn.dataset.code;
      btn.classList.toggle('border-blue-500', act);
      btn.classList.toggle('bg-blue-600/20', act);
    });

    const dObj = visibleDays.find(d => d.key === state.selectedDayKey) || visibleDays[0];
    container.querySelector('#esc-selected-day-lbl').textContent = `${dObj.d}/${dObj.m} (${dObj.dow})`;
    if (blockedOp) {
      container.querySelector('#esc-day-stats').textContent = 'Em Produção';
    } else {
      let work = 0, off = 0, empty = 0;
      sectorCfg.staff.forEach(p => {
        const c = (activeGrid[p.id] || {})[dObj.key] || '';
        if (c === 'F' || c === 'FE' || c === 'FER') off++;
        else if (c === 'E' || c === 'HE' || !hasExplicitE) work++;
        else empty++;
      });
      container.querySelector('#esc-day-stats').textContent = empty > 0
        ? `${work} Escalados • ${off} Ausentes • ${empty} Vazios`
        : `${work} Escalados • ${off} Ausentes`;
    }

    const hasFilters = Boolean(state.search || state.codeFilter || state.shiftFilter);
    container.querySelector('#esc-clear-filters').classList.toggle('hidden', !hasFilters);
  }

  function openDayModal(dayKey) {
    if (isOperatorBlocked()) return;
    const monthCfg = getMonthCfg();
    const sectorCfg = getSectorCfg();
    const activeGrid = getDisplayedGrid();
    const hasExplicitE = gridUsesExplicitE(activeGrid);
    const dObj = buildMonthDays(monthCfg).find(d => d.key === dayKey);
    if (!dObj) return;

    const working = [], off = [], emptyList = [];
    sectorCfg.staff.forEach(p => {
      const code = (activeGrid[p.id] || {})[dayKey] || '';
      const item = { ...p, code, hours: SHIFT_HOURS[p.turno] || '' };
      if (code === 'F' || code === 'FE' || code === 'FER') off.push(item);
      else if (code === 'E' || code === 'HE' || !hasExplicitE) working.push(item);
      else emptyList.push(item);
    });

    modalTitleEl.textContent = `Plantão ${sectorCfg.label} — ${dObj.d} de ${MONTH_FULL[monthCfg.month]} (${dObj.dow})`;
    modalBodyEl.innerHTML = `
      <div class="rounded-lg border border-emerald-800/60 bg-emerald-950/20 p-3 space-y-1.5">
        <p class="font-bold text-emerald-300">Em Operação (${working.length})</p>
        ${working.length ? working.map(w => `
          <div class="flex items-center justify-between bg-slate-950/70 px-2 py-1.5 rounded border border-slate-800">
            <span class="font-semibold text-slate-100 truncate">${esc(w.name)}</span>
            <span class="text-[11px] text-slate-400 shrink-0 ml-2">${w.code === 'HE' ? '<strong class="text-amber-300 mr-1">HE</strong>' : (w.code === 'E' ? '<strong class="text-emerald-300 mr-1">E</strong>' : '')}${esc(w.turno)}</span>
          </div>`).join('') : '<p class="text-slate-500 italic">Nenhum escalado registrado.</p>'}
      </div>
      <div class="rounded-lg border border-rose-800/60 bg-rose-950/20 p-3 space-y-1.5">
        <p class="font-bold text-rose-300">Folga / Férias (${off.length})</p>
        ${off.length ? off.map(o => `
          <div class="flex items-center justify-between bg-slate-950/70 px-2 py-1.5 rounded border border-slate-800">
            <span class="font-semibold text-slate-100 truncate">${esc(o.name)}</span>
            <span class="font-bold text-rose-300 shrink-0 ml-2">${esc(o.code)}</span>
          </div>`).join('') : '<p class="text-slate-500 italic">Nenhuma ausência registrada.</p>'}
      </div>
      ${emptyList.length ? `
        <div class="sm:col-span-2 rounded-lg border border-slate-700 bg-slate-950/50 p-3 space-y-1.5">
          <p class="font-bold text-slate-300">Sem Definição / Vazio (${emptyList.length})</p>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            ${emptyList.map(u => `
              <div class="flex items-center justify-between bg-slate-900 px-2 py-1 rounded border border-slate-800">
                <span class="font-semibold text-slate-300 truncate">${esc(u.name)}</span>
                <span class="text-[11px] text-slate-500 shrink-0 ml-2">${esc(u.turno)}</span>
              </div>`).join('')}
          </div>
        </div>` : ''}`;
    modalEl.classList.remove('hidden');
  }

  function openStaffModal(staffId) {
    if (isOperatorBlocked()) return;
    const monthCfg = getMonthCfg();
    const sectorCfg = getSectorCfg();
    const activeGrid = getDisplayedGrid();
    const hasExplicitE = gridUsesExplicitE(activeGrid);
    const person = sectorCfg.staff.find(p => p.id === staffId);
    if (!person) return;

    const days = buildMonthDays(monthCfg);
    const pSched = activeGrid[person.id] || {};
    const byCode = { E: [], F: [], HE: [], FE: [], FER: [] };
    days.forEach(d => {
      const c = pSched[d.key];
      if (byCode[c]) byCode[c].push(`${d.d}/${d.m}`);
    });

    const workedDays = hasExplicitE
      ? (byCode.E.length + byCode.HE.length)
      : (days.length - byCode.F.length - byCode.FE.length - byCode.FER.length);

    const { violatedStaff } = evaluateFemaleSundayViolations(sectorCfg, monthCfg, activeGrid, state.neighborGrids);
    const pViolations = violatedStaff[person.id] || [];

    modalTitleEl.textContent = `${person.name} — Turno ${person.turno}`;
    modalBodyEl.innerHTML = `
      <div class="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-1.5 text-slate-300">
        <p class="font-bold text-blue-300 uppercase">Resumo — ${MONTH_FULL[monthCfg.month]} ${monthCfg.year}</p>
        <p><strong>Setor:</strong> ${esc(sectorCfg.label)}${person.team ? ` (Equipe ${person.team})` : ''}</p>
        <p><strong>Horário:</strong> ${esc(SHIFT_HOURS[person.turno] || person.turno)}</p>
        <p><strong>Dias trabalhados:</strong> ${workedDays}</p>
      </div>
      <div class="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-1.5 text-slate-300">
        <p><strong class="text-emerald-300">Escalado (E):</strong> ${byCode.E.length} dia(s)</p>
        <p><strong class="text-rose-400">Folgas (F):</strong> ${byCode.F.join(', ') || 'Nenhuma'}</p>
        <p><strong class="text-amber-300">Horas Extras (HE):</strong> ${byCode.HE.join(', ') || 'Nenhuma'}</p>
        <p><strong class="text-blue-300">Feriados (FE):</strong> ${byCode.FE.join(', ') || 'Nenhum'}</p>
        <p><strong class="text-purple-300">Férias (FER):</strong> ${byCode.FER.length ? `${byCode.FER.length} dias (${byCode.FER[0]} a ${byCode.FER[byCode.FER.length - 1]})` : 'Nenhuma'}</p>
      </div>
      ${pViolations.length ? `
        <div class="sm:col-span-2 rounded-lg border border-rose-500/60 bg-rose-950/40 p-3 space-y-1 text-rose-100">
          <p class="font-extrabold text-rose-300 uppercase">Regra Violada — Domingos Trabalhados (E)</p>
          ${pViolations.map(v => `
            <p>Competência <strong>${esc(v.compLabel)}</strong>: <strong>${v.count} domingos</strong> (${esc(v.dates.join(', '))}) — limite de ${MAX_FEMALE_SUNDAYS_PER_COMPETENCE} domingos (HE 100% não conta).</p>
          `).join('')}
        </div>` : ''}`;
    modalEl.classList.remove('hidden');
  }

  function handleCellClick(target) {
    if (isOperatorBlocked()) return;
    const dayHdr = target.closest('.esc-day-hdr');
    if (dayHdr) {
      state.selectedDayKey = dayHdr.dataset.daykey;
      render();
      openDayModal(state.selectedDayKey);
      return;
    }
    const staffCell = target.closest('.esc-staff-cell');
    if (staffCell) {
      openStaffModal(staffCell.dataset.staffid);
      return;
    }
    const cell = target.closest('.esc-cell');
    if (cell) {
      const { staffid, daykey } = cell.dataset;
      state.focusedCell = { staffId: staffid, dayKey: daykey };
      if (canIEditNow()) {
        applyCellChange(staffid, daykey);
      } else {
        state.selectedDayKey = daykey;
        render();
      }
    }
  }

  tableEl.addEventListener('mouseover', (e) => {
    const cell = e.target.closest('.esc-cell');
    if (cell) {
      state.hoveredCell = { staffId: cell.dataset.staffid, dayKey: cell.dataset.daykey };
    }
  });
  tableEl.addEventListener('mouseleave', () => {
    state.hoveredCell = null;
  });

  const onKeyDown = (e) => {
    if (!canIEditNow()) return;
    if (modalEl && !modalEl.classList.contains('hidden')) return;
    if (inviteModalEl && !inviteModalEl.classList.contains('hidden')) return;
    if (newMonthModal && !newMonthModal.classList.contains('hidden')) return;

    const activeEl = document.activeElement;
    if (activeEl && (['INPUT', 'TEXTAREA', 'SELECT'].includes(activeEl.tagName) || activeEl.isContentEditable)) {
      return;
    }

    const key = e.key;
    const isArrow = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key);

    if (isArrow) {
      e.preventDefault();
      const sectorCfg = getSectorCfg();
      const visibleDays = getVisibleDays();
      if (!sectorCfg.staff.length || !visibleDays.length) return;

      const base = state.focusedCell || state.hoveredCell || {
        staffId: sectorCfg.staff[0].id,
        dayKey: visibleDays[0].key
      };
      let rIdx = sectorCfg.staff.findIndex(p => p.id === base.staffId);
      let cIdx = visibleDays.findIndex(d => d.key === base.dayKey);
      if (rIdx < 0) rIdx = 0;
      if (cIdx < 0) cIdx = 0;

      if (key === 'ArrowUp') rIdx = Math.max(0, rIdx - 1);
      else if (key === 'ArrowDown') rIdx = Math.min(sectorCfg.staff.length - 1, rIdx + 1);
      else if (key === 'ArrowLeft') cIdx = Math.max(0, cIdx - 1);
      else if (key === 'ArrowRight') cIdx = Math.min(visibleDays.length - 1, cIdx + 1);

      state.focusedCell = { staffId: sectorCfg.staff[rIdx].id, dayKey: visibleDays[cIdx].key };
      state.hoveredCell = null;
      state.selectedDayKey = visibleDays[cIdx].key;
      render();
      return;
    }

    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const lower = key.toLowerCase();
    let targetCode;
    if (lower === 'e') targetCode = 'E';
    else if (lower === 'f') targetCode = 'F';
    else if (lower === 'h') targetCode = 'HE';
    else if (key === 'Delete' || key === 'Backspace') targetCode = '';
    else return;

    const targetCell = state.hoveredCell || state.focusedCell;
    if (!targetCell) return;

    e.preventDefault();
    state.focusedCell = { staffId: targetCell.staffId, dayKey: targetCell.dayKey };
    applyCellChange(targetCell.staffId, targetCell.dayKey, targetCode);
  };
  window.addEventListener('keydown', onKeyDown);

  container.querySelector('#esc-sector-tabs').addEventListener('click', async (e) => {
    const btn = e.target.closest('.esc-sector-btn');
    if (btn && btn.dataset.sector !== state.sector) {
      if (getMyRoleInSession() === 'holder') await pauseEditSession(getDocKey());
      state.sector = btn.dataset.sector;
      state.shiftFilter = null;
      feedbackEl.classList.add('hidden');
      subscribeCurrentSchedule();
    }
  });

  monthSelect.addEventListener('change', async (e) => {
    if (getMyRoleInSession() === 'holder') await pauseEditSession(getDocKey());
    state.monthKey = e.target.value;
    state.periodFilter = 'all';
    feedbackEl.classList.add('hidden');
    subscribeCurrentSchedule();
  });

  if (addMonthBtn && newMonthModal && newMonthForm) {
    addMonthBtn.addEventListener('click', () => {
      const latestKey = state.monthsList[0]?.key || getCurrentYM();
      newMonthInput.value = getNextYM(latestKey);
      newMonthVisible.checked = false;
      newMonthModal.classList.remove('hidden');
    });
    const closeNM = () => newMonthModal.classList.add('hidden');
    container.querySelector('#esc-nm-close')?.addEventListener('click', closeNM);
    container.querySelector('#esc-nm-cancel')?.addEventListener('click', closeNM);
    newMonthModal.addEventListener('click', (e) => { if (e.target === newMonthModal) closeNM(); });
    newMonthForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const ym = newMonthInput.value;
      const vis = newMonthVisible.checked;
      closeNM();
      if (getMyRoleInSession() === 'holder') await pauseEditSession(getDocKey());
      await createNewMonth(ym, vis);
    });
  }

  periodSelect.addEventListener('change', (e) => {
    state.periodFilter = e.target.value;
    render();
  });

  container.querySelector('#esc-search').addEventListener('input', (e) => {
    state.search = e.target.value.trim();
    render();
  });

  container.querySelector('#esc-clear-filters').addEventListener('click', () => {
    state.search = '';
    state.codeFilter = null;
    state.shiftFilter = null;
    container.querySelector('#esc-search').value = '';
    render();
  });

  container.querySelectorAll('.esc-code-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (isOperatorBlocked()) return;
      state.codeFilter = state.codeFilter === btn.dataset.code ? null : btn.dataset.code;
      render();
    });
  });

  shiftsListEl.addEventListener('click', (e) => {
    if (isOperatorBlocked()) return;
    const btn = e.target.closest('.esc-shift-btn');
    if (btn) {
      state.shiftFilter = state.shiftFilter === btn.dataset.shift ? null : btn.dataset.shift;
      render();
    }
  });

  tableEl.addEventListener('click', (e) => handleCellClick(e.target));
  mobileEl.addEventListener('click', (e) => handleCellClick(e.target));

  if (editBtn) {
    editBtn.addEventListener('click', () => {
      if (!canManageSector()) return;
      const role = getMyRoleInSession();
      if (role === 'holder') pauseEditSession();
      else if (role === 'coeditor') leaveCoEditing();
      else if (role === 'observer' && isCreator) startEditSession(true);
      else if (role === 'idle') startEditSession(isSessionStale());
    });
  }

  if (maintBtn) {
    maintBtn.addEventListener('click', () => toggleMaintenanceMode());
  }

  if (exportCsvBtn) {
    exportCsvBtn.addEventListener('click', () => {
      if (!canManageSector()) return;
      exportCurrentScheduleCSV();
    });
  }

  if (historyBtn) {
    historyBtn.addEventListener('click', () => {
      if (!canManageSector()) return;
      state.showHistoryPanel = !state.showHistoryPanel;
      renderHistoryPanel();
    });
  }

  if (inviteModalEl) {
    container.querySelector('#esc-invite-close')?.addEventListener('click', () => {
      state.showInviteModal = false;
      inviteModalEl.classList.add('hidden');
    });
    inviteModalEl.addEventListener('click', (e) => {
      if (e.target === inviteModalEl) {
        state.showInviteModal = false;
        inviteModalEl.classList.add('hidden');
      }
    });
  }

  if (uploadBtn && uploadInput) {
    uploadBtn.addEventListener('click', () => {
      if (!canManageSector() || getMyRoleInSession() === 'observer') return;
      uploadInput.click();
    });
    uploadInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      uploadInput.value = '';
      if (!file || !canManageSector()) return;

      const ext = (file.name.split('.').pop() || '').toLowerCase();
      if (['pdf', 'png', 'jpg', 'jpeg', 'webp', 'doc', 'docx'].includes(ext)) {
        showFeedback('warn', `Arquivos .${ext.toUpperCase()} não preservam colunas de data com segurança no navegador. Exporte a escala da planilha como .xlsx ou .csv e envie novamente.`);
        return;
      }

      try {
        showFeedback('warn', `Processando "${file.name}"...`);
        const monthCfg = getMonthCfg();
        const sectorCfg = getSectorCfg();

        if (ext === 'json') {
          const parsed = JSON.parse(await file.text());
          const rawGrid = parsed.grid || parsed;
          const newGrid = fillImportedGridWithE(rawGrid, sectorCfg.staff, monthCfg);
          await saveBulkDraft(newGrid, `Importou arquivo JSON "${file.name}" (células vazias preenchidas com E)`);
          showFeedback('ok', `Arquivo JSON "${file.name}" carregado no rascunho (células vazias preenchidas como E). Clique em "Aprovar e Publicar" para salvar.`);
          return;
        }

        let rows = [];
        if (ext === 'xlsx' || ext === 'xls') {
          const XLSX = await ensureXLSX();
          const buf = await file.arrayBuffer();
          const wb = XLSX.read(buf, { type: 'array' });
          const ws = wb.Sheets[wb.SheetNames[0]];
          rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
        } else {
          rows = parseDelimitedText(await file.text());
        }

        const { grid, matchedStaff, dayRangeLabel } = mapRowsToSchedule(rows, sectorCfg.staff, monthCfg);
        const rangeInfo = dayRangeLabel ? ` • ${dayRangeLabel}` : '';
        await saveBulkDraft(grid, `Importou "${file.name}" (${matchedStaff} colaboradores de ${sectorCfg.label}${rangeInfo})`);
        showFeedback('ok', `Importação carregada no rascunho (${matchedStaff} colaboradores${rangeInfo}, células vazias preenchidas como E). Clique em "Aprovar e Publicar" para salvar.`);
      } catch (err) {
        console.error('Erro no upload da escala:', err);
        showFeedback('err', `Falha ao importar "${file.name}": ${err.message}`);
      }
    });
  }

  openDayBtn.addEventListener('click', () => openDayModal(state.selectedDayKey));
  container.querySelector('#esc-modal-close').addEventListener('click', () => modalEl.classList.add('hidden'));
  modalEl.addEventListener('click', (e) => { if (e.target === modalEl) modalEl.classList.add('hidden'); });

  clockCheckTimer = setInterval(() => {
    if (canManageSector() && state.editSession?.active) {
      renderCollabBar();
    } else if (!isLeader && lastOpBlockedState !== isOperatorBlocked()) {
      render();
    }
  }, 15000);

  const onBeforeUnload = () => {
    if (getMyRoleInSession() === 'holder') {
      pauseEditSession(getDocKey());
    }
  };
  window.addEventListener('beforeunload', onBeforeUnload);

  activeStopper = () => {
    if (typeof unsubSnapshot === 'function') { unsubSnapshot(); unsubSnapshot = null; }
    if (typeof unsubMonths === 'function') { unsubMonths(); unsubMonths = null; }
    stopTimers();
    if (clockCheckTimer) { clearInterval(clockCheckTimer); clockCheckTimer = null; }
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('beforeunload', onBeforeUnload);
    if (getMyRoleInSession() === 'holder') {
      return pauseEditSession(getDocKey());
    }
    return Promise.resolve();
  };

  subscribeMonthsConfig();
  subscribeCurrentSchedule();
}
