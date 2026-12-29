import {
  doc,
  onSnapshot,
  setDoc
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { esc, getInitials, showPortalToast, writeCache } from './shared/utils.js';
import { fetchGvizTable } from './shared/sheets-api.js';
import { logLeaderAction } from './shared/audit-log.js';

const FULL_MONTHS = [
  'JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO',
  'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'
];

const MONTH_TITLES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

const ANIV_SHEET_URL = "https://docs.google.com/spreadsheets/d/1J6mpxn3e6SjoxKGfFOArk3uEyIp4TSLkMLRgckURQjA/gviz/tq?tqx=out:json&sheet=Anivers%C3%A1rios";
const ANIV_DOC_COLLECTION = 'pops';
const ANIV_DOC_ID = 'aniversarios_mural';
const ANIV_MONTH_CACHE_KEY = 'amz_aniv_all_list_v1';

let activeStopper = null;

export function stopAniversarios() {
  if (typeof activeStopper === 'function') {
    activeStopper();
    activeStopper = null;
  }
}

function injectAnivStyles() {
  if (document.getElementById('aniv-anim-styles')) return;
  const style = document.createElement('style');
  style.id = 'aniv-anim-styles';
  style.textContent = `
    @keyframes anivFloat {
      0%, 100% { transform: translateY(0px) rotate(0deg); }
      50% { transform: translateY(-4px) rotate(2deg); }
    }
    @keyframes anivFlicker {
      0%, 100% { transform: scale(1) rotate(-2deg); opacity: 1; }
      50% { transform: scale(1.12, 0.92) rotate(3deg); opacity: 0.85; }
    }
    @keyframes anivWave {
      0%, 100% { transform: translateY(0px); }
      50% { transform: translateY(-3px); }
    }
    .aniv-balloon-float { animation: anivFloat 3.4s ease-in-out infinite; }
    .aniv-flame { transform-origin: 50px 22px; animation: anivFlicker 0.9s ease-in-out infinite; }
    .aniv-letter {
      display: inline-block;
      font-weight: 900;
      text-shadow: 0 2px 10px rgba(0, 0, 0, 0.5);
      animation: anivWave 2.8s ease-in-out infinite;
    }
    @media (prefers-reduced-motion: reduce) {
      .aniv-balloon-float, .aniv-flame, .aniv-letter {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
}

function parseBirthDayMonth(cell) {
  if (!cell) return null;
  const gvizMatch = String(cell.v || '').match(/Date\(\d+,(\d+),(\d+)(?:,\d+,\d+,\d+)?\)/);
  if (gvizMatch) {
    const month = parseInt(gvizMatch[1], 10) + 1;
    const day = parseInt(gvizMatch[2], 10);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) return { day, month };
    return null;
  }
  const text = String(cell.f || cell.v || '').trim();
  const brMatch = text.match(/^(\d{1,2})\/(\d{1,2})/);
  if (brMatch) {
    const day = parseInt(brMatch[1], 10);
    const month = parseInt(brMatch[2], 10);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) return { day, month };
  }
  return null;
}

function sanitizeAnivList(rawList) {
  return (Array.isArray(rawList) ? rawList : [])
    .map((item, idx) => ({
      id: String(item?.id || `anv_${idx + 1}_${Date.now().toString(36)}`).trim(),
      nome: String(item?.nome || '').trim(),
      cargo: String(item?.cargo || '').trim(),
      day: Number(item?.day),
      month: Number(item?.month)
    }))
    .filter(p => p.nome && Number.isInteger(p.day) && p.day >= 1 && p.day <= 31 && Number.isInteger(p.month) && p.month >= 1 && p.month <= 12)
    .sort((a, b) => a.month - b.month || a.day - b.day || a.nome.localeCompare(b.nome, 'pt-BR'));
}

function renderAnivSkeleton() {
  return Array.from({ length: 6 }).map(() => `
    <div class="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 min-h-[140px] space-y-2.5 animate-pulse">
      <div class="flex items-center justify-between pb-2 border-b border-slate-800">
        <div class="h-3.5 w-24 rounded bg-slate-800"></div>
        <div class="h-3.5 w-6 rounded bg-slate-800"></div>
      </div>
      <div class="h-4 w-3/4 rounded bg-slate-800/80"></div>
      <div class="h-4 w-2/3 rounded bg-slate-800/70"></div>
      <div class="h-4 w-1/2 rounded bg-slate-800/60"></div>
    </div>
  `).join('');
}

export function initAniversarios(arg) {
  stopAniversarios();
  const isElement = arg instanceof HTMLElement;
  const container = isElement ? arg : arg?.container;
  const db = isElement ? null : (arg?.db || null);
  const isLeader = isElement ? false : Boolean(arg?.isLeader);
  const actor = {
    uid: isElement ? '' : (arg?.userUid || ''),
    name: isElement ? '' : (arg?.userName || 'Liderança'),
    email: isElement ? '' : (arg?.userEmail || ''),
    role: isElement ? '' : (arg?.userRole || '')
  };
  if (!container) return;
  injectAnivStyles();

  const letters = [
    { ch: 'P', cls: 'text-purple-400', delay: '0s' },
    { ch: 'A', cls: 'text-amber-300', delay: '0.1s' },
    { ch: 'R', cls: 'text-cyan-300', delay: '0.2s' },
    { ch: 'A', cls: 'text-pink-400', delay: '0.3s' },
    { ch: 'B', cls: 'text-rose-400', delay: '0.4s' },
    { ch: 'É', cls: 'text-yellow-300', delay: '0.5s' },
    { ch: 'N', cls: 'text-sky-400', delay: '0.6s' },
    { ch: 'S', cls: 'text-fuchsia-400', delay: '0.7s' }
  ];

  container.innerHTML = `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <h2 class="text-base font-bold text-white">Aniversariantes do Ano</h2>
          <span id="aniv-status" class="text-xs text-slate-400">Carregando aniversariantes...</span>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          ${isLeader ? `
            <button id="btn-aniv-add" type="button"
              class="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white transition">
              + Novo Aniversariante
            </button>
            <button id="btn-aniv-sync-sheets" type="button"
              class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition"
              title="Puxar lista da planilha Google Sheets">
              Sincronizar Sheets
            </button>
          ` : `
            <button id="btn-reload-aniv" type="button"
              class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
              Atualizar Mural
            </button>
          `}
        </div>
      </div>

      <!-- Destaque compacto do mês atual -->
      <div id="aniv-month-highlight" class="rounded-xl border border-sky-500/35 bg-gradient-to-br from-slate-900 via-slate-900 to-sky-950/35 p-4 sm:p-5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3">
            <svg viewBox="0 0 100 95" class="w-11 h-11 shrink-0" aria-hidden="true">
              <path class="aniv-flame" d="M50,6 C56,14 56,20 50,23 C44,20 44,14 50,6 Z" fill="#fde047" stroke="#f59e0b" stroke-width="1.6"/>
              <rect x="47" y="23" width="6" height="14" rx="2" fill="#c084fc" stroke="#e2e8f0" stroke-width="1.8"/>
              <rect x="26" y="37" width="48" height="20" rx="5" fill="#fef08a" stroke="#e2e8f0" stroke-width="2.2"/>
              <path d="M26,42 Q34,49 42,42 T58,42 T74,42 L74,37 L26,37 Z" fill="#f472b6" stroke="#e2e8f0" stroke-width="1.8"/>
              <rect x="16" y="57" width="68" height="30" rx="7" fill="#38bdf8" stroke="#e2e8f0" stroke-width="2.2"/>
              <path d="M16,64 Q27,73 38,64 T60,64 T84,64 L84,57 L16,57 Z" fill="#fb7185" stroke="#e2e8f0" stroke-width="1.8"/>
            </svg>
            <div>
              <h3 id="aniv-month-title" class="text-sm sm:text-base font-extrabold text-white">Aniversariantes do Mês</h3>
              <p class="text-[11px] text-slate-400">Celebre com os colegas que fazem aniversário neste mês</p>
            </div>
          </div>
          <div class="text-xl sm:text-2xl tracking-wider select-none leading-none" aria-hidden="true">
            ${letters.map(l => `<span class="aniv-letter ${l.cls}" style="animation-delay:${l.delay}">${l.ch}</span>`).join('')}
          </div>
        </div>
        <div id="aniv-month-cards" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          <div class="h-14 rounded-lg bg-slate-800/60 animate-pulse"></div>
          <div class="h-14 rounded-lg bg-slate-800/60 animate-pulse"></div>
        </div>
      </div>

      <!-- Calendário anual completo -->
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-4 sm:p-5 space-y-4">
        <div class="flex items-center justify-between gap-2">
          <h3 class="text-xs font-bold uppercase tracking-wider text-slate-300">Calendário Anual</h3>
          <span class="text-[11px] text-slate-500">Todos os 12 meses</span>
        </div>

        <div id="aniv-grid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          ${renderAnivSkeleton()}
        </div>
      </div>

      ${isLeader ? `
        <!-- Modal Adicionar / Editar Aniversariante -->
        <div id="aniv-modal" class="hidden fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div class="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden">
            <div class="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-950/60">
              <h4 id="aniv-modal-title" class="text-sm font-extrabold text-white">Novo Aniversariante</h4>
              <button id="aniv-modal-close" type="button" class="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold">✕</button>
            </div>
            <form id="aniv-form" class="p-4 space-y-3 text-xs">
              <input type="hidden" id="aniv-id" value="" />
              <div>
                <label for="aniv-nome" class="block text-[11px] font-bold uppercase text-slate-300 mb-1">Nome Completo *</label>
                <input id="aniv-nome" type="text" required placeholder="Ex.: Lucas Mota Bentes"
                  class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-500" />
              </div>
              <div>
                <label for="aniv-cargo" class="block text-[11px] font-bold uppercase text-slate-300 mb-1">Cargo / Setor</label>
                <input id="aniv-cargo" type="text" placeholder="Ex.: Helpdesk, Teleoperador, Liderança"
                  class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-500" />
              </div>
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label for="aniv-day" class="block text-[11px] font-bold uppercase text-slate-300 mb-1">Dia *</label>
                  <input id="aniv-day" type="number" min="1" max="31" required placeholder="1 a 31"
                    class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono focus:outline-none focus:border-sky-500" />
                </div>
                <div>
                  <label for="aniv-month" class="block text-[11px] font-bold uppercase text-slate-300 mb-1">Mês *</label>
                  <select id="aniv-month" required class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-500">
                    ${MONTH_TITLES.map((m, i) => `<option value="${i + 1}">${esc(m)}</option>`).join('')}
                  </select>
                </div>
              </div>
              <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
                <button id="aniv-cancel" type="button" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold">Cancelar</button>
                <button id="aniv-save" type="submit" class="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold">Salvar</button>
              </div>
            </form>
          </div>
        </div>
      ` : ''}
    </div>
  `;

  const grid = container.querySelector('#aniv-grid');
  const status = container.querySelector('#aniv-status');
  const monthTitleEl = container.querySelector('#aniv-month-title');
  const monthCardsEl = container.querySelector('#aniv-month-cards');
  const modalEl = container.querySelector('#aniv-modal');
  const modalTitleEl = container.querySelector('#aniv-modal-title');
  const formEl = container.querySelector('#aniv-form');
  const idEl = container.querySelector('#aniv-id');
  const nomeEl = container.querySelector('#aniv-nome');
  const cargoEl = container.querySelector('#aniv-cargo');
  const dayEl = container.querySelector('#aniv-day');
  const monthEl = container.querySelector('#aniv-month');
  const saveBtn = container.querySelector('#aniv-save');

  let allPeople = [];
  let sourceLabel = 'Firebase';
  let pendingDeleteId = '';
  let busy = false;
  let requestId = 0;
  let disposed = false;
  let unsub = null;

  function syncLocalAnivCache(list) {
    try {
      writeCache(ANIV_MONTH_CACHE_KEY, list.map(p => ({ nome: p.nome, cargo: p.cargo, day: p.day, month: p.month })));
    } catch { /* noop */ }
  }

  function renderAll() {
    const now = new Date();
    const currentMonthIdx = now.getMonth();
    const currentDay = now.getDate();
    const currentMonthLabel = MONTH_TITLES[currentMonthIdx] || FULL_MONTHS[currentMonthIdx];
    const currentMonthNum = String(currentMonthIdx + 1).padStart(2, '0');
    if (monthTitleEl) monthTitleEl.textContent = `Aniversariantes de ${currentMonthLabel}`;

    const byMonth = Array.from({ length: 12 }, () => []);
    allPeople.forEach(p => {
      if (p.month >= 1 && p.month <= 12) byMonth[p.month - 1].push(p);
    });

    const currentMonthList = [...byMonth[currentMonthIdx]].sort((a, b) => a.day - b.day || a.nome.localeCompare(b.nome, 'pt-BR'));
    if (monthCardsEl) {
      if (!currentMonthList.length) {
        monthCardsEl.innerHTML = `
          <div class="col-span-full rounded-lg border border-slate-800 bg-slate-950/50 px-4 py-3 text-xs text-slate-400">
            Nenhum aniversariante cadastrado em ${esc(currentMonthLabel)}.
          </div>`;
      } else {
        monthCardsEl.innerHTML = currentMonthList.map(p => {
          const isToday = p.day === currentDay;
          const cardBorder = isToday
            ? 'border-amber-400/50 bg-amber-500/10'
            : 'border-slate-800 bg-slate-950/65 hover:border-slate-700';
          const avatarCls = isToday
            ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
            : 'bg-sky-500/15 border-sky-400/35 text-sky-200';
          return `
            <div class="flex items-center justify-between gap-2.5 rounded-lg border ${cardBorder} px-3 py-2.5 transition">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="w-8 h-8 rounded-full border ${avatarCls} text-[11px] font-bold flex items-center justify-center shrink-0">
                  ${esc(getInitials(p.nome))}
                </div>
                <div class="min-w-0">
                  <p class="text-xs font-bold text-white truncate">${esc(p.nome)}</p>
                  <p class="text-[10px] text-slate-400 truncate">${esc(p.cargo || 'Equipe Amazonet')}</p>
                </div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                ${isToday ? '<span class="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-amber-500/25 text-amber-300 border border-amber-400/40">Hoje!</span>' : ''}
                <span class="font-mono text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                  isToday
                    ? 'bg-amber-500/20 text-amber-200 border-amber-400/40'
                    : 'bg-slate-800 text-sky-300 border-slate-700'
                }">${String(p.day).padStart(2, '0')}/${currentMonthNum}</span>
              </div>
            </div>`;
        }).join('');
      }
    }

    const balloonColors = [
      ['#c084fc', '#fb7185', '#38bdf8'],
      ['#4ade80', '#fb923c', '#facc15']
    ];

    grid.innerHTML = FULL_MONTHS.map((mes, idx) => {
      const list = [...byMonth[idx]].sort((a, b) => a.day - b.day || a.nome.localeCompare(b.nome, 'pt-BR'));
      const isCurrent = idx === currentMonthIdx;
      const [c1, c2, c3] = balloonColors[idx % 2];
      const cardStyle = isCurrent
        ? 'bg-sky-950/30 border-sky-500/50 ring-1 ring-sky-500/20'
        : 'bg-slate-950/65 border-slate-800 hover:border-slate-700';

      return `
        <div class="relative rounded-xl border ${cardStyle} p-3.5 min-h-[145px] flex flex-col justify-between transition">
          <div>
            <div class="flex items-center justify-between gap-2 border-b border-slate-800 pb-2 mb-2.5">
              <h4 class="font-extrabold text-xs tracking-wider ${isCurrent ? 'text-sky-300' : 'text-slate-200'}">${mes}</h4>
              ${isCurrent
                ? '<span class="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/35">Mês atual</span>'
                : `<span class="text-[10px] font-mono font-semibold text-slate-500">${list.length}</span>`
              }
            </div>
            ${list.length
              ? `<ul class="space-y-1.5">
                  ${list.map(p => {
                    const isToday = isCurrent && p.day === currentDay;
                    const dayBadge = isToday
                      ? 'bg-amber-500/20 text-amber-300 border-amber-400/50'
                      : 'bg-sky-500/15 text-sky-300 border-sky-500/30';
                    const confirming = pendingDeleteId === p.id;
                    return `
                      <li class="flex items-center justify-between gap-2 text-xs leading-snug py-0.5" title="${esc(p.cargo)}">
                        <div class="flex items-center gap-2 min-w-0">
                          <span class="shrink-0 font-mono font-bold text-[11px] px-1.5 py-0.5 rounded border ${dayBadge}">
                            ${String(p.day).padStart(2, '0')}
                          </span>
                          <div class="min-w-0">
                            <p class="font-semibold text-slate-100 truncate">${esc(p.nome)}</p>
                            ${p.cargo ? `<p class="text-[10px] text-slate-400 truncate">${esc(p.cargo)}</p>` : ''}
                          </div>
                        </div>
                        <div class="flex items-center gap-1 shrink-0">
                          ${isToday ? '<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/40">Hoje!</span>' : ''}
                          ${isLeader ? (confirming ? `
                            <button type="button" data-aniv-confirm-del="${esc(p.id)}" class="px-1.5 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-[9px] font-bold text-white">Sim</button>
                            <button type="button" data-aniv-cancel-del="1" class="px-1.5 py-0.5 rounded bg-slate-800 text-[9px] text-slate-300">Não</button>
                          ` : `
                            <button type="button" data-aniv-edit="${esc(p.id)}" title="Editar" class="px-1.5 py-0.5 rounded bg-slate-800/80 hover:bg-slate-700 text-[10px] text-slate-300">✎</button>
                            <button type="button" data-aniv-ask-del="${esc(p.id)}" title="Excluir" class="px-1.5 py-0.5 rounded bg-rose-950/60 hover:bg-rose-900 text-[10px] text-rose-300">✕</button>
                          `) : ''}
                        </div>
                      </li>`;
                  }).join('')}
                </ul>`
              : '<p class="text-xs text-slate-500 italic pt-2">Sem aniversariantes</p>'
            }
          </div>

          <!-- Balões Flutuantes -->
          <svg viewBox="0 0 60 38" class="aniv-balloon-float w-10 h-6 self-end mt-2 opacity-80" style="animation-delay:${(idx % 4) * 0.35}s" aria-hidden="true">
            <ellipse cx="16" cy="13" rx="9" ry="11" fill="${c1}" stroke="#e2e8f0" stroke-width="1.3"/>
            <ellipse cx="30" cy="11" rx="9" ry="11" fill="${c2}" stroke="#e2e8f0" stroke-width="1.3"/>
            <ellipse cx="44" cy="14" rx="9" ry="11" fill="${c3}" stroke="#e2e8f0" stroke-width="1.3"/>
            <path d="M16,24 L30,36 M30,22 L30,36 M44,25 L30,36" stroke="#94a3b8" stroke-width="1.2"/>
          </svg>
        </div>
      `;
    }).join('');

    status.textContent = `Sincronizado com ${sourceLabel} • ${allPeople.length} colaborador(es)`;
  }

  async function persistAniversarios(nextList, auditSummary, action = 'update') {
    const clean = sanitizeAnivList(nextList);
    allPeople = clean;
    sourceLabel = 'Firebase';
    syncLocalAnivCache(clean);
    if (!db) {
      renderAll();
      return;
    }
    await setDoc(doc(db, ANIV_DOC_COLLECTION, ANIV_DOC_ID), {
      items: clean,
      updatedAt: new Date().toISOString(),
      updatedBy: actor.name,
      updatedByEmail: actor.email
    });
    logLeaderAction({
      db,
      module: 'aniversarios',
      action,
      summary: auditSummary,
      target: 'Mural de Aniversários',
      actor
    });
  }

  async function fetchFromSheets(saveToFirebase = false) {
    const myReq = ++requestId;
    if (!allPeople.length) grid.innerHTML = renderAnivSkeleton();
    try {
      const table = await fetchGvizTable(`${ANIV_SHEET_URL}&_=${Date.now()}`);
      if (disposed || myReq !== requestId) return;
      const rows = table.rows || [];
      const parsed = [];
      rows.forEach((r, idx) => {
        const cells = r.c || [];
        const nome = String(cells[0]?.v || '').trim();
        const cargo = String(cells[1]?.v || '').trim();
        const bm = parseBirthDayMonth(cells[4]);
        if (!nome || !bm) return;
        parsed.push({ id: `sh_${idx + 1}`, nome, cargo, day: bm.day, month: bm.month });
      });
      allPeople = sanitizeAnivList(parsed);
      sourceLabel = saveToFirebase ? 'Firebase' : 'Google Sheets';
      syncLocalAnivCache(allPeople);
      if (saveToFirebase && db && isLeader && allPeople.length) {
        await persistAniversarios(allPeople, `Sincronizou ${allPeople.length} aniversariantes do Google Sheets para o Firebase`, 'sync_sheets');
        showPortalToast(`${allPeople.length} aniversariantes sincronizados no Firebase!`, 'success');
      }
      renderAll();
    } catch (err) {
      if (disposed || myReq !== requestId) return;
      if (!allPeople.length) {
        if (monthCardsEl) {
          monthCardsEl.innerHTML = `<div class="col-span-full text-xs text-rose-300">Não foi possível carregar os aniversariantes deste mês.</div>`;
        }
        grid.innerHTML = `
          <div class="col-span-full bg-rose-950/40 border border-rose-800 text-rose-200 rounded-xl p-4 text-xs space-y-1">
            <p class="font-bold">Não foi possível ler a aba "Aniversários" do Google Sheets.</p>
            <p class="text-rose-400/80">Detalhe técnico: ${esc(err.message)}</p>
          </div>`;
        status.textContent = 'Erro ao carregar dados';
      } else {
        showPortalToast(`Erro ao sincronizar Sheets: ${err.message}`, 'error');
      }
    }
  }

  if (isLeader && modalEl) {
    const openModal = (person = null) => {
      if (person) {
        modalTitleEl.textContent = `Editar — ${person.nome}`;
        idEl.value = person.id;
        nomeEl.value = person.nome;
        cargoEl.value = person.cargo || '';
        dayEl.value = String(person.day);
        monthEl.value = String(person.month);
      } else {
        modalTitleEl.textContent = 'Novo Aniversariante';
        idEl.value = '';
        nomeEl.value = '';
        cargoEl.value = '';
        dayEl.value = '';
        monthEl.value = String(new Date().getMonth() + 1);
      }
      modalEl.classList.remove('hidden');
      nomeEl.focus();
    };

    container.querySelector('#btn-aniv-add')?.addEventListener('click', () => openModal(null));
    container.querySelector('#btn-aniv-sync-sheets')?.addEventListener('click', () => fetchFromSheets(true));
    container.querySelector('#aniv-modal-close')?.addEventListener('click', () => modalEl.classList.add('hidden'));
    container.querySelector('#aniv-cancel')?.addEventListener('click', () => modalEl.classList.add('hidden'));
    modalEl.addEventListener('click', (e) => { if (e.target === modalEl) modalEl.classList.add('hidden'); });

    formEl.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (busy) return;
      const nome = nomeEl.value.trim();
      const cargo = cargoEl.value.trim();
      const day = parseInt(dayEl.value, 10);
      const month = parseInt(monthEl.value, 10);
      if (!nome || !(day >= 1 && day <= 31) || !(month >= 1 && month <= 12)) return;

      const editId = idEl.value.trim();
      const next = [...allPeople];
      const entry = {
        id: editId || `anv_${Date.now().toString(36)}`,
        nome,
        cargo,
        day,
        month
      };
      if (editId) {
        const idx = next.findIndex(p => p.id === editId);
        if (idx >= 0) next[idx] = entry;
        else next.push(entry);
      } else {
        next.push(entry);
      }

      busy = true;
      saveBtn.disabled = true;
      saveBtn.textContent = 'Salvando...';
      try {
        await persistAniversarios(
          next,
          `${editId ? 'Editou' : 'Adicionou'} aniversariante ${nome} (${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')})`,
          editId ? 'edit' : 'add'
        );
        if (disposed) return;
        modalEl.classList.add('hidden');
        renderAll();
        showPortalToast(editId ? 'Aniversariante atualizado!' : 'Aniversariante adicionado!', 'success');
      } catch (err) {
        if (!disposed) showPortalToast(`Erro ao salvar: ${err.message}`, 'error');
      } finally {
        busy = false;
        if (!disposed) { saveBtn.disabled = false; saveBtn.textContent = 'Salvar'; }
      }
    });

    grid.addEventListener('click', async (e) => {
      const editBtn = e.target.closest('[data-aniv-edit]');
      if (editBtn) {
        const p = allPeople.find(x => x.id === editBtn.dataset.anivEdit);
        if (p) openModal(p);
        return;
      }
      const askDel = e.target.closest('[data-aniv-ask-del]');
      if (askDel) {
        pendingDeleteId = askDel.dataset.anivAskDel;
        renderAll();
        return;
      }
      if (e.target.closest('[data-aniv-cancel-del]')) {
        pendingDeleteId = '';
        renderAll();
        return;
      }
      const confirmDel = e.target.closest('[data-aniv-confirm-del]');
      if (confirmDel && !busy) {
        const delId = confirmDel.dataset.anivConfirmDel;
        const target = allPeople.find(x => x.id === delId);
        const next = allPeople.filter(x => x.id !== delId);
        busy = true;
        try {
          await persistAniversarios(next, `Removeu aniversariante ${target?.nome || delId}`, 'delete');
          if (disposed) return;
          pendingDeleteId = '';
          renderAll();
          showPortalToast('Aniversariante removido.', 'info');
        } catch (err) {
          if (!disposed) showPortalToast(`Erro ao remover: ${err.message}`, 'error');
        } finally {
          busy = false;
        }
      }
    });
  } else {
    container.querySelector('#btn-reload-aniv')?.addEventListener('click', () => fetchFromSheets(false));
  }

  if (db) {
    unsub = onSnapshot(doc(db, ANIV_DOC_COLLECTION, ANIV_DOC_ID), (snap) => {
      if (disposed) return;
      if (snap.exists() && Array.isArray(snap.data()?.items)) {
        allPeople = sanitizeAnivList(snap.data().items);
        sourceLabel = 'Firebase';
        syncLocalAnivCache(allPeople);
        renderAll();
      } else {
        fetchFromSheets(false);
      }
    }, () => {
      fetchFromSheets(false);
    });
  } else {
    fetchFromSheets(false);
  }

  activeStopper = () => {
    disposed = true;
    requestId++;
    if (typeof unsub === 'function') { unsub(); unsub = null; }
  };
}
