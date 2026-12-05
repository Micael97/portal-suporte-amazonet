import {
  doc,
  setDoc,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const SHIFT_HOURS = { M: '07:00 às 16:24', Inter: '09:00 às 18:24', N: '12:36 às 22:00' };
const CODE_CYCLE = ['', 'F', 'HE', 'FE'];
const DOW_LABELS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

const esc = (str) => String(str || '').replace(/[&<>"']/g, m => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[m]));

function buildWeekDays(startDateStr) {
  const base = startDateStr ? new Date(startDateStr + 'T12:00:00') : new Date();
  const days = [];
  for (let i = 0; i < 7; i++) {
    const dt = new Date(base);
    dt.setDate(base.getDate() + i);
    const dd = String(dt.getDate()).padStart(2, '0');
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    days.push({
      key: `${dd}_${mm}`,
      d: String(dt.getDate()),
      dow: DOW_LABELS[dt.getDay()],
      m: MONTHS[dt.getMonth()],
      red: dt.getDay() === 0
    });
  }
  return days;
}

let unsub = null;

export function stopEscalaHelpdesk() {
  if (unsub) {
    unsub();
    unsub = null;
  }
}

export function initEscalaHelpdesk({ db, container, isLeader }) {
  stopEscalaHelpdesk();
  if (!container) return;

  const state = {
    days: [],
    staff: [],
    search: '',
    codeFilter: null,
    shiftFilter: null,
    selectedDayKey: null
  };

  container.innerHTML = `
    <div class="space-y-4">
      <section class="${isLeader ? '' : 'hidden'} bg-slate-900 border border-blue-900/60 rounded-xl p-4 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <h2 class="text-sm font-bold text-blue-400 uppercase">Editor de Escala (Liderança)</h2>
            <p class="text-xs text-slate-400">Clique nas células da tabela para alternar: Trabalho → F → HE → FE</p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <label class="text-xs text-slate-400">Início (Seg):</label>
            <input id="sched-start-date" type="date" class="px-2 py-1.5 rounded bg-slate-800 border border-slate-700 text-xs" />
            <button id="btn-gen-week" type="button" class="px-3 py-1.5 rounded bg-slate-700 hover:bg-slate-600 text-xs font-semibold">Gerar 7 dias</button>
            <button id="btn-save-sched" type="button" class="px-4 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white">Salvar no Banco</button>
          </div>
        </div>

        <form id="add-staff-form" class="grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input id="staff-name" type="text" required placeholder="Nome do colaborador"
            class="sm:col-span-2 px-3 py-1.5 rounded bg-slate-800 border border-slate-700 text-xs" />
          <select id="staff-team" class="px-2 py-1.5 rounded bg-slate-800 border border-slate-700 text-xs">
            <option value="01">Equipe 01</option>
            <option value="02">Equipe 02</option>
            <option value="SAC">Teleoperador</option>
          </select>
          <select id="staff-turno" class="px-2 py-1.5 rounded bg-slate-800 border border-slate-700 text-xs">
            <option value="M">M (07:00 às 16:24)</option>
            <option value="Inter">Inter (09:00 às 18:24)</option>
            <option value="N">N (12:36 às 22:00)</option>
          </select>
          <button type="submit" class="px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-xs font-semibold">+ Adicionar</button>
        </form>
      </section>

      <section class="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-2">
            <input id="sched-search" type="text" placeholder="Buscar colaborador..."
              class="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs w-44" />
            <button data-code="F" class="code-btn px-2.5 py-1 rounded border border-red-800/60 bg-red-950/40 text-red-300 text-xs font-bold">F (<span id="cnt-f">0</span>)</button>
            <button data-code="HE" class="code-btn px-2.5 py-1 rounded border border-amber-800/60 bg-amber-950/40 text-amber-300 text-xs font-bold">HE (<span id="cnt-he">0</span>)</button>
            <button data-code="FE" class="code-btn px-2.5 py-1 rounded border border-blue-800/60 bg-blue-950/40 text-blue-300 text-xs font-bold">FE (<span id="cnt-fe">0</span>)</button>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button data-shift="M" class="shift-btn px-2.5 py-1 rounded bg-slate-800 border border-slate-700 text-xs font-semibold">M</button>
            <button data-shift="Inter" class="shift-btn px-2.5 py-1 rounded bg-slate-800 border border-slate-700 text-xs font-semibold">Inter</button>
            <button data-shift="N" class="shift-btn px-2.5 py-1 rounded bg-slate-800 border border-slate-700 text-xs font-semibold">N</button>
            <button id="btn-clear-filters" class="hidden px-2.5 py-1 rounded bg-slate-700 text-xs text-slate-200">Limpar</button>
          </div>
        </div>

        <div class="overflow-x-auto">
          <table id="sched-table" class="sched-table"></table>
        </div>
        <p class="text-[11px] text-slate-500">Clique na data (cabeçalho) para ver o resumo do plantão do dia ou no nome para ver o resumo individual.</p>
      </section>

      <!-- MODAL INTERNO DO MÓDULO -->
      <div id="hd-detail-modal" class="hidden fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
        <div class="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-xl overflow-hidden shadow-2xl">
          <div class="bg-slate-800 px-4 py-3 flex items-center justify-between border-b border-slate-700">
            <h3 id="hd-modal-title" class="font-bold text-sm text-white">Resumo</h3>
            <button id="hd-close-modal" class="text-slate-400 hover:text-white font-bold">✕</button>
          </div>
          <div id="hd-modal-body" class="p-4 text-xs text-slate-300 space-y-3 max-h-[75vh] overflow-y-auto"></div>
        </div>
      </div>
    </div>
  `;

  const tbl = container.querySelector('#sched-table');
  const modal = container.querySelector('#hd-detail-modal');
  const modalTitle = container.querySelector('#hd-modal-title');
  const modalBody = container.querySelector('#hd-modal-body');

  function render() {
    if (!state.days.length) state.days = buildWeekDays();

    let cntF = 0, cntHE = 0, cntFE = 0;
    state.staff.forEach(p => {
      state.days.forEach(d => {
        const v = (p.sched || {})[d.key];
        if (v === 'F') cntF++;
        else if (v === 'HE') cntHE++;
        else if (v === 'FE') cntFE++;
      });
    });

    container.querySelector('#cnt-f').textContent = cntF;
    container.querySelector('#cnt-he').textContent = cntHE;
    container.querySelector('#cnt-fe').textContent = cntFE;

    container.querySelectorAll('.code-btn').forEach(b => b.classList.toggle('ring-2', state.codeFilter === b.dataset.code));
    container.querySelectorAll('.shift-btn').forEach(b => b.classList.toggle('ring-2', state.shiftFilter === b.dataset.shift));
    container.querySelector('#btn-clear-filters').classList.toggle('hidden', !(state.search || state.codeFilter || state.shiftFilter));

    let html = '<thead><tr class="bg-slate-800 text-slate-200">';
    html += '<th class="w-14">Equipe</th><th class="w-16">Turno</th><th class="text-left px-3 min-w-[160px]">Colaborador</th>';
    state.days.forEach(d => {
      const bg = d.red ? 'bg-red-900/60 text-red-200' : 'bg-slate-800';
      const sel = state.selectedDayKey === d.key ? 'selected-day' : '';
      html += `<th data-day="${d.key}" class="day-th cursor-pointer hover:brightness-125 ${bg} ${sel}">${d.d}/${d.m}<br><span class="text-[10px] opacity-75">${d.dow}</span></th>`;
    });
    if (isLeader) html += '<th class="w-10">Ação</th>';
    html += '</tr></thead><tbody>';

    if (!state.staff.length) {
      const cols = 3 + state.days.length + (isLeader ? 1 : 0);
      html += `<tr><td colspan="${cols}" class="py-8 text-slate-500">Nenhum colaborador cadastrado na escala.</td></tr>`;
    } else {
      state.staff.forEach((p, idx) => {
        const s = state.search.toLowerCase();
        const matchSearch = !s || p.name.toLowerCase().includes(s) || p.team.toLowerCase().includes(s) || p.turno.toLowerCase().includes(s);
        const matchShift = !state.shiftFilter || p.turno === state.shiftFilter;
        const matchCode = !state.codeFilter || state.days.some(d => (p.sched || {})[d.key] === state.codeFilter);
        const dim = (matchSearch && matchShift && matchCode) ? '' : 'dimmed-row';

        html += `<tr class="${dim}">`;
        html += `<td class="bg-slate-900 font-bold text-slate-300">${esc(p.team)}</td>`;
        html += `<td class="bg-slate-900 font-semibold text-blue-300">${esc(p.turno)}</td>`;
        html += `<td data-staff-idx="${idx}" class="staff-name-td bg-slate-900 text-left px-3 font-medium text-white cursor-pointer hover:text-blue-400">${esc(p.name)}</td>`;

        state.days.forEach(d => {
          const val = (p.sched || {})[d.key] || '';
          const cls = val === 'F' ? 'cell-f' : val === 'HE' ? 'cell-he' : val === 'FE' ? 'cell-fe' : 'cell-work';
          const sel = state.selectedDayKey === d.key ? 'selected-day' : '';
          html += `<td data-idx="${idx}" data-day="${d.key}" class="sched-cell ${cls} ${sel} ${isLeader ? 'cursor-pointer hover:brightness-125' : ''}">${esc(val)}</td>`;
        });

        if (isLeader) {
          html += `<td class="bg-slate-900"><button data-del="${idx}" class="del-staff-btn text-red-400 hover:text-red-300 font-bold px-1">✕</button></td>`;
        }
        html += '</tr>';
      });
    }
    html += '</tbody>';
    tbl.innerHTML = html;
  }

  function openDayModal(dayKey) {
    const d = state.days.find(x => x.key === dayKey);
    if (!d) return;
    const working = [], off = [];
    state.staff.forEach(p => {
      const c = (p.sched || {})[dayKey] || '';
      if (c === 'F' || c === 'FE') off.push({ ...p, c });
      else working.push({ ...p, c });
    });
    modalTitle.textContent = `Plantão ${d.d}/${d.m} (${d.dow})`;
    modalBody.innerHTML = `
      <div><strong class="text-emerald-400">Escalados (${working.length}):</strong>
        <ul class="mt-1 space-y-1">${working.map(w => `<li>• ${esc(w.name)} — <b>${esc(w.turno)}</b> (${SHIFT_HOURS[w.turno] || ''}) ${w.c === 'HE' ? '<span class="text-amber-400 font-bold">[HE]</span>' : ''}</li>`).join('') || '<li class="text-slate-500">Nenhum</li>'}</ul>
      </div>
      <div class="pt-2 border-t border-slate-800"><strong class="text-red-400">Folgas (${off.length}):</strong>
        <ul class="mt-1 space-y-1">${off.map(o => `<li>• ${esc(o.name)} — <span class="font-bold">${esc(o.c)}</span></li>`).join('') || '<li class="text-slate-500">Nenhuma</li>'}</ul>
      </div>`;
    modal.classList.remove('hidden');
  }

  function openStaffModal(idx) {
    const p = state.staff[idx];
    if (!p) return;
    const folgas = [], extras = [], feriados = [];
    state.days.forEach(d => {
      const v = (p.sched || {})[d.key];
      if (v === 'F') folgas.push(`${d.d}/${d.m}`);
      else if (v === 'HE') extras.push(`${d.d}/${d.m}`);
      else if (v === 'FE') feriados.push(`${d.d}/${d.m}`);
    });
    modalTitle.textContent = `${p.name} — Turno ${p.turno}`;
    modalBody.innerHTML = `
      <p><strong>Equipe:</strong> ${esc(p.team)} | <strong>Horário:</strong> ${SHIFT_HOURS[p.turno] || ''}</p>
      <p><strong>Folgas (F):</strong> ${folgas.join(', ') || 'Nenhuma'}</p>
      <p><strong>Horas Extras (HE):</strong> ${extras.join(', ') || 'Nenhuma'}</p>
      <p><strong>Feriados (FE):</strong> ${feriados.join(', ') || 'Nenhum'}</p>`;
    modal.classList.remove('hidden');
  }

  tbl.addEventListener('click', (e) => {
    const delBtn = e.target.closest('.del-staff-btn');
    if (delBtn && isLeader) {
      const idx = Number(delBtn.dataset.del);
      if (confirm(`Remover ${state.staff[idx].name} da escala?`)) {
        state.staff.splice(idx, 1);
        render();
      }
      return;
    }

    const cell = e.target.closest('.sched-cell');
    if (cell) {
      state.selectedDayKey = cell.dataset.day;
      if (isLeader) {
        const idx = Number(cell.dataset.idx);
        const day = cell.dataset.day;
        if (!state.staff[idx].sched) state.staff[idx].sched = {};
        const cur = state.staff[idx].sched[day] || '';
        const next = CODE_CYCLE[(CODE_CYCLE.indexOf(cur) + 1) % CODE_CYCLE.length];
        if (next) state.staff[idx].sched[day] = next;
        else delete state.staff[idx].sched[day];
      }
      render();
      return;
    }

    const dayTh = e.target.closest('.day-th');
    if (dayTh) { openDayModal(dayTh.dataset.day); return; }

    const staffTd = e.target.closest('.staff-name-td');
    if (staffTd) openStaffModal(Number(staffTd.dataset.staffIdx));
  });

  if (isLeader) {
    container.querySelector('#btn-gen-week').addEventListener('click', () => {
      const val = container.querySelector('#sched-start-date').value;
      if (!val) return alert('Selecione a data inicial da semana.');
      state.days = buildWeekDays(val);
      state.selectedDayKey = state.days[0].key;
      render();
    });

    container.querySelector('#add-staff-form').addEventListener('submit', (e) => {
      e.preventDefault();
      state.staff.push({
        name: container.querySelector('#staff-name').value.trim(),
        team: container.querySelector('#staff-team').value,
        turno: container.querySelector('#staff-turno').value,
        sched: {}
      });
      e.target.reset();
      render();
    });

    container.querySelector('#btn-save-sched').addEventListener('click', async () => {
      try {
        await setDoc(doc(db, 'escalas', 'helpdesk_atual'), {
          days: state.days,
          staff: state.staff,
          updatedAt: serverTimestamp()
        });
        alert('Escala salva no banco com sucesso!');
      } catch (err) {
        alert('Erro ao salvar escala: ' + err.message);
      }
    });
  }

  container.querySelector('#sched-search').addEventListener('input', (e) => { state.search = e.target.value.trim(); render(); });
  container.querySelectorAll('.code-btn').forEach(b => b.addEventListener('click', () => {
    state.codeFilter = state.codeFilter === b.dataset.code ? null : b.dataset.code;
    render();
  }));
  container.querySelectorAll('.shift-btn').forEach(b => b.addEventListener('click', () => {
    state.shiftFilter = state.shiftFilter === b.dataset.shift ? null : b.dataset.shift;
    render();
  }));
  container.querySelector('#btn-clear-filters').addEventListener('click', () => {
    state.search = ''; state.codeFilter = null; state.shiftFilter = null;
    container.querySelector('#sched-search').value = '';
    render();
  });

  container.querySelector('#hd-close-modal').addEventListener('click', () => modal.classList.add('hidden'));
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.add('hidden'); });

  unsub = onSnapshot(doc(db, 'escalas', 'helpdesk_atual'), (snap) => {
    if (snap.exists()) {
      const data = snap.data();
      state.days = data.days?.length ? data.days : buildWeekDays();
      state.staff = data.staff || [];
    } else {
      state.days = buildWeekDays();
      state.staff = [];
    }
    if (!state.selectedDayKey && state.days.length) {
      state.selectedDayKey = state.days[0].key;
    }
    render();
  }, (err) => {
    tbl.innerHTML = `<tbody><tr><td class="py-6 text-red-400">Erro ao carregar escala: ${esc(err.message)}</td></tr></tbody>`;
  });
}
