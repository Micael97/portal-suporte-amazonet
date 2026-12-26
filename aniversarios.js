import { esc, getInitials } from './shared/utils.js';
import { fetchGvizTable } from './shared/sheets-api.js';

const FULL_MONTHS = [
  'JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO',
  'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'
];

const MONTH_TITLES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

const ANIV_SHEET_URL = "https://docs.google.com/spreadsheets/d/1J6mpxn3e6SjoxKGfFOArk3uEyIp4TSLkMLRgckURQjA/gviz/tq?tqx=out:json&sheet=Anivers%C3%A1rios";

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

export function initAniversarios(container) {
  stopAniversarios();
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
          <span id="aniv-status" class="text-xs text-slate-400">Sincronizado com Google Sheets (aba Aniversários)</span>
        </div>
        <button id="btn-reload-aniv" type="button"
          class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
          Atualizar Mural
        </button>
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
    </div>
  `;

  let loaded = false;
  let requestId = 0;
  let disposed = false;

  activeStopper = () => {
    disposed = true;
    requestId++;
  };

  async function carregar(force = false) {
    if (loaded && !force) return;
    const myReq = ++requestId;
    const grid = container.querySelector('#aniv-grid');
    const status = container.querySelector('#aniv-status');
    const monthTitleEl = container.querySelector('#aniv-month-title');
    const monthCardsEl = container.querySelector('#aniv-month-cards');

    const now = new Date();
    const currentMonthIdx = now.getMonth();
    const currentDay = now.getDate();
    const currentMonthLabel = MONTH_TITLES[currentMonthIdx] || FULL_MONTHS[currentMonthIdx];
    const currentMonthNum = String(currentMonthIdx + 1).padStart(2, '0');

    if (monthTitleEl) monthTitleEl.textContent = `Aniversariantes de ${currentMonthLabel}`;
    grid.innerHTML = renderAnivSkeleton();

    try {
      const table = await fetchGvizTable(`${ANIV_SHEET_URL}&_=${Date.now()}`);
      if (disposed || myReq !== requestId) return;
      const rows = table.rows || [];
      const byMonth = Array.from({ length: 12 }, () => []);

      rows.forEach(r => {
        const cells = r.c || [];
        const nome = String(cells[0]?.v || '').trim();
        const cargo = String(cells[1]?.v || '').trim();
        const parsed = parseBirthDayMonth(cells[4]);
        if (!nome || !parsed || parsed.month < 1 || parsed.month > 12) return;
        byMonth[parsed.month - 1].push({ nome, cargo, day: parsed.day });
      });

      const currentMonthList = [...byMonth[currentMonthIdx]].sort((a, b) => a.day - b.day);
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
        const list = byMonth[idx].sort((a, b) => a.day - b.day);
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
                          ${isToday ? '<span class="shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/40">Hoje!</span>' : ''}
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

      loaded = true;
      const total = byMonth.reduce((acc, m) => acc + m.length, 0);
      status.textContent = `Sincronizado com Google Sheets • ${total} colaboradores carregados`;
    } catch (err) {
      if (disposed || myReq !== requestId) return;
      if (monthCardsEl) {
        monthCardsEl.innerHTML = `<div class="col-span-full text-xs text-rose-300">Não foi possível carregar os aniversariantes de ${esc(currentMonthLabel)}.</div>`;
      }
      grid.innerHTML = `
        <div class="col-span-full bg-rose-950/40 border border-rose-800 text-rose-200 rounded-xl p-4 text-xs space-y-1">
          <p class="font-bold">Não foi possível ler a aba "Aniversários" do Google Sheets.</p>
          <p class="text-rose-300/80">Verifique se a planilha está compartilhada como <strong>Qualquer pessoa com o link (Leitor)</strong>.</p>
          <p class="text-rose-400/80">Detalhe técnico: ${esc(err.message)}</p>
        </div>`;
      status.textContent = 'Erro ao carregar dados da planilha';
    }
  }

  container.querySelector('#btn-reload-aniv').addEventListener('click', () => carregar(true));
  carregar();
}
