import { esc, norm } from './shared/utils.js';

const AREAS = [
  { id: 'todos', label: 'Todos' },
  { id: 'wifi_rf', label: 'Wi-Fi & RF', dot: 'bg-sky-400', text: 'text-sky-300' },
  { id: 'redes', label: 'Redes', dot: 'bg-emerald-400', text: 'text-emerald-300' },
  { id: 'sac_cs', label: 'SAC / CS', dot: 'bg-amber-400', text: 'text-amber-300' }
];

// Manuais técnicos exibidos na Biblioteca (em ordem numérica 01 a 07)
export const MANUALS = [
  {
    order: 1,
    num: '01',
    id: 'rf_dbm',
    area: 'wifi_rf',
    areaLabel: 'Wi-Fi & RF',
    code: 'MANUAL-RF-01',
    shortTitle: 'Potência RF',
    title: 'Potência RF: dB, dBm, dBi & Sinal Óptico',
    label: 'MANUAL-RF-01 • Potência RF',
    file: 'rf-dbm.html',
    readTime: '5 min',
    shortcuts: [
      { label: 'Calculadora EIRP', anchor: 'calc-eirp' },
      { label: 'CTO → ONU', anchor: 'sim-isp' }
    ],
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
    title: 'Troca de Titularidade (Triagem, Canais & Hubsoft)',
    label: 'MANUAL-SAC-02 • Titularidade',
    file: 'troca-titularidade.html',
    readTime: '5 min',
    shortcuts: [
      { label: 'Triagem', anchor: 'sim-triagem' },
      { label: 'Máscara SAC', anchor: 'gerador-mascara' }
    ],
    desc: 'Triagem, regra dos 7 dias, exceções, fluxo por canal (Chat/Tel/Loja), regras Hubsoft e máscara SAC pronta.',
    keywords: 'manual sac cs 02 sucesso cliente troca titularidade transferencia contrato titular loja chat telefone hubsoft mascara 7 dias'
  },
  {
    order: 3,
    num: '03',
    id: 'rssi',
    area: 'wifi_rf',
    areaLabel: 'Wi-Fi & RF',
    code: 'MANUAL-WIFI-03',
    shortTitle: 'RSSI & SNR',
    title: 'RSSI, dBm & SNR: Medição e Vistoria Wi-Fi',
    label: 'MANUAL-WIFI-03 • RSSI, dBm & SNR',
    file: 'rssi.html',
    readTime: '4 min',
    shortcuts: [
      { label: 'Simulador SNR', anchor: 'sim-snr' },
      { label: 'Vistoria Cômodos', anchor: 'cap-4' }
    ],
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
    title: 'Redes Wi-Fi: 2,4 / 5 / 6 GHz, Band Steering & Canais',
    label: 'MANUAL-WIFI-04 • Redes Wi-Fi',
    file: 'wifi.html',
    readTime: '5 min',
    shortcuts: [
      { label: 'Simulador', anchor: 'cap-5' },
      { label: 'CMD', anchor: 'cmd-windows' }
    ],
    desc: 'Diferenças entre 2.4, 5 e 6 GHz, evolução Wi-Fi 1–7, Band Steering, canais e vídeos explicativos.',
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
    title: 'Ping, Latência, RTT, Jitter & Diagnóstico de Jogos',
    label: 'MANUAL-REDE-05 • Ping & Latência',
    file: 'latencia.html',
    readTime: '4 min',
    shortcuts: [
      { label: 'Simulador Ping', anchor: 'sim-ping' },
      { label: 'CMD 3 Saltos', anchor: 'cmd-ping' }
    ],
    desc: 'Latência, PING, RTT, TTFB, Throughput e roteiro de diagnóstico de lag em jogos.',
    keywords: 'manual rede 05 ping latencia rtt ttfb throughput lag jogos perda pacote oscilacao ms jitter'
  },
  {
    order: 6,
    num: '06',
    id: 'velocidade',
    area: 'redes',
    areaLabel: 'Redes',
    code: 'MANUAL-REDE-06',
    shortTitle: 'Velocidade',
    title: 'Velocidade & Auditoria de SpeedTest',
    label: 'MANUAL-REDE-06 • Velocidade',
    file: 'velocidade.html',
    readTime: '4 min',
    shortcuts: [
      { label: 'Auditoria', anchor: 'sim-audit' },
      { label: 'Máscara', anchor: 'mascara-speed' }
    ],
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
    title: 'LEDs (ONU, Roteador e Mesh) & Luz Vermelha LOS',
    label: 'MANUAL-REDE-07 • LEDs & LOS',
    file: 'led-los.html',
    readTime: '4 min',
    shortcuts: [
      { label: 'Simulador LEDs', anchor: 'sim-leds' },
      { label: 'Máscara LOS', anchor: 'mascara-los' }
    ],
    desc: 'Diagnóstico de LEDs (ONU, Roteador e Mesh), LOS fixo vs. piscando, OLT e máscara Hubsoft.',
    keywords: 'manual rede 07 led leds los pon luz vermelha piscando fixo sem internet fibra rompida onu roteador mesh hubsoft pppoe'
  }
].sort((a, b) => a.order - b.order);

