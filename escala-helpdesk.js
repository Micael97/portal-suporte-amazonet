import { doc, onSnapshot, setDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const MONTHS_CONFIG = [
  { key: '2026-12', label: 'Dezembro 2026 (Atual)', year: 2026, month: 11, daysCount: 31 },
  { key: '2026-11', label: 'Novembro 2026 (Histórico)', year: 2026, month: 10, daysCount: 30 }
];

const DOW_LETTERS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const MONTH_SHORT = { 10: 'Nov', 11: 'Dez' };
const MONTH_FULL = { 10: 'Novembro', 11: 'Dezembro' };

const SHIFT_HOURS = {
  M: '07:00 às 16:24',
  Inter: '09:00 às 18:24',
  N: '12:36 às 22:00',
  'N→Inter': '12:36–22:00 (até 14/12) / 09:00–18:24 (15/12+)',
  M1: '07:00 às 13:00',
  M2: '08:00 às 14:00',
  Inter1: '12:00 às 18:00',
  Inter2: '13:00 às 19:00',
  N1: '14:00 às 20:00',
  Madrugada: '00:00 às 06:00'
};

const SECTORS = {
  helpdesk: {
    label: 'Helpdesk',
    shifts: ['M', 'Inter', 'N'],
    hasTeam: true,
    staff: [
      { id: 'hd1', team: '01', turno: 'M', name: 'Lucas Mota Bentes' },
      { id: 'hd2', team: '01', turno: 'Inter', name: 'Iane Brito de Azevedo' },
      { id: 'hd3', team: '01', turno: 'N', name: 'Rodolfo Tavares da Silva' },
      { id: 'hd4', team: '01', turno: 'N', name: 'Luis Henrique Leal Amaral' },
      { id: 'hd5', team: '01', turno: 'N', name: 'Giovanna Seixas Galvao' },
      { id: 'hd6', team: '02', turno: 'M', name: 'Murilo Marinho Costa' },
      { id: 'hd7', team: '02', turno: 'Inter', name: 'Matheus de Medeiros Tavares' },
      { id: 'hd8', team: '02→01', turno: 'N→Inter', name: 'Domingos Azevedo Farias' },
      { id: 'hd9', team: '02', turno: 'N', name: 'Juan Victor Sousa dos Santos' },
      { id: 'hd10', team: '02', turno: 'N', name: 'Jesue Rebelo Da Silva' }
    ]
  },
  teleoperadores: {
    label: 'Teleoperadores',
    shifts: ['M1', 'M2', 'Inter1', 'Inter2', 'N1', 'Madrugada'],
    hasTeam: false,
    staff: [
      { id: 'tp1', turno: 'Madrugada', name: 'Lucas Lobato da Fonseca' },
      { id: 'tp2', turno: 'M1', name: 'Antonio David Palheta de Freitas' },
      { id: 'tp3', turno: 'M2', name: 'Matheus Jovino da Costa Rodrigues' },
      { id: 'tp4', turno: 'Inter1', name: 'Evely da Silva Castro' },
      { id: 'tp5', turno: 'Inter2', name: 'Jean Batista Silva' },
      { id: 'tp6', turno: 'N1', name: 'Vitoria Nogueira da Silva' }
    ]
  },
  lideranca: {
    label: 'Liderança',
    shifts: ['M', 'N'],
    hasTeam: false,
    staff: [
      { id: 'ld1', turno: 'M', name: 'Micael Alexander' },
      { id: 'ld2', turno: 'N', name: 'Leonardo Sarmento' }
    ]
  }
};

function makeRange(start, end, code) {
  const obj = {};
  for (let d = start; d <= end; d++) obj[String(d).padStart(2, '0')] = code;
  return obj;
}

const DEFAULT_SCHEDULES = {
  '2026-12_helpdesk': {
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
  }
};

function getNextCode(currentCode) {
  const c = String(currentCode || '').trim().toUpperCase();
  if (!c) return 'F';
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

function getGoogleWeekNumber(year, month, day) {
  const startUTC = Date.UTC(year, 0, 1);
  const currentUTC = Date.UTC(year, month, day);
  const dayOfYear = Math.floor((currentUTC - startUTC) / 86400000) + 1;
  const jan1Dow = new Date(year, 0, 1).getDay();
  return Math.floor((dayOfYear - 1 + jan1Dow) / 7) + 1;
}

function buildMonthDays(monthCfg) {
  const days = [];
  for (let d = 1; d <= monthCfg.daysCount; d++) {
    const dt = new Date(monthCfg.year, monthCfg.month, d);
    const dowIdx = dt.getDay();
    days.push({
      key: String(d).padStart(2, '0'),
      d: String(d),
      dow: DOW_LETTERS[dowIdx],
      dowIdx,
      weekNum: getGoogleWeekNumber(monthCfg.year, monthCfg.month, d),
      m: MONTH_SHORT[monthCfg.month],
      red: dowIdx === 0 || (monthCfg.month === 11 && d === 25)
    });
  }
  return days;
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
  if (v === 'F' || v === 'FOLGA') return 'F';
  if (v === 'HE' || v.includes('EXTRA')) return 'HE';
  if (v === 'FE' || v.includes('FERIADO')) return 'FE';
  if (v === 'FER' || v === 'FR' || v.includes('FERIA')) return 'FER';
  return '';
}

function mapRowsToSchedule(rows, staffList, daysCount) {
  let headerIdx = -1;
  let dayColMap = {};

  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const r = rows[i];
    const tempMap = {};
    let hits = 0;
    r.forEach((cell, cIdx) => {
      const m = String(cell ?? '').trim().match(/^0?([1-9]|[12]\d|3[01])$/);
      if (m) {
        const dayNum = parseInt(m[1], 10);
        if (dayNum <= daysCount && !tempMap[dayNum]) {
          tempMap[dayNum] = cIdx;
          hits++;
        }
      }
    });
    if (hits >= 5) {
      headerIdx = i;
      dayColMap = tempMap;
      break;
    }
  }

  if (headerIdx === -1) {
    throw new Error('Não encontrei uma linha de cabeçalho com os dias do mês (1 a 31).');
  }

  const newGrid = {};
  let matchedStaff = 0;

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    const rowNormCells = r.map(norm);
    const person = staffList.find(p => {
      const pNorm = norm(p.name);
      const parts = pNorm.split(' ').filter(Boolean);
      const firstLast = parts.length >= 2 ? [parts[0], parts[parts.length - 1]] : parts;
      return rowNormCells.some(c =>
        c === pNorm ||
        (c.length >= 6 && firstLast.every(pt => c.includes(pt)))
      );
    });
    if (!person) continue;

    matchedStaff++;
    if (!newGrid[person.id]) newGrid[person.id] = {};
    Object.entries(dayColMap).forEach(([dayNum, colIdx]) => {
      const code = normalizeScheduleCode(r[colIdx]);
      if (code) {
        newGrid[person.id][String(dayNum).padStart(2, '0')] = code;
      }
    });
  }

  if (!matchedStaff) {
    throw new Error('Nenhum colaborador deste setor foi identificado no arquivo enviado.');
  }

  return { grid: newGrid, matchedStaff };
}

