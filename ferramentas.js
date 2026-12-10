const SIMULATORS = [
  {
    id: 'roteadores',
    label: 'Simulador 23 Roteadores',
    file: 'roteadores.html',
    desc: 'Réplica interativa de ONUs e roteadores (Huawei, ZTE, Intelbras, Sumec, KEO e Bridge).'
  },
  {
    id: 'terminal',
    label: 'Terminal PuTTY & OLT',
    file: 'terminal.html',
    desc: 'Simulador de terminal PuTTY, acesso à OLT e os 13 comandos padrão passo a passo.'
  }
];

const esc = (str) => String(str || '').replace(/[&<>"']/g, m => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[m]));

export function initFerramentas(container) {
  if (!container) return;

  let activeToolId = SIMULATORS[0].id;
  let loadedFile = '';

  container.innerHTML = `
    <div class="space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div id="tools-tabs" class="flex flex-wrap items-center gap-2"></div>
        <a id="tool-open-external" href="./${esc(SIMULATORS[0].file)}" target="_blank" rel="noopener noreferrer"
          class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
          Abrir em Tela Cheia ↗
        </a>
      </div>

      <p id="tool-desc" class="text-xs text-slate-400"></p>

      <div class="w-full rounded-xl overflow-hidden border border-slate-800 bg-slate-900 shadow-xl">
        <iframe id="tool-iframe"
          title="Simulador Técnico"
          class="w-full h-[78vh] min-h-[580px] bg-white border-0"
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowfullscreen>
        </iframe>
      </div>
    </div>
  `;

  const tabsEl = container.querySelector('#tools-tabs');
  const descEl = container.querySelector('#tool-desc');
  const iframeEl = container.querySelector('#tool-iframe');
  const extLinkEl = container.querySelector('#tool-open-external');

  function selectTool(id) {
    const tool = SIMULATORS.find(t => t.id === id) || SIMULATORS[0];
    activeToolId = tool.id;

    tabsEl.innerHTML = SIMULATORS.map(t => `
      <button type="button" data-tool="${esc(t.id)}" class="tool-tab-btn px-4 py-2 rounded-lg text-xs transition ${
        t.id === activeToolId
          ? 'font-bold bg-blue-600 text-white'
          : 'font-semibold bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
      }">
        ${esc(t.label)}
      </button>
    `).join('');

    descEl.textContent = tool.desc;
    extLinkEl.href = `./${tool.file}`;

    if (loadedFile !== tool.file) {
      loadedFile = tool.file;
      iframeEl.src = `./${tool.file}`;
    }
  }

  tabsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.tool-tab-btn');
    if (btn && btn.dataset.tool !== activeToolId) {
      selectTool(btn.dataset.tool);
    }
  });

  selectTool(activeToolId);
}
