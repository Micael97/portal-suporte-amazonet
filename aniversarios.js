const FULL_MONTHS = [
  'JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO',
  'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'
];

const ANIV_SHEET_URL = "https://docs.google.com/spreadsheets/d/1J6mpxn3e6SjoxKGfFOArk3uEyIp4TSLkMLRgckURQjA/gviz/tq?tqx=out:json&sheet=Anivers%C3%A1rios";

const esc = (str) => String(str || '').replace(/[&<>"']/g, m => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[m]));

function parseBirthDayMonth(cell) {
  if (!cell) return null;
  const text = String(cell.f || cell.v || '').trim();
  const brMatch = text.match(/^(\d{1,2})\/(\d{1,2})/);
  if (brMatch) {
    return { day: parseInt(brMatch[1], 10), month: parseInt(brMatch[2], 10) };
  }
  const gvizMatch = String(cell.v || '').match(/Date\(\d+,(\d+),(\d+)\)/);
  if (gvizMatch) {
    return { day: parseInt(gvizMatch[2], 10), month: parseInt(gvizMatch[1], 10) + 1 };
  }
  return null;
}

export function initAniversarios(container) {
  if (!container) return;

  container.innerHTML = `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span id="aniv-status" class="text-xs text-slate-400">Sincronizado com Google Sheets (aba Aniversários)</span>
        <button id="btn-reload-aniv" type="button" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200">
          Atualizar Mural
        </button>
      </div>

      <div class="mural-frame shadow-2xl">
        <div class="bg-white text-slate-900 border-2 border-slate-900 rounded-2xl p-4 sm:p-6 space-y-5">
          <div class="text-center space-y-2">
            <h2 class="text-4xl sm:text-6xl select-none leading-none">
              <span class="parabens-letter text-purple-300">P</span>
              <span class="parabens-letter text-amber-300">A</span>
              <span class="parabens-letter text-cyan-300">R</span>
              <span class="parabens-letter text-pink-300">A</span>
              <span class="parabens-letter text-rose-300">B</span>
              <span class="parabens-letter text-yellow-300">É</span>
              <span class="parabens-letter text-sky-300">N</span>
              <span class="parabens-letter text-fuchsia-300">S</span>
            </h2>

            <div class="flex items-end justify-center gap-6 sm:gap-12 pt-1">
              <svg viewBox="0 0 90 95" class="w-16 h-16 sm:w-20 sm:h-20" aria-hidden="true">
                <polygon points="45,5 30,28 60,28" fill="#f9a8d4" stroke="#1e293b" stroke-width="2.5"/>
                <circle cx="45" cy="5" r="3.5" fill="#fde047" stroke="#1e293b" stroke-width="2"/>
                <path d="M28,90 C28,48 30,30 45,30 C60,30 62,48 62,90" fill="#ffffff" stroke="#1e293b" stroke-width="3"/>
                <circle cx="38" cy="44" r="2.2" fill="#1e293b"/>
                <circle cx="52" cy="44" r="2.2" fill="#1e293b"/>
                <path d="M40,51 Q45,56 50,51" fill="none" stroke="#1e293b" stroke-width="2.2" stroke-linecap="round"/>
                <path d="M30,66 L10,44" stroke="#1e293b" stroke-width="3" stroke-linecap="round"/>
                <path d="M60,66 L80,44" stroke="#1e293b" stroke-width="3" stroke-linecap="round"/>
              </svg>

              <svg viewBox="0 0 100 95" class="w-20 h-20 sm:w-24 sm:h-24" aria-hidden="true">
                <path d="M50,7 C55,14 55,20 50,23 C45,20 45,14 50,7 Z" fill="#fde047" stroke="#1e293b" stroke-width="2"/>
                <rect x="47" y="23" width="6" height="14" rx="2" fill="#c084fc" stroke="#1e293b" stroke-width="2"/>
                <rect x="26" y="37" width="48" height="20" rx="5" fill="#fef08a" stroke="#1e293b" stroke-width="2.5"/>
                <path d="M26,42 Q34,49 42,42 T58,42 T74,42 L74,37 L26,37 Z" fill="#f472b6" stroke="#1e293b" stroke-width="2"/>
                <rect x="16" y="57" width="68" height="30" rx="7" fill="#38bdf8" stroke="#1e293b" stroke-width="2.5"/>
                <path d="M16,64 Q27,73 38,64 T60,64 T84,64 L84,57 L16,57 Z" fill="#fb7185" stroke="#1e293b" stroke-width="2"/>
              </svg>

              <svg viewBox="0 0 90 95" class="w-16 h-16 sm:w-20 sm:h-20" aria-hidden="true">
                <polygon points="45,5 30,28 60,28" fill="#7dd3fc" stroke="#1e293b" stroke-width="2.5"/>
                <circle cx="45" cy="5" r="3.5" fill="#fde047" stroke="#1e293b" stroke-width="2"/>
                <path d="M28,90 C28,48 30,30 45,30 C60,30 62,48 62,90" fill="#ffffff" stroke="#1e293b" stroke-width="3"/>
                <circle cx="38" cy="44" r="2.2" fill="#1e293b"/>
                <circle cx="52" cy="44" r="2.2" fill="#1e293b"/>
                <path d="M40,51 Q45,56 50,51" fill="none" stroke="#1e293b" stroke-width="2.2" stroke-linecap="round"/>
                <path d="M30,66 L10,44" stroke="#1e293b" stroke-width="3" stroke-linecap="round"/>
                <path d="M60,66 L80,44" stroke="#1e293b" stroke-width="3" stroke-linecap="round"/>
              </svg>
            </div>
          </div>

          <div id="aniv-grid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <p class="col-span-full text-center text-sm text-slate-500 py-6">Carregando aniversariantes...</p>
          </div>
        </div>
      </div>
    </div>
  `;

  let loaded = false;

  async function carregar(force = false) {
    if (loaded && !force) return;
    const grid = container.querySelector('#aniv-grid');
    const status = container.querySelector('#aniv-status');
    grid.innerHTML = '<p class="col-span-full text-center text-sm text-slate-500 py-6">Carregando dados do Google Sheets...</p>';

    try {
      const res = await fetch(ANIV_SHEET_URL);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const raw = await res.text();
      const start = raw.indexOf('{');
      const end = raw.lastIndexOf('}');
      if (start === -1 || end === -1) throw new Error('Resposta inválida da planilha');

      const json = JSON.parse(raw.slice(start, end + 1));
      const rows = json.table?.rows || [];
      const byMonth = Array.from({ length: 12 }, () => []);

      rows.forEach(r => {
        const cells = r.c || [];
        const nome = String(cells[0]?.v || '').trim();
        const cargo = String(cells[1]?.v || '').trim();
        const parsed = parseBirthDayMonth(cells[4]);
        if (!nome || !parsed || parsed.month < 1 || parsed.month > 12) return;
        byMonth[parsed.month - 1].push({ nome, cargo, day: parsed.day });
      });

      const currentMonthIdx = new Date().getMonth();
      const balloonColors = [
        ['#c084fc', '#fb7185', '#38bdf8'],
        ['#4ade80', '#fb923c', '#facc15']
      ];

      grid.innerHTML = FULL_MONTHS.map((mes, idx) => {
        const list = byMonth[idx].sort((a, b) => a.day - b.day);
        const isCurrent = idx === currentMonthIdx;
        const [c1, c2, c3] = balloonColors[idx % 2];
        const cardStyle = isCurrent
          ? 'bg-amber-50 border-amber-500 ring-2 ring-amber-300'
          : 'bg-white border-slate-900';

        return `
          <div class="relative rounded-2xl border-2 ${cardStyle} p-3.5 min-h-[145px] flex flex-col justify-between shadow-sm">
            <div>
              <div class="flex items-center justify-between gap-2 border-b border-slate-200 pb-1.5 mb-2">
                <h3 class="font-extrabold text-sm tracking-wide text-slate-900">${mes}</h3>
                ${isCurrent ? '<span class="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-400 text-slate-900">Mês atual</span>' : ''}
              </div>
              ${list.length
                ? `<ul class="space-y-1.5">
                    ${list.map(p => `
                      <li class="flex items-start gap-2 text-xs leading-snug" title="${esc(p.cargo)}">
                        <span class="shrink-0 font-extrabold text-[11px] px-1.5 py-0.5 rounded bg-pink-100 text-pink-800 border border-pink-200">
                          ${String(p.day).padStart(2, '0')}
                        </span>
                        <span class="font-semibold text-slate-800">${esc(p.nome)}</span>
                      </li>`).join('')}
                  </ul>`
                : '<p class="text-xs text-slate-400 italic pt-2">Sem aniversariantes</p>'
              }
            </div>

            <svg viewBox="0 0 60 36" class="w-10 h-6 self-end mt-2 opacity-90" aria-hidden="true">
              <ellipse cx="16" cy="13" rx="9" ry="11" fill="${c1}" stroke="#1e293b" stroke-width="1.5"/>
              <ellipse cx="30" cy="11" rx="9" ry="11" fill="${c2}" stroke="#1e293b" stroke-width="1.5"/>
              <ellipse cx="44" cy="14" rx="9" ry="11" fill="${c3}" stroke="#1e293b" stroke-width="1.5"/>
              <path d="M16,24 L30,34 M30,22 L30,34 M44,25 L30,34" stroke="#1e293b" stroke-width="1.3"/>
            </svg>
          </div>
        `;
      }).join('');

      loaded = true;
      const total = byMonth.reduce((acc, m) => acc + m.length, 0);
      status.textContent = `Sincronizado com Google Sheets • ${total} colaboradores carregados`;
    } catch (err) {
      grid.innerHTML = `
        <div class="col-span-full bg-rose-50 border border-rose-300 text-rose-900 rounded-xl p-4 text-xs space-y-1">
          <p class="font-bold">Não foi possível ler a aba "Aniversários" do Google Sheets.</p>
          <p>Verifique se a planilha está compartilhada como <strong>Qualquer pessoa com o link (Leitor)</strong>.</p>
          <p class="text-rose-700 opacity-80">Detalhe técnico: ${esc(err.message)}</p>
        </div>`;
      status.textContent = 'Erro ao carregar dados da planilha';
    }
  }

  container.querySelector('#btn-reload-aniv').addEventListener('click', () => carregar(true));
  carregar();
}
