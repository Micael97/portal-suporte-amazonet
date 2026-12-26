import { esc } from './shared/utils.js';

const TOOLS = [
  {
    id: 'roteadores',
    num: '01',
    label: 'Simulador de Roteadores',
    desc: 'Simulação interativa de configuração Wi-Fi, PPPoE e portas de roteadores',
    file: 'roteadores.html'
  },
  {
    id: 'terminal',
    num: '02',
    label: 'Terminal',
    desc: 'Comandos rápidos de diagnóstico de rede e consultas técnicas',
    file: 'terminal.html'
  },
  {
    id: 'compatibilidade_planos',
    num: '03',
    label: 'Compatibilidade de Planos',
    desc: 'Consulta de equipamentos homologados e compatibilidade por plano',
    file: 'compatibilidade-planos.html'
  }
];

export function initFerramentas(container) {
  if (!container) return;

  let activeToolId = TOOLS[0].id;
  let loadedToolId = '';
  const sessionVer = Date.now();

  container.innerHTML = `
    <div class="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
      <div class="flex items-center justify-between gap-2 px-3 sm:px-4 border-b border-slate-800 bg-slate-950/60">
        <div id="tools-tabs" class="flex items-center gap-1 overflow-x-auto overflow-y-hidden whitespace-nowrap amz-no-scrollbar min-w-0"></div>
        <a id="tool-open-external" href="./${esc(TOOLS[0].file)}" target="_blank" rel="noopener noreferrer"
          class="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 my-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-slate-700/80 text-[11px] font-semibold text-slate-200 transition">
          Tela Cheia ↗
        </a>
      </div>

      <div class="px-4 py-1.5 bg-slate-900/90 border-b border-slate-800/80 flex items-center justify-between gap-2 text-[11px] text-slate-400">
        <span id="tool-desc" class="truncate"></span>
        <span id="tool-file-tag" class="hidden sm:inline font-mono text-[10px] text-slate-500 shrink-0"></span>
      </div>

      <div class="w-full bg-slate-950">
        <iframe id="tool-iframe"
          title="Ferramenta Técnica"
          class="w-full h-[74dvh] sm:h-[82vh] min-h-[480px] md:min-h-[600px] bg-slate-950 border-0 block"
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
  const descEl = container.querySelector('#tool-desc');
  const fileTagEl = container.querySelector('#tool-file-tag');
  const iframeEl = container.querySelector('#tool-iframe');
  const extLinkEl = container.querySelector('#tool-open-external');

  function selectTool(id) {
    const tool = TOOLS.find(t => t.id === id) || TOOLS[0];
    activeToolId = tool.id;

    tabsEl.innerHTML = TOOLS.map(t => {
      const active = t.id === activeToolId;
      return `
        <button type="button" data-tool="${esc(t.id)}"
          class="tool-tab-btn inline-flex items-center gap-1.5 px-3 py-2.5 text-xs transition shrink-0 ${
            active
              ? 'border-b-2 border-sky-400 text-white font-semibold'
              : 'border-b-2 border-transparent text-slate-400 hover:text-slate-200 font-medium'
          }">
          <span class="font-mono text-[10px] ${active ? 'text-sky-400' : 'text-slate-500'}">${esc(t.num)}</span>
          <span>${esc(t.label)}</span>
        </button>`;
    }).join('');

    if (descEl) descEl.textContent = tool.desc;
    if (fileTagEl) fileTagEl.textContent = tool.file;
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
