const CATEGORIES = [
  { id: 'simuladores', label: 'Simuladores' },
  { id: 'documentacao', label: 'Documentação (POPs / Manuais)' }
];

const TOOLS = [
  // SIMULADORES
  {
    id: 'roteadores',
    category: 'simuladores',
    label: 'Simulador 23 Roteadores',
    file: 'roteadores.html',
    desc: 'Réplica interativa de ONUs e roteadores (Huawei, ZTE, Intelbras, Sumec, KEO e Bridge).'
  },
  {
    id: 'terminal',
    category: 'simuladores',
    label: 'Terminal PuTTY & OLT',
    file: 'terminal.html',
    desc: 'Simulador de terminal PuTTY, acesso à OLT e os 13 comandos padrão passo a passo.'
  },

  // DOCUMENTAÇÃO (POPs / MANUAIS)
  {
    id: 'velocidade',
    category: 'documentacao',
    label: 'POP-REDE-06 • Velocidade',
    file: 'velocidade.html',
    desc: 'Guia POP-REDE-06, tabelas de referência e auditoria de SpeedTest (Download, Upload, Ping e Jitter).'
  },
  {
    id: 'latencia',
    category: 'documentacao',
    label: 'POP-REDE-05 • Ping & Latência',
    file: 'latencia.html',
    desc: 'Guia POP-REDE-05 sobre latência, PING, RTT, TTFB, Throughput e diagnóstico de lag.'
  },
  {
    id: 'led_los',
    category: 'documentacao',
    label: 'POP-REDE-07 • LEDs & LOS',
    file: 'led-los.html',
    desc: 'Guia POP-REDE-07: diagnóstico de LEDs (ONU, Roteador e Mesh), LOS fixo vs. piscando e máscara Hubsoft.'
  },
  {
    id: 'wifi',
    category: 'documentacao',
    label: 'POP-WIFI-04 • Redes Wi-Fi',
    file: 'wifi.html',
    desc: 'Guia POP-WIFI-04: diferenças entre 2.4, 5 e 6 GHz, evolução Wi-Fi 1–7, Band Steering e vídeos.'
  },
  {
    id: 'rssi',
    category: 'documentacao',
    label: 'POP-WIFI-03 • RSSI, dBm & SNR',
    file: 'rssi.html',
    desc: 'Guia POP-WIFI-03: intensidade (RSSI/dBm), qualidade (SNR), calculadora interativa e vistoria por cômodo.'
  },
  {
    id: 'rf_dbm',
    category: 'documentacao',
    label: 'POP-RF-01 • Potência RF',
    file: 'rf-dbm.html',
    desc: 'Guia POP-RF-01: fundamentos de dB, dBm, dBi, calculadora de EIRP e sinal óptico (CTO até a ONU).'
  },
  {
    id: 'titularidade',
    category: 'documentacao',
    label: 'POP-SAC-02 • Titularidade',
    file: 'troca-titularidade.html',
    desc: 'Fluxograma POP-SAC-02: triagem, exceções, fluxo por canal (Chat/Tel/Loja), regras Hubsoft e máscara SAC.'
  }
];

const esc = (str) => String(str || '').replace(/[&<>"']/g, m => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[m]));

export function initFerramentas(container) {
  if (!container) return;

  let activeCategory = CATEGORIES[0].id;
  let activeToolId = TOOLS.find(t => t.category === activeCategory)?.id || TOOLS[0].id;

  container.innerHTML = `
    <div class="space-y-3">
      <!-- NÍVEL 1: CATEGORIAS (SIMULADORES vs. DOCUMENTAÇÃO) -->
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div id="tools-categories" class="flex flex-wrap items-center gap-2"></div>
        <a id="tool-open-external" href="./${esc(TOOLS[0].file)}" target="_blank" rel="noopener noreferrer"
          class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
          Abrir em Tela Cheia ↗
        </a>
      </div>

      <!-- NÍVEL 2: ITENS DA CATEGORIA SELECIONADA -->
      <div id="tools-tabs" class="flex flex-wrap items-center gap-2"></div>

      <p id="tool-desc" class="text-xs text-slate-400"></p>

      <div class="w-full rounded-xl overflow-hidden border border-slate-800 bg-slate-900 shadow-xl">
        <iframe id="tool-iframe"
          title="Ferramenta Técnica"
          class="w-full h-[78vh] min-h-[580px] bg-white border-0"
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowfullscreen>
        </iframe>
      </div>
    </div>
  `;

  const categoriesEl = container.querySelector('#tools-categories');
  const tabsEl = container.querySelector('#tools-tabs');
  const descEl = container.querySelector('#tool-desc');
  const iframeEl = container.querySelector('#tool-iframe');
  const extLinkEl = container.querySelector('#tool-open-external');

  function renderCategories() {
    categoriesEl.innerHTML = CATEGORIES.map(cat => {
      const count = TOOLS.filter(t => t.category === cat.id).length;
      const isActive = cat.id === activeCategory;
      return `
        <button data-category="${esc(cat.id)}" class="tool-cat-btn px-4 py-2 rounded-lg text-xs transition flex items-center gap-2 ${
          isActive
            ? 'font-bold bg-blue-600 text-white'
            : 'font-semibold bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
        }">
          <span>${esc(cat.label)}</span>
          <span class="px-1.5 py-0.5 rounded text-[10px] ${isActive ? 'bg-blue-700 text-blue-100' : 'bg-slate-800 text-slate-400'}">${count}</span>
        </button>
      `;
    }).join('');
  }

  function selectTool(id) {
    const filtered = TOOLS.filter(t => t.category === activeCategory);
    const tool = filtered.find(t => t.id === id) || filtered[0] || TOOLS[0];
    activeToolId = tool.id;

    tabsEl.innerHTML = filtered.map(t => `
      <button data-tool="${esc(t.id)}" class="tool-tab-btn px-3.5 py-1.5 rounded-lg text-xs transition ${
        t.id === activeToolId
          ? 'font-bold bg-slate-800 text-blue-300 border border-blue-500/60'
          : 'font-semibold bg-slate-950/70 text-slate-400 border border-slate-800 hover:bg-slate-800 hover:text-slate-200'
      }">
        ${esc(t.label)}
      </button>
    `).join('');

    descEl.textContent = tool.desc;
    extLinkEl.href = `./${tool.file}`;
    iframeEl.src = `./${tool.file}`;
  }

  function selectCategory(catId) {
    activeCategory = catId;
    renderCategories();
    const firstInCat = TOOLS.find(t => t.category === activeCategory);
    selectTool(firstInCat ? firstInCat.id : TOOLS[0].id);
  }

  categoriesEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.tool-cat-btn');
    if (btn && btn.dataset.category !== activeCategory) {
      selectCategory(btn.dataset.category);
    }
  });

  tabsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.tool-tab-btn');
    if (btn && btn.dataset.tool !== activeToolId) {
      selectTool(btn.dataset.tool);
    }
  });

  selectCategory(activeCategory);
}
