import {
  doc,
  onSnapshot,
  setDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const SPECIAL_SECTORS = {
  helpdesk: {
    label: 'Helpdesk',
    defaultStaff: [
      'Lucas Mota Bentes',
      'Iane Brito de Azevedo',
      'Rodolfo Tavares da Silva',
      'Luis Henrique Leal Amaral',
      'Giovanna Seixas Galvao',
      'Murilo Marinho Costa',
      'Matheus de Medeiros Tavares',
      'Domingos Azevedo Farias',
      'Juan Victor Sousa dos Santos',
      'Jesue Rebelo Da Silva'
    ]
  },
  teleoperadores: {
    label: 'Teleoperadores',
    defaultStaff: [
      'Lucas Lobato da Fonseca',
      'Antonio David Palheta de Freitas',
      'Matheus Jovino da Costa Rodrigues',
      'Evely da Silva Castro',
      'Jean Batista Silva',
      'Vitoria Nogueira da Silva'
    ]
  },
  sucesso_cliente: {
    label: 'Sucesso do Cliente',
    defaultStaff: [
      'Adria Tamiles Lima Paulo',
      'Geraldo Figueira dos Santos',
      'Gisele Paz Alves',
      'José Neto Lemos Nascimento',
      'Phelipe Cunha Moreira',
      'Raíssa Victória Palheta de Freitas',
      'Rosenilda Vieira Lima'
    ]
  },
  lideranca: {
    label: 'Liderança',
    defaultStaff: [
      'Micael Alexander',
      'Leonardo Sarmento',
      'Lucas Gabriel Vieira Batisa'
    ]
  }
};

const esc = (str) => String(str ?? '').replace(/[&<>"']/g, m => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[m]));

const norm = (str) => String(str ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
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

function makeRowId() {
  return `esp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

let activeStopper = null;

export function stopEscalasEspeciais() {
  if (typeof activeStopper === 'function') {
    activeStopper();
    activeStopper = null;
  }
}

export function initEscalasEspeciais({
  db,
  container,
  isLeader = false,
  isCreator = false,
  userRole = '',
  userSector = '',
  userName = '',
  userEmail = ''
}) {
  if (!container) return;
  stopEscalasEspeciais();

  const normalizedRole = String(userRole || '').trim().toLowerCase();
  const normalizedSector = String(userSector || '').trim().toLowerCase();
  const isSupervisor = normalizedRole === 'supervisor';
  const myName = String(userName || userEmail || 'Líder').trim();

  const initialSector = (normalizedSector && SPECIAL_SECTORS[normalizedSector] && normalizedSector !== 'lideranca')
    ? normalizedSector
    : 'helpdesk';

  let unsub = null;

  const state = {
    sector: initialSector,
    search: '',
    editMode: false,
    data: {
      active: false,
      title: 'Cobertura Matriz — Escala Especial',
      period: '',
      notes: '',
      rows: [],
      updatedAt: '',
      updatedBy: ''
    },
    draft: null
  };

  function canManageSector(sectorKey = state.sector) {
    if (!isLeader) return false;
    if (isCreator || isSupervisor) return true;
    if (sectorKey === 'sucesso_cliente') return normalizedSector === 'sucesso_cliente';
    return normalizedSector !== 'sucesso_cliente';
  }

  container.innerHTML = `
    <div class="space-y-3 w-full max-w-full">
      <!-- Barra superior -->
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
          <div id="esp-sector-tabs" class="flex flex-wrap items-center gap-1.5">
            ${Object.entries(SPECIAL_SECTORS).map(([key, cfg]) => `
              <button type="button" data-sector="${key}" class="esp-sector-btn px-3 py-1.5 rounded-lg text-xs font-bold transition">
                ${esc(cfg.label)}
              </button>
            `).join('')}
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <input id="esp-search" type="text" placeholder="Buscar agente ou horário..."
              class="w-44 sm:w-56 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-sky-400" />
            ${isLeader ? `
              <button id="esp-edit-btn" type="button"
                class="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white transition">
                Editar Escala Especial
              </button>
            ` : ''}
          </div>
        </div>

        <div id="esp-header-summary" class="flex flex-wrap items-center justify-between gap-2"></div>
        <div id="esp-feedback" class="hidden rounded-lg px-3 py-2 text-xs border"></div>
      </div>

      <!-- Painel de Edição (somente Líder autorizado) -->
      <div id="esp-editor-box" class="hidden rounded-xl border border-amber-500/40 bg-slate-900 p-4 space-y-4"></div>

      <!-- Visualização da Escala Especial -->
      <div id="esp-view-box" class="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden shadow-xl"></div>
    </div>
  `;

  const sectorTabsEl = container.querySelector('#esp-sector-tabs');
  const searchInput = container.querySelector('#esp-search');
  const editBtn = container.querySelector('#esp-edit-btn');
  const summaryEl = container.querySelector('#esp-header-summary');
  const feedbackEl = container.querySelector('#esp-feedback');
  const editorBox = container.querySelector('#esp-editor-box');
  const viewBox = container.querySelector('#esp-view-box');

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

  function cloneData(d) {
    return JSON.parse(JSON.stringify(d));
  }

  function subscribeSector() {
    if (typeof unsub === 'function') { unsub(); unsub = null; }
    state.editMode = false;
    state.draft = null;
    feedbackEl.classList.add('hidden');

    const emptyDefault = {
      active: false,
      title: `Cobertura Matriz — ${SPECIAL_SECTORS[state.sector].label}`,
      period: '',
      notes: '',
      rows: [],
      updatedAt: '',
      updatedBy: ''
    };
    state.data = cloneData(emptyDefault);
    render();

    if (!db) return;
    unsub = onSnapshot(doc(db, 'escalas_especiais', state.sector), (snap) => {
      if (snap.exists()) {
        const d = snap.data() || {};
        state.data = {
          active: Boolean(d.active),
          title: String(d.title || emptyDefault.title),
          period: String(d.period || ''),
          notes: String(d.notes || ''),
          rows: Array.isArray(d.rows) ? d.rows : [],
          updatedAt: String(d.updatedAt || ''),
          updatedBy: String(d.updatedBy || '')
        };
      } else {
        state.data = cloneData(emptyDefault);
      }
      render();
    }, (err) => {
      console.warn('Erro ao ouvir escalas_especiais:', err.message);
      showFeedback('warn', `Aviso Firestore: ${err.message}`);
    });
  }

  async function saveSpecialSchedule() {
    if (!db || !canManageSector() || !state.draft) return;
    const cleanRows = (state.draft.rows || [])
      .map(r => ({
        id: r.id || makeRowId(),
        name: String(r.name || '').trim(),
        horario: String(r.horario || '').trim(),
        intervalo: String(r.intervalo || '').trim(),
        dias: String(r.dias || '').trim(),
        foco: String(r.foco || '').trim()
      }))
      .filter(r => r.name || r.horario);

    const payload = {
      sector: state.sector,
      active: Boolean(state.draft.active),
      title: String(state.draft.title || '').trim() || `Escala Especial — ${SPECIAL_SECTORS[state.sector].label}`,
      period: String(state.draft.period || '').trim(),
      notes: String(state.draft.notes || '').trim(),
      rows: cleanRows,
      updatedAt: new Date().toISOString(),
      updatedBy: myName
    };

    try {
      await setDoc(doc(db, 'escalas_especiais', state.sector), payload);
      state.editMode = false;
      state.draft = null;
      showFeedback('ok', `Escala Especial de ${SPECIAL_SECTORS[state.sector].label} salva e atualizada em tempo real.`);
      render();
    } catch (err) {
      showFeedback('err', `Erro ao salvar (verifique as regras do Firestore para "escalas_especiais"): ${err.message}`);
    }
  }

  function renderEditor() {
    if (!state.editMode || !canManageSector() || !state.draft) {
      editorBox.classList.add('hidden');
      return;
    }

    const d = state.draft;
    editorBox.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <h3 class="text-xs font-extrabold uppercase text-amber-300">
            ✏️ Editando Escala Especial — ${esc(SPECIAL_SECTORS[state.sector].label)}
          </h3>
          <p class="text-[11px] text-slate-400">Defina horários diferenciados para suprir a demanda da matriz.</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <label class="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs cursor-pointer select-none">
            <input id="esp-inp-active" type="checkbox" ${d.active ? 'checked' : ''} class="accent-emerald-500" />
            <span class="font-bold ${d.active ? 'text-emerald-300' : 'text-slate-400'}">Escala Especial Ativa</span>
          </label>
          <button id="esp-load-team" type="button"
            class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-sky-300 transition">
            + Carregar Equipe do Setor
          </button>
          <button id="esp-add-row" type="button"
            class="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-[11px] font-bold text-white transition">
            + Adicionar Linha
          </button>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <div>
          <label class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Título / Motivo da Operação</label>
          <input id="esp-inp-title" type="text" value="${esc(d.title)}" placeholder="Ex.: Cobertura Matriz — Plantão Especial"
            class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100" />
        </div>
        <div>
          <label class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Período de Vigência</label>
          <input id="esp-inp-period" type="text" value="${esc(d.period)}" placeholder="Ex.: 14/12/2026 a 20/12/2026"
            class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100" />
        </div>
        <div class="md:col-span-2">
          <label class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Orientações Gerais (opcional)</label>
          <input id="esp-inp-notes" type="text" value="${esc(d.notes)}" placeholder="Ex.: Priorizar fila Matriz; pausas escalonadas de 2 em 2."
            class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100" />
        </div>
      </div>

      <div class="overflow-x-auto rounded-lg border border-slate-800">
        <table class="w-full text-left border-collapse text-xs">
          <thead>
            <tr class="bg-slate-950 text-[10px] uppercase text-slate-400 border-b border-slate-800">
              <th class="p-2">Colaborador</th>
              <th class="p-2 w-36">Horário Especial</th>
              <th class="p-2 w-32">Intervalo / Almoço</th>
              <th class="p-2 w-36">Dias / Vigência</th>
              <th class="p-2">Foco / Obs. Matriz</th>
              <th class="p-2 w-10 text-center">✕</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/70">
            ${d.rows.length ? d.rows.map((r, idx) => `
              <tr data-row-idx="${idx}" class="bg-slate-900/60">
                <td class="p-1.5">
                  <input type="text" data-field="name" value="${esc(r.name)}" placeholder="Nome do agente"
                    class="esp-row-inp w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-100" />
                </td>
                <td class="p-1.5">
                  <input type="text" data-field="horario" value="${esc(r.horario)}" placeholder="07:00 às 16:24"
                    class="esp-row-inp w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-emerald-300 font-semibold" />
                </td>
                <td class="p-1.5">
                  <input type="text" data-field="intervalo" value="${esc(r.intervalo)}" placeholder="12:00 às 13:00"
                    class="esp-row-inp w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-200" />
                </td>
                <td class="p-1.5">
                  <input type="text" data-field="dias" value="${esc(r.dias)}" placeholder="Seg a Sáb"
                    class="esp-row-inp w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-200" />
                </td>
                <td class="p-1.5">
                  <input type="text" data-field="foco" value="${esc(r.foco)}" placeholder="Ex.: Cobertura Matriz / Chat"
                    class="esp-row-inp w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-200" />
                </td>
                <td class="p-1.5 text-center">
                  <button type="button" data-del-idx="${idx}" class="esp-del-row text-rose-400 hover:text-rose-300 font-bold px-2 py-1">✕</button>
                </td>
              </tr>
            `).join('') : `
              <tr>
                <td colspan="6" class="p-6 text-center text-slate-500">
                  Nenhuma linha ainda. Clique em <strong>"+ Carregar Equipe do Setor"</strong> ou <strong>"+ Adicionar Linha"</strong>.
                </td>
              </tr>
            `}
          </tbody>
        </table>
      </div>

      <div class="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-800">
        <button id="esp-cancel-edit" type="button"
          class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 transition">
          Cancelar
        </button>
        <button id="esp-save-btn" type="button"
          class="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white transition">
          Salvar Escala Especial
        </button>
      </div>
    `;
    editorBox.classList.remove('hidden');

    editorBox.querySelector('#esp-inp-active')?.addEventListener('change', (e) => {
      state.draft.active = e.target.checked;
      renderEditor();
    });
    editorBox.querySelector('#esp-inp-title')?.addEventListener('input', (e) => { state.draft.title = e.target.value; });
    editorBox.querySelector('#esp-inp-period')?.addEventListener('input', (e) => { state.draft.period = e.target.value; });
    editorBox.querySelector('#esp-inp-notes')?.addEventListener('input', (e) => { state.draft.notes = e.target.value; });

    editorBox.querySelectorAll('.esp-row-inp').forEach(inp => {
      inp.addEventListener('input', (e) => {
        const idx = Number(e.target.closest('tr').dataset.rowIdx);
        const field = e.target.dataset.field;
        if (state.draft.rows[idx]) state.draft.rows[idx][field] = e.target.value;
      });
    });

    editorBox.querySelectorAll('.esp-del-row').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.delIdx);
        state.draft.rows.splice(idx, 1);
        renderEditor();
      });
    });

    editorBox.querySelector('#esp-add-row')?.addEventListener('click', () => {
      state.draft.rows.push({ id: makeRowId(), name: '', horario: '', intervalo: '', dias: '', foco: '' });
      renderEditor();
    });

    editorBox.querySelector('#esp-load-team')?.addEventListener('click', () => {
      const existingNames = new Set(state.draft.rows.map(r => norm(r.name)));
      SPECIAL_SECTORS[state.sector].defaultStaff.forEach(name => {
        if (!existingNames.has(norm(name))) {
          state.draft.rows.push({ id: makeRowId(), name, horario: '', intervalo: '', dias: '', foco: '' });
        }
      });
      renderEditor();
    });

    editorBox.querySelector('#esp-cancel-edit')?.addEventListener('click', () => {
      state.editMode = false;
      state.draft = null;
      render();
    });

    editorBox.querySelector('#esp-save-btn')?.addEventListener('click', () => saveSpecialSchedule());
  }

  function render() {
    const canManage = canManageSector();

    sectorTabsEl.querySelectorAll('.esp-sector-btn').forEach(btn => {
      const act = btn.dataset.sector === state.sector;
      btn.className = act
        ? 'esp-sector-btn px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-600 text-white transition'
        : 'esp-sector-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800 transition';
    });

    if (editBtn) {
      editBtn.classList.toggle('hidden', !canManage);
      editBtn.textContent = state.editMode ? 'Fechar Editor' : 'Editar Escala Especial';
    }

    const d = state.data;
    const statusBadge = d.active
      ? '<span class="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-[10px] font-extrabold uppercase text-emerald-300">Ativa</span>'
      : '<span class="px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-[10px] font-bold uppercase text-slate-400">Inativa / Stand-by</span>';

    summaryEl.innerHTML = `
      <div class="space-y-0.5">
        <div class="flex flex-wrap items-center gap-2">
          <h2 class="text-sm font-extrabold text-white">${esc(d.title)}</h2>
          ${statusBadge}
        </div>
        <p class="text-[11px] text-slate-400">
          ${d.period ? `Vigência: <strong class="text-amber-300">${esc(d.period)}</strong>` : 'Sem período definido'}
          ${d.updatedAt ? ` • Atualizado por <strong>${esc(d.updatedBy || 'Liderança')}</strong> em ${esc(fmtDateTimeBR(d.updatedAt))}` : ''}
        </p>
        ${d.notes ? `<p class="text-[11px] text-sky-300 pt-0.5">📌 ${esc(d.notes)}</p>` : ''}
      </div>
      <span class="text-xs font-bold text-slate-400">${d.rows.length} agente(s)</span>
    `;

    renderEditor();

    const q = norm(state.search);
    const filtered = (d.rows || []).filter(r => {
      if (!q) return true;
      return norm(`${r.name} ${r.horario} ${r.intervalo} ${r.dias} ${r.foco}`).includes(q);
    });

    if (!d.rows.length) {
      viewBox.innerHTML = `
        <div class="p-8 text-center space-y-1.5">
          <p class="text-sm font-bold text-slate-300">Nenhuma Escala Especial cadastrada para ${esc(SPECIAL_SECTORS[state.sector].label)}.</p>
          <p class="text-xs text-slate-500">Quando houver demanda diferenciada para atender a matriz, a liderança pode configurar os horários aqui.</p>
        </div>
      `;
      return;
    }

    viewBox.innerHTML = `
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse text-xs">
          <thead>
            <tr class="bg-slate-800/80 text-[10px] uppercase text-slate-300 border-b border-slate-800">
              <th class="py-2.5 px-3">Colaborador</th>
              <th class="py-2.5 px-3">Horário Especial</th>
              <th class="py-2.5 px-3">Intervalo / Almoço</th>
              <th class="py-2.5 px-3">Dias / Vigência</th>
              <th class="py-2.5 px-3">Foco / Observação Matriz</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/70">
            ${filtered.length ? filtered.map(r => `
              <tr class="hover:bg-slate-800/40 transition">
                <td class="py-2.5 px-3 font-semibold text-slate-100">${esc(r.name || '—')}</td>
                <td class="py-2.5 px-3">
                  <span class="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-bold">
                    ${esc(r.horario || 'A definir')}
                  </span>
                </td>
                <td class="py-2.5 px-3 text-slate-300">${esc(r.intervalo || '—')}</td>
                <td class="py-2.5 px-3 text-amber-200 font-medium">${esc(r.dias || '—')}</td>
                <td class="py-2.5 px-3 text-slate-300">${esc(r.foco || '—')}</td>
              </tr>
            `).join('') : `
              <tr>
                <td colspan="5" class="py-6 text-center text-slate-500">Nenhum colaborador encontrado para "${esc(state.search)}".</td>
              </tr>
            `}
          </tbody>
        </table>
      </div>
    `;
  }

  sectorTabsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.esp-sector-btn');
    if (btn && btn.dataset.sector !== state.sector) {
      state.sector = btn.dataset.sector;
      subscribeSector();
    }
  });

  searchInput.addEventListener('input', (e) => {
    state.search = e.target.value;
    render();
  });

  if (editBtn) {
    editBtn.addEventListener('click', () => {
      if (!canManageSector()) return;
      state.editMode = !state.editMode;
      state.draft = state.editMode ? cloneData(state.data) : null;
      render();
    });
  }

  activeStopper = () => {
    if (typeof unsub === 'function') { unsub(); unsub = null; }
  };

  subscribeSector();
}