let unsubSnapshot = null;

export function stopEscalaHelpdesk() {
  if (typeof unsubSnapshot === 'function') {
    unsubSnapshot();
    unsubSnapshot = null;
  }
}

export function initEscalaHelpdesk({ db, container, isLeader }) {
  if (!container) return;
  stopEscalaHelpdesk();

  const state = {
    sector: 'helpdesk',
    monthKey: '2026-12',
    periodFilter: 'all',
    search: '',
    codeFilter: null,
    shiftFilter: null,
    selectedDayKey: String(Math.min(new Date().getDate(), 31)).padStart(2, '0'),
    editMode: false,
    scheduleData: {},
    savingInProgress: false,
    pendingSave: false,
    dirtyUntil: 0
  };

  container.innerHTML = `
    <div class="space-y-3 w-full max-w-full overflow-x-hidden">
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
            <select id="esc-month-select" class="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs font-semibold text-slate-200 focus:outline-none focus:border-blue-500">
              ${MONTHS_CONFIG.map(m => `<option value="${m.key}">${esc(m.label)}</option>`).join('')}
            </select>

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
              <button id="esc-upload-btn" type="button"
                class="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition">
                Upload Arquivo
              </button>
              <input id="esc-upload-input" type="file" class="hidden" accept=".xlsx,.xls,.csv,.json,.txt,.tsv,.pdf,.png,.jpg,.jpeg" />
            ` : ''}
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-xs sm:text-sm font-extrabold text-white tracking-wide uppercase">
              RELACIONAMENTO AO CLIENTE — SANTARÉM PA
            </h2>
            <p id="esc-subtitle" class="text-[11px] text-slate-400"></p>
          </div>
          <button id="esc-open-day-btn" type="button"
            class="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 hover:border-blue-500 text-xs transition">
            <span class="text-slate-400">Dia:</span>
            <span id="esc-selected-day-lbl" class="font-bold text-amber-300"></span>
            <span id="esc-day-stats" class="px-1.5 py-0.5 rounded bg-slate-800 text-[11px] text-slate-200"></span>
          </button>
        </div>

        <div id="esc-upload-feedback" class="hidden rounded-lg px-3 py-2 text-xs border"></div>
      </div>

      <div class="flex flex-col xl:flex-row gap-3 items-start w-full">
        <div class="w-full xl:flex-1 min-w-0 rounded-xl border border-slate-800 bg-slate-900 overflow-hidden shadow-xl">
          <div id="esc-edit-banner" class="hidden bg-amber-500/15 border-b border-amber-500/40 px-3 py-2 text-[11px] text-amber-200 flex flex-wrap items-center justify-between gap-2">
            <span><strong>Modo Edição ativo:</strong> clique em qualquer dia para alternar (Vazio → F → HE → FE → FER → Vazio).</span>
            <div class="flex items-center gap-2">
              <button id="esc-save-now" type="button" class="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-[10px] font-bold text-white transition">
                Salvar Alterações
              </button>
              <button id="esc-restore-default" type="button" class="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[10px] font-bold text-slate-300 transition" title="Apaga edições manuais e restaura a tabela padrão fixa de Dezembro/2026">
                Restaurar Padrão Dez/26
              </button>
              <span id="esc-save-status" class="font-bold text-emerald-300"></span>
            </div>
          </div>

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
            </div>
          </div>

          <div class="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
            <div id="esc-shifts-title" class="bg-slate-800/90 text-white text-center font-extrabold text-xs py-1.5 uppercase tracking-wider">Turnos</div>
            <div class="bg-blue-600/20 border-b border-slate-800 text-blue-300 text-center font-semibold text-[10px] py-1">Clique para filtrar</div>
            <div id="esc-shifts-list" class="p-2 space-y-1.5"></div>
          </div>
        </aside>
      </div>
    </div>

    <div id="esc-modal" class="hidden fixed inset-0 bg-slate-950/80 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div class="bg-slate-900 border border-slate-700 rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div class="bg-slate-800 px-4 py-3 flex items-center justify-between border-b border-slate-700">
          <h3 id="esc-modal-title" class="font-bold text-sm text-white"></h3>
          <button id="esc-modal-close" type="button" class="text-slate-400 hover:text-white font-bold text-base">✕</button>
        </div>
        <div id="esc-modal-body" class="p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs"></div>
      </div>
    </div>
  `;

  const tableEl = container.querySelector('#esc-table');
  const mobileEl = container.querySelector('#esc-mobile-cards');
  const periodSelect = container.querySelector('#esc-period-select');
  const shiftsListEl = container.querySelector('#esc-shifts-list');
  const shiftsTitleEl = container.querySelector('#esc-shifts-title');
  const subtitleEl = container.querySelector('#esc-subtitle');
  const feedbackEl = container.querySelector('#esc-upload-feedback');
  const modalEl = container.querySelector('#esc-modal');
  const modalTitleEl = container.querySelector('#esc-modal-title');
  const modalBodyEl = container.querySelector('#esc-modal-body');

  const getDocKey = () => `${state.monthKey}_${state.sector}`;
  const getMonthCfg = () => MONTHS_CONFIG.find(m => m.key === state.monthKey) || MONTHS_CONFIG[0];
  const getSectorCfg = () => SECTORS[state.sector] || SECTORS.helpdesk;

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
    stopEscalaHelpdesk();
    populatePeriodOptions();
    const docKey = getDocKey();
    state.dirtyUntil = 0;
    state.scheduleData = structuredClone(DEFAULT_SCHEDULES[docKey] || {});
    render();

    if (!db) return;
    try {
      const ref = doc(db, 'escalas_mensais', docKey);
      unsubSnapshot = onSnapshot(ref, (snap) => {
        if (Date.now() < state.dirtyUntil || state.savingInProgress) return;
        if (snap.exists() && snap.data().grid) {
          state.scheduleData = snap.data().grid;
        } else {
          state.scheduleData = structuredClone(DEFAULT_SCHEDULES[docKey] || {});
        }
        render();
      }, (err) => {
        console.warn('Escala em modo local (Firestore):', err.message);
      });
    } catch (err) {
      console.warn('Falha ao conectar escala ao Firestore:', err);
    }
  }

  async function saveSchedule(showToast = false) {
    if (!db || !isLeader) return;
    state.dirtyUntil = Date.now() + 2500;
    if (state.savingInProgress) {
      state.pendingSave = true;
      return;
    }

    state.savingInProgress = true;
    const statusEl = container.querySelector('#esc-save-status');
    if (statusEl) statusEl.textContent = 'Salvando...';

    try {
      do {
        state.pendingSave = false;
        await setDoc(doc(db, 'escalas_mensais', getDocKey()), {
          monthKey: state.monthKey,
          sector: state.sector,
          grid: state.scheduleData,
          updatedAt: new Date().toISOString()
        });
      } while (state.pendingSave);

      state.dirtyUntil = Date.now() + 1500;
      if (statusEl) {
        statusEl.textContent = 'Salvo ✓';
        setTimeout(() => { if (statusEl) statusEl.textContent = ''; }, 1800);
      }
      if (showToast) showFeedback('ok', 'Alterações salvas com sucesso no Firestore.');
    } catch (err) {
      if (statusEl) statusEl.textContent = 'Erro ao salvar';
      showFeedback('err', `Erro ao salvar no Firestore: ${err.message}`);
    } finally {
      state.savingInProgress = false;
    }
  }

  function getCellBadgeClasses(code) {
    if (code === 'F') return 'bg-rose-500/20 text-rose-300 font-extrabold';
    if (code === 'HE') return 'bg-amber-500/20 text-amber-300 font-extrabold';
    if (code === 'FE') return 'bg-blue-500/20 text-blue-300 font-extrabold';
    if (code === 'FER') return 'bg-purple-500/25 text-purple-200 font-extrabold';
    return 'bg-slate-950/40 text-slate-600';
  }

  function render() {
    const monthCfg = getMonthCfg();
    const sectorCfg = getSectorCfg();
    const visibleDays = getVisibleDays();

    if (!visibleDays.some(d => d.key === state.selectedDayKey)) {
      state.selectedDayKey = visibleDays[0].key;
    }

    container.querySelectorAll('.esc-sector-btn').forEach(btn => {
      const active = btn.dataset.sector === state.sector;
      btn.className = active
        ? 'esc-sector-btn px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-600 text-white transition'
        : 'esc-sector-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800 transition';
    });

    subtitleEl.textContent = `ESCALA ${sectorCfg.label.toUpperCase()} — ${MONTH_FULL[monthCfg.month].toUpperCase()} DE ${monthCfg.year} | BASE 5x2`;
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

    const counts = { F: 0, HE: 0, FE: 0, FER: 0 };
    const isCompactMonth = visibleDays.length > 15;

    let colgroup = '<colgroup>';
    if (sectorCfg.hasTeam) colgroup += '<col style="width: 4.5%;" />';
    colgroup += `<col style="width: ${sectorCfg.hasTeam ? '6%' : '8%'};" />`;
    colgroup += `<col style="width: ${isCompactMonth ? '15.5%' : '22%'};" />`;
    const remainPct = 100 - (sectorCfg.hasTeam ? 4.5 + 6 : 8) - (isCompactMonth ? 15.5 : 22);
    const dayPct = (remainPct / visibleDays.length).toFixed(3);
    visibleDays.forEach(() => { colgroup += `<col style="width: ${dayPct}%;" />`; });
    colgroup += '</colgroup>';

    let html = colgroup + '<thead><tr class="bg-slate-800 text-slate-200 border-b border-slate-700">';
    if (sectorCfg.hasTeam) html += '<th rowspan="2" class="border border-slate-700 py-1 text-[10px] font-bold">Eq.</th>';
    html += '<th rowspan="2" class="border border-slate-700 py-1 text-[10px] font-bold">Turno</th>';
    html += '<th rowspan="2" class="border border-slate-700 py-1 px-2 text-left text-[10px] font-bold">Colaborador</th>';
    visibleDays.forEach(d => {
      const bg = d.red ? 'bg-rose-900/70 text-rose-200' : 'bg-slate-800 text-slate-200';
      const sel = state.selectedDayKey === d.key ? 'ring-1 ring-inset ring-amber-400' : '';
      html += `<th data-daykey="${d.key}" class="esc-day-hdr border border-slate-700 py-1 ${bg} ${sel} cursor-pointer hover:brightness-125 text-[10px] font-bold" title="Ver plantão ${d.d}/${d.m}">${d.d}</th>`;
    });
    html += '</tr><tr class="bg-slate-800/80 text-slate-400">';
    visibleDays.forEach(d => {
      const bg = d.red ? 'bg-rose-900/50 text-rose-300' : 'bg-slate-800/80 text-slate-400';
      html += `<th data-daykey="${d.key}" class="esc-day-hdr border border-slate-700 py-0.5 ${bg} cursor-pointer text-[9px]">${d.dow}</th>`;
    });
    html += '</tr></thead><tbody>';

    const mobileCards = [];

    sectorCfg.staff.forEach((person) => {
      const pSched = state.scheduleData[person.id] || {};
      visibleDays.forEach(d => {
        const c = pSched[d.key];
        if (counts[c] !== undefined) counts[c]++;
      });

      const matchSearch = !state.search ||
        norm(person.name).includes(norm(state.search)) ||
        norm(person.turno).includes(norm(state.search));
      const matchShift = !state.shiftFilter || person.turno.includes(state.shiftFilter);
      const matchCode = !state.codeFilter || visibleDays.some(d => pSched[d.key] === state.codeFilter);
      const isVisible = matchSearch && matchShift && matchCode;
      const dimmed = isVisible ? '' : 'dimmed-row';

      html += `<tr class="${dimmed} transition-opacity">`;
      if (sectorCfg.hasTeam) {
        html += `<td class="border border-slate-800 bg-slate-900 text-center font-bold text-slate-400 text-[10px] truncate px-0.5">${esc(person.team)}</td>`;
      }
      html += `<td class="border border-slate-800 bg-slate-900 text-center font-bold text-blue-300 text-[10px] truncate px-0.5" title="${esc(SHIFT_HOURS[person.turno] || '')}">${esc(person.turno)}</td>`;
      html += `<td data-staffid="${person.id}" class="esc-staff-cell border border-slate-800 bg-slate-900 hover:bg-slate-800 text-left px-2 py-1.5 font-semibold text-slate-100 text-[11px] truncate cursor-pointer" title="${esc(person.name)}">${esc(person.name)}</td>`;

      visibleDays.forEach(d => {
        const code = pSched[d.key] || '';
        const cls = getCellBadgeClasses(code);
        const sel = state.selectedDayKey === d.key ? 'ring-1 ring-inset ring-amber-400' : '';
        const hi = (state.codeFilter && code === state.codeFilter) ? 'ring-1 ring-blue-400' : '';
        const disp = isCompactMonth && code === 'FER' ? 'FR' : code;
        html += `<td data-daykey="${d.key}" data-staffid="${person.id}" title="${esc(person.name)} • ${d.d}/${d.m}: ${code || 'Escalado'}" class="esc-cell border border-slate-800 text-center py-1 ${cls} ${sel} ${hi} ${isCompactMonth ? 'text-[9px]' : 'text-[11px]'} cursor-pointer hover:brightness-125 select-none">${esc(disp)}</td>`;
      });
      html += '</tr>';

      if (isVisible) {
        mobileCards.push(`
          <div class="rounded-xl border border-slate-800 bg-slate-950/70 p-3 space-y-2.5">
            <div class="flex items-center justify-between gap-2">
              <button type="button" data-staffid="${person.id}" class="esc-staff-cell text-left min-w-0">
                <p class="text-xs font-bold text-white truncate">${esc(person.name)}</p>
                <p class="text-[10px] text-slate-400">${person.team ? `Eq. ${esc(person.team)} • ` : ''}Turno <strong class="text-blue-300">${esc(person.turno)}</strong></p>
              </button>
              <span class="text-[10px] px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-400 shrink-0">
                ${visibleDays.filter(d => ['F', 'FE', 'FER'].includes(pSched[d.key])).length} ausências
              </span>
            </div>
            <div class="grid grid-cols-7 gap-1">
              ${visibleDays.map(d => {
                const code = pSched[d.key] || '';
                const cls = code ? getCellBadgeClasses(code) : 'bg-slate-900 text-slate-400';
                const sel = state.selectedDayKey === d.key ? 'ring-1 ring-amber-400' : '';
                return `
                  <button type="button" data-daykey="${d.key}" data-staffid="${person.id}"
                    class="esc-cell rounded-md border ${d.red ? 'border-rose-900/70' : 'border-slate-800'} ${cls} ${sel} py-1 flex flex-col items-center justify-center leading-tight">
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

    ['F', 'HE', 'FE', 'FER'].forEach(c => {
      const el = container.querySelector(`#esc-cnt-${c}`);
      if (el) el.textContent = counts[c];
    });

    container.querySelectorAll('.esc-code-btn').forEach(btn => {
      const act = state.codeFilter === btn.dataset.code;
      btn.classList.toggle('border-blue-500', act);
      btn.classList.toggle('bg-blue-600/20', act);
    });

    const dObj = visibleDays.find(d => d.key === state.selectedDayKey) || visibleDays[0];
    let work = 0, off = 0;
    sectorCfg.staff.forEach(p => {
      const c = (state.scheduleData[p.id] || {})[dObj.key] || '';
      if (c === 'F' || c === 'FE' || c === 'FER') off++;
      else work++;
    });
    container.querySelector('#esc-selected-day-lbl').textContent = `${dObj.d}/${dObj.m} (${dObj.dow})`;
    container.querySelector('#esc-day-stats').textContent = `${work} Escalados • ${off} Ausentes`;

    const hasFilters = Boolean(state.search || state.codeFilter || state.shiftFilter);
    container.querySelector('#esc-clear-filters').classList.toggle('hidden', !hasFilters);
  }

  function openDayModal(dayKey) {
    const monthCfg = getMonthCfg();
    const sectorCfg = getSectorCfg();
    const dObj = buildMonthDays(monthCfg).find(d => d.key === dayKey);
    if (!dObj) return;

    const working = [], off = [];
    sectorCfg.staff.forEach(p => {
      const code = (state.scheduleData[p.id] || {})[dayKey] || '';
      const item = { ...p, code, hours: SHIFT_HOURS[p.turno] || '' };
      if (code === 'F' || code === 'FE' || code === 'FER') off.push(item);
      else working.push(item);
    });

    modalTitleEl.textContent = `Plantão ${sectorCfg.label} — ${dObj.d} de ${MONTH_FULL[monthCfg.month]} (${dObj.dow})`;
    modalBodyEl.innerHTML = `
      <div class="rounded-lg border border-emerald-800/60 bg-emerald-950/20 p-3 space-y-1.5">
        <p class="font-bold text-emerald-300">Em Operação (${working.length})</p>
        ${working.map(w => `
          <div class="flex items-center justify-between bg-slate-950/70 px-2 py-1.5 rounded border border-slate-800">
            <span class="font-semibold text-slate-100 truncate">${esc(w.name)}</span>
            <span class="text-[11px] text-slate-400 shrink-0 ml-2">${w.code === 'HE' ? '<strong class="text-amber-300 mr-1">HE</strong>' : ''}${esc(w.turno)}</span>
          </div>`).join('')}
      </div>
      <div class="rounded-lg border border-rose-800/60 bg-rose-950/20 p-3 space-y-1.5">
        <p class="font-bold text-rose-300">Folga / Férias (${off.length})</p>
        ${off.length ? off.map(o => `
          <div class="flex items-center justify-between bg-slate-950/70 px-2 py-1.5 rounded border border-slate-800">
            <span class="font-semibold text-slate-100 truncate">${esc(o.name)}</span>
            <span class="font-bold text-rose-300 shrink-0 ml-2">${esc(o.code)}</span>
          </div>`).join('') : '<p class="text-slate-500 italic">Nenhuma ausência registrada.</p>'}
      </div>`;
    modalEl.classList.remove('hidden');
  }

  function openStaffModal(staffId) {
    const monthCfg = getMonthCfg();
    const sectorCfg = getSectorCfg();
    const person = sectorCfg.staff.find(p => p.id === staffId);
    if (!person) return;

    const days = buildMonthDays(monthCfg);
    const pSched = state.scheduleData[person.id] || {};
    const byCode = { F: [], HE: [], FE: [], FER: [] };
    days.forEach(d => {
      const c = pSched[d.key];
      if (byCode[c]) byCode[c].push(`${d.d}/${d.m}`);
    });

    modalTitleEl.textContent = `${person.name} — Turno ${person.turno}`;
    modalBodyEl.innerHTML = `
      <div class="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-1.5 text-slate-300">
        <p class="font-bold text-blue-300 uppercase">Resumo — ${MONTH_FULL[monthCfg.month]} ${monthCfg.year}</p>
        <p><strong>Setor:</strong> ${esc(sectorCfg.label)}${person.team ? ` (Equipe ${person.team})` : ''}</p>
        <p><strong>Horário:</strong> ${esc(SHIFT_HOURS[person.turno] || person.turno)}</p>
        <p><strong>Dias trabalhados:</strong> ${days.length - byCode.F.length - byCode.FE.length - byCode.FER.length}</p>
      </div>
      <div class="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-1.5 text-slate-300">
        <p><strong class="text-rose-400">Folgas (F):</strong> ${byCode.F.join(', ') || 'Nenhuma'}</p>
        <p><strong class="text-amber-300">Horas Extras (HE):</strong> ${byCode.HE.join(', ') || 'Nenhuma'}</p>
        <p><strong class="text-blue-300">Feriados (FE):</strong> ${byCode.FE.join(', ') || 'Nenhum'}</p>
        <p><strong class="text-purple-300">Férias (FER):</strong> ${byCode.FER.length ? `${byCode.FER.length} dias (${byCode.FER[0]} a ${byCode.FER[byCode.FER.length - 1]})` : 'Nenhuma'}</p>
      </div>`;
    modalEl.classList.remove('hidden');
  }

  function handleCellClick(target) {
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
      if (state.editMode && isLeader) {
        if (!state.scheduleData[staffid]) state.scheduleData[staffid] = {};
        const cur = state.scheduleData[staffid][daykey] || '';
        const next = getNextCode(cur);
        if (next) state.scheduleData[staffid][daykey] = next;
        else delete state.scheduleData[staffid][daykey];
        render();
        saveSchedule();
      } else {
        state.selectedDayKey = daykey;
        render();
      }
    }
  }

  container.querySelector('#esc-sector-tabs').addEventListener('click', (e) => {
    const btn = e.target.closest('.esc-sector-btn');
    if (btn && btn.dataset.sector !== state.sector) {
      state.sector = btn.dataset.sector;
      state.shiftFilter = null;
      feedbackEl.classList.add('hidden');
      subscribeCurrentSchedule();
    }
  });

  container.querySelector('#esc-month-select').addEventListener('change', (e) => {
    state.monthKey = e.target.value;
    state.periodFilter = 'all';
    feedbackEl.classList.add('hidden');
    subscribeCurrentSchedule();
  });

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
      state.codeFilter = state.codeFilter === btn.dataset.code ? null : btn.dataset.code;
      render();
    });
  });

  shiftsListEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.esc-shift-btn');
    if (btn) {
      state.shiftFilter = state.shiftFilter === btn.dataset.shift ? null : btn.dataset.shift;
      render();
    }
  });

  tableEl.addEventListener('click', (e) => handleCellClick(e.target));
  mobileEl.addEventListener('click', (e) => handleCellClick(e.target));

  const editBtn = container.querySelector('#esc-toggle-edit');
  if (editBtn) {
    editBtn.addEventListener('click', () => {
      state.editMode = !state.editMode;
      editBtn.textContent = state.editMode ? 'Concluir Edição' : 'Editar Escala';
      editBtn.classList.toggle('bg-amber-600', state.editMode);
      editBtn.classList.toggle('text-white', state.editMode);
      container.querySelector('#esc-edit-banner').classList.toggle('hidden', !state.editMode);
    });
  }

  const saveNowBtn = container.querySelector('#esc-save-now');
  if (saveNowBtn) {
    saveNowBtn.addEventListener('click', () => saveSchedule(true));
  }

  const restoreBtn = container.querySelector('#esc-restore-default');
  if (restoreBtn) {
    restoreBtn.addEventListener('click', () => {
      const def = DEFAULT_SCHEDULES[getDocKey()];
      if (!def) {
        showFeedback('warn', 'Não há base padrão pré-cadastrada para este mês/setor.');
        return;
      }
      if (!window.confirm('Isso vai apagar suas alterações manuais e restaurar a escala padrão fixa de Dezembro/2026. Deseja continuar?')) {
        return;
      }
      state.scheduleData = structuredClone(def);
      render();
      saveSchedule(true);
    });
  }

  const uploadBtn = container.querySelector('#esc-upload-btn');
  const uploadInput = container.querySelector('#esc-upload-input');
  if (uploadBtn && uploadInput) {
    uploadBtn.addEventListener('click', () => uploadInput.click());
    uploadInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      uploadInput.value = '';
      if (!file) return;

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
          state.scheduleData = parsed.grid || parsed;
          render();
          await saveSchedule();
          showFeedback('ok', `Arquivo JSON "${file.name}" importado e salvo com sucesso.`);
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

        const { grid, matchedStaff } = mapRowsToSchedule(rows, sectorCfg.staff, monthCfg.daysCount);
        state.scheduleData = grid;
        render();
        await saveSchedule();
        showFeedback('ok', `Importação concluída (${file.name}): ${matchedStaff} colaboradores de ${sectorCfg.label} atualizados e salvos.`);
      } catch (err) {
        console.error('Erro no upload da escala:', err);
        showFeedback('err', `Falha ao importar "${file.name}": ${err.message}`);
      }
    });
  }

  container.querySelector('#esc-open-day-btn').addEventListener('click', () => openDayModal(state.selectedDayKey));
  container.querySelector('#esc-modal-close').addEventListener('click', () => modalEl.classList.add('hidden'));
  modalEl.addEventListener('click', (e) => { if (e.target === modalEl) modalEl.classList.add('hidden'); });

  subscribeCurrentSchedule();
}
