import { esc } from './shared/utils.js';

const TOOLS = [
  {
    id: 'roteadores',
    label: 'Simulador de Roteadores',
    file: 'roteadores.html'
  },
  {
    id: 'terminal',
    label: 'Terminal',
    file: 'terminal.html'
  },
  {
    id: 'compatibilidade_planos',
    label: 'Compatibilidade de Planos',
    file: 'compatibilidade-planos.html'
  }
];

export function initFerramentas(container) {
  if (!container) return;

  let activeToolId = TOOLS[0].id;
  let loadedToolId = '';
  const sessionVer = Date.now();

  container.innerHTML = `
    <div class="space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div id="tools-tabs" class="flex flex-wrap items-center gap-2"></div>
        <a id="tool-open-external" href="./${esc(TOOLS[0].file)}" target="_blank" rel="noopener noreferrer"
          class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
          Abrir em Tela Cheia ↗
        </a>
      </div>

      <div class="w-full rounded-xl overflow-hidden border border-slate-800 bg-slate-950 shadow-xl">
        <iframe id="tool-iframe"
          title="Ferramenta Técnica"
          class="w-full h-[74dvh] sm:h-[80vh] min-h-[480px] md:min-h-[600px] bg-slate-950 border-0"
          loading="lazy"
          referrerpolicy="strict-origin-when-cross-origin"
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals"
          allow="accelerometer; autoplay; clipboard-read; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowfullscreen>
        </iframe>
      </div>
    </div>
  `;

  const tabsEl = container.querySelector('#tools-tabs');
  const iframeEl = container.querySelector('#tool-iframe');
  const extLinkEl = container.querySelector('#tool-open-external');

  function selectTool(id) {
    const tool = TOOLS.find(t => t.id === id) || TOOLS[0];
    activeToolId = tool.id;

    tabsEl.innerHTML = TOOLS.map(t => `
      <button type="button" data-tool="${esc(t.id)}" class="tool-tab-btn px-4 py-2 rounded-lg text-xs transition ${
        t.id === activeToolId
          ? 'font-bold bg-blue-600 text-white'
          : 'font-semibold bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
      }">
        ${esc(t.label)}
      </button>
    `).join('');

    extLinkEl.href = `./${tool.file}`;

    if (loadedToolId !== tool.id) {
      loadedToolId = tool.id;
      iframeEl.src = `./${tool.file}?v=${sessionVer}`;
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
