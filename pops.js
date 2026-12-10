const AREAS = [
  { id: 'todos', label: 'Todos' },
  { id: 'redes', label: 'Redes' },
  { id: 'wifi_rf', label: 'Wi-Fi & RF' },
  { id: 'sac_cs', label: 'SAC / CS' }
];

// Mantidos em ordem numérica (01 a 07) para facilitar expansão futura
const POPS = [
  {
    order: 1,
    id: 'rf_dbm',
    area: 'wifi_rf',
    code: 'POP-RF-01',
    label: 'POP-RF-01 • Potência RF',
    file: 'rf-dbm.html',
    desc: 'Guia POP-RF-01: fundamentos de dB, dBm, dBi, calculadora de EIRP e sinal óptico (CTO até a ONU).',
    keywords: 'rf db dbm dbi eirp potencia sinal optico fibra cto onu atenuacao calculadora'
  },
  {
    order: 2,
    id: 'titularidade',
    area: 'sac_cs',
    code: 'POP-SAC-02',
    label: 'POP-SAC-02 • Titularidade',
    file: 'troca-titularidade.html',
    desc: 'Fluxograma POP-SAC-02: triagem, exceções, fluxo por canal (Chat/Tel/Loja), regras Hubsoft e máscara SAC.',
    keywords: 'sac cs sucesso cliente troca titularidade transferencia contrato titular loja chat telefone hubsoft mascara'
  },
  {
    order: 3,
    id: 'rssi',
    area: 'wifi_rf',
    code: 'POP-WIFI-03',
    label: 'POP-WIFI-03 • RSSI, dBm & SNR',
    file: 'rssi.html',
    desc: 'Guia POP-WIFI-03: intensidade (RSSI/dBm), qualidade (SNR), calculadora interativa e vistoria por cômodo.',
    keywords: 'wifi rssi dbm snr ruido intensidade qualidade sinal calculadora vistoria comodo cobertura'
  },
  {
    order: 4,
    id: 'wifi',
    area: 'wifi_rf',
    code: 'POP-WIFI-04',
    label: 'POP-WIFI-04 • Redes Wi-Fi',
    file: 'wifi.html',
    desc: 'Guia POP-WIFI-04: diferenças entre 2.4, 5 e 6 GHz, evolução Wi-Fi 1–7, Band Steering e vídeos.',
    keywords: 'wifi redes 2.4 5 6 ghz frequencia band steering canal interferencia padrao wifi 6 wifi 7'
  },
  {
    order: 5,
    id: 'latencia',
    area: 'redes',
    code: 'POP-REDE-05',
    label: 'POP-REDE-05 • Ping & Latência',
    file: 'latencia.html',
    desc: 'Guia POP-REDE-05 sobre latência, PING, RTT, TTFB, Throughput e diagnóstico de lag.',
    keywords: 'rede ping latencia rtt ttfb throughput lag jogos perda pacote oscilacao ms'
  },
  {
    order: 6,
    id: 'velocidade',
    area: 'redes',
    code: 'POP-REDE-06',
    label: 'POP-REDE-06 • Velocidade',
    file: 'velocidade.html',
    desc: 'Guia POP-REDE-06, tabelas de referência e auditoria de SpeedTest (Download, Upload, Ping e Jitter).',
    keywords: 'rede velocidade lentidao speedtest download upload ping jitter cabo gigabit fast banda plano'
  },
  {
    order: 7,
    id: 'led_los',
    area: 'redes',
    code: 'POP-REDE-07',
    label: 'POP-REDE-07 • LEDs & LOS',
    file: 'led-los.html',
    desc: 'Guia POP-REDE-07: diagnóstico de LEDs (ONU, Roteador e Mesh), LOS fixo vs. piscando e máscara Hubsoft.',
    keywords: 'rede led leds los pon luz vermelha piscando fixo sem internet fibra rompida onu roteador mesh hubsoft'
  }
].sort((a, b) => a.order - b.order);

