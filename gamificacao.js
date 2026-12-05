const PANELS = [
  {
    id: 'teleoperadores',
    label: 'Gamificação Teleoperadores',
    url: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vR5Ao0V0RvT69fgbL_0GXG8p2hiDJLZVqOEdaeq0kPTAmK-eOXlciKu66Vwir8azGUILYyeXIhAm6TV/pubhtml?gid=1153310090&single=true&widget=false&headers=false&chrome=false',
    desc: 'Acompanhamento e ranking da equipe de Teleoperadores (atualização via Google Sheets).'
  },
  {
    id: 'helpdesk',
    label: 'Gamificação Helpdesk',
    url: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vR5Ao0V0RvT69fgbL_0GXG8p2hiDJLZVqOEdaeq0kPTAmK-eOXlciKu66Vwir8azGUILYyeXIhAm6TV/pubhtml?gid=1676522043&single=true&widget=false&headers=false&chrome=false',
    desc: 'Acompanhamento e ranking da equipe de Helpdesk (atualização via Google Sheets).'
  }
];

const esc = (str) => String(str || '').replace(/[&<>"']/g, m => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[m]));

export function initGamificacao(container) {
  if (!container) return;

  let activeId = PANELS[0].id;

  container.innerHTML = `
    <div class="space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div id="gamif-tabs" class="flex flex-wrap items-center gap-2"></div>
        <a id="gamif-open-external" href="#" target="_blank" rel="noopener noreferrer"
          class="hidden px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200">
          Abrir em Tela Cheia ↗
        </a>
      </div>

      <p id="gamif-desc" class="text-xs text-slate-400"></p>

      <div id="gamif-body" class="w-full rounded-xl overflow-hidden border border-slate-800 bg-slate-900 shadow-xl"></div>
    </div>
  `;

  const tabsEl = container.querySelector('#gamif-tabs');
  const descEl = container.querySelector('#gamif-desc');
  const bodyEl = container.querySelector('#gamif-body');
  const extLinkEl = container.querySelector('#gamif-open-external');

  function selectPanel(id) {
    const panel = PANELS.find(p => p.id === id) || PANELS[0];
    activeId = panel.id;

    tabsEl.innerHTML = PANELS.map(p => `
      <button data-panel="${esc(p.id)}" class="gamif-tab-btn px-4 py-2 rounded-lg text-xs transition ${
        p.id === activeId
          ? 'font-bold bg-blue-600 text-white'
          : 'font-semibold bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
      }">
        ${esc(p.label)}
      </button>
    `).join('');

    descEl.textContent = panel.desc;

    if (!panel.url) {
      extLinkEl.classList.add('hidden');
      bodyEl.innerHTML = `
        <div class="p-8 text-center space-y-2">
          <p class="text-sm font-semibold text-slate-300">${esc(panel.label)} em configuração</p>
          <p class="text-xs text-slate-500">Adicione o link <code>pubhtml</code> da planilha no arquivo <code>gamificacao.js</code> para ativar este painel.</p>
        </div>
      `;
      return;
    }

    const sep = panel.url.includes('?') ? '&' : '?';
    extLinkEl.href = panel.url;
    extLinkEl.classList.remove('hidden');

    bodyEl.innerHTML = `
      <iframe
        title="${esc(panel.label)}"
        src="${esc(panel.url)}${sep}v=${Date.now()}"
        class="w-full h-[860px] min-h-[860px] bg-white border-0"
        loading="lazy">
      </iframe>
    `;
  }

  tabsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.gamif-tab-btn');
    if (btn && btn.dataset.panel !== activeId) {
      selectPanel(btn.dataset.panel);
    }
  });

  selectPanel(activeId);
}
