import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
  deleteDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { esc, toISO, dayBR, fmtDateTimeBR } from "./shared/utils.js";
import { logLeaderAction } from "./shared/audit-log.js";

const DEFAULT_LEADERS = [
  'Micael Alexander',
  'Leonardo Sarmento',
  'Wilkem Duarte',
  'Lucas Gabriel',
  'Supervisão',
  'Toda a Liderança'
];

const PRIORITY_META = {
  alta: { lbl: 'Alta', weight: 0, cls: 'bg-rose-500/20 text-rose-300 border-rose-500/45' },
  normal: { lbl: 'Normal', weight: 1, cls: 'bg-sky-500/15 text-sky-300 border-sky-500/35' },
  baixa: { lbl: 'Baixa', weight: 2, cls: 'bg-slate-800 text-slate-300 border-slate-700' }
};

const STATUS_META = {
  pendente: { lbl: 'Pendente', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
  em_andamento: { lbl: 'Em andamento', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/40' },
  concluido: { lbl: 'Concluída', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' }
};

function isOverdue(ymd, status) {
  if (!ymd || status === 'concluido') return false;
  return String(ymd) < toISO(new Date());
}

function getPriorityKey(val) {
  const k = String(val || 'normal').trim().toLowerCase();
  return PRIORITY_META[k] ? k : 'normal';
}

function getStatusKey(val) {
  const k = String(val || 'pendente').trim().toLowerCase();
  return STATUS_META[k] ? k : 'pendente';
}

let activeStopper = null;

export function stopReuniaoSemanal() {
  if (typeof activeStopper === 'function') {
    activeStopper();
    activeStopper = null;
  }
}

export function initReuniaoSemanal({
  db,
  container,
  isLeader = false,
  userUid = '',
  userRole = '',
  userName = '',
  userEmail = ''
}) {
  if (!container) return;
  stopReuniaoSemanal();

  if (!isLeader) {
    container.innerHTML = `
      <div class="rounded-xl border border-rose-800 bg-rose-950/40 p-6 text-center text-xs text-rose-200">
        Acesso restrito à liderança.
      </div>`;
    return;
  }

  const myName = String(userName || userEmail || 'Líder').trim();
  const actor = { uid: userUid, name: myName, email: userEmail, role: userRole };
  let unsub = null;

  const state = {
    items: [],
    viewMode: 'mural', // 'mural' | 'kanban'
    filterStatus: 'todos',
    filterOwner: 'todos',
    filterPriority: 'todas',
    editingTaskId: null
  };

  container.innerHTML = `
    <div id="rs-root" class="space-y-4 w-full max-w-full">
      <!-- Cabeçalho -->
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div class="flex items-center gap-2">
            <span class="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
              Exclusivo Liderança
            </span>
            <span class="text-xs text-slate-400">Mural de Pautas e Ações</span>
          </div>
          <h2 class="text-base sm:text-lg font-extrabold text-white mt-1">
            Reunião Semanal
          </h2>
        </div>

        <div class="flex flex-wrap items-center gap-2 text-xs">
          <!-- Alternador Mural / Kanban -->
          <div class="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5">
            <button id="rs-view-mural" type="button" class="px-3 py-1 rounded-md text-xs font-bold transition">Mural</button>
            <button id="rs-view-kanban" type="button" class="px-3 py-1 rounded-md text-xs font-bold transition">Kanban</button>
          </div>

          <select id="rs-filter-owner" class="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200">
            <option value="todos">Todos os responsáveis</option>
          </select>

          <select id="rs-filter-priority" class="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200">
            <option value="todas">Todas as prioridades</option>
            <option value="alta">Prioridade Alta</option>
            <option value="normal">Prioridade Normal</option>
            <option value="baixa">Prioridade Baixa</option>
          </select>

          <select id="rs-filter-status" class="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200">
            <option value="todos">Todos os status</option>
            <option value="pendente">Pendentes</option>
            <option value="em_andamento">Em andamento</option>
            <option value="concluido">Concluídos / Discutidos</option>
          </select>
        </div>
      </div>

      <div id="rs-feedback" class="hidden rounded-lg px-3 py-2 text-xs border"></div>

      <!-- MODO MURAL (2 Colunas: Pauta + Tarefas) -->
      <div id="rs-mural-view" class="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <!-- COLUNA 1: TÓPICOS DA REUNIÃO -->
        <section class="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden shadow-xl flex flex-col">
          <div class="px-4 py-3 bg-slate-800/80 border-b border-slate-800 flex items-center justify-between">
            <div>
              <h3 class="text-xs font-extrabold uppercase tracking-wider text-sky-300">
                Pauta / Tópicos para Falar na Reunião
              </h3>
              <p class="text-[11px] text-slate-400">Assuntos, alinhamentos e pontos de decisão</p>
            </div>
            <span id="rs-count-topics" class="px-2 py-0.5 rounded bg-slate-950 border border-slate-700 text-[11px] font-bold text-slate-300">0</span>
          </div>

          <form id="rs-topic-form" class="p-3 border-b border-slate-800 bg-slate-950/40 space-y-2 text-xs">
            <input id="rs-topic-title" type="text" required placeholder="Novo tópico para discutir na reunião..."
              class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 placeholder-slate-500" />
            <div class="flex flex-wrap items-center gap-2">
              <input id="rs-topic-notes" type="text" placeholder="Contexto breve (opcional)..."
                class="flex-1 min-w-[160px] px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 placeholder-slate-500" />
              <select id="rs-topic-priority" class="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200">
                <option value="normal">Normal</option>
                <option value="alta">Alta</option>
              </select>
              <button type="submit" class="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 font-bold text-white transition">
                + Adicionar Tópico
              </button>
            </div>
          </form>

          <div id="rs-topics-list" class="p-3 space-y-2.5"></div>
        </section>

        <!-- COLUNA 2: TAREFAS E RESPONSÁVEIS -->
        <section class="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden shadow-xl flex flex-col">
          <div class="px-4 py-3 bg-slate-800/80 border-b border-slate-800 flex items-center justify-between">
            <div>
              <h3 class="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                Tarefas e Atividades Atribuídas
              </h3>
              <p class="text-[11px] text-slate-400">Defina a tarefa, prioridade, responsável, prazo e andamento</p>
            </div>
            <span id="rs-count-tasks" class="px-2 py-0.5 rounded bg-slate-950 border border-slate-700 text-[11px] font-bold text-slate-300">0</span>
          </div>

          <div id="rs-task-form-slot"></div>
          <div id="rs-tasks-list" class="p-3 space-y-2.5"></div>
        </section>
      </div>

      <!-- MODO KANBAN (3 Colunas de Tarefas com Drag & Drop) -->
      <div id="rs-kanban-view" class="hidden space-y-4">
        <div class="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
          <div class="px-4 py-2.5 bg-slate-800/80 border-b border-slate-800 flex items-center justify-between">
            <span class="text-xs font-extrabold uppercase tracking-wider text-emerald-300">Nova Tarefa</span>
            <span class="text-[11px] text-slate-400">Arraste os cartões entre as colunas ou use os botões de status</span>
          </div>
          <div id="rs-kanban-form-slot"></div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          <div data-kanban-col="pendente" class="rs-kanban-col rounded-xl border border-amber-500/30 bg-slate-900 overflow-hidden min-h-[260px] transition">
            <div class="px-3.5 py-2.5 bg-amber-950/35 border-b border-amber-500/25 flex items-center justify-between">
              <span class="text-xs font-extrabold uppercase tracking-wider text-amber-300">Pendente</span>
              <span id="rs-kb-cnt-pendente" class="px-2 py-0.5 rounded bg-slate-950 border border-amber-500/30 text-[11px] font-bold text-amber-200">0</span>
            </div>
            <div id="rs-kb-list-pendente" class="p-3 space-y-2.5"></div>
          </div>

          <div data-kanban-col="em_andamento" class="rs-kanban-col rounded-xl border border-sky-500/30 bg-slate-900 overflow-hidden min-h-[260px] transition">
            <div class="px-3.5 py-2.5 bg-sky-950/35 border-b border-sky-500/25 flex items-center justify-between">
              <span class="text-xs font-extrabold uppercase tracking-wider text-sky-300">Em andamento</span>
              <span id="rs-kb-cnt-em_andamento" class="px-2 py-0.5 rounded bg-slate-950 border border-sky-500/30 text-[11px] font-bold text-sky-200">0</span>
            </div>
            <div id="rs-kb-list-em_andamento" class="p-3 space-y-2.5"></div>
          </div>

          <div data-kanban-col="concluido" class="rs-kanban-col rounded-xl border border-emerald-500/30 bg-slate-900 overflow-hidden min-h-[260px] transition">
            <div class="px-3.5 py-2.5 bg-emerald-950/35 border-b border-emerald-500/25 flex items-center justify-between">
              <span class="text-xs font-extrabold uppercase tracking-wider text-emerald-300">Concluída</span>
              <span id="rs-kb-cnt-concluido" class="px-2 py-0.5 rounded bg-slate-950 border border-emerald-500/30 text-[11px] font-bold text-emerald-200">0</span>
            </div>
            <div id="rs-kb-list-concluido" class="p-3 space-y-2.5"></div>
          </div>
        </div>
      </div>
    </div>
  `;

  const rootEl = container.querySelector('#rs-root');

  // Formulário único de criação de tarefas (movido entre Mural e Kanban sem perder estado)
  const taskFormEl = document.createElement('form');
  taskFormEl.id = 'rs-task-form';
  taskFormEl.className = 'p-3 border-b border-slate-800 bg-slate-950/40 space-y-2 text-xs';
  taskFormEl.innerHTML = `
    <input id="rs-task-title" type="text" required placeholder="Título da tarefa a ser realizada..."
      class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 placeholder-slate-500" />
    <textarea id="rs-task-desc" rows="2" placeholder="Descrição / andamento inicial da tarefa (opcional)..."
      class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 placeholder-slate-500 resize-y"></textarea>
    <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2 items-end">
      <div>
        <label for="rs-task-owner" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Responsável</label>
        <select id="rs-task-owner" class="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200">
          ${DEFAULT_LEADERS.map(l => `<option value="${esc(l)}">${esc(l)}</option>`).join('')}
          <option value="__outro__">Outro (digitar)...</option>
        </select>
      </div>
      <div>
        <label for="rs-task-priority" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Prioridade</label>
        <select id="rs-task-priority" class="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200">
          <option value="baixa">Baixa</option>
          <option value="normal" selected>Normal</option>
          <option value="alta">Alta</option>
        </select>
      </div>
      <div>
        <label for="rs-task-due" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Prazo para finalizar</label>
        <input id="rs-task-due" type="date"
          class="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200" />
      </div>
      <button type="submit" class="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 font-bold text-white transition">
        + Criar Tarefa
      </button>
    </div>
    <input id="rs-task-owner-custom" type="text" placeholder="Digite o nome do responsável..."
      class="hidden w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-sky-500/60 text-slate-100 placeholder-slate-500" />
  `;

  const muralFormSlot = rootEl.querySelector('#rs-task-form-slot');
  const kanbanFormSlot = rootEl.querySelector('#rs-kanban-form-slot');
  muralFormSlot.appendChild(taskFormEl);

  const feedbackEl = rootEl.querySelector('#rs-feedback');
  const viewMuralBtn = rootEl.querySelector('#rs-view-mural');
  const viewKanbanBtn = rootEl.querySelector('#rs-view-kanban');
  const muralViewEl = rootEl.querySelector('#rs-mural-view');
  const kanbanViewEl = rootEl.querySelector('#rs-kanban-view');
  const filterOwnerEl = rootEl.querySelector('#rs-filter-owner');
  const filterPriorityEl = rootEl.querySelector('#rs-filter-priority');
  const filterStatusEl = rootEl.querySelector('#rs-filter-status');
  const topicsListEl = rootEl.querySelector('#rs-topics-list');
  const tasksListEl = rootEl.querySelector('#rs-tasks-list');
  const countTopicsEl = rootEl.querySelector('#rs-count-topics');
  const countTasksEl = rootEl.querySelector('#rs-count-tasks');
  const ownerSelectEl = taskFormEl.querySelector('#rs-task-owner');
  const ownerCustomEl = taskFormEl.querySelector('#rs-task-owner-custom');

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

  function refreshOwnerFilterOptions() {
    const owners = new Set(DEFAULT_LEADERS);
    state.items.forEach(it => {
      if (it.owner) owners.add(it.owner);
    });
    const current = state.filterOwner;
    filterOwnerEl.innerHTML = `<option value="todos">Todos os responsáveis</option>` +
      [...owners].map(o => `<option value="${esc(o)}">${esc(o)}</option>`).join('');
    filterOwnerEl.value = owners.has(current) ? current : 'todos';
    state.filterOwner = filterOwnerEl.value;
  }

  function renderTaskCard(tk, isKanban) {
    const statusKey = getStatusKey(tk.status);
    const isDone = statusKey === 'concluido';
    const st = STATUS_META[statusKey];
    const prioKey = getPriorityKey(tk.priority);
    const prio = PRIORITY_META[prioKey];
    const late = isOverdue(tk.dueDate, statusKey);
    const isEditing = state.editingTaskId === tk.id;

    const dueBadge = tk.dueDate
      ? `<span class="px-2 py-0.5 rounded border font-bold ${
          late
            ? 'bg-rose-500/20 border-rose-500/50 text-rose-300'
            : 'bg-slate-800 border-slate-700 text-amber-200'
        }">📅 ${esc(dayBR(tk.dueDate))}${late ? ' (Atrasada)' : ''}</span>`
      : '<span class="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-500">Sem prazo</span>';

    const descBlock = (tk.description && !isEditing)
      ? `<div class="rounded-lg bg-slate-900/90 border border-slate-800 p-2.5 space-y-1">
          <div class="text-[10px] font-bold uppercase tracking-wide text-sky-300 leading-none">Andamento / Descrição:</div>
          <p class="text-[11px] text-slate-300 leading-relaxed whitespace-pre-wrap break-words">${esc(tk.description)}</p>
        </div>`
      : '';

    const editBlock = isEditing
      ? `<div class="rounded-lg bg-slate-900 border border-sky-500/40 p-2.5 space-y-2 text-xs mt-1">
          <div>
            <label class="block text-[10px] font-bold uppercase text-sky-300 mb-1">Andamento / Descrição</label>
            <textarea id="rs-edit-desc-${esc(tk.id)}" rows="3" placeholder="Informe o andamento atual desta tarefa..."
              class="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 text-xs resize-y">${esc(tk.description || '')}</textarea>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Prioridade</label>
              <select id="rs-edit-prio-${esc(tk.id)}" class="w-full px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 text-xs">
                <option value="baixa" ${prioKey === 'baixa' ? 'selected' : ''}>Baixa</option>
                <option value="normal" ${prioKey === 'normal' ? 'selected' : ''}>Normal</option>
                <option value="alta" ${prioKey === 'alta' ? 'selected' : ''}>Alta</option>
              </select>
            </div>
            <div>
              <label class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Prazo para finalizar</label>
              <input id="rs-edit-due-${esc(tk.id)}" type="date" value="${esc(tk.dueDate || '')}"
                class="w-full px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 text-xs" />
            </div>
          </div>
          <div class="flex items-center justify-end gap-1.5">
            <button type="button" class="rs-cancel-edit px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-300 font-semibold">
              Cancelar
            </button>
            <button type="button" data-save-edit="${esc(tk.id)}" class="rs-save-edit px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[11px] text-white font-bold">
              Salvar
            </button>
          </div>
        </div>`
      : '';

    const dragAttrs = isKanban && !isEditing ? `draggable="true" data-drag-id="${esc(tk.id)}"` : '';
    const dragCursor = isKanban && !isEditing ? 'cursor-grab active:cursor-grabbing' : '';

    return `
      <div ${dragAttrs} class="rs-task-card ${dragCursor} rounded-xl border ${isDone ? 'border-slate-800 bg-slate-950/40 opacity-70' : (late ? 'border-rose-500/45 bg-slate-950/85' : 'border-slate-700/80 bg-slate-950/80')} p-3 space-y-2">
        <div class="flex items-start justify-between gap-2">
          <div class="space-y-1.5 min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="px-1.5 py-0.5 rounded border text-[10px] font-bold ${prio.cls}">${prio.lbl}</span>
              <p class="text-xs font-bold ${isDone ? 'line-through text-slate-400' : 'text-white'}">${esc(tk.title)}</p>
            </div>
            <div class="flex flex-wrap items-center gap-1.5 text-[10px]">
              <span class="px-2 py-0.5 rounded bg-blue-600/20 border border-blue-500/40 text-blue-200 font-bold">
                👤 ${esc(tk.owner || 'Sem responsável')}
              </span>
              ${dueBadge}
              ${!isKanban ? `<span class="px-2 py-0.5 rounded border font-bold ${st.cls}">${st.lbl}</span>` : ''}
            </div>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <button type="button" data-edit-task="${esc(tk.id)}"
              class="rs-edit-task px-2 py-1 rounded-lg bg-sky-600/20 hover:bg-sky-600 border border-sky-500/40 text-[10px] font-bold text-sky-300 hover:text-white transition"
              title="Informar andamento, prioridade ou prazo">
              ${isEditing ? 'Fechar' : 'Andamento'}
            </button>
            <button type="button" data-cycle-task="${esc(tk.id)}" data-cur-status="${esc(statusKey)}"
              class="rs-cycle-task px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] font-bold text-slate-200 transition"
              title="Avançar status da tarefa">
              ${statusKey === 'pendente' ? 'Iniciar ▶' : (statusKey === 'em_andamento' ? 'Concluir ✓' : 'Reabrir')}
            </button>
            <button type="button" data-del-id="${esc(tk.id)}" title="Excluir"
              class="rs-del-btn px-2 py-1 rounded-lg bg-rose-950/60 hover:bg-rose-700 text-rose-300 hover:text-white text-[10px] font-bold transition">
              ✕
            </button>
          </div>
        </div>
        ${descBlock}
        ${editBlock}
        <p class="text-[10px] text-slate-500">
          Criada por ${esc(tk.createdBy)} • ${esc(fmtDateTimeBR(tk.createdAt) || '—')}
          ${tk.updatedBy && tk.updatedAt ? ` • Atualizada por ${esc(tk.updatedBy)} (${esc(fmtDateTimeBR(tk.updatedAt) || '—')})` : ''}
        </p>
      </div>`;
  }

  function render() {
    refreshOwnerFilterOptions();

    const isKanban = state.viewMode === 'kanban';
    viewMuralBtn.className = !isKanban
      ? 'px-3 py-1 rounded-md text-xs font-bold bg-blue-600 text-white transition'
      : 'px-3 py-1 rounded-md text-xs font-bold text-slate-400 hover:text-white transition';
    viewKanbanBtn.className = isKanban
      ? 'px-3 py-1 rounded-md text-xs font-bold bg-blue-600 text-white transition'
      : 'px-3 py-1 rounded-md text-xs font-bold text-slate-400 hover:text-white transition';

    muralViewEl.classList.toggle('hidden', isKanban);
    kanbanViewEl.classList.toggle('hidden', !isKanban);
    filterStatusEl.classList.toggle('hidden', isKanban);

    if (isKanban && taskFormEl.parentElement !== kanbanFormSlot) {
      kanbanFormSlot.appendChild(taskFormEl);
    } else if (!isKanban && taskFormEl.parentElement !== muralFormSlot) {
      muralFormSlot.appendChild(taskFormEl);
    }

    const toEpochMs = (v) => {
      if (!v) return 0;
      if (typeof v?.toMillis === 'function') return v.toMillis();
      if (typeof v?.toDate === 'function') return v.toDate().getTime() || 0;
      const t = Date.parse(v);
      return Number.isNaN(t) ? 0 : t;
    };

    const sortByDonePrioDate = (a, b) => {
      const doneA = getStatusKey(a.status) === 'concluido' ? 1 : 0;
      const doneB = getStatusKey(b.status) === 'concluido' ? 1 : 0;
      if (doneA !== doneB) return doneA - doneB;
      const wA = PRIORITY_META[getPriorityKey(a.priority)].weight;
      const wB = PRIORITY_META[getPriorityKey(b.priority)].weight;
      if (wA !== wB) return wA - wB;
      return toEpochMs(b.createdAt) - toEpochMs(a.createdAt);
    };

    const topics = state.items.filter(i => {
      if (i.type !== 'topico') return false;
      if (state.filterStatus !== 'todos' && getStatusKey(i.status) !== state.filterStatus) return false;
      if (state.filterPriority !== 'todas' && getPriorityKey(i.priority) !== state.filterPriority) return false;
      return true;
    }).sort(sortByDonePrioDate);

    const baseTasks = state.items.filter(i => {
      if (i.type !== 'tarefa') return false;
      if (state.filterOwner !== 'todos' && i.owner !== state.filterOwner) return false;
      if (state.filterPriority !== 'todas' && getPriorityKey(i.priority) !== state.filterPriority) return false;
      return true;
    }).sort(sortByDonePrioDate);

    if (!isKanban) {
      const muralTasks = baseTasks.filter(i => state.filterStatus === 'todos' || getStatusKey(i.status) === state.filterStatus);
      countTopicsEl.textContent = `${topics.length}`;
      countTasksEl.textContent = `${muralTasks.length}`;

      topicsListEl.innerHTML = topics.length ? topics.map(t => {
        const isDone = getStatusKey(t.status) === 'concluido';
        const prioBadge = t.priority === 'alta'
          ? '<span class="px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-[10px] font-bold text-rose-300">Alta</span>'
          : '';
        return `
          <div class="rounded-xl border ${isDone ? 'border-slate-800 bg-slate-950/40 opacity-65' : 'border-slate-700/80 bg-slate-950/80'} p-3 space-y-2">
            <div class="flex items-start justify-between gap-2">
              <div class="space-y-1 min-w-0">
                <div class="flex flex-wrap items-center gap-1.5">
                  ${prioBadge}
                  <p class="text-xs font-bold ${isDone ? 'line-through text-slate-400' : 'text-white'}">${esc(t.title)}</p>
                </div>
                ${t.notes ? `<p class="text-[11px] text-slate-400">${esc(t.notes)}</p>` : ''}
                <p class="text-[10px] text-slate-500">Por ${esc(t.createdBy)} • ${esc(fmtDateTimeBR(t.createdAt) || '—')}</p>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button type="button" data-toggle-topic="${esc(t.id)}"
                  class="rs-toggle-topic px-2 py-1 rounded-lg text-[10px] font-bold border transition ${
                    isDone
                      ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                      : 'bg-sky-600/20 border-sky-500/40 text-sky-300 hover:bg-sky-600 hover:text-white'
                  }">
                  ${isDone ? 'Reabrir' : 'Discutido ✓'}
                </button>
                <button type="button" data-del-id="${esc(t.id)}" title="Excluir"
                  class="rs-del-btn px-2 py-1 rounded-lg bg-rose-950/60 hover:bg-rose-700 text-rose-300 hover:text-white text-[10px] font-bold transition">
                  ✕
                </button>
              </div>
            </div>
          </div>`;
      }).join('') : '<p class="text-center text-xs text-slate-500 py-6">Nenhum tópico cadastrado para este filtro.</p>';

      tasksListEl.innerHTML = muralTasks.length
        ? muralTasks.map(tk => renderTaskCard(tk, false)).join('')
        : '<p class="text-center text-xs text-slate-500 py-6">Nenhuma tarefa cadastrada para este filtro.</p>';
    } else {
      ['pendente', 'em_andamento', 'concluido'].forEach(stKey => {
        const colTasks = baseTasks.filter(t => getStatusKey(t.status) === stKey);
        const cntEl = rootEl.querySelector(`#rs-kb-cnt-${stKey}`);
        const listEl = rootEl.querySelector(`#rs-kb-list-${stKey}`);
        if (cntEl) cntEl.textContent = `${colTasks.length}`;
        if (listEl) {
          listEl.innerHTML = colTasks.length
            ? colTasks.map(tk => renderTaskCard(tk, true)).join('')
            : '<p class="text-center text-[11px] text-slate-500 py-6 italic">Arraste uma tarefa para cá</p>';
        }
      });
    }
  }

  viewMuralBtn.addEventListener('click', () => { state.viewMode = 'mural'; render(); });
  viewKanbanBtn.addEventListener('click', () => { state.viewMode = 'kanban'; render(); });

  ownerSelectEl.addEventListener('change', () => {
    const isCustom = ownerSelectEl.value === '__outro__';
    ownerCustomEl.classList.toggle('hidden', !isCustom);
    if (isCustom) ownerCustomEl.focus();
  });

  filterOwnerEl.addEventListener('change', (e) => { state.filterOwner = e.target.value; render(); });
  filterPriorityEl.addEventListener('change', (e) => { state.filterPriority = e.target.value; render(); });
  filterStatusEl.addEventListener('change', (e) => { state.filterStatus = e.target.value; render(); });

  // Drag & Drop no Kanban (vinculado a rootEl para evitar vazamento no container persistente)
  rootEl.addEventListener('dragstart', (e) => {
    const card = e.target.closest('.rs-task-card[data-drag-id]');
    if (!card) return;
    e.dataTransfer.setData('text/plain', card.dataset.dragId);
    e.dataTransfer.effectAllowed = 'move';
    card.classList.add('opacity-50');
  });

  rootEl.addEventListener('dragend', (e) => {
    const card = e.target.closest('.rs-task-card[data-drag-id]');
    if (card) card.classList.remove('opacity-50');
    rootEl.querySelectorAll('.rs-kanban-col').forEach(c => c.classList.remove('ring-2', 'ring-sky-400'));
  });

  rootEl.querySelectorAll('.rs-kanban-col').forEach(col => {
    col.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      col.classList.add('ring-2', 'ring-sky-400');
    });
    col.addEventListener('dragleave', (e) => {
      if (!col.contains(e.relatedTarget)) {
        col.classList.remove('ring-2', 'ring-sky-400');
      }
    });
    col.addEventListener('drop', async (e) => {
      e.preventDefault();
      col.classList.remove('ring-2', 'ring-sky-400');
      const id = e.dataTransfer.getData('text/plain');
      const nextStatus = col.dataset.kanbanCol;
      if (!id || !nextStatus) return;
      const item = state.items.find(x => x.id === id);
      const prevStatus = item ? getStatusKey(item.status) : '';
      if (!item || item.type !== 'tarefa' || prevStatus === nextStatus) return;
      try {
        await updateDoc(doc(db, 'reuniao_semanal', id), {
          status: nextStatus,
          updatedBy: myName,
          updatedAt: new Date().toISOString()
        });
        logLeaderAction({
          db,
          module: 'reuniao',
          action: 'status',
          summary: `Moveu tarefa "${item.title}" para ${STATUS_META[nextStatus]?.lbl || nextStatus}`,
          target: item.owner ? `Responsável: ${item.owner}` : 'Kanban',
          details: `${STATUS_META[prevStatus]?.lbl || prevStatus} → ${STATUS_META[nextStatus]?.lbl || nextStatus}`,
          actor
        });
      } catch (err) {
        showFeedback('err', `Erro ao mover tarefa: ${err.message}`);
      }
    });
  });

  let savingTopic = false;
  rootEl.querySelector('#rs-topic-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (savingTopic) return;
    const form = e.currentTarget;
    const submitBtn = form.querySelector('button[type="submit"]');
    const titleEl = rootEl.querySelector('#rs-topic-title');
    const notesEl = rootEl.querySelector('#rs-topic-notes');
    const prioEl = rootEl.querySelector('#rs-topic-priority');
    const title = titleEl.value.trim();
    if (!title) return;

    savingTopic = true;
    if (submitBtn) submitBtn.disabled = true;
    const id = `top_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const notes = notesEl.value.trim();
    const priority = prioEl.value;
    try {
      await setDoc(doc(db, 'reuniao_semanal', id), {
        id,
        type: 'topico',
        title,
        notes,
        priority,
        status: 'pendente',
        createdBy: myName,
        createdAt: new Date().toISOString()
      });
      logLeaderAction({
        db,
        module: 'reuniao',
        action: 'create',
        summary: `Adicionou tópico de pauta "${title}"`,
        target: `Prioridade: ${PRIORITY_META[getPriorityKey(priority)].lbl}`,
        details: notes,
        actor
      });
      titleEl.value = '';
      notesEl.value = '';
      prioEl.value = 'normal';
      feedbackEl.classList.add('hidden');
    } catch (err) {
      showFeedback('err', `Erro ao salvar tópico: ${err.message}`);
    } finally {
      savingTopic = false;
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  let savingTask = false;
  taskFormEl.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (savingTask) return;
    const submitBtn = taskFormEl.querySelector('button[type="submit"]');
    const titleEl = taskFormEl.querySelector('#rs-task-title');
    const descEl = taskFormEl.querySelector('#rs-task-desc');
    const prioEl = taskFormEl.querySelector('#rs-task-priority');
    const dueEl = taskFormEl.querySelector('#rs-task-due');
    const title = titleEl.value.trim();
    const owner = ownerSelectEl.value === '__outro__' ? ownerCustomEl.value.trim() : ownerSelectEl.value;
    if (!title || !owner) {
      showFeedback('warn', 'Informe o título da tarefa e o responsável.');
      return;
    }

    savingTask = true;
    if (submitBtn) submitBtn.disabled = true;
    const id = `tar_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const description = descEl.value.trim();
    const priority = prioEl.value || 'normal';
    const dueDate = dueEl.value || '';
    try {
      await setDoc(doc(db, 'reuniao_semanal', id), {
        id,
        type: 'tarefa',
        title,
        description,
        priority,
        owner,
        dueDate,
        status: 'pendente',
        createdBy: myName,
        createdAt: new Date().toISOString()
      });
      logLeaderAction({
        db,
        module: 'reuniao',
        action: 'create',
        summary: `Criou tarefa "${title}"`,
        target: `Responsável: ${owner}${dueDate ? ` • Prazo: ${dayBR(dueDate)}` : ''}`,
        details: `Prioridade: ${PRIORITY_META[getPriorityKey(priority)].lbl}${description ? ` • ${description}` : ''}`,
        actor
      });
      titleEl.value = '';
      descEl.value = '';
      prioEl.value = 'normal';
      dueEl.value = '';
      ownerCustomEl.value = '';
      ownerSelectEl.value = DEFAULT_LEADERS[0];
      ownerCustomEl.classList.add('hidden');
      feedbackEl.classList.add('hidden');
    } catch (err) {
      showFeedback('err', `Erro ao salvar tarefa: ${err.message}`);
    } finally {
      savingTask = false;
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  rootEl.addEventListener('click', async (e) => {
    const editBtn = e.target.closest('.rs-edit-task');
    if (editBtn) {
      const id = editBtn.dataset.editTask;
      state.editingTaskId = state.editingTaskId === id ? null : id;
      render();
      return;
    }

    if (e.target.closest('.rs-cancel-edit')) {
      state.editingTaskId = null;
      render();
      return;
    }

    const saveEditBtn = e.target.closest('.rs-save-edit');
    if (saveEditBtn) {
      const id = saveEditBtn.dataset.saveEdit;
      const item = state.items.find(x => x.id === id);
      const descVal = document.getElementById(`rs-edit-desc-${id}`)?.value.trim() || '';
      const prioVal = document.getElementById(`rs-edit-prio-${id}`)?.value || 'normal';
      const dueVal = document.getElementById(`rs-edit-due-${id}`)?.value || '';
      try {
        await updateDoc(doc(db, 'reuniao_semanal', id), {
          description: descVal,
          priority: prioVal,
          dueDate: dueVal,
          updatedBy: myName,
          updatedAt: new Date().toISOString()
        });
        logLeaderAction({
          db,
          module: 'reuniao',
          action: 'update',
          summary: `Editou tarefa "${item?.title || id}"`,
          target: item?.owner ? `Responsável: ${item.owner}` : 'Reunião Semanal',
          details: `Prioridade: ${PRIORITY_META[getPriorityKey(prioVal)].lbl}${dueVal ? ` • Prazo: ${dayBR(dueVal)}` : ''}${descVal ? ` • ${descVal}` : ''}`,
          actor
        });
        state.editingTaskId = null;
        feedbackEl.classList.add('hidden');
        render();
      } catch (err) {
        showFeedback('err', `Erro ao atualizar tarefa: ${err.message}`);
      }
      return;
    }

    const toggleBtn = e.target.closest('.rs-toggle-topic');
    if (toggleBtn) {
      const id = toggleBtn.dataset.toggleTopic;
      const item = state.items.find(x => x.id === id);
      if (!item) return;
      const nextStatus = getStatusKey(item.status) === 'concluido' ? 'pendente' : 'concluido';
      try {
        await updateDoc(doc(db, 'reuniao_semanal', id), {
          status: nextStatus,
          updatedBy: myName,
          updatedAt: new Date().toISOString()
        });
        logLeaderAction({
          db,
          module: 'reuniao',
          action: 'status',
          summary: nextStatus === 'concluido'
            ? `Marcou tópico "${item.title}" como discutido`
            : `Reabriu tópico "${item.title}"`,
          target: 'Pauta da Reunião',
          actor
        });
      } catch (err) {
        showFeedback('err', `Erro ao atualizar tópico: ${err.message}`);
      }
      return;
    }

    const cycleBtn = e.target.closest('.rs-cycle-task');
    if (cycleBtn) {
      const id = cycleBtn.dataset.cycleTask;
      const item = state.items.find(x => x.id === id);
      const cur = getStatusKey(item ? item.status : cycleBtn.dataset.curStatus);
      const next = cur === 'pendente' ? 'em_andamento' : (cur === 'em_andamento' ? 'concluido' : 'pendente');
      try {
        await updateDoc(doc(db, 'reuniao_semanal', id), {
          status: next,
          updatedBy: myName,
          updatedAt: new Date().toISOString()
        });
        logLeaderAction({
          db,
          module: 'reuniao',
          action: 'status',
          summary: `Alterou status da tarefa "${item?.title || id}" para ${STATUS_META[next]?.lbl || next}`,
          target: item?.owner ? `Responsável: ${item.owner}` : 'Plano de Ação',
          details: `${STATUS_META[cur]?.lbl || cur} → ${STATUS_META[next]?.lbl || next}`,
          actor
        });
      } catch (err) {
        showFeedback('err', `Erro ao atualizar tarefa: ${err.message}`);
      }
      return;
    }

    const delBtn = e.target.closest('.rs-del-btn');
    if (delBtn) {
      const id = delBtn.dataset.delId;
      const item = state.items.find(x => x.id === id);
      if (!window.confirm('Remover este item do mural da Reunião Semanal?')) return;
      try {
        if (state.editingTaskId === id) state.editingTaskId = null;
        await deleteDoc(doc(db, 'reuniao_semanal', id));
        logLeaderAction({
          db,
          module: 'reuniao',
          action: 'delete',
          summary: `Excluiu ${item?.type === 'topico' ? 'tópico' : 'tarefa'} "${item?.title || id}"`,
          target: item?.owner ? `Responsável: ${item.owner}` : 'Reunião Semanal',
          actor
        });
      } catch (err) {
        showFeedback('err', `Erro ao excluir item: ${err.message}`);
      }
    }
  });

  if (db) {
    unsub = onSnapshot(collection(db, 'reuniao_semanal'), (snap) => {
      state.items = snap.docs.map(d => ({ ...(d.data() || {}), id: d.id }));
      // Captura rascunho de edição inline antes de re-renderizar para não congelar o mural nem perder o texto digitado
      let savedDraft = null;
      if (state.editingTaskId && state.items.some(i => i.id === state.editingTaskId)) {
        const eid = state.editingTaskId;
        const descEl = document.getElementById(`rs-edit-desc-${eid}`);
        const prioEl = document.getElementById(`rs-edit-prio-${eid}`);
        const dueEl = document.getElementById(`rs-edit-due-${eid}`);
        const activeId = document.activeElement?.id || '';
        const selStart = typeof document.activeElement?.selectionStart === 'number' ? document.activeElement.selectionStart : null;
        const selEnd = typeof document.activeElement?.selectionEnd === 'number' ? document.activeElement.selectionEnd : null;
        if (descEl || prioEl || dueEl) {
          savedDraft = {
            eid,
            desc: descEl ? descEl.value : null,
            prio: prioEl ? prioEl.value : null,
            due: dueEl ? dueEl.value : null,
            activeId,
            selStart,
            selEnd
          };
        }
      } else {
        state.editingTaskId = null;
      }

      render();

      if (savedDraft) {
        const descEl = document.getElementById(`rs-edit-desc-${savedDraft.eid}`);
        const prioEl = document.getElementById(`rs-edit-prio-${savedDraft.eid}`);
        const dueEl = document.getElementById(`rs-edit-due-${savedDraft.eid}`);
        if (descEl && savedDraft.desc !== null) descEl.value = savedDraft.desc;
        if (prioEl && savedDraft.prio !== null) prioEl.value = savedDraft.prio;
        if (dueEl && savedDraft.due !== null) dueEl.value = savedDraft.due;
        if (savedDraft.activeId) {
          const focusEl = document.getElementById(savedDraft.activeId);
          if (focusEl) {
            focusEl.focus();
            if (savedDraft.selStart !== null && typeof focusEl.setSelectionRange === 'function') {
              try { focusEl.setSelectionRange(savedDraft.selStart, savedDraft.selEnd); } catch (_) {}
            }
          }
        }
      }
    }, (err) => {
      showFeedback('warn', `Sem permissão de leitura em "reuniao_semanal" no Firestore: ${err.message}`);
    });
  } else {
    render();
  }

  activeStopper = () => {
    if (typeof unsub === 'function') { unsub(); unsub = null; }
  };
}
