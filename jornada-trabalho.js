import {
  doc,
  onSnapshot,
  setDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const DEFAULT_JORNADA = [
  { id: 'jt1',  name: 'Lucas Lobato da Fonseca',           funcao: 'Ligação',    turno: 'Madrugada', entrada: '00:00', saida: '06:20', intervalo: '1º: 01:00–01:10 | 2º: 03:00–03:20 | 3º: 05:00–05:10' },
  { id: 'jt2',  name: 'Micael Alexander Brito Sousa',      funcao: 'Líder',      turno: 'Manhã',     entrada: '07:00', saida: '16:24', intervalo: 'Almoço: 11:00–12:00' },
  { id: 'jt3',  name: 'Antonio David Palheta de Freitas',  funcao: 'Ligação',    turno: 'Manhã',     entrada: '07:00', saida: '13:20', intervalo: '1º: 07:30–07:40 ou 08:10–08:20 | 2º: 10:20–10:40 | 3º: 11:50–12:00' },
  { id: 'jt4',  name: 'Lucas Mota Bentes',                 funcao: 'Helpdesk',   turno: 'Manhã',     entrada: '07:00', saida: '16:24', intervalo: 'Almoço: 11:00–12:00' },
  { id: 'jt5',  name: 'Murilo Marinho Costa',              funcao: 'Helpdesk',   turno: 'Manhã',     entrada: '07:00', saida: '16:24', intervalo: 'Almoço: 10:00–11:00' },
  { id: 'jt6',  name: 'Matheus Jovino da Costa Rodrigues', funcao: 'Ligação',    turno: 'Manhã',     entrada: '08:00', saida: '14:20', intervalo: '1º: 09:00–09:10 | 2º: 11:00–11:20 | 3º: 12:50–13:00' },
  { id: 'jt7',  name: 'Evely da Silva Castro',             funcao: 'Ligação',    turno: 'Manhã',     entrada: '08:00', saida: '14:20', intervalo: '1º: 09:20–09:30 | 2º: 11:40–12:00 | 3º: 13:10–13:20' },
  { id: 'jt8',  name: 'Wilken',                            funcao: 'Supervisor', turno: 'Comercial', entrada: '08:00', saida: '18:00', intervalo: 'Almoço: 12:00–14:00' },
  { id: 'jt9',  name: 'Iane Brito de Azevedo',             funcao: 'Helpdesk',   turno: 'Inter',     entrada: '09:00', saida: '18:24', intervalo: 'Almoço: 12:00–13:00' },
  { id: 'jt10', name: 'Matheus de Medeiros Tavares',       funcao: 'Helpdesk',   turno: 'Inter',     entrada: '09:00', saida: '18:24', intervalo: 'Almoço: 13:00–14:00' },
  { id: 'jt11', name: 'Agape Gabriely Mota Miranda',       funcao: 'Ligação',    turno: 'Tarde',     entrada: '12:00', saida: '18:20', intervalo: '1º: 13:00–13:10 | 2º: 15:40–16:00 | 3º: 17:00–17:10' },
  { id: 'jt12', name: 'Jean Batista Silva',                funcao: 'Ligação',    turno: 'Tarde',     entrada: '12:40', saida: '19:00', intervalo: '1º: 14:00–14:10 | 2º: 16:00–16:10 | 3º: 18:00–18:10' },
  { id: 'jt13', name: 'Leonardo dos Santos Sarmento',      funcao: 'Líder',      turno: 'Noite',     entrada: '12:36', saida: '22:00', intervalo: 'Almoço: 16:00–17:00' },
  { id: 'jt14', name: 'Rodolfo Tavares da Silva',          funcao: 'Helpdesk',   turno: 'Noite',     entrada: '12:36', saida: '22:00', intervalo: 'Almoço: 18:00–19:00' },
  { id: 'jt15', name: 'Domingos Azevedo Farias',           funcao: 'Helpdesk',   turno: 'Noite',     entrada: '12:36', saida: '22:00', intervalo: 'Almoço: 17:00–18:00' },
  { id: 'jt16', name: 'Luis Henrique Leal Amaral',         funcao: 'Helpdesk',   turno: 'Noite',     entrada: '12:36', saida: '22:00', intervalo: 'Almoço: 19:00–20:00' },
  { id: 'jt17', name: 'Vitoria Nogueira da Silva',         funcao: 'Ligação',    turno: 'Tarde',     entrada: '14:00', saida: '20:20', intervalo: '1º: 15:00–15:10 | 2º: 17:00–17:20 | 3º: 18:50–19:00' }
];

import { esc, norm, fmtDateTimeBR } from "./shared/utils.js";
import { logLeaderAction } from "./shared/audit-log.js";
import { DEFAULT_SCHEDULES } from "./shared/escala-data.js";
import { formatISODateBR } from "./shared/escala-slim-ui.js";
import {
  LINKED_SCHEDULE_SECTORS,
  resolveJornadaWithSchedules,
  buildJornadaTimelineItem,
  formatMinToHHMM,
  getScheduleBadgeInfo,
  renderJornadaGanttView,
  renderJornadaDetailModalBody
} from "./shared/jornada-gantt.js";

function getTodayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function shiftISODate(isoDate, deltaDays) {
  const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const base = m
    ? new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10))
    : new Date();
  base.setDate(base.getDate() + deltaDays);
  return `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-${String(base.getDate()).padStart(2, '0')}`;
}

