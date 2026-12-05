import { doc, onSnapshot, setDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const MONTHS_CONFIG = [
  { key: '2026-12', label: 'Dezembro 2026 (Atual)', year: 2026, month: 11, daysCount: 31 },
  { key: '2026-11', label: 'Novembro 2026 (Histórico)', year: 2026, month: 10, daysCount: 30 }
];

const DOW_LETTERS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const MONTH_SHORT = { 10: 'Nov', 11: 'Dez' };
const MONTH_FULL = { 10: 'Novembro', 11: 'Dezembro' };

const SHIFT_HOURS = {
  // Helpdesk & Liderança
  M: '07:00 às 16:24',
  Inter: '09:00 às 18:24',
  N: '12:36 às 22:00',
  // Teleoperadores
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
      { id: 'hd8', team: '02', turno: 'N', name: 'Domingos Azevedo Farias' },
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

// Dados iniciais confirmados (01/Dez a 06/Dez - Helpdesk)
const DEFAULT_SCHEDULES = {
  '2026-12_helpdesk': {
    hd1: { '06': 'F' },
    hd2: { '01': 'F', '06': 'F' },
    hd3: { '03': 'F', '06': 'F' },
    hd4: { '02': 'F', '06': 'F' },
    hd5: { '04': 'F', '06': 'F' },
    hd6: { '01': 'F', '05': 'F' },
    hd7: { '02': 'F', '03': 'F' },
    hd8: { '04': 'F' },
    hd9: { '01': 'F', '05': 'F' },
    hd10: { '02': 'F', '03': 'F' }
  }
};

const CODE_CYCLE = ['', 'F', 'HE', 'FE', 'FER'];

const esc = (str) => String(str ?? '').replace(/[&<>"']/g, m => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[m]));

function buildMonthDays(monthCfg) {
  const days = [];
  for (let d = 1; d <= monthCfg.daysCount; d++) {
    const dt = new Date(monthCfg.year, monthCfg.month, d);
    const dowIdx = dt.getDay();
    days.push({
      key: String(d).padStart(2, '0'),
      d: String(d),
      dow: DOW_LETTERS[dowIdx],
      m: MONTH_SHORT[monthCfg.month],
      red: dowIdx === 0
    });
  }
  return days;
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
    search: '',
    codeFilter: null,
    shiftFilter: null,
    selectedDayKey: String(Math.min(new Date().getDate(), 31)).padStart(2, '0'),
    editMode: false,
    scheduleData: {}
  };

  container.innerHTML = `
    <div class="space-y-3">
      <!-- ABAS DE SETOR + CONTROLES -->
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-3 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
          <div id="esc-sector-tabs" class="flex flex-wrap items-center gap-1.5">
            ${Object.entries(SECTORS).map(([key, cfg]) => `
              <button data-sector="${key}" class="esc-sector-btn px-3.5 py-1.5 rounded-lg text-xs font-bold transition">
                ${esc(cfg.label)}
              </button>
            `).join('')}
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <select id="esc-month-select" class="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs font-semibold text-slate-200 focus:outline-none focus:border-blue-500">
              ${MONTHS_CONFIG.map(m => `<option value="${m.key}">${esc(m.label)}</option>`).join('')}
            </select>

            <div class="relative flex items-center">
              <input id="esc-search" type="text" placeholder="Buscar colaborador..."
                class="w-40 sm:w-48 pl-2.5 pr-6 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500" />
              <button id="esc-clear-filters" type="button" title="Limpar filtros"
                class="hidden absolute right-2 text-slate-400 hover:text-white text-xs font-bold">✕</button>
            </div>

            ${isLeader ? `
              <button id="esc-toggle-edit" type="button"
                class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
                Editar Escala
              </button>
            ` : ''}
          </div>
        </div>

        <!-- FAIXA DE TÍTULO + RESUMO DO DIA -->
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
      </div>

      <!-- ÁREA PRINCIPAL: TABELA + BARRA LATERAL DIREITA (LEGENDA E TURNOS) -->
      <div class="flex flex-col lg:flex-row gap-3 items-start">
        <div class="w-full lg:flex-1 min-w-0 rounded-xl border border-slate-800 bg-slate-900 overflow-hidden shadow-xl">
          <div id="esc-edit-banner" class="hidden bg-amber-500/15 border-b border-amber-500/40 px-3 py-1.5 text-[11px] text-amber-200 flex items-center justify-between">
            <span><strong>Modo Edição ativo:</strong> clique em qualquer célula para alternar (Vazio → F → HE → FE → FER). Salvamento automático.</span>
            <span id="esc-save-status" class="font-bold text-emerald-300"></span>
          </div>
          <div class="overflow-x-auto">
            <table id="esc-table" class="sched-table w-full min-w-[920px]"></table>
          </div>
        </div>

        <!-- BARRA LATERAL DIREITA: LEGENDA + TURNOS -->
        <aside class="w-full lg:w-52 shrink-0 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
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

    <!-- MODAL DE DETALHES (DIA OU COLABORADOR) -->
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
  const shiftsListEl = container.querySelector('#esc-shifts-list');
  const shiftsTitleEl = container.querySelector('#esc-shifts-title');
  const subtitleEl = container.querySelector('#esc-subtitle');
  const modalEl = container.querySelector('#esc-modal');
  const modalTitleEl = container.querySelector('#esc-modal-title');
  const modalBodyEl = container.querySelector('#esc-modal-body');

  function getDocKey() {
    return `${state.monthKey}_${state.sector}`;
  }

  function getMonthCfg() {
    return MONTHS_CONFIG.find(m => m.key === state.monthKey) || MONTHS_CONFIG[0];
  }

  function getSectorCfg() {
    return SECTORS[state.sector] || SECTORS.helpdesk;
  }

  function subscribeCurrentSchedule() {
    stopEscalaHelpdesk();
    const docKey = getDocKey();
    state.scheduleData = structuredClone(DEFAULT_SCHEDULES[docKey] || {});
    render();

    if (!db) return;
    try {
      const ref = doc(db, 'escalas_mensais', docKey);
      unsubSnapshot = onSnapshot(ref, (snap) => {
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

  async function saveSchedule() {
    if (!db || !isLeader) return;
    const statusEl = container.querySelector('#esc-save-status');
    if (statusEl) statusEl.textContent = 'Salvando...';
    try {
      await setDoc(doc(db, 'escalas_mensais', getDocKey()), {
        monthKey: state.monthKey,
        sector: state.sector,
        grid: state.scheduleData,
        updatedAt: new Date().toISOString()
      }, { merge: true });
      if (statusEl) {
        statusEl.textContent = 'Salvo ✓';
        setTimeout(() => { if (statusEl) statusEl.textContent = ''; }, 1800);
      }
    } catch (err) {
      if (statusEl) statusEl.textContent = 'Erro ao salvar';
      console.error('Erro ao salvar escala:', err);
    }
  }

  function render() {
    const monthCfg = getMonthCfg();
    const sectorCfg = getSectorCfg();
    const days = buildMonthDays(monthCfg);

    if (!days.some(d => d.key === state.selectedDayKey)) {
      state.selectedDayKey = days[0].key;
    }

    // Abas de setor
    container.querySelectorAll('.esc-sector-btn').forEach(btn => {
      const active = btn.dataset.sector === state.sector;
      btn.className = active
        ? 'esc-sector-btn px-3.5 py-1.5 rounded-lg text-xs font-bold bg-blue-600 text-white transition'
        : 'esc-sector-btn px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800 transition';
    });

    subtitleEl.textContent = `ESCALA ${sectorCfg.label.toUpperCase()} — ${MONTH_FULL[monthCfg.month].toUpperCase()} DE ${monthCfg.year} | BASE 5x2`;
    shiftsTitleEl.textContent = `Turnos ${sectorCfg.label}`;

    // Lista de turnos na barra lateral
    shiftsListEl.innerHTML = sectorCfg.shifts.map(sh => {
      const act = state.shiftFilter === sh;
      return `
        <button data-shift="${esc(sh)}" class="esc-shift-btn w-full flex items-center justify-between px-2 py-1.5 rounded-lg border text-[11px] transition ${
          act ? 'border-blue-500 bg-blue-600/20 text-white font-bold' : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:bg-slate-800'
        }">
          <span class="font-extrabold text-blue-300">${esc(sh)}</span>
          <span class="text-slate-400">${esc(SHIFT_HOURS[sh] || '')}</span>
        </button>`;
    }).join('');

    // Tabela
    let html = '<thead>';
    html += '<tr class="bg-slate-800 text-slate-200">';
    if (sectorCfg.hasTeam) html += '<th rowspan="2" class="w-10 text-[11px] font-bold">Eq.</th>';
    html += '<th rowspan="2" class="w-16 text-[11px] font-bold">Turno</th>';
    html += '<th rowspan="2" class="sticky left-0 z-10 bg-slate-800 text-left px-2 min-w-[170px] text-[11px] font-bold">Colaborador</th>';
    days.forEach(d => {
      const bg = d.red ? 'bg-rose-900/70 text-rose-200' : 'bg-slate-800 text-slate-200';
      const sel = state.selectedDayKey === d.key ? 'selected-day' : '';
      html += `<th data-daykey="${d.key}" class="esc-day-hdr ${bg} ${sel} cursor-pointer hover:brightness-125 text-[11px] font-bold min-w-[26px]" title="Ver plantão ${d.d}/${d.m}">${d.d}</th>`;
    });
    html += '</tr><tr class="bg-slate-800/80 text-slate-400">';
    days.forEach(d => {
      const bg = d.red ? 'bg-rose-900/50 text-rose-300' : 'bg-slate-800/80 text-slate-400';
      html += `<th data-daykey="${d.key}" class="esc-day-hdr ${bg} cursor-pointer text-[10px]">${d.dow}</th>`;
    });
    html += '</tr></thead><tbody>';

    const counts = { F: 0, HE: 0, FE: 0, FER: 0 };

    sectorCfg.staff.forEach((person) => {
      const pSched = state.scheduleData[person.id] || {};
      days.forEach(d => {
        const c = pSched[d.key];
        if (counts[c] !== undefined) counts[c]++;
      });

      const matchSearch = !state.search ||
        person.name.toLowerCase().includes(state.search.toLowerCase()) ||
        person.turno.toLowerCase().includes(state.search.toLowerCase());
      const matchShift = !state.shiftFilter || person.turno === state.shiftFilter;
      const matchCode = !state.codeFilter || days.some(d => pSched[d.key] === state.codeFilter);
      const dimmed = (matchSearch && matchShift && matchCode) ? '' : 'dimmed-row';

      html += `<tr class="${dimmed} transition-opacity">`;
      if (sectorCfg.hasTeam) {
        html += `<td class="bg-slate-900 font-bold text-slate-400 text-[11px]">${esc(person.team)}</td>`;
      }
      html += `<td class="bg-slate-900 font-bold text-blue-300 text-[11px] whitespace-nowrap">${esc(person.turno)}</td>`;
      html += `<td data-staffid="${person.id}" class="esc-staff-cell sticky left-0 z-10 bg-slate-900 hover:bg-slate-800 text-left px-2 font-semibold text-slate-100 text-xs whitespace-nowrap cursor-pointer" title="Ver resumo de ${esc(person.name)}">${esc(person.name)}</td>`;

      days.forEach(d => {
        const code = pSched[d.key] || '';
        let cls = 'cell-work';
        if (code === 'F') cls = 'cell-f';
        else if (code === 'HE') cls = 'cell-he';
        else if (code === 'FE') cls = 'cell-fe';
        else if (code === 'FER') cls = 'bg-purple-500/20 text-purple-300 font-extrabold';

        const sel = state.selectedDayKey === d.key ? 'selected-day' : '';
        const hi = (state.codeFilter && code === state.codeFilter) ? 'ring-1 ring-blue-400' : '';
        html += `<td data-daykey="${d.key}" data-staffid="${person.id}" class="esc-cell ${cls} ${sel} ${hi} text-[11px] cursor-pointer hover:brightness-125">${esc(code)}</td>`;
      });
      html += '</tr>';
    });

    html += '</tbody>';
    tableEl.innerHTML = html;

    // Contadores legenda
    ['F', 'HE', 'FE', 'FER'].forEach(c => {
      const el = container.querySelector(`#esc-cnt-${c}`);
      if (el) el.textContent = counts[c];
    });

    container.querySelectorAll('.esc-code-btn').forEach(btn => {
      const act = state.codeFilter === btn.dataset.code;
      btn.classList.toggle('border-blue-500', act);
      btn.classList.toggle('bg-blue-600/20', act);
    });

    // Resumo do dia selecionado
    const dObj = days.find(d => d.key === state.selectedDayKey) || days[0];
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
            <span class="text-[11px] text-slate-400 shrink-0 ml-2">${w.code === 'HE' ? '<strong class="text-amber-300 mr-1">HE</strong>' : ''}${esc(w.turno)} (${esc(w.hours)})</span>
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

    modalTitleEl.textContent = `${person.name} — Turno ${person.turno} (${SHIFT_HOURS[person.turno] || ''})`;
    modalBodyEl.innerHTML = `
      <div class="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-1.5 text-slate-300">
        <p class="font-bold text-blue-300 uppercase">Resumo — ${MONTH_FULL[monthCfg.month]} ${monthCfg.year}</p>
        <p><strong>Setor:</strong> ${esc(sectorCfg.label)}${person.team ? ` (Equipe ${person.team})` : ''}</p>
        <p><strong>Turno:</strong> ${esc(person.turno)} (${esc(SHIFT_HOURS[person.turno] || '')})</p>
        <p><strong>Dias trabalhados:</strong> ${days.length - byCode.F.length - byCode.FE.length - byCode.FER.length}</p>
      </div>
      <div class="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-1.5 text-slate-300">
        <p><strong class="text-rose-400">Folgas (F):</strong> ${byCode.F.join(', ') || 'Nenhuma'}</p>
        <p><strong class="text-amber-300">Horas Extras (HE):</strong> ${byCode.HE.join(', ') || 'Nenhuma'}</p>
        <p><strong class="text-blue-300">Feriados (FE):</strong> ${byCode.FE.join(', ') || 'Nenhum'}</p>
        <p><strong class="text-purple-300">Férias (FER):</strong> ${byCode.FER.join(', ') || 'Nenhuma'}</p>
      </div>`;
    modalEl.classList.remove('hidden');
  }

  // Eventos
  container.querySelector('#esc-sector-tabs').addEventListener('click', (e) => {
    const btn = e.target.closest('.esc-sector-btn');
    if (btn && btn.dataset.sector !== state.sector) {
      state.sector = btn.dataset.sector;
      state.shiftFilter = null;
      subscribeCurrentSchedule();
    }
  });

  container.querySelector('#esc-month-select').addEventListener('change', (e) => {
    state.monthKey = e.target.value;
    subscribeCurrentSchedule();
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

  tableEl.addEventListener('click', (e) => {
    const dayHdr = e.target.closest('.esc-day-hdr');
    if (dayHdr) {
      state.selectedDayKey = dayHdr.dataset.daykey;
      render();
      openDayModal(state.selectedDayKey);
      return;
    }
    const staffCell = e.target.closest('.esc-staff-cell');
    if (staffCell) {
      openStaffModal(staffCell.dataset.staffid);
      return;
    }
    const cell = e.target.closest('.esc-cell');
    if (cell) {
      const { staffid, daykey } = cell.dataset;
      if (state.editMode && isLeader) {
        if (!state.scheduleData[staffid]) state.scheduleData[staffid] = {};
        const cur = state.scheduleData[staffid][daykey] || '';
        const next = CODE_CYCLE[(CODE_CYCLE.indexOf(cur) + 1) % CODE_CYCLE.length];
        if (next) state.scheduleData[staffid][daykey] = next;
        else delete state.scheduleData[staffid][daykey];
        render();
        saveSchedule();
      } else {
        state.selectedDayKey = daykey;
        render();
      }
    }
  });

  container.querySelector('#esc-open-day-btn').addEventListener('click', () => openDayModal(state.selectedDayKey));
  container.querySelector('#esc-modal-close').addEventListener('click', () => modalEl.classList.add('hidden'));
  modalEl.addEventListener('click', (e) => { if (e.target === modalEl) modalEl.classList.add('hidden'); });

  subscribeCurrentSchedule();
}