const AREA_META = {
  wifi_rf: { dot: 'bg-sky-400', text: 'text-sky-300', badge: 'bg-sky-500/10 border-sky-500/25 text-sky-300' },
  redes: { dot: 'bg-emerald-400', text: 'text-emerald-300', badge: 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300' },
  sac_cs: { dot: 'bg-amber-400', text: 'text-amber-300', badge: 'bg-amber-500/10 border-amber-500/25 text-amber-300' }
};

const FONT_PREF_KEY = 'amz_pops_reader_font';
let activeStopper = null;

function readFontPref() {
  try {
    const v = localStorage.getItem(FONT_PREF_KEY);
    if (v === 'sm' || v === 'md' || v === 'lg') return v;
  } catch { /* noop */ }
  return 'md';
}

function saveFontPref(v) {
  try { localStorage.setItem(FONT_PREF_KEY, v); } catch { /* noop */ }
}

export function initPops(arg) {
  stopPops();
  const container = (arg && arg.nodeType === 1) ? arg : arg?.container;
  if (!container) return;

  let activeSubtab = 'manual'; // 'manual' | 'pop'
  let viewMode = 'library'; // 'library' | 'reader'
  let activeArea = 'todos';
  let libraryQuery = '';
  let activeManualId = null;
  let pendingAnchor = '';
  let loadedFile = '';
  let readerFont = readFontPref(); // 'sm' | 'md' | 'lg'
  let tocOpen = false;
  let inDocQuery = '';
  let searchMatches = [];
  let activeMatchIdx = -1;
  let iframeScrollCleanup = null;
  const sessionVer = Date.now();

  container.innerHTML = `
    <div id="pops-root" class="space-y-4">

      <!-- =========================================================
           VISÃO 1: BIBLIOTECA EM CARDS (Estilo Help Center / Notion)
           ========================================================= -->
      <section id="pops-library-view" class="rounded-2xl border border-slate-800 bg-slate-900/95 overflow-hidden shadow-xl">
        <!-- Cabeçalho limpo + Busca Central + Filtros -->
        <div class="px-4 sm:px-6 pt-5 pb-5 border-b border-slate-800/90 bg-gradient-to-b from-slate-950/90 to-slate-900/80 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <!-- Alternador minimalista: Manuais | POPs -->
            <div id="pops-subtabs" class="inline-flex items-center gap-5 border-b border-transparent">
              <button type="button" data-subtab="manual"
                class="pops-subtab-btn pb-1.5 text-xs sm:text-sm font-bold border-b-2 border-sky-400 text-sky-300 transition">
                Manuais Técnicos
              </button>
              <button type="button" data-subtab="pop"
                class="pops-subtab-btn pb-1.5 text-xs sm:text-sm font-semibold border-b-2 border-transparent text-slate-400 hover:text-slate-200 transition inline-flex items-center gap-1.5">
                <span>POPs</span>
                <span class="w-1.5 h-1.5 rounded-full bg-amber-400" aria-hidden="true"></span>
              </button>
            </div>
            <span id="pops-lib-counter" class="text-[11px] font-medium text-slate-400"></span>
          </div>

          <!-- Hero enxuto de busca (somente na sub-aba Manuais) -->
          <div id="pops-lib-hero" class="max-w-2xl mx-auto text-center space-y-3 pt-1">
            <div class="space-y-1">
              <h2 class="text-base sm:text-xl font-extrabold text-white tracking-tight">Central de Conhecimento &amp; Manuais</h2>
              <p class="text-xs text-slate-400">Encontre um guia rapidamente e abra no leitor focado, 100% livre de distrações.</p>
            </div>

            <div class="relative max-w-xl mx-auto">
              <svg class="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="8"></circle>
                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
              </svg>
              <input id="pops-search" type="text" placeholder="Buscar por sintoma, código ou tema (ex.: LOS, titularidade, speedtest, dBm)..."
                class="w-full pl-10 pr-9 py-2.5 rounded-xl bg-slate-950 border border-slate-700/90 text-xs sm:text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 transition" />
              <button id="pops-clear-search" type="button" title="Limpar busca"
                class="hidden absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs font-bold">✕</button>
            </div>

            <div id="pops-areas" class="flex flex-wrap items-center justify-center gap-1.5 pt-0.5"></div>
          </div>
        </div>

        <!-- Grade de Cards (Manuais) -->
        <div id="pops-cards-wrap" class="p-4 sm:p-6">
          <div id="pops-cards-grid" class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5"></div>

          <div id="pops-empty" class="hidden py-12 px-4 text-center space-y-2.5">
            <p class="text-xs sm:text-sm font-bold text-amber-200">Nenhum manual encontrado para esta busca.</p>
            <p class="text-xs text-slate-400">Tente palavras como <em>LOS</em>, <em>Wi-Fi</em>, <em>titularidade</em>, <em>ping</em> ou volte para <strong>Todos</strong>.</p>
            <button id="pops-reset-btn" type="button"
              class="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
              Limpar filtros
            </button>
          </div>
        </div>

        <!-- Sub-aba POPs (Em Produção) -->
        <div id="pops-view-pop" class="hidden p-6 sm:p-10">
          <div class="rounded-xl border border-slate-800 bg-slate-950/60 p-8 sm:p-10 text-center flex flex-col items-center justify-center min-h-[320px] space-y-3 max-w-xl mx-auto">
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
            <h3 class="text-sm sm:text-base font-bold text-white">Procedimentos Operacionais Padrão (POPs)</h3>
            <p class="text-xs text-slate-400 max-w-md leading-relaxed">
              Nenhum POP foi publicado nesta seção ainda. Assim que os procedimentos oficiais forem finalizados, eles aparecerão neste mesmo catálogo limpo com abertura no Leitor Focado.
            </p>
            <button id="pops-go-manual-btn" type="button"
              class="mt-1 px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white transition">
              Voltar para Manuais
            </button>
          </div>
        </div>
      </section>

      <!-- =========================================================
           VISÃO 2: LEITOR FOCADO (100% Tela Limpa, Zero Distrações)
           ========================================================= -->
      <section id="pops-reader-view" class="hidden rounded-2xl border border-slate-800 bg-slate-950 overflow-hidden shadow-2xl">
        <!-- Barra única ultra-limpa do Leitor -->
        <div class="px-3 sm:px-4 py-2 border-b border-slate-800 bg-slate-900/95 flex flex-wrap items-center justify-between gap-2">
          <!-- Esquerda: Voltar + Título + Toggle Sumário -->
          <div class="flex items-center gap-2 min-w-0">
            <button id="pops-back-btn" type="button"
              class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-100 transition shrink-0">
              <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <line x1="19" y1="12" x2="5" y2="12"></line>
                <polyline points="12 19 5 12 12 5"></polyline>
              </svg>
              <span>Biblioteca</span>
            </button>

            <div class="hidden sm:flex items-center gap-2 min-w-0 pl-1">
              <span id="reader-code" class="font-mono text-[11px] font-bold text-sky-300 shrink-0"></span>
              <span class="text-slate-600 shrink-0">•</span>
              <span id="reader-title" class="text-xs font-bold text-white truncate max-w-[260px] xl:max-w-[380px]"></span>
              <span id="reader-time" class="hidden lg:inline text-[11px] text-slate-500 shrink-0"></span>
            </div>
          </div>

          <!-- Direita: Busca no texto + Sumário + Fonte A-/A/A+ + Anterior/Próximo -->
          <div class="flex flex-wrap items-center gap-1.5 ml-auto">
            <!-- Busca dentro do manual aberto -->
            <div class="relative flex items-center">
              <svg class="w-3.5 h-3.5 text-slate-500 absolute left-2.5 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="8"></circle>
                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
              </svg>
              <input id="reader-find-input" type="text" placeholder="Buscar no texto..."
                class="w-36 sm:w-44 pl-7 pr-6 py-1 rounded-lg bg-slate-950 border border-slate-700/80 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500" />
              <button id="reader-find-clear" type="button" title="Limpar busca"
                class="hidden absolute right-2 text-slate-400 hover:text-white text-[11px] font-bold">✕</button>
            </div>

            <div id="reader-find-nav" class="hidden items-center gap-1">
              <span id="reader-find-count" class="text-[11px] font-mono text-amber-300 px-1">0/0</span>
              <button id="reader-find-prev" type="button" title="Ocorrência anterior"
                class="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 flex items-center justify-center">↑</button>
              <button id="reader-find-next" type="button" title="Próxima ocorrência"
                class="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 flex items-center justify-center">↓</button>
            </div>

            <!-- Toggle Sumário lateral (opcional — padrão fechado para foco total) -->
            <button id="reader-toc-btn" type="button" title="Mostrar ou ocultar o sumário deste manual"
              class="px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-xs font-semibold text-slate-300 transition">
              Sumário
            </button>

            <!-- Controle de Fonte A- / A / A+ -->
            <div class="inline-flex items-center rounded-lg border border-slate-700/90 bg-slate-950 p-0.5" role="group" aria-label="Tamanho da fonte">
              <button type="button" data-reader-font="sm" class="reader-font-btn px-2 py-0.5 rounded text-[11px] font-semibold transition">A-</button>
              <button type="button" data-reader-font="md" class="reader-font-btn px-2 py-0.5 rounded text-[11px] font-semibold transition">A</button>
              <button type="button" data-reader-font="lg" class="reader-font-btn px-2 py-0.5 rounded text-[11px] font-semibold transition">A+</button>
            </div>

            <!-- Navegação rápida entre manuais -->
            <div class="inline-flex items-center rounded-lg border border-slate-700/90 bg-slate-950 p-0.5">
              <button id="reader-prev-doc" type="button" title="Manual anterior"
                class="px-2 py-0.5 rounded text-xs font-bold text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-35 transition">‹</button>
              <button id="reader-next-doc" type="button" title="Próximo manual"
                class="px-2 py-0.5 rounded text-xs font-bold text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-35 transition">›</button>
            </div>
          </div>
        </div>

        <!-- Barra fina de progresso de leitura -->
        <div class="w-full h-0.5 bg-slate-900 overflow-hidden">
          <div id="reader-progress-bar" class="h-full bg-sky-400 transition-[width] duration-150" style="width: 0%"></div>
        </div>

        <!-- Corpo do Leitor (Iframe limpo em altura confortável) -->
        <div class="relative w-full bg-[#060b16]">
          <div id="reader-loading" class="hidden absolute inset-0 z-10 flex items-center justify-center bg-slate-950/85 text-xs text-slate-300 font-semibold">
            Carregando manual no leitor focado...
          </div>
          <iframe id="pop-iframe"
            title="Leitor Focado de Manual Técnico"
            class="w-full h-[calc(100dvh-150px)] min-h-[540px] bg-[#060b16] border-0 block"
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

  // Referências DOM — Biblioteca
  const libraryViewEl = container.querySelector('#pops-library-view');
  const readerViewEl = container.querySelector('#pops-reader-view');
  const subtabsEl = container.querySelector('#pops-subtabs');
  const libCounterEl = container.querySelector('#pops-lib-counter');
  const libHeroEl = container.querySelector('#pops-lib-hero');
  const searchEl = container.querySelector('#pops-search');
  const clearSearchEl = container.querySelector('#pops-clear-search');
  const areasEl = container.querySelector('#pops-areas');
  const cardsWrapEl = container.querySelector('#pops-cards-wrap');
  const cardsGridEl = container.querySelector('#pops-cards-grid');
  const emptyEl = container.querySelector('#pops-empty');
  const resetBtnEl = container.querySelector('#pops-reset-btn');
  const viewPopEl = container.querySelector('#pops-view-pop');
  const goManualBtn = container.querySelector('#pops-go-manual-btn');

  // Referências DOM — Leitor Focado
  const backBtnEl = container.querySelector('#pops-back-btn');
  const readerCodeEl = container.querySelector('#reader-code');
  const readerTitleEl = container.querySelector('#reader-title');
  const readerTimeEl = container.querySelector('#reader-time');
  const findInputEl = container.querySelector('#reader-find-input');
  const findClearEl = container.querySelector('#reader-find-clear');
  const findNavEl = container.querySelector('#reader-find-nav');
  const findCountEl = container.querySelector('#reader-find-count');
  const findPrevBtn = container.querySelector('#reader-find-prev');
  const findNextBtn = container.querySelector('#reader-find-next');
  const tocBtnEl = container.querySelector('#reader-toc-btn');
  const prevDocBtn = container.querySelector('#reader-prev-doc');
  const nextDocBtn = container.querySelector('#reader-next-doc');
  const progressBarEl = container.querySelector('#reader-progress-bar');
  const loadingEl = container.querySelector('#reader-loading');
  const iframeEl = container.querySelector('#pop-iframe');

  function getIframeDoc() {
    try {
      return iframeEl?.contentDocument || iframeEl?.contentWindow?.document || null;
    } catch {
      return null;
    }
  }

  function applyReaderClassesToIframe() {
    const idoc = getIframeDoc();
    if (!idoc || !idoc.documentElement) return;
    const root = idoc.documentElement;
    root.classList.add('reader-focused');
    root.classList.toggle('reader-toc-open', tocOpen);
    root.classList.remove('reader-font-sm', 'reader-font-md', 'reader-font-lg');
    root.classList.add(`reader-font-${readerFont}`);
  }

  function bindIframeProgress() {
    if (typeof iframeScrollCleanup === 'function') {
      iframeScrollCleanup();
      iframeScrollCleanup = null;
    }
    try {
      const iwin = iframeEl?.contentWindow;
      const idoc = getIframeDoc();
      if (!iwin || !idoc) return;
      const updateBar = () => {
        const docEl = idoc.documentElement;
        const body = idoc.body;
        const scrollTop = iwin.scrollY || docEl.scrollTop || body.scrollTop || 0;
        const scrollHeight = Math.max(docEl.scrollHeight, body.scrollHeight) - iwin.innerHeight;
        const pct = scrollHeight > 0 ? Math.min(100, Math.max(0, Math.round((scrollTop / scrollHeight) * 100))) : 0;
        progressBarEl.style.width = `${pct}%`;
      };
      iwin.addEventListener('scroll', updateBar, { passive: true });
      updateBar();
      iframeScrollCleanup = () => {
        try { iwin.removeEventListener('scroll', updateBar); } catch { /* noop */ }
      };
    } catch { /* noop */ }
  }

  function clearIframeHighlights() {
    const idoc = getIframeDoc();
    searchMatches = [];
    activeMatchIdx = -1;
    if (!idoc) return;
    idoc.querySelectorAll('mark.reader-search-hl').forEach(mark => {
      const parent = mark.parentNode;
      if (!parent) return;
      parent.replaceChild(idoc.createTextNode(mark.textContent || ''), mark);
      parent.normalize();
    });
  }

  function focusSearchMatch(idx) {
    if (!searchMatches.length) {
      findCountEl.textContent = '0/0';
      return;
    }
    const len = searchMatches.length;
    activeMatchIdx = ((idx % len) + len) % len;
    searchMatches.forEach((el, i) => el.classList.toggle('active', i === activeMatchIdx));
    const target = searchMatches[activeMatchIdx];
    try {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch { /* noop */ }
    findCountEl.textContent = `${activeMatchIdx + 1}/${len}`;
  }

  function runIframeSearch(termRaw) {
    clearIframeHighlights();
    const term = String(termRaw || '').trim();
    findClearEl.classList.toggle('hidden', !term);

    if (term.length < 2) {
      findNavEl.classList.add('hidden');
      findNavEl.classList.remove('flex');
      return;
    }

    const idoc = getIframeDoc();
    const mainEl = idoc?.querySelector('main') || idoc?.body;
    if (!idoc || !mainEl) return;

    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'gi');
    const skipTags = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION', 'NOSCRIPT', 'SVG']);

    const walker = idoc.createTreeWalker(mainEl, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const p = node.parentElement;
        if (!p || skipTags.has(p.tagName) || p.classList.contains('reader-search-hl')) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    const textNodes = [];
    let cur;
    while ((cur = walker.nextNode())) textNodes.push(cur);

    const marks = [];
    textNodes.forEach(node => {
      const txt = node.nodeValue;
      regex.lastIndex = 0;
      if (!regex.test(txt)) return;
      regex.lastIndex = 0;
      const frag = idoc.createDocumentFragment();
      let lastIdx = 0;
      let m;
      while ((m = regex.exec(txt)) !== null) {
        if (m.index > lastIdx) frag.appendChild(idoc.createTextNode(txt.slice(lastIdx, m.index)));
        const mk = idoc.createElement('mark');
        mk.className = 'reader-search-hl';
        mk.textContent = m[0];
        frag.appendChild(mk);
        marks.push(mk);
        lastIdx = m.index + m[0].length;
        if (marks.length >= 250) break;
      }
      if (lastIdx < txt.length) frag.appendChild(idoc.createTextNode(txt.slice(lastIdx)));
      node.parentNode?.replaceChild(frag, node);
    });

    searchMatches = marks;
    findNavEl.classList.remove('hidden');
    findNavEl.classList.add('flex');
    if (marks.length) {
      focusSearchMatch(0);
    } else {
      findCountEl.textContent = '0/0';
    }
  }

  function scrollToPendingAnchor() {
    if (!pendingAnchor) return;
    const anchor = pendingAnchor;
    pendingAnchor = '';
    const idoc = getIframeDoc();
    if (!idoc) return;
    const target = idoc.getElementById(anchor);
    if (target) {
      setTimeout(() => {
        try { target.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch { /* noop */ }
      }, 80);
    }
  }

  function getFilteredManuals() {
    const q = norm(libraryQuery);
    return MANUALS.filter(m => {
      const matchArea = activeArea === 'todos' || m.area === activeArea;
      if (!matchArea) return false;
      if (!q) return true;
      const hay = norm(`${m.code} ${m.title} ${m.label} ${m.shortTitle} ${m.areaLabel} ${m.desc} ${m.keywords}`);
      return q.split(/\s+/).every(term => hay.includes(term));
    });
  }

  function renderSubtabs() {
    const isManual = activeSubtab === 'manual';
    libHeroEl.classList.toggle('hidden', !isManual);
    cardsWrapEl.classList.toggle('hidden', !isManual);
    viewPopEl.classList.toggle('hidden', isManual);
    libCounterEl.classList.toggle('hidden', !isManual);

    subtabsEl.querySelectorAll('.pops-subtab-btn').forEach(btn => {
      const isAct = btn.dataset.subtab === activeSubtab;
      btn.classList.toggle('border-sky-400', isAct);
      btn.classList.toggle('text-sky-300', isAct);
      btn.classList.toggle('font-bold', isAct);
      btn.classList.toggle('border-transparent', !isAct);
      btn.classList.toggle('text-slate-400', !isAct);
      btn.classList.toggle('font-semibold', !isAct);
    });
  }

  function renderAreas() {
    areasEl.innerHTML = AREAS.map(area => {
      const isActive = area.id === activeArea;
      return `
        <button type="button" data-area="${esc(area.id)}"
          class="pop-area-btn inline-flex items-center gap-1.5 whitespace-nowrap px-3 py-1 rounded-full text-xs transition border ${
            isActive
              ? 'font-bold bg-sky-500/20 text-sky-200 border-sky-400/60'
              : 'font-medium bg-slate-950/70 text-slate-400 border-slate-800 hover:text-slate-200 hover:border-slate-700'
          }">
          ${area.dot ? `<span class="w-1.5 h-1.5 rounded-full ${area.dot}"></span>` : ''}
          <span>${esc(area.label)}</span>
        </button>
      `;
    }).join('');
  }

  function renderLibrary() {
    renderSubtabs();
    renderAreas();
    clearSearchEl.classList.toggle('hidden', !libraryQuery);

    const filtered = getFilteredManuals();
    libCounterEl.textContent = filtered.length === MANUALS.length
      ? `${MANUALS.length} manuais disponíveis`
      : `${filtered.length} de ${MANUALS.length} manuais`;

    if (!filtered.length) {
      cardsGridEl.innerHTML = '';
      emptyEl.classList.remove('hidden');
      return;
    }

    emptyEl.classList.add('hidden');
    cardsGridEl.innerHTML = filtered.map(m => {
      const meta = AREA_META[m.area] || AREA_META.wifi_rf;
      return `
        <article data-open-manual="${esc(m.id)}"
          class="group rounded-xl border border-slate-800 bg-slate-950/80 hover:border-sky-500/60 hover:bg-slate-900/90 p-4 flex flex-col justify-between gap-3.5 transition cursor-pointer">
          <div class="space-y-2">
            <div class="flex items-center justify-between gap-2 text-[11px]">
              <span class="font-mono font-bold text-sky-300">${esc(m.code)}</span>
              <span class="inline-flex items-center gap-1 text-slate-400">
                <span class="w-1.5 h-1.5 rounded-full ${meta.dot}"></span>
                <span>${esc(m.areaLabel)}</span>
                <span class="text-slate-600">•</span>
                <span>${esc(m.readTime || '4 min')}</span>
              </span>
            </div>

            <h3 class="text-sm font-extrabold text-white group-hover:text-sky-200 leading-snug transition">
              ${esc(m.title || m.shortTitle)}
            </h3>

            <p class="text-xs text-slate-400 leading-relaxed line-clamp-2">
              ${esc(m.desc)}
            </p>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-800/80">
            <div class="flex flex-wrap items-center gap-1.5">
              ${(m.shortcuts || []).map(sc => `
                <button type="button" data-open-manual="${esc(m.id)}" data-open-anchor="${esc(sc.anchor)}"
                  class="px-2 py-0.5 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-[11px] font-semibold text-slate-300 hover:text-sky-200 transition">
                  ${esc(sc.label)}
                </button>
              `).join('')}
            </div>

            <button type="button" data-open-manual="${esc(m.id)}"
              class="inline-flex items-center gap-1 text-xs font-bold text-sky-300 group-hover:text-sky-200 ml-auto transition">
              <span>Abrir leitor</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </article>
      `;
    }).join('');
  }

  function renderReaderControls() {
    const idx = MANUALS.findIndex(m => m.id === activeManualId);
    const current = MANUALS[idx] || MANUALS[0];
    readerCodeEl.textContent = current.code;
    readerTitleEl.textContent = current.title || current.shortTitle;
    readerTitleEl.title = current.title || current.shortTitle;
    readerTimeEl.textContent = `• ${current.readTime || '4 min'} de leitura`;

    prevDocBtn.disabled = idx <= 0;
    nextDocBtn.disabled = idx < 0 || idx >= MANUALS.length - 1;

    tocBtnEl.className = tocOpen
      ? 'px-2.5 py-1 rounded-lg border border-sky-400/60 bg-sky-500/20 text-xs font-bold text-sky-200 transition'
      : 'px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-xs font-semibold text-slate-300 transition';

    container.querySelectorAll('.reader-font-btn').forEach(btn => {
      const act = btn.dataset.readerFont === readerFont;
      btn.className = act
        ? 'reader-font-btn px-2 py-0.5 rounded text-[11px] font-bold bg-sky-500 text-slate-950 transition'
        : 'reader-font-btn px-2 py-0.5 rounded text-[11px] font-semibold text-slate-400 hover:text-white transition';
    });
  }

  function openReader(manualId, anchor = '') {
    const target = MANUALS.find(m => m.id === manualId);
    if (!target) return;

    activeManualId = target.id;
    pendingAnchor = anchor || '';
    viewMode = 'reader';
    inDocQuery = '';
    findInputEl.value = '';
    findClearEl.classList.add('hidden');
    findNavEl.classList.add('hidden');
    findNavEl.classList.remove('flex');
    progressBarEl.style.width = '0%';

    libraryViewEl.classList.add('hidden');
    readerViewEl.classList.remove('hidden');
    renderReaderControls();

    if (loadedFile !== target.file) {
      loadedFile = target.file;
      loadingEl.classList.remove('hidden');
      iframeEl.src = `./${target.file}?v=${sessionVer}`;
    } else {
      applyReaderClassesToIframe();
      clearIframeHighlights();
      bindIframeProgress();
      if (pendingAnchor) {
        scrollToPendingAnchor();
      } else {
        try { iframeEl.contentWindow?.scrollTo({ top: 0, behavior: 'smooth' }); } catch { /* noop */ }
      }
    }
  }

  function openLibrary() {
    viewMode = 'library';
    clearIframeHighlights();
    inDocQuery = '';
    findInputEl.value = '';
    readerViewEl.classList.add('hidden');
    libraryViewEl.classList.remove('hidden');
    renderLibrary();
  }

  // Eventos da Biblioteca
  subtabsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.pops-subtab-btn');
    if (btn && btn.dataset.subtab !== activeSubtab) {
      activeSubtab = btn.dataset.subtab;
      renderSubtabs();
    }
  });

  goManualBtn.addEventListener('click', () => {
    activeSubtab = 'manual';
    renderLibrary();
  });

  areasEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.pop-area-btn');
    if (btn && btn.dataset.area !== activeArea) {
      activeArea = btn.dataset.area;
      renderLibrary();
    }
  });

  searchEl.addEventListener('input', (e) => {
    libraryQuery = e.target.value.trim();
    renderLibrary();
  });

  clearSearchEl.addEventListener('click', () => {
    libraryQuery = '';
    searchEl.value = '';
    renderLibrary();
    searchEl.focus();
  });

  resetBtnEl.addEventListener('click', () => {
    activeArea = 'todos';
    libraryQuery = '';
    searchEl.value = '';
    renderLibrary();
  });

  cardsGridEl.addEventListener('click', (e) => {
    const shortcutBtn = e.target.closest('[data-open-anchor]');
    if (shortcutBtn) {
      e.stopPropagation();
      openReader(shortcutBtn.dataset.openManual, shortcutBtn.dataset.openAnchor);
      return;
    }
    const card = e.target.closest('[data-open-manual]');
    if (card) {
      openReader(card.dataset.openManual, '');
    }
  });

  // Eventos do Leitor Focado
  backBtnEl.addEventListener('click', openLibrary);

  tocBtnEl.addEventListener('click', () => {
    tocOpen = !tocOpen;
    renderReaderControls();
    applyReaderClassesToIframe();
  });

  container.querySelectorAll('.reader-font-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      readerFont = btn.dataset.readerFont || 'md';
      saveFontPref(readerFont);
      renderReaderControls();
      applyReaderClassesToIframe();
    });
  });

  prevDocBtn.addEventListener('click', () => {
    const idx = MANUALS.findIndex(m => m.id === activeManualId);
    if (idx > 0) openReader(MANUALS[idx - 1].id);
  });

  nextDocBtn.addEventListener('click', () => {
    const idx = MANUALS.findIndex(m => m.id === activeManualId);
    if (idx >= 0 && idx < MANUALS.length - 1) openReader(MANUALS[idx + 1].id);
  });

  findInputEl.addEventListener('input', (e) => {
    inDocQuery = e.target.value;
    runIframeSearch(inDocQuery);
  });

  findInputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && searchMatches.length) {
      e.preventDefault();
      focusSearchMatch(activeMatchIdx + (e.shiftKey ? -1 : 1));
    }
  });

  findClearEl.addEventListener('click', () => {
    inDocQuery = '';
    findInputEl.value = '';
    runIframeSearch('');
    findInputEl.focus();
  });

  findPrevBtn.addEventListener('click', () => focusSearchMatch(activeMatchIdx - 1));
  findNextBtn.addEventListener('click', () => focusSearchMatch(activeMatchIdx + 1));

  iframeEl.addEventListener('load', () => {
    loadingEl.classList.add('hidden');
    applyReaderClassesToIframe();
    bindIframeProgress();
    if (inDocQuery.trim().length >= 2) {
      runIframeSearch(inDocQuery);
    }
    scrollToPendingAnchor();
  });

  const onKeyDown = (e) => {
    if (e.key === 'Escape' && viewMode === 'reader') {
      if (inDocQuery) {
        inDocQuery = '';
        findInputEl.value = '';
        runIframeSearch('');
      } else if (document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        openLibrary();
      }
    }
  };
  window.addEventListener('keydown', onKeyDown);

  activeStopper = () => {
    window.removeEventListener('keydown', onKeyDown);
    if (typeof iframeScrollCleanup === 'function') {
      iframeScrollCleanup();
      iframeScrollCleanup = null;
    }
  };

  renderLibrary();
}

export function stopPops() {
  if (typeof activeStopper === 'function') {
    activeStopper();
    activeStopper = null;
  }
}
