import {
  doc,
  setDoc,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const ROLES = {
  OFFLINE: {
    key: 'OFFLINE',
    label: 'CLIENTES OFFLINE',
    shortSub: 'Planilha Offline • Aguard. Análise (Amz/Mania) • 01.SUPORTE e SAC (PA)',
    cellClass: 'bg-blue-950/60 text-blue-200 border-blue-800/70',
    headerClass: 'bg-blue-700 text-white',
    tasks: [
      'Planilha Offline: Entrar em contato ativo com os clientes da planilha de sem internet.',
      'Atendimentos aguardando Análises (Amz/Mania): Filtrar atendimentos sob responsabilidade do suporte, analisar cada caso e contatar o cliente.',
      'Atendimento aguardando análise 01.SUPORTE e SAC (somente PA): Tratar fila pendente exclusiva do Pará.'
    ]
  },
  RECORRENTES: {
    key: 'RECORRENTES',
    label: 'CLIENTES RECORRENTES',
    shortSub: 'Planilha Recorrentes • Provisionar ONU • Monitorar Grupos',
    cellClass: 'bg-pink-950/60 text-pink-200 border-pink-800/70',
    headerClass: 'bg-pink-700 text-white',
    tasks: [
      'Planilha Recorrentes: Entrar em contato com os clientes listados na planilha de recorrência.',
      'Provisionar equipamento: Autorizar e conferir equipamentos pendentes de provisionamento.',
      'Olhar / Monitorar os grupos: Apoiar técnicos que pedirem suporte nos grupos e realizar chamadas ativas solicitadas.'
    ]
  },
  TITULARIDADE: {
    key: 'TITULARIDADE',
    label: 'TROCAS DE TITULARIDADE',
    shortSub: 'Trocas de Titularidade aguardando análise (Amz e Mania)',
    cellClass: 'bg-emerald-950/60 text-emerald-200 border-emerald-800/70',
    headerClass: 'bg-emerald-700 text-white',
    tasks: [
      'Atendimentos de troca de titularidade em aberto aguardando análise (Amz e Mania).',
      'Filtrar todas as solicitações, contatar atual e novo titular por ligação, validar dados e registrar no protocolo.'
    ]
  }
};

// Carga inicial (usada apenas enquanto o Firestore estiver vazio)
const DEFAULT_OPERATORS = [];
const ROLE_ORDER = ['OFFLINE', 'RECORRENTES', 'TITULARIDADE'];
const DAYS = [
  { id: 'seg', label: 'SEGUNDA' },
  { id: 'ter', label: 'TERÇA' },
  { id: 'qua', label: 'QUARTA' },
  { id: 'qui', label: 'QUINTA' },
  { id: 'sex', label: 'SEXTA' },
  { id: 'sab', label: 'SÁBADO' }
];

import { esc, norm, showPortalToast } from "./shared/utils.js";
import { logLeaderAction } from "./shared/audit-log.js";

let unsub = null;

export function stopAtividades() {
  if (unsub) {
    unsub();
    unsub = null;
  }
}

export function initAtividades({
  db,
  container,
  isLeader = false,
  userUid = '',
  userName = '',
  userEmail = '',
  userRole = ''
}) {
  stopAtividades();
  if (!container) return;

  const actor = {
    uid: userUid,
    name: String(userName || userEmail || 'Líder').trim(),
    email: userEmail,
    role: userRole
  };

  const cloneOps = (arr) => (arr || []).map(op => ({ ...op, days: { ...(op.days || {}) } }));

  const state = {
    savedOperators: [],
    operators: [],
    query: '',
    shiftFilter: 'all',
    roleFilter: null,
    selectedDay: 'seg',
    editMode: false,
    leaderPanelOpen: false
  };

  container.innerHTML = `
    <div id="ativ-root" class="space-y-4">
      <!-- BARRA DE FILTROS -->
      <section class="bg-slate-900 border border-slate-800 rounded-xl p-3.5 sm:p-4 space-y-3">
        <div class="flex flex-wrap items-end justify-between gap-2 border-b border-slate-800">
          <div class="flex items-center gap-1 overflow-x-auto overflow-y-hidden whitespace-nowrap amz-no-scrollbar max-w-full">
            <button data-shift="all" class="ativ-shift-btn px-3 py-2 text-xs transition border-b-2 border-sky-400 text-white font-semibold shrink-0">Manhã + Tarde</button>
            <button data-shift="manha" class="ativ-shift-btn px-3 py-2 text-xs transition border-b-2 border-transparent text-slate-400 hover:text-slate-200 font-medium shrink-0">Manhã</button>
            <button data-shift="tarde" class="ativ-shift-btn px-3 py-2 text-xs transition border-b-2 border-transparent text-slate-400 hover:text-slate-200 font-medium shrink-0">Tarde</button>
          </div>
          <div class="flex flex-wrap items-center gap-2 pb-2 w-full sm:w-auto">
            <input id="ativ-search" type="text" placeholder="Digite seu nome p/ filtrar..."
              class="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 flex-1 sm:flex-none sm:w-52" />
            <button id="ativ-clear-search" class="hidden px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 transition">Limpar</button>
            ${isLeader ? `
              <button id="ativ-toggle-panel" type="button"
                class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
                <span>⚙ Gerenciar Atividades</span>
              </button>` : ''}
          </div>
        </div>

        <div id="ativ-pills" class="flex flex-wrap items-center gap-1.5"></div>
      </section>

      <!-- PAINEL RETRÁTIL EXCLUSIVO LIDERANÇA -->
      <section id="ativ-leader-box" class="hidden bg-slate-900 border border-sky-500/35 rounded-xl p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div>
            <h3 class="text-xs font-bold text-sky-300 uppercase tracking-wider">Gestão de Atividades — Teleoperadores</h3>
            <p class="text-[11px] text-slate-400">Ative o Modo Edição para clicar nas células e alternar a função do dia.</p>
          </div>
          <div class="flex items-center gap-2">
            <button id="ativ-toggle-edit" type="button" class="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 transition">
              Modo Edição: OFF
            </button>
            <button id="ativ-save-btn" type="button" class="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-bold text-white transition">
              Salvar no Banco
            </button>
          </div>
        </div>

        <form id="ativ-add-form" class="grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input id="ativ-op-name" type="text" required placeholder="Nome do teleoperador"
            class="sm:col-span-2 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500" />
          <select id="ativ-op-shift" class="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white">
            <option value="manha">Turno Manhã</option>
            <option value="tarde">Turno Tarde</option>
          </select>
          <input id="ativ-op-hours" type="text" required placeholder="Ex.: 08:00 às 14:00"
            class="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500" />
          <button type="submit" class="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white transition">
            + Adicionar
          </button>
        </form>
      </section>

      <!-- GRADE PRINCIPAL EM LARGURA TOTAL -->
      <section class="w-full bg-slate-900 border border-slate-800 rounded-xl p-3 overflow-x-auto lg:overflow-hidden">
        <table id="ativ-table" class="w-full min-w-[680px] lg:min-w-0 table-fixed border-collapse text-xs"></table>
      </section>

      <!-- CARDS DE ATIVIDADES LADO A LADO -->
      <aside class="grid grid-cols-1 md:grid-cols-3 gap-3">
        ${ROLE_ORDER.map((rKey, idx) => {
          const r = ROLES[rKey];
          return `
            <div data-rolecard="${rKey}" class="ativ-role-card cursor-pointer rounded-xl border border-slate-700 bg-slate-900 overflow-hidden transition flex flex-col">
              <div class="${r.headerClass} px-3 py-1.5 text-xs font-extrabold uppercase flex justify-between">
                <span>${idx + 1}. ${r.label}</span>
                <span class="opacity-80 text-[10px]">Filtrar</span>
              </div>
              <div class="p-3 space-y-2 text-[11px] text-slate-300 flex-1 flex flex-col justify-between">
                <ul class="space-y-1">
                  ${r.tasks.map(t => `<li>• ${esc(t)}</li>`).join('')}
                </ul>
                <div id="ativ-who-${rKey}" class="pt-2 border-t border-slate-800 text-[11px] font-bold text-amber-300"></div>
              </div>
            </div>
          `;
        }).join('')}
      </aside>
    </div>
  `;

  const rootEl = container.querySelector('#ativ-root');

  const getFilteredOps = () => {
    const q = norm(state.query);
    return state.operators.filter(op => {
      if (q) return norm(op.name).includes(q);
      if (state.shiftFilter !== 'all' && op.shiftGroup !== state.shiftFilter) return false;
      return true;
    });
  };

  function render() {
    const ops = getFilteredOps();
    const tbl = container.querySelector('#ativ-table');
    const pills = container.querySelector('#ativ-pills');
    const clearBtn = container.querySelector('#ativ-clear-search');

    clearBtn.classList.toggle('hidden', !(state.query || state.roleFilter));

    pills.innerHTML = `
      <button data-op="" class="ativ-pill px-2.5 py-1 rounded-full text-[11px] font-bold ${!state.query ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300 border border-slate-700'}">
        Todos (${state.operators.length})
      </button>
      ${state.operators.map(op => `
        <button data-op="${esc(op.name)}" class="ativ-pill px-2.5 py-1 rounded-full text-[11px] font-semibold ${norm(state.query) === norm(op.name) ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300 border border-slate-700'}">
          ${esc(op.name)}
        </button>
      `).join('')}
    `;

    container.querySelectorAll('.ativ-shift-btn').forEach(btn => {
      const act = !state.query && btn.dataset.shift === state.shiftFilter;
      btn.className = act
        ? 'ativ-shift-btn px-3 py-2 text-xs transition border-b-2 border-sky-400 text-white font-semibold shrink-0'
        : 'ativ-shift-btn px-3 py-2 text-xs transition border-b-2 border-transparent text-slate-400 hover:text-slate-200 font-medium shrink-0';
    });

    container.querySelectorAll('.ativ-role-card').forEach(c => {
      c.classList.toggle('ring-2', state.roleFilter === c.dataset.rolecard);
      c.classList.toggle('ring-amber-400', state.roleFilter === c.dataset.rolecard);
    });

    const dayObj = DAYS.find(d => d.id === state.selectedDay) || DAYS[0];
    ROLE_ORDER.forEach(rKey => {
      const names = state.operators
        .filter(op => ((op.days || {})[dayObj.id] || 'OFFLINE') === rKey)
        .map(op => `${op.name.split(' ')[0]} (${op.shiftGroup === 'manha' ? 'M' : 'T'})`);
      const el = container.querySelector(`#ativ-who-${rKey}`);
      if (el) el.textContent = `Na ${dayObj.label}: ${names.join(' • ') || 'Ninguém escalado'}`;
    });

    if (!ops.length) {
      tbl.innerHTML = `<tbody><tr><td class="py-8 text-center text-slate-500">Nenhum teleoperador cadastrado ou encontrado.</td></tr></tbody>`;
      return;
    }

    const isSingle = ops.length === 1 && !state.editMode;

    if (isSingle) {
      const op = ops[0];
      tbl.innerHTML = `
        <thead>
          <tr class="bg-slate-800 text-slate-200">
            <th class="border border-slate-700 p-2 w-24">DIA</th>
            <th class="border border-slate-700 p-2 w-48">FUNÇÃO (${esc(op.name)})</th>
            <th class="border border-slate-700 p-2 text-left">CHECKLIST DE ATIVIDADES (${esc(op.hours)})</th>
          </tr>
        </thead>
        <tbody>
          ${DAYS.map(d => {
            const rKey = (op.days || {})[d.id] || 'OFFLINE';
            const r = ROLES[rKey] || ROLES.OFFLINE;
            const dim = state.roleFilter && state.roleFilter !== rKey ? 'opacity-25' : '';
            return `
              <tr class="${dim}">
                <td data-day="${d.id}" class="ativ-day-cell border border-slate-700 p-2 font-extrabold cursor-pointer ${state.selectedDay === d.id ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-200'}">${d.label}</td>
                <td data-role="${rKey}" data-day="${d.id}" class="ativ-role-cell border border-slate-700 p-2 font-bold cursor-pointer ${r.cellClass}">${r.label}</td>
                <td class="border border-slate-700 p-2 text-left text-slate-300 space-y-1">
                  ${r.tasks.map(t => `<div>• ${esc(t)}</div>`).join('')}
                </td>
              </tr>`;
          }).join('')}
        </tbody>`;
      return;
    }

    tbl.innerHTML = `
      <thead>
        <tr class="bg-slate-800 text-slate-200">
          <th class="border border-slate-700 p-2 w-24">DIA</th>
          ${ops.map(op => {
            const origIdx = state.operators.indexOf(op);
            return `
              <th class="border border-slate-700 p-2 align-top">
                <div class="flex items-center justify-between gap-1">
                  <button data-op="${esc(op.name)}" class="ativ-pill text-left font-extrabold text-white hover:text-blue-400 truncate" title="${esc(op.name)}">${esc(op.name)}</button>
                  ${isLeader && state.editMode ? `<button data-del="${origIdx}" class="ativ-del-btn text-red-400 hover:text-red-300 font-bold shrink-0">✕</button>` : ''}
                </div>
                <div class="text-[10px] text-slate-400 font-normal text-left leading-tight mt-0.5">${op.shiftGroup === 'manha' ? 'Manhã' : 'Tarde'} • ${esc(op.hours)}</div>
              </th>`;
          }).join('')}
        </tr>
      </thead>
      <tbody>
        ${DAYS.map(d => `
          <tr>
            <td data-day="${d.id}" class="ativ-day-cell border border-slate-700 p-2 font-extrabold cursor-pointer ${state.selectedDay === d.id ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-200'}">${d.label}</td>
            ${ops.map(op => {
              const origIdx = state.operators.indexOf(op);
              const rKey = (op.days || {})[d.id] || 'OFFLINE';
              const r = ROLES[rKey] || ROLES.OFFLINE;
              const dim = state.roleFilter && state.roleFilter !== rKey ? 'opacity-25' : '';
              return `
                <td data-opidx="${origIdx}" data-day="${d.id}" data-role="${rKey}"
                    class="ativ-role-cell border border-slate-700 p-2 text-center cursor-pointer transition ${r.cellClass} ${dim} ${state.editMode ? 'hover:brightness-125' : ''}">
                  <div class="font-extrabold text-[11px] leading-tight break-words">${r.label}</div>
                </td>`;
            }).join('')}
          </tr>
        `).join('')}
      </tbody>`;
  }

  container.querySelector('#ativ-search').addEventListener('input', (e) => {
    state.query = e.target.value;
    render();
  });

  container.querySelector('#ativ-clear-search').addEventListener('click', () => {
    state.query = '';
    state.roleFilter = null;
    container.querySelector('#ativ-search').value = '';
    render();
  });

  container.querySelectorAll('.ativ-shift-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.shiftFilter = btn.dataset.shift;
      state.query = '';
      container.querySelector('#ativ-search').value = '';
      render();
    });
  });

  container.querySelectorAll('.ativ-role-card').forEach(card => {
    card.addEventListener('click', () => {
      const rKey = card.dataset.rolecard;
      state.roleFilter = state.roleFilter === rKey ? null : rKey;
      render();
    });
  });

  rootEl.addEventListener('click', (e) => {
    const pill = e.target.closest('.ativ-pill');
    if (pill) {
      state.query = pill.dataset.op || '';
      container.querySelector('#ativ-search').value = state.query;
      render();
      return;
    }

    const delBtn = e.target.closest('.ativ-del-btn');
    if (delBtn && isLeader && state.editMode) {
      const idx = Number(delBtn.dataset.del);
      if (state.operators[idx] && confirm(`Remover ${state.operators[idx].name}?`)) {
        state.operators.splice(idx, 1);
        render();
      }
      return;
    }

    const dayCell = e.target.closest('.ativ-day-cell');
    if (dayCell) {
      state.selectedDay = dayCell.dataset.day;
      render();
      return;
    }

    const roleCell = e.target.closest('.ativ-role-cell');
    if (roleCell) {
      state.selectedDay = roleCell.dataset.day;
      if (isLeader && state.editMode && roleCell.dataset.opidx !== undefined) {
        const idx = Number(roleCell.dataset.opidx);
        const day = roleCell.dataset.day;
        if (!state.operators[idx]) return;
        if (!state.operators[idx].days) state.operators[idx].days = {};
        const cur = state.operators[idx].days[day] || 'OFFLINE';
        const next = ROLE_ORDER[(ROLE_ORDER.indexOf(cur) + 1) % ROLE_ORDER.length];
        state.operators[idx].days[day] = next;
      } else {
        const rKey = roleCell.dataset.role;
        state.roleFilter = state.roleFilter === rKey ? null : rKey;
      }
      render();
    }
  });

  if (isLeader) {
    const leaderBox = container.querySelector('#ativ-leader-box');
    const togglePanelBtn = container.querySelector('#ativ-toggle-panel');
    const toggleBtn = container.querySelector('#ativ-toggle-edit');
    const saveBtn = container.querySelector('#ativ-save-btn');

    const syncLeaderPanelBtn = () => {
      if (!togglePanelBtn || !leaderBox) return;
      leaderBox.classList.toggle('hidden', !state.leaderPanelOpen);
      const highlighted = state.leaderPanelOpen || state.editMode;
      togglePanelBtn.className = highlighted
        ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600/20 border border-sky-400/45 text-xs font-bold text-sky-200 transition'
        : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition';
      togglePanelBtn.innerHTML = state.leaderPanelOpen
        ? '<span>✕ Fechar Gestão</span>'
        : '<span>⚙ Gerenciar Atividades</span>';
    };

    togglePanelBtn?.addEventListener('click', () => {
      state.leaderPanelOpen = !state.leaderPanelOpen;
      syncLeaderPanelBtn();
    });

    const setEditMode = (enabled) => {
      state.editMode = Boolean(enabled);
      state.operators = cloneOps(state.savedOperators);
      if (state.editMode) state.leaderPanelOpen = true;
      toggleBtn.textContent = `Modo Edição: ${state.editMode ? 'ON' : 'OFF'}`;
      toggleBtn.className = state.editMode
        ? 'px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-extrabold transition'
        : 'px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 transition';
      syncLeaderPanelBtn();
    };

    toggleBtn.addEventListener('click', () => {
      setEditMode(!state.editMode);
      render();
    });

    container.querySelector('#ativ-add-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = container.querySelector('#ativ-op-name').value.trim();
      const hours = container.querySelector('#ativ-op-hours').value.trim();
      if (!name || !hours) {
        showPortalToast('Preencha o nome e o horário do teleoperador.', 'error');
        return;
      }
      if (!state.editMode) setEditMode(true);
      state.operators.push({
        name,
        shiftGroup: container.querySelector('#ativ-op-shift').value,
        hours,
        days: {
          seg: 'OFFLINE', ter: 'RECORRENTES', qua: 'TITULARIDADE',
          qui: 'OFFLINE', sex: 'RECORRENTES', sab: 'TITULARIDADE'
        }
      });
      e.target.reset();
      showPortalToast(`${name} adicionado à grade. Clique em "Salvar no Banco" para confirmar.`, 'info');
      render();
    });

    saveBtn.addEventListener('click', async () => {
      saveBtn.disabled = true;
      saveBtn.textContent = 'Salvando...';
      try {
        const prevNames = new Set((state.savedOperators || []).map(o => o.name));
        const payload = cloneOps(state.operators);
        const nextNames = new Set(payload.map(o => o.name));
        const added = [...nextNames].filter(n => !prevNames.has(n));
        const removed = [...prevNames].filter(n => !nextNames.has(n));
        await setDoc(doc(db, 'escalas', 'atividades_teleoperadores'), {
          operators: payload,
          updatedAt: serverTimestamp()
        });
        state.savedOperators = cloneOps(payload);
        const diffParts = [`${payload.length} teleoperador(es) na grade`];
        if (added.length) diffParts.push(`Adicionados: ${added.join(', ')}`);
        if (removed.length) diffParts.push(`Removidos: ${removed.join(', ')}`);
        logLeaderAction({
          db,
          module: 'atividades',
          action: 'update',
          summary: 'Atualizou grade de Atividades dos Teleoperadores',
          target: 'Teleoperadores (Seg–Sáb)',
          details: diffParts.join(' • '),
          actor
        });
        showPortalToast('Atividades dos teleoperadores salvas com sucesso!', 'success');
      } catch (err) {
        showPortalToast('Erro ao salvar: ' + err.message, 'error');
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Salvar no Banco';
      }
    });
  }

  unsub = onSnapshot(doc(db, 'escalas', 'atividades_teleoperadores'), (snap) => {
    const saved = snap.exists() ? (snap.data().operators || []) : [];
    const nextOps = saved.length
      ? saved
      : DEFAULT_OPERATORS.map(op => ({ ...op, days: { ...op.days } }));
    state.savedOperators = cloneOps(nextOps);
    if (state.editMode) return;
    state.operators = cloneOps(nextOps);
    render();
  }, (err) => {
    const tbl = container.querySelector('#ativ-table');
    if (tbl) {
      tbl.innerHTML = `<tbody><tr><td class="py-8 text-center text-rose-400">Erro ao carregar atividades: ${esc(err.message)}</td></tr></tbody>`;
    }
  });
}
