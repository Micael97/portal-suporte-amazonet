import {
  collection,
  onSnapshot,
  query,
  orderBy,
  limit
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { esc, norm, toISO, addDaysISO, fmtDateTimeBR } from './shared/utils.js';
import { AUDIT_COLLECTION, AUDIT_MODULES, AUDIT_ACTIONS } from './shared/audit-log.js';

let activeStopper = null;

export function stopLogsLideranca() {
  if (typeof activeStopper === 'function') {
    activeStopper();
    activeStopper = null;
  }
}

const ROLE_LABELS = {
  admin: 'O Criador',
  supervisor: 'Supervisor',
  lideranca: 'Líder'
};

const FIRESTORE_RULE_SNIPPET = `match /logs_lideranca/{docId} {
  allow read, create: if request.auth != null
    && get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role in ['admin', 'supervisor', 'lideranca'];
  allow update, delete: if false;
}`;

function entryEpochMs(item) {
  if (typeof item?.createdAtMs === 'number' && Number.isFinite(item.createdAtMs)) return item.createdAtMs;
  if (item?.serverAt && typeof item.serverAt.toMillis === 'function') return item.serverAt.toMillis();
  if (item?.createdAt) {
    const ms = Date.parse(item.createdAt);
    if (!Number.isNaN(ms)) return ms;
  }
  return 0;
}

function entryDateISO(item) {
  const ms = entryEpochMs(item);
  if (!ms) return '';
  return toISO(new Date(ms));
}

function formatEntryDateTime(item) {
  const ms = entryEpochMs(item);
  if (!ms) return '—';
  return fmtDateTimeBR(new Date(ms).toISOString()) || '—';
}

function csvCell(val) {
  const s = String(val ?? '').replace(/\r?\n/g, ' ');
  if (/[",;\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function initLogsLideranca({ db, container, isLeader = false }) {
  stopLogsLideranca();
  if (!container) return;

  if (!isLeader) {
    container.innerHTML = `
      <div class="rounded-xl border border-rose-800 bg-rose-950/40 p-6 text-center text-xs text-rose-200">
        Acesso restrito à Liderança.
      </div>`;
    return;
  }

  let unsub = null;

  const state = {
    entries: [],
    loading: true,
    error: null,
    limitCount: 250,
    moduleFilter: 'todos',
    actionFilter: 'todas',
    actorFilter: 'todos',
    periodFilter: '30d', // 'today' | '7d' | '30d' | 'all' | 'custom'
    startISO: '',
    endISO: '',
    search: ''
  };

  container.innerHTML = `
    <div id="logs-root" class="space-y-4 w-full max-w-full">
      <!-- Cabeçalho -->
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div class="flex flex-wrap items-center gap-2">
            <span class="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
              Exclusivo Liderança
            </span>
            <span id="logs-live-badge" class="inline-flex items-center gap-1.5 text-[11px] text-emerald-300 font-semibold">
              <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              Tempo real
            </span>
          </div>
          <h2 class="text-base sm:text-lg font-extrabold text-white mt-1">
            Logs e Histórico da Liderança
          </h2>
          <p class="text-xs text-slate-400 mt-0.5">
            Auditoria centralizada de alterações em Avisos, Escalas, Atividades, Escalas Especiais, Jornada e Reunião Semanal.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2 text-xs">
          <select id="logs-limit" aria-label="Limite de registros" class="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200">
            <option value="100">Últimos 100</option>
            <option value="250" selected>Últimos 250</option>
            <option value="500">Últimos 500</option>
          </select>
          <button id="logs-export-csv" type="button"
            class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 font-bold text-white transition">
            ⬇ Exportar CSV
          </button>
        </div>
      </div>

      <!-- KPIs -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
          <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Registros Filtrados</p>
          <p id="logs-kpi-total" class="text-xl font-extrabold text-white mt-1">0</p>
        </div>
        <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
          <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Ações Hoje</p>
          <p id="logs-kpi-today" class="text-xl font-extrabold text-sky-300 mt-1">0</p>
        </div>
        <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
          <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Líderes no Período</p>
          <p id="logs-kpi-leaders" class="text-xl font-extrabold text-emerald-300 mt-1">0</p>
        </div>
        <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
          <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Módulo Mais Ativo</p>
          <p id="logs-kpi-topmod" class="text-sm sm:text-base font-extrabold text-amber-300 mt-1.5 truncate">—</p>
        </div>
      </div>

      <!-- Barra de Filtros -->
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5 space-y-2.5">
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 text-xs">
          <input id="logs-search" type="text" placeholder="Buscar por líder, resumo, alvo..."
            class="lg:col-span-2 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 placeholder-slate-500" />

          <select id="logs-filter-module" class="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200">
            <option value="todos">Todos os módulos</option>
            ${Object.entries(AUDIT_MODULES).map(([k, v]) => `<option value="${k}">${esc(v.label)}</option>`).join('')}
          </select>

          <select id="logs-filter-action" class="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200">
            <option value="todas">Todas as ações</option>
            ${Object.entries(AUDIT_ACTIONS).map(([k, v]) => `<option value="${k}">${esc(v.label)}</option>`).join('')}
          </select>

          <select id="logs-filter-actor" class="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200">
            <option value="todos">Todos os líderes</option>
          </select>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 text-xs pt-1 border-t border-slate-800/80">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-[10px] font-bold uppercase text-slate-400 mr-1">Período:</span>
            <button type="button" data-period="today" class="logs-period-btn px-2.5 py-1 rounded-md text-[11px] font-semibold transition">Hoje</button>
            <button type="button" data-period="7d" class="logs-period-btn px-2.5 py-1 rounded-md text-[11px] font-semibold transition">7 dias</button>
            <button type="button" data-period="30d" class="logs-period-btn px-2.5 py-1 rounded-md text-[11px] font-semibold transition">30 dias</button>
            <button type="button" data-period="all" class="logs-period-btn px-2.5 py-1 rounded-md text-[11px] font-semibold transition">Tudo</button>
            <div class="flex items-center gap-1.5 ml-0 sm:ml-2">
              <input id="logs-start" type="date" aria-label="Data inicial" class="px-2 py-1 rounded-md bg-slate-950 border border-slate-700 text-[11px] text-slate-200" />
              <span class="text-slate-500 text-[11px]">até</span>
              <input id="logs-end" type="date" aria-label="Data final" class="px-2 py-1 rounded-md bg-slate-950 border border-slate-700 text-[11px] text-slate-200" />
            </div>
          </div>

          <button id="logs-clear-filters" type="button" class="hidden px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-slate-200 transition">
            Limpar filtros
          </button>
        </div>
      </div>

      <!-- Alerta / Erro Firestore -->
      <div id="logs-error-box" class="hidden"></div>

      <!-- Lista de Logs (Desktop Table + Mobile Cards) -->
      <div class="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden shadow-xl">
        <div class="px-4 py-2.5 bg-slate-800/80 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span id="logs-count-label" class="font-bold text-slate-200">Carregando registros...</span>
          <span class="text-[11px] text-slate-400">Ordem cronológica decrescente • Somente leitura</span>
        </div>

        <div id="logs-table-wrap" class="hidden md:block overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs">
            <thead>
              <tr class="bg-slate-950/70 text-[10px] uppercase text-slate-400 border-b border-slate-800">
                <th class="py-2.5 px-3 w-36">Data / Hora</th>
                <th class="py-2.5 px-3 w-44">Líder</th>
                <th class="py-2.5 px-3 w-36">Módulo</th>
                <th class="py-2.5 px-3 w-28">Ação</th>
                <th class="py-2.5 px-3">Movimentação / Detalhes</th>
              </tr>
            </thead>
            <tbody id="logs-tbody" class="divide-y divide-slate-800/70"></tbody>
          </table>
        </div>

        <div id="logs-mobile-list" class="md:hidden divide-y divide-slate-800/70"></div>
      </div>
    </div>
  `;

  const searchEl = container.querySelector('#logs-search');
  const modSelectEl = container.querySelector('#logs-filter-module');
  const actSelectEl = container.querySelector('#logs-filter-action');
  const actorSelectEl = container.querySelector('#logs-filter-actor');
  const limitSelectEl = container.querySelector('#logs-limit');
  const startEl = container.querySelector('#logs-start');
  const endEl = container.querySelector('#logs-end');
  const clearBtn = container.querySelector('#logs-clear-filters');
  const exportBtn = container.querySelector('#logs-export-csv');
  const errBox = container.querySelector('#logs-error-box');
  const liveBadgeEl = container.querySelector('#logs-live-badge');
  const countLabelEl = container.querySelector('#logs-count-label');
  const tbodyEl = container.querySelector('#logs-tbody');
  const mobileListEl = container.querySelector('#logs-mobile-list');

  const kpiTotalEl = container.querySelector('#logs-kpi-total');
  const kpiTodayEl = container.querySelector('#logs-kpi-today');
  const kpiLeadersEl = container.querySelector('#logs-kpi-leaders');
  const kpiTopModEl = container.querySelector('#logs-kpi-topmod');

  let lastActorsSig = '';

  function syncActorsDropdown() {
    const names = [...new Set(state.entries.map(e => String(e.actorName || '').trim()).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const sig = names.join('|');
    if (sig === lastActorsSig) return;
    lastActorsSig = sig;
    actorSelectEl.innerHTML = `<option value="todos">Todos os líderes</option>${names.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('')}`;
    if (state.actorFilter !== 'todos' && !names.includes(state.actorFilter)) {
      state.actorFilter = 'todos';
    }
    actorSelectEl.value = state.actorFilter;
  }

  function getFilteredEntries() {
    const todayISO = toISO(new Date());
    let minISO = '';
    let maxISO = '';
    if (state.periodFilter === 'today') {
      minISO = todayISO;
      maxISO = todayISO;
    } else if (state.periodFilter === '7d') {
      minISO = addDaysISO(todayISO, -6);
      maxISO = todayISO;
    } else if (state.periodFilter === '30d') {
      minISO = addDaysISO(todayISO, -29);
      maxISO = todayISO;
    } else if (state.periodFilter === 'custom') {
      minISO = state.startISO;
      maxISO = state.endISO;
    }

    const q = norm(state.search);

    return state.entries.filter(item => {
      if (state.moduleFilter !== 'todos' && item.module !== state.moduleFilter) return false;
      if (state.actionFilter !== 'todas' && item.action !== state.actionFilter) return false;
      if (state.actorFilter !== 'todos' && String(item.actorName || '').trim() !== state.actorFilter) return false;
      const dISO = entryDateISO(item);
      if (minISO && dISO && dISO < minISO) return false;
      if (maxISO && dISO && dISO > maxISO) return false;
      if (q) {
        const modLbl = AUDIT_MODULES[item.module]?.label || item.module || '';
        const actLbl = AUDIT_ACTIONS[item.action]?.label || item.action || '';
        const hay = norm(`${item.actorName} ${item.actorEmail} ${modLbl} ${actLbl} ${item.target} ${item.summary} ${item.details}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderErrorBox() {
    if (!state.error) {
      errBox.classList.add('hidden');
      errBox.innerHTML = '';
      return;
    }
    const isPerm = /permission|insufficient|denied/i.test(String(state.error.code || state.error.message || ''));
    errBox.className = 'rounded-xl border border-amber-700/70 bg-amber-950/40 p-4 text-xs text-amber-100 space-y-2.5';
    errBox.innerHTML = `
      <div class="font-bold text-amber-300">
        ${isPerm ? 'Permissão pendente no Firestore para a coleção "logs_lideranca"' : 'Erro ao consultar logs da liderança'}
      </div>
      <p class="text-amber-200/90">${esc(state.error.message || String(state.error))}</p>
      ${isPerm ? `
        <p class="text-slate-300">Adicione esta regra em <strong>Firebase Console → Firestore Database → Regras</strong> para habilitar a leitura e gravação dos logs:</p>
        <pre class="p-3 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-emerald-300 overflow-x-auto">${esc(FIRESTORE_RULE_SNIPPET)}</pre>
        <button id="logs-copy-rule" type="button" class="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-[11px] transition">
          Copiar Regra do Firestore
        </button>
      ` : ''}
    `;
    errBox.classList.remove('hidden');
    errBox.querySelector('#logs-copy-rule')?.addEventListener('click', async (e) => {
      try {
        await navigator.clipboard.writeText(FIRESTORE_RULE_SNIPPET);
        e.currentTarget.textContent = '✓ Regra copiada!';
        setTimeout(() => { if (e.currentTarget) e.currentTarget.textContent = 'Copiar Regra do Firestore'; }, 2000);
      } catch (_) {}
    });
  }

  function render() {
    syncActorsDropdown();
    renderErrorBox();

    container.querySelectorAll('.logs-period-btn').forEach(btn => {
      const act = btn.dataset.period === state.periodFilter;
      btn.className = act
        ? 'logs-period-btn px-2.5 py-1 rounded-md text-[11px] font-bold bg-blue-600 text-white transition'
        : 'logs-period-btn px-2.5 py-1 rounded-md text-[11px] font-semibold bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800 transition';
    });

    const hasCustomFilter = Boolean(
      state.search ||
      state.moduleFilter !== 'todos' ||
      state.actionFilter !== 'todas' ||
      state.actorFilter !== 'todos' ||
      state.periodFilter !== '30d'
    );
    clearBtn.classList.toggle('hidden', !hasCustomFilter);

    const filtered = getFilteredEntries();
    exportBtn.disabled = !filtered.length;

    const todayISO = toISO(new Date());
    const todayCount = state.entries.filter(e => entryDateISO(e) === todayISO).length;
    const leadersCount = new Set(filtered.map(e => String(e.actorName || '').trim()).filter(Boolean)).size;
    const modCounts = {};
    filtered.forEach(e => { modCounts[e.module] = (modCounts[e.module] || 0) + 1; });
    const topModKey = Object.entries(modCounts).sort((a, b) => b[1] - a[1])[0]?.[0];

    kpiTotalEl.textContent = String(filtered.length);
    kpiTodayEl.textContent = String(todayCount);
    kpiLeadersEl.textContent = String(leadersCount);
    kpiTopModEl.textContent = topModKey ? (AUDIT_MODULES[topModKey]?.label || topModKey) : '—';

    if (state.loading) {
      countLabelEl.textContent = 'Carregando histórico da liderança...';
      tbodyEl.innerHTML = '<tr><td colspan="5" class="py-8 text-center text-slate-400">Carregando registros em tempo real...</td></tr>';
      mobileListEl.innerHTML = '<div class="p-6 text-center text-xs text-slate-400">Carregando registros em tempo real...</div>';
      return;
    }

    countLabelEl.textContent = `${filtered.length} registro(s) exibido(s) de ${state.entries.length} carregado(s)`;

    if (!filtered.length) {
      const emptyMsg = state.entries.length
        ? 'Nenhum registro encontrado com os filtros selecionados.'
        : 'Ainda não há registros salvos. As próximas ações da liderança (Avisos, Escalas, Atividades, Escalas Especiais, Jornada e Reunião Semanal) aparecerão automaticamente aqui.';
      tbodyEl.innerHTML = `<tr><td colspan="5" class="py-8 px-4 text-center text-slate-400">${esc(emptyMsg)}</td></tr>`;
      mobileListEl.innerHTML = `<div class="p-6 text-center text-xs text-slate-400">${esc(emptyMsg)}</div>`;
      return;
    }

    tbodyEl.innerHTML = filtered.map(item => {
      const modInfo = AUDIT_MODULES[item.module] || { label: item.module || 'Sistema', badgeCls: 'bg-slate-800 text-slate-300 border-slate-700' };
      const actInfo = AUDIT_ACTIONS[item.action] || { label: item.action || 'Ação', badgeCls: 'bg-slate-800 text-slate-300 border-slate-700' };
      const roleLbl = ROLE_LABELS[item.actorRole] || '';
      return `
        <tr class="hover:bg-slate-800/40 transition align-top">
          <td class="py-2.5 px-3 font-mono text-[11px] text-slate-300 whitespace-nowrap">
            ${esc(formatEntryDateTime(item))}
          </td>
          <td class="py-2.5 px-3">
            <div class="font-semibold text-slate-100 leading-tight">${esc(item.actorName || 'Liderança')}</div>
            ${roleLbl ? `<div class="text-[10px] text-slate-400 mt-0.5">${esc(roleLbl)}</div>` : ''}
          </td>
          <td class="py-2.5 px-3">
            <span class="inline-block px-2 py-0.5 rounded border text-[10px] font-bold whitespace-nowrap ${modInfo.badgeCls}">
              ${esc(modInfo.label)}
            </span>
          </td>
          <td class="py-2.5 px-3">
            <span class="inline-block px-2 py-0.5 rounded border text-[10px] font-bold whitespace-nowrap ${actInfo.badgeCls}">
              ${esc(actInfo.label)}
            </span>
          </td>
          <td class="py-2.5 px-3 space-y-0.5">
            <div class="font-semibold text-slate-100">${esc(item.summary)}</div>
            ${item.target ? `<div class="text-[10.5px] text-sky-300/90 font-medium">Alvo: ${esc(item.target)}</div>` : ''}
            ${item.details ? `<div class="text-[11px] text-slate-400 break-words">${esc(item.details)}</div>` : ''}
          </td>
        </tr>`;
    }).join('');

    mobileListEl.innerHTML = filtered.map(item => {
      const modInfo = AUDIT_MODULES[item.module] || { label: item.module || 'Sistema', badgeCls: 'bg-slate-800 text-slate-300 border-slate-700' };
      const actInfo = AUDIT_ACTIONS[item.action] || { label: item.action || 'Ação', badgeCls: 'bg-slate-800 text-slate-300 border-slate-700' };
      const roleLbl = ROLE_LABELS[item.actorRole] || '';
      return `
        <div class="p-3.5 space-y-2 text-xs">
          <div class="flex flex-wrap items-center justify-between gap-1.5">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="px-2 py-0.5 rounded border text-[10px] font-bold ${modInfo.badgeCls}">${esc(modInfo.label)}</span>
              <span class="px-2 py-0.5 rounded border text-[10px] font-bold ${actInfo.badgeCls}">${esc(actInfo.label)}</span>
            </div>
            <span class="font-mono text-[10.5px] text-slate-400">${esc(formatEntryDateTime(item))}</span>
          </div>
          <div class="font-semibold text-slate-100">${esc(item.summary)}</div>
          ${item.target ? `<div class="text-[11px] text-sky-300/90">Alvo: ${esc(item.target)}</div>` : ''}
          ${item.details ? `<div class="text-[11px] text-slate-400 break-words">${esc(item.details)}</div>` : ''}
          <div class="text-[10.5px] text-slate-400 pt-1 border-t border-slate-800/70">
            Por <strong class="text-slate-200">${esc(item.actorName || 'Liderança')}</strong>${roleLbl ? ` (${esc(roleLbl)})` : ''}
          </div>
        </div>`;
    }).join('');
  }

  function subscribeLogs() {
    if (typeof unsub === 'function') {
      unsub();
      unsub = null;
    }
    if (!db) {
      state.loading = false;
      render();
      return;
    }
    state.loading = true;
    state.error = null;
    render();

    const q = query(
      collection(db, AUDIT_COLLECTION),
      orderBy('createdAtMs', 'desc'),
      limit(state.limitCount)
    );

    unsub = onSnapshot(q, (snap) => {
      state.loading = false;
      state.error = null;
      state.entries = snap.docs.map(d => ({ ...(d.data() || {}), id: d.id }));
      liveBadgeEl.innerHTML = '<span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span> Tempo real';
      liveBadgeEl.className = 'inline-flex items-center gap-1.5 text-[11px] text-emerald-300 font-semibold';
      render();
    }, (err) => {
      state.loading = false;
      state.error = err;
      liveBadgeEl.innerHTML = '<span class="w-2 h-2 rounded-full bg-amber-400"></span> Aguardando permissão';
      liveBadgeEl.className = 'inline-flex items-center gap-1.5 text-[11px] text-amber-300 font-semibold';
      render();
    });
  }

  function exportFilteredCSV() {
    const rows = getFilteredEntries();
    if (!rows.length) return;
    const header = ['Data/Hora', 'Líder', 'Cargo', 'E-mail', 'Módulo', 'Ação', 'Alvo', 'Resumo', 'Detalhes'];
    const lines = [
      header.map(csvCell).join(';'),
      ...rows.map(r => [
        formatEntryDateTime(r),
        r.actorName || '',
        ROLE_LABELS[r.actorRole] || r.actorRole || '',
        r.actorEmail || '',
        AUDIT_MODULES[r.module]?.label || r.module || '',
        AUDIT_ACTIONS[r.action]?.label || r.action || '',
        r.target || '',
        r.summary || '',
        r.details || ''
      ].map(csvCell).join(';'))
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `logs_lideranca_${toISO(new Date())}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  searchEl.addEventListener('input', (e) => { state.search = e.target.value; render(); });
  modSelectEl.addEventListener('change', (e) => { state.moduleFilter = e.target.value; render(); });
  actSelectEl.addEventListener('change', (e) => { state.actionFilter = e.target.value; render(); });
  actorSelectEl.addEventListener('change', (e) => { state.actorFilter = e.target.value; render(); });
  limitSelectEl.addEventListener('change', (e) => {
    state.limitCount = Number(e.target.value) || 250;
    subscribeLogs();
  });

  container.querySelectorAll('.logs-period-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.periodFilter = btn.dataset.period;
      if (state.periodFilter !== 'custom') {
        state.startISO = '';
        state.endISO = '';
        startEl.value = '';
        endEl.value = '';
      }
      render();
    });
  });

  const onCustomDate = () => {
    state.startISO = startEl.value;
    state.endISO = endEl.value;
    state.periodFilter = (state.startISO || state.endISO) ? 'custom' : 'all';
    render();
  };
  startEl.addEventListener('change', onCustomDate);
  endEl.addEventListener('change', onCustomDate);

  clearBtn.addEventListener('click', () => {
    state.search = '';
    state.moduleFilter = 'todos';
    state.actionFilter = 'todas';
    state.actorFilter = 'todos';
    state.periodFilter = '30d';
    state.startISO = '';
    state.endISO = '';
    searchEl.value = '';
    modSelectEl.value = 'todos';
    actSelectEl.value = 'todas';
    actorSelectEl.value = 'todos';
    startEl.value = '';
    endEl.value = '';
    render();
  });

  exportBtn.addEventListener('click', exportFilteredCSV);

  activeStopper = () => {
    if (typeof unsub === 'function') {
      unsub();
      unsub = null;
    }
  };

  subscribeLogs();
}
