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
const DEFAULT_OPERATORS = [
  {
    name: 'ANTONIO FREITAS',
    shiftGroup: 'manha',
    hours: '07:00 às 13:00',
    days: { seg: 'RECORRENTES', ter: 'OFFLINE', qua: 'TITULARIDADE', qui: 'RECORRENTES', sex: 'OFFLINE', sab: 'TITULARIDADE' }
  },
  {
    name: 'EVELY CASTRO',
    shiftGroup: 'manha',
    hours: '08:00 às 14:00',
    days: { seg: 'TITULARIDADE', ter: 'RECORRENTES', qua: 'OFFLINE', qui: 'TITULARIDADE', sex: 'RECORRENTES', sab: 'OFFLINE' }
  },
  {
    name: 'MATHEUS JOVINO',
    shiftGroup: 'manha',
    hours: '08:00 às 14:00',
    days: { seg: 'OFFLINE', ter: 'TITULARIDADE', qua: 'RECORRENTES', qui: 'OFFLINE', sex: 'TITULARIDADE', sab: 'RECORRENTES' }
  },
  {
    name: 'VITÓRIA NOGUEIRA',
    shiftGroup: 'tarde',
    hours: '14:00 às 20:00',
    days: { seg: 'RECORRENTES', ter: 'OFFLINE', qua: 'TITULARIDADE', qui: 'RECORRENTES', sex: 'OFFLINE', sab: 'TITULARIDADE' }
  },
  {
    name: 'JEAN SILVA',
    shiftGroup: 'tarde',
    hours: '13:00 às 19:00',
    days: { seg: 'OFFLINE', ter: 'TITULARIDADE', qua: 'RECORRENTES', qui: 'OFFLINE', sex: 'TITULARIDADE', sab: 'RECORRENTES' }
  }
];

const ROLE_ORDER = ['OFFLINE', 'RECORRENTES', 'TITULARIDADE'];
const DAYS = [
  { id: 'seg', label: 'SEGUNDA' },
  { id: 'ter', label: 'TERÇA' },
  { id: 'qua', label: 'QUARTA' },
  { id: 'qui', label: 'QUINTA' },
  { id: 'sex', label: 'SEXTA' },
  { id: 'sab', label: 'SÁBADO' }
];

