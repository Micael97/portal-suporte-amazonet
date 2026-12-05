const TOOLS = [
  {
    id: 'roteadores',
    label: 'Simulador 23 Roteadores',
    file: 'roteadores.html',
    desc: 'Réplica interativa de ONUs e roteadores (Huawei, ZTE, Intelbras, Sumec, KEO e Bridge).'
  },
  {
    id: 'velocidade',
    label: 'Teste de Velocidade (SpeedTest)',
    file: 'velocidade.html',
    desc: 'Guia POP-REDE-06, tabelas de referência e simulador de auditoria de SpeedTest (Download, Upload, Ping e Jitter).'
  },
  {
    id: 'terminal',
    label: 'Terminal PuTTY & OLT',
    file: 'terminal.html',
    desc: 'Guia operacional de acesso à OLT, simulador de terminal PuTTY e os 13 comandos padrão passo a passo.'
  },
  {
    id: 'latencia',
    label: 'Ping & Latência (RTT/Jitter)',
    file: 'latencia.html',
    desc: 'Guia POP-REDE-05 sobre latência, PING, RTT, TTFB, Throughput, simuladores interativos e diagnóstico de lag.'
  },
  {
    id: 'led_los',
    label: 'LEDs & Luz Vermelha (LOS)',
    file: 'led-los.html',
    desc: 'Guia POP-REDE-07: diagnóstico de LEDs (ONU, Roteador e Mesh), diferença de LOS fixo vs. piscando, simulador e máscara Hubsoft.'
  },
  {
    id: 'wifi',
    label: 'Redes Wi-Fi (2.4 / 5 / 6 GHz)',
    file: 'wifi.html',
    desc: 'Guia POP-WIFI-04: diferenças entre 2.4, 5 e 6 GHz, evolução Wi-Fi 1–7, Band Steering, vídeos e simulador.'
  },
  {
    id: 'rssi',
    label: 'RSSI, dBm & SNR (Wi-Fi)',
    file: 'rssi.html',
    desc: 'Guia POP-WIFI-03: intensidade (RSSI/dBm), qualidade (SNR), calculadora interativa, vistoria por cômodo e soluções.'
  },
  {
    id: 'rf_dbm',
    label: 'Potência RF (dB, dBm, dBi & EIRP)',
    file: 'rf-dbm.html',
    desc: 'Guia POP-RF-01: fundamentos de dB, dBm, dBi, calculadora de EIRP e simulador ISP de sinal óptico (CTO até a ONU).'
  },
  {
    id: 'titularidade',
    label: 'Troca de Titularidade',
    file: 'troca-titularidade.html',
    desc: 'Fluxograma POP-SAC-02: triagem, exceções, fluxo por canal (Chat/Tel/Loja), regras Hubsoft e gerador de máscara SAC.'
  }
];

const esc = (str) => String(str || '').replace(/[&<>"']/g, m => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[m]));

export function initFerramentas(container) {
  if (!container) return;

  let activeId = TOOLS[0].id;

  container.innerHTML = `
    <div class="space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div id="tools-tabs" class="flex flex-wrap items-center gap-2"></div>
        <a id="tool-open-external" href="./${esc(TOOLS[0].file)}" target="_blank" rel="noopener noreferrer"
          class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200">
          Abrir em Tela Cheia ↗
        </a>
      </div>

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

  const tabsEl = container.querySelector('#tools-tabs');
  const descEl = container.querySelector('#tool-desc');
  const iframeEl = container.querySelector('#tool-iframe');
  const extLinkEl = container.querySelector('#tool-open-external');

  function selectTool(id) {
    const tool = TOOLS.find(t => t.id === id) || TOOLS[0];
    activeId = tool.id;

    tabsEl.innerHTML = TOOLS.map(t => `
      <button data-tool="${esc(t.id)}" class="tool-tab-btn px-4 py-2 rounded-lg text-xs transition ${
        t.id === activeId
          ? 'font-bold bg-blue-600 text-white'
          : 'font-semibold bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
      }">
        ${esc(t.label)}
      </button>
    `).join('');

    descEl.textContent = tool.desc;
    extLinkEl.href = `./${tool.file}`;
    iframeEl.src = `./${tool.file}?v=${Date.now()}`;
  }

  tabsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.tool-tab-btn');
    if (btn && btn.dataset.tool !== activeId) {
      selectTool(btn.dataset.tool);
    }
  });

  selectTool(activeId);
}