let activeStopper = null;

export function stopJornadaTrabalho() {
  if (typeof activeStopper === 'function') {
    activeStopper();
    activeStopper = null;
  }
}

export function initJornadaTrabalho({
  db,
  container,
  isLeader = false,
  userUid = '',
  userRole = '',
  userName = '',
  userEmail = '',
  nowMinOverride = null,
  initialDateISO = null,
  initialSpecialDocs = null
}) {
  if (!container) return;
  stopJornadaTrabalho();

  const myName = String(userName || userEmail || 'Líder').trim();
  const actor = { uid: userUid, name: myName, email: userEmail, role: userRole };
  let unsub = null;
  let unsubSpecial = null;
  let unsubSchedules = [];
  let subscribedMonthKey = '';
  let clockTimer = null;

  const todayISO = initialDateISO && /^\d{4}-\d{2}-\d{2}$/.test(initialDateISO)
    ? initialDateISO
    : getTodayISO();

  const state = {
    rows: JSON.parse(JSON.stringify(DEFAULT_JORNADA)),
    updatedAt: '',
    updatedBy: '',
    selectedDateISO: todayISO,
    scheduleGrids: { helpdesk: {}, teleoperadores: {}, lideranca: {} },
    scheduleMeta: {
      helpdesk: { maintenanceMode: false },
      teleoperadores: { maintenanceMode: false },
      lideranca: { maintenanceMode: false }
    },
    specialDocs: initialSpecialDocs
      ? JSON.parse(JSON.stringify(initialSpecialDocs))
      : { relacionamento: [], sucesso_cliente: [] },
    resolvedRows: [],
    search: '',
    filterTurno: 'todos',
    filterFuncao: 'todas',
    viewMode: 'gantt', // 'gantt' | 'table'
    liveFilter: 'all', // 'all' | 'working' | 'break' | 'off' | 'scheduled' | 'off_schedule'
    hideOff: false,
    editMode: false,
    saving: false,
    draft: null
  };

  const DEFAULT_FUNCOES = ['Helpdesk', 'Ligação', 'Líder', 'Supervisor'];
  const DEFAULT_TURNOS = ['Madrugada', 'Manhã', 'Inter', 'Tarde', 'Noite', 'Comercial'];
  let lastFuncaoSig = '';
  let lastTurnoSig = '';

  function getNowMin() {
    if (typeof nowMinOverride === 'number' && !Number.isNaN(nowMinOverride)) {
      return nowMinOverride;
    }
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  }

  function isViewingToday() {
    return state.selectedDateISO === todayISO;
  }

  function stopScheduleSubscriptions() {
    unsubSchedules.forEach(fn => { if (typeof fn === 'function') fn(); });
    unsubSchedules = [];
    subscribedMonthKey = '';
  }

  function subscribeMonthSchedules(monthKey) {
    if (!monthKey || monthKey === subscribedMonthKey) return;
    stopScheduleSubscriptions();
    subscribedMonthKey = monthKey;

    LINKED_SCHEDULE_SECTORS.forEach(secKey => {
      const defGrid = DEFAULT_SCHEDULES[`${monthKey}_${secKey}`] || {};
      state.scheduleGrids[secKey] = JSON.parse(JSON.stringify(defGrid));
      state.scheduleMeta[secKey] = { maintenanceMode: false };

      if (!db) return;
      const docKey = `${monthKey}_${secKey}`;
      const u = onSnapshot(doc(db, 'escalas_mensais', docKey), (snap) => {
        if (snap.exists()) {
          const d = snap.data() || {};
          const official = d.grid && typeof d.grid === 'object' ? d.grid : defGrid;
          const hasDraft = Boolean(isLeader && d.hasPendingDraft && d.draftGrid && typeof d.draftGrid === 'object');
          state.scheduleGrids[secKey] = JSON.parse(JSON.stringify(hasDraft ? d.draftGrid : official));
          state.scheduleMeta[secKey] = { maintenanceMode: Boolean(d.maintenanceMode) };
        } else {
          state.scheduleGrids[secKey] = JSON.parse(JSON.stringify(defGrid));
          state.scheduleMeta[secKey] = { maintenanceMode: false };
        }
        renderMainView();
      }, () => {
        state.scheduleGrids[secKey] = JSON.parse(JSON.stringify(defGrid));
        renderMainView();
      });
      unsubSchedules.push(u);
    });
  }

  function subscribeSpecialSchedules() {
    if (typeof unsubSpecial === 'function') { unsubSpecial(); unsubSpecial = null; }
    if (!db) return;
    unsubSpecial = onSnapshot(doc(db, 'escalas_especiais', 'relacionamento'), (snap) => {
      if (snap.exists()) {
        const d = snap.data() || {};
        if (Array.isArray(d.schedules)) {
          state.specialDocs.relacionamento = JSON.parse(JSON.stringify(d.schedules));
        } else if (d.title || d.helpdeskRows || d.teleRows) {
          state.specialDocs.relacionamento = [JSON.parse(JSON.stringify(d))];
        } else {
          state.specialDocs.relacionamento = [];
        }
      } else {
        state.specialDocs.relacionamento = [];
      }
      renderMainView();
    }, () => {});
  }

  container.innerHTML = `
    <div class="space-y-3 w-full max-w-full">
      <!-- Cabeçalho e Filtros -->
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-sm sm:text-base font-extrabold text-white">Jornada de Trabalho — Timeline Gantt de Horários e Intervalos</h2>
            <p id="jt-subtitle" class="text-[11px] text-slate-400">Integrada em tempo real às escalas de Helpdesk, Teleoperadores e Escalas Especiais</p>
          </div>

          <div class="flex flex-wrap items-center gap-2 text-xs">
            <div class="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5">
              <button type="button" data-jt-view="gantt"
                class="jt-view-btn px-2.5 py-1 rounded-md text-[11px] font-bold transition bg-sky-600 text-white">
                📊 Timeline Gantt
              </button>
              <button type="button" data-jt-view="table"
                class="jt-view-btn px-2.5 py-1 rounded-md text-[11px] font-semibold transition text-slate-300 hover:text-white">
                📋 Tabela
              </button>
            </div>

            <!-- Seletor de Data integrado à Escala -->
            <div class="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-1 py-0.5">
              <button id="jt-date-prev" type="button" class="px-1.5 py-1 rounded hover:bg-slate-800 text-slate-300 font-bold" title="Dia anterior">◀</button>
              <input id="jt-date" type="date" value="${esc(state.selectedDateISO)}"
                class="bg-transparent text-[11px] font-mono font-bold text-sky-200 focus:outline-none px-1"
                title="Escolher data para consultar a escala de Helpdesk e Teleoperadores" />
              <button id="jt-date-next" type="button" class="px-1.5 py-1 rounded hover:bg-slate-800 text-slate-300 font-bold" title="Próximo dia">▶</button>
              <button id="jt-date-today" type="button"
                class="hidden px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-500 text-[10px] font-bold text-white transition">
                Hoje
              </button>
            </div>

            <input id="jt-search" type="text" placeholder="Buscar colaborador..."
              class="w-36 sm:w-44 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 placeholder-slate-500" />
            <select id="jt-filter-funcao" class="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200">
              <option value="todas">Todas as funções</option>
              ${DEFAULT_FUNCOES.map(f => `<option value="${esc(f)}">${esc(f)}</option>`).join('')}
            </select>
            <select id="jt-filter-turno" class="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200">
              <option value="todos">Todos os turnos</option>
              ${DEFAULT_TURNOS.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('')}
            </select>
            ${isLeader ? `
              <button id="jt-edit-btn" type="button"
                class="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 font-bold text-white transition">
                Editar Jornada
              </button>
            ` : ''}
          </div>
        </div>
        <div id="jt-feedback" class="hidden rounded-lg px-3 py-2 text-xs border"></div>
      </div>

      <!-- Editor (somente Liderança) -->
      <div id="jt-editor-box" class="hidden rounded-xl border border-amber-500/40 bg-slate-900 p-4 space-y-3"></div>

      <!-- Painel Principal (Timeline Gantt ou Tabela) -->
      <div class="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden shadow-xl">
        <div class="px-4 py-2.5 bg-slate-800/80 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div class="flex flex-wrap items-center gap-2">
            <span id="jt-count" class="font-bold text-slate-200">0 colaboradores</span>
            <span id="jt-sync-badge" class="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[10px] font-bold">
              ✓ Sincronizada com Escalas (Helpdesk + Teleoperadores)
            </span>
          </div>
          <span class="text-[11px] text-slate-400">Clique em um colaborador para ampliar o turno e ver os intervalos</span>
        </div>

        <div id="jt-gantt-wrap"></div>

        <div id="jt-table-wrap" class="hidden overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs">
            <thead>
              <tr class="bg-slate-950/70 text-[10px] uppercase text-slate-400 border-b border-slate-800">
                <th class="py-2.5 px-3">Colaborador</th>
                <th class="py-2.5 px-3 text-center">Escala</th>
                <th class="py-2.5 px-3">Turno</th>
                <th class="py-2.5 px-3 text-center">Entrada</th>
                <th class="py-2.5 px-3 text-center">Saída</th>
                <th class="py-2.5 px-3">Intervalo / Pausas</th>
              </tr>
            </thead>
            <tbody id="jt-tbody" class="divide-y divide-slate-800/70"></tbody>
          </table>
        </div>
      </div>

      <!-- Modal Detalhado do Turno / Intervalos -->
      <div id="jt-detail-modal" class="hidden fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
        <div class="w-full max-w-lg rounded-2xl border border-sky-500/40 bg-slate-900 shadow-2xl overflow-hidden">
          <div class="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-800 bg-slate-950/90">
            <h3 id="jt-detail-title" class="text-sm font-extrabold text-sky-200 truncate">Jornada do Colaborador</h3>
            <button id="jt-detail-close" type="button"
              class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 transition">
              Fechar
            </button>
          </div>
          <div id="jt-detail-body" class="p-4 space-y-3 text-xs text-slate-200"></div>
        </div>
      </div>
    </div>
  `;

  const subtitleEl = container.querySelector('#jt-subtitle');
  const feedbackEl = container.querySelector('#jt-feedback');
  const dateInputEl = container.querySelector('#jt-date');
  const datePrevBtn = container.querySelector('#jt-date-prev');
  const dateNextBtn = container.querySelector('#jt-date-next');
  const dateTodayBtn = container.querySelector('#jt-date-today');
  const searchEl = container.querySelector('#jt-search');
  const filterFuncaoEl = container.querySelector('#jt-filter-funcao');
  const filterTurnoEl = container.querySelector('#jt-filter-turno');
  const editBtn = container.querySelector('#jt-edit-btn');
  const editorBox = container.querySelector('#jt-editor-box');
  const countEl = container.querySelector('#jt-count');
  const ganttWrapEl = container.querySelector('#jt-gantt-wrap');
  const tableWrapEl = container.querySelector('#jt-table-wrap');
  const tbodyEl = container.querySelector('#jt-tbody');
  const detailModalEl = container.querySelector('#jt-detail-modal');
  const detailTitleEl = container.querySelector('#jt-detail-title');
  const detailBodyEl = container.querySelector('#jt-detail-body');
  const detailCloseBtn = container.querySelector('#jt-detail-close');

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

  function buildUniqueOptions(defaults, values) {
    const seen = new Set();
    const out = [];
    for (const raw of [...defaults, ...values]) {
      const v = String(raw || '').trim();
      const key = norm(v);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(v);
    }
    return out;
  }

  function syncFilterOptions(sourceRows) {
    const funcoes = buildUniqueOptions(DEFAULT_FUNCOES, sourceRows.map(r => r.funcao));
    const fSig = funcoes.join('|');
    if (fSig !== lastFuncaoSig) {
      lastFuncaoSig = fSig;
      filterFuncaoEl.innerHTML = `<option value="todas">Todas as funções</option>${funcoes.map(f => `<option value="${esc(f)}">${esc(f)}</option>`).join('')}`;
      if (state.filterFuncao !== 'todas' && !funcoes.some(f => norm(f) === norm(state.filterFuncao))) {
        state.filterFuncao = 'todas';
      }
      filterFuncaoEl.value = state.filterFuncao;
    }

    const turnos = buildUniqueOptions(DEFAULT_TURNOS, sourceRows.map(r => r.turno));
    const tSig = turnos.join('|');
    if (tSig !== lastTurnoSig) {
      lastTurnoSig = tSig;
      filterTurnoEl.innerHTML = `<option value="todos">Todos os turnos</option>${turnos.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('')}`;
      if (state.filterTurno !== 'todos' && !turnos.some(t => norm(t) === norm(state.filterTurno))) {
        state.filterTurno = 'todos';
      }
      filterTurnoEl.value = state.filterTurno;
    }
  }

  function syncViewButtons() {
    container.querySelectorAll('.jt-view-btn').forEach(btn => {
      const isAct = btn.dataset.jtView === state.viewMode;
      btn.className = `jt-view-btn px-2.5 py-1 rounded-md text-[11px] transition ${
        isAct ? 'font-bold bg-sky-600 text-white' : 'font-semibold text-slate-300 hover:text-white'
      }`;
    });
  }

  async function saveChanges() {
    if (!db || !isLeader || !state.draft || state.saving) return;
    state.saving = true;
    const saveBtn = editorBox.querySelector('#jt-save');
    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.textContent = 'Salvando...';
    }
    const cleanRows = state.draft
      .map((r, i) => ({
        id: r.id || `jt_${Date.now()}_${i}`,
        name: String(r.name || '').trim(),
        funcao: String(r.funcao || '').trim(),
        turno: String(r.turno || '').trim(),
        entrada: String(r.entrada || '').trim(),
        saida: String(r.saida || '').trim(),
        intervalo: String(r.intervalo || '').trim()
      }))
      .filter(r => r.name);

    try {
      const prevNames = new Set((state.rows || []).map(r => r.name));
      const nextNames = new Set(cleanRows.map(r => r.name));
      const added = [...nextNames].filter(n => !prevNames.has(n));
      const removed = [...prevNames].filter(n => !nextNames.has(n));
      await setDoc(doc(db, 'jornada_trabalho', 'padrao'), {
        rows: cleanRows,
        updatedBy: myName,
        updatedAt: new Date().toISOString()
      });
      const diffParts = [`${cleanRows.length} colaborador(es) na tabela`];
      if (added.length) diffParts.push(`Adicionados: ${added.join(', ')}`);
      if (removed.length) diffParts.push(`Removidos: ${removed.join(', ')}`);
      logLeaderAction({
        db,
        module: 'jornada',
        action: 'update',
        summary: 'Atualizou Jornada de Trabalho (Base 5x2)',
        target: 'Horários e Intervalos',
        details: diffParts.join(' • '),
        actor
      });
      state.editMode = false;
      state.draft = null;
      showFeedback('ok', 'Jornada de Trabalho salva e atualizada em tempo real.');
      render();
    } catch (err) {
      showFeedback('err', `Erro ao salvar (adicione "jornada_trabalho" nas regras do Firestore): ${err.message}`);
    } finally {
      state.saving = false;
      const curSaveBtn = editorBox.querySelector('#jt-save');
      if (curSaveBtn) {
        curSaveBtn.disabled = false;
        curSaveBtn.textContent = 'Salvar';
      }
    }
  }

  function renderEditor() {
    if (!state.editMode || !isLeader || !state.draft) {
      editorBox.classList.add('hidden');
      editorBox.innerHTML = '';
      return;
    }

    editorBox.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
        <span class="text-xs font-extrabold uppercase text-amber-300">✏️ Editando Jornada de Trabalho</span>
        <div class="flex items-center gap-2">
          <button id="jt-add-row" type="button" class="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-[11px] font-bold text-white">+ Adicionar Colaborador</button>
          <button id="jt-cancel" type="button" class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-300 font-semibold">Cancelar</button>
          <button id="jt-save" type="button" class="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-[11px] font-bold text-white">Salvar</button>
        </div>
      </div>

      <div class="overflow-x-auto rounded-lg border border-slate-800">
        <table class="w-full text-left border-collapse text-xs">
          <thead>
            <tr class="bg-slate-950 text-[10px] uppercase text-slate-400 border-b border-slate-800">
              <th class="p-2">Colaborador</th>
              <th class="p-2 w-28">Função</th>
              <th class="p-2 w-28">Turno</th>
              <th class="p-2 w-20">Entrada</th>
              <th class="p-2 w-20">Saída</th>
              <th class="p-2">Intervalo / Pausas</th>
              <th class="p-2 w-8 text-center">✕</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/70">
            ${state.draft.map((r, idx) => `
              <tr data-idx="${idx}">
                <td class="p-1.5"><input data-f="name" value="${esc(r.name)}" class="jt-inp w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100" /></td>
                <td class="p-1.5"><input data-f="funcao" value="${esc(r.funcao)}" class="jt-inp w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-200" /></td>
                <td class="p-1.5"><input data-f="turno" value="${esc(r.turno)}" class="jt-inp w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-200" /></td>
                <td class="p-1.5"><input data-f="entrada" value="${esc(r.entrada)}" class="jt-inp w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-emerald-300 font-mono" /></td>
                <td class="p-1.5"><input data-f="saida" value="${esc(r.saida)}" class="jt-inp w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-amber-300 font-mono" /></td>
                <td class="p-1.5"><input data-f="intervalo" value="${esc(r.intervalo)}" class="jt-inp w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-200" /></td>
                <td class="p-1.5 text-center"><button type="button" data-del="${idx}" class="jt-del text-rose-400 hover:text-rose-300 font-bold">✕</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
    editorBox.classList.remove('hidden');
  }

  editorBox.addEventListener('input', (e) => {
    const inp = e.target.closest('.jt-inp');
    if (!inp || !state.draft) return;
    const idx = Number(inp.closest('tr')?.dataset.idx);
    if (state.draft[idx]) state.draft[idx][inp.dataset.f] = inp.value;
  });

  editorBox.addEventListener('click', (e) => {
    if (!state.draft) return;
    const delBtn = e.target.closest('.jt-del');
    if (delBtn) {
      state.draft.splice(Number(delBtn.dataset.del), 1);
      renderEditor();
      return;
    }
    if (e.target.closest('#jt-add-row')) {
      state.draft.push({ id: `jt_${Date.now()}`, name: '', funcao: '', turno: '', entrada: '', saida: '', intervalo: '' });
      renderEditor();
      return;
    }
    if (e.target.closest('#jt-cancel')) {
      state.editMode = false;
      state.draft = null;
      render();
      return;
    }
    if (e.target.closest('#jt-save')) {
      saveChanges();
    }
  });

  function closeDetailModal() {
    detailModalEl?.classList.add('hidden');
  }

  function openDetailModal(rowId) {
    const row = state.resolvedRows.find(r => String(r.id) === String(rowId));
    if (!row) return;
    const nowMin = getNowMin();
    const item = buildJornadaTimelineItem(row, nowMin);
    const dateBR = formatISODateBR(state.selectedDateISO);
    detailTitleEl.textContent = `${item.shortName} • ${dateBR || 'Jornada'}`;
    detailBodyEl.innerHTML = renderJornadaDetailModalBody(item, nowMin, state.selectedDateISO, isViewingToday());
    detailModalEl.classList.remove('hidden');
  }

  function setSelectedDate(nextISO) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(nextISO || ''))) return;
    state.selectedDateISO = nextISO;
    if (dateInputEl) dateInputEl.value = nextISO;
    // Se sair do dia de hoje, ajusta filtros exclusivos de "ao vivo"
    if (!isViewingToday() && ['working', 'break', 'off'].includes(state.liveFilter)) {
      state.liveFilter = 'all';
    } else if (isViewingToday() && state.liveFilter === 'scheduled') {
      state.liveFilter = 'all';
    }
    const nextMonthKey = nextISO.slice(0, 7);
    if (nextMonthKey !== subscribedMonthKey) {
      subscribeMonthSchedules(nextMonthKey);
    }
    renderMainView();
  }

  function renderMainView() {
    const resolved = resolveJornadaWithSchedules({
      rows: state.rows,
      selectedDateISO: state.selectedDateISO,
      scheduleGrids: state.scheduleGrids,
      scheduleMeta: state.scheduleMeta,
      specialDocs: state.specialDocs,
      isLeader
    });
    state.resolvedRows = resolved.rows;

    syncFilterOptions(state.resolvedRows);
    syncViewButtons();
    if (dateTodayBtn) dateTodayBtn.classList.toggle('hidden', isViewingToday());
    if (editBtn) editBtn.textContent = state.editMode ? 'Fechar Editor' : 'Editar Jornada';

    const dateBR = formatISODateBR(state.selectedDateISO);
    subtitleEl.textContent = state.updatedAt
      ? `Escala de ${dateBR} integrada • Jornada atualizada por ${state.updatedBy || 'Liderança'} em ${fmtDateTimeBR(state.updatedAt)}`
      : `Escala de ${dateBR} integrada • Timeline Gantt 24h de Helpdesk, Teleoperadores e Liderança`;

    const q = norm(state.search);
    const filteredRows = state.resolvedRows.filter(r => {
      if (state.filterFuncao !== 'todas' && norm(r.funcao) !== norm(state.filterFuncao)) return false;
      if (state.filterTurno !== 'todos' && norm(r.turno) !== norm(state.filterTurno)) return false;
      if (!q) return true;
      return norm(`${r.name} ${r.funcao} ${r.turno} ${r.entrada} ${r.saida} ${r.intervalo} ${r.scheduleMeta?.scheduleCode || ''}`).includes(q);
    });

    const nowMin = getNowMin();
    const items = filteredRows
      .map(r => buildJornadaTimelineItem(r, nowMin))
      .sort((a, b) => a.sortMin - b.sortMin || a.row.name.localeCompare(b.row.name, 'pt-BR'));

    const offCount = items.filter(i => i.isOffToday).length;
    const schedCount = items.length - offCount;
    countEl.textContent = `${items.length} colaborador(es) • ${schedCount} escalado(s) • ${offCount} folga/férias`;

    const isGantt = state.viewMode === 'gantt';
    ganttWrapEl.classList.toggle('hidden', !isGantt);
    tableWrapEl.classList.toggle('hidden', isGantt);

    if (isGantt) {
      ganttWrapEl.innerHTML = renderJornadaGanttView({
        items,
        nowMin,
        nowLabel: formatMinToHHMM(nowMin),
        selectedDateISO: state.selectedDateISO,
        isTodayView: isViewingToday(),
        liveFilter: state.liveFilter,
        hideOff: state.hideOff,
        activeSpecialTitles: resolved.activeSpecialTitles
      });
    } else {
      const tableItems = state.hideOff ? items.filter(i => !i.isOffToday) : items;
      tbodyEl.innerHTML = tableItems.length ? tableItems.map(item => {
        const r = item.row;
        const badge = getScheduleBadgeInfo(item);
        return `
          <tr data-jt-id="${esc(r.id)}" class="jt-row-open ${item.isOffToday ? 'bg-slate-950/45 opacity-75' : ''} hover:bg-slate-800/40 transition cursor-pointer">
            <td class="py-2.5 px-3">
              <div class="font-semibold ${item.isOffToday ? 'text-slate-400' : 'text-slate-100'}">${esc(r.name)}</div>
              ${r.funcao ? `<div class="text-[10px] text-slate-400">${esc(r.funcao)}</div>` : ''}
            </td>
            <td class="py-2.5 px-3 text-center">
              ${badge
                ? `<span class="inline-block px-2 py-0.5 rounded border text-[10px] ${badge.cls}" title="${esc(badge.long)}">${esc(badge.short)}</span>`
                : '<span class="text-slate-600">—</span>'}
            </td>
            <td class="py-2.5 px-3">
              <span class="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-bold text-sky-300">${esc(r.turno || '—')}</span>
            </td>
            <td class="py-2.5 px-3 text-center font-mono font-bold ${item.isOffToday ? 'text-slate-500 line-through' : (item.isSpecial ? 'text-amber-300' : 'text-emerald-300')}">${esc(r.entrada || '—')}</td>
            <td class="py-2.5 px-3 text-center font-mono font-bold ${item.isOffToday ? 'text-slate-500 line-through' : 'text-amber-300'}">${esc(r.saida || '—')}</td>
            <td class="py-2.5 px-3 text-slate-300">${item.isOffToday ? `<span class="text-[11px] text-slate-400 italic">${esc(badge?.long || 'Folga')}</span>` : esc(r.intervalo || '—')}</td>
          </tr>
        `;
      }).join('') : `
        <tr><td colspan="6" class="py-6 text-center text-slate-500">Nenhum colaborador encontrado para este filtro.</td></tr>
      `;
    }
  }

  function render() {
    renderEditor();
    renderMainView();
  }

  container.addEventListener('click', (e) => {
    const viewBtn = e.target.closest('.jt-view-btn');
    if (viewBtn && viewBtn.dataset.jtView !== state.viewMode) {
      state.viewMode = viewBtn.dataset.jtView;
      renderMainView();
      return;
    }
    const liveBtn = e.target.closest('.jt-live-filter-btn');
    if (liveBtn) {
      const next = liveBtn.dataset.liveFilter;
      state.liveFilter = state.liveFilter === next && next !== 'all' ? 'all' : next;
      renderMainView();
      return;
    }
    const rowTrigger = e.target.closest('.jt-row-open');
    if (rowTrigger && !editorBox.contains(rowTrigger)) {
      openDetailModal(rowTrigger.dataset.jtId);
    }
  });

  container.addEventListener('change', (e) => {
    if (e.target && e.target.id === 'jt-hide-off') {
      state.hideOff = Boolean(e.target.checked);
      renderMainView();
    }
  });

  dateInputEl?.addEventListener('change', (e) => setSelectedDate(e.target.value));
  datePrevBtn?.addEventListener('click', () => setSelectedDate(shiftISODate(state.selectedDateISO, -1)));
  dateNextBtn?.addEventListener('click', () => setSelectedDate(shiftISODate(state.selectedDateISO, 1)));
  dateTodayBtn?.addEventListener('click', () => setSelectedDate(todayISO));

  detailCloseBtn?.addEventListener('click', closeDetailModal);
  detailModalEl?.addEventListener('click', (e) => {
    if (e.target === detailModalEl) closeDetailModal();
  });

  const handleEscKey = (e) => {
    if (e.key === 'Escape' && detailModalEl && !detailModalEl.classList.contains('hidden')) {
      closeDetailModal();
    }
  };
  window.addEventListener('keydown', handleEscKey);

  searchEl.addEventListener('input', (e) => { state.search = e.target.value; renderMainView(); });
  filterFuncaoEl.addEventListener('change', (e) => { state.filterFuncao = e.target.value; renderMainView(); });
  filterTurnoEl.addEventListener('change', (e) => { state.filterTurno = e.target.value; renderMainView(); });

  if (editBtn) {
    editBtn.addEventListener('click', () => {
      state.editMode = !state.editMode;
      state.draft = state.editMode ? JSON.parse(JSON.stringify(state.rows)) : null;
      render();
    });
  }

  // Atualiza a agulha de horário ao vivo a cada 60s
  if (nowMinOverride === null) {
    clockTimer = setInterval(() => {
      if (state.viewMode === 'gantt' && isViewingToday()) renderMainView();
    }, 60000);
  }

  subscribeMonthSchedules(state.selectedDateISO.slice(0, 7));
  subscribeSpecialSchedules();

  if (db) {
    unsub = onSnapshot(doc(db, 'jornada_trabalho', 'padrao'), (snap) => {
      if (snap.exists() && Array.isArray(snap.data()?.rows)) {
        const d = snap.data();
        state.rows = d.rows;
        state.updatedAt = d.updatedAt || '';
        state.updatedBy = d.updatedBy || '';
      }
      renderMainView();
    }, () => {
      renderMainView();
    });
  } else {
    render();
  }

  activeStopper = () => {
    if (typeof unsub === 'function') { unsub(); unsub = null; }
    if (typeof unsubSpecial === 'function') { unsubSpecial(); unsubSpecial = null; }
    stopScheduleSubscriptions();
    if (clockTimer) { clearInterval(clockTimer); clockTimer = null; }
    window.removeEventListener('keydown', handleEscKey);
  };
}