const esc = (str) => String(str || '').replace(/[&<>"']/g, m => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[m]));

const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

let unsub = null;

export function stopAtividades() {
  if (unsub) {
    unsub();
    unsub = null;
  }
}

export function initAtividades({ db, container, isLeader }) {
  stopAtividades();
  if (!container) return;

  const state = {
    operators: [],
    query: '',
    shiftFilter: 'all',
    roleFilter: null,
    selectedDay: 'seg',
    editMode: false
  };

  container.innerHTML = `
    <div class="space-y-4">
      <!-- PAINEL EXCLUSIVO LIDERANÇA -->
      <section id="ativ-leader-box" class="${isLeader ? '' : 'hidden'} bg-slate-900 border border-blue-900/60 rounded-xl p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div>
            <h3 class="text-sm font-bold text-blue-400 uppercase">Gestão de Atividades — Teleoperadores</h3>
            <p class="text-xs text-slate-400">Ative o Modo Edição para clicar nas células e alternar a função do dia.</p>
          </div>
          <div class="flex items-center gap-2">
            <button id="ativ-toggle-edit" type="button" class="px-3 py-1.5 rounded bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200">
              Modo Edição: OFF
            </button>
            <button id="ativ-save-btn" type="button" class="px-4 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white">
              Salvar no Banco
            </button>
          </div>
        </div>

        <form id="ativ-add-form" class="grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input id="ativ-op-name" type="text" required placeholder="Nome do teleoperador"
            class="sm:col-span-2 px-3 py-1.5 rounded bg-slate-800 border border-slate-700 text-xs" />
          <select id="ativ-op-shift" class="px-2 py-1.5 rounded bg-slate-800 border border-slate-700 text-xs">
            <option value="manha">Turno Manhã</option>
            <option value="tarde">Turno Tarde</option>
          </select>
          <input id="ativ-op-hours" type="text" required placeholder="Ex.: 08:00 às 14:00"
            class="px-3 py-1.5 rounded bg-slate-800 border border-slate-700 text-xs" />
          <button type="submit" class="px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-xs font-semibold">
            + Adicionar
          </button>
        </form>
      </section>

      <!-- BARRA DE FILTROS -->
      <section class="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <input id="ativ-search" type="text" placeholder="Digite seu nome p/ filtrar..."
              class="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs w-52" />
            <button id="ativ-clear-search" class="hidden px-2.5 py-1.5 rounded bg-slate-700 text-xs text-slate-200">Limpar</button>
          </div>
          <div class="flex items-center gap-1 bg-slate-800 p-1 rounded-lg border border-slate-700">
            <button data-shift="all" class="ativ-shift-btn px-2.5 py-1 rounded text-xs font-bold bg-blue-600 text-white">Manhã + Tarde</button>
            <button data-shift="manha" class="ativ-shift-btn px-2.5 py-1 rounded text-xs font-semibold text-slate-300">Manhã</button>
            <button data-shift="tarde" class="ativ-shift-btn px-2.5 py-1 rounded text-xs font-semibold text-slate-300">Tarde</button>
          </div>
        </div>

        <div id="ativ-pills" class="flex flex-wrap items-center gap-1.5"></div>
      </section>

      <!-- GRADE PRINCIPAL + CARDS LATERAIS -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section class="lg:col-span-8 bg-slate-900 border border-slate-800 rounded-xl p-3 overflow-x-auto">
          <table id="ativ-table" class="w-full border-collapse text-xs"></table>
        </section>

        <aside class="lg:col-span-4 space-y-3">
          ${ROLE_ORDER.map((rKey, idx) => {
            const r = ROLES[rKey];
            return `
              <div data-rolecard="${rKey}" class="ativ-role-card cursor-pointer rounded-xl border border-slate-700 bg-slate-900 overflow-hidden transition">
                <div class="${r.headerClass} px-3 py-1.5 text-xs font-extrabold uppercase flex justify-between">
                  <span>${idx + 1}. ${r.label}</span>
                  <span class="opacity-80 text-[10px]">Filtrar</span>
                </div>
                <div class="p-3 space-y-2 text-[11px] text-slate-300">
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
    </div>
  `;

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
        ? 'ativ-shift-btn px-2.5 py-1 rounded text-xs font-bold bg-blue-600 text-white'
        : 'ativ-shift-btn px-2.5 py-1 rounded text-xs font-semibold text-slate-300 hover:bg-slate-700';
    });

    container.querySelectorAll('.ativ-role-card').forEach(c => {
      c.classList.toggle('ring-2', state.roleFilter === c.dataset.rolecard);
      c.classList.toggle('ring-amber-400', state.roleFilter === c.dataset.rolecard);
    });

    const dayObj = DAYS.find(d => d.id === state.selectedDay) || DAYS[0];
    ROLE_ORDER.forEach(rKey => {
      const names = state.operators
        .filter(op => (op.days || {})[dayObj.id] === rKey)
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
              <th class="border border-slate-700 p-2 min-w-[130px]">
                <div class="flex items-center justify-between gap-1">
                  <button data-op="${esc(op.name)}" class="ativ-pill text-left font-extrabold text-white hover:text-blue-400 truncate">${esc(op.name)}</button>
                  ${isLeader && state.editMode ? `<button data-del="${origIdx}" class="ativ-del-btn text-red-400 hover:text-red-300 font-bold">✕</button>` : ''}
                </div>
                <div class="text-[10px] text-slate-400 font-normal text-left">${op.shiftGroup === 'manha' ? 'Manhã' : 'Tarde'} • ${esc(op.hours)}</div>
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
                  <div class="font-extrabold text-[11px]">${r.label}</div>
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

  container.addEventListener('click', (e) => {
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
      if (confirm(`Remover ${state.operators[idx].name}?`)) {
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
    const toggleBtn = container.querySelector('#ativ-toggle-edit');
    toggleBtn.addEventListener('click', () => {
      state.editMode = !state.editMode;
      toggleBtn.textContent = `Modo Edição: ${state.editMode ? 'ON' : 'OFF'}`;
      toggleBtn.className = state.editMode
        ? 'px-3 py-1.5 rounded bg-amber-500 text-slate-950 text-xs font-extrabold'
        : 'px-3 py-1.5 rounded bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200';
      render();
    });

    container.querySelector('#ativ-add-form').addEventListener('submit', (e) => {
      e.preventDefault();
      state.operators.push({
        name: container.querySelector('#ativ-op-name').value.trim(),
        shiftGroup: container.querySelector('#ativ-op-shift').value,
        hours: container.querySelector('#ativ-op-hours').value.trim(),
        days: {
          seg: 'OFFLINE', ter: 'RECORRENTES', qua: 'TITULARIDADE',
          qui: 'OFFLINE', sex: 'RECORRENTES', sab: 'TITULARIDADE'
        }
      });
      e.target.reset();
      render();
    });

    container.querySelector('#ativ-save-btn').addEventListener('click', async () => {
      try {
        await setDoc(doc(db, 'escalas', 'atividades_teleoperadores'), {
          operators: state.operators,
          updatedAt: serverTimestamp()
        });
        alert('Atividades dos teleoperadores salvas com sucesso!');
      } catch (err) {
        alert('Erro ao salvar: ' + err.message);
      }
    });
  }

  unsub = onSnapshot(doc(db, 'escalas', 'atividades_teleoperadores'), (snap) => {
    const saved = snap.exists() ? (snap.data().operators || []) : [];
    state.operators = saved.length
      ? saved
      : DEFAULT_OPERATORS.map(op => ({ ...op, days: { ...op.days } }));
    render();
  });
}
