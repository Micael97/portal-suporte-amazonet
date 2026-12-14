import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
  deleteDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const DEFAULT_LEADERS = [
  'Micael Alexander',
  'Leonardo Sarmento',
  'Lucas Gabriel',
  'Supervisão',
  'Toda a Liderança'
];

const esc = (str) => String(str ?? '').replace(/[&<>"']/g, m => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[m]));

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

function fmtDateOnlyBR(ymd) {
  if (!ymd) return '';
  const parts = String(ymd).split('-');
  if (parts.length !== 3) return ymd;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function isOverdue(ymd, status) {
  if (!ymd || status === 'concluido') return false;
  const today = new Date();
  const todayYmd = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  return String(ymd) < todayYmd;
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
  let unsub = null;

  const state = {
    items: [],
    filterStatus: 'todos',
    filterOwner: 'todos',
    editingTaskId: null
  };

  container.innerHTML = `
    <div class="space-y-4 w-full max-w-full">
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
          <select id="rs-filter-owner" class="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200">
            <option value="todos">Todos os responsáveis</option>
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

      <!-- Mural em 2 Colunas -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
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
              <p class="text-[11px] text-slate-400">Defina a tarefa, o responsável, o prazo e o andamento</p>
            </div>
            <span id="rs-count-tasks" class="px-2 py-0.5 rounded bg-slate-950 border border-slate-700 text-[11px] font-bold text-slate-300">0</span>
          </div>

          <form id="rs-task-form" class="p-3 border-b border-slate-800 bg-slate-950/40 space-y-2 text-xs">
            <input id="rs-task-title" type="text" required placeholder="Título da tarefa a ser realizada..."
              class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 placeholder-slate-500" />
            <textarea id="rs-task-desc" rows="2" placeholder="Descrição / andamento inicial da tarefa (opcional)..."
              class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 placeholder-slate-500 resize-y"></textarea>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
              <div>
                <label for="rs-task-owner" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Responsável</label>
                <select id="rs-task-owner" class="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200">
                  ${DEFAULT_LEADERS.map(l => `<option value="${esc(l)}">${esc(l)}</option>`).join('')}
                  <option value="__outro__">Outro (digitar)...</option>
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
          </form>

          <div id="rs-tasks-list" class="p-3 space-y-2.5"></div>
        </section>
      </div>
    </div>
  `;

  const feedbackEl = container.querySelector('#rs-feedback');
  const filterOwnerEl = container.querySelector('#rs-filter-owner');
  const filterStatusEl = container.querySelector('#rs-filter-status');
  const topicsListEl = container.querySelector('#rs-topics-list');
  const tasksListEl = container.querySelector('#rs-tasks-list');
  const countTopicsEl = container.querySelector('#rs-count-topics');
  const countTasksEl = container.querySelector('#rs-count-tasks');
  const ownerSelectEl = container.querySelector('#rs-task-owner');
  const ownerCustomEl = container.querySelector('#rs-task-owner-custom');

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

  function render() {
    refreshOwnerFilterOptions();

    const matchesFilters = (it) => {
      if (state.filterStatus !== 'todos' && it.status !== state.filterStatus) return false;
      if (state.filterOwner !== 'todos' && it.type === 'tarefa' && it.owner !== state.filterOwner) return false;
      return true;
    };

    const sortItems = (a, b) => {
      const doneA = a.status === 'concluido' ? 1 : 0;
      const doneB = b.status === 'concluido' ? 1 : 0;
      if (doneA !== doneB) return doneA - doneB;
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    };

    const topics = state.items.filter(i => i.type === 'topico' && matchesFilters(i)).sort(sortItems);
    const tasks = state.items.filter(i => i.type === 'tarefa' && matchesFilters(i)).sort(sortItems);

    countTopicsEl.textContent = `${topics.length}`;
    countTasksEl.textContent = `${tasks.length}`;

    topicsListEl.innerHTML = topics.length ? topics.map(t => {
      const isDone = t.status === 'concluido';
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
              <p class="text-[10px] text-slate-500">Por ${esc(t.createdBy)} • ${esc(fmtDateTimeBR(t.createdAt))}</p>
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

    const statusMeta = {
      pendente: { lbl: 'Pendente', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
      em_andamento: { lbl: 'Em andamento', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/40' },
      concluido: { lbl: 'Concluída', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' }
    };

    tasksListEl.innerHTML = tasks.length ? tasks.map(tk => {
      const isDone = tk.status === 'concluido';
      const st = statusMeta[tk.status] || statusMeta.pendente;
      const late = isOverdue(tk.dueDate, tk.status);
      const isEditing = state.editingTaskId === tk.id;

      const dueBadge = tk.dueDate
        ? `<span class="px-2 py-0.5 rounded border font-bold ${
            late
              ? 'bg-rose-500/20 border-rose-500/50 text-rose-300'
              : 'bg-slate-800 border-slate-700 text-amber-200'
          }">📅 Prazo: ${esc(fmtDateOnlyBR(tk.dueDate))}${late ? ' (Atrasada)' : ''}</span>`
        : '<span class="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-500">Sem prazo</span>';

      return `
        <div class="rounded-xl border ${isDone ? 'border-slate-800 bg-slate-950/40 opacity-65' : (late ? 'border-rose-500/45 bg-slate-950/85' : 'border-slate-700/80 bg-slate-950/80')} p-3 space-y-2">
          <div class="flex items-start justify-between gap-2">
            <div class="space-y-1.5 min-w-0 flex-1">
              <p class="text-xs font-bold ${isDone ? 'line-through text-slate-400' : 'text-white'}">${esc(tk.title)}</p>
              <div class="flex flex-wrap items-center gap-1.5 text-[10px]">
                <span class="px-2 py-0.5 rounded bg-blue-600/20 border border-blue-500/40 text-blue-200 font-bold">
                  👤 ${esc(tk.owner || 'Sem responsável')}
                </span>
                ${dueBadge}
                <span class="px-2 py-0.5 rounded border font-bold ${st.cls}">${st.lbl}</span>
              </div>

              ${tk.description && !isEditing ? `
                <div class="rounded-lg bg-slate-900/90 border border-slate-800 px-2.5 py-2 text-[11px] text-slate-300 whitespace-pre-wrap">
                  <span class="text-[10px] font-bold uppercase text-sky-300 block mb-0.5">Andamento / Descrição:</span>
                  ${esc(tk.description)}
                </div>` : ''}

              ${isEditing ? `
                <div class="rounded-lg bg-slate-900 border border-sky-500/40 p-2.5 space-y-2 text-xs mt-1">
                  <div>
                    <label class="block text-[10px] font-bold uppercase text-sky-300 mb-1">Descrição / Andamento</label>
                    <textarea id="rs-edit-desc-${esc(tk.id)}" rows="3" placeholder="Informe o andamento atual desta tarefa..."
                      class="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 text-xs resize-y">${esc(tk.description || '')}</textarea>
                  </div>
                  <div class="flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <label class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Prazo para finalizar</label>
                      <input id="rs-edit-due-${esc(tk.id)}" type="date" value="${esc(tk.dueDate || '')}"
                        class="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 text-xs" />
                    </div>
                    <div class="flex items-center gap-1.5">
                      <button type="button" class="rs-cancel-edit px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-300 font-semibold">
                        Cancelar
                      </button>
                      <button type="button" data-save-edit="${esc(tk.id)}" class="rs-save-edit px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[11px] text-white font-bold">
                        Salvar Andamento
                      </button>
                    </div>
                  </div>
                </div>` : ''}

              <p class="text-[10px] text-slate-500">
                Criada por ${esc(tk.createdBy)} • ${esc(fmtDateTimeBR(tk.createdAt))}
                ${tk.updatedBy && tk.updatedAt ? ` • Atualizada por ${esc(tk.updatedBy)} (${esc(fmtDateTimeBR(tk.updatedAt))})` : ''}
              </p>
            </div>
            <div class="flex flex-col sm:flex-row items-end sm:items-center gap-1 shrink-0">
              <button type="button" data-edit-task="${esc(tk.id)}"
                class="rs-edit-task px-2 py-1 rounded-lg bg-sky-600/20 hover:bg-sky-600 border border-sky-500/40 text-[10px] font-bold text-sky-300 hover:text-white transition"
                title="Informar andamento ou alterar prazo">
                ${isEditing ? 'Fechar' : 'Andamento'}
              </button>
              <button type="button" data-cycle-task="${esc(tk.id)}" data-cur-status="${esc(tk.status)}"
                class="rs-cycle-task px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] font-bold text-slate-200 transition"
                title="Avançar status da tarefa">
                ${tk.status === 'pendente' ? 'Iniciar ▶' : (tk.status === 'em_andamento' ? 'Concluir ✓' : 'Reabrir')}
              </button>
              <button type="button" data-del-id="${esc(tk.id)}" title="Excluir"
                class="rs-del-btn px-2 py-1 rounded-lg bg-rose-950/60 hover:bg-rose-700 text-rose-300 hover:text-white text-[10px] font-bold transition">
                ✕
              </button>
            </div>
          </div>
        </div>`;
    }).join('') : '<p class="text-center text-xs text-slate-500 py-6">Nenhuma tarefa cadastrada para este filtro.</p>';
  }

  ownerSelectEl.addEventListener('change', () => {
    const isCustom = ownerSelectEl.value === '__outro__';
    ownerCustomEl.classList.toggle('hidden', !isCustom);
    if (isCustom) ownerCustomEl.focus();
  });

  filterOwnerEl.addEventListener('change', (e) => { state.filterOwner = e.target.value; render(); });
  filterStatusEl.addEventListener('change', (e) => { state.filterStatus = e.target.value; render(); });

  container.querySelector('#rs-topic-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const titleEl = container.querySelector('#rs-topic-title');
    const notesEl = container.querySelector('#rs-topic-notes');
    const prioEl = container.querySelector('#rs-topic-priority');
    const title = titleEl.value.trim();
    if (!title) return;

    const id = `top_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    try {
      await setDoc(doc(db, 'reuniao_semanal', id), {
        id,
        type: 'topico',
        title,
        notes: notesEl.value.trim(),
        priority: prioEl.value,
        status: 'pendente',
        createdBy: myName,
        createdAt: new Date().toISOString()
      });
      titleEl.value = '';
      notesEl.value = '';
      prioEl.value = 'normal';
      feedbackEl.classList.add('hidden');
    } catch (err) {
      showFeedback('err', `Erro ao salvar tópico: ${err.message}`);
    }
  });

  container.querySelector('#rs-task-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const titleEl = container.querySelector('#rs-task-title');
    const descEl = container.querySelector('#rs-task-desc');
    const dueEl = container.querySelector('#rs-task-due');
    const title = titleEl.value.trim();
    const owner = ownerSelectEl.value === '__outro__' ? ownerCustomEl.value.trim() : ownerSelectEl.value;
    if (!title || !owner) {
      showFeedback('warn', 'Informe o título da tarefa e o responsável.');
      return;
    }

    const id = `tar_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    try {
      await setDoc(doc(db, 'reuniao_semanal', id), {
        id,
        type: 'tarefa',
        title,
        description: descEl.value.trim(),
        owner,
        dueDate: dueEl.value || '',
        status: 'pendente',
        createdBy: myName,
        createdAt: new Date().toISOString()
      });
      titleEl.value = '';
      descEl.value = '';
      dueEl.value = '';
      ownerCustomEl.value = '';
      feedbackEl.classList.add('hidden');
    } catch (err) {
      showFeedback('err', `Erro ao salvar tarefa: ${err.message}`);
    }
  });

  container.addEventListener('click', async (e) => {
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
      const descVal = container.querySelector(`#rs-edit-desc-${id}`)?.value.trim() || '';
      const dueVal = container.querySelector(`#rs-edit-due-${id}`)?.value || '';
      try {
        await updateDoc(doc(db, 'reuniao_semanal', id), {
          description: descVal,
          dueDate: dueVal,
          updatedBy: myName,
          updatedAt: new Date().toISOString()
        });
        state.editingTaskId = null;
        feedbackEl.classList.add('hidden');
      } catch (err) {
        showFeedback('err', `Erro ao atualizar andamento: ${err.message}`);
      }
      return;
    }

    const toggleBtn = e.target.closest('.rs-toggle-topic');
    if (toggleBtn) {
      const id = toggleBtn.dataset.toggleTopic;
      const item = state.items.find(x => x.id === id);
      if (!item) return;
      const nextStatus = item.status === 'concluido' ? 'pendente' : 'concluido';
      try {
        await updateDoc(doc(db, 'reuniao_semanal', id), {
          status: nextStatus,
          updatedBy: myName,
          updatedAt: new Date().toISOString()
        });
      } catch (err) {
        showFeedback('err', `Erro ao atualizar tópico: ${err.message}`);
      }
      return;
    }

    const cycleBtn = e.target.closest('.rs-cycle-task');
    if (cycleBtn) {
      const id = cycleBtn.dataset.cycleTask;
      const cur = cycleBtn.dataset.curStatus;
      const next = cur === 'pendente' ? 'em_andamento' : (cur === 'em_andamento' ? 'concluido' : 'pendente');
      try {
        await updateDoc(doc(db, 'reuniao_semanal', id), {
          status: next,
          updatedBy: myName,
          updatedAt: new Date().toISOString()
        });
      } catch (err) {
        showFeedback('err', `Erro ao atualizar tarefa: ${err.message}`);
      }
      return;
    }

    const delBtn = e.target.closest('.rs-del-btn');
    if (delBtn) {
      const id = delBtn.dataset.delId;
      if (!window.confirm('Remover este item do mural da Reunião Semanal?')) return;
      try {
        await deleteDoc(doc(db, 'reuniao_semanal', id));
      } catch (err) {
        showFeedback('err', `Erro ao excluir item: ${err.message}`);
      }
    }
  });

  if (db) {
    unsub = onSnapshot(collection(db, 'reuniao_semanal'), (snap) => {
      state.items = snap.docs.map(d => ({ id: d.id, ...(d.data() || {}) }));
      render();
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