const esc = (str) => String(str || '').replace(/[&<>"']/g, m => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[m]));

const norm = (str) => String(str || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/\s+/g, ' ')
  .trim();

export function initPops(arg) {
  const container = (arg && arg.nodeType === 1) ? arg : arg?.container;
  if (!container) return;

  let activeArea = 'todos';
  let searchQuery = '';
  let activePopId = POPS[0].id;
  let loadedFile = '';

  container.innerHTML = `
    <div class="space-y-3">
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-3 space-y-3">
        <!-- Nível 1: Filtro por área + busca rápida + tela cheia -->
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div id="pops-areas" class="flex flex-wrap items-center gap-1.5"></div>

          <div class="flex flex-wrap items-center gap-2">
            <div class="relative flex items-center">
              <input id="pops-search" type="text" placeholder="Buscar POP, código ou tema..."
                class="w-48 sm:w-60 pl-3 pr-7 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500" />
              <button id="pops-clear-search" type="button" title="Limpar busca"
                class="hidden absolute right-2 text-slate-400 hover:text-white text-xs font-bold">✕</button>
            </div>

            <a id="pop-open-external" href="./${esc(POPS[0].file)}" target="_blank" rel="noopener noreferrer"
              class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
              Abrir em Tela Cheia ↗
            </a>
          </div>
        </div>

        <!-- Nível 2: Lista de POPs filtrados em ordem numérica -->
        <div id="pops-tabs" class="flex flex-wrap items-center gap-2"></div>

        <p id="pop-desc" class="text-xs text-slate-400"></p>
      </div>

      <!-- Estado vazio quando busca não encontra correspondência -->
      <div id="pops-empty" class="hidden rounded-xl border border-amber-800/70 bg-amber-950/30 p-8 text-center space-y-2">
        <p class="text-xs font-bold text-amber-200">Nenhum POP encontrado para este filtro.</p>
        <p class="text-[11px] text-slate-400">Tente buscar pelo código (ex.: POP-REDE-07), tema (ex.: LOS, Wi-Fi, titularidade) ou volte para "Todos".</p>
        <button id="pops-reset-btn" type="button"
          class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
          Limpar filtros
        </button>
      </div>

      <!-- Visualizador do POP -->
      <div id="pop-frame-wrap" class="w-full rounded-xl overflow-hidden border border-slate-800 bg-slate-900 shadow-xl">
        <iframe id="pop-iframe"
          title="POP / Manual Operacional"
          class="w-full h-[78vh] min-h-[580px] bg-white border-0"
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowfullscreen>
        </iframe>
      </div>
    </div>
  `;

  const areasEl = container.querySelector('#pops-areas');
  const tabsEl = container.querySelector('#pops-tabs');
  const descEl = container.querySelector('#pop-desc');
  const searchEl = container.querySelector('#pops-search');
  const clearSearchEl = container.querySelector('#pops-clear-search');
  const extLinkEl = container.querySelector('#pop-open-external');
  const emptyEl = container.querySelector('#pops-empty');
  const resetBtnEl = container.querySelector('#pops-reset-btn');
  const frameWrapEl = container.querySelector('#pop-frame-wrap');
  const iframeEl = container.querySelector('#pop-iframe');

  function getFilteredPops() {
    const q = norm(searchQuery);
    return POPS.filter(p => {
      const matchArea = activeArea === 'todos' || p.area === activeArea;
      if (!matchArea) return false;
      if (!q) return true;
      const hay = norm(`${p.code} ${p.label} ${p.desc} ${p.keywords}`);
      return q.split(' ').every(term => hay.includes(term));
    });
  }

  function renderAreas() {
    areasEl.innerHTML = AREAS.map(area => {
      const count = area.id === 'todos'
        ? POPS.length
        : POPS.filter(p => p.area === area.id).length;
      const isActive = area.id === activeArea;
      return `
        <button type="button" data-area="${esc(area.id)}" class="pop-area-btn px-3.5 py-1.5 rounded-lg text-xs transition flex items-center gap-2 ${
          isActive
            ? 'font-bold bg-blue-600 text-white'
            : 'font-semibold bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800'
        }">
          <span>${esc(area.label)}</span>
          <span class="px-1.5 py-0.5 rounded text-[10px] ${isActive ? 'bg-blue-700 text-blue-100' : 'bg-slate-800 text-slate-400'}">${count}</span>
        </button>
      `;
    }).join('');
  }

  function render() {
    renderAreas();
    clearSearchEl.classList.toggle('hidden', !searchQuery);

    const filtered = getFilteredPops();

    if (!filtered.length) {
      tabsEl.innerHTML = '';
      descEl.textContent = '';
      extLinkEl.classList.add('hidden');
      frameWrapEl.classList.add('hidden');
      emptyEl.classList.remove('hidden');
      return;
    }

    emptyEl.classList.add('hidden');
    frameWrapEl.classList.remove('hidden');
    extLinkEl.classList.remove('hidden');

    const current = filtered.find(p => p.id === activePopId) || filtered[0];
    activePopId = current.id;

    tabsEl.innerHTML = filtered.map(p => `
      <button type="button" data-pop="${esc(p.id)}" class="pop-tab-btn px-3 py-1.5 rounded-lg text-xs transition ${
        p.id === activePopId
          ? 'font-bold bg-slate-800 text-blue-300 border border-blue-500/60'
          : 'font-semibold bg-slate-950/70 text-slate-400 border border-slate-800 hover:bg-slate-800 hover:text-slate-200'
      }">
        ${esc(p.label)}
      </button>
    `).join('');

    descEl.textContent = current.desc;
    extLinkEl.href = `./${current.file}`;

    // Evita recarregar o iframe se o POP selecionado não mudou (preserva calculadoras preenchidas)
    if (loadedFile !== current.file) {
      loadedFile = current.file;
      iframeEl.src = `./${current.file}`;
    }
  }

  areasEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.pop-area-btn');
    if (btn && btn.dataset.area !== activeArea) {
      activeArea = btn.dataset.area;
      render();
    }
  });

  tabsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.pop-tab-btn');
    if (btn && btn.dataset.pop !== activePopId) {
      activePopId = btn.dataset.pop;
      render();
    }
  });

  searchEl.addEventListener('input', (e) => {
    searchQuery = e.target.value.trim();
    render();
  });

  clearSearchEl.addEventListener('click', () => {
    searchQuery = '';
    searchEl.value = '';
    render();
    searchEl.focus();
  });

  resetBtnEl.addEventListener('click', () => {
    activeArea = 'todos';
    searchQuery = '';
    searchEl.value = '';
    render();
  });

  render();
}

export function stopPops() {}
