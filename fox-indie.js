// FOX INDIE — Assistente Interno Humanizado (100% gratuito, R$ 0, sem API paga)
// - Botão flutuante em todas as abas do portal
// - Camada 1: Base personalizada da Liderança (Firestore pops/_fox_indie_config + importador .txt/.md/.csv)
// - Camada 2: Dados reais do portal (NATIVE, Valores, Avisos, Escalas, Jornada) + Glossário ISP + Indexador dos 7 Manuais HTML
// - Camada 3: Consulta automática gratuita na Wikipédia PT-BR + envio de dúvidas sem resposta para a Liderança (fox_indie_duvidas)

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

import { esc, norm, copyText, showPortalToast } from './shared/utils.js';
import { logLeaderAction } from './shared/audit-log.js';
import {
  SECTORS,
  DEFAULT_SCHEDULES,
  getCurrentYM,
  buildMonthCfg,
  gridUsesExplicitE,
  gridHasAnyData,
  applyFixedStaffDefaults
} from './shared/escala-data.js';
import {
  isOffCode,
  isWorkingCode,
  formatFirstLastName,
  formatCompactHours,
  matchSpecialRowToStaff
} from './shared/escala-slim-ui.js';
import {
  ISP_GLOSSARY,
  SUPPORT_PLAYBOOKS,
  extractQueryTokens,
  matchCustomKbSmart,
  matchIspGlossary,
  matchSupportPlaybooks,
  searchManualsContent,
  isEligibleForWikipedia,
  searchWikipediaPt,
  buildGoogleSearchUrl,
  parseKnowledgeImportText
} from './shared/fox-knowledge.js';
import { DEFAULT_JORNADA } from './jornada-trabalho.js';
import { SECTOR_QUEUES, NATIVE_CONTACTS } from './native.js';
import { TABLES as EQUIP_TABLES } from './valor-equipamentos.js';

const FOX_CONFIG_COLLECTION = 'pops';
const FOX_CONFIG_DOC_ID = '_fox_indie_config';
const FOX_QUESTIONS_COLLECTION = 'fox_indie_duvidas';

const DEFAULT_CUSTOM_KB = [
  {
    id: 'kb_segunda_via',
    title: 'Segunda via, PIX e Desbloqueio em Confiança',
    keywords: 'segunda via, boleto, fatura, pix, desbloqueio, promessa, suspenso',
    reply: 'Oriente o cliente a gerar o boleto ou código PIX direto no Aplicativo Amazonet. Se o serviço estiver suspenso por atraso, confirme no Hubsoft se já houve desbloqueio em confiança nos últimos 30 dias antes de liberar.',
    mask: 'Cliente solicitou segunda via da fatura / liberação de acesso. Enviado código PIX/boleto pelo canal de atendimento e orientado sobre o prazo de compensação bancária.',
    tab: ''
  }
];

const TAB_OPTIONS = [
  ['', 'Nenhum atalho'],
  ['pops', 'POPs / Manuais'],
  ['escalas', 'Escalas & Jornada'],
  ['native', 'NATIVE (Ramais)'],
  ['valor-equipamentos', 'Valor Equipamentos'],
  ['ferramentas', 'Ferramentas'],
  ['avisos', 'Avisos Operacionais'],
  ['gameficacao', 'Gameficação'],
  ['ipc', 'IPC']
];

const TAB_LABELS = Object.fromEntries(TAB_OPTIONS);

const TONES = {
  amigavel: {
    label: 'Amigável & Próximo',
    emoji: '🌙',
    openings: (first) => [
      `Opa, ${first}! Achei isso aqui rapidinho pra você:`,
      `Bora resolver isso juntos, ${first}! Olha só:`,
      `Claro, ${first}! Já separei certinho aqui:`
    ],
    closings: [
      'Se precisar da máscara pronta ou de outro detalhe, só me chamar aqui! 😉',
      'Qualquer coisa, manda outra pergunta que eu puxo na hora pra você.'
    ],
    thanks: (first) => [
      `Imagina, ${first}! Tamo junto no plantão 🚀 Qualquer coisa só dar um alô.`,
      `Por nada, ${first}! Precisando agilizar outro atendimento, é só chamar por aqui 😊`
    ]
  },
  profissional: {
    label: 'Profissional & Direto',
    emoji: '🌙',
    openings: (first) => [
      `Olá, ${first}. Segue a orientação encontrada na base oficial:`,
      `Consultei os registros do portal. Confira:`,
      `Aqui estão os dados atualizados para o atendimento:`
    ],
    closings: ['Caso precise de outra consulta, estou à disposição.'],
    thanks: (first) => [`À disposição, ${first}. Bom trabalho!`]
  },
  energetico: {
    label: 'Energético & Motivacional',
    emoji: '🌙',
    openings: (first) => [
      `Na mão, ${first}! 🚀 Já puxei tudo pra agilizar:`,
      `Bora pra cima, ${first}! Olha a resposta certinha 👇`
    ],
    closings: ['Rumo à nota 5 no Hubsoft! Qualquer dúvida, chama aqui 🌟'],
    thanks: (first) => [`É isso aí, ${first}! 🔥 Tamo junto pra bater a meta do mês!`]
  }
};

let activeStopper = null;
let equipCatalogCache = null;

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function getTimeGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}

function getMergedEquipmentCatalog() {
  if (equipCatalogCache) return equipCatalogCache;
  const map = new Map();
  Object.entries(EQUIP_TABLES || {}).forEach(([tblKey, tbl]) => {
    (tbl.items || []).forEach(it => {
      const k = norm(it.name);
      if (!map.has(k)) {
        map.set(k, {
          name: it.name,
          cat: it.cat || '',
          prices: {},
          searchKey: norm(`${it.name} ${it.cat || ''}`)
        });
      }
      map.get(k).prices[tblKey] = it.price;
    });
  });
  equipCatalogCache = [...map.values()];
  return equipCatalogCache;
}

function getMergedFeesCatalog() {
  const map = new Map();
  Object.entries(EQUIP_TABLES || {}).forEach(([tblKey, tbl]) => {
    (tbl.fees || []).forEach(f => {
      const k = norm(f.title).replace(/\s*\(pj\)/g, '').trim();
      if (!map.has(k)) {
        map.set(k, {
          title: f.title.replace(/\s*\(PJ\)/i, '').trim(),
          note: f.notes || '',
          prices: {}
        });
      }
      map.get(k).prices[tblKey] = f.value;
    });
  });
  return [...map.values()];
}

function buildTechnicalKnowledge(firstName) {
  return [
    {
      id: 'cmp_los_potencia',
      topic: 'los',
      match: (q) =>
        (q.includes('los') || q.includes('luz vermelha')) &&
        (q.includes('potencia') || q.includes('atenuac') || q.includes('sinal alto') || q.includes('sinal baixo') || q.includes('dbm') || q.includes('saturad')),
      build: (tone) => ({
        bodyHtml: `${pick(tone.openings(firstName))} Boa pergunta! A diferença prática entre <strong>LED LOS</strong> e <strong>Potência Alta (Atenuação)</strong> é essencial no diagnóstico:`,
        detailBullets: [
          '🔴 <strong>LED LOS (Loss of Signal):</strong> significa <strong>perda total (ou quase total) de sinal óptico</strong> chegando na ONU (geralmente pior que <strong>-29 / -30 dBm</strong> ou fibra rompida/desconectada). Aqui a conexão <strong>cai totalmente</strong> e a ONU fica offline na OLT.',
          '⚠️ <strong>Potência / Atenuação Alta (ex.: -26 a -28,5 dBm):</strong> no dia a dia chama-se de "potência alta" quando o número negativo está alto (sinal fraco/atenuado). A ONU ainda pode ficar <strong>online (PON verde)</strong>, mas o cliente sofre <strong>quedas intermitentes, lentidão e perda de pacotes</strong> — e se piorar um pouco mais, vira <strong>LOS</strong>!',
          '💡 <strong>Obs. técnica (Sinal Saturado):</strong> se a potência estiver <em>forte demais</em> (acima de <strong>-12 dBm</strong>, tipo -8 dBm), também é problema porque satura/trava o receptor da ONU.',
          '✅ <strong>Resumo rápido:</strong> <strong>Atenuação alta</strong> = sinal fraco/instável (pode ainda autenticar); <strong>LOS</strong> = sinal zerou ou não fecha enlace (sem internet total).'
        ],
        actions: [
          { label: '📘 Abrir POPs / Manuais', openTab: 'pops' }
        ]
      })
    },
    {
      id: 'cmp_wifi_bands',
      topic: 'wifi',
      match: (q) =>
        !q.includes('smart tv') && !q.includes('televisao') && !/\btv\b/.test(q) && !q.includes('senha') && (
          (/\b(2[.,]?[45]\s*g(?:hz)?|24\s*ghz)\b/.test(q) && /\b(5\s*g(?:hz)?|5[.,]0\s*g(?:hz)?|6\s*g(?:hz)?)\b/.test(q)) ||
          ((q.includes('wifi') || q.includes('wi-fi') || q.includes('frequencia') || q.includes('banda') || q.includes('band steering')) &&
           (q.includes('diferenca') || q.includes('2.4') || q.includes('2,4') || q.includes('2.5') || q.includes('5g') || q.includes('6g')))
        ),
      build: (tone, raw) => {
        const typoHint = /2[.,]?5\s*g/i.test(raw)
          ? ' <em>(só um toque rápido: a frequência oficial do Wi-Fi é <strong>2.4 GHz</strong>, muita gente fala 2.5G no dia a dia 😉)</em>'
          : '';
        return {
          bodyHtml: `${pick(tone.openings(firstName))} Olha a diferença prática entre o Wi-Fi <strong>2.4 GHz</strong> e o <strong>5 GHz</strong>${typoHint}:`,
          detailBullets: [
            '📶 <strong>Wi-Fi 2.4 GHz (Mais alcance, menos velocidade):</strong> atravessa melhor paredes e chega mais longe, porém sofre muita interferência (vizinhos, micro-ondas, Bluetooth) e entrega ~40 a 90 Mbps reais. Ideal para cômodos distantes e dispositivos antigos/IoT.',
            '🚀 <strong>Wi-Fi 5 GHz (Mais velocidade, menos alcance):</strong> tem canais muito mais limpos e entrega planos altos (200, 400, 600+ Mega) com ping estável, mas perde força ao atravessar paredes. Ideal para usar próximo ao roteador (TV, celular moderno, notebook, games).',
            '✨ <strong>Wi-Fi 6 / Band Steering:</strong> o Band Steering unifica o nome da rede e escolhe a melhor banda automaticamente.',
            '✅ <strong>Dica pro atendimento:</strong> cliente reclamou que plano acima de 100 Mega só bate ~50 Mega no celular? Confirme se não está na rede <strong>2.4 GHz</strong>!'
          ],
          actions: [{ label: '📘 Abrir MANUAL-WIFI-04 (POPs)', openTab: 'pops' }]
        };
      }
    },
    {
      id: 'cmp_onu_roteador',
      topic: 'leds',
      match: (q) =>
        (q.includes('diferenca') || q.includes('vs') || q.includes('qual')) &&
        ((q.includes('onu') && q.includes('roteador')) || (q.includes('onu') && q.includes('ont'))),
      build: (tone) => ({
        bodyHtml: `${pick(tone.openings(firstName))} Essa confusão acontece direto com clientes! Veja a diferença:`,
        detailBullets: [
          '🔌 <strong>ONU Bridge:</strong> converte a fibra óptica para cabo de rede (sem Wi-Fi). Precisa de um <strong>Roteador</strong> ligado nela para autenticar PPPoE e distribuir Wi-Fi.',
          '📡 <strong>ONT (ONU com Wi-Fi integrado):</strong> faz tudo no mesmo aparelho (recebe a fibra e distribui Wi-Fi — ex.: ZTE F670L, Huawei EG8145V5).',
          '🛠️ <strong>Roteador separado:</strong> recebe cabo na porta WAN. Por isso, quando a fibra rompe, o LED <strong>LOS</strong> acende na <strong>ONU</strong>, e no roteador acende o LED <strong>WAN/Internet</strong>.'
        ],
        actions: [{ label: '📘 Abrir MANUAL-REDE-07 (POPs)', openTab: 'pops' }]
      })
    },
    {
      id: 'cmp_rssi_snr',
      topic: 'rssi',
      match: (q) => q.includes('rssi') || q.includes('snr') || q.includes('ruido'),
      build: (tone) => ({
        bodyHtml: `${pick(tone.openings(firstName))} Sobre <strong>RSSI</strong> e <strong>SNR</strong> no diagnóstico de Wi-Fi:`,
        detailBullets: [
          '📶 <strong>RSSI (Intensidade em dBm):</strong> mede quão forte o Wi-Fi chega no aparelho (<strong>-30 a -55</strong> excelente; <strong>-56 a -67</strong> bom; abaixo de <strong>-75</strong> crítico).',
          '🔇 <strong>SNR (Sinal-Ruído em dB):</strong> mede quão limpo está o sinal em relação à interferência. Acima de <strong>25 dB</strong> é ótimo; abaixo de <strong>15 dB</strong> gera quedas mesmo com sinal cheio.',
          '💡 <strong>Dica:</strong> se o RSSI estiver bom mas travar, troque o canal Wi-Fi ou migre o aparelho para <strong>5 GHz</strong>.'
        ],
        actions: [{ label: '📘 Abrir MANUAL-WIFI-03 (POPs)', openTab: 'pops' }]
      })
    },
    {
      id: 'cmp_ping_latencia',
      topic: 'latencia',
      match: (q) =>
        q.includes('ping') || q.includes('latencia') || q.includes('jitter') || q.includes('rtt') || q.includes('lag') || q.includes('jogo') || q.includes('perda de pacote'),
      build: (tone) => ({
        bodyHtml: `${pick(tone.openings(firstName))} Para <strong>Ping alto, Latência ou Lag em jogos</strong>, siga esse checklist:`,
        detailBullets: [
          '⏱️ <strong>Ping / Latência (ms):</strong> é o tempo de resposta (ida e volta) — diferente da velocidade em Mega. Mesmo um plano alto pode dar lag se houver oscilação.',
          '📉 <strong>Jitter e Perda de Pacotes:</strong> causam travamento em jogos e voz picotada em chamadas.',
          '🛠️ <strong>Roteiro rápido:</strong> oriente testar no <strong>cabo de rede</strong> (Wi-Fi 2.4 GHz eleva o jitter), confirme se não há downloads/uploads saturando a rede e cheque o sinal óptico na OLT.'
        ],
        actions: [{ label: '📘 Abrir MANUAL-REDE-05 (POPs)', openTab: 'pops' }]
      })
    },
    {
      id: 'topic_velocidade',
      topic: 'velocidade',
      match: (q) =>
        q.includes('velocidade') || q.includes('speedtest') || q.includes('lentidao') || q.includes('lento') || q.includes('lenta') || q.includes('nao bate') || q.includes('mega'),
      build: (tone) => ({
        bodyHtml: `${pick(tone.openings(firstName))} Quando o cliente relata <strong>lentidão ou velocidade abaixo do contratado</strong>, valide estes 3 pontos:`,
        detailBullets: [
          '🔌 <strong>1. Fast (10/100) vs Gigabit (10/100/1000):</strong> porta ou placa Fast limita o teste a ~94 Mbps mesmo em planos de 300/500 Mega. Acima de 100 Mega exige porta Gigabit e cabo CAT5e/CAT6.',
          '📶 <strong>2. Banda do Wi-Fi:</strong> no <strong>2.4 GHz</strong> dificilmente passa de 70–90 Mbps; peça teste no <strong>5 GHz</strong> próximo ao roteador.',
          '🧪 <strong>3. Teste limpo:</strong> pause downloads/TVs durante o SpeedTest e confirme se o sinal óptico (dBm) está dentro do ideal.'
        ],
        actions: [
          { label: '📘 Abrir MANUAL-REDE-06 (POPs)', openTab: 'pops' },
          { label: '🔧 Compatibilidade (Ferramentas)', openTab: 'ferramentas' }
        ]
      })
    },
    {
      id: 'topic_potencia_optica',
      topic: 'dbm',
      match: (q) =>
        (q.includes('potencia') || q.includes('atenuac') || q.includes('sinal optico') || q.includes('dbm') || q.includes('eirp')) &&
        !q.includes('los'),
      build: (tone) => ({
        bodyHtml: `${pick(tone.openings(firstName))} Sobre <strong>Potência Óptica (RF / dBm)</strong> na fibra GPON:`,
        detailBullets: [
          '✅ <strong>Ideal:</strong> entre <strong>-14 dBm e -25 dBm</strong> — sinal estável e saudável.',
          '⚠️ <strong>Atenção / Limite:</strong> entre <strong>-25,1 dBm e -27,5 dBm</strong> — pode oscilar; confira dobras no cordão/drop.',
          '🔴 <strong>Crítico (Atenuação alta):</strong> abaixo de <strong>-27,5 dBm</strong> (ex.: -29, -31 dBm) — alto risco de quedas/LOS; exige O.S.',
          '⚡ <strong>Saturado:</strong> acima de <strong>-12 dBm</strong> — sinal forte demais, pode travar a ONU.',
          '💡 <em>Dica: você pode mandar o valor direto, tipo <strong>"sinal -28 dBm"</strong>, que eu já faço o diagnóstico na hora!</em>'
        ],
        actions: [{ label: '📘 Abrir MANUAL-RF-01 (POPs)', openTab: 'pops' }]
      })
    }
  ];
}

