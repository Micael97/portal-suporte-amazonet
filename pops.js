const AREAS = [
  { id: 'todos', label: 'Todos' },
  { id: 'redes', label: 'Redes' },
  { id: 'wifi_rf', label: 'Wi-Fi & RF' },
  { id: 'sac_cs', label: 'SAC / CS' }
];

// Manuais técnicos exibidos na sub-aba "Manual" (em ordem numérica 01 a 07)
const MANUALS = [
  {
    order: 1,
    id: 'rf_dbm',
    area: 'wifi_rf',
    code: 'MANUAL-RF-01',
    label: 'MANUAL-RF-01 • Potência RF',
    file: 'rf-dbm.html',
    desc: 'Manual RF-01: fundamentos de dB, dBm, dBi, calculadora de EIRP e sinal óptico (CTO até a ONU).',
    keywords: 'manual rf 01 db dbm dbi eirp potencia sinal optico fibra cto onu atenuacao calculadora'
  },
  {
    order: 2,
    id: 'titularidade',
    area: 'sac_cs',
    code: 'MANUAL-SAC-02',
    label: 'MANUAL-SAC-02 • Titularidade',
    file: 'troca-titularidade.html',
    desc: 'Manual SAC-02: triagem, exceções, fluxo por canal (Chat/Tel/Loja), regras Hubsoft e máscara SAC.',
    keywords: 'manual sac cs 02 sucesso cliente troca titularidade transferencia contrato titular loja chat telefone hubsoft mascara'
  },
  {
    order: 3,
    id: 'rssi',
    area: 'wifi_rf',
    code: 'MANUAL-WIFI-03',
    label: 'MANUAL-WIFI-03 • RSSI, dBm & SNR',
    file: 'rssi.html',
    desc: 'Manual WIFI-03: intensidade (RSSI/dBm), qualidade (SNR), calculadora interativa e vistoria por cômodo.',
    keywords: 'manual wifi 03 rssi dbm snr ruido intensidade qualidade sinal calculadora vistoria comodo cobertura'
  },
  {
    order: 4,
    id: 'wifi',
    area: 'wifi_rf',
    code: 'MANUAL-WIFI-04',
    label: 'MANUAL-WIFI-04 • Redes Wi-Fi',
    file: 'wifi.html',
    desc: 'Manual WIFI-04: diferenças entre 2.4, 5 e 6 GHz, evolução Wi-Fi 1–7, Band Steering e vídeos.',
    keywords: 'manual wifi 04 redes 2.4 5 6 ghz frequencia band steering canal interferencia padrao wifi 6 wifi 7'
  },
  {
    order: 5,
    id: 'latencia',
    area: 'redes',
    code: 'MANUAL-REDE-05',
    label: 'MANUAL-REDE-05 • Ping & Latência',
    file: 'latencia.html',
    desc: 'Manual REDE-05: latência, PING, RTT, TTFB, Throughput e diagnóstico de lag.',
    keywords: 'manual rede 05 ping latencia rtt ttfb throughput lag jogos perda pacote oscilacao ms'
  },
  {
    order: 6,
    id: 'velocidade',
    area: 'redes',
    code: 'MANUAL-REDE-06',
    label: 'MANUAL-REDE-06 • Velocidade',
    file: 'velocidade.html',
    desc: 'Manual REDE-06: tabelas de referência e auditoria de SpeedTest (Download, Upload, Ping e Jitter).',
    keywords: 'manual rede 06 velocidade lentidao speedtest download upload ping jitter cabo gigabit fast banda plano'
  },
  {
    order: 7,
    id: 'led_los',
    area: 'redes',
    code: 'MANUAL-REDE-07',
    label: 'MANUAL-REDE-07 • LEDs & LOS',
    file: 'led-los.html',
    desc: 'Manual REDE-07: diagnóstico de LEDs (ONU, Roteador e Mesh), LOS fixo vs. piscando e máscara Hubsoft.',
    keywords: 'manual rede 07 led leds los pon luz vermelha piscando fixo sem internet fibra rompida onu roteador mesh hubsoft'
  }
].sort((a, b) => a.order - b.order);

import { esc, norm } from './shared/utils.js';

