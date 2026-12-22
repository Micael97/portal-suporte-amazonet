import { esc } from './shared/utils.js';
import { fetchGvizTable } from './shared/sheets-api.js';

const FULL_MONTHS = [
  'JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO',
  'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'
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
      50% { transform: translateY(-5px) rotate(2deg); }
    }
    @keyframes anivBounce {
      0%, 100% { transform: translateY(0px); }
      50% { transform: translateY(-6px); }
    }
    @keyframes anivFlicker {
      0%, 100% { transform: scale(1) rotate(-2deg); opacity: 1; }
      50% { transform: scale(1.12, 0.92) rotate(3deg); opacity: 0.85; }
    }
    @keyframes anivWave {
      0%, 100% { transform: translateY(0px); }
      50% { transform: translateY(-4px); }
    }
    .aniv-balloon-float { animation: anivFloat 3.4s ease-in-out infinite; }
    .aniv-stick-left { animation: anivBounce 2.2s ease-in-out infinite; }
    .aniv-stick-right { animation: anivBounce 2.2s ease-in-out 0.4s infinite; }
    .aniv-flame { transform-origin: 50px 22px; animation: anivFlicker 0.9s ease-in-out infinite; }
    .aniv-letter {
      display: inline-block;
      font-weight: 900;
      text-shadow: 0 3px 12px rgba(0, 0, 0, 0.55);
      animation: anivWave 2.6s ease-in-out infinite;
    }
    @media (prefers-reduced-motion: reduce) {
      .aniv-balloon-float, .aniv-stick-left, .aniv-stick-right, .aniv-flame, .aniv-letter {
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

      <div class="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950/40 p-4 sm:p-6 space-y-6 shadow-2xl">
        <!-- CABEÇALHO FESTIVO ANIMADO (TEMA ESCURO) -->
        <div class="text-center space-y-3 border-b border-slate-800/80 pb-5">
          <h3 class="text-3xl sm:text-5xl tracking-wider select-none leading-none">
            ${letters.map(l => `<span class="aniv-letter ${l.cls}" style="animation-delay:${l.delay}">${l.ch}</span>`).join('')}
          </h3>

          <div class="flex items-end justify-center gap-6 sm:gap-12 pt-1">
            <!-- Stick Esquerdo -->
            <svg viewBox="0 0 90 95" class="aniv-stick-left w-16 h-16 sm:w-20 sm:h-20" aria-hidden="true">
              <polygon points="45,5 30,28 60,28" fill="#f472b6" stroke="#e2e8f0" stroke-width="2.2"/>
              <circle cx="45" cy="5" r="3.5" fill="#fde047" stroke="#e2e8f0" stroke-width="1.8"/>
              <path d="M28,90 C28,48 30,30 45,30 C60,30 62,48 62,90" fill="#1e293b" stroke="#e2e8f0" stroke-width="2.8"/>
              <circle cx="38" cy="44" r="2.2" fill="#f8fafc"/>
              <circle cx="52" cy="44" r="2.2" fill="#f8fafc"/>
              <path d="M40,51 Q45,56 50,51" fill="none" stroke="#f8fafc" stroke-width="2.2" stroke-linecap="round"/>
              <path d="M30,66 L10,44" stroke="#e2e8f0" stroke-width="2.8" stroke-linecap="round"/>
              <path d="M60,66 L80,44" stroke="#e2e8f0" stroke-width="2.8" stroke-linecap="round"/>
            </svg>

            <!-- Bolo com Vela Animada -->
            <svg viewBox="0 0 100 95" class="w-20 h-20 sm:w-24 sm:h-24" aria-hidden="true">
              <path class="aniv-flame" d="M50,6 C56,14 56,20 50,23 C44,20 44,14 50,6 Z" fill="#fde047" stroke="#f59e0b" stroke-width="1.6"/>
              <rect x="47" y="23" width="6" height="14" rx="2" fill="#c084fc" stroke="#e2e8f0" stroke-width="1.8"/>
              <rect x="26" y="37" width="48" height="20" rx="5" fill="#fef08a" stroke="#e2e8f0" stroke-width="2.2"/>
              <path d="M26,42 Q34,49 42,42 T58,42 T74,42 L74,37 L26,37 Z" fill="#f472b6" stroke="#e2e8f0" stroke-width="1.8"/>
              <rect x="16" y="57" width="68" height="30" rx="7" fill="#38bdf8" stroke="#e2e8f0" stroke-width="2.2"/>
              <path d="M16,64 Q27,73 38,64 T60,64 T84,64 L84,57 L16,57 Z" fill="#fb7185" stroke="#e2e8f0" stroke-width="1.8"/>
            </svg>

            <!-- Stick Direito -->
            <svg viewBox="0 0 90 95" class="aniv-stick-right w-16 h-16 sm:w-20 sm:h-20" aria-hidden="true">
              <polygon points="45,5 30,28 60,28" fill="#38bdf8" stroke="#e2e8f0" stroke-width="2.2"/>
              <circle cx="45" cy="5" r="3.5" fill="#fde047" stroke="#e2e8f0" stroke-width="1.8"/>
              <path d="M28,90 C28,48 30,30 45,30 C60,30 62,48 62,90" fill="#1e293b" stroke="#e2e8f0" stroke-width="2.8"/>
              <circle cx="38" cy="44" r="2.2" fill="#f8fafc"/>
              <circle cx="52" cy="44" r="2.2" fill="#f8fafc"/>
              <path d="M40,51 Q45,56 50,51" fill="none" stroke="#f8fafc" stroke-width="2.2" stroke-linecap="round"/>
              <path d="M30,66 L10,44" stroke="#e2e8f0" stroke-width="2.8" stroke-linecap="round"/>
              <path d="M60,66 L80,44" stroke="#e2e8f0" stroke-width="2.8" stroke-linecap="round"/>
            </svg>
          </div>
        </div>

        <div id="aniv-grid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <p class="col-span-full text-center text-xs text-slate-400 py-8">Carregando aniversariantes...</p>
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

    const now = new Date();
    const currentMonthIdx = now.getMonth();
    const currentDay = now.getDate();

    grid.innerHTML = '<p class="col-span-full text-center text-xs text-slate-400 py-8">Carregando dados do Google Sheets...</p>';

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

      const balloonColors = [
        ['#c084fc', '#fb7185', '#38bdf8'],
        ['#4ade80', '#fb923c', '#facc15']
      ];

      grid.innerHTML = FULL_MONTHS.map((mes, idx) => {
        const list = byMonth[idx].sort((a, b) => a.day - b.day);
        const isCurrent = idx === currentMonthIdx;
        const [c1, c2, c3] = balloonColors[idx % 2];
        const cardStyle = isCurrent
          ? 'bg-blue-950/35 border-blue-500/70 ring-1 ring-blue-500/30 shadow-lg shadow-blue-950/30'
          : 'bg-slate-950/65 border-slate-800 hover:border-slate-700';

        return `
          <div class="relative rounded-xl border ${cardStyle} p-3.5 min-h-[155px] flex flex-col justify-between transition">
            <div>
              <div class="flex items-center justify-between gap-2 border-b border-slate-800 pb-2 mb-2.5">
                <h4 class="font-extrabold text-xs tracking-wider ${isCurrent ? 'text-blue-300' : 'text-slate-200'}">${mes}</h4>
                ${isCurrent
                  ? '<span class="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-blue-600 text-white">Mês atual</span>'
                  : `<span class="text-[10px] font-semibold text-slate-500">${list.length}</span>`
                }
              </div>
              ${list.length
                ? `<ul class="space-y-1.5">
                    ${list.map(p => {
                      const isToday = isCurrent && p.day === currentDay;
                      const dayBadge = isToday
                        ? 'bg-amber-500/20 text-amber-300 border-amber-400/50'
                        : 'bg-blue-500/15 text-blue-300 border-blue-500/30';
                      return `
                        <li class="flex items-center justify-between gap-2 text-xs leading-snug py-0.5" title="${esc(p.cargo)}">
                          <div class="flex items-center gap-2 min-w-0">
                            <span class="shrink-0 font-bold text-[11px] px-1.5 py-0.5 rounded border ${dayBadge}">
                              ${String(p.day).padStart(2, '0')}
                            </span>
                            <div class="min-w-0">
                              <p class="font-semibold text-slate-100 truncate">${esc(p.nome)}</p>
                              ${p.cargo ? `<p class="text-[10px] text-slate-400 truncate">${esc(p.cargo)}</p>` : ''}
                            </div>
                          </div>
                          ${isToday ? '<span class="shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/40">Hoje</span>' : ''}
                        </li>`;
                    }).join('')}
                  </ul>`
                : '<p class="text-xs text-slate-500 italic pt-2">Sem aniversariantes</p>'
              }
            </div>

            <!-- Balões Flutuantes (Contorno claro para tema escuro) -->
            <svg viewBox="0 0 60 38" class="aniv-balloon-float w-11 h-7 self-end mt-2 opacity-90" style="animation-delay:${(idx % 4) * 0.35}s" aria-hidden="true">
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