export function stopFoxIndie() {
  if (typeof activeStopper === 'function') {
    activeStopper();
    activeStopper = null;
  }
}

export function initFoxIndie({
  db,
  isLeader = false,
  userUid = '',
  userRole = 'operador',
  userName = '',
  userEmail = '',
  onNavigate
}) {
  stopFoxIndie();

  let disposed = false;
  let listenersStarted = false;
  const unsubs = [];

  const displayName = String(userName || userEmail.split('@')[0] || 'Colega').trim();
  const firstName = displayName.split(/\s+/)[0] || 'Colega';
  const actor = { uid: userUid, name: displayName, email: userEmail, role: userRole };
  const currentYM = getCurrentYM();
  const monthCfg = buildMonthCfg(currentYM, true);

  const initialGrids = {};
  ['helpdesk', 'teleoperadores', 'lideranca', 'sucesso_cliente'].forEach(secKey => {
    initialGrids[secKey] = applyFixedStaffDefaults(
      DEFAULT_SCHEDULES[`${currentYM}_${secKey}`] || {},
      secKey,
      monthCfg
    );
  });

  const LUNA_POS_KEY = 'amz_luna_fab_pos';
  const LUNA_HIDDEN_KEY = 'amz_luna_hidden';

  function loadStoredPos() {
    try {
      const raw = localStorage.getItem(LUNA_POS_KEY);
      if (!raw) return null;
      const p = JSON.parse(raw);
      if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) return { x: p.x, y: p.y };
    } catch { /* noop */ }
    return null;
  }

  function saveStoredPos(pos) {
    try {
      if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y)) {
        localStorage.setItem(LUNA_POS_KEY, JSON.stringify({ x: Math.round(pos.x), y: Math.round(pos.y) }));
      }
    } catch { /* noop */ }
  }

  function loadStoredHidden() {
    try { return localStorage.getItem(LUNA_HIDDEN_KEY) === '1'; } catch { return false; }
  }

  function saveStoredHidden(hidden) {
    try { localStorage.setItem(LUNA_HIDDEN_KEY, hidden ? '1' : '0'); } catch { /* noop */ }
  }

  const state = {
    open: false,
    hidden: loadStoredHidden(),
    fabPos: loadStoredPos(), // { x, y } ou null (canto inferior direito padrão)
    panelPos: null,          // { x, y } quando o usuário arrasta a janela aberta
    configOpen: false,
    configSubtab: 'base', // 'base' | 'importar' | 'duvidas'
    savingConfig: false,
    typing: false,
    typingLabel: '',
    lastTopic: null,
    prefillKb: null, // { title, keywords, suggestionId }
    importPreview: [],
    importFilename: '',
    agentQuestions: [],
    agentQuestionsPermError: false,
    sentQuestions: new Set(),
    sendingQuestionKey: '',
    config: {
      botName: 'Luna',
      tone: 'amigavel',
      welcomeOverride: '',
      customKb: [...DEFAULT_CUSTOM_KB]
    },
    jornadaRows: DEFAULT_JORNADA,
    scheduleGrids: initialGrids,
    avisos: [],
    avisosLoaded: false,
    messages: []
  };

  let questionsListenerStarted = false;
  const techKnowledge = buildTechnicalKnowledge(firstName);

  function getActiveTone() {
    return TONES[state.config.tone] || TONES.amigavel;
  }

  function getPendingQuestionsCount() {
    return state.agentQuestions.filter(q => (q.status || 'pendente') === 'pendente').length;
  }

  function formatShortDateTime(ms) {
    if (!ms) return '';
    try {
      const dt = new Date(ms);
      const dd = String(dt.getDate()).padStart(2, '0');
      const mm = String(dt.getMonth() + 1).padStart(2, '0');
      const hh = String(dt.getHours()).padStart(2, '0');
      const mi = String(dt.getMinutes()).padStart(2, '0');
      return `${dd}/${mm} ${hh}:${mi}`;
    } catch {
      return '';
    }
  }

  function buildWelcomeMessage() {
    const bot = esc(state.config.botName || 'Luna');
    if (state.config.welcomeOverride && state.config.welcomeOverride.trim()) {
      return {
        from: 'bot',
        bodyHtml: esc(state.config.welcomeOverride.trim()).replace(/\n/g, '<br>'),
        detailBullets: [],
        actions: []
      };
    }
    return {
      from: 'bot',
      bodyHtml: `Olá, tudo bem? 😊 Sou a <strong>${bot}</strong>, sua assistente! Irei tirar as suas dúvidas sobre atendimento.`,
      detailBullets: [],
      actions: []
    };
  }

  state.messages = [buildWelcomeMessage()];

  // Cria root dedicado fora do fluxo das abas
  const root = document.createElement('div');
  root.id = 'fox-indie-root';
  document.body.appendChild(root);

  function startLeaderQuestionsListener() {
    if (questionsListenerStarted || !isLeader || !db || disposed) return;
    questionsListenerStarted = true;
    try {
      const qRef = query(collection(db, FOX_QUESTIONS_COLLECTION), orderBy('createdAtMs', 'desc'), limit(40));
      const unsubQ = onSnapshot(qRef, (snap) => {
        if (disposed) return;
        state.agentQuestionsPermError = false;
        state.agentQuestions = snap.docs.map(d => ({ id: d.id, ...(d.data() || {}) }));
        render();
      }, (err) => {
        if (disposed) return;
        if (err && String(err.code || '').includes('permission')) {
          state.agentQuestionsPermError = true;
          render();
        }
      });
      unsubs.push(unsubQ);
    } catch (err) {
      console.warn('FOX INDIE: erro ao ouvir dúvidas dos agentes:', err?.message || err);
    }
  }

  function startLiveListeners() {
    if (listenersStarted || !db || disposed) return;
    listenersStarted = true;

    // 1. Configuração personalizada da liderança (pops/_fox_indie_config)
    try {
      const unsubCfg = onSnapshot(doc(db, FOX_CONFIG_COLLECTION, FOX_CONFIG_DOC_ID), (snap) => {
        if (disposed || !snap.exists()) return;
        const d = snap.data() || {};
        if (typeof d.botName === 'string' && d.botName.trim()) state.config.botName = d.botName.trim();
        if (typeof d.tone === 'string' && TONES[d.tone]) state.config.tone = d.tone;
        if (typeof d.welcomeOverride === 'string') state.config.welcomeOverride = d.welcomeOverride;
        if (Array.isArray(d.customKb)) state.config.customKb = d.customKb;
        if (state.messages.length === 1 && state.messages[0].from === 'bot') {
          state.messages[0] = buildWelcomeMessage();
        }
        render();
      }, () => {});
      unsubs.push(unsubCfg);
    } catch (err) {
      console.warn('FOX INDIE: erro ao ouvir configuração:', err?.message || err);
    }

    // 2. Avisos / Massivas ao vivo
    try {
      const avisosQ = query(collection(db, 'avisos'), orderBy('createdAt', 'desc'), limit(15));
      const unsubAv = onSnapshot(avisosQ, (snap) => {
        if (disposed) return;
        state.avisos = snap.docs.map(d => ({ id: d.id, ...(d.data() || {}) }));
        state.avisosLoaded = true;
      }, () => {
        if (disposed) return;
        state.avisosLoaded = true;
      });
      unsubs.push(unsubAv);
    } catch (err) {
      console.warn('FOX INDIE: erro ao ouvir avisos:', err?.message || err);
    }

    // 3. Jornada de Trabalho (horários e intervalos)
    try {
      const unsubJt = onSnapshot(doc(db, 'jornada_trabalho', 'padrao'), (snap) => {
        if (disposed) return;
        if (snap.exists() && Array.isArray(snap.data()?.rows) && snap.data().rows.length) {
          state.jornadaRows = snap.data().rows;
        }
      }, () => {});
      unsubs.push(unsubJt);
    } catch (err) {
      console.warn('FOX INDIE: erro ao ouvir jornada:', err?.message || err);
    }

    // 4. Escalas mensais do mês atual
    ['helpdesk', 'teleoperadores', 'lideranca'].forEach(secKey => {
      const docKey = `${currentYM}_${secKey}`;
      try {
        const unsubSc = onSnapshot(doc(db, 'escalas_mensais', docKey), (snap) => {
          if (disposed) return;
          if (snap.exists()) {
            const d = snap.data() || {};
            const rawGrid = (d.grid && Object.keys(d.grid).length)
              ? d.grid
              : (DEFAULT_SCHEDULES[docKey] || {});
            state.scheduleGrids[secKey] = applyFixedStaffDefaults(rawGrid, secKey, monthCfg);
          }
        }, () => {});
        unsubs.push(unsubSc);
      } catch (err) {
        console.warn(`FOX INDIE: erro ao ouvir escala ${secKey}:`, err?.message || err);
      }
    });

    // 5. Fila de dúvidas enviadas pelos agentes (Liderança)
    startLeaderQuestionsListener();
  }

  async function saveConfigToFirestore(summaryText) {
    if (!db || !isLeader) return false;
    state.savingConfig = true;
    render();
    try {
      await setDoc(doc(db, FOX_CONFIG_COLLECTION, FOX_CONFIG_DOC_ID), {
        botName: state.config.botName,
        tone: state.config.tone,
        welcomeOverride: state.config.welcomeOverride,
        customKb: state.config.customKb,
        updatedAt: new Date().toISOString(),
        updatedBy: displayName
      }, { merge: true });
      await logLeaderAction(db, {
        module: 'pops',
        action: 'update',
        summary: summaryText || `Personalizou a assistente ${state.config.botName}`,
        target: FOX_CONFIG_DOC_ID,
        actor
      });
      showPortalToast(`Configuração da ${state.config.botName} salva para toda a equipe!`, 'success', 2600);
      return true;
    } catch (err) {
      console.error('Erro ao salvar config FOX INDIE:', err);
      showPortalToast('Não foi possível salvar no Firestore. Verifique sua conexão.', 'error', 3000);
      return false;
    } finally {
      if (!disposed) {
        state.savingConfig = false;
        render();
      }
    }
  }

  async function sendQuestionToLeadership(rawQuestion, source = 'not_found') {
    const cleanQ = String(rawQuestion || '').trim().slice(0, 300);
    const key = norm(cleanQ);
    if (!cleanQ || !db || state.sentQuestions.has(key) || state.sendingQuestionKey === key) return;

    state.sendingQuestionKey = key;
    render();
    try {
      await addDoc(collection(db, FOX_QUESTIONS_COLLECTION), {
        question: cleanQ,
        source: source === 'wikipedia' ? 'wikipedia' : 'not_found',
        agentUid: userUid || '',
        agentName: displayName.slice(0, 120),
        agentEmail: (userEmail || '').slice(0, 140),
        status: 'pendente',
        createdAt: new Date().toISOString(),
        createdAtMs: Date.now()
      });
      state.sentQuestions.add(key);
      showPortalToast(`Dúvida enviada para a Liderança! Assim que atualizarem, a ${state.config.botName || 'Luna'} já responde.`, 'success', 3400);
    } catch (err) {
      console.error('Erro ao enviar dúvida para liderança:', err);
      const isPerm = String(err?.code || '').includes('permission');
      showPortalToast(
        isPerm
          ? 'Permissão pendente no Firestore: peça ao Admin para publicar a regra da coleção fox_indie_duvidas.'
          : 'Não foi possível enviar agora. Tente novamente em instantes.',
        'error',
        4200
      );
    } finally {
      if (!disposed) {
        state.sendingQuestionKey = '';
        render();
      }
    }
  }

  async function markAgentQuestionResolved(docId, silent = false) {
    if (!db || !isLeader || !docId) return;
    try {
      await updateDoc(doc(db, FOX_QUESTIONS_COLLECTION, docId), {
        status: 'atendida',
        resolvedBy: displayName,
        resolvedAt: new Date().toISOString()
      });
      if (!silent) showPortalToast('Dúvida marcada como atendida!', 'success', 2000);
    } catch (err) {
      console.error('Erro ao atualizar dúvida:', err);
      if (!silent) showPortalToast('Não foi possível atualizar o status da dúvida.', 'error', 2600);
    }
  }

  async function removeAgentQuestion(docId) {
    if (!db || !isLeader || !docId) return;
    try {
      await deleteDoc(doc(db, FOX_QUESTIONS_COLLECTION, docId));
      showPortalToast('Dúvida removida da fila.', 'success', 2000);
    } catch (err) {
      console.error('Erro ao excluir dúvida:', err);
      showPortalToast('Não foi possível excluir a dúvida.', 'error', 2600);
    }
  }

  function openTeachFormForQuestion(questionText, suggestionId = '') {
    if (!isLeader) return;
    const clean = String(questionText || '').trim();
    const tokens = extractQueryTokens(clean);
    const titleGuess = clean
      .replace(/^(o\s+que\s+(?:e|é|sao|são|significa)|como\s+funciona|qual\s+(?:e|é)\s+a?\s*)/i, '')
      .replace(/[?!.]+$/, '')
      .trim();
    state.prefillKb = {
      title: (titleGuess || clean).slice(0, 100),
      keywords: (tokens.length ? tokens.join(', ') : clean).slice(0, 200),
      suggestionId: suggestionId || ''
    };
    state.configOpen = true;
    state.configSubtab = 'base';
    render();
    setTimeout(() => root.querySelector('#fox-kb-reply')?.focus(), 60);
  }

  function computeTodayScheduleSnapshot() {
    const todayKey = String(new Date().getDate()).padStart(2, '0');
    const working = [];
    const off = [];
    ['helpdesk', 'teleoperadores', 'lideranca'].forEach(secKey => {
      const cfg = SECTORS[secKey];
      const grid = state.scheduleGrids[secKey] || {};
      const hasExplicitE = gridUsesExplicitE(grid);
      const useImplicitE = !hasExplicitE && gridHasAnyData(grid);
      (cfg?.staff || []).forEach(person => {
        const code = (grid[person.id] || {})[todayKey] || '';
        const item = {
          name: formatFirstLastName(person.name),
          fullName: person.name,
          sector: cfg.label,
          hours: formatCompactHours(person.turno),
          code
        };
        if (isOffCode(code)) off.push(item);
        else if (isWorkingCode(code, useImplicitE)) working.push(item);
      });
    });
    return { working, off };
  }

  function answerQuestion(rawText) {
    const q = norm(rawText);
    const tone = getActiveTone();

    // 0. Agradecimentos / Despedidas
    if (/\b(obrigad|valeu|vlw|tmj|show|perfeito|top|ajudou muito|resolvido)\b/.test(q) && q.length < 48) {
      return { bodyHtml: pick(tone.thanks(firstName)), detailBullets: [], actions: [] };
    }

    // 0.5 Saudações
    if (/^(oi|ola|opa|fala|eai|e ai|bom dia|boa tarde|boa noite|tudo bem|td bem)\b/.test(q) && q.length < 38) {
      const saud = getTimeGreeting();
      const msg = state.config.tone === 'profissional'
        ? `${saud}, ${esc(firstName)}. Sou a ${esc(state.config.botName || 'Luna')}. Como posso ajudar no seu atendimento agora?`
        : `${saud}, ${esc(firstName)}! Tudo ótimo por aqui 😊 Pode mandar sua dúvida (migração de plano, CGNAT, DyingGasp, LOS, sinal dBm, Wi-Fi, ramais, equipamentos, titularidade ou escalas)!`;
      return { bodyHtml: msg, detailBullets: [], actions: [] };
    }

    // 0.6 Pedido de ajuda / o que a Luna sabe responder
    if (/^(ajuda|me ajuda|help|menu)\b/.test(q) || /\b(o que voce sabe|o que vc sabe|quais duvidas|o que voce responde|como voce ajuda|quais temas)\b/.test(q)) {
      return {
        bodyHtml: `Olá, tudo bem? 😊 Sou a <strong>${esc(state.config.botName || 'Luna')}</strong>! Olha tudo que já consigo responder na hora pra você:`,
        detailBullets: [
          '📋 <strong>Atendimento & SAC:</strong> migração/upgrade de plano, troca de titularidade, cancelamento/retenção, segunda via/PIX, troca de senha Wi-Fi, abertura de O.S./visita técnica e boas práticas.',
          '📡 <strong>Diagnóstico Técnico & Telecom:</strong> CGNAT, IPv6, PPPoE, DNS, DHCP, Bridge/Duplo NAT, GPON/OLT/CTO, DyingGasp, LED LOS vs potência alta, dBm/RSSI, 2.4 vs 5 GHz, Smart TV, lentidão e compatibilidade de planos.',
          '📞 <strong>Dados ao vivo do Portal:</strong> ramais NATIVE (cópia em 1 clique), valores de equipamentos/taxas (Santarém/Manaus/PJ), massivas ativas, escalas de folga e intervalos.'
        ],
        actions: [
          { label: '📘 Abrir POPs / Manuais', openTab: 'pops' },
          { label: '🛠️ Abrir Ferramentas', openTab: 'ferramentas' }
        ]
      };
    }

    // 0.7 Memória curta de contexto (pedir máscara logo após um tópico)
    if (/\b(mascara|modelo|texto pronto|copiar)\b/.test(q) && state.lastTopic) {
      if (state.lastTopic === 'los') {
        const maskLos = 'Cliente relata LED LOS vermelho na ONU. Confirmado que os cabos internos estão conectados e sem dobras aparentes; verificado na OLT sem sinal óptico (LOS). Encaminhado para verificação física/reparo na fibra.';
        return {
          bodyHtml: `Com certeza, ${esc(firstName)}! Como estávamos falando de <strong>LED LOS vermelho</strong>, já deixei a máscara pronta pro Hubsoft aqui 👇`,
          detailBullets: [`<span class="font-mono text-[11px] text-sky-200">"${esc(maskLos)}"</span>`],
          actions: [{ label: '📋 Copiar máscara LOS', copy: maskLos, toast: 'Máscara de LOS copiada!' }]
        };
      }
      if (state.lastTopic.startsWith('kb:')) {
        const item = state.config.customKb.find(k => k.id === state.lastTopic.slice(3));
        if (item && item.mask) {
          return {
            bodyHtml: `Tá na mão! Peguei a máscara de <strong>${esc(item.title)}</strong> cadastrada pela liderança:`,
            detailBullets: [`<span class="font-mono text-[11px] text-sky-200">"${esc(item.mask)}"</span>`],
            actions: [{ label: '📋 Copiar máscara', copy: item.mask, toast: 'Máscara copiada!' }]
          };
        }
      }
      if (state.lastTopic.startsWith('isp:')) {
        const item = ISP_GLOSSARY.find(g => g.id === state.lastTopic.slice(4));
        if (item && item.mask) {
          return {
            bodyHtml: `Na mão, ${esc(firstName)}! Segue a máscara pronta sobre <strong>${esc(item.title)}</strong> pro Hubsoft:`,
            detailBullets: [`<span class="font-mono text-[11px] text-sky-200">"${esc(item.mask)}"</span>`],
            actions: [{ label: '📋 Copiar máscara', copy: item.mask, toast: 'Máscara copiada!' }]
          };
        }
      }
      if (state.lastTopic.startsWith('pb:')) {
        const item = SUPPORT_PLAYBOOKS.find(p => p.id === state.lastTopic.slice(3));
        if (item && item.mask) {
          return {
            bodyHtml: `Na mão, ${esc(firstName)}! Segue a máscara pronta de <strong>${esc(item.title)}</strong> pro Hubsoft:`,
            detailBullets: [`<span class="font-mono text-[11px] text-sky-200">"${esc(item.mask)}"</span>`],
            actions: [{ label: '📋 Copiar máscara', copy: item.mask, toast: 'Máscara copiada!' }]
          };
        }
      }
    }

    // 1. Base Personalizada da Liderança (prioridade máxima, com busca inteligente por sinônimos e radicais!)
    const customHit = matchCustomKbSmart(rawText, state.config.customKb);
    if (customHit) {
      state.lastTopic = `kb:${customHit.id}`;
      const actions = [];
      if (customHit.mask) {
        actions.push({ label: '📋 Copiar máscara pronta', copy: customHit.mask, toast: 'Máscara copiada!' });
      }
      if (customHit.tab && TAB_LABELS[customHit.tab]) {
        actions.push({ label: `Abrir ${TAB_LABELS[customHit.tab]}`, openTab: customHit.tab });
      }
      return {
        bodyHtml: `${pick(tone.openings(firstName))} sobre <strong>${esc(customHit.title)}</strong>:<br><br>${esc(customHit.reply).replace(/\n/g, '<br>')}`,
        detailBullets: customHit.mask
          ? ['<span class="text-slate-400 text-[11px]">Máscara pronta cadastrada pela liderança disponível abaixo 👇</span>']
          : [],
        actions
      };
    }

    // 2. Diagnóstico numérico de sinal dBm / RSSI
    const dbmMatch = q.match(/(-\d+(?:[.,]\d+)?)\s*(?:dbm|db|rssi)?/);
    if (dbmMatch && (q.includes('dbm') || q.includes('sinal') || q.includes('rx') || q.includes('olt') || q.includes('rssi') || q.includes('optico') || q.includes('fibra') || q.includes('potencia'))) {
      state.lastTopic = 'dbm';
      const val = parseFloat(dbmMatch[1].replace(',', '.'));
      if (q.includes('rssi') || val <= -40) {
        let fala = '';
        if (val >= -55) fala = `Opa! <strong>${val} dBm</strong> no Wi-Fi está <strong>excelente</strong> — o aparelho está bem perto do roteador e aproveita a velocidade máxima.`;
        else if (val >= -67) fala = `Tranquilo! <strong>${val} dBm</strong> no Wi-Fi é um sinal <strong>bom e estável</strong>.`;
        else if (val >= -75) fala = `Olha, <strong>${val} dBm</strong> no Wi-Fi já está <strong>fraco (no limite)</strong>. Oriente aproximar do roteador ou testar no 2.4 GHz / cabo.`;
        else fala = `Vish, <strong>${val} dBm</strong> no Wi-Fi está <strong>crítico</strong>! Nessa distância o cliente vai sentir quedas mesmo com a fibra normal.`;
        return {
          bodyHtml: fala,
          detailBullets: ['Referência Wi-Fi: <strong>-30 a -55</strong> Excelente • <strong>-56 a -67</strong> Bom • <strong>-68 a -75</strong> Limite • <strong>&lt; -75</strong> Crítico.'],
          actions: [{ label: '📘 Abrir POPs (RSSI)', openTab: 'pops' }]
        };
      }
      let fala = '';
      if (val > -12) fala = `Atenção, ${esc(firstName)}! <strong>${val} dBm</strong> está <strong>saturado</strong> (forte demais, acima de -12 dBm) — pode travar ou prejudicar a ONU.`;
      else if (val >= -25) fala = `Show! <strong>${val} dBm</strong> está na faixa <strong>ideal</strong> da fibra (-14 a -25 dBm) ✅ Pode descartar atenuação e focar em PPPoE/Wi-Fi.`;
      else if (val >= -27.5) fala = `Fica de olho: <strong>${val} dBm</strong> entrou na zona de <strong>atenção/limite</strong> (-25,1 a -27,5 dBm) ⚠️ Cheque dobras na fibra; se houver quedas, abra O.S. de atenuação.`;
      else fala = `Opa, <strong>${val} dBm</strong> já está <strong>crítico / muito atenuado</strong> (abaixo de -27,5 dBm) 🔴 Alta chance de quedas ou LOS! Valide o conector verde e abra O.S. para reparo óptico.`;
      return {
        bodyHtml: fala,
        detailBullets: ['Faixa GPON: <strong>-14 a -25 dBm</strong> Ideal • <strong>-25,1 a -27,5</strong> Atenção • <strong>abaixo de -27,5</strong> Crítico.'],
        actions: [{ label: '📘 Abrir POPs (Potência RF)', openTab: 'pops' }]
      };
    }

    // 3. Comparações e Tópicos Técnicos dos 7 Manuais
    for (const entry of techKnowledge) {
      if (entry.match(q)) {
        state.lastTopic = entry.topic;
        return entry.build(tone, rawText);
      }
    }

    // 4. LED LOS Vermelho (tratativa direta — exceto quando pergunta especificamente sobre DyingGasp)
    if (!q.includes('dyinggasp') && !q.includes('dying gasp') && (q.includes('los') || q.includes('luz vermelha') || q.includes('led vermelho') || q.includes('fibra rompida'))) {
      state.lastTopic = 'los';
      const maskLos = 'Cliente relata LED LOS vermelho na ONU. Confirmado que os cabos internos estão conectados e sem dobras aparentes; verificado na OLT sem sinal óptico (LOS). Encaminhado para verificação física/reparo na fibra.';
      return {
        bodyHtml: `${pick(tone.openings(firstName))} Quando o cliente relata <strong>luz vermelha (LOS)</strong>, confirme rapidinho esses 3 pontos antes de abrir O.S.:`,
        detailBullets: [
          '<strong>1. É o LED LOS mesmo?</strong> <strong>LOS na ONU</strong> = falha física na fibra. <strong>WAN/Internet no roteador</strong> (com PON verde) = falha lógica (PPPoE, cabo WAN solto ou bloqueio).',
          '<strong>2. Fixo ou piscando?</strong> <strong>Fixo</strong> = ausência total de sinal (rompimento externo/CTO ou conector solto); <strong>Piscando</strong> = sinal muito atenuado.',
          '<strong>3. Teste rápido:</strong> confirme se o cabo fino da fibra não dobrou, reinicie a ONU por 30s e valide na OLT/Avisos se não há massiva na CTO.',
          `<span class="text-slate-400">${pick(tone.closings)}</span>`
        ],
        actions: [
          { label: '📋 Copiar máscara LOS', copy: maskLos, toast: 'Máscara de LOS copiada!' },
          { label: '📘 Abrir MANUAL-REDE-07', openTab: 'pops' }
        ]
      };
    }

    // 5. Troca de Titularidade
    if (q.includes('titularidade') || q.includes('troca de titular') || q.includes('falecimento') || q.includes('obito')) {
      state.lastTopic = 'titularidade';
      return {
        bodyHtml: `${pick(tone.openings(firstName))} Na <strong>Troca de Titularidade</strong>, confira esse checklist pra não ter erro no Hubsoft:`,
        detailBullets: [
          '• <strong>Financeiro zerado:</strong> sem faturas vencidas no titular atual.',
          '• <strong>CPF na Amazonet e na Mania:</strong> pesquise sempre nas duas bases; débito em contrato inativo exige quitação antes.',
          '• <strong>Falecimento:</strong> anexe foto legível do <strong>Atestado de Óbito</strong> na aba Anexos do Hubsoft (dispensa ligação ao titular anterior).',
          '• <strong>Fechamento:</strong> só conclua o atendimento depois que o novo titular <strong>assinar o contrato digital no App Amazonet</strong>.'
        ],
        actions: [{ label: '📘 Abrir MANUAL-SAC-02 (POPs)', openTab: 'pops' }]
      };
    }

    // 5.5 Camada 2A-1 — Roteiros Práticos de Atendimento (Migração de Plano, DyingGasp/Terminal, Sem Internet, Lentidão, Senha Wi-Fi, Smart TV, Cancelamento, O.S./Visita, Equipamento Queimado...)
    if (!/\b(valor|preco|custa|quanto|taxa|ramal|ramais|folga|escala|intervalo|massiva)\b/.test(q)) {
      const pbHit = matchSupportPlaybooks(rawText);
      if (pbHit) {
        state.lastTopic = `pb:${pbHit.id}`;
        const actions = [];
        if (pbHit.mask) {
          actions.push({ label: '📋 Copiar máscara pronta', copy: pbHit.mask, toast: 'Máscara copiada!' });
        }
        if (pbHit.tab && TAB_LABELS[pbHit.tab]) {
          actions.push({ label: `🛠️ Abrir ${TAB_LABELS[pbHit.tab]}`, openTab: pbHit.tab });
        }
        return {
          bodyHtml: `${pick(tone.openings(firstName))}<br><br>${pbHit.summary}`,
          detailBullets: pbHit.bullets,
          actions
        };
      }
    }

    // 5.6 Camada 2A-2 — Glossário Técnico Telecom / Provedor (ISP: CGNAT, IPv6, PPPoE, DNS, DHCP, Bridge, NAT, GPON, Mesh, VLAN, TR-069...)
    if (!/\b(valor|preco|custa|quanto|taxa)\b/.test(q)) {
      const ispHit = matchIspGlossary(rawText);
      if (ispHit) {
        state.lastTopic = `isp:${ispHit.id}`;
        const actions = [];
        if (ispHit.mask) {
          actions.push({ label: '📋 Copiar máscara pronta', copy: ispHit.mask, toast: 'Máscara copiada!' });
        }
        if (ispHit.tab && TAB_LABELS[ispHit.tab]) {
          actions.push({ label: `📘 Abrir ${TAB_LABELS[ispHit.tab]}`, openTab: ispHit.tab });
        }
        return {
          bodyHtml: `${pick(tone.openings(firstName))}<br><br>${ispHit.summary}`,
          detailBullets: ispHit.bullets,
          actions
        };
      }
    }

    // 6. Taxas reais (valor-equipamentos.js)
    if (q.includes('taxa') || q.includes('mudanca') || q.includes('comodo') || q.includes('endereco') || q.includes('faturada') || q.includes('excedente') || q.includes('cabo')) {
      state.lastTopic = 'taxas';
      const fees = getMergedFeesCatalog();
      const matched = fees.filter(f => norm(`${f.title} ${f.note}`).split(/\s+/).some(w => w.length > 3 && q.includes(w)));
      const list = matched.length ? matched : fees;
      return {
        bodyHtml: `${pick(tone.openings(firstName))} Confira os valores oficiais de taxas no portal:`,
        detailBullets: list.map(f => {
          const pParts = [];
          if (f.prices.santarem) pParts.push(`Santarém <strong class="text-amber-300">${esc(f.prices.santarem)}</strong>`);
          if (f.prices.manaus) pParts.push(`Manaus <strong class="text-sky-300">${esc(f.prices.manaus)}</strong>`);
          if (f.prices.pj) pParts.push(`PJ <strong class="text-purple-300">${esc(f.prices.pj)}</strong>`);
          return `<strong>${esc(f.title)}:</strong> ${pParts.join(' • ')}${f.note ? `<br><span class="text-slate-400">${esc(f.note)}</span>` : ''}`;
        }),
        actions: [{ label: '💰 Abrir Valor Equipamentos', openTab: 'valor-equipamentos' }]
      };
    }

    // 7. Equipamentos reais (valor-equipamentos.js)
    if (q.includes('valor') || q.includes('preco') || q.includes('custa') || q.includes('quanto') || q.includes('onu') || q.includes('ont') || q.includes('zte') || q.includes('huawei') || q.includes('intelbras') || q.includes('roteador') || q.includes('fonte') || q.includes('switch') || q.includes('gbic')) {
      state.lastTopic = 'equip';
      const catalog = getMergedEquipmentCatalog();
      const stopWords = new Set(['qual', 'valor', 'preco', 'custa', 'quanto', 'da', 'do', 'de', 'uma', 'um', 'equipamento', 'equipamentos', 'para', 'em', 'no', 'na']);
      const tokens = q.split(/[^a-z0-9]+/).filter(t => t.length >= 2 && !stopWords.has(t));
      const scored = catalog
        .map(eq => ({
          eq,
          score: tokens.reduce((acc, tok) => acc + (eq.searchKey.includes(tok) ? (tok.length >= 4 ? 2 : 1) : 0), 0)
        }))
        .filter(x => x.score > 0)
        .sort((a, b) => b.score - a.score);
      const list = scored.length ? scored.slice(0, 4).map(x => x.eq) : catalog.slice(0, 4);
      return {
        bodyHtml: scored.length
          ? `${pick(tone.openings(firstName))} Achei ${scored.length === 1 ? 'esse modelo' : `esses ${Math.min(4, scored.length)} modelos`} na tabela oficial:`
          : `${pick(tone.openings(firstName))} Aqui estão alguns modelos (se quiser um específico, manda o nome tipo <em>ZTE F670L</em> ou <em>Huawei</em>):`,
        detailBullets: list.map(eq => {
          const pParts = [];
          if (eq.prices.santarem) pParts.push(`Santarém: <strong class="text-amber-300">${esc(eq.prices.santarem)}</strong>`);
          if (eq.prices.manaus) pParts.push(`Manaus: <strong class="text-sky-300">${esc(eq.prices.manaus)}</strong>`);
          if (eq.prices.pj) pParts.push(`PJ: <strong class="text-purple-300">${esc(eq.prices.pj)}</strong>`);
          return `<strong>${esc(eq.name)}</strong><br>${pParts.join(' • ')}`;
        }),
        actions: [{ label: '💰 Ver tabela completa', openTab: 'valor-equipamentos' }]
      };
    }

    // 8. Ramais e Filas NATIVE reais (native.js — 9 filas + 135 contatos!)
    if (q.includes('ramal') || q.includes('ramais') || q.includes('fila') || q.includes('transferir') || q.includes('telefone') || q.includes('native') || q.includes('noc') || /\b(30\d|10\d\d)\b/.test(q)) {
      state.lastTopic = 'ramal';
      const stop = new Set(['qual', 'ramal', 'ramais', 'fila', 'transferir', 'para', 'telefone', 'native', 'do', 'da', 'de', 'no', 'na']);
      const tokens = q.split(/[^a-z0-9]+/).filter(t => t.length >= 2 && !stop.has(t));

      const qHits = SECTOR_QUEUES.filter(it =>
        q.includes(it.ramal) ||
        tokens.some(tok => norm(`${it.sector} ${it.region}`).includes(tok))
      );
      const cHits = NATIVE_CONTACTS.filter(c => {
        if (!c.ramal) return false;
        if (q.includes(c.ramal)) return true;
        if (!tokens.length) return false;
        const cNorm = norm(`${c.name} ${c.user || ''} ${c.sector} ${c.role || ''}`);
        return tokens.every(tok => cNorm.includes(tok));
      });

      if (qHits.length || cHits.length) {
        const bullets = [];
        const actions = [];
        qHits.slice(0, 3).forEach(it => {
          bullets.push(`Fila <strong>${esc(it.sector)}</strong> (${esc(it.region)}) → ramal <strong class="font-mono text-emerald-300">${esc(it.ramal)}</strong>`);
          actions.push({ label: `📋 Copiar ${it.ramal}`, copy: it.ramal, toast: `Ramal ${it.ramal} (${it.sector}) copiado!` });
        });
        cHits.slice(0, 4).forEach(c => {
          bullets.push(`<strong>${esc(c.name)}</strong> (${esc(c.sector)}${c.role ? ` • ${esc(c.role)}` : ''}) → ramal <strong class="font-mono text-emerald-300">${esc(c.ramal)}</strong>`);
          actions.push({ label: `📋 Copiar ${c.ramal}`, copy: c.ramal, toast: `Ramal ${c.ramal} (${c.name}) copiado!` });
        });
        return {
          bodyHtml: `${pick(tone.openings(firstName))} Já deixei o botão pronto pra copiar com 1 clique 👇`,
          detailBullets: bullets,
          actions
        };
      }
      return {
        bodyHtml: `Me diz o nome da pessoa ou do setor (ex.: <em>NOC</em>, <em>Agendamento PA</em>, <em>Iane</em>), ou escolha uma das filas principais:`,
        detailBullets: SECTOR_QUEUES.slice(0, 6).map(it => `<strong>${esc(it.sector)}:</strong> <span class="font-mono text-emerald-300 font-bold">${esc(it.ramal)}</span>`),
        actions: [{ label: `📞 Abrir NATIVE (${NATIVE_CONTACTS.length} ramais)`, openTab: 'native' }]
      };
    }

    // 9. Avisos / Massivas ao vivo (Firestore)
    if (q.includes('massiva') || q.includes('aviso') || q.includes('instabilidade') || q.includes('manutencao') || q.includes('fora do ar') || q.includes('caiu')) {
      state.lastTopic = 'avisos';
      const urgent = state.avisos.filter(a => ['massiva', 'instabilidade'].includes(String(a.categoria || '').toLowerCase()));
      const list = urgent.length ? urgent.slice(0, 4) : state.avisos.slice(0, 3);
      if (!list.length) {
        return {
          bodyHtml: `Olhei agora no mural de Avisos Operacionais: <strong>nenhuma massiva ou aviso ativo</strong> registrado no momento ✅`,
          detailBullets: [],
          actions: [{ label: '🔔 Abrir Avisos Operacionais', openTab: 'avisos' }]
        };
      }
      return {
        bodyHtml: urgent.length
          ? `Atenção, ${esc(firstName)}! Encontrei <strong>${urgent.length} ocorrência(s) de massiva/instabilidade</strong> no mural agora:`
          : `Sem massivas críticas no momento! Aqui estão os <strong>${list.length} últimos avisos</strong> do mural:`,
        detailBullets: list.map(a => {
          const cat = String(a.categoria || 'geral').toUpperCase();
          const msg = String(a.mensagem || '').slice(0, 140);
          return `<strong>[${esc(cat)}] ${esc(a.titulo || 'Aviso')}</strong><br><span class="text-slate-400">${esc(msg)}${String(a.mensagem || '').length > 140 ? '…' : ''}</span>`;
        }),
        actions: [{ label: '🔔 Abrir Avisos Operacionais', openTab: 'avisos' }]
      };
    }

    // 10. Escalas, Folgas e Intervalos (Jornada de Trabalho ao vivo!)
    if (q.includes('folga') || q.includes('ferias') || q.includes('escala') || q.includes('intervalo') || q.includes('almoco') || q.includes('horario') || q.includes('turno') || q.includes('plantao')) {
      state.lastTopic = 'escala';
      const asksMe = /\b(meu|minha|estou|eu)\b/.test(q);
      const targetRow = asksMe
        ? matchSpecialRowToStaff(displayName, state.jornadaRows)
        : state.jornadaRows.find(r =>
          norm(r.name).split(/\s+/).some(w => w.length >= 4 && q.includes(w))
        );

      if (targetRow) {
        return {
          bodyHtml: `Achei na Jornada de Trabalho! O turno de <strong>${esc(targetRow.name)}</strong> (${esc(targetRow.funcao || targetRow.turno || '')}) é das <strong>${esc(targetRow.entrada)} às ${esc(targetRow.saida)}</strong>:`,
          detailBullets: [
            `☕ <strong>Intervalo:</strong> <span class="text-emerald-300 font-semibold">${esc(targetRow.intervalo || 'Não informado')}</span>`
          ],
          actions: [{ label: '📅 Abrir Escalas & Jornada', openTab: 'escalas' }]
        };
      }

      const snap = computeTodayScheduleSnapshot();
      const offPreview = snap.off.length
        ? snap.off.map(p => `${esc(p.name)} (${esc(p.code)})`).join(', ')
        : 'Ninguém registrado de folga ou férias hoje!';
      return {
        bodyHtml: `Dei uma olhada nas escalas de hoje: temos <strong>${snap.working.length} colegas escalados</strong> e <strong>${snap.off.length} em folga/férias</strong>.`,
        detailBullets: [
          `<strong>Folga / Férias hoje:</strong> ${offPreview}`,
          '<span class="text-slate-400">Se quiser o intervalo de alguém específico, pergunte tipo <em>"qual o intervalo da Evely?"</em> ou <em>"meu intervalo"</em>.</span>'
        ],
        actions: [{ label: '📅 Abrir Escalas completas', openTab: 'escalas' }]
      };
    }

    // Sem correspondência síncrona -> segue para Camada 2B (Manuais HTML) e Camada 3 (Wikipédia PT-BR)
    return null;
  }

  async function resolveQuestionAsync(rawText) {
    const syncReply = answerQuestion(rawText);
    if (syncReply) return syncReply;

    const tone = getActiveTone();

    // Camada 2B: busca automática dentro do texto real dos 7 Manuais HTML do portal
    if (!disposed) {
      state.typingLabel = `Consultando os 7 manuais oficiais...`;
      render();
    }
    const manualHit = await searchManualsContent(rawText);
    if (manualHit) {
      state.lastTopic = `manual:${manualHit.manualId}`;
      const actions = [
        { label: `📘 Abrir ${manualHit.manualCode}`, openTab: 'pops' }
      ];
      if (isLeader) {
        actions.push({ label: '⚙ Personalizar resposta', openConfig: true, prefillQuestion: rawText });
      }
      return {
        bodyHtml: `${pick(tone.openings(firstName))} Encontrei isso direto no manual oficial <strong>${esc(manualHit.manualLabel)}</strong>:`,
        detailBullets: [
          `<span class="inline-block px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-400/35 text-[10px] font-bold text-sky-300 mb-1">📘 ${esc(manualHit.manualCode)}</span><br><strong>${esc(manualHit.heading)}</strong>`,
          `<span class="text-slate-300">${esc(manualHit.snippet)}</span>`
        ],
        actions
      };
    }

    // Camada 3: consulta automática gratuita na Wikipédia PT-BR apenas para termos conceituais (nunca procedimentos internos)
    const googleUrl = buildGoogleSearchUrl(rawText);
    let wikiHit = null;
    if (isEligibleForWikipedia(rawText)) {
      if (!disposed) {
        state.typingLabel = `Pesquisando na Wikipédia PT-BR...`;
        render();
      }
      wikiHit = await searchWikipediaPt(rawText);
    }

    if (wikiHit) {
      state.lastTopic = 'wiki';
      const actions = [
        { label: '📖 Ler na Wikipédia ↗', externalUrl: wikiHit.url },
        { label: '🔍 Pesquisar no Google ↗', externalUrl: googleUrl }
      ];
      if (isLeader) {
        actions.push({ label: '⚙ Cadastrar padrão Amazonet', openConfig: true, prefillQuestion: rawText });
      } else {
        actions.push({ label: '📩 Enviar p/ Liderança atualizar', sendToLeader: { question: rawText, source: 'wikipedia' } });
      }
      return {
        bodyHtml: `Não encontrei regra específica nos POPs internos, então busquei uma referência rápida pra você:<br><span class="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-400/35 text-[10px] font-bold text-indigo-200">🌐 Fonte externa • Wikipédia PT-BR</span>`,
        detailBullets: [
          `<strong>${esc(wikiHit.title)}</strong>${wikiHit.description ? ` <span class="text-slate-400">(${esc(wikiHit.description)})</span>` : ''}<br>${esc(wikiHit.extract)}`,
          '<span class="text-slate-400 text-[11px]">Dica: como veio de fonte externa, confirme se há orientação específica da Amazonet ou envie para a Liderança cadastrar o padrão oficial.</span>'
        ],
        actions
      };
    }

    // Fallback final: oferece envio direto para a Liderança + Google Search
    const fallbackActions = [];
    if (isLeader) {
      fallbackActions.push({ label: '⚙ Ensinar essa resposta agora', openConfig: true, prefillQuestion: rawText });
    } else {
      fallbackActions.push({ label: '📩 Enviar dúvida para a Liderança', sendToLeader: { question: rawText, source: 'not_found' } });
    }
    fallbackActions.push({ label: '🔍 Pesquisar no Google ↗', externalUrl: googleUrl });
    fallbackActions.push({ label: '📘 Consultar POPs / Manuais', openTab: 'pops' });

    return {
      bodyHtml: `Ainda não tenho o procedimento oficial cadastrado para <em>"${esc(rawText)}"</em> 😅${isLeader ? ' — mas como liderança você já pode cadastrar agora clicando abaixo!' : ' — você pode <strong>enviar essa dúvida pra Liderança</strong> em 1 clique para atualizarmos a base!'}`,
      detailBullets: [
        'Já domino na hora: <strong>CGNAT, IPv6, PPPoE, DNS, DHCP, Bridge, NAT/Portas, GPON/OLT/CTO, Mesh/Cabo</strong>, <strong>LOS vs Potência alta</strong>, <strong>2.4 vs 5 GHz</strong>, <strong>sinal dBm</strong>, <strong>RSSI/SNR</strong>, <strong>Titularidade</strong>, <strong>7 Manuais</strong>, <strong>ramais NATIVE</strong>, <strong>valores/taxas</strong>, <strong>massivas</strong> e <strong>escalas/intervalos</strong>.'
      ],
      actions: fallbackActions
    };
  }

  function renderConfigBodyHtml() {
    const cfg = state.config;
    const pendingCount = getPendingQuestionsCount();
    const subtab = state.configSubtab || 'base';
    const prefill = state.prefillKb;

    const tabBtn = (id, label, badge = 0) => {
      const active = subtab === id;
      return `
        <button type="button" data-fox-cfg-tab="${id}"
          class="flex-1 py-1.5 px-2 rounded-lg text-[11px] font-bold transition flex items-center justify-center gap-1 ${active ? 'bg-sky-600 text-white shadow' : 'bg-slate-900/90 text-slate-400 hover:text-slate-200 border border-slate-800'}">
          <span>${esc(label)}</span>
          ${badge > 0 ? `<span class="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] font-extrabold leading-tight">${badge}</span>` : ''}
        </button>
      `;
    };

    let bodySection = '';

    if (subtab === 'duvidas') {
      const pending = state.agentQuestions.filter(q => (q.status || 'pendente') === 'pendente');
      const resolved = state.agentQuestions.filter(q => q.status === 'atendida');
      bodySection = `
        <div class="space-y-2.5">
          ${state.agentQuestionsPermError ? `
            <div class="rounded-xl bg-amber-500/10 border border-amber-400/35 p-2.5 text-[11px] text-amber-200">
              <strong>⚠️ Regra pendente no Firestore:</strong> adicione a coleção <code>fox_indie_duvidas</code> nas Regras do Firebase Console para ler e receber dúvidas enviadas pelos agentes.
            </div>
          ` : ''}
          <div class="flex items-center justify-between">
            <span class="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">Pendentes dos Agentes (${pending.length})</span>
            <span class="text-[10px] text-slate-400">Clique em Ensinar para atualizar a base</span>
          </div>
          ${pending.length ? pending.map(item => `
            <div class="rounded-xl bg-slate-950/85 border border-amber-400/30 p-2.5 space-y-2">
              <div class="flex items-start justify-between gap-2">
                <div class="text-xs font-bold text-white leading-snug">"${esc(item.question)}"</div>
                <span class="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] text-slate-300 shrink-0">${esc(formatShortDateTime(item.createdAtMs))}</span>
              </div>
              <div class="flex items-center justify-between gap-2 text-[10.5px] text-slate-400">
                <span>👤 ${esc(item.agentName || 'Colaborador')}</span>
                <span class="px-1.5 py-0.5 rounded ${item.source === 'wikipedia' ? 'bg-indigo-500/15 text-indigo-300' : 'bg-rose-500/15 text-rose-300'} font-semibold">
                  ${item.source === 'wikipedia' ? 'Veio da Wikipédia' : 'Sem resposta'}
                </span>
              </div>
              <div class="flex flex-wrap gap-1.5 pt-0.5">
                <button type="button" data-fox-teach-q="${esc(item.question)}" data-fox-teach-id="${esc(item.id)}"
                  class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[11px] font-bold text-white transition">⚡ Ensinar agora</button>
                <button type="button" data-fox-resolve-q="${esc(item.id)}"
                  class="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 transition">✓ Marcar vista</button>
                <button type="button" data-fox-del-q="${esc(item.id)}"
                  class="px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-[11px] font-bold text-rose-300 transition" title="Excluir">✕</button>
              </div>
            </div>
          `).join('') : `
            <div class="rounded-xl bg-slate-950/60 border border-slate-800 p-4 text-center text-[11.5px] text-slate-400">
              Nenhuma dúvida pendente dos agentes no momento ✅<br>
              <span class="text-[10.5px] text-slate-500">Quando um agente clicar em "Enviar dúvida para a Liderança", ela aparece aqui em tempo real.</span>
            </div>
          `}

          ${resolved.length ? `
            <div class="pt-2 border-t border-slate-800 space-y-1.5">
              <span class="text-[10px] font-bold uppercase tracking-wider text-slate-500">Atendidas recentemente (${resolved.length})</span>
              ${resolved.slice(0, 8).map(item => `
                <div class="rounded-lg bg-slate-950/50 border border-slate-800/80 px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]">
                  <div class="min-w-0">
                    <div class="text-slate-300 truncate">${esc(item.question)}</div>
                    <div class="text-[10px] text-emerald-400/90 truncate">✓ ${esc(item.agentName || 'Agente')} • atualizada por ${esc(item.resolvedBy || 'Liderança')}</div>
                  </div>
                  <button type="button" data-fox-del-q="${esc(item.id)}"
                    class="px-1.5 py-0.5 rounded bg-slate-900 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 text-[10px] shrink-0" title="Remover">✕</button>
                </div>
              `).join('')}
            </div>
          ` : ''}
        </div>
      `;
    } else if (subtab === 'importar') {
      bodySection = `
        <div class="space-y-3">
          <div class="rounded-xl bg-slate-950/85 border border-slate-800 p-3 space-y-2.5">
            <h4 class="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">Importar Arquivo de Conhecimento</h4>
            <p class="text-[11px] text-slate-400 leading-relaxed">
              Suba um arquivo <strong>.txt</strong>, <strong>.md</strong> ou <strong>.csv</strong> (ou cole o texto abaixo) para adicionar vários procedimentos de uma vez na base da <strong>${esc(cfg.botName)}</strong>.
            </p>
            <label class="block w-full cursor-pointer rounded-xl border border-dashed border-sky-400/45 bg-sky-500/5 hover:bg-sky-500/10 p-3 text-center transition">
              <input id="fox-import-file" type="file" accept=".txt,.md,.csv,text/plain,text/markdown,text/csv" class="hidden" />
              <div class="text-xs font-bold text-sky-300">📂 Selecionar arquivo (.txt, .md ou .csv)</div>
              <div class="text-[10px] text-slate-400 mt-0.5">${state.importFilename ? `Arquivo carregado: ${esc(state.importFilename)}` : 'Clique para escolher do computador ou celular'}</div>
            </label>
            <div class="space-y-1">
              <label class="text-[10.5px] font-semibold text-slate-300" for="fox-import-paste">Ou cole o texto / CSV direto aqui:</label>
              <textarea id="fox-import-paste" rows="4" placeholder="Exemplo .md/.txt:&#10;## CGNAT Amazonet&#10;Palavras-chave: cgnat, ip publico, camera&#10;Resposta: Oriente o cliente a usar nuvem P2P ou contratar IP Fixo.&#10;Máscara: Orientado sobre CGNAT e alternativas de acesso."
                class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"></textarea>
              <button type="button" id="fox-parse-paste-btn"
                class="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-sky-200 transition">
                🔍 Ler texto colado
              </button>
            </div>
            <div class="rounded-lg bg-slate-900/90 border border-slate-800 p-2 text-[10px] text-slate-400 space-y-0.5">
              <div><strong class="text-slate-300">Formato CSV:</strong> <code>Tema;Palavras-chave;Resposta;Máscara</code></div>
              <div><strong class="text-slate-300">Formato TXT/MD:</strong> separe tópicos com <code>## Título</code> ou <code>---</code></div>
            </div>
          </div>

          ${state.importPreview.length ? `
            <div class="rounded-xl bg-emerald-500/10 border border-emerald-400/35 p-3 space-y-2">
              <div class="flex items-center justify-between">
                <span class="text-[11px] font-extrabold text-emerald-300">✓ ${state.importPreview.length} tópico(s) prontos para importar</span>
                <button type="button" id="fox-import-clear" class="text-[10px] text-slate-400 hover:text-white">Limpar</button>
              </div>
              <div class="space-y-1 max-h-36 overflow-y-auto">
                ${state.importPreview.map(it => `
                  <div class="rounded bg-slate-950/80 border border-slate-800 px-2 py-1 text-[10.5px]">
                    <div class="font-bold text-white truncate">${esc(it.title)}</div>
                    <div class="text-sky-300/80 truncate">Gatilhos: ${esc(it.keywords)}</div>
                  </div>
                `).join('')}
              </div>
              <button type="button" id="fox-import-commit" ${state.savingConfig ? 'disabled' : ''}
                class="w-full py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-bold text-white transition">
                ${state.savingConfig ? 'Importando...' : `💾 Salvar ${state.importPreview.length} tópico(s) na ${esc(cfg.botName)}`}
              </button>
            </div>
          ` : ''}
        </div>
      `;
    } else {
      bodySection = `
        <!-- 1. Ensinar Nova Dúvida / Máscara -->
        <form id="fox-kb-form" class="rounded-xl bg-slate-950/80 border ${prefill ? 'border-emerald-400/55' : 'border-slate-800'} p-3 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <h4 class="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">Ensinar Nova Dúvida / Máscara</h4>
            ${prefill ? '<button type="button" id="fox-clear-prefill" class="text-[10px] text-slate-400 hover:text-white">Limpar pré-preenchimento</button>' : ''}
          </div>
          ${prefill ? `
            <div class="rounded-lg bg-emerald-500/10 border border-emerald-400/30 px-2 py-1 text-[10.5px] text-emerald-200">
              ⚡ Respondendo dúvida enviada — ao salvar, ela já entra na base para todos os agentes!
            </div>
          ` : ''}
          <input id="fox-kb-title" type="text" required maxlength="100" value="${esc(prefill?.title || '')}" placeholder="Título (ex.: Troca de Senha Wi-Fi)"
            class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none" />
          <input id="fox-kb-kws" type="text" required maxlength="200" value="${esc(prefill?.keywords || '')}" placeholder="Palavras-chave separadas por vírgula (ex.: senha, trocar senha, wifi)"
            class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none" />
          <textarea id="fox-kb-reply" rows="3" required maxlength="1200" placeholder="Resposta que a ${esc(cfg.botName || 'Luna')} vai enviar ao colaborador..."
            class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"></textarea>
          <input id="fox-kb-mask" type="text" maxlength="600" placeholder="Máscara Hubsoft opcional (cria botão Copiar automático)"
            class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none" />
          <select id="fox-kb-tab" class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200 focus:border-emerald-400 focus:outline-none">
            ${TAB_OPTIONS.map(([val, lbl]) => `<option value="${esc(val)}">Atalho: ${esc(lbl)}</option>`).join('')}
          </select>
          <button type="submit" ${state.savingConfig ? 'disabled' : ''}
            class="w-full py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-bold text-white transition">
            + Adicionar à Base da ${esc(cfg.botName)}
          </button>
        </form>

        <!-- 2. Lista de Respostas Personalizadas -->
        <div class="space-y-1.5">
          <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Respostas Cadastradas (${cfg.customKb.length})</span>
          ${cfg.customKb.length ? cfg.customKb.map(k => `
            <div class="rounded-lg bg-slate-950/75 border border-slate-800 px-2.5 py-2 flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="font-bold text-white truncate">${esc(k.title)}</div>
                <div class="text-[10px] text-sky-300/90 truncate">Gatilhos: ${esc(k.keywords)}</div>
              </div>
              <button type="button" data-fox-del-kb="${esc(k.id)}"
                class="px-1.5 py-0.5 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 font-bold text-[11px] shrink-0" title="Remover">✕</button>
            </div>
          `).join('') : '<p class="text-[11px] text-slate-500">Nenhuma resposta extra cadastrada ainda.</p>'}
        </div>

        <!-- 3. Identidade & Tom -->
        <div class="rounded-xl bg-slate-950/80 border border-slate-800 p-3 space-y-2.5">
          <h4 class="text-[11px] font-extrabold uppercase tracking-wider text-sky-300">Nome, Tom e Saudação</h4>
          <div class="space-y-1">
            <label class="text-[11px] text-slate-300 font-semibold" for="fox-cfg-name">Nome da assistente</label>
            <input id="fox-cfg-name" type="text" maxlength="40" value="${esc(cfg.botName)}"
              class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:border-sky-400 focus:outline-none" />
          </div>
          <div class="space-y-1">
            <label class="text-[11px] text-slate-300 font-semibold" for="fox-cfg-tone">Personalidade</label>
            <select id="fox-cfg-tone" class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:border-sky-400 focus:outline-none">
              ${Object.entries(TONES).map(([k, v]) => `<option value="${k}" ${cfg.tone === k ? 'selected' : ''}>${esc(`${v.emoji} ${v.label}`)}</option>`).join('')}
            </select>
          </div>
          <div class="space-y-1">
            <label class="text-[11px] text-slate-300 font-semibold" for="fox-cfg-welcome">Mensagem inicial personalizada (opcional)</label>
            <input id="fox-cfg-welcome" type="text" maxlength="280" value="${esc(cfg.welcomeOverride || '')}"
              placeholder="Deixe vazio para usar a saudação automática pelo horário"
              class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none" />
          </div>
          <button type="button" id="fox-save-identity" ${state.savingConfig ? 'disabled' : ''}
            class="w-full py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-xs font-bold text-white transition">
            ${state.savingConfig ? 'Salvando...' : 'Salvar Identidade'}
          </button>
        </div>
      `;
    }

    return `
      <div class="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
        <div class="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
          <div>
            <span class="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">Painel da Liderança</span>
            <p class="text-[11px] text-slate-400">Sincroniza em tempo real para toda a equipe</p>
          </div>
          <button type="button" id="fox-cfg-back" class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-200 transition">← Chat</button>
        </div>

        <div class="flex items-center gap-1.5">
          ${tabBtn('base', 'Base & Tom')}
          ${tabBtn('importar', 'Importar')}
          ${tabBtn('duvidas', 'Dúvidas', pendingCount)}
        </div>

        ${bodySection}
      </div>
    `;
  }

  function renderMessagesHtml() {
    const tone = getActiveTone();
    const items = state.messages.map(m => {
      if (m.from === 'user') {
        return `
          <div class="flex justify-end">
            <div class="max-w-[85%] rounded-2xl rounded-br-sm bg-sky-600 text-white px-3 py-2 text-xs font-medium shadow">
              ${esc(m.text)}
            </div>
          </div>
        `;
      }
      return `
        <div class="flex items-start gap-2">
          <div class="w-7 h-7 rounded-full bg-gradient-to-br from-indigo-500/30 to-sky-500/30 border border-sky-400/50 flex items-center justify-center text-sm shrink-0 mt-0.5">${tone.emoji}</div>
          <div class="max-w-[88%] rounded-2xl rounded-tl-sm bg-slate-900/95 border border-slate-800 px-3 py-2.5 space-y-2 text-xs leading-relaxed text-slate-200">
            <div>${m.bodyHtml}</div>
            ${(m.detailBullets && m.detailBullets.length) ? `
              <ul class="space-y-1.5 text-[11.5px] text-slate-300 pt-1.5 border-t border-slate-800/80">
                ${m.detailBullets.map(b => `<li>${b}</li>`).join('')}
              </ul>
            ` : ''}
            ${(m.actions && m.actions.length) ? `
              <div class="flex flex-wrap gap-1.5 pt-1">
                ${m.actions.map(a => {
                  if (a.sendToLeader) {
                    const qText = a.sendToLeader.question || '';
                    const qKey = norm(qText);
                    const alreadySent = state.sentQuestions.has(qKey);
                    const isSending = state.sendingQuestionKey === qKey;
                    if (alreadySent) {
                      return `<span class="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-[11px] font-bold text-emerald-300">✅ Enviada para a Liderança</span>`;
                    }
                    return `<button type="button" data-fox-send-leader="${esc(qText)}" data-fox-send-source="${esc(a.sendToLeader.source || 'not_found')}" ${isSending ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-60 border border-amber-400/45 text-[11px] font-bold text-amber-200 transition">${isSending ? 'Enviando...' : esc(a.label)}</button>`;
                  }
                  if (a.openConfig) {
                    return `<button type="button" data-fox-open-cfg="1" data-fox-prefill-q="${esc(a.prefillQuestion || '')}" class="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/45 text-[11px] font-bold text-amber-200 transition">${esc(a.label)}</button>`;
                  }
                  if (a.externalUrl) {
                    return `<a href="${esc(a.externalUrl)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center px-2.5 py-1 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/40 text-[11px] font-bold text-indigo-200 transition">${esc(a.label)}</a>`;
                  }
                  if (a.openTab) {
                    return `<button type="button" data-fox-nav="${esc(a.openTab)}" class="px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-[11px] font-bold text-sky-200 transition">${esc(a.label)}</button>`;
                  }
                  return `<button type="button" data-fox-copy="${esc(a.copy || '')}" data-fox-toast="${esc(a.toast || '')}" class="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-[11px] font-bold text-emerald-200 transition">${esc(a.label)}</button>`;
                }).join('')}
              </div>
            ` : ''}
          </div>
        </div>
      `;
    }).join('');

    const typingHtml = state.typing ? `
      <div class="flex items-center gap-2">
        <div class="w-7 h-7 rounded-full bg-indigo-500/25 border border-sky-400/50 flex items-center justify-center text-sm shrink-0">${tone.emoji}</div>
        <div class="rounded-2xl bg-slate-900 border border-slate-800 px-3 py-2 text-[11px] text-slate-400">
          ${esc(state.typingLabel || `${state.config.botName} digitando...`)}
        </div>
      </div>
    ` : '';

    return items + typingHtml;
  }

  const EYE_OFF_SVG = `<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;
  const DRAG_GRIP_SVG = `<svg class="w-3 h-3 opacity-60 shrink-0" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="5" cy="4" r="1.3"/><circle cx="11" cy="4" r="1.3"/><circle cx="5" cy="8" r="1.3"/><circle cx="11" cy="8" r="1.3"/><circle cx="5" cy="12" r="1.3"/><circle cx="11" cy="12" r="1.3"/></svg>`;

  let activeDrag = null;
  let justDraggedUntil = 0;

  function clampCoords(x, y, w, h, pad = 10) {
    const maxX = Math.max(pad, window.innerWidth - w - pad);
    const maxY = Math.max(pad, window.innerHeight - h - pad);
    return {
      x: Math.min(maxX, Math.max(pad, x)),
      y: Math.min(maxY, Math.max(pad, y))
    };
  }

  function applyFloatingPositions() {
    if (disposed || !root || state.hidden) return;
    const fabWrap = root.querySelector('#fox-fab-wrap');
    if (fabWrap && state.fabPos) {
      const fr = fabWrap.getBoundingClientRect();
      const clamped = clampCoords(state.fabPos.x, state.fabPos.y, fr.width || 130, fr.height || 40);
      state.fabPos = clamped;
      fabWrap.style.left = `${clamped.x}px`;
      fabWrap.style.top = `${clamped.y}px`;
      fabWrap.style.right = 'auto';
      fabWrap.style.bottom = 'auto';
    }

    const panel = root.querySelector('#fox-indie-panel');
    if (panel) {
      const pr = panel.getBoundingClientRect();
      const pw = pr.width || 390;
      const ph = pr.height || 520;
      if (state.panelPos) {
        const clamped = clampCoords(state.panelPos.x, state.panelPos.y, pw, ph);
        state.panelPos = clamped;
        panel.style.left = `${clamped.x}px`;
        panel.style.top = `${clamped.y}px`;
        panel.style.right = 'auto';
        panel.style.bottom = 'auto';
      } else if (fabWrap && state.fabPos) {
        const fr = fabWrap.getBoundingClientRect();
        const vh = window.innerHeight;
        const vw = window.innerWidth;
        const fabCenterX = fr.left + fr.width / 2;
        const desiredX = fabCenterX < vw / 2 ? fr.left : (fr.right - pw);
        const desiredY = fr.top < vh / 2 ? (fr.bottom + 10) : (fr.top - ph - 10);
        const clamped = clampCoords(desiredX, desiredY, pw, ph);
        panel.style.left = `${clamped.x}px`;
        panel.style.top = `${clamped.y}px`;
        panel.style.right = 'auto';
        panel.style.bottom = 'auto';
      }
    }
  }

  function render() {
    if (disposed || !root) return;
    const tone = getActiveTone();
    const botName = state.config.botName || 'Luna';
    const pendingCount = isLeader ? getPendingQuestionsCount() : 0;

    if (state.hidden) {
      root.innerHTML = `
        <button type="button" id="fox-restore-tab"
          class="fixed bottom-5 right-0 z-40 pl-2.5 pr-2 py-2 rounded-l-full bg-slate-900/90 hover:bg-sky-600 border border-r-0 border-sky-400/40 text-slate-200 hover:text-white shadow-xl flex items-center gap-1.5 opacity-60 hover:opacity-100 transition"
          title="Mostrar ${esc(botName)}" aria-label="Mostrar ${esc(botName)}">
          <span class="text-sm leading-none">${tone.emoji}</span>
          ${pendingCount > 0 ? `<span class="w-2 h-2 rounded-full bg-rose-500"></span>` : ''}
        </button>
      `;
      return;
    }

    const panelHtml = state.open ? `
      <div id="fox-indie-panel" role="dialog" aria-label="${esc(botName)}"
        class="fixed bottom-16 right-3 sm:right-5 z-40 w-[calc(100vw-24px)] max-w-[405px] h-[545px] max-h-[78vh] rounded-2xl border border-sky-400/30 bg-[#0b1220] shadow-2xl flex flex-col overflow-hidden">
        <!-- Cabeçalho arrastável -->
        <div id="fox-panel-header" style="touch-action:none" title="Arraste para mover a janela"
          class="px-3.5 py-2.5 border-b border-slate-800 bg-slate-950/85 flex items-center justify-between gap-2 shrink-0 cursor-grab active:cursor-grabbing select-none">
          <div class="flex items-center gap-2 min-w-0">
            <span class="text-slate-500">${DRAG_GRIP_SVG}</span>
            <div class="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500/35 to-sky-500/30 border border-sky-400/50 flex items-center justify-center text-base shrink-0">${tone.emoji}</div>
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <span class="text-xs sm:text-sm font-extrabold text-white truncate">${esc(botName)}</span>
                <span class="w-2 h-2 rounded-full bg-emerald-400 shrink-0" title="Online"></span>
              </div>
            </div>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            ${isLeader ? `<button type="button" id="fox-toggle-cfg" class="relative px-2 py-1 rounded-lg ${state.configOpen ? 'bg-amber-500/30 text-white' : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-200'} border border-amber-400/40 text-[11px] font-bold transition" title="Personalizar ${esc(botName)} e ver dúvidas (Liderança)">⚙${pendingCount > 0 ? `<span class="ml-1 px-1 py-0.2 rounded-full bg-rose-500 text-white text-[9.5px] font-extrabold">${pendingCount}</span>` : ''}</button>` : ''}
            <button type="button" id="fox-clear-btn" class="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[11px] font-semibold text-slate-300 transition">Limpar</button>
            <button type="button" id="fox-hide-panel-btn" aria-label="Ocultar ${esc(botName)}" title="Ocultar ${esc(botName)} da tela"
              class="w-7 h-7 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-amber-300 flex items-center justify-center transition">${EYE_OFF_SVG}</button>
            <button type="button" id="fox-close-btn" aria-label="Minimizar ${esc(botName)}" title="Minimizar" class="w-7 h-7 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white font-bold text-xs transition">✕</button>
          </div>
        </div>

        ${state.configOpen && isLeader ? renderConfigBodyHtml() : `
          <!-- Mensagens -->
          <div id="fox-messages" class="flex-1 overflow-y-auto p-3 space-y-3">
            ${renderMessagesHtml()}
          </div>

          <!-- Input -->
          <form id="fox-chat-form" class="p-2.5 border-t border-slate-800 bg-slate-950/90 flex items-center gap-2 shrink-0">
            <input id="fox-chat-input" type="text" autocomplete="off"
              placeholder="Pergunte para a ${esc(botName)}..."
              class="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 focus:border-sky-400 focus:outline-none text-xs text-white placeholder-slate-500" />
            <button type="submit" class="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white transition shrink-0">Enviar</button>
          </form>
        `}
      </div>
    ` : '';

    root.innerHTML = `
      ${panelHtml}
      <div id="fox-fab-wrap" style="touch-action:none"
        class="fixed bottom-4 right-3 sm:right-5 z-40 inline-flex items-center rounded-full bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-600 border border-sky-400/45 text-white shadow-2xl select-none cursor-grab active:cursor-grabbing">
        <button type="button" id="fox-fab-btn" aria-expanded="${state.open ? 'true' : 'false'}"
          class="pl-3 pr-2.5 py-2.5 font-extrabold text-xs flex items-center gap-1.5 hover:brightness-110 transition cursor-grab active:cursor-grabbing"
          title="Clique para abrir ou arraste a ${esc(botName)} para qualquer canto">
          <span class="opacity-75">${DRAG_GRIP_SVG}</span>
          <span class="text-sm leading-none">${tone.emoji}</span>
          <span>${state.open ? `Minimizar ${esc(botName)}` : esc(botName)}</span>
          ${pendingCount > 0 ? `<span class="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-extrabold leading-none shadow" title="${pendingCount} dúvida(s) enviada(s) pelos agentes">${pendingCount}</span>` : ''}
        </button>
        <button type="button" id="fox-hide-fab-btn" aria-label="Ocultar ${esc(botName)}" title="Ocultar ${esc(botName)}"
          class="pr-2.5 pl-1.5 py-2.5 border-l border-white/20 text-white/75 hover:text-white flex items-center justify-center transition">
          ${EYE_OFF_SVG}
        </button>
      </div>
    `;

    applyFloatingPositions();
    const box = root.querySelector('#fox-messages');
    if (box) box.scrollTop = box.scrollHeight;
  }

  async function sendUserMessage(text) {
    const clean = String(text || '').trim();
    if (!clean || state.typing) return;
    state.messages.push({ from: 'user', text: clean });
    state.typing = true;
    state.typingLabel = `${state.config.botName} digitando...`;
    render();

    await new Promise(resolve => setTimeout(resolve, 200));
    if (disposed) return;

    try {
      const reply = await resolveQuestionAsync(clean);
      if (disposed) return;
      state.typing = false;
      state.typingLabel = '';
      state.messages.push({ from: 'bot', ...reply });
      render();
      root.querySelector('#fox-chat-input')?.focus();
    } catch (err) {
      console.error('FOX INDIE erro ao responder:', err);
      if (disposed) return;
      state.typing = false;
      state.typingLabel = '';
      state.messages.push({
        from: 'bot',
        bodyHtml: 'Ops, tive uma instabilidade rápida ao consultar agora 😅 Pode tentar perguntar de novo?',
        detailBullets: [],
        actions: []
      });
      render();
    }
  }

  function hideLuna() {
    state.open = false;
    state.hidden = true;
    saveStoredHidden(true);
    render();
    showPortalToast(`${state.config.botName || 'Luna'} oculta. Clique na lua no canto direito para mostrar novamente.`, 'info', 3000);
  }

  function restoreLuna() {
    state.hidden = false;
    saveStoredHidden(false);
    render();
  }

  function onClick(e) {
    if (Date.now() < justDraggedUntil) {
      e.preventDefault();
      return;
    }
    if (e.target.closest('#fox-restore-tab')) {
      restoreLuna();
      return;
    }
    if (e.target.closest('#fox-hide-fab-btn') || e.target.closest('#fox-hide-panel-btn')) {
      hideLuna();
      return;
    }
    if (e.target.closest('#fox-fab-btn')) {
      state.open = !state.open;
      if (state.open) startLiveListeners();
      render();
      if (state.open && !state.configOpen) root.querySelector('#fox-chat-input')?.focus();
      return;
    }
    if (e.target.closest('#fox-close-btn')) {
      state.open = false;
      render();
      return;
    }
    if (e.target.closest('#fox-toggle-cfg') && isLeader) {
      state.configOpen = !state.configOpen;
      if (state.configOpen && getPendingQuestionsCount() > 0 && !state.prefillKb) {
        state.configSubtab = 'duvidas';
      }
      render();
      return;
    }
    if (e.target.closest('#fox-cfg-back')) {
      if (!isLeader) return;
      state.configOpen = false;
      state.prefillKb = null;
      render();
      return;
    }
    const openCfgBtn = e.target.closest('[data-fox-open-cfg]');
    if (openCfgBtn && isLeader) {
      const preQ = openCfgBtn.dataset.foxPrefillQ || '';
      if (preQ) openTeachFormForQuestion(preQ, '');
      else {
        state.configOpen = true;
        state.configSubtab = 'base';
        render();
      }
      return;
    }
    const cfgTabBtn = e.target.closest('[data-fox-cfg-tab]');
    if (cfgTabBtn && isLeader) {
      state.configSubtab = cfgTabBtn.dataset.foxCfgTab || 'base';
      render();
      return;
    }
    if (e.target.closest('#fox-clear-prefill') && isLeader) {
      state.prefillKb = null;
      render();
      return;
    }
    if (e.target.closest('#fox-clear-btn')) {
      state.lastTopic = null;
      state.messages = [buildWelcomeMessage()];
      render();
      return;
    }
    const sendLeaderBtn = e.target.closest('[data-fox-send-leader]');
    if (sendLeaderBtn) {
      sendQuestionToLeadership(sendLeaderBtn.dataset.foxSendLeader, sendLeaderBtn.dataset.foxSendSource);
      return;
    }
    const teachBtn = e.target.closest('[data-fox-teach-q]');
    if (teachBtn && isLeader) {
      openTeachFormForQuestion(teachBtn.dataset.foxTeachQ, teachBtn.dataset.foxTeachId);
      return;
    }
    const resolveBtn = e.target.closest('[data-fox-resolve-q]');
    if (resolveBtn && isLeader) {
      markAgentQuestionResolved(resolveBtn.dataset.foxResolveQ, false);
      return;
    }
    const delQBtn = e.target.closest('[data-fox-del-q]');
    if (delQBtn && isLeader) {
      removeAgentQuestion(delQBtn.dataset.foxDelQ);
      return;
    }
    if (e.target.closest('#fox-parse-paste-btn') && isLeader) {
      const pasteText = root.querySelector('#fox-import-paste')?.value || '';
      const parsed = parseKnowledgeImportText(pasteText, 'texto-colado.txt');
      if (!parsed.length) {
        showPortalToast('Não encontrei tópicos válidos. Use ## Título + resposta ou CSV com ponto-e-vírgula.', 'error', 3400);
        return;
      }
      state.importPreview = parsed;
      state.importFilename = 'Texto colado';
      render();
      return;
    }
    if (e.target.closest('#fox-import-clear') && isLeader) {
      state.importPreview = [];
      state.importFilename = '';
      render();
      return;
    }
    if (e.target.closest('#fox-import-commit') && isLeader) {
      if (!state.importPreview.length) return;
      const count = state.importPreview.length;
      state.config.customKb = [...state.importPreview, ...state.config.customKb];
      state.importPreview = [];
      state.importFilename = '';
      state.configSubtab = 'base';
      saveConfigToFirestore(`Importou ${count} tópico(s) para a base da ${state.config.botName}`);
      return;
    }
    if (e.target.closest('#fox-save-identity') && isLeader) {
      const nameVal = root.querySelector('#fox-cfg-name')?.value.trim();
      const toneVal = root.querySelector('#fox-cfg-tone')?.value;
      const welcVal = root.querySelector('#fox-cfg-welcome')?.value.trim() || '';
      if (nameVal) state.config.botName = nameVal;
      if (toneVal && TONES[toneVal]) state.config.tone = toneVal;
      state.config.welcomeOverride = welcVal;
      state.messages = [buildWelcomeMessage()];
      saveConfigToFirestore(`Atualizou identidade da assistente (${state.config.botName} / ${state.config.tone})`);
      return;
    }
    const delBtn = e.target.closest('[data-fox-del-kb]');
    if (delBtn && isLeader) {
      const targetId = delBtn.dataset.foxDelKb;
      const removed = state.config.customKb.find(k => k.id === targetId);
      state.config.customKb = state.config.customKb.filter(k => k.id !== targetId);
      saveConfigToFirestore(`Removeu resposta personalizada "${removed?.title || targetId}" da ${state.config.botName}`);
      return;
    }
    const askBtn = e.target.closest('[data-fox-ask]');
    if (askBtn) {
      sendUserMessage(askBtn.dataset.foxAsk);
      return;
    }
    const navBtn = e.target.closest('[data-fox-nav]');
    if (navBtn && typeof onNavigate === 'function') {
      const targetTab = navBtn.dataset.foxNav;
      if (targetTab) {
        onNavigate(targetTab);
        state.open = false;
        render();
      }
      return;
    }
    const copyBtn = e.target.closest('[data-fox-copy]');
    if (copyBtn) {
      const val = copyBtn.dataset.foxCopy || '';
      const msg = copyBtn.dataset.foxToast || 'Copiado!';
      copyText(
        val,
        () => showPortalToast(msg, 'success', 2200),
        () => showPortalToast('Não foi possível copiar.', 'error', 2400)
      );
    }
  }

  function onChange(e) {
    if (e.target && e.target.id === 'fox-import-file' && isLeader) {
      const file = e.target.files?.[0];
      if (!file) return;
      if (file.size > 300 * 1024) {
        showPortalToast('Arquivo muito grande (máx. 300 KB). Divida em arquivos menores.', 'error', 3400);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (disposed) return;
        const content = String(reader.result || '');
        const parsed = parseKnowledgeImportText(content, file.name);
        if (!parsed.length) {
          showPortalToast('Não consegui extrair tópicos desse arquivo. Use .txt, .md ou .csv.', 'error', 3400);
          return;
        }
        state.importPreview = parsed;
        state.importFilename = file.name;
        render();
      };
      reader.onerror = () => showPortalToast('Erro ao ler o arquivo selecionado.', 'error', 2800);
      reader.readAsText(file, 'utf-8');
    }
  }

  async function onSubmit(e) {
    if (e.target && e.target.id === 'fox-chat-form') {
      e.preventDefault();
      const inp = root.querySelector('#fox-chat-input');
      if (!inp) return;
      const v = inp.value;
      inp.value = '';
      sendUserMessage(v);
      return;
    }
    if (e.target && e.target.id === 'fox-kb-form' && isLeader) {
      e.preventDefault();
      const title = root.querySelector('#fox-kb-title')?.value.trim() || '';
      const keywords = root.querySelector('#fox-kb-kws')?.value.trim() || '';
      const reply = root.querySelector('#fox-kb-reply')?.value.trim() || '';
      const mask = root.querySelector('#fox-kb-mask')?.value.trim() || '';
      const tab = root.querySelector('#fox-kb-tab')?.value || '';
      if (!title || !keywords || !reply) return;
      const resolvingId = state.prefillKb?.suggestionId || '';
      state.config.customKb = [
        { id: `kb_${Date.now()}`, title, keywords, reply, mask, tab },
        ...state.config.customKb
      ];
      state.prefillKb = null;
      const ok = await saveConfigToFirestore(`Adicionou resposta "${title}" na ${state.config.botName}`);
      if (ok && resolvingId) {
        await markAgentQuestionResolved(resolvingId, true);
      }
    }
  }

  function onPointerDown(e) {
    if (e.button !== undefined && e.button !== 0) return;

    const fabWrap = e.target.closest('#fox-fab-wrap');
    if (fabWrap && !e.target.closest('#fox-hide-fab-btn')) {
      const rect = fabWrap.getBoundingClientRect();
      activeDrag = {
        kind: 'fab',
        el: fabWrap,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        origLeft: rect.left,
        origTop: rect.top,
        width: rect.width,
        height: rect.height,
        moved: false
      };
      return;
    }

    const panelHeader = e.target.closest('#fox-panel-header');
    if (panelHeader && !e.target.closest('button')) {
      const panel = root.querySelector('#fox-indie-panel');
      if (!panel) return;
      const rect = panel.getBoundingClientRect();
      activeDrag = {
        kind: 'panel',
        el: panel,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        origLeft: rect.left,
        origTop: rect.top,
        width: rect.width,
        height: rect.height,
        moved: false
      };
    }
  }

  function onPointerMove(e) {
    if (!activeDrag || e.pointerId !== activeDrag.pointerId) return;
    const dx = e.clientX - activeDrag.startX;
    const dy = e.clientY - activeDrag.startY;
    if (!activeDrag.moved && Math.hypot(dx, dy) < 5) return;

    activeDrag.moved = true;
    const clamped = clampCoords(
      activeDrag.origLeft + dx,
      activeDrag.origTop + dy,
      activeDrag.width,
      activeDrag.height
    );
    activeDrag.lastX = clamped.x;
    activeDrag.lastY = clamped.y;
    activeDrag.el.style.left = `${clamped.x}px`;
    activeDrag.el.style.top = `${clamped.y}px`;
    activeDrag.el.style.right = 'auto';
    activeDrag.el.style.bottom = 'auto';
  }

  function onPointerUp(e) {
    if (!activeDrag || e.pointerId !== activeDrag.pointerId) return;
    const drag = activeDrag;
    activeDrag = null;
    if (!drag.moved) return;

    justDraggedUntil = Date.now() + 240;
    const finalPos = { x: drag.lastX ?? drag.origLeft, y: drag.lastY ?? drag.origTop };
    if (drag.kind === 'fab') {
      state.fabPos = finalPos;
      state.panelPos = null; // Reancora a janela perto da nova posição do botão
      saveStoredPos(finalPos);
      if (state.open) applyFloatingPositions();
    } else if (drag.kind === 'panel') {
      state.panelPos = finalPos;
    }
  }

  function onWindowResize() {
    applyFloatingPositions();
  }

  function onKeyDown(e) {
    if (e.key === 'Escape' && state.open) {
      state.open = false;
      render();
    }
  }

  root.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('resize', onWindowResize);
  root.addEventListener('click', onClick);
  root.addEventListener('change', onChange);
  root.addEventListener('submit', onSubmit);
  document.addEventListener('keydown', onKeyDown);

  // Para Liderança, monitora em segundo plano dúvidas enviadas pelos agentes (badge ao vivo)
  if (isLeader) startLeaderQuestionsListener();
  render();

  activeStopper = () => {
    disposed = true;
    activeDrag = null;
    while (unsubs.length) {
      const fn = unsubs.pop();
      try { if (typeof fn === 'function') fn(); } catch (_) { /* noop */ }
    }
    root.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
    window.removeEventListener('resize', onWindowResize);
    root.removeEventListener('click', onClick);
    root.removeEventListener('change', onChange);
    root.removeEventListener('submit', onSubmit);
    document.removeEventListener('keydown', onKeyDown);
    root.remove();
  };
}
