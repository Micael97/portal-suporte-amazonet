import { esc, norm } from './shared/utils.js';

const AREAS = [
  { id: 'todos', label: 'Todos' },
  { id: 'wifi_rf', label: 'Wi-Fi & RF', dot: 'bg-sky-400' },
  { id: 'redes', label: 'Redes', dot: 'bg-emerald-400' },
  { id: 'sac_cs', label: 'SAC / CS', dot: 'bg-amber-400' }
];

// Manuais técnicos exibidos na sub-aba "Manuais" (em ordem numérica 01 a 07)
const MANUALS = [
  {
    order: 1,
    num: '01',
    id: 'rf_dbm',
    area: 'wifi_rf',
    areaLabel: 'Wi-Fi & RF',
    code: 'MANUAL-RF-01',
    shortTitle: 'Potência RF',
    label: 'MANUAL-RF-01 • Potência RF',
    file: 'rf-dbm.html',
    desc: 'Fundamentos de dB, dBm, dBi, calculadora de EIRP e leitura de sinal óptico (CTO até a ONU).',
    keywords: 'manual rf 01 db dbm dbi eirp potencia sinal optico fibra cto onu atenuacao calculadora'
  },
  {
    order: 2,
    num: '02',
    id: 'titularidade',
    area: 'sac_cs',
    areaLabel: 'SAC / CS',
    code: 'MANUAL-SAC-02',
    shortTitle: 'Titularidade',
    label: 'MANUAL-SAC-02 • Titularidade',
    file: 'troca-titularidade.html',
    desc: 'Triagem, exceções, fluxo por canal (Chat/Tel/Loja), regras Hubsoft e máscara SAC pronta.',
    keywords: 'manual sac cs 02 sucesso cliente troca titularidade transferencia contrato titular loja chat telefone hubsoft mascara'
  },
  {
    order: 3,
    num: '03',
    id: 'rssi',
    area: 'wifi_rf',
    areaLabel: 'Wi-Fi & RF',
    code: 'MANUAL-WIFI-03',
    shortTitle: 'RSSI & SNR',
    label: 'MANUAL-WIFI-03 • RSSI, dBm & SNR',
    file: 'rssi.html',
    desc: 'Intensidade (RSSI/dBm), qualidade (SNR), calculadora interativa e vistoria por cômodo.',
    keywords: 'manual wifi 03 rssi dbm snr ruido intensidade qualidade sinal calculadora vistoria comodo cobertura fraco'
  },
  {
    order: 4,
    num: '04',
    id: 'wifi',
    area: 'wifi_rf',
    areaLabel: 'Wi-Fi & RF',
    code: 'MANUAL-WIFI-04',
    shortTitle: 'Redes Wi-Fi',
    label: 'MANUAL-WIFI-04 • Redes Wi-Fi',
    file: 'wifi.html',
    desc: 'Diferenças entre 2.4, 5 e 6 GHz, evolução Wi-Fi 1–7, Band Steering, canais e vídeos.',
    keywords: 'manual wifi 04 redes 2.4 5 6 ghz frequencia band steering canal interferencia padrao wifi 6 wifi 7'
  },
  {
    order: 5,
    num: '05',
    id: 'latencia',
    area: 'redes',
    areaLabel: 'Redes',
    code: 'MANUAL-REDE-05',
    shortTitle: 'Ping & Latência',
    label: 'MANUAL-REDE-05 • Ping & Latência',
    file: 'latencia.html',
    desc: 'Latência, PING, RTT, TTFB, Throughput e roteiro de diagnóstico de lag em jogos.',
    keywords: 'manual rede 05 ping latencia rtt ttfb throughput lag jogos perda pacote oscilacao ms'
  },
  {
    order: 6,
    num: '06',
    id: 'velocidade',
    area: 'redes',
    areaLabel: 'Redes',
    code: 'MANUAL-REDE-06',
    shortTitle: 'Velocidade',
    label: 'MANUAL-REDE-06 • Velocidade',
    file: 'velocidade.html',
    desc: 'Tabelas de referência por plano e auditoria de SpeedTest (Download, Upload, Ping e Jitter).',
    keywords: 'manual rede 06 velocidade lentidao lenta speedtest download upload ping jitter cabo gigabit fast banda plano'
  },
  {
    order: 7,
    num: '07',
    id: 'led_los',
    area: 'redes',
    areaLabel: 'Redes',
    code: 'MANUAL-REDE-07',
    shortTitle: 'LEDs & LOS',
    label: 'MANUAL-REDE-07 • LEDs & LOS',
    file: 'led-los.html',
    desc: 'Diagnóstico de LEDs (ONU, Roteador e Mesh), LOS fixo vs. piscando e máscara Hubsoft.',
    keywords: 'manual rede 07 led leds los pon luz vermelha piscando fixo sem internet fibra rompida onu roteador mesh hubsoft'
  }
].sort((a, b) => a.order - b.order);

