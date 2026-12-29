import {
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  updateDoc,
  deleteField,
  arrayUnion,
  arrayRemove,
  runTransaction
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { esc, norm, fmtDateTimeBR, showPortalToast } from './shared/utils.js';
import { logLeaderAction } from './shared/audit-log.js';
import {
  MONTHS_CONFIG_DOC_ID,
  BASE_MONTHS,
  MONTH_SHORT,
  MONTH_FULL,
  MAX_FEMALE_SUNDAYS_PER_COMPETENCE,
  SHIFT_HOURS,
  CODE_LABELS,
  SECTORS,
  SECTOR_STAFF_KEYS,
  DEFAULT_SCHEDULES,
  getCurrentYM,
  getNextYM,
  buildMonthCfg,
  formatMonthOptionLabel,
  getNextCode,
  getAdjacentMonthInfo,
  buildMonthDays,
  getWeekRanges,
  gridUsesExplicitE,
  gridHasAnyData,
  evaluateFemaleSundayViolations,
  applyFixedStaffDefaults,
  generateNewStaffId,
  subscribeStaffChanges
} from './shared/escala-data.js';
import {
  saveSectorStaffToFirestore,
  resetSectorStaffToDefault
} from './shared/escala-staff-sync.js';
import {
  ensureXLSX,
  parseDelimitedText,
  expandWorksheetMerges,
  fillImportedGridWithE,
  mapRowsToSchedule,
  buildScheduleCSV
} from './shared/escala-io.js';
import {
  GENERAL_OFF_SECTOR_KEY,
  GENERAL_OFF_SECTORS,
  isOffCode,
  formatFirstLastName,
  formatCompactHours,
  matchesPersonSearch,
  getSlimCellBadgeClasses,
  getCoverageToneClass,
  computeSectorDayStats,
  renderSlimTodayDrawer,
  renderSlimDayInspectorHtml,
  computeGeneralDaySummary,
  renderGeneralOffDrawer,
  renderGeneralOffInspectorHtml,
  buildGeneralOffViews,
  buildGeneralOffCSV,
  buildMonthSpecialIndex,
  renderSpecialScheduleTopCard,
  findLoggedInStaff,
  renderSeuDiaHeroHtml,
  drawSeuDiaHeroMarkers,
  renderMobileDayStripHtml,
  renderEscalaDetailSplitHtml,
  renderGeneralDetailSplitHtml
} from './shared/escala-slim-ui.js';

const HEARTBEAT_MS = 25000;
const LOCK_TIMEOUT_MS = 90000;
const OBSERVER_TIMEOUT_MS = 120000;
const MAX_APPROVED_HISTORY = 200;

function cloneObj(obj) {
  return JSON.parse(JSON.stringify(obj || {}));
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

function getCellBadgeClasses(code, softE = false) {
  return getSlimCellBadgeClasses(code, softE);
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
  userEmail = '',
  initialSpecialDocs = null
}) {
  if (!container) return;
  stopEscalaHelpdesk();

  const myUid = String(userUid || getFallbackUid()).trim();
  const myObsKey = safeMapKey(myUid);
  const domName = document.getElementById('user-name')?.textContent?.trim();
  const myName = String(userName || domName || userEmail || 'Líder').trim();
  const normalizedRole = String(userRole || '').trim().toLowerCase();
  const normalizedSector = String(userSector || '').trim().toLowerCase();
  const actor = { uid: myUid, name: myName, email: userEmail, role: normalizedRole };
  const isSupervisor = normalizedRole === 'supervisor';
  const canManageMonthConfig = isLeader && (isCreator || isSupervisor || normalizedSector !== 'sucesso_cliente');
  const canManageStaffForSector = (secKey) => {
    if (!isLeader || !SECTORS[secKey]) return false;
    if (isCreator || isSupervisor) return true;
    if (normalizedRole !== 'lideranca') return false;
    return secKey === 'sucesso_cliente'
      ? normalizedSector === 'sucesso_cliente'
      : normalizedSector !== 'sucesso_cliente';
  };
  const manageableStaffSectors = SECTOR_STAFF_KEYS.filter(canManageStaffForSector);

  const initialSector = isLeader && normalizedSector !== 'sucesso_cliente'
    ? GENERAL_OFF_SECTOR_KEY
    : ((normalizedSector && SECTORS[normalizedSector] && normalizedSector !== 'lideranca')
      ? normalizedSector
      : 'helpdesk');

  const currentYM = getCurrentYM();
  const initialMap = new Map(BASE_MONTHS.map(m => [m.key, buildMonthCfg(m.key, m.visibleNow)]).filter(([, v]) => Boolean(v)));
  if (!initialMap.has(currentYM)) {
    const curCfg = buildMonthCfg(currentYM, true);
    if (curCfg) initialMap.set(currentYM, curCfg);
  }
  const initialMonths = [...initialMap.values()].sort((a, b) => b.key.localeCompare(a.key));
  const initialMonthKey = initialMonths.some(m => m.key === currentYM)
    ? currentYM
    : (initialMonths[0]?.key || currentYM);

  let unsubSnapshot = null;
  let unsubGeneral = [];
  let unsubSpecialDocs = [];
  let unsubMonths = null;
  let unsubMyHeroGrid = null;
  let unsubStaffChanges = null;
  let heartbeatTimer = null;
  let clockCheckTimer = null;
  let clockTickCount = 0;
  let observerTimer = null;
  let lastOpBlockedState = false;
  let neighborFetchToken = 0;
  const loggedStaff = findLoggedInStaff(myName, userEmail);

  let savedDrawerPref = null;
  let savedSoftEPref = false;
  try {
    const rawD = localStorage.getItem('amz_esc_drawer_open');
    if (rawD === '1' || rawD === '0') savedDrawerPref = rawD === '1';
    const rawE = localStorage.getItem('amz_esc_soft_e_v2');
    if (rawE === '1') savedSoftEPref = true;
  } catch {}
  const defaultDrawerOpen = savedDrawerPref !== null
    ? savedDrawerPref
    : (typeof window !== 'undefined' ? window.innerWidth >= 1280 : true);

  const state = {
    sector: initialSector,
    monthsList: initialMonths,
    monthKey: initialMonthKey,
    periodFilter: 'all',
    search: '',
    codeFilter: null,
    shiftFilter: null,
    selectedDayKey: String(Math.min(new Date().getDate(), 31)).padStart(2, '0'),
    selectedStaffId: (loggedStaff && loggedStaff.sectorKey === initialSector)
      ? loggedStaff.person.id
      : (SECTORS[initialSector]?.staff?.[0]?.id || SECTORS.helpdesk?.staff?.[0]?.id || ''),
    myHeroGrid: {},
    drawerOpen: defaultDrawerOpen,
    softE: savedSoftEPref,
    specialDocs: initialSpecialDocs
      ? cloneObj(initialSpecialDocs)
      : { relacionamento: [], sucesso_cliente: [] },
    generalGrids: { helpdesk: {}, teleoperadores: {}, lideranca: {} },
    generalMeta: {
      helpdesk: { isDraft: false },
      teleoperadores: { isDraft: false },
      lideranca: { isDraft: false }
    },
    generalSectorFilter: 'all',
    generalOffMode: 'full',
    generalOnlyWithOff: false,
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
    <div class="space-y-2.5 w-full max-w-full overflow-x-hidden">
      <section id="esc-seu-dia-hero" class="w-full"></section>
      <div id="esc-future-month-bar" class="hidden rounded-xl border border-indigo-500/45 bg-indigo-950/40 px-4 py-2 text-xs text-indigo-100 flex flex-wrap items-center justify-between gap-2"></div>
      <div id="esc-prod-banner" class="hidden rounded-xl border border-amber-400/50 bg-amber-950/50 px-4 py-2.5 text-xs text-amber-100"></div>
      <div id="esc-agent-notice" class="hidden rounded-xl border border-sky-500/45 bg-sky-950/50 px-4 py-2.5 text-xs text-sky-100 flex flex-wrap items-center justify-between gap-3"></div>
      <div id="esc-collab-bar" class="hidden rounded-xl border px-4 py-2.5 text-xs space-y-2"></div>
      <div id="esc-rule-alert" class="hidden rounded-xl border border-rose-500/60 bg-rose-950/45 px-4 py-2.5 text-xs text-rose-100 space-y-1.5"></div>

      <!-- Barra Slim Superior (Setores Proposta 7 + Controles + Legenda/Turnos Compactos) -->
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-2.5 sm:p-3 space-y-2">
        <div class="flex flex-wrap items-end justify-between gap-2 border-b border-slate-800">
          <div id="esc-sector-tabs" class="flex items-center gap-1 overflow-x-auto overflow-y-hidden whitespace-nowrap amz-no-scrollbar max-w-full">
            ${isLeader ? `
              <button data-sector="${GENERAL_OFF_SECTOR_KEY}" class="esc-sector-btn px-3 py-2 text-xs transition shrink-0"
                title="Visão consolidada de Helpdesk, Teleoperadores e Liderança">
                Escala Geral
              </button>
            ` : ''}
            ${['helpdesk', 'teleoperadores', 'sucesso_cliente', 'lideranca'].filter(k => SECTORS[k]).map(key => `
              <button data-sector="${key}" class="esc-sector-btn px-3 py-2 text-xs transition shrink-0">
                ${esc(SECTORS[key].label)}
              </button>
            `).join('')}
          </div>

          <div class="flex flex-wrap items-center gap-1.5 pb-2">
            <select id="esc-month-select" class="px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 text-xs font-semibold text-slate-200 focus:outline-none focus:border-blue-500"></select>

            ${canManageMonthConfig ? `
              <button id="esc-add-month-btn" type="button"
                class="px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white transition"
                title="Criar escala para um novo mês (ex.: Janeiro 2027)">
                + Mês
              </button>
            ` : ''}

            <select id="esc-period-select" class="px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 text-xs font-semibold text-slate-200 focus:outline-none focus:border-blue-500"></select>

            <div class="relative flex items-center">
              <input id="esc-search" type="text" placeholder="Buscar colaborador..."
                class="w-36 sm:w-40 pl-2.5 pr-6 py-1 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500" />
              <button id="esc-clear-filters" type="button" title="Limpar filtros"
                class="hidden absolute right-2 text-slate-400 hover:text-white text-xs font-bold">✕</button>
            </div>

            ${isLeader ? `
              ${manageableStaffSectors.length ? `
                <button id="esc-manage-staff-btn" type="button"
                  class="px-2.5 py-1 rounded-lg bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/40 text-xs font-semibold text-sky-200 transition"
                  title="Adicionar, editar, reordenar ou excluir colaboradores da escala">
                  Colaboradores
                </button>
              ` : ''}
              <button id="esc-toggle-edit" type="button"
                class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
                Editar Escala
              </button>
              <button id="esc-maintenance-btn" type="button"
                class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition"
                title="Clique único para ativar ou desativar o modo manutenção (borrado) para operadores neste mês/setor">
                Manutenção
              </button>
              <button id="esc-upload-btn" type="button"
                class="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition">
                Upload Arquivo
              </button>
              <button id="esc-export-csv-btn" type="button"
                class="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-xs font-semibold text-white transition"
                title="Exportar a escala exibida em CSV">
                Exportar CSV
              </button>
              <button id="esc-history-btn" type="button"
                class="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 transition">
                Histórico (0)
              </button>
              <input id="esc-upload-input" type="file" class="hidden" accept=".xlsx,.xls,.csv,.json,.txt,.tsv,.pdf,.png,.jpg,.jpeg" />
            ` : ''}
          </div>
        </div>

        <!-- Título Slim + Legenda/Turnos em Pílulas (substitui o painel direito fixo e libera +20% de tela) -->
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
            <h2 id="esc-header-title" class="text-xs sm:text-sm font-extrabold text-white tracking-wide uppercase truncate"></h2>
            <p id="esc-subtitle" class="text-[11px] text-slate-400 truncate"></p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <span id="esc-save-status" class="text-[11px] font-bold text-emerald-300"></span>
            <button id="esc-open-day-btn" type="button"
              class="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 hover:border-blue-500 text-[11px] transition"
              title="Abrir resumo detalhado do dia selecionado">
              <span class="text-slate-400">Dia:</span>
              <span id="esc-selected-day-lbl" class="font-bold text-amber-300"></span>
              <span id="esc-day-stats" class="px-1.5 py-0.2 rounded bg-slate-800 text-[10px] text-slate-200"></span>
            </button>
          </div>
        </div>

        <!-- Faixa Slim de Legenda + Turnos (Modo Setor Normal) -->
        <div id="esc-sector-filter-strip" class="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-800/80 text-[11px]">
          <div class="flex flex-wrap items-center gap-1.5">
            <button data-code="E" class="esc-code-btn inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-800 bg-slate-950/70 hover:bg-slate-800 transition" title="Filtrar Escalados (E)">
              <span class="font-extrabold text-emerald-300">E</span>
              <span class="text-slate-400 hidden sm:inline">Esc.</span>
              <span id="esc-cnt-E" class="font-bold text-slate-300 tabular-nums">0</span>
            </button>
            <button data-code="F" class="esc-code-btn inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-800 bg-slate-950/70 hover:bg-slate-800 transition" title="Filtrar Folgas (F)">
              <span class="font-extrabold text-rose-400">F</span>
              <span class="text-slate-400 hidden sm:inline">Folga</span>
              <span id="esc-cnt-F" class="font-bold text-slate-300 tabular-nums">0</span>
            </button>
            <button data-code="HE" class="esc-code-btn inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-800 bg-slate-950/70 hover:bg-slate-800 transition" title="Filtrar Hora Extra (HE)">
              <span class="font-extrabold text-amber-300">HE</span>
              <span id="esc-cnt-HE" class="font-bold text-slate-300 tabular-nums">0</span>
            </button>
            <button data-code="FE" class="esc-code-btn inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-800 bg-slate-950/70 hover:bg-slate-800 transition" title="Filtrar Folga Feriado (FE)">
              <span class="font-extrabold text-blue-300">FE</span>
              <span id="esc-cnt-FE" class="font-bold text-slate-300 tabular-nums">0</span>
            </button>
            <button data-code="FER" class="esc-code-btn inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-800 bg-slate-950/70 hover:bg-slate-800 transition" title="Filtrar Férias (FER)">
              <span class="font-extrabold text-purple-300">FER</span>
              <span id="esc-cnt-FER" class="font-bold text-slate-300 tabular-nums">0</span>
            </button>

            <span class="text-slate-700 hidden md:inline">|</span>
            <span id="esc-shifts-title" class="text-[10px] font-bold uppercase text-slate-500 hidden lg:inline">Horários:</span>
            <div id="esc-shifts-list" class="flex flex-wrap items-center gap-1"></div>
          </div>

          <div class="flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
            <label class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-slate-800 bg-slate-950/70 text-slate-300 cursor-pointer select-none" title="Deixa o código E visualmente suave para folgas, feriados e férias saltarem aos olhos">
              <input id="esc-soft-e-toggle" type="checkbox" ${state.softE ? 'checked' : ''} class="accent-sky-500" />
              <span>"E" discreto</span>
            </label>
            <span class="hidden xl:inline-flex items-center gap-1" title="Domingos e feriados"><span class="w-2 h-2 rounded-sm bg-rose-500/70"></span>Dom/Fer</span>
            <span class="hidden xl:inline-flex items-center gap-1" title="Limite 7º dia (7, 14, 21, 28)"><span class="w-2 h-2 rounded-sm bg-amber-400/80"></span>7º dia</span>
            <span class="hidden xl:inline-flex items-center gap-1" title="Regra Violada (>2 domingos E na competência)"><span class="w-2 h-2 rounded-sm bg-rose-500 ring-1 ring-rose-300"></span>Regra violada</span>
          </div>
        </div>

        <!-- Faixa Slim de Filtros da Escala Geral (Exclusivo Liderança) -->
        <div id="esc-general-filter-strip" class="hidden flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-800/80 text-[11px]">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-[10px] font-bold uppercase text-slate-400">Exibir:</span>
            <button type="button" data-gen-mode="full" class="esc-gen-mode-btn px-2 py-0.5 rounded-md border font-semibold transition">Grade Completa</button>
            <button type="button" data-gen-mode="all_off" class="esc-gen-mode-btn px-2 py-0.5 rounded-md border font-semibold transition">Todas Ausências (F/FE/FER)</button>
            <button type="button" data-gen-mode="F" class="esc-gen-mode-btn px-2 py-0.5 rounded-md border font-semibold transition">Só Folgas (F)</button>
            <button type="button" data-gen-mode="FE" class="esc-gen-mode-btn px-2 py-0.5 rounded-md border font-semibold transition">Feriado (FE)</button>
            <button type="button" data-gen-mode="FER" class="esc-gen-mode-btn px-2 py-0.5 rounded-md border font-semibold transition">Férias (FER)</button>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-[10px] font-bold uppercase text-slate-400">Equipe:</span>
            <button type="button" data-gen-sec="all" class="esc-gen-sec-btn px-2 py-0.5 rounded-md border font-semibold transition">Todos (3)</button>
            <button type="button" data-gen-sec="helpdesk" class="esc-gen-sec-btn px-2 py-0.5 rounded-md border font-semibold transition">Helpdesk</button>
            <button type="button" data-gen-sec="teleoperadores" class="esc-gen-sec-btn px-2 py-0.5 rounded-md border font-semibold transition">Teleoperadores</button>
            <button type="button" data-gen-sec="lideranca" class="esc-gen-sec-btn px-2 py-0.5 rounded-md border font-semibold transition">Liderança</button>
            <label class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-slate-800 bg-slate-950/70 text-slate-300 cursor-pointer select-none">
              <input id="esc-gen-only-off" type="checkbox" class="accent-rose-500" />
              <span>Só com folgas</span>
            </label>
          </div>
        </div>

        <div id="esc-upload-feedback" class="hidden rounded-lg px-3 py-2 text-xs border"></div>
      </div>

      <!-- Barra Slim 3: Botão Retrátil do Card Horizontal HOJE + Inspetor do Dia Selecionado -->
      <div class="flex flex-wrap items-center justify-between gap-2">
        <button id="esc-drawer-toggle-btn" type="button"
          class="px-3 py-1 rounded-lg border text-xs font-bold transition inline-flex items-center gap-1.5">
          ▴ Ocultar Plantão HOJE
        </button>
        <div id="esc-day-inspector-chip"
          class="px-3 py-1 rounded-lg border border-slate-800 bg-slate-900/90 text-[11px] flex flex-wrap items-center gap-1.5">
        </div>
      </div>

      <!-- Corpo Principal Slim 3: Card Horizontal de Plantão (Topo) + Grade 31 Dias Largura Total (Abaixo) -->
      <div class="relative w-full">
        <div id="esc-content-blur-target" class="flex flex-col gap-2.5 w-full transition duration-200">
          <section id="esc-today-drawer" class="w-full"></section>

          <div class="w-full min-w-0 rounded-xl border border-slate-800 bg-slate-900 overflow-hidden shadow-xl">
            <div id="esc-mobile-day-strip" class="md:hidden border-b border-slate-800/80"></div>
            <div class="hidden md:block w-full overflow-x-auto">
              <table id="esc-table" class="w-full min-w-[1040px] xl:min-w-0 table-fixed border-collapse"></table>
            </div>
            <div id="esc-mobile-cards" class="md:hidden p-2.5 space-y-2.5"></div>
          </div>

          <section id="esc-detail-split" class="w-full"></section>
        </div>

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

      ${isLeader ? `<div id="esc-history-panel" class="hidden rounded-xl border border-slate-800 bg-slate-900 overflow-hidden"></div>` : ''}
    </div>

    <div id="esc-modal" class="hidden fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div class="bg-slate-900 border border-slate-700 rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div class="bg-slate-800 px-4 py-3 flex items-center justify-between border-b border-slate-700">
          <h3 id="esc-modal-title" class="font-bold text-sm text-white"></h3>
          <button id="esc-modal-close" type="button" class="text-slate-400 hover:text-white font-bold text-base">✕</button>
        </div>
        <div id="esc-modal-body" class="p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs"></div>
      </div>
    </div>

    ${isLeader ? `
      <div id="esc-invite-modal" class="hidden fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
        <div class="bg-slate-900 border border-sky-500/35 rounded-xl shadow-2xl w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden">
          <div class="bg-slate-800 px-4 py-3 flex items-center justify-between border-b border-slate-700 shrink-0">
            <h3 class="font-bold text-sm text-white">Convidar Líderes para Edição</h3>
            <button id="esc-invite-close" type="button" class="text-slate-400 hover:text-white font-bold text-base">✕</button>
          </div>
          <div id="esc-invite-body" class="p-4 space-y-3 text-xs overflow-y-auto"></div>
        </div>
      </div>
    ` : ''}

    ${canManageMonthConfig ? `
      <div id="esc-new-month-modal" class="hidden fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-[65] flex items-center justify-center p-4">
        <div class="bg-slate-900 border border-indigo-500/40 rounded-xl shadow-2xl w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden">
          <div class="bg-slate-800 px-4 py-3 flex items-center justify-between border-b border-slate-700 shrink-0">
            <h3 class="font-bold text-sm text-white">Adicionar Novo Mês de Escala</h3>
            <button id="esc-nm-close" type="button" class="text-slate-400 hover:text-white font-bold text-base">✕</button>
          </div>
          <form id="esc-nm-form" class="p-4 space-y-3 text-xs overflow-y-auto">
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

    ${manageableStaffSectors.length ? `
      <div id="esc-staff-modal" class="hidden fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-[66] flex items-center justify-center p-3 sm:p-4">
        <div class="bg-slate-900 border border-sky-500/40 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
          <div class="bg-slate-950/80 px-4 py-3 flex items-center justify-between border-b border-slate-800 shrink-0">
            <div>
              <h3 class="font-extrabold text-sm text-white">Gerenciar Colaboradores da Escala</h3>
              <p class="text-[11px] text-slate-400">Adicione, edite turno/folga fixa, reordene ou exclua colaboradores direto pelo site (salvo em tempo real no Firebase).</p>
            </div>
            <button id="esc-staff-close" type="button" class="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs">✕</button>
          </div>

          <!-- Seletor de Setor dentro do Modal -->
          <div id="esc-staff-sector-tabs" class="flex items-center gap-1 px-4 pt-2 border-b border-slate-800 bg-slate-900/90 overflow-x-auto whitespace-nowrap shrink-0">
            ${manageableStaffSectors.map(secKey => `
              <button type="button" data-staff-sec="${secKey}" class="esc-staff-sec-btn px-3 py-2 text-xs transition shrink-0">
                ${esc(SECTORS[secKey].label)}
              </button>
            `).join('')}
          </div>

          <div class="p-4 space-y-3 overflow-y-auto flex-1 text-xs">
            <div id="esc-staff-feedback" class="hidden rounded-lg p-2.5 text-xs"></div>

            <!-- Formulário de Adição / Edição de Colaborador -->
            <form id="esc-staff-form" class="hidden rounded-xl border border-sky-500/35 bg-slate-950/75 p-3.5 space-y-3">
              <div class="flex items-center justify-between">
                <h4 id="esc-sf-title" class="text-xs font-extrabold uppercase tracking-wider text-sky-300">Novo Colaborador</h4>
                <button id="esc-sf-cancel" type="button" class="text-[11px] text-slate-400 hover:text-white font-semibold">Cancelar edição</button>
              </div>
              <input type="hidden" id="esc-sf-id" value="" />
              <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div class="sm:col-span-6">
                  <label for="esc-sf-name" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Nome Completo *</label>
                  <input id="esc-sf-name" type="text" required placeholder="Ex.: João Victor Silva"
                    class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-500" />
                </div>
                <div class="sm:col-span-4">
                  <label for="esc-sf-turno" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Turno / Horário *</label>
                  <select id="esc-sf-turno" class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-500"></select>
                </div>
                <div class="sm:col-span-2">
                  <label for="esc-sf-gender" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Gênero</label>
                  <select id="esc-sf-gender" class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-500">
                    <option value="M">M</option>
                    <option value="F">F</option>
                  </select>
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div id="esc-sf-team-wrap" class="sm:col-span-3">
                  <label for="esc-sf-team" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Equipe</label>
                  <input id="esc-sf-team" type="text" placeholder="01 ou 02"
                    class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-500" />
                </div>
                <div class="sm:col-span-9">
                  <label for="esc-sf-aliases" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Apelidos / Aliases (opcional, separados por vírgula)</label>
                  <input id="esc-sf-aliases" type="text" placeholder="Ex.: João Victor, João"
                    class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500" />
                </div>
              </div>

              <div>
                <span class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Folgas Fixas Semanais (opcional — preenche F automático no mês)</span>
                <div id="esc-sf-fixed-days" class="flex flex-wrap items-center gap-1.5">
                  ${[
                    { d: 0, lbl: 'Dom' },
                    { d: 1, lbl: 'Seg' },
                    { d: 2, lbl: 'Ter' },
                    { d: 3, lbl: 'Qua' },
                    { d: 4, lbl: 'Qui' },
                    { d: 5, lbl: 'Sex' },
                    { d: 6, lbl: 'Sáb' }
                  ].map(item => `
                    <label class="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-700 bg-slate-900 hover:border-sky-500/60 cursor-pointer select-none text-[11px] text-slate-200">
                      <input type="checkbox" class="esc-sf-fixed-cb accent-sky-500" value="${item.d}" />
                      <span>${item.lbl}</span>
                    </label>
                  `).join('')}
                </div>
              </div>

              <div class="flex items-center justify-end gap-2 pt-1">
                <button id="esc-sf-submit" type="submit" class="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white transition">Aplicar na Lista</button>
              </div>
            </form>

            <!-- Ação rápida + contador -->
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span id="esc-staff-list-count" class="text-xs font-bold text-slate-200"></span>
                <span id="esc-staff-dirty-badge" class="hidden px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-[10px] font-bold text-amber-300">Alterações não salvas</span>
              </div>
              <button id="esc-staff-new-btn" type="button" class="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white transition">
                + Adicionar Colaborador
              </button>
            </div>

            <!-- Lista de Colaboradores -->
            <div id="esc-staff-list" class="space-y-1.5"></div>
          </div>

          <div class="px-4 py-3 border-t border-slate-800 bg-slate-950/70 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div id="esc-staff-reset-wrap" class="flex items-center gap-2">
              <button id="esc-staff-reset-ask" type="button" class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-slate-300 transition">
                Restaurar Padrão
              </button>
              <div id="esc-staff-reset-confirm" class="hidden inline-flex items-center gap-1.5 text-[11px]">
                <span class="text-amber-300 font-semibold">Restaurar lista inicial?</span>
                <button id="esc-staff-reset-yes" type="button" class="px-2 py-1 rounded bg-amber-600 hover:bg-amber-500 text-white font-bold">Sim</button>
                <button id="esc-staff-reset-no" type="button" class="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold">Não</button>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <button id="esc-staff-cancel" type="button" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300">Fechar</button>
              <button id="esc-staff-save" type="button" class="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-extrabold text-white transition">Salvar no Firebase</button>
            </div>
          </div>
        </div>
      </div>
    ` : ''}
  `;

  const heroEl = container.querySelector('#esc-seu-dia-hero');
  const mobileDayStripEl = container.querySelector('#esc-mobile-day-strip');
  const detailSplitEl = container.querySelector('#esc-detail-split');
  const tableEl = container.querySelector('#esc-table');
  const mobileEl = container.querySelector('#esc-mobile-cards');
  const todayDrawerEl = container.querySelector('#esc-today-drawer');
  const drawerToggleBtn = container.querySelector('#esc-drawer-toggle-btn');
  const dayInspectorChipEl = container.querySelector('#esc-day-inspector-chip');
  const sectorFilterStripEl = container.querySelector('#esc-sector-filter-strip');
  const generalFilterStripEl = container.querySelector('#esc-general-filter-strip');
  const softEToggleEl = container.querySelector('#esc-soft-e-toggle');
  const genOnlyOffEl = container.querySelector('#esc-gen-only-off');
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

  const isGeneralOffMode = () => isLeader && state.sector === GENERAL_OFF_SECTOR_KEY;
  const getDocKey = () => `${state.monthKey}_${state.sector}`;
  const getDocRef = (key = getDocKey()) => doc(db, 'escalas_mensais', key);
  const getSectorCfg = () => SECTORS[state.sector] || SECTORS.helpdesk;

  function getAvailableMonthsForUser() {
    const curYM = getCurrentYM();
    const list = state.monthsList.filter(m => isLeader || m.key <= curYM || m.visibleNow);
    return list.length ? list : [buildMonthCfg(curYM, true)];
  }

  function getMonthCfg() {
    const avail = getAvailableMonthsForUser();
    return avail.find(m => m.key === state.monthKey) || avail[0];
  }

  function renderMonthSelector() {
    const avail = getAvailableMonthsForUser();
    if (!avail.some(m => m.key === state.monthKey)) {
      const curYM = getCurrentYM();
      state.monthKey = avail.some(m => m.key === curYM) ? curYM : avail[0].key;
    }
    monthSelect.innerHTML = avail
      .map(m => `<option value="${m.key}">${esc(formatMonthOptionLabel(m, isLeader))}</option>`)
      .join('');
    monthSelect.value = state.monthKey;
  }

  async function saveMonthsConfigToFirestore(nextMonthsArray) {
    if (!db || !canManageMonthConfig) return;
    await setDoc(doc(db, 'escalas_mensais', MONTHS_CONFIG_DOC_ID), {
      months: nextMonthsArray.map(m => ({ key: m.key, visibleNow: Boolean(m.visibleNow) })),
      updatedBy: myName,
      updatedAt: new Date().toISOString()
    }, { merge: true });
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
      logLeaderAction({
        db,
        module: 'escalas',
        action: 'create',
        summary: `Adicionou competência ${cfg.baseLabel} às Escalas`,
        target: `${cfg.baseLabel}`,
        details: visibleNow ? 'Liberada imediatamente para operadores.' : 'Criada em aprovação (oculta para operadores).',
        actor
      });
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
      logLeaderAction({
        db,
        module: 'escalas',
        action: 'visibility',
        summary: nextVal
          ? `Liberou visualização de ${mCfg.baseLabel} para operadores`
          : `Ocultou visualização de ${mCfg.baseLabel} para operadores`,
        target: mCfg.baseLabel,
        actor
      });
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
      const map = new Map(BASE_MONTHS.map(m => [m.key, buildMonthCfg(m.key, m.visibleNow)]).filter(([, v]) => Boolean(v)));
      if (snap.exists() && Array.isArray(snap.data()?.months)) {
        snap.data().months.forEach(item => {
          const parsed = buildMonthCfg(item.key, item.visibleNow);
          if (parsed) map.set(parsed.key, parsed);
        });
      }
      const curYM = getCurrentYM();
      if (!map.has(curYM)) {
        const curCfg = buildMonthCfg(curYM, true);
        if (curCfg) map.set(curYM, curCfg);
      }
      state.monthsList = [...map.values()].sort((a, b) => b.key.localeCompare(a.key));
      const prevKey = state.monthKey;
      renderMonthSelector();
      if (prevKey !== state.monthKey) subscribeCurrentSchedule();
      else render();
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
    if (mCfg.key <= getCurrentYM()) {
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
  }

  function canManageSector(sectorKey = state.sector) {
    if (!isLeader) return false;
    if (sectorKey === GENERAL_OFF_SECTOR_KEY) return false;
    if (isCreator || isSupervisor) return true;
    if (sectorKey === 'sucesso_cliente') return normalizedSector === 'sucesso_cliente';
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
    const optedOutUids = Array.isArray(sess.optedOutUids) ? sess.optedOutUids : [];
    const explicitlyInvited = invitedUids.includes(myUid) || invitedList.some(i => i.uid === myUid);
    if (explicitlyInvited || (sess.inviteAllLeaders && !optedOutUids.includes(myUid))) return 'coeditor';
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
        await updateDoc(getDocRef(), {
          maintenanceMode: nextVal,
          history: mergedHistory,
          updatedAt: nowISO,
          maintenanceBy: nextVal ? myName : deleteField(),
          maintenanceAt: nextVal ? nowISO : deleteField()
        });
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
      logLeaderAction({
        db,
        module: 'escalas',
        action: 'maintenance',
        summary: nextVal
          ? `Ativou Modo Manutenção (${getSectorCfg().label} — ${mCfg.baseLabel})`
          : `Desativou Modo Manutenção (${getSectorCfg().label} — ${mCfg.baseLabel})`,
        target: `${getSectorCfg().label} • ${mCfg.baseLabel}`,
        details: logEntry.summary,
        actor
      });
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
      optedOutUids: [],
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
      if (activeForeign || forceTakeover) {
        logLeaderAction({
          db,
          module: 'escalas',
          action: 'takeover',
          summary: actionMsg,
          target: `${getSectorCfg().label} • ${getMonthCfg().baseLabel}`,
          actor
        });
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

    try {
      await updateDoc(getDocRef(targetDocKey), {
        'editSession.active': false,
        'editSession.lastAction': `${myName} pausou a edição.`,
        'editSession.lastActionAt': new Date().toISOString(),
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
    try {
      await updateDoc(getDocRef(), {
        'editSession.invited': invited,
        'editSession.invitedUids': invited.map(i => i.uid),
        'editSession.optedOutUids': arrayUnion(myUid),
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
    if (!invited.some(i => i.uid === targetUid)) invited.push({ uid: targetUid, name: targetName });
    const requests = (state.editSession.requests || []).filter(r => r.uid !== targetUid);
    try {
      await updateDoc(getDocRef(), {
        'editSession.invited': invited,
        'editSession.invitedUids': invited.map(i => i.uid),
        'editSession.optedOutUids': arrayRemove(targetUid),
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
    try {
      await updateDoc(getDocRef(), {
        'editSession.invited': invited,
        'editSession.invitedUids': invited.map(i => i.uid),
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
        'editSession.optedOutUids': [],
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

    const prevDraftSnapshot = state.draftGrid ? cloneObj(state.draftGrid) : null;
    const prevHasPending = state.hasPendingDraft;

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

    const docRef = getDocRef();
    try {
      setStatusText('Sincronizando...');
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(docRef);
        const liveData = snap.exists() ? (snap.data() || {}) : null;
        const liveSess = liveData?.editSession;
        if (!liveData || !liveSess?.active || !liveData.draftGrid) {
          throw new Error('A sessão de edição foi encerrada ou publicada por outro líder.');
        }
        const liveInvited = Array.isArray(liveSess.invited) ? liveSess.invited : [];
        const liveInvitedUids = Array.isArray(liveSess.invitedUids) ? liveSess.invitedUids : [];
        const liveOptedOut = Array.isArray(liveSess.optedOutUids) ? liveSess.optedOutUids : [];
        const isLiveHolder = liveSess.holderUid === myUid;
        const isLiveCoeditor = liveInvitedUids.includes(myUid) || liveInvited.some(i => i.uid === myUid) || (liveSess.inviteAllLeaders && !liveOptedOut.includes(myUid));
        if (!isLiveHolder && !isLiveCoeditor) {
          throw new Error('Sua permissão de coedição foi revogada pelo titular da sessão.');
        }

        const payload = {
          [`draftGrid.${staffId}.${dayKey}`]: nextCode ? nextCode : deleteField(),
          hasPendingDraft: true,
          'editSession.lastAction': `${myName} alterou ${actionText}`,
          'editSession.lastActionBy': myName,
          'editSession.lastActionAt': nowISO,
          'editSession.lastCell': { staffId, dayKey },
          pendingHistory: arrayUnion(logEntry),
          updatedAt: nowISO
        };
        if (isLiveHolder) {
          payload['editSession.lastHeartbeat'] = Date.now();
        }
        tx.update(docRef, payload);
      });
      setStatusText('Rascunho salvo ✓', 1500);
    } catch (err) {
      // Reverte estado otimista em caso de falha na gravação ou sessão encerrada
      state.draftGrid = prevDraftSnapshot;
      state.hasPendingDraft = prevHasPending;
      render();
      showFeedback('err', `Erro ao sincronizar alteração: ${err.message}`);
      setStatusText('Erro ao salvar');
    }
  }

  async function saveBulkDraft(newGrid, summaryText) {
    if (!db || !canManageSector()) return false;
    if (isSessionAlive() && !canIEditNow()) {
      showFeedback('warn', `${state.editSession.holderName} está editando esta escala. ${isCreator ? 'Clique em "Sobrescrever e Assumir" antes de importar.' : 'Aguarde ou solicite convite.'}`);
      return false;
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

    const aliveSession = isSessionAlive();
    const newSessionPayload = {
      active: true,
      holderUid: myUid,
      holderName: myName,
      startedAt: nowISO,
      lastHeartbeat: Date.now(),
      invited: [],
      invitedUids: [],
      optedOutUids: [],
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
        if (aliveSession) {
          const updatePayload = {
            monthKey: state.monthKey,
            sector: state.sector,
            draftGrid: cloneObj(newGrid),
            hasPendingDraft: true,
            'editSession.lastAction': `${myName}: ${summaryText}`,
            'editSession.lastActionBy': myName,
            'editSession.lastActionAt': nowISO,
            'editSession.lastCell': null,
            pendingHistory: arrayUnion(logEntry),
            updatedAt: nowISO
          };
          if (state.editSession?.holderUid === myUid) {
            updatePayload['editSession.lastHeartbeat'] = Date.now();
          }
          await updateDoc(getDocRef(), updatePayload);
        } else {
          await updateDoc(getDocRef(), {
            monthKey: state.monthKey,
            sector: state.sector,
            draftGrid: cloneObj(newGrid),
            hasPendingDraft: true,
            editSession: newSessionPayload,
            pendingHistory: arrayUnion(logEntry),
            updatedAt: nowISO
          });
        }
      } else {
        await setDoc(getDocRef(), {
          monthKey: state.monthKey,
          sector: state.sector,
          grid: cloneObj(state.officialGrid),
          draftGrid: cloneObj(newGrid),
          hasPendingDraft: true,
          editSession: newSessionPayload,
          pendingHistory: [logEntry],
          history: [],
          updatedAt: nowISO
        });
        state.docExists = true;
      }
      if (!aliveSession || state.editSession?.holderUid === myUid) startHeartbeat(getDocKey());
      logLeaderAction({
        db,
        module: 'escalas',
        action: 'import',
        summary: summaryText,
        target: `${getSectorCfg().label} • ${getMonthCfg().baseLabel}`,
        details: 'Salvo em rascunho aguardando aprovação/publicação.',
        actor
      });
      setStatusText('Rascunho pronto p/ aprovação ✓', 2500);
      return true;
    } catch (err) {
      showFeedback('err', `Erro ao salvar rascunho: ${err.message}`);
      setStatusText('');
      return false;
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
    const stamped = pending.map(item => ({ ...item, approvedBy: myName, approvedAt: nowISO }));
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

    const mergedHistory = [...(state.approvedHistory || []), ...stamped, approvalEntry].slice(-MAX_APPROVED_HISTORY);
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
      stopTimers();
      state.showInviteModal = false;
      inviteModalEl?.classList.add('hidden');
      logLeaderAction({
        db,
        module: 'escalas',
        action: 'publish',
        summary: `Aprovou e publicou Escala ${getSectorCfg().label} — ${mCfg.baseLabel} (${pending.length} alteração(ões))`,
        target: `${getSectorCfg().label} • ${mCfg.baseLabel}`,
        details: affectedNames.length ? `Colaboradores alterados: ${affectedNames.join(', ')}` : approvalEntry.summary,
        actor
      });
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

    if (!state.docExists) {
      stopTimers();
      state.draftGrid = null;
      state.hasPendingDraft = false;
      state.pendingHistory = [];
      state.showInviteModal = false;
      inviteModalEl?.classList.add('hidden');
      render();
      showFeedback('warn', 'Rascunho descartado. A escala oficial permanece inalterada.');
      return;
    }

    try {
      const discardedCount = (state.pendingHistory || []).length;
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
      stopTimers();
      state.showInviteModal = false;
      inviteModalEl?.classList.add('hidden');
      logLeaderAction({
        db,
        module: 'escalas',
        action: 'discard',
        summary: `Descartou rascunho de Escala ${getSectorCfg().label} — ${getMonthCfg().baseLabel}`,
        target: `${getSectorCfg().label} • ${getMonthCfg().baseLabel}`,
        details: discardedCount ? `${discardedCount} movimentação(ões) pendente(s) descartada(s).` : 'Sem movimentações pendentes.',
        actor
      });
      showFeedback('warn', 'Rascunho descartado. A escala oficial permanece inalterada.');
    } catch (err) {
      showFeedback('err', `Erro ao descartar rascunho: ${err.message}`);
    }
  }

  function exportCurrentScheduleCSV() {
    if (isGeneralOffMode()) {
      const monthCfg = getMonthCfg();
      const csvContent = buildGeneralOffCSV(monthCfg, state.generalGrids, buildMonthDays(monthCfg));
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `escala_geral_${state.monthKey}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showFeedback('ok', `CSV consolidado de folgas exportado (${a.download}).`);
      return;
    }
    const csvContent = buildScheduleCSV(getSectorCfg(), getMonthCfg(), getDisplayedGrid());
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
    const options = [{ id: 'all', label: 'Mês inteiro' }, ...getWeekRanges(days)];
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

  function stopGeneralSubscriptions() {
    if (Array.isArray(unsubGeneral) && unsubGeneral.length) {
      unsubGeneral.forEach(fn => {
        if (typeof fn === 'function') fn();
      });
    }
    unsubGeneral = [];
  }

  function stopSpecialSubscriptions() {
    if (Array.isArray(unsubSpecialDocs) && unsubSpecialDocs.length) {
      unsubSpecialDocs.forEach(fn => {
        if (typeof fn === 'function') fn();
      });
    }
    unsubSpecialDocs = [];
  }

  function subscribeSpecialSchedules() {
    stopSpecialSubscriptions();
    if (!db) return;
    ['relacionamento', 'sucesso_cliente'].forEach(docKey => {
      try {
        const unsub = onSnapshot(doc(db, 'escalas_especiais', docKey), (snap) => {
          if (snap.exists()) {
            const d = snap.data() || {};
            if (Array.isArray(d.schedules) && d.schedules.length) {
              state.specialDocs[docKey] = cloneObj(d.schedules);
            } else if (d.title || Array.isArray(d.helpdeskRows) || Array.isArray(d.teleRows)) {
              state.specialDocs[docKey] = [cloneObj(d)];
            } else {
              state.specialDocs[docKey] = [];
            }
          } else {
            state.specialDocs[docKey] = [];
          }
          render();
        }, (err) => {
          console.warn(`Aviso ao ouvir escalas_especiais/${docKey}:`, err.message);
        });
        unsubSpecialDocs.push(unsub);
      } catch (err) {
        console.warn(`Falha ao integrar escalas_especiais/${docKey}:`, err);
      }
    });
  }

  function subscribeMyHeroGrid() {
    if (typeof unsubMyHeroGrid === 'function') {
      unsubMyHeroGrid();
      unsubMyHeroGrid = null;
    }
    if (!loggedStaff) return;
    const curYM = getCurrentYM();
    const curCfg = buildMonthCfg(curYM, true);
    const key = `${curYM}_${loggedStaff.sectorKey}`;
    state.myHeroGrid = applyFixedStaffDefaults(cloneObj(DEFAULT_SCHEDULES[key] || {}), loggedStaff.sectorKey, curCfg);
    if (!db) return;
    try {
      unsubMyHeroGrid = onSnapshot(getDocRef(key), (snap) => {
        if (snap.exists()) {
          const data = snap.data() || {};
          const raw = data.grid ? cloneObj(data.grid) : cloneObj(DEFAULT_SCHEDULES[key] || {});
          state.myHeroGrid = applyFixedStaffDefaults(raw, loggedStaff.sectorKey, curCfg);
        } else {
          state.myHeroGrid = applyFixedStaffDefaults(cloneObj(DEFAULT_SCHEDULES[key] || {}), loggedStaff.sectorKey, curCfg);
        }
        renderSeuDiaHero();
      }, () => {});
    } catch (_) {}
  }

  function renderSeuDiaHero() {
    if (!heroEl || !container.isConnected) return;
    const monthCfg = getMonthCfg();
    const todayYM = getCurrentYM();
    const todayKeyInMonth = monthCfg.key === todayYM
      ? String(Math.min(new Date().getDate(), monthCfg.daysCount)).padStart(2, '0')
      : null;
    const allDays = buildMonthDays(monthCfg);
    const blockedOp = !isGeneralOffMode() && isOperatorBlocked() && (!loggedStaff || loggedStaff.sectorKey === state.sector);

    let myGridForHero = state.myHeroGrid;
    if (loggedStaff && monthCfg.key === todayYM) {
      if (!isGeneralOffMode() && state.sector === loggedStaff.sectorKey) {
        myGridForHero = getDisplayedGrid();
      } else if (isGeneralOffMode() && state.generalGrids[loggedStaff.sectorKey]) {
        myGridForHero = state.generalGrids[loggedStaff.sectorKey];
      }
    }

    let specialToday = null;
    if (loggedStaff && todayKeyInMonth) {
      const mySectorCfg = SECTORS[loggedStaff.sectorKey];
      if (mySectorCfg) {
        const spIdx = buildMonthSpecialIndex({
          specialDocs: state.specialDocs,
          sectorKey: loggedStaff.sectorKey,
          monthCfg,
          isLeader,
          staffList: mySectorCfg.staff
        });
        specialToday = spIdx[todayKeyInMonth] || null;
      }
    }

    heroEl.innerHTML = renderSeuDiaHeroHtml({
      loggedStaff,
      myGrid: myGridForHero,
      monthCfg,
      allDays,
      todayKeyInMonth,
      specialToday,
      blockedOp
    });
    drawSeuDiaHeroMarkers(heroEl);
  }

  function scrollMobileDayStrip() {
    if (!mobileDayStripEl) return;
    const strip = mobileDayStripEl.querySelector('.esc-mob-day-strip');
    const activeBtn = strip && strip.querySelector('[aria-pressed="true"]');
    if (strip && activeBtn) {
      strip.scrollLeft = activeBtn.offsetLeft - strip.offsetLeft - strip.clientWidth / 2 + activeBtn.offsetWidth / 2;
    }
  }

  function subscribeCurrentSchedule() {
    if (typeof unsubSnapshot === 'function') { unsubSnapshot(); unsubSnapshot = null; }
    stopGeneralSubscriptions();
    stopTimers();
    populatePeriodOptions();

    const mCfg = getMonthCfg();
    const curYM = getCurrentYM();
    state.selectedDayKey = mCfg.key === curYM
      ? String(Math.min(new Date().getDate(), mCfg.daysCount)).padStart(2, '0')
      : '01';

    if (isGeneralOffMode()) {
      state.docExists = false;
      state.editSession = null;
      state.hasPendingDraft = false;
      state.maintenanceMode = false;
      state.showHistoryPanel = false;
      state.focusedCell = null;
      state.hoveredCell = null;

      const monthCfgGen = getMonthCfg();
      GENERAL_OFF_SECTORS.forEach(secKey => {
        const key = `${state.monthKey}_${secKey}`;
        state.generalGrids[secKey] = applyFixedStaffDefaults(cloneObj(DEFAULT_SCHEDULES[key] || {}), secKey, monthCfgGen);
        state.generalMeta[secKey] = { isDraft: false };
      });
      render();

      if (!db) return;
      GENERAL_OFF_SECTORS.forEach(secKey => {
        const key = `${state.monthKey}_${secKey}`;
        try {
          const unsub = onSnapshot(getDocRef(key), (snap) => {
            const mCfg = getMonthCfg();
            if (snap.exists()) {
              const data = snap.data() || {};
              const useDraft = canManageSector(secKey) && Boolean(data.draftGrid);
              const raw = useDraft
                ? cloneObj(data.draftGrid)
                : (data.grid ? cloneObj(data.grid) : cloneObj(DEFAULT_SCHEDULES[key] || {}));
              state.generalGrids[secKey] = applyFixedStaffDefaults(raw, secKey, mCfg);
              state.generalMeta[secKey] = { isDraft: useDraft };
            } else {
              state.generalGrids[secKey] = applyFixedStaffDefaults(cloneObj(DEFAULT_SCHEDULES[key] || {}), secKey, mCfg);
              state.generalMeta[secKey] = { isDraft: false };
            }
            if (isGeneralOffMode()) render();
          }, (err) => {
            console.warn(`Escala Geral (${secKey}) em modo local:`, err.message);
          });
          unsubGeneral.push(unsub);
        } catch (err) {
          console.warn(`Falha ao ouvir ${key}:`, err);
        }
      });
      return;
    }

    const docKey = getDocKey();
    const curMonthCfg = getMonthCfg();
    state.docExists = false;
    state.officialGrid = applyFixedStaffDefaults(cloneObj(DEFAULT_SCHEDULES[docKey] || {}), state.sector, curMonthCfg);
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
        const mCfg = getMonthCfg();
        if (snap.exists()) {
          const data = snap.data() || {};
          state.docExists = true;
          const rawOff = data.grid ? cloneObj(data.grid) : cloneObj(DEFAULT_SCHEDULES[docKey] || {});
          state.officialGrid = applyFixedStaffDefaults(rawOff, state.sector, mCfg);
          state.draftGrid = data.draftGrid ? applyFixedStaffDefaults(cloneObj(data.draftGrid), state.sector, mCfg) : null;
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
          state.officialGrid = applyFixedStaffDefaults(cloneObj(DEFAULT_SCHEDULES[docKey] || {}), state.sector, mCfg);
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
          🔔 Escala atualizada e aprovada em ${esc(fmtDateTimeBR(n.approvedAt) || '—')}
        </p>
        <p class="text-[11px] text-slate-300">
          Aprovada por <strong>${esc(n.approvedBy || 'Liderança')}</strong> (${n.changesCount || 0} movimentação(ões))${esc(namesTxt)}.
        </p>
      </div>
      <button id="esc-dismiss-notice" type="button" data-seen-key="${esc(seenKey)}" data-notice-id="${esc(n.id)}"
        class="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white shrink-0 transition">
        Ciente
      </button>
    `;
    agentNoticeEl.classList.remove('hidden');
  }

  function renderCollabBar() {
    if (!isLeader) {
      collabBarEl.classList.add('hidden');
      return;
    }

    if (isGeneralOffMode()) {
      [editBtn, maintBtn, uploadBtn, historyBtn].forEach(btn => {
        if (btn) btn.classList.add('hidden');
      });
      if (exportCsvBtn) {
        exportCsvBtn.classList.remove('hidden');
        exportCsvBtn.textContent = 'Exportar CSV Geral';
      }
      collabBarEl.classList.add('hidden');
      return;
    }

    if (exportCsvBtn) exportCsvBtn.textContent = 'Exportar CSV';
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
      historyBtn.textContent = `Histórico (${state.pendingHistory.length + state.approvedHistory.length})`;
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
              ${sess.lastActionAt ? ` (${esc(fmtDateTimeBR(sess.lastActionAt) || '—')})` : ''}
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
        ? `Ativado por <strong>${esc(state.maintenanceBy || 'Liderança')}</strong>${state.maintenanceAt ? ` em ${esc(fmtDateTimeBR(state.maintenanceAt) || '—')}` : ''}. Os operadores estão vendo a tela borrada como <strong>Em Produção</strong>.`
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
      return;
    }

    collabBarEl.classList.add('hidden');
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
                  <span class="text-[10px] text-slate-400">${esc(fmtDateTimeBR(h.at) || '—')}</span>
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
                    <span class="text-[10px] text-slate-400">${esc(fmtDateTimeBR(h.at) || '—')}</span>
                  </div>`;
              }).join('')}
            </div>` : '<p class="text-slate-500 italic">Nenhuma movimentação aprovada registrada ainda para este mês/setor.</p>'}
        </div>
      </div>
    `;
    historyPanelEl.classList.remove('hidden');
  }

  function render() {
    if (!container.isConnected || !tableEl?.isConnected) return;
    renderSeuDiaHero();
    renderFutureMonthBar();
    renderOperatorProductionState();
    renderAgentNotice();
    renderCollabBar();
    renderHistoryPanel();

    const generalMode = isGeneralOffMode();
    const blockedOp = !generalMode && isOperatorBlocked();
    const monthCfg = getMonthCfg();
    const visibleDays = getVisibleDays();
    const todayYM = getCurrentYM();
    const todayKeyInMonth = monthCfg.key === todayYM
      ? String(Math.min(new Date().getDate(), monthCfg.daysCount)).padStart(2, '0')
      : null;

    if (!visibleDays.some(d => d.key === state.selectedDayKey)) {
      state.selectedDayKey = (todayKeyInMonth && visibleDays.some(d => d.key === todayKeyInMonth))
        ? todayKeyInMonth
        : visibleDays[0].key;
    }

    const dObj = visibleDays.find(d => d.key === state.selectedDayKey) || visibleDays[0];
    const isTodaySelected = Boolean(todayKeyInMonth && dObj.key === todayKeyInMonth);

    container.querySelectorAll('.esc-sector-btn').forEach(btn => {
      const active = btn.dataset.sector === state.sector;
      btn.className = active
        ? 'esc-sector-btn px-3 py-2 text-xs transition border-b-2 border-sky-400 text-white font-semibold shrink-0'
        : 'esc-sector-btn px-3 py-2 text-xs transition border-b-2 border-transparent text-slate-400 hover:text-slate-200 font-medium shrink-0';
    });

    if (sectorFilterStripEl) {
      sectorFilterStripEl.classList.toggle('hidden', generalMode);
      sectorFilterStripEl.classList.toggle('flex', !generalMode);
    }
    if (generalFilterStripEl) {
      generalFilterStripEl.classList.toggle('hidden', !generalMode);
      generalFilterStripEl.classList.toggle('flex', generalMode);
    }

    // =========================================================================
    // MODO ESCALA GERAL (EXCLUSIVO LIDERANÇA: HD + TELE + LIDERANÇA)
    // =========================================================================
    if (generalMode) {
      renderRuleAlertBanner([], false);
      headerTitleEl.textContent = 'ESCALA GERAL — LIDERANÇA';
      subtitleEl.textContent = `HELPDESK + TELEOPERADORES + LIDERANÇA — ${MONTH_FULL[monthCfg.month].toUpperCase()} DE ${monthCfg.year}`;

      container.querySelectorAll('.esc-gen-mode-btn').forEach(btn => {
        const act = btn.dataset.genMode === state.generalOffMode;
        btn.className = act
          ? 'esc-gen-mode-btn px-2 py-0.5 rounded-md border border-rose-400/70 bg-rose-600/25 text-rose-100 font-bold transition'
          : 'esc-gen-mode-btn px-2 py-0.5 rounded-md border border-slate-800 bg-slate-950/70 text-slate-300 hover:bg-slate-800 font-semibold transition';
      });
      container.querySelectorAll('.esc-gen-sec-btn').forEach(btn => {
        const act = btn.dataset.genSec === state.generalSectorFilter;
        btn.className = act
          ? 'esc-gen-sec-btn px-2 py-0.5 rounded-md border border-sky-400/70 bg-sky-600/25 text-sky-100 font-bold transition'
          : 'esc-gen-sec-btn px-2 py-0.5 rounded-md border border-slate-800 bg-slate-950/70 text-slate-300 hover:bg-slate-800 font-semibold transition';
      });
      if (genOnlyOffEl) genOnlyOffEl.checked = Boolean(state.generalOnlyWithOff);

      const genSummary = computeGeneralDaySummary(
        state.generalGrids,
        dObj.key,
        state.generalSectorFilter,
        state.generalOffMode
      );

      if (drawerToggleBtn) {
        const lblDay = isTodaySelected ? 'HOJE' : `${dObj.d}/${dObj.m}`;
        drawerToggleBtn.textContent = state.drawerOpen
          ? `▴ Ocultar Folgas ${lblDay}`
          : `▾ Mostrar Folgas ${lblDay} (${genSummary.totalOff} ausentes)`;
        drawerToggleBtn.className = state.drawerOpen
          ? 'px-3 py-1 rounded-lg border border-rose-500/60 bg-rose-600/20 text-rose-100 text-xs font-bold transition inline-flex items-center gap-1.5'
          : 'px-3 py-1 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-bold transition inline-flex items-center gap-1.5';
      }

      if (todayDrawerEl) {
        todayDrawerEl.classList.toggle('hidden', !state.drawerOpen);
        if (state.drawerOpen) {
          todayDrawerEl.innerHTML = renderGeneralOffDrawer({
            generalGrids: state.generalGrids,
            generalMeta: state.generalMeta,
            dayObj: dObj,
            isTodaySelected,
            hasTodayInMonth: Boolean(todayKeyInMonth),
            sectorFilter: state.generalSectorFilter,
            offMode: state.generalOffMode
          });
        }
      }

      if (dayInspectorChipEl) {
        dayInspectorChipEl.innerHTML = renderGeneralOffInspectorHtml(
          state.generalGrids,
          dObj,
          state.generalSectorFilter,
          state.generalOffMode
        );
      }

      const { tableHtml, mobileHtml } = buildGeneralOffViews({
        generalGrids: state.generalGrids,
        generalMeta: state.generalMeta,
        visibleDays,
        selectedDayKey: dObj.key,
        todayKeyInMonth,
        search: state.search,
        sectorFilter: state.generalSectorFilter,
        offMode: state.generalOffMode,
        onlyWithOff: state.generalOnlyWithOff,
        softE: state.softE,
        specialDocs: state.specialDocs,
        monthCfg,
        isLeader
      });
      tableEl.classList.remove('esc-dim-mode');
      tableEl.innerHTML = tableHtml;
      mobileEl.innerHTML = mobileHtml || '<p class="text-center text-xs text-slate-500 py-6">Nenhum colaborador encontrado para este filtro.</p>';
      if (mobileDayStripEl) {
        const spGen = buildMonthSpecialIndex({
          specialDocs: state.specialDocs,
          sectorKey: 'helpdesk',
          monthCfg,
          isLeader,
          staffList: SECTORS.helpdesk.staff
        });
        mobileDayStripEl.innerHTML = renderMobileDayStripHtml({
          visibleDays,
          selectedDayKey: dObj.key,
          todayKeyInMonth,
          specialByDay: spGen
        });
        scrollMobileDayStrip();
      }
      if (detailSplitEl) {
        detailSplitEl.innerHTML = renderGeneralDetailSplitHtml({
          generalGrids: state.generalGrids,
          selectedDayObj: dObj,
          isTodaySelected,
          sectorFilter: state.generalSectorFilter,
          offMode: state.generalOffMode
        });
      }

      container.querySelector('#esc-selected-day-lbl').textContent = `${dObj.d}/${dObj.m} (${dObj.dow})`;
      container.querySelector('#esc-day-stats').textContent = `${genSummary.totalOff} Folgas/Aus. • ${genSummary.totalWorking} Escalados`;

      const hasGenFilters = Boolean(
        state.search ||
        state.generalSectorFilter !== 'all' ||
        state.generalOffMode !== 'full' ||
        state.generalOnlyWithOff
      );
      container.querySelector('#esc-clear-filters').classList.toggle('hidden', !hasGenFilters);
      return;
    }

    // =========================================================================
    // MODO SETOR NORMAL — SLIM 3 (CARD HORIZONTAL NO TOPO + GRADE 31D + COBERTURA)
    // =========================================================================
    const sectorCfg = getSectorCfg();
    const activeGrid = getDisplayedGrid();
    const liveCell = (canManageSector() && isSessionAlive() && state.editSession?.lastCell) ? state.editSession.lastCell : null;
    const editableNow = canIEditNow();

    const specialByDay = blockedOp
      ? {}
      : buildMonthSpecialIndex({
          specialDocs: state.specialDocs,
          sectorKey: state.sector,
          monthCfg,
          isLeader,
          staffList: sectorCfg.staff
        });
    const selectedSpecial = specialByDay[dObj.key] || null;

    const { violations, violatedCells, violatedStaff } = blockedOp
      ? { violations: [], violatedCells: {}, violatedStaff: {} }
      : evaluateFemaleSundayViolations(sectorCfg, monthCfg, activeGrid, state.neighborGrids);

    renderRuleAlertBanner(violations, blockedOp);

    headerTitleEl.textContent = sectorCfg.headerTitle || 'RELACIONAMENTO AO CLIENTE — SANTARÉM PA';
    const statusTag = blockedOp
      ? ' • EM PRODUÇÃO / MANUTENÇÃO'
      : ((canManageSector() && state.draftGrid) ? ' • VISUALIZANDO RASCUNHO (NÃO APROVADO)' : '');
    subtitleEl.textContent = `ESCALA ${sectorCfg.label.toUpperCase()} — ${MONTH_FULL[monthCfg.month].toUpperCase()} DE ${monthCfg.year} | ${sectorCfg.regime || 'BASE 5x2'}${statusTag}`;
    if (shiftsTitleEl) shiftsTitleEl.textContent = `Horários:`;

    shiftsListEl.innerHTML = sectorCfg.shifts.map(sh => {
      const act = state.shiftFilter === sh;
      const compactHrs = formatCompactHours(sh);
      return `
        <button data-shift="${esc(sh)}" class="esc-shift-btn inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] tabular-nums transition ${
          act ? 'border-blue-500 bg-blue-600/25 text-white font-bold' : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:bg-slate-800'
        }" title="Filtrar horário ${esc(SHIFT_HOURS[sh] || sh)}">
          <span class="font-bold text-sky-300">${esc(compactHrs)}</span>
        </button>`;
    }).join('');

    if (softEToggleEl) softEToggleEl.checked = Boolean(state.softE);

    const selectedDayStats = blockedOp
      ? { working: 0, off: 0, empty: 0, total: sectorCfg.staff.length }
      : computeSectorDayStats(sectorCfg, activeGrid, dObj.key);
    const selectedSpecialOffCnt = selectedSpecial
      ? sectorCfg.staff.filter(p => !selectedSpecial.byStaffId[p.id]).length
      : 0;

    if (drawerToggleBtn) {
      const lblDay = isTodaySelected ? 'HOJE' : `${dObj.d}/${dObj.m}`;
      if (selectedSpecial) {
        drawerToggleBtn.textContent = state.drawerOpen
          ? `▴ Ocultar Escala Especial (${lblDay})`
          : `▾ Mostrar Escala Especial (${lblDay} • ${selectedSpecial.rows.length} esc.)`;
        drawerToggleBtn.className = state.drawerOpen
          ? 'px-3 py-1 rounded-lg border border-amber-400/70 bg-amber-600/25 text-amber-100 text-xs font-bold transition inline-flex items-center gap-1.5'
          : 'px-3 py-1 rounded-lg border border-amber-500/50 bg-amber-950/40 hover:bg-amber-900/50 text-amber-200 text-xs font-bold transition inline-flex items-center gap-1.5';
      } else {
        drawerToggleBtn.textContent = state.drawerOpen
          ? `▴ Ocultar Plantão ${lblDay}`
          : `▾ Mostrar Plantão ${lblDay}${blockedOp ? '' : ` (${selectedDayStats.working}/${selectedDayStats.total} on)`}`;
        drawerToggleBtn.className = state.drawerOpen
          ? 'px-3 py-1 rounded-lg border border-sky-500/60 bg-sky-600/20 text-sky-100 text-xs font-bold transition inline-flex items-center gap-1.5'
          : 'px-3 py-1 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-bold transition inline-flex items-center gap-1.5';
      }
    }

    if (todayDrawerEl) {
      todayDrawerEl.classList.toggle('hidden', !state.drawerOpen);
      if (state.drawerOpen) {
        if (selectedSpecial && !blockedOp) {
          todayDrawerEl.innerHTML = renderSpecialScheduleTopCard({
            specialEntry: selectedSpecial,
            sectorCfg,
            grid: activeGrid,
            dayObj: dObj,
            isTodaySelected,
            hasTodayInMonth: Boolean(todayKeyInMonth),
            isLeader,
            violatedStaff
          });
        } else {
          todayDrawerEl.innerHTML = renderSlimTodayDrawer({
            sectorCfg,
            grid: activeGrid,
            dayObj: dObj,
            isTodaySelected,
            hasTodayInMonth: Boolean(todayKeyInMonth),
            blockedOp,
            violatedStaff,
            activeShiftFilter: state.shiftFilter
          });
        }
      }
    }

    if (dayInspectorChipEl) {
      if (selectedSpecial && !blockedOp) {
        dayInspectorChipEl.innerHTML = `
          <span class="font-extrabold text-amber-300">★ ${esc(dObj.d)}/${esc(dObj.m)} (${esc(dObj.dow)}):</span>
          <span class="text-amber-100 font-semibold">Escala Especial</span>
          <span class="text-slate-600">•</span>
          <span class="text-slate-200">Escalados <strong class="text-amber-300">${selectedSpecial.rows.length}</strong></span>
          <span class="text-slate-600">•</span>
          <span class="text-slate-300">Ausentes: <strong class="text-rose-300">${selectedSpecialOffCnt}</strong></span>
        `;
      } else {
        dayInspectorChipEl.innerHTML = renderSlimDayInspectorHtml(sectorCfg, activeGrid, dObj, blockedOp);
      }
    }

    const counts = { E: 0, F: 0, HE: 0, FE: 0, FER: 0 };
    const isCompactMonth = visibleDays.length > 15;

    const teamColPx = 44;
    const horarioColPx = 82;
    const nomeColPx = isCompactMonth ? 148 : 176;

    let colgroup = '<colgroup>';
    if (sectorCfg.hasTeam) colgroup += `<col style="width: ${teamColPx}px;" />`;
    colgroup += `<col style="width: ${horarioColPx}px;" />`;
    colgroup += `<col style="width: ${nomeColPx}px;" />`;
    visibleDays.forEach(() => { colgroup += '<col />'; });
    colgroup += '</colgroup>';

    let html = colgroup + '<thead><tr class="bg-slate-800 text-slate-200 border-b border-slate-700">';
    if (sectorCfg.hasTeam) html += '<th rowspan="2" class="border border-slate-700 py-1 text-[10px] font-bold">Eq.</th>';
    html += '<th rowspan="2" class="border border-slate-700 py-1 text-[10px] font-bold">Horário</th>';
    html += '<th rowspan="2" class="esc-sticky-col bg-slate-800 border border-slate-700 py-1 px-2 text-left text-[10px] font-bold">Colaborador</th>';
    visibleDays.forEach((d, idx) => {
      const wkSep = idx > 0 && d.weekNum !== visibleDays[idx - 1].weekNum ? 'esc-wk-sep' : '';
      const isToday = todayKeyInMonth === d.key;
      const spDay = specialByDay[d.key];
      const bg = spDay
        ? 'bg-amber-600/35 text-amber-200 font-extrabold'
        : (isToday
          ? 'bg-sky-600 text-white font-extrabold'
          : (d.red
            ? 'bg-rose-900/70 text-rose-200'
            : (d.seventh ? 'bg-amber-900/60 text-amber-200' : 'bg-slate-800 text-slate-200')));
      const sel = (!blockedOp && state.selectedDayKey === d.key) ? 'ring-1 ring-inset ring-amber-400' : '';
      const hdrTitle = spDay
        ? `★ Escala Especial (${d.d}/${d.m}): ${spDay.title}`
        : (isToday
          ? `HOJE (${d.d}/${d.m}) — Abrir plantão`
          : (d.seventh ? `Ver plantão ${d.d}/${d.m} (Limite 7º dia)` : `Ver plantão ${d.d}/${d.m}`));
      html += `<th data-daykey="${d.key}" class="esc-day-hdr border border-slate-700 py-1 ${wkSep} ${bg} ${sel} cursor-pointer hover:brightness-125 text-[10px] font-bold" title="${esc(hdrTitle)}">${spDay ? `★${d.d}` : d.d}</th>`;
    });
    html += '</tr><tr class="bg-slate-800/80 text-slate-400">';
    visibleDays.forEach((d, idx) => {
      const wkSep = idx > 0 && d.weekNum !== visibleDays[idx - 1].weekNum ? 'esc-wk-sep' : '';
      const isToday = todayKeyInMonth === d.key;
      const spDay = specialByDay[d.key];
      const bg = spDay
        ? 'bg-amber-700/40 text-amber-200 font-bold'
        : (isToday
          ? 'bg-sky-700/90 text-sky-100 font-bold'
          : (d.red
            ? 'bg-rose-900/50 text-rose-300'
            : (d.seventh ? 'bg-amber-900/45 text-amber-300' : 'bg-slate-800/80 text-slate-400')));
      html += `<th data-daykey="${d.key}" class="esc-day-hdr border border-slate-700 py-0.5 ${wkSep} ${bg} cursor-pointer text-[9px]">${isToday ? 'HOJ' : (spDay ? 'ESP' : d.dow)}</th>`;
    });
    html += '</tr></thead><tbody>';

    const mobileCards = [];
    let matchedSectorRows = 0;

    sectorCfg.staff.forEach((person) => {
      const pSched = blockedOp ? {} : (activeGrid[person.id] || {});
      const personViolations = violatedStaff[person.id] || [];
      const shortName = formatFirstLastName(person.name);
      const compactHours = formatCompactHours(person.turno);
      const fullHours = SHIFT_HOURS[person.turno] || person.turno;
      if (!blockedOp) {
        visibleDays.forEach(d => {
          const spRow = (!editableNow && specialByDay[d.key]) ? specialByDay[d.key].byStaffId[person.id] : null;
          const effCode = pSched[d.key] || (spRow ? 'E' : '');
          if (counts[effCode] !== undefined) counts[effCode]++;
        });
      }

      const matchSearch = matchesPersonSearch(person, state.search);
      const matchShift = !state.shiftFilter || person.turno.includes(state.shiftFilter);
      const isVisible = matchSearch && matchShift;
      if (!isVisible) return;
      matchedSectorRows++;

      const hasViolation = personViolations.length > 0;
      const violTooltip = hasViolation
        ? `${person.name} — REGRA VIOLADA: ${personViolations.map(v => `Comp. ${v.compLabel}: ${v.count} domingos (${v.dates.join(', ')})`).join(' | ')}`
        : person.name;
      const staffAlertBadge = hasViolation
        ? `<span class="shrink-0 px-1 py-0.2 rounded bg-rose-600/45 border border-rose-300/75 text-[8px] font-extrabold text-rose-100 uppercase shadow-sm" title="${esc(violTooltip)}">!</span>`
        : '';
      const mobileAlertBadge = hasViolation
        ? `<span class="ml-1.5 px-1.5 py-0.5 rounded bg-rose-600/40 border border-rose-400/70 text-[9px] font-extrabold text-rose-100 uppercase">Regra Violada</span>`
        : '';

      html += `<tr class="hover:bg-slate-800/35 transition-opacity">`;
      if (sectorCfg.hasTeam) {
        html += `<td class="border border-slate-800 bg-slate-900 text-center font-bold text-slate-400 text-[10px] truncate px-0.5">${esc(person.team)}</td>`;
      }
      html += `<td class="border border-slate-800 bg-slate-900 text-center font-bold text-sky-300 text-[10px] tabular-nums truncate px-1" title="${esc(fullHours)}">${esc(compactHours)}</td>`;
      html += `<td data-staffid="${person.id}" class="esc-staff-cell esc-sticky-col border ${hasViolation ? 'esc-staff-violated border-rose-500/80' : 'border-slate-800 bg-slate-900 hover:bg-slate-800'} text-left px-2 py-1 font-semibold text-slate-100 text-[11px] cursor-pointer" title="${esc(violTooltip)}"><div class="flex items-center justify-between gap-1 min-w-0"><span class="truncate ${hasViolation ? 'esc-name-violated' : ''}">${esc(shortName)}</span>${staffAlertBadge}</div></td>`;

      visibleDays.forEach((d, idx) => {
        const rawCode = blockedOp ? '' : (pSched[d.key] || '');
        const spDay = specialByDay[d.key];
        const spRow = (!blockedOp && !editableNow && spDay) ? spDay.byStaffId[person.id] : null;
        const effectiveCode = rawCode || (spRow ? 'E' : '');
        const isSpecialGold = Boolean(!blockedOp && !editableNow && spDay && effectiveCode === 'E');
        const wkSep = idx > 0 && d.weekNum !== visibleDays[idx - 1].weekNum ? 'esc-wk-sep' : '';
        const isToday = todayKeyInMonth === d.key;
        const violationMsg = violatedCells[`${person.id}_${d.key}`];

        let badgeCls = '';
        let disp = '';
        let joinLeft = '';
        let joinRight = '';
        if (blockedOp) {
          badgeCls = 'bg-slate-950/40 text-slate-600';
          disp = '·';
        } else if (effectiveCode === 'FER' && !violationMsg) {
          const prevFer = idx > 0 && (pSched[visibleDays[idx - 1].key] || '') === 'FER';
          const nextFer = idx < visibleDays.length - 1 && (pSched[visibleDays[idx + 1].key] || '') === 'FER';
          badgeCls = `esc-k-fer${prevFer ? '' : ' esc-k-fer-start'}${nextFer ? '' : ' esc-k-fer-end'}`;
          if (prevFer) joinLeft = 'esc-fer-join-left';
          if (nextFer) joinRight = 'esc-fer-join-right';
          disp = prevFer ? '' : 'Férias';
        } else {
          badgeCls = violationMsg
            ? 'bg-rose-600/40 text-rose-100 font-extrabold'
            : (isSpecialGold
              ? 'bg-amber-500/30 text-amber-200 font-extrabold ring-1 ring-inset ring-amber-400/50'
              : getCellBadgeClasses(effectiveCode, state.softE && !editableNow));
          disp = effectiveCode;
        }

        const isFocused = editableNow && state.focusedCell && state.focusedCell.staffId === person.id && state.focusedCell.dayKey === d.key;
        const isLiveFocus = liveCell && liveCell.staffId === person.id && liveCell.dayKey === d.key;
        const sel = isFocused
          ? 'ring-2 ring-inset ring-cyan-400'
          : (violationMsg
            ? 'ring-2 ring-inset ring-rose-400'
            : (isLiveFocus
              ? 'ring-2 ring-inset ring-sky-400 animate-pulse'
              : ((!blockedOp && state.selectedDayKey === d.key) ? 'ring-1 ring-inset ring-amber-400' : '')));
        const isCodeMatch = !blockedOp && state.codeFilter && effectiveCode === state.codeFilter;
        const matchCls = isCodeMatch ? 'esc-k-match ring-1 ring-sky-400/80' : '';
        const spTip = spRow
          ? `★ ESCALA ESPECIAL (${d.d}/${d.m}) — ${person.name} (${effectiveCode}): Ent ${spRow.entradaFmt} • Int ${spRow.intervaloFmt} • Sai ${spRow.saidaFmt}`
          : (isSpecialGold
            ? `★ Dia de Escala Especial (${d.d}/${d.m}) — ${person.name}: ${CODE_LABELS[effectiveCode] || effectiveCode}`
            : '');
        const titleTxt = blockedOp
          ? 'Em produção / manutenção'
          : (violationMsg || spTip || `${person.name} • ${d.d}/${d.m}: ${CODE_LABELS[rawCode] || rawCode || 'Vazio'}`);
        const colTint = spDay ? 'esc-special-col' : (isToday ? 'esc-today-col' : '');
        html += `<td data-daykey="${d.key}" data-col="${d.key}" data-staffid="${person.id}" title="${esc(titleTxt)}" class="esc-cell border border-slate-800 text-center p-0 ${wkSep} ${colTint} ${joinLeft} ${joinRight} ${sel} ${isCompactMonth ? 'text-[9px]' : 'text-[11px]'} cursor-pointer select-none"><div class="esc-k ${badgeCls} ${matchCls}">${esc(disp)}</div></td>`;
      });
      html += '</tr>';

      mobileCards.push(`
          <div class="rounded-xl border ${hasViolation ? 'border-rose-500/80 shadow-lg shadow-rose-950/40' : 'border-slate-800'} bg-slate-950/70 p-2.5 space-y-2">
            <div class="flex items-center justify-between gap-2 ${hasViolation ? 'esc-staff-violated rounded-lg px-2 py-1 -mx-1' : ''}">
              <button type="button" data-staffid="${person.id}" class="esc-staff-cell text-left min-w-0" title="${esc(violTooltip)}">
                <p class="text-xs font-bold text-white truncate"><span class="${hasViolation ? 'esc-name-violated' : ''}">${esc(shortName)}</span>${mobileAlertBadge}</p>
                <p class="text-[10px] text-slate-400">${person.team ? `Eq. ${esc(person.team)} • ` : ''}Horário <strong class="text-sky-300 tabular-nums">${esc(compactHours)}</strong></p>
              </button>
              <span class="text-[10px] px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-400 shrink-0">
                ${blockedOp ? '—' : `${visibleDays.filter(d => isOffCode(pSched[d.key])).length} ausências`}
              </span>
            </div>
            <div class="grid grid-cols-7 gap-1">
              ${visibleDays.map(d => {
                const rawCode = blockedOp ? '' : (pSched[d.key] || '');
                const spDay = specialByDay[d.key];
                const spRow = (!blockedOp && !editableNow && spDay) ? spDay.byStaffId[person.id] : null;
                const effectiveCode = rawCode || (spRow ? 'E' : '');
                const isSpecialGold = Boolean(!blockedOp && !editableNow && spDay && effectiveCode === 'E');
                const violationMsg = violatedCells[`${person.id}_${d.key}`];
                const cls = violationMsg
                  ? 'bg-rose-600/35 text-rose-100 font-extrabold'
                  : (isSpecialGold
                    ? 'bg-amber-500/30 text-amber-200 font-extrabold'
                    : (effectiveCode ? getCellBadgeClasses(effectiveCode, state.softE && !editableNow) : 'bg-slate-900 text-slate-400'));
                const isLiveFocus = liveCell && liveCell.staffId === person.id && liveCell.dayKey === d.key;
                const sel = violationMsg
                  ? 'ring-2 ring-rose-400'
                  : (isLiveFocus
                    ? 'ring-2 ring-sky-400 animate-pulse'
                    : ((!blockedOp && state.selectedDayKey === d.key) ? 'ring-1 ring-amber-400' : ''));
                const borderClr = spDay
                  ? 'border-amber-500/70'
                  : (d.red ? 'border-rose-900/70' : (d.seventh ? 'border-amber-600/70' : 'border-slate-800'));
                const mobTip = violationMsg || (spRow ? `★ ${spRow.entradaFmt}–${spRow.saidaFmt} (Int: ${spRow.intervaloFmt})` : '');
                return `
                  <button type="button" data-daykey="${d.key}" data-staffid="${person.id}" title="${esc(mobTip)}"
                    class="esc-cell rounded-md border ${borderClr} ${cls} ${sel} py-1 flex flex-col items-center justify-center leading-tight">
                    <span class="text-[9px] opacity-75">${spDay ? '★' : ''}${d.d}${d.dow}</span>
                    <span class="text-[10px] font-extrabold">${esc(effectiveCode || '·')}</span>
                  </button>`;
              }).join('')}
            </div>
          </div>
      `);
    });

    const totalCols = visibleDays.length + (sectorCfg.hasTeam ? 3 : 2);
    const otherSectorHits = state.search
      ? SECTOR_STAFF_KEYS.filter(k => k !== state.sector && SECTORS[k]).map(k => {
          const hits = (SECTORS[k].staff || []).filter(p => matchesPersonSearch(p, state.search));
          return hits.length ? { secKey: k, label: SECTORS[k].label, names: hits.map(p => formatFirstLastName(p.name)) } : null;
        }).filter(Boolean)
      : [];

    if (matchedSectorRows === 0) {
      const otherHtml = otherSectorHits.length
        ? `<div class="mt-2.5 flex flex-wrap items-center justify-center gap-2">
            <span class="text-[11px] text-slate-400">Encontrado em outro setor:</span>
            ${otherSectorHits.map(m => `
              <button type="button" data-jump-sector="${esc(m.secKey)}"
                class="esc-jump-sector-btn px-2.5 py-1 rounded-lg bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/40 text-[11px] font-bold text-sky-200 transition">
                Abrir ${esc(m.label)} (${esc(m.names.slice(0, 3).join(', '))}${m.names.length > 3 ? ` +${m.names.length - 3}` : ''}) →
              </button>
            `).join('')}
          </div>`
        : '';
      html += `<tr><td colspan="${totalCols}" class="py-8 text-center text-xs text-slate-400">
        <div>Nenhum colaborador encontrado em <strong class="text-slate-200">${esc(sectorCfg.label)}</strong>${state.search ? ` para "<strong class="text-white">${esc(state.search)}</strong>"` : ''}.</div>
        ${otherHtml}
      </td></tr>`;
      if (otherSectorHits.length) {
        mobileCards.push(`
          <div class="rounded-xl border border-sky-500/35 bg-sky-950/25 p-3 text-center space-y-2">
            <p class="text-xs text-slate-300">Encontrado em outro setor:</p>
            <div class="flex flex-wrap justify-center gap-1.5">
              ${otherSectorHits.map(m => `
                <button type="button" data-jump-sector="${esc(m.secKey)}"
                  class="esc-jump-sector-btn px-2.5 py-1 rounded-lg bg-sky-600/25 border border-sky-500/40 text-[11px] font-bold text-sky-200">
                  Abrir ${esc(m.label)} (${esc(m.names.slice(0, 2).join(', '))}) →
                </button>
              `).join('')}
            </div>
          </div>
        `);
      }
    } else if (otherSectorHits.length) {
      html += `
        <tr class="bg-sky-950/25 border-t border-sky-500/30">
          <td colspan="${totalCols}" class="px-3 py-2 text-left text-[11px] text-sky-200">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-slate-300">Também encontrado em:</span>
              ${otherSectorHits.map(m => `
                <button type="button" data-jump-sector="${esc(m.secKey)}"
                  class="esc-jump-sector-btn px-2 py-0.5 rounded bg-sky-600/25 hover:bg-sky-600/40 border border-sky-500/40 text-[11px] font-bold text-sky-200 transition">
                  ${esc(m.label)} (${esc(m.names.slice(0, 3).join(', '))}) →
                </button>
              `).join('')}
            </div>
          </td>
        </tr>
      `;
    }

    html += '</tbody>';

    // Rodapé Slim 3: Cobertura Diária (Escalados/dia) clicável
    const covLabelColspan = sectorCfg.hasTeam ? 3 : 2;
    const covStaffScope = state.shiftFilter
      ? sectorCfg.staff.filter(p => p.turno.includes(state.shiftFilter))
      : sectorCfg.staff;
    const covCellsHtml = visibleDays.map((d, idx) => {
      const wkSep = idx > 0 && d.weekNum !== visibleDays[idx - 1].weekNum ? 'esc-wk-sep' : '';
      const isToday = todayKeyInMonth === d.key;
      const spDay = specialByDay[d.key];
      if (blockedOp) {
        return `<td class="py-1 text-center border border-slate-800 text-[10px] text-slate-600 ${wkSep}">—</td>`;
      }
      const dStats = computeSectorDayStats(sectorCfg, activeGrid, d.key, covStaffScope);
      const covCount = (spDay && !state.shiftFilter) ? spDay.rows.length : dStats.working;
      const isSel = state.selectedDayKey === d.key;
      const tone = spDay ? 'text-amber-300' : getCoverageToneClass(covCount, dStats.total);
      const colTint = spDay ? 'esc-special-col' : (isToday ? 'esc-today-col' : '');
      return `
        <td data-col="${d.key}" class="py-1 px-0.5 text-center border border-slate-800 ${wkSep} ${colTint}">
          <button type="button" data-cov-daykey="${d.key}"
            class="esc-cov-day-btn w-full h-5 rounded text-[10px] tabular-nums font-extrabold transition ${
              isSel
                ? (spDay ? 'bg-amber-500 text-slate-950' : 'bg-sky-600 text-white')
                : `${tone} hover:bg-slate-800`
            }"
            title="${spDay ? `★ Escala Especial (${d.d}/${d.m}): ${covCount} escalados` : `Dia ${d.d}/${d.m}: ${dStats.working}/${dStats.total} escalados (${dStats.off} ausentes)`} — Clique para atualizar o card de plantão">
            ${covCount}
          </button>
        </td>`;
    }).join('');

    html += `
      <tfoot>
        <tr class="bg-slate-950/90 border-t-2 border-slate-700">
          <td colspan="${covLabelColspan}" class="esc-sticky-col bg-slate-950 py-1.5 px-2.5 text-left border-r border-slate-700 text-[10px] font-extrabold text-slate-300 uppercase">
            Cobertura (Escalados/dia)${state.shiftFilter ? ` • ${esc(formatCompactHours(state.shiftFilter))}` : ''}
          </td>
          ${covCellsHtml}
        </tr>
      </tfoot>
    `;

    tableEl.classList.toggle('esc-dim-mode', Boolean(!blockedOp && state.codeFilter));
    tableEl.innerHTML = html;
    mobileEl.innerHTML = mobileCards.length
      ? mobileCards.join('')
      : '<p class="text-center text-xs text-slate-500 py-6">Nenhum colaborador encontrado para este filtro.</p>';

    if (mobileDayStripEl) {
      mobileDayStripEl.innerHTML = blockedOp ? '' : renderMobileDayStripHtml({
        visibleDays,
        selectedDayKey: dObj.key,
        todayKeyInMonth,
        specialByDay
      });
      scrollMobileDayStrip();
    }

    if (detailSplitEl) {
      detailSplitEl.innerHTML = renderEscalaDetailSplitHtml({
        sectorCfg,
        activeGrid,
        selectedDayObj: dObj,
        isTodaySelected,
        specialDay: selectedSpecial,
        blockedOp
      });
    }

    ['E', 'F', 'HE', 'FE', 'FER'].forEach(c => {
      const el = container.querySelector(`#esc-cnt-${c}`);
      if (el) el.textContent = blockedOp ? '—' : counts[c];
    });

    container.querySelectorAll('.esc-code-btn').forEach(btn => {
      const act = !blockedOp && state.codeFilter === btn.dataset.code;
      btn.classList.toggle('border-blue-500', act);
      btn.classList.toggle('bg-blue-600/20', act);
    });

    container.querySelector('#esc-selected-day-lbl').textContent = `${selectedSpecial ? '★ ' : ''}${dObj.d}/${dObj.m} (${dObj.dow})`;
    if (blockedOp) {
      container.querySelector('#esc-day-stats').textContent = 'Em Produção';
    } else if (selectedSpecial) {
      container.querySelector('#esc-day-stats').textContent = `${selectedSpecial.rows.length} Especial • ${selectedSpecialOffCnt} Ausentes`;
    } else {
      container.querySelector('#esc-day-stats').textContent = selectedDayStats.empty > 0
        ? `${selectedDayStats.working} Escalados • ${selectedDayStats.off} Ausentes • ${selectedDayStats.empty} Vazios`
        : `${selectedDayStats.working} Escalados • ${selectedDayStats.off} Ausentes`;
    }

    const hasFilters = Boolean(state.search || state.codeFilter || state.shiftFilter);
    container.querySelector('#esc-clear-filters').classList.toggle('hidden', !hasFilters);
  }

  function openDayModal(dayKey) {
    if (!isGeneralOffMode() && isOperatorBlocked()) return;
    const monthCfg = getMonthCfg();
    const dObj = buildMonthDays(monthCfg).find(d => d.key === dayKey);
    if (!dObj) return;

    if (isGeneralOffMode()) {
      const sum = computeGeneralDaySummary(state.generalGrids, dayKey, state.generalSectorFilter, 'full');
      const secs = state.generalSectorFilter === 'all' ? GENERAL_OFF_SECTORS : [state.generalSectorFilter];
      modalTitleEl.textContent = `Escala Geral — ${dObj.d} de ${MONTH_FULL[monthCfg.month]} (${dObj.dow})`;
      modalBodyEl.innerHTML = secs.map(secKey => {
        const secCfg = SECTORS[secKey];
        const info = sum.bySector[secKey] || { offList: [], working: 0, total: 0 };
        return `
          <div class="rounded-lg border border-slate-700 bg-slate-950/60 p-3 space-y-1.5">
            <div class="flex items-center justify-between border-b border-slate-800 pb-1">
              <p class="font-bold text-white">${esc(secCfg.label)}</p>
              <span class="text-[11px] text-rose-300 font-bold">${info.offList.length} folga(s) • ${info.working} escalado(s)</span>
            </div>
            ${info.offList.length ? info.offList.map(o => `
              <div class="flex items-center justify-between bg-slate-900 px-2 py-1.5 rounded border border-slate-800">
                <span class="font-semibold text-slate-100 truncate">${esc(formatFirstLastName(o.name))} <span class="text-[10px] text-slate-400">(${esc(formatCompactHours(o.turno))})</span></span>
                <span class="font-extrabold text-rose-300 shrink-0 ml-2">${esc(o.code)}</span>
              </div>`).join('') : '<p class="text-emerald-400/80 italic">Sem folgas registradas neste dia.</p>'}
          </div>`;
      }).join('');
      modalEl.classList.remove('hidden');
      return;
    }

    const sectorCfg = getSectorCfg();
    const activeGrid = getDisplayedGrid();
    const specialByDay = buildMonthSpecialIndex({
      specialDocs: state.specialDocs,
      sectorKey: state.sector,
      monthCfg,
      isLeader,
      staffList: sectorCfg.staff
    });
    const spDay = specialByDay[dayKey] || null;
    if (spDay) {
      const offSpec = sectorCfg.staff
        .filter(p => !spDay.byStaffId[p.id])
        .map(p => ({ ...p, code: (activeGrid[p.id] || {})[dayKey] || 'F' }));
      modalTitleEl.textContent = `★ ${spDay.title} — ${dObj.d} de ${MONTH_FULL[monthCfg.month]} (${dObj.dow})`;
      modalBodyEl.innerHTML = `
        <div class="sm:col-span-2 rounded-lg border border-amber-500/45 bg-amber-950/20 p-3 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="font-bold text-amber-300">Escalados na Escala Especial (${spDay.rows.length})</p>
            <button type="button" class="esc-open-special-tab-btn px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-500 text-[11px] font-bold text-white transition">
              🖨️ Abrir Escala Especial (PDF)
            </button>
          </div>
          ${spDay.description ? `<p class="text-[11px] text-slate-300">${esc(spDay.description)}</p>` : ''}
          <div class="overflow-x-auto rounded border border-slate-800 bg-slate-950/70">
            <table class="w-full border-collapse text-[11px]">
              <thead>
                <tr class="bg-slate-900 border-b border-slate-800 text-[10px] uppercase text-slate-400">
                  <th class="py-1 px-2 text-left">Colaborador</th>
                  <th class="py-1 px-2 text-center text-emerald-300">Ent.</th>
                  <th class="py-1 px-2 text-center text-sky-300">Intervalo(s)</th>
                  <th class="py-1 px-2 text-center text-amber-300">Saída</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/70">
                ${spDay.rows.map(r => {
                  const rawCode = (r.staffId && activeGrid[r.staffId]) ? (activeGrid[r.staffId][dayKey] || '') : '';
                  const realCode = rawCode === 'HE' ? 'HE' : 'E';
                  return `
                  <tr>
                    <td class="py-1 px-2 font-semibold text-slate-100">
                      <span>${esc(r.displayName)}</span>
                      <span class="ml-1.5 inline-flex items-center px-1 py-px rounded bg-amber-500/25 border border-amber-400/45 text-amber-200 text-[9px] font-extrabold align-middle">${realCode}</span>
                    </td>
                    <td class="py-1 px-2 text-center font-mono font-bold text-emerald-300">${esc(r.entradaFmt)}</td>
                    <td class="py-1 px-2 text-center font-mono text-sky-200/90">${esc(r.intervaloFmt)}</td>
                    <td class="py-1 px-2 text-center font-mono font-bold text-amber-300">${esc(r.saidaFmt)}</td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
        <div class="sm:col-span-2 rounded-lg border border-rose-800/60 bg-rose-950/20 p-3 space-y-1.5">
          <p class="font-bold text-rose-300">Folga / Férias (${offSpec.length})</p>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            ${offSpec.length ? offSpec.map(o => `
              <div class="flex items-center justify-between bg-slate-950/70 px-2 py-1 rounded border border-slate-800">
                <span class="font-semibold text-slate-100 truncate">${esc(formatFirstLastName(o.name))}</span>
                <span class="font-bold text-rose-300 shrink-0 ml-2">${esc(o.code)}</span>
              </div>`).join('') : '<p class="text-slate-500 italic">Nenhuma ausência registrada.</p>'}
          </div>
        </div>`;
      modalEl.classList.remove('hidden');
      return;
    }

    const hasExplicitE = gridUsesExplicitE(activeGrid);
    const useImplicitE = !hasExplicitE && gridHasAnyData(activeGrid);

    const working = [], off = [], emptyList = [];
    sectorCfg.staff.forEach(p => {
      const code = (activeGrid[p.id] || {})[dayKey] || '';
      const item = { ...p, code, hours: formatCompactHours(p.turno) };
      if (isOffCode(code)) off.push(item);
      else if (code === 'E' || code === 'HE' || useImplicitE) working.push(item);
      else emptyList.push(item);
    });

    modalTitleEl.textContent = `Plantão ${sectorCfg.label} — ${dObj.d} de ${MONTH_FULL[monthCfg.month]} (${dObj.dow})`;
    modalBodyEl.innerHTML = `
      <div class="rounded-lg border border-emerald-800/60 bg-emerald-950/20 p-3 space-y-1.5">
        <p class="font-bold text-emerald-300">Em Operação (${working.length})</p>
        ${working.length ? working.map(w => `
          <div class="flex items-center justify-between bg-slate-950/70 px-2 py-1.5 rounded border border-slate-800">
            <span class="font-semibold text-slate-100 truncate" title="${esc(w.name)}">${esc(formatFirstLastName(w.name))}</span>
            <span class="text-[11px] text-slate-400 shrink-0 ml-2 tabular-nums">${w.code === 'HE' ? '<strong class="text-amber-300 mr-1">HE</strong>' : (w.code === 'E' ? '<strong class="text-emerald-300 mr-1">E</strong>' : '')}${esc(w.hours)}</span>
          </div>`).join('') : '<p class="text-slate-500 italic">Nenhum escalado registrado.</p>'}
      </div>
      <div class="rounded-lg border border-rose-800/60 bg-rose-950/20 p-3 space-y-1.5">
        <p class="font-bold text-rose-300">Folga / Férias (${off.length})</p>
        ${off.length ? off.map(o => `
          <div class="flex items-center justify-between bg-slate-950/70 px-2 py-1.5 rounded border border-slate-800">
            <span class="font-semibold text-slate-100 truncate" title="${esc(o.name)}">${esc(formatFirstLastName(o.name))}</span>
            <span class="font-bold text-rose-300 shrink-0 ml-2">${esc(o.code)}</span>
          </div>`).join('') : '<p class="text-slate-500 italic">Nenhuma ausência registrada.</p>'}
      </div>
      ${emptyList.length ? `
        <div class="sm:col-span-2 rounded-lg border border-slate-700 bg-slate-950/50 p-3 space-y-1.5">
          <p class="font-bold text-slate-300">Sem Definição / Vazio (${emptyList.length})</p>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            ${emptyList.map(u => `
              <div class="flex items-center justify-between bg-slate-900 px-2 py-1 rounded border border-slate-800">
                <span class="font-semibold text-slate-300 truncate" title="${esc(u.name)}">${esc(formatFirstLastName(u.name))}</span>
                <span class="text-[11px] text-slate-500 shrink-0 ml-2 tabular-nums">${esc(u.hours)}</span>
              </div>`).join('')}
          </div>
        </div>` : ''}`;
    modalEl.classList.remove('hidden');
  }

  function openStaffModal(staffId, overrideSectorKey = null) {
    if (!overrideSectorKey && !isGeneralOffMode() && isOperatorBlocked()) return;
    const monthCfg = getMonthCfg();
    const targetSectorKey = overrideSectorKey || state.sector;
    const sectorCfg = overrideSectorKey ? SECTORS[overrideSectorKey] : getSectorCfg();
    if (!sectorCfg) return;
    const activeGrid = overrideSectorKey
      ? (state.generalGrids[overrideSectorKey] || {})
      : getDisplayedGrid();
    const hasExplicitE = gridUsesExplicitE(activeGrid);
    const useImplicitE = !hasExplicitE && gridHasAnyData(activeGrid);
    const person = sectorCfg.staff.find(p => p.id === staffId);
    if (!person) return;

    const days = buildMonthDays(monthCfg);
    const pSched = activeGrid[person.id] || {};
    const specialByDay = buildMonthSpecialIndex({
      specialDocs: state.specialDocs,
      sectorKey: targetSectorKey,
      monthCfg,
      isLeader,
      staffList: sectorCfg.staff
    });

    const byCode = { E: [], F: [], HE: [], FE: [], FER: [] };
    const staffSpecialEntries = [];
    days.forEach(d => {
      const spDay = specialByDay[d.key];
      const spRow = spDay ? spDay.byStaffId[person.id] : null;
      const rawCode = pSched[d.key] || '';
      const effCode = rawCode || (spRow ? 'E' : '');
      if (spRow) {
        staffSpecialEntries.push({ day: d, special: spDay, row: spRow, dayCode: effCode });
      }
      if (byCode[effCode]) byCode[effCode].push(`${d.d}/${d.m}`);
    });

    // Prioriza no topo o dia especial atualmente selecionado, se houver
    staffSpecialEntries.sort((a, b) => {
      const aSel = a.day.key === state.selectedDayKey ? 0 : 1;
      const bSel = b.day.key === state.selectedDayKey ? 0 : 1;
      return aSel - bSel;
    });

    const selectedDayObj = days.find(d => d.key === state.selectedDayKey) || null;
    const selectedDaySpecial = selectedDayObj ? specialByDay[selectedDayObj.key] : null;
    const offOnSelectedSpecial = selectedDaySpecial && !selectedDaySpecial.byStaffId[person.id];

    const workedDays = useImplicitE
      ? (days.length - byCode.F.length - byCode.FE.length - byCode.FER.length)
      : (byCode.E.length + byCode.HE.length);

    const pViolations = overrideSectorKey
      ? []
      : (evaluateFemaleSundayViolations(sectorCfg, monthCfg, activeGrid, state.neighborGrids).violatedStaff[person.id] || []);

    const specialCardsHtml = staffSpecialEntries.length ? `
      <div class="sm:col-span-2 space-y-2">
        ${staffSpecialEntries.map(({ day, special, row, dayCode }) => {
          const isTele = Boolean(special.isTele);
          const badgeLbl = dayCode === 'HE' ? 'HE' : (dayCode || 'E');
          return `
            <div class="rounded-xl border border-amber-500/55 bg-slate-950/90 p-3 space-y-2.5 shadow-md" style="background-image: linear-gradient(180deg, rgba(245,158,11,0.11) 0%, rgba(15,23,42,0) 60%);">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span class="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 font-extrabold text-[10px] uppercase tracking-wide">
                    ★ Horário do Dia Especial • ${esc(day.d)}/${esc(day.m)} (${esc(day.dow)})
                  </span>
                  <span class="text-[11px] font-bold text-white truncate">${esc(special.title)}</span>
                </div>
                <span class="px-2 py-0.5 rounded bg-amber-500/25 border border-amber-400/50 text-amber-200 text-[10px] font-extrabold shrink-0">${esc(badgeLbl)}</span>
              </div>
              <div class="grid ${isTele ? 'grid-cols-2 sm:grid-cols-5' : 'grid-cols-3'} gap-2">
                <div class="rounded-lg border border-emerald-500/30 bg-emerald-950/25 px-2.5 py-2 text-center">
                  <p class="text-[9px] uppercase font-bold text-emerald-300/80">Entrada</p>
                  <p class="text-sm font-mono font-extrabold text-emerald-300 tabular-nums mt-0.5">${esc(row.entradaFmt)}</p>
                </div>
                ${isTele ? `
                  <div class="rounded-lg border border-sky-500/25 bg-sky-950/25 px-2.5 py-2 text-center">
                    <p class="text-[9px] uppercase font-bold text-sky-300/80">1º Intervalo</p>
                    <p class="text-sm font-mono font-bold text-sky-200 tabular-nums mt-0.5">${esc(row.intsFmt[0] || '—')}</p>
                  </div>
                  <div class="rounded-lg border border-sky-500/25 bg-sky-950/25 px-2.5 py-2 text-center">
                    <p class="text-[9px] uppercase font-bold text-sky-300/80">2º Intervalo</p>
                    <p class="text-sm font-mono font-bold text-sky-200 tabular-nums mt-0.5">${esc(row.intsFmt[1] || '—')}</p>
                  </div>
                  <div class="rounded-lg border border-sky-500/25 bg-sky-950/25 px-2.5 py-2 text-center">
                    <p class="text-[9px] uppercase font-bold text-sky-300/80">3º Intervalo</p>
                    <p class="text-sm font-mono font-bold text-sky-200 tabular-nums mt-0.5">${esc(row.intsFmt[2] || '—')}</p>
                  </div>
                ` : `
                  <div class="rounded-lg border border-sky-500/25 bg-sky-950/25 px-2.5 py-2 text-center">
                    <p class="text-[9px] uppercase font-bold text-sky-300/80">Intervalo</p>
                    <p class="text-sm font-mono font-bold text-sky-200 tabular-nums mt-0.5">${esc(row.intervaloFmt)}</p>
                  </div>
                `}
                <div class="rounded-lg border border-amber-500/35 bg-amber-950/25 px-2.5 py-2 text-center">
                  <p class="text-[9px] uppercase font-bold text-amber-300/80">Saída</p>
                  <p class="text-sm font-mono font-extrabold text-amber-300 tabular-nums mt-0.5">${esc(row.saidaFmt)}</p>
                </div>
              </div>
              ${special.description ? `
                <p class="text-[11px] text-slate-300 leading-snug pt-0.5">
                  <strong class="text-amber-300">Aviso:</strong> ${esc(special.description)}
                </p>` : ''}
            </div>
          `;
        }).join('')}
      </div>
    ` : (offOnSelectedSpecial ? `
      <div class="sm:col-span-2 rounded-lg border border-slate-700 bg-slate-950/75 px-3 py-2 text-[11px] text-slate-300">
        <strong class="text-amber-300">★ ${esc(selectedDayObj.d)}/${esc(selectedDayObj.m)} — ${esc(selectedDaySpecial.title)}:</strong>
        Não escalado neste dia especial (${esc(CODE_LABELS[pSched[selectedDayObj.key]] || 'Folga / Ausência')}).
      </div>
    ` : '');

    modalTitleEl.textContent = `${formatFirstLastName(person.name)} — ${formatCompactHours(person.turno)}`;
    modalBodyEl.innerHTML = `
      ${specialCardsHtml}
      <div class="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-1.5 text-slate-300">
        <p class="font-bold text-blue-300 uppercase">Resumo — ${MONTH_FULL[monthCfg.month]} ${monthCfg.year}</p>
        <p><strong>Colaborador:</strong> ${esc(person.name)}</p>
        <p><strong>Setor:</strong> ${esc(sectorCfg.label)}${person.team ? ` (Equipe ${person.team})` : ''}</p>
        <p><strong>Horário padrão:</strong> ${esc(SHIFT_HOURS[person.turno] || person.turno)}</p>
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

  async function handleCellClick(target) {
    if (!isGeneralOffMode() && isOperatorBlocked()) return;

    const covBtn = target.closest('.esc-cov-day-btn');
    if (covBtn) {
      state.selectedDayKey = covBtn.dataset.covDaykey;
      render();
      return;
    }

    const jumpBtn = target.closest('.esc-jump-sector-btn');
    if (jumpBtn && SECTORS[jumpBtn.dataset.jumpSector]) {
      state.sector = jumpBtn.dataset.jumpSector;
      state.shiftFilter = null;
      feedbackEl.classList.add('hidden');
      subscribeCurrentSchedule();
      return;
    }

    const genStaffBtn = target.closest('.esc-gen-staff-btn');
    if (genStaffBtn) {
      openStaffModal(genStaffBtn.dataset.genStaffid, genStaffBtn.dataset.genSector);
      return;
    }

    const genDayCell = target.closest('.esc-gen-day-cell');
    if (genDayCell) {
      state.selectedDayKey = genDayCell.dataset.daykey;
      render();
      return;
    }

    const dayHdr = target.closest('.esc-day-hdr');
    if (dayHdr) {
      state.selectedDayKey = dayHdr.dataset.daykey;
      render();
      openDayModal(state.selectedDayKey);
      return;
    }
    const staffCell = target.closest('.esc-staff-cell');
    if (staffCell) {
      if (staffCell.dataset.staffid) {
        state.selectedStaffId = staffCell.dataset.staffid;
        render();
      }
      openStaffModal(staffCell.dataset.staffid);
      return;
    }
    const cell = target.closest('.esc-cell');
    if (cell) {
      const { staffid, daykey } = cell.dataset;
      state.focusedCell = { staffId: staffid, dayKey: daykey };
      if (staffid) state.selectedStaffId = staffid;
      if (canIEditNow()) {
        applyCellChange(staffid, daykey);
      } else {
        state.selectedDayKey = daykey;
        render();
      }
    }
  }

  // Event delegation nos painéis dinâmicos
  futureMonthBarEl.addEventListener('click', (e) => {
    if (e.target.closest('#esc-toggle-month-vis')) toggleCurrentMonthVisibility();
  });

  agentNoticeEl.addEventListener('click', (e) => {
    const btn = e.target.closest('#esc-dismiss-notice');
    if (!btn) return;
    try { localStorage.setItem(btn.dataset.seenKey, btn.dataset.noticeId); } catch {}
    agentNoticeEl.classList.add('hidden');
  });

  collabBarEl.addEventListener('click', (e) => {
    if (e.target.closest('#esc-open-invite')) {
      state.showInviteModal = true;
      renderInviteModal();
      inviteModalEl?.classList.remove('hidden');
      return;
    }
    if (e.target.closest('#esc-approve-btn')) { approveAndPublish(); return; }
    if (e.target.closest('#esc-discard-btn')) { discardDraft(); return; }
    if (e.target.closest('#esc-takeover-btn') || e.target.closest('#esc-creator-override')) { startEditSession(true); return; }
    if (e.target.closest('#esc-request-invite')) { requestEditInvite(); return; }
    if (e.target.closest('#esc-quick-disable-maint')) { toggleMaintenanceMode(); return; }
    if (e.target.closest('#esc-restore-default')) {
      const def = DEFAULT_SCHEDULES[getDocKey()];
      if (!def) {
        showFeedback('warn', 'Não há base padrão pré-cadastrada para este mês/setor.');
        return;
      }
      if (!window.confirm(`Restaurar a tabela padrão fixa de Dezembro/2026 (${getSectorCfg().label}) no rascunho atual?`)) return;
      saveBulkDraft(def, `Restaurou a escala padrão fixa de Dezembro/2026 (${getSectorCfg().label})`);
      return;
    }
    const accBtn = e.target.closest('.esc-quick-accept');
    if (accBtn) inviteLeaderToEdit(accBtn.dataset.acceptUid, accBtn.dataset.acceptName);
  });

  inviteBodyEl?.addEventListener('click', (e) => {
    if (e.target.closest('#esc-toggle-open-invite')) { toggleInviteAllLeaders(); return; }
    const invBtn = e.target.closest('.esc-do-invite');
    if (invBtn) { inviteLeaderToEdit(invBtn.dataset.invUid, invBtn.dataset.invName); return; }
    const revBtn = e.target.closest('.esc-do-revoke');
    if (revBtn) revokeLeaderInvite(revBtn.dataset.revUid, revBtn.dataset.revName);
  });

  historyPanelEl?.addEventListener('click', (e) => {
    if (e.target.closest('#esc-close-history')) {
      state.showHistoryPanel = false;
      historyPanelEl.classList.add('hidden');
    }
  });

  let hoveredColKey = null;
  function clearColMira() {
    if (!hoveredColKey) return;
    tableEl.querySelectorAll('td.esc-col-mira').forEach(el => el.classList.remove('esc-col-mira'));
    hoveredColKey = null;
  }

  tableEl.addEventListener('mouseover', (e) => {
    const cell = e.target.closest('.esc-cell');
    if (cell) state.hoveredCell = { staffId: cell.dataset.staffid, dayKey: cell.dataset.daykey };
    const colTd = e.target.closest('td[data-col]');
    const nextCol = colTd ? colTd.dataset.col : null;
    if (nextCol !== hoveredColKey) {
      clearColMira();
      if (nextCol) {
        hoveredColKey = nextCol;
        tableEl.querySelectorAll(`td[data-col="${nextCol}"]`).forEach(el => el.classList.add('esc-col-mira'));
      }
    }
  });
  tableEl.addEventListener('mouseleave', () => {
    state.hoveredCell = null;
    clearColMira();
  });

  mobileDayStripEl?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-mob-daykey]');
    if (!btn) return;
    state.selectedDayKey = btn.dataset.mobDaykey;
    render();
  });

  detailSplitEl?.addEventListener('click', (e) => {
    handleCellClick(e.target);
  });

  const onKeyDown = (e) => {
    // Só processa atalhos quando a aba Escala Mensal está realmente visível na tela
    if (!container.isConnected || container.offsetParent === null) return;

    if (e.key === 'Escape') {
      if (modalEl && !modalEl.classList.contains('hidden')) { modalEl.classList.add('hidden'); return; }
      if (inviteModalEl && !inviteModalEl.classList.contains('hidden')) {
        state.showInviteModal = false;
        inviteModalEl.classList.add('hidden');
        return;
      }
      if (newMonthModal && !newMonthModal.classList.contains('hidden')) { newMonthModal.classList.add('hidden'); return; }
    }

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
    if (!getVisibleDays().some(d => d.key === targetCell.dayKey)) return;

    e.preventDefault();
    state.focusedCell = { staffId: targetCell.staffId, dayKey: targetCell.dayKey };
    applyCellChange(targetCell.staffId, targetCell.dayKey, targetCode);
  };
  window.addEventListener('keydown', onKeyDown);

  container.querySelector('#esc-sector-tabs').addEventListener('click', async (e) => {
    const btn = e.target.closest('.esc-sector-btn');
    if (btn && btn.dataset.sector !== state.sector) {
      if (btn.dataset.sector === GENERAL_OFF_SECTOR_KEY && !isLeader) return;
      if (getMyRoleInSession() === 'holder') await pauseEditSession(getDocKey());
      state.sector = btn.dataset.sector;
      state.shiftFilter = null;
      feedbackEl.classList.add('hidden');
      subscribeCurrentSchedule();
    }
  });

  drawerToggleBtn?.addEventListener('click', () => {
    state.drawerOpen = !state.drawerOpen;
    try { localStorage.setItem('amz_esc_drawer_open', state.drawerOpen ? '1' : '0'); } catch {}
    render();
  });

  softEToggleEl?.addEventListener('change', (e) => {
    state.softE = Boolean(e.target.checked);
    try { localStorage.setItem('amz_esc_soft_e_v2', state.softE ? '1' : '0'); } catch {}
    render();
  });

  todayDrawerEl?.addEventListener('click', (e) => {
    if (e.target.closest('#esc-open-special-tab-btn')) {
      document.querySelector('.subtab-btn[data-subtab="especiais"]')?.click();
      return;
    }
    if (e.target.closest('#esc-jump-today-btn')) {
      const mCfg = getMonthCfg();
      if (mCfg.key === getCurrentYM()) {
        state.selectedDayKey = String(Math.min(new Date().getDate(), mCfg.daysCount)).padStart(2, '0');
        render();
      }
      return;
    }
    const shiftBtn = e.target.closest('.esc-shift-btn');
    if (shiftBtn && !isGeneralOffMode() && !isOperatorBlocked()) {
      state.shiftFilter = state.shiftFilter === shiftBtn.dataset.shift ? null : shiftBtn.dataset.shift;
      render();
      return;
    }
    const genStaffBtn = e.target.closest('.esc-gen-staff-btn');
    if (genStaffBtn) {
      openStaffModal(genStaffBtn.dataset.genStaffid, genStaffBtn.dataset.genSector);
      return;
    }
    const spUnmatchedBtn = e.target.closest('.esc-special-unmatched-btn');
    if (spUnmatchedBtn && !isOperatorBlocked()) {
      const mCfg = getMonthCfg();
      const sCfg = getSectorCfg();
      const spMap = buildMonthSpecialIndex({
        specialDocs: state.specialDocs,
        sectorKey: state.sector,
        monthCfg: mCfg,
        isLeader,
        staffList: sCfg.staff
      });
      const spDay = spMap[spUnmatchedBtn.dataset.spDaykey];
      const row = spDay?.rows?.[Number(spUnmatchedBtn.dataset.spIdx)];
      const dObj = buildMonthDays(mCfg).find(d => d.key === spUnmatchedBtn.dataset.spDaykey);
      if (spDay && row && dObj) {
        const isTele = Boolean(spDay.isTele);
        modalTitleEl.textContent = `★ ${row.fullName} — Dia Especial`;
        modalBodyEl.innerHTML = `
          <div class="sm:col-span-2 rounded-xl border border-amber-500/55 bg-slate-950/90 p-3.5 space-y-3" style="background-image: linear-gradient(180deg, rgba(245,158,11,0.11) 0%, rgba(15,23,42,0) 60%);">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 font-extrabold text-[10px] uppercase">
                ★ Horário do Dia Especial • ${esc(dObj.d)}/${esc(dObj.m)} (${esc(dObj.dow)})
              </span>
              <span class="px-2 py-0.5 rounded bg-amber-500/25 border border-amber-400/50 text-amber-200 text-[10px] font-extrabold">Escalado</span>
            </div>
            <div>
              <p class="text-[11px] font-bold text-slate-400 uppercase">${esc(spDay.title)}</p>
              <p class="text-base font-extrabold text-white mt-0.5">${esc(row.fullName)}</p>
            </div>
            <div class="grid ${isTele ? 'grid-cols-2 sm:grid-cols-5' : 'grid-cols-3'} gap-2">
              <div class="rounded-lg border border-emerald-500/30 bg-emerald-950/25 px-2.5 py-2 text-center">
                <p class="text-[9px] uppercase font-bold text-emerald-300/80">Entrada</p>
                <p class="text-sm font-mono font-extrabold text-emerald-300 tabular-nums mt-0.5">${esc(row.entradaFmt)}</p>
              </div>
              ${isTele ? `
                <div class="rounded-lg border border-sky-500/25 bg-sky-950/25 px-2.5 py-2 text-center">
                  <p class="text-[9px] uppercase font-bold text-sky-300/80">1º Intervalo</p>
                  <p class="text-sm font-mono font-bold text-sky-200 tabular-nums mt-0.5">${esc(row.intsFmt[0] || '—')}</p>
                </div>
                <div class="rounded-lg border border-sky-500/25 bg-sky-950/25 px-2.5 py-2 text-center">
                  <p class="text-[9px] uppercase font-bold text-sky-300/80">2º Intervalo</p>
                  <p class="text-sm font-mono font-bold text-sky-200 tabular-nums mt-0.5">${esc(row.intsFmt[1] || '—')}</p>
                </div>
                <div class="rounded-lg border border-sky-500/25 bg-sky-950/25 px-2.5 py-2 text-center">
                  <p class="text-[9px] uppercase font-bold text-sky-300/80">3º Intervalo</p>
                  <p class="text-sm font-mono font-bold text-sky-200 tabular-nums mt-0.5">${esc(row.intsFmt[2] || '—')}</p>
                </div>
              ` : `
                <div class="rounded-lg border border-sky-500/25 bg-sky-950/25 px-2.5 py-2 text-center">
                  <p class="text-[9px] uppercase font-bold text-sky-300/80">Intervalo</p>
                  <p class="text-sm font-mono font-bold text-sky-200 tabular-nums mt-0.5">${esc(row.intervaloFmt)}</p>
                </div>
              `}
              <div class="rounded-lg border border-amber-500/35 bg-amber-950/25 px-2.5 py-2 text-center">
                <p class="text-[9px] uppercase font-bold text-amber-300/80">Saída</p>
                <p class="text-sm font-mono font-extrabold text-amber-300 tabular-nums mt-0.5">${esc(row.saidaFmt)}</p>
              </div>
            </div>
            ${spDay.description ? `<p class="text-[11px] text-slate-300"><strong class="text-amber-300">Aviso:</strong> ${esc(spDay.description)}</p>` : ''}
          </div>
        `;
        modalEl.classList.remove('hidden');
      }
      return;
    }
    const staffBtn = e.target.closest('.esc-staff-cell');
    if (staffBtn && !isOperatorBlocked()) {
      openStaffModal(staffBtn.dataset.staffid);
    }
  });

  generalFilterStripEl?.addEventListener('click', (e) => {
    const modeBtn = e.target.closest('.esc-gen-mode-btn');
    if (modeBtn) {
      state.generalOffMode = modeBtn.dataset.genMode;
      render();
      return;
    }
    const secBtn = e.target.closest('.esc-gen-sec-btn');
    if (secBtn) {
      state.generalSectorFilter = secBtn.dataset.genSec;
      render();
    }
  });

  genOnlyOffEl?.addEventListener('change', (e) => {
    state.generalOnlyWithOff = Boolean(e.target.checked);
    render();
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
    state.focusedCell = null;
    state.hoveredCell = null;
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
    state.generalSectorFilter = 'all';
    state.generalOffMode = 'full';
    state.generalOnlyWithOff = false;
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

  editBtn?.addEventListener('click', () => {
    if (!canManageSector()) return;
    const role = getMyRoleInSession();
    if (role === 'holder') pauseEditSession();
    else if (role === 'coeditor') leaveCoEditing();
    else if (role === 'observer' && isCreator) startEditSession(true);
    else if (role === 'idle') startEditSession(isSessionStale());
  });

  maintBtn?.addEventListener('click', () => toggleMaintenanceMode());
  exportCsvBtn?.addEventListener('click', () => {
    if (canManageSector() || isGeneralOffMode()) exportCurrentScheduleCSV();
  });
  historyBtn?.addEventListener('click', () => {
    if (!canManageSector()) return;
    state.showHistoryPanel = !state.showHistoryPanel;
    renderHistoryPanel();
  });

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
        const baseGrid = getDisplayedGrid();

        if (ext === 'json') {
          const parsed = JSON.parse(await file.text());
          const rawGrid = (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && parsed.grid) ? parsed.grid : parsed;
          const newGrid = fillImportedGridWithE(rawGrid, sectorCfg.staff, monthCfg, baseGrid);
          const saved = await saveBulkDraft(newGrid, `Importou arquivo JSON "${file.name}" (células vazias preenchidas com E)`);
          if (saved) {
            showFeedback('ok', `Arquivo JSON "${file.name}" carregado no rascunho. Clique em "Aprovar e Publicar" para salvar.`);
          }
          return;
        }

        let parsedResult = null;
        if (ext === 'xlsx' || ext === 'xls') {
          const XLSX = await ensureXLSX();
          const buf = await file.arrayBuffer();
          const wb = XLSX.read(buf, { type: 'array' });
          let lastErr = null;
          for (const sheetName of wb.SheetNames) {
            const ws = wb.Sheets[sheetName];
            const rawRows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', blankrows: true });
            const { rows, hasMergeMetadata } = expandWorksheetMerges(ws, rawRows);
            try {
              parsedResult = mapRowsToSchedule(rows, sectorCfg.staff, monthCfg, baseGrid, { hasMergeMetadata });
              break;
            } catch (sheetErr) {
              lastErr = sheetErr;
            }
          }
          if (!parsedResult) throw lastErr || new Error('Nenhuma aba compatível encontrada na planilha Excel.');
        } else {
          const rows = parseDelimitedText(await file.text());
          parsedResult = mapRowsToSchedule(rows, sectorCfg.staff, monthCfg, baseGrid, { hasMergeMetadata: false });
        }

        const { grid, matchedStaff, dayRangeLabel, warnings = [] } = parsedResult;
        const rangeInfo = dayRangeLabel ? ` • ${dayRangeLabel}` : '';
        const saved = await saveBulkDraft(grid, `Importou "${file.name}" (${matchedStaff} colaboradores de ${sectorCfg.label}${rangeInfo})`);
        if (saved) {
          if (warnings.length) {
            showFeedback('warn', `Importação carregada no rascunho (${matchedStaff} colaboradores${rangeInfo}). ${warnings.join(' ')}`);
          } else {
            showFeedback('ok', `Importação carregada no rascunho (${matchedStaff} colaboradores${rangeInfo}). Clique em "Aprovar e Publicar" para salvar.`);
          }
        }
      } catch (err) {
        console.error('Erro no upload da escala:', err);
        showFeedback('err', `Falha ao importar "${file.name}": ${err.message}`);
      }
    });
  }

  // ---------- Gerenciador de Colaboradores da Escala (Direto pelo Site) ----------
  const manageStaffBtn = container.querySelector('#esc-manage-staff-btn');
  const staffModalEl = container.querySelector('#esc-staff-modal');
  let staffModalSector = manageableStaffSectors[0] || 'helpdesk';
  let staffDraftList = [];
  let staffModalDirty = false;
  let staffModalBusy = false;
  let pendingDeleteStaffId = '';

  if (manageStaffBtn && staffModalEl) {
    const staffTabsEl = staffModalEl.querySelector('#esc-staff-sector-tabs');
    const staffFeedbackEl = staffModalEl.querySelector('#esc-staff-feedback');
    const staffFormEl = staffModalEl.querySelector('#esc-staff-form');
    const sfTitleEl = staffModalEl.querySelector('#esc-sf-title');
    const sfIdEl = staffModalEl.querySelector('#esc-sf-id');
    const sfNameEl = staffModalEl.querySelector('#esc-sf-name');
    const sfTurnoEl = staffModalEl.querySelector('#esc-sf-turno');
    const sfGenderEl = staffModalEl.querySelector('#esc-sf-gender');
    const sfTeamWrapEl = staffModalEl.querySelector('#esc-sf-team-wrap');
    const sfTeamEl = staffModalEl.querySelector('#esc-sf-team');
    const sfAliasesEl = staffModalEl.querySelector('#esc-sf-aliases');
    const sfFixedCbs = [...staffModalEl.querySelectorAll('.esc-sf-fixed-cb')];
    const staffListCountEl = staffModalEl.querySelector('#esc-staff-list-count');
    const staffDirtyBadgeEl = staffModalEl.querySelector('#esc-staff-dirty-badge');
    const staffListEl = staffModalEl.querySelector('#esc-staff-list');
    const staffNewBtn = staffModalEl.querySelector('#esc-staff-new-btn');
    const staffSaveBtn = staffModalEl.querySelector('#esc-staff-save');
    const staffResetAskBtn = staffModalEl.querySelector('#esc-staff-reset-ask');
    const staffResetConfirmEl = staffModalEl.querySelector('#esc-staff-reset-confirm');
    const staffResetYesBtn = staffModalEl.querySelector('#esc-staff-reset-yes');
    const staffResetNoBtn = staffModalEl.querySelector('#esc-staff-reset-no');
    const DOW_LABELS_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

    const showStaffFeedback = (type, msg) => {
      const styles = {
        ok: 'border border-emerald-700/70 bg-emerald-950/40 text-emerald-200',
        warn: 'border border-amber-700/70 bg-amber-950/40 text-amber-200',
        err: 'border border-rose-700/70 bg-rose-950/40 text-rose-200'
      };
      staffFeedbackEl.className = `rounded-lg p-2.5 text-xs ${styles[type] || styles.warn}`;
      staffFeedbackEl.innerHTML = msg;
      staffFeedbackEl.classList.remove('hidden');
    };

    const hideStaffFeedback = () => staffFeedbackEl.classList.add('hidden');

    const closeStaffForm = () => {
      staffFormEl.classList.add('hidden');
      sfIdEl.value = '';
    };

    const populateShiftOptions = (secKey, currentShift = '') => {
      const secCfg = SECTORS[secKey];
      const opts = [...(secCfg?.shifts || ['Comercial'])];
      if (currentShift && !opts.includes(currentShift)) opts.push(currentShift);
      sfTurnoEl.innerHTML = opts.map(sh => {
        const hrs = SHIFT_HOURS[sh] ? ` — ${SHIFT_HOURS[sh]}` : '';
        return `<option value="${esc(sh)}">${esc(sh + hrs)}</option>`;
      }).join('');
      if (currentShift) sfTurnoEl.value = currentShift;
    };

    const openStaffForm = (person = null) => {
      hideStaffFeedback();
      const secCfg = SECTORS[staffModalSector];
      sfTeamWrapEl.classList.toggle('hidden', !secCfg?.hasTeam);
      if (person) {
        sfTitleEl.textContent = `Editar Colaborador — ${person.name}`;
        sfIdEl.value = person.id;
        sfNameEl.value = person.name;
        populateShiftOptions(staffModalSector, person.turno);
        sfGenderEl.value = person.gender === 'F' ? 'F' : 'M';
        sfTeamEl.value = person.team || '01';
        sfAliasesEl.value = Array.isArray(person.aliases) ? person.aliases.join(', ') : '';
        const offSet = new Set(Array.isArray(person.fixedOffDays) ? person.fixedOffDays : []);
        sfFixedCbs.forEach(cb => { cb.checked = offSet.has(Number(cb.value)); });
      } else {
        sfTitleEl.textContent = `Novo Colaborador — ${secCfg?.label || staffModalSector}`;
        sfIdEl.value = '';
        sfNameEl.value = '';
        populateShiftOptions(staffModalSector, secCfg?.shifts?.[0] || 'Comercial');
        sfGenderEl.value = 'M';
        sfTeamEl.value = '01';
        sfAliasesEl.value = '';
        sfFixedCbs.forEach(cb => { cb.checked = false; });
      }
      staffFormEl.classList.remove('hidden');
      sfNameEl.focus();
    };

    const loadSectorIntoModal = (secKey) => {
      staffModalSector = secKey;
      staffDraftList = (SECTORS[secKey]?.staff || []).map(p => ({
        ...p,
        aliases: Array.isArray(p.aliases) ? [...p.aliases] : undefined,
        fixedOffDays: Array.isArray(p.fixedOffDays) ? [...p.fixedOffDays] : undefined
      }));
      staffModalDirty = false;
      pendingDeleteStaffId = '';
      closeStaffForm();
      hideStaffFeedback();
      staffResetConfirmEl.classList.add('hidden');
      staffResetAskBtn.classList.remove('hidden');
      renderStaffModal();
    };

    const renderStaffModal = () => {
      const secCfg = SECTORS[staffModalSector];
      staffTabsEl.querySelectorAll('.esc-staff-sec-btn').forEach(btn => {
        const active = btn.dataset.staffSec === staffModalSector;
        btn.className = active
          ? 'esc-staff-sec-btn px-3 py-2 text-xs transition shrink-0 border-b-2 border-sky-400 text-white font-bold'
          : 'esc-staff-sec-btn px-3 py-2 text-xs transition shrink-0 border-b-2 border-transparent text-slate-400 hover:text-slate-200 font-medium';
      });

      staffListCountEl.textContent = `${secCfg?.label || staffModalSector}: ${staffDraftList.length} colaborador(es)`;
      staffDirtyBadgeEl.classList.toggle('hidden', !staffModalDirty);

      if (!staffDraftList.length) {
        staffListEl.innerHTML = `<div class="rounded-lg border border-slate-800 bg-slate-950/60 p-4 text-center text-xs text-slate-400">Nenhum colaborador na lista. Clique em <strong>+ Adicionar Colaborador</strong>.</div>`;
        return;
      }

      staffListEl.innerHTML = staffDraftList.map((p, idx) => {
        const isConfirming = pendingDeleteStaffId === p.id;
        const hrs = SHIFT_HOURS[p.turno] || '';
        const offBadges = Array.isArray(p.fixedOffDays) && p.fixedOffDays.length
          ? `<span class="px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 text-[10px] font-bold text-rose-300">Folga fixa: ${p.fixedOffDays.map(d => DOW_LABELS_SHORT[d]).join('/')}</span>`
          : '';
        const teamBadge = secCfg?.hasTeam && p.team
          ? `<span class="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-300">Eq. ${esc(p.team)}</span>`
          : '';
        const genderBadge = p.gender === 'F'
          ? `<span class="px-1.5 py-0.5 rounded bg-pink-500/15 border border-pink-500/30 text-[10px] font-bold text-pink-300" title="Aplica limite de 2 domingos/competência">F</span>`
          : `<span class="px-1.5 py-0.5 rounded bg-slate-800/80 border border-slate-700 text-[10px] font-semibold text-slate-400">M</span>`;
        const aliasText = Array.isArray(p.aliases) && p.aliases.length
          ? `<span class="text-[10px] text-slate-500 truncate max-w-[220px]" title="Aliases: ${esc(p.aliases.join(', '))}">Aliases: ${esc(p.aliases.join(', '))}</span>`
          : '';

        return `
          <div class="rounded-xl border border-slate-800 bg-slate-950/65 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <div class="flex flex-col gap-0.5 shrink-0">
                <button type="button" data-sf-move-up="${idx}" ${idx === 0 ? 'disabled' : ''} class="w-5 h-4 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-[9px] text-slate-300 leading-none">▲</button>
                <button type="button" data-sf-move-dn="${idx}" ${idx === staffDraftList.length - 1 ? 'disabled' : ''} class="w-5 h-4 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-[9px] text-slate-300 leading-none">▼</button>
              </div>
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="font-bold text-slate-100 text-xs">${esc(p.name)}</span>
                  <span class="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-[10px] font-bold text-sky-300">${esc(p.turno)}${hrs ? ` • ${esc(hrs)}` : ''}</span>
                  ${teamBadge}
                  ${genderBadge}
                  ${offBadges}
                </div>
                ${aliasText ? `<div class="mt-0.5 flex items-center gap-2">${aliasText}</div>` : ''}
              </div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              ${isConfirming ? `
                <span class="text-[10px] text-rose-300 font-semibold">Remover?</span>
                <button type="button" data-sf-confirm-del="${esc(p.id)}" class="px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-[10px] font-bold text-white">Sim</button>
                <button type="button" data-sf-cancel-del="1" class="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-slate-300">Não</button>
              ` : `
                <button type="button" data-sf-edit="${esc(p.id)}" class="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-slate-200 transition">Editar</button>
                <button type="button" data-sf-ask-del="${esc(p.id)}" class="px-2 py-1 rounded-md bg-rose-950/60 hover:bg-rose-900/70 border border-rose-800/60 text-[11px] font-semibold text-rose-200 transition">Excluir</button>
              `}
            </div>
          </div>
        `;
      }).join('');
    };

    const closeStaffModal = () => {
      staffModalEl.classList.add('hidden');
      closeStaffForm();
    };

    manageStaffBtn.addEventListener('click', () => {
      const targetSec = manageableStaffSectors.includes(state.sector)
        ? state.sector
        : manageableStaffSectors[0];
      loadSectorIntoModal(targetSec);
      staffModalEl.classList.remove('hidden');
    });

    staffModalEl.querySelector('#esc-staff-close')?.addEventListener('click', closeStaffModal);
    staffModalEl.querySelector('#esc-staff-cancel')?.addEventListener('click', closeStaffModal);
    staffModalEl.addEventListener('click', (e) => { if (e.target === staffModalEl) closeStaffModal(); });

    staffTabsEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.esc-staff-sec-btn');
      if (!btn || staffModalBusy) return;
      const nextSec = btn.dataset.staffSec;
      if (nextSec && nextSec !== staffModalSector) {
        loadSectorIntoModal(nextSec);
      }
    });

    staffNewBtn.addEventListener('click', () => openStaffForm(null));
    staffModalEl.querySelector('#esc-sf-cancel')?.addEventListener('click', closeStaffForm);

    staffFormEl.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = sfNameEl.value.trim();
      if (!name) return;
      const secCfg = SECTORS[staffModalSector];
      const editId = sfIdEl.value.trim();
      const turno = sfTurnoEl.value.trim() || secCfg?.shifts?.[0] || 'Comercial';
      const gender = sfGenderEl.value === 'F' ? 'F' : 'M';
      const team = secCfg?.hasTeam ? (sfTeamEl.value.trim() || '01') : '';
      const aliases = sfAliasesEl.value.split(/[,\n;]+/).map(s => s.trim()).filter(Boolean);
      const fixedOffDays = sfFixedCbs.filter(cb => cb.checked).map(cb => Number(cb.value)).sort((a, b) => a - b);

      const entry = {
        id: editId || generateNewStaffId(staffModalSector, staffDraftList),
        turno,
        name,
        gender
      };
      if (team) entry.team = team;
      if (aliases.length) entry.aliases = [...new Set(aliases)];
      if (fixedOffDays.length) entry.fixedOffDays = fixedOffDays;

      if (editId) {
        const idx = staffDraftList.findIndex(p => p.id === editId);
        if (idx >= 0) staffDraftList[idx] = entry;
        else staffDraftList.push(entry);
      } else {
        staffDraftList.push(entry);
      }

      staffModalDirty = true;
      closeStaffForm();
      renderStaffModal();
      showStaffFeedback('warn', `<strong>${esc(name)}</strong> ${editId ? 'atualizado' : 'adicionado'} na lista. Clique em <strong>Salvar no Firebase</strong> para aplicar na escala oficial.`);
    });

    staffListEl.addEventListener('click', (e) => {
      const upBtn = e.target.closest('[data-sf-move-up]');
      if (upBtn) {
        const i = Number(upBtn.dataset.sfMoveUp);
        if (i > 0) {
          [staffDraftList[i - 1], staffDraftList[i]] = [staffDraftList[i], staffDraftList[i - 1]];
          staffModalDirty = true;
          renderStaffModal();
        }
        return;
      }
      const dnBtn = e.target.closest('[data-sf-move-dn]');
      if (dnBtn) {
        const i = Number(dnBtn.dataset.sfMoveDn);
        if (i >= 0 && i < staffDraftList.length - 1) {
          [staffDraftList[i], staffDraftList[i + 1]] = [staffDraftList[i + 1], staffDraftList[i]];
          staffModalDirty = true;
          renderStaffModal();
        }
        return;
      }
      const editBtn = e.target.closest('[data-sf-edit]');
      if (editBtn) {
        const p = staffDraftList.find(x => x.id === editBtn.dataset.sfEdit);
        if (p) openStaffForm(p);
        return;
      }
      const askDelBtn = e.target.closest('[data-sf-ask-del]');
      if (askDelBtn) {
        pendingDeleteStaffId = askDelBtn.dataset.sfAskDel;
        renderStaffModal();
        return;
      }
      if (e.target.closest('[data-sf-cancel-del]')) {
        pendingDeleteStaffId = '';
        renderStaffModal();
        return;
      }
      const confirmDelBtn = e.target.closest('[data-sf-confirm-del]');
      if (confirmDelBtn) {
        const delId = confirmDelBtn.dataset.sfConfirmDel;
        const removed = staffDraftList.find(x => x.id === delId);
        staffDraftList = staffDraftList.filter(x => x.id !== delId);
        pendingDeleteStaffId = '';
        staffModalDirty = true;
        renderStaffModal();
        if (removed) {
          showStaffFeedback('warn', `<strong>${esc(removed.name)}</strong> removido da lista. Clique em <strong>Salvar no Firebase</strong> para confirmar.`);
        }
      }
    });

    staffResetAskBtn.addEventListener('click', () => {
      staffResetAskBtn.classList.add('hidden');
      staffResetConfirmEl.classList.remove('hidden');
    });
    staffResetNoBtn.addEventListener('click', () => {
      staffResetConfirmEl.classList.add('hidden');
      staffResetAskBtn.classList.remove('hidden');
    });
    staffResetYesBtn.addEventListener('click', async () => {
      if (staffModalBusy) return;
      staffModalBusy = true;
      staffResetYesBtn.disabled = true;
      try {
        const restored = await resetSectorStaffToDefault(db, staffModalSector, actor);
        logLeaderAction({
          db,
          module: 'escalas',
          action: 'reset_staff',
          summary: `Restaurou lista padrão de colaboradores de ${SECTORS[staffModalSector]?.label || staffModalSector}`,
          target: SECTORS[staffModalSector]?.label || staffModalSector,
          actor
        });
        loadSectorIntoModal(staffModalSector);
        showStaffFeedback('ok', `Lista padrão de <strong>${esc(SECTORS[staffModalSector]?.label || staffModalSector)}</strong> restaurada (${restored.length} colaboradores).`);
        showPortalToast('Lista padrão restaurada!', 'ok');
      } catch (err) {
        showStaffFeedback('err', `Erro ao restaurar padrão: ${esc(err.message || String(err))}`);
      } finally {
        staffModalBusy = false;
        staffResetYesBtn.disabled = false;
      }
    });

    staffSaveBtn.addEventListener('click', async () => {
      if (staffModalBusy) return;
      if (!staffDraftList.length) {
        showStaffFeedback('err', 'Adicione pelo menos 1 colaborador antes de salvar.');
        return;
      }
      staffModalBusy = true;
      staffSaveBtn.disabled = true;
      staffSaveBtn.textContent = 'Salvando...';
      hideStaffFeedback();
      try {
        const saved = await saveSectorStaffToFirestore(db, staffModalSector, staffDraftList, actor);
        logLeaderAction({
          db,
          module: 'escalas',
          action: 'update_staff',
          summary: `Atualizou colaboradores da escala de ${SECTORS[staffModalSector]?.label || staffModalSector} (${saved.length} pessoas)`,
          details: saved.map(p => `${p.name} (${p.turno})`).join(', ').slice(0, 750),
          target: SECTORS[staffModalSector]?.label || staffModalSector,
          actor
        });
        staffDraftList = saved.map(p => ({ ...p }));
        staffModalDirty = false;
        renderStaffModal();
        showStaffFeedback('ok', `<strong>Salvo no Firebase!</strong> A escala de <strong>${esc(SECTORS[staffModalSector]?.label || staffModalSector)}</strong> já foi atualizada em tempo real para toda a equipe.`);
        showPortalToast('Colaboradores atualizados na escala!', 'ok');
      } catch (err) {
        showStaffFeedback('err', `Erro ao salvar no Firebase: ${esc(err.message || String(err))}`);
      } finally {
        staffModalBusy = false;
        staffSaveBtn.disabled = false;
        staffSaveBtn.textContent = 'Salvar no Firebase';
      }
    });
  }

  unsubStaffChanges = subscribeStaffChanges((changedSector) => {
    const mCfg = getMonthCfg();
    if (state.sector === changedSector) {
      state.grid = applyFixedStaffDefaults(state.grid, changedSector, mCfg);
      if (state.draftGrid) {
        state.draftGrid = applyFixedStaffDefaults(state.draftGrid, changedSector, mCfg);
      }
      render();
      renderSeuDiaHero();
    } else if (state.sector === GENERAL_OFF_SECTOR_KEY && GENERAL_OFF_SECTORS.includes(changedSector)) {
      if (state.generalGrids?.[changedSector]) {
        state.generalGrids[changedSector] = applyFixedStaffDefaults(state.generalGrids[changedSector], changedSector, mCfg);
      }
      render();
      renderSeuDiaHero();
    } else {
      renderSeuDiaHero();
    }
    if (staffModalEl && !staffModalEl.classList.contains('hidden') && changedSector === staffModalSector && !staffModalDirty) {
      staffDraftList = (SECTORS[changedSector]?.staff || []).map(p => ({ ...p }));
      const countEl = staffModalEl.querySelector('#esc-staff-list-count');
      if (countEl) countEl.textContent = `${SECTORS[changedSector]?.label || changedSector}: ${staffDraftList.length} colaborador(es)`;
    }
  });

  openDayBtn.addEventListener('click', () => openDayModal(state.selectedDayKey));
  container.querySelector('#esc-modal-close').addEventListener('click', () => modalEl.classList.add('hidden'));
  modalEl.addEventListener('click', (e) => { if (e.target === modalEl) modalEl.classList.add('hidden'); });
  modalBodyEl.addEventListener('click', (e) => {
    if (e.target.closest('.esc-open-special-tab-btn')) {
      modalEl.classList.add('hidden');
      document.querySelector('.subtab-btn[data-subtab="especiais"]')?.click();
    }
  });

  clockCheckTimer = setInterval(() => {
    clockTickCount++;
    if (isLeader && state.editSession?.active) {
      renderCollabBar();
    } else if (!isLeader && lastOpBlockedState !== isOperatorBlocked()) {
      render();
    } else if (clockTickCount % 4 === 0) {
      renderSeuDiaHero();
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
    stopGeneralSubscriptions();
    stopSpecialSubscriptions();
    if (typeof unsubMonths === 'function') { unsubMonths(); unsubMonths = null; }
    if (typeof unsubMyHeroGrid === 'function') { unsubMyHeroGrid(); unsubMyHeroGrid = null; }
    if (typeof unsubStaffChanges === 'function') { unsubStaffChanges(); unsubStaffChanges = null; }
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
  subscribeSpecialSchedules();
  subscribeMyHeroGrid();
  subscribeCurrentSchedule();
}