export function initPops(arg) {
  const container = (arg && arg.nodeType === 1) ? arg : arg?.container;
  if (!container) return;

  let activeSubtab = 'manual';
  let activeArea = 'todos';
  let searchQuery = '';
  let activeManualId = MANUALS[0].id;
  let loadedFile = '';
  const sessionVer = Date.now();

  container.innerHTML = `
    <div class="space-y-4">
      <!-- Barra de Sub-abas: POP vs. Manual -->
      <div id="pops-subtabs" class="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-3">
        <button type="button" data-subtab="pop"
          class="pops-subtab-btn px-4 py-2 rounded-lg text-xs transition flex items-center gap-2">
          <span>POP</span>
          <span class="px-1.5 py-0.5 rounded text-[10px] bg-amber-950/70 border border-amber-700/60 text-amber-300 font-bold">Em breve</span>
        </button>
        <button type="button" data-subtab="manual"
          class="pops-subtab-btn px-4 py-2 rounded-lg text-xs transition flex items-center gap-2">
          <span>Manual</span>
          <span class="px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-slate-200 font-bold">${MANUALS.length}</span>
        </button>
      </div>

      <!-- SUB-ABA 1: POP (Vazia / Em Construção) -->
      <section id="pops-view-pop" class="hidden">
        <div class="rounded-xl border border-slate-800 bg-slate-900 p-10 text-center flex flex-col items-center justify-center min-h-[340px] space-y-3">
          <div class="w-12 h-12 rounded-full bg-amber-950/60 border border-amber-700/70 flex items-center justify-center text-amber-300">
            <svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
              <polyline points="14 2 14 8 20 8"></polyline>
              <line x1="16" y1="13" x2="8" y2="13"></line>
              <line x1="16" y1="17" x2="8" y2="17"></line>
            </svg>
          </div>
          <span class="px-3 py-1 rounded-full bg-amber-950/70 border border-amber-700/80 text-amber-300 text-xs font-extrabold uppercase tracking-wider">
            Em Produção
          </span>
          <h2 class="text-base font-bold text-white">Procedimentos Operacionais Padrão (POPs)</h2>
          <p class="text-xs text-slate-400 max-w-md leading-relaxed">
            Nenhum POP foi publicado nesta seção ainda. Enquanto os procedimentos oficiais são estruturados, utilize a sub-aba <strong class="text-slate-200">Manual</strong> para consultar os manuais técnicos já disponíveis.
          </p>
          <button id="pops-go-manual-btn" type="button"
            class="mt-1 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white transition">
            Ir para Manual (${MANUALS.length})
          </button>
        </div>
      </section>

      <!-- SUB-ABA 2: MANUAL -->
      <section id="pops-view-manual" class="space-y-3">
        <div class="rounded-xl border border-slate-800 bg-slate-900 p-3 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div id="pops-areas" class="flex flex-wrap items-center gap-1.5"></div>

            <div class="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <div class="relative flex items-center flex-1 sm:flex-none">
                <input id="pops-search" type="text" placeholder="Buscar manual, código ou tema..."
                  class="w-full sm:w-60 pl-3 pr-7 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500" />
                <button id="pops-clear-search" type="button" title="Limpar busca"
                  class="hidden absolute right-2 text-slate-400 hover:text-white text-xs font-bold">✕</button>
              </div>

              <a id="pop-open-external" href="./${esc(MANUALS[0].file)}" target="_blank" rel="noopener noreferrer"
                class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition shrink-0">
                Abrir em Tela Cheia ↗
              </a>
            </div>
          </div>

          <div id="pops-tabs" class="flex flex-wrap items-center gap-2"></div>

          <p id="pop-desc" class="text-xs text-slate-400"></p>
        </div>

        <div id="pops-empty" class="hidden rounded-xl border border-amber-800/70 bg-amber-950/30 p-8 text-center space-y-2">
          <p class="text-xs font-bold text-amber-200">Nenhum manual encontrado para este filtro.</p>
          <p class="text-[11px] text-slate-400">Tente buscar pelo código (ex.: MANUAL-REDE-07), tema (ex.: LOS, Wi-Fi, titularidade) ou volte para "Todos".</p>
          <button id="pops-reset-btn" type="button"
            class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
            Limpar filtros
          </button>
        </div>

        <div id="pop-frame-wrap" class="w-full rounded-xl overflow-hidden border border-slate-800 bg-slate-950 shadow-xl">
          <iframe id="pop-iframe"
            title="Manual Técnico"
            class="w-full h-[72dvh] sm:h-[80vh] min-h-[460px] md:min-h-[600px] bg-slate-950 border-0"
            loading="lazy"
            referrerpolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowfullscreen>
          </iframe>
        </div>
      </section>
    </div>
  `;

  const subtabsEl = container.querySelector('#pops-subtabs');
  const viewPopEl = container.querySelector('#pops-view-pop');
  const viewManualEl = container.querySelector('#pops-view-manual');
  const goManualBtn = container.querySelector('#pops-go-manual-btn');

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

  function renderSubtabs() {
    viewPopEl.classList.toggle('hidden', activeSubtab !== 'pop');
    viewManualEl.classList.toggle('hidden', activeSubtab !== 'manual');

    subtabsEl.querySelectorAll('.pops-subtab-btn').forEach(btn => {
      const isAct = btn.dataset.subtab === activeSubtab;
      btn.className = isAct
        ? 'pops-subtab-btn px-4 py-2 rounded-lg text-xs font-bold bg-blue-600 text-white transition flex items-center gap-2'
        : 'pops-subtab-btn px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800 transition flex items-center gap-2';
    });
  }

  function getFilteredManuals() {
    const q = norm(searchQuery);
    return MANUALS.filter(m => {
      const matchArea = activeArea === 'todos' || m.area === activeArea;
      if (!matchArea) return false;
      if (!q) return true;
      const hay = norm(`${m.code} ${m.label} ${m.desc} ${m.keywords}`);
      return q.split(' ').every(term => hay.includes(term));
    });
  }

  function renderAreas() {
    areasEl.innerHTML = AREAS.map(area => {
      const count = area.id === 'todos'
        ? MANUALS.length
        : MANUALS.filter(m => m.area === area.id).length;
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

  function renderManuals() {
    renderAreas();
    clearSearchEl.classList.toggle('hidden', !searchQuery);

    const filtered = getFilteredManuals();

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

    const current = filtered.find(m => m.id === activeManualId) || filtered[0];
    activeManualId = current.id;

    tabsEl.innerHTML = filtered.map(m => `
      <button type="button" data-manual="${esc(m.id)}" class="pop-tab-btn px-3 py-1.5 rounded-lg text-xs transition ${
        m.id === activeManualId
          ? 'font-bold bg-slate-800 text-blue-300 border border-blue-500/60'
          : 'font-semibold bg-slate-950/70 text-slate-400 border border-slate-800 hover:bg-slate-800 hover:text-slate-200'
      }">
        ${esc(m.label)}
      </button>
    `).join('');

    descEl.textContent = current.desc;
    extLinkEl.href = `./${current.file}`;

    if (loadedFile !== current.file) {
      loadedFile = current.file;
      iframeEl.src = `./${current.file}?v=${sessionVer}`;
    }
  }

  subtabsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.pops-subtab-btn');
    if (btn && btn.dataset.subtab !== activeSubtab) {
      activeSubtab = btn.dataset.subtab;
      renderSubtabs();
    }
  });

  goManualBtn.addEventListener('click', () => {
    activeSubtab = 'manual';
    renderSubtabs();
  });

  areasEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.pop-area-btn');
    if (btn && btn.dataset.area !== activeArea) {
      activeArea = btn.dataset.area;
      renderManuals();
    }
  });

  tabsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.pop-tab-btn');
    if (btn && btn.dataset.manual !== activeManualId) {
      activeManualId = btn.dataset.manual;
      renderManuals();
    }
  });

  searchEl.addEventListener('input', (e) => {
    searchQuery = e.target.value.trim();
    renderManuals();
  });

  clearSearchEl.addEventListener('click', () => {
    searchQuery = '';
    searchEl.value = '';
    renderManuals();
    searchEl.focus();
  });

  resetBtnEl.addEventListener('click', () => {
    activeArea = 'todos';
    searchQuery = '';
    searchEl.value = '';
    renderManuals();
  });

  renderSubtabs();
  renderManuals();
}

export function stopPops() {}