const AREA_DOT = {
  wifi_rf: 'bg-sky-400',
  redes: 'bg-emerald-400',
  sac_cs: 'bg-amber-400'
};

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
    <div class="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden shadow-xl">
      <!-- FAIXA 1: Sub-aba segmentada + Filtros minimalistas + Busca slim + Tela Cheia -->
      <div class="px-3 py-2 border-b border-slate-800 bg-slate-950/80 flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2 min-w-0">
          <!-- Alternador segmentado: Manuais | POPs -->
          <div id="pops-subtabs" class="inline-flex items-center p-0.5 rounded-lg border border-slate-800 bg-slate-900 shrink-0">
            <button type="button" data-subtab="manual"
              class="pops-subtab-btn px-2.5 py-1 rounded-md text-xs transition inline-flex items-center gap-1.5">
              <span>Manuais</span>
              <span class="font-mono text-[10px] opacity-85">${MANUALS.length}</span>
            </button>
            <button type="button" data-subtab="pop"
              class="pops-subtab-btn px-2.5 py-1 rounded-md text-xs transition inline-flex items-center gap-1.5"
              title="Procedimentos Operacionais Padrão (em produção)">
              <span>POPs</span>
              <span class="w-1.5 h-1.5 rounded-full bg-amber-400" aria-hidden="true"></span>
            </button>
          </div>

          <!-- Filtro de áreas minimalista (somente na sub-aba Manuais) -->
          <div id="pops-areas" class="flex items-center gap-0.5 sm:border-l sm:border-slate-800 sm:pl-2 overflow-x-auto overflow-y-hidden max-w-full [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"></div>
        </div>

        <!-- Busca slim + Abrir em Tela Cheia -->
        <div id="pops-tools-right" class="flex items-center gap-2 w-full sm:w-auto">
          <div class="relative flex items-center flex-1 sm:w-52">
            <svg class="w-3.5 h-3.5 text-slate-500 absolute left-2.5 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
            <input id="pops-search" type="text" placeholder="Buscar manual ou tema..."
              class="w-full pl-8 pr-6 py-1 rounded-md bg-slate-900 border border-slate-700/80 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500" />
            <button id="pops-clear-search" type="button" title="Limpar busca"
              class="hidden absolute right-2 text-slate-400 hover:text-white text-xs font-bold">✕</button>
          </div>

          <a id="pop-open-external" href="./${esc(MANUALS[0].file)}" target="_blank" rel="noopener noreferrer"
            class="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition shrink-0 whitespace-nowrap"
            title="Abrir manual em nova guia">
            Tela Cheia ↗
          </a>
        </div>
      </div>

      <!-- SUB-ABA 1: POP (Vazia / Em Produção) -->
      <section id="pops-view-pop" class="hidden p-6 sm:p-10">
        <div class="rounded-xl border border-slate-800 bg-slate-950/60 p-8 sm:p-10 text-center flex flex-col items-center justify-center min-h-[340px] space-y-3 max-w-xl mx-auto">
          <div class="w-11 h-11 rounded-xl bg-amber-950/60 border border-amber-700/70 flex items-center justify-center text-amber-300">
            <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
              <polyline points="14 2 14 8 20 8"></polyline>
              <line x1="16" y1="13" x2="8" y2="13"></line>
              <line x1="16" y1="17" x2="8" y2="17"></line>
            </svg>
          </div>
          <span class="px-2.5 py-0.5 rounded-full bg-amber-950/70 border border-amber-700/80 text-amber-300 text-[11px] font-extrabold uppercase tracking-wider">
            Em Produção
          </span>
          <h2 class="text-sm sm:text-base font-bold text-white">Procedimentos Operacionais Padrão (POPs)</h2>
          <p class="text-xs text-slate-400 max-w-md leading-relaxed">
            Nenhum POP foi publicado nesta seção ainda. Assim que os procedimentos oficiais forem finalizados, eles aparecerão nesta mesma interface limpa. Enquanto isso, utilize os <strong class="text-slate-200">Manuais</strong> técnicos.
          </p>
          <button id="pops-go-manual-btn" type="button"
            class="mt-1 px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white transition">
            Ir para Manuais (${MANUALS.length})
          </button>
        </div>
      </section>

      <!-- SUB-ABA 2: MANUAIS (Faixa 2 minimalista + Leitor amplo) -->
      <section id="pops-view-manual">
        <!-- FAIXA 2: Abas horizontais minimalistas com sublinhado azul no item ativo -->
        <div class="border-b border-slate-800 bg-slate-900/95 px-2 sm:px-3">
          <div id="pops-tabs" class="flex items-center gap-0.5 overflow-x-auto overflow-y-hidden whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"></div>
        </div>

        <!-- Linha discreta de contexto (código + resumo curto) -->
        <div id="pop-context-bar" class="px-3.5 py-1.5 border-b border-slate-800/70 bg-slate-950/50 flex items-center justify-between gap-2 text-[11px] text-slate-400">
          <div class="flex items-center gap-2 min-w-0">
            <span id="pop-ctx-dot" class="w-1.5 h-1.5 rounded-full shrink-0 bg-sky-400"></span>
            <span id="pop-ctx-code" class="font-mono font-bold text-sky-300 shrink-0"></span>
            <span class="text-slate-600 shrink-0">•</span>
            <p id="pop-desc" class="truncate"></p>
          </div>
          <span id="pop-ctx-area" class="hidden sm:inline shrink-0 text-[10px] font-semibold uppercase tracking-wider text-slate-500"></span>
        </div>

        <div id="pops-empty" class="hidden p-10 text-center space-y-2.5 bg-slate-950/40">
          <p class="text-xs font-bold text-amber-200">Nenhum manual encontrado para este filtro.</p>
          <p class="text-[11px] text-slate-400">Tente buscar pelo código (ex.: MANUAL-REDE-07), tema (ex.: LOS, Wi-Fi, titularidade) ou volte para "Todos".</p>
          <button id="pops-reset-btn" type="button"
            class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
            Limpar filtros
          </button>
        </div>

        <div id="pop-frame-wrap" class="w-full bg-slate-950">
          <iframe id="pop-iframe"
            title="Manual Técnico"
            class="w-full h-[74dvh] sm:h-[82vh] min-h-[480px] md:min-h-[620px] bg-slate-950 border-0 block"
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
  const toolsRightEl = container.querySelector('#pops-tools-right');

  const areasEl = container.querySelector('#pops-areas');
  const tabsEl = container.querySelector('#pops-tabs');
  const ctxBarEl = container.querySelector('#pop-context-bar');
  const ctxDotEl = container.querySelector('#pop-ctx-dot');
  const ctxCodeEl = container.querySelector('#pop-ctx-code');
  const ctxAreaEl = container.querySelector('#pop-ctx-area');
  const descEl = container.querySelector('#pop-desc');
  const searchEl = container.querySelector('#pops-search');
  const clearSearchEl = container.querySelector('#pops-clear-search');
  const extLinkEl = container.querySelector('#pop-open-external');
  const emptyEl = container.querySelector('#pops-empty');
  const resetBtnEl = container.querySelector('#pops-reset-btn');
  const frameWrapEl = container.querySelector('#pop-frame-wrap');
  const iframeEl = container.querySelector('#pop-iframe');

  function renderSubtabs() {
    const isManual = activeSubtab === 'manual';
    viewPopEl.classList.toggle('hidden', isManual);
    viewManualEl.classList.toggle('hidden', !isManual);
    areasEl.classList.toggle('hidden', !isManual);
    toolsRightEl.classList.toggle('hidden', !isManual);

    subtabsEl.querySelectorAll('.pops-subtab-btn').forEach(btn => {
      const isAct = btn.dataset.subtab === activeSubtab;
      btn.className = isAct
        ? 'pops-subtab-btn px-2.5 py-1 rounded-md text-xs font-bold bg-blue-600 text-white transition inline-flex items-center gap-1.5'
        : 'pops-subtab-btn px-2.5 py-1 rounded-md text-xs font-semibold text-slate-400 hover:text-slate-200 transition inline-flex items-center gap-1.5';
    });
  }

  function getFilteredManuals() {
    const q = norm(searchQuery);
    return MANUALS.filter(m => {
      const matchArea = activeArea === 'todos' || m.area === activeArea;
      if (!matchArea) return false;
      if (!q) return true;
      const hay = norm(`${m.code} ${m.label} ${m.shortTitle} ${m.areaLabel} ${m.desc} ${m.keywords}`);
      return q.split(/\s+/).every(term => hay.includes(term));
    });
  }

  function renderAreas() {
    areasEl.innerHTML = AREAS.map(area => {
      const isActive = area.id === activeArea;
      return `
        <button type="button" data-area="${esc(area.id)}"
          class="pop-area-btn whitespace-nowrap px-2.5 py-1 rounded-md text-xs transition border ${
            isActive
              ? 'font-bold bg-slate-800 text-white border-slate-700'
              : 'font-medium text-slate-400 border-transparent hover:text-slate-200 hover:bg-slate-900'
          }">
          ${esc(area.label)}
        </button>
      `;
    }).join('');
  }

  function renderManuals() {
    renderAreas();
    clearSearchEl.classList.toggle('hidden', !searchQuery);

    const filtered = getFilteredManuals();

    if (!filtered.length) {
      tabsEl.innerHTML = '<span class="py-2.5 px-2 text-xs text-slate-500">Nenhum manual correspondente</span>';
      ctxBarEl.classList.add('hidden');
      extLinkEl.classList.add('hidden');
      frameWrapEl.classList.add('hidden');
      emptyEl.classList.remove('hidden');
      return;
    }

    emptyEl.classList.add('hidden');
    ctxBarEl.classList.remove('hidden');
    frameWrapEl.classList.remove('hidden');
    extLinkEl.classList.remove('hidden');

    const current = filtered.find(m => m.id === activeManualId) || filtered[0];
    activeManualId = current.id;

    tabsEl.innerHTML = filtered.map(m => {
      const isAct = m.id === activeManualId;
      return `
        <button type="button" data-manual="${esc(m.id)}"
          title="${esc(m.code)} — ${esc(m.desc)}"
          class="pop-tab-btn px-3 py-2.5 text-xs transition inline-flex items-center gap-1.5 border-b-2 shrink-0 ${
            isAct
              ? 'border-blue-500 text-white font-bold'
              : 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-700 font-medium'
          }">
          <span class="font-mono text-[11px] ${isAct ? 'text-blue-400 font-bold' : 'text-slate-500'}">${esc(m.num)}</span>
          <span>${esc(m.shortTitle)}</span>
        </button>
      `;
    }).join('');

    ctxDotEl.className = `w-1.5 h-1.5 rounded-full shrink-0 ${AREA_DOT[current.area] || 'bg-blue-400'}`;
    ctxCodeEl.textContent = current.code;
    ctxAreaEl.textContent = current.areaLabel;
    descEl.textContent = current.desc;
    descEl.title = current.desc;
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
