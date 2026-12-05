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

      <div class="rounded-xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950/30 p-4 sm:p-5 space-y-5 shadow-xl">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
              <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8"></path>
                <path d="M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1"></path>
                <path d="M2 21h20"></path>
                <path d="M7 8v3"></path>
                <path d="M12 8v3"></path>
                <path d="M17 8v3"></path>
                <path d="M7 4h.01"></path>
                <path d="M12 4h.01"></path>
                <path d="M17 4h.01"></path>
              </svg>
            </div>
            <div>
              <h3 class="text-sm sm:text-base font-extrabold text-white tracking-wide uppercase">Mural de Aniversários • Suporte Amazonet</h3>
              <p class="text-xs text-slate-400">Calendário anual da operação organizado por mês</p>
            </div>
          </div>
          <span id="aniv-month-badge" class="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg bg-blue-600/20 border border-blue-500/40 text-blue-300"></span>
        </div>

        <div id="aniv-grid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <p class="col-span-full text-center text-xs text-slate-400 py-8">Carregando aniversariantes...</p>
        </div>
      </div>
    </div>
  `;

  let loaded = false;

  async function carregar(force = false) {
    if (loaded && !force) return;
    const grid = container.querySelector('#aniv-grid');
    const status = container.querySelector('#aniv-status');
    const monthBadge = container.querySelector('#aniv-month-badge');

    const now = new Date();
    const currentMonthIdx = now.getMonth();
    const currentDay = now.getDate();
    monthBadge.textContent = `Mês atual: ${FULL_MONTHS[currentMonthIdx]}`;

    grid.innerHTML = '<p class="col-span-full text-center text-xs text-slate-400 py-8">Carregando dados do Google Sheets...</p>';

    try {
      const res = await fetch(`${ANIV_SHEET_URL}&_=${Date.now()}`);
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

      grid.innerHTML = FULL_MONTHS.map((mes, idx) => {
        const list = byMonth[idx].sort((a, b) => a.day - b.day);
        const isCurrent = idx === currentMonthIdx;
        const cardStyle = isCurrent
          ? 'bg-blue-950/30 border-blue-500/60 ring-1 ring-blue-500/30'
          : 'bg-slate-950/60 border-slate-800 hover:border-slate-700';

        return `
          <div class="rounded-xl border ${cardStyle} p-3.5 min-h-[145px] flex flex-col justify-between transition">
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
          </div>
        `;
      }).join('');

      loaded = true;
      const total = byMonth.reduce((acc, m) => acc + m.length, 0);
      status.textContent = `Sincronizado com Google Sheets • ${total} colaboradores carregados`;
    } catch (err) {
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
