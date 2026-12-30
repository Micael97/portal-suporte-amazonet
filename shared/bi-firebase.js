// Motor compartilhado de BI no Firestore + Parser/Agregador de arquivos .xlsx / .csv
// Mantém compatibilidade 100% com o plano gratuito Firebase Spark (docs mensais compactos < 900 KB)
// e preserva contagens de BOT SERVICE ACCOUNT para análise Humano × BOT.

import {
  doc,
  getDoc,
  getDocFromCache,
  getDocFromServer,
  setDoc,
  deleteDoc
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { norm, toISO, dayBR, buildDateKeys } from './utils.js';

export const BI_COLLECTIONS = {
  config: 'bi_config',
  mensal: 'bi_mensal',
  tickets: 'bi_tickets'
};

export const BI_BLOCKS = {
  chat: { id: 'chat', label: 'CHAT', group: 'chat' },
  chatNota: { id: 'chatNota', label: 'CHAT NOTA', group: 'chat' },
  hubsoft: { id: 'hubsoft', label: 'HUBSOFT', group: 'hubsoft' },
  ligRecebida: { id: 'ligRecebida', label: 'LIG. RECEBIDA', group: 'ligacoes' },
  ligEfetuada: { id: 'ligEfetuada', label: 'LIG. EFETUADA', group: 'ligacoes' },
  ligTabulacao: { id: 'ligTabulacao', label: 'LIG. TABULAÇÃO', group: 'ligacoes' },
  ligNota: { id: 'ligNota', label: 'LIG. NOTA', group: 'ligacoes' }
};

export const BI_BLOCK_GROUPS = {
  all: ['chat', 'chatNota', 'hubsoft', 'ligRecebida', 'ligEfetuada', 'ligTabulacao', 'ligNota'],
  chat: ['chat', 'chatNota'],
  hubsoft: ['hubsoft'],
  ligacoes: ['ligRecebida', 'ligEfetuada', 'ligTabulacao', 'ligNota']
};

const PT_MONTHS_SHORT = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
const MAX_DOC_BYTES = 900000;
const TICKET_CHUNK_TARGET = 5000;
const BG_REFRESH_COOLDOWN_MS = 60 * 1000;

let biDb = null;
let configCache = null;
let manifestCache = null;
let configInflight = null;
let manifestInflight = null;
let lastBiError = '';
const monthDocCache = new Map();
const monthDocInflight = new Map();
const ticketsCache = new Map();
const bgRefreshAt = new Map();

export function initBiFirebaseDb(dbInstance) {
  biDb = dbInstance || null;
  lastBiError = '';
  clearBiMemoryCache();
}

export function getBiFirebaseDb() {
  return biDb;
}

export function getLastBiError() {
  return lastBiError;
}

export function clearBiMemoryCache() {
  configCache = null;
  manifestCache = null;
  configInflight = null;
  manifestInflight = null;
  monthDocCache.clear();
  monthDocInflight.clear();
  ticketsCache.clear();
  bgRefreshAt.clear();
}

// ---------- Helpers de Data, Duração e Identificação ----------

export function excelSerialToDate(serial) {
  if (typeof serial !== 'number' || !Number.isFinite(serial) || serial < 25569 || serial > 80000) return null;
  // Excel epoch: 1899-12-30 UTC (corrige bug bissexto 1900 do Excel)
  const utcMs = Math.round((serial - 25569) * 86400 * 1000);
  const d = new Date(utcMs);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getUTCFullYear();
  if (y < 2020 || y > 2100) return null;
  return new Date(y, d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds());
}

export function parseAnyDate(val) {
  if (val === null || val === undefined || val === '') return null;
  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return null;
    const y = val.getFullYear();
    return (y >= 2020 && y <= 2100) ? val : null;
  }
  if (typeof val === 'number') {
    return excelSerialToDate(val);
  }
  const txt = String(val).trim();
  if (!txt || txt === '-' || txt === '#N/A') return null;

  // Número serial vindo como string (ex.: "46239.5079")
  if (/^\d{5}(?:\.\d+)?$/.test(txt)) {
    return excelSerialToDate(parseFloat(txt));
  }

  // BR: dd/mm/yyyy [hh:mm[:ss]]
  const br = txt.match(/(?:^|\D)(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})(?!\d)(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (br) {
    const day = +br[1];
    const month = +br[2];
    const year = br[3].length === 2 ? 2000 + +br[3] : +br[3];
    if (year < 2020 || year > 2100) return null;
    const dt = new Date(year, month - 1, day, +(br[4] || 0), +(br[5] || 0), +(br[6] || 0));
    if (dt.getFullYear() === year && dt.getMonth() === month - 1 && dt.getDate() === day) return dt;
    return null;
  }

  // ISO: yyyy-mm-dd [hh:mm[:ss]]
  const iso = txt.match(/(?:^|\D)(\d{4})-(\d{2})-(\d{2})(?!\d)(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (iso) {
    const year = +iso[1];
    const month = +iso[2];
    const day = +iso[3];
    if (year < 2020 || year > 2100) return null;
    const dt = new Date(year, month - 1, day, +(iso[4] || 0), +(iso[5] || 0), +(iso[6] || 0));
    if (dt.getFullYear() === year && dt.getMonth() === month - 1 && dt.getDate() === day) return dt;
    return null;
  }
  return null;
}

export function parseAnyMins(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') {
    if (!Number.isFinite(val) || val <= 0) return null;
    // Excel armazena duração como fração de dia (ex.: 0.0187 = ~26.9 min).
    // Durações > 1 dia (ex.: 1.25 = 30h) também podem ocorrer, mas valores > 50 provavelmente já estão em segundos/minutos.
    return val < 10 ? val * 1440 : val;
  }
  const txt = String(val).trim();
  if (!txt || txt === '-' || txt === '#N/A') return null;
  const hms = txt.match(/^(\d+):(\d{2}):(\d{2})$/);
  if (hms) return +hms[1] * 60 + +hms[2] + (+hms[3] / 60);
  const hm = txt.match(/^(\d+):(\d{2})$/);
  if (hm) return +hm[1] * 60 + +hm[2];
  const cleaned = txt.replace(',', '.');
  const n = parseFloat(cleaned);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n < 10 ? n * 1440 : n;
}

export function parseAnyNum(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  const raw = String(val).trim();
  if (!raw || raw === '-' || raw === '#N/A') return null;
  let cleaned = raw.replace(/[^\d.,-]/g, '');
  if (!cleaned) return null;
  if (cleaned.includes(',')) {
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, '');
  }
  const n = parseFloat(cleaned);
  return Number.isNaN(n) ? null : n;
}

export function isUnratedMarker(val) {
  if (val === null || val === undefined || val === '') return true;
  if (typeof val === 'number') return val === 0;
  const raw = String(val).trim();
  if (!raw) return true;
  if (/^[-–—_.]+$/.test(raw)) return true;
  const n = norm(raw);
  return (
    n === '0' ||
    n === 'n/a' ||
    n === '#n/a' ||
    n === 'na' ||
    n === 's/n' ||
    n === 'sem nota' ||
    n === 'sem avaliacao' ||
    n === 'nao avaliado' ||
    n === 'nao avaliada' ||
    n === 'null' ||
    n === 'none'
  );
}

export function parseScore1to5(val) {
  if (isUnratedMarker(val)) return null;
  const n = parseAnyNum(val);
  if (n !== null && n >= 1 && n <= 5) return n;
  const txt = String(val ?? '').trim();
  if (!txt) return null;
  const m = txt.match(/(?:^|[^\d])([1-5])(?:[.,]\d+)?(?:[^\d]|$)/);
  return m ? parseFloat(m[1]) : null;
}

export function cleanText(val) {
  if (val === null || val === undefined) return '';
  const s = String(val).trim();
  if (!s || s === '#N/A' || s === '#REF!' || s === '#VALUE!' || s === 'null' || s === 'undefined') return '';
  return s;
}

export function isBotName(rawName, finalizadoPor = '') {
  const n = norm(rawName);
  const f = norm(finalizadoPor);
  if (n === 'bot service account' || n === 'bot' || n.includes('bot service')) return true;
  if (!n && f === 'bot') return true;
  return false;
}

export function classifyHubStatus(rawStatus) {
  const s = norm(rawStatus);
  if (!s) return null;
  if (s.includes('cancel') || s.includes('inval') || s.includes('duplic') || s.includes('exclu')) return null;
  if (s.includes('aguard')) return 'aguardando';
  if (s.includes('pendent') || s.includes('andament') || s.includes('abert') || s.includes('reabert') || s.includes('atras') || s.includes('fila')) {
    return 'pendente';
  }
  return 'resolvido';
}

export function formatPodioMes(val) {
  if (typeof val === 'number' || /^\d{5}(?:\.\d+)?$/.test(String(val || '').trim())) {
    const dt = excelSerialToDate(Number(val));
    if (dt) {
      const m = PT_MONTHS_SHORT[dt.getMonth()] || 'JAN';
      const y = String(dt.getFullYear()).slice(-2);
      return `${m}/${y}`;
    }
  }
  return cleanText(val);
}

export function extractYearFromMonthLabel(mesLabel) {
  const s = String(mesLabel || '').trim();
  const m4 = s.match(/(20\d{2})/);
  if (m4) return m4[1];
  const m2 = s.match(/\/(\d{2})$/);
  if (m2) return `20${m2[1]}`;
  return '';
}

export function normalizeImageUrl(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!/^https?:\/\//i.test(url)) return '';
  const driveFile = url.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i);
  if (driveFile) return `https://lh3.googleusercontent.com/d/${driveFile[1]}`;
  const driveId = url.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([^&#]+)/i);
  if (driveId) return `https://lh3.googleusercontent.com/d/${driveId[1]}`;
  return url;
}

export function getMonthsInRange(startISO, endISO) {
  if (!startISO || !endISO || startISO > endISO) return [];
  const res = [];
  let [y, m] = startISO.slice(0, 7).split('-').map(Number);
  const endYM = endISO.slice(0, 7);
  let guard = 0;
  while (guard++ < 36) {
    const ym = `${y}-${String(m).padStart(2, '0')}`;
    res.push(ym);
    if (ym >= endYM) break;
    m++;
    if (m > 12) { m = 1; y++; }
  }
  return res;
}

export function estimateJsonBytes(obj) {
  try {
    return new TextEncoder().encode(JSON.stringify(obj)).length;
  } catch {
    return JSON.stringify(obj).length * 2;
  }
}

// ---------- Detecção de Tipo de Aba / Relatório ----------

function normHeaders(headerRow) {
  return (headerRow || []).map(h => norm(cleanText(h)));
}

export function isLikelyDateOrNumber(val) {
  const s = String(val ?? '').trim();
  if (!s) return false;
  // Números puros ou seriais de data/hora do Excel (ex.: "46385.00020833333", "46385", "12345")
  if (/^-?\d+(?:[.,]\d+)?$/.test(s)) return true;
  // Datas formatadas (dd/mm/yyyy ou yyyy-mm-dd) ou horários (hh:mm[:ss])
  if (/^\d{1,2}\/\d{1,2}\/\d{2,4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?$/.test(s)) return true;
  if (/^\d{4}-\d{2}-\d{2}(?:[T\s]\d{1,2}:\d{2}(?::\d{2})?)?$/.test(s)) return true;
  if (/^\d{1,2}:\d{2}(?::\d{2})?$/.test(s)) return true;
  return false;
}

const NON_AGENT_HEADER_WORDS = [
  'data', 'hora', 'tempo', 'criacao', 'abertura', 'fechamento', 'inicio', 'fim',
  'score', 'nota', 'avaliacao', 'csat', 'ticket', 'protocolo', 'id ', 'qtd',
  'quantidade', 'total', 'duracao', 'resposta', 'espera', 'feedback', 'comentario',
  'motivo', 'status', 'cidade', 'tabulacao', 'finalizado por'
];

function isNonAgentHeader(h) {
  if (!h) return false;
  return NON_AGENT_HEADER_WORDS.some(w => h.includes(w));
}

function findAgentCol(headers, candidates, fallback = -1) {
  for (const cand of candidates) {
    const exact = headers.findIndex(h => h === cand);
    if (exact >= 0) return exact;
  }
  for (const cand of candidates) {
    const partial = headers.findIndex(h => h && h.includes(cand) && !isNonAgentHeader(h));
    if (partial >= 0) return partial;
  }
  if (fallback >= 0 && !isNonAgentHeader(headers[fallback] || '')) {
    return fallback;
  }
  return -1;
}

function findCol(headers, candidates, fallback = -1) {
  for (const cand of candidates) {
    const exact = headers.findIndex(h => h === cand);
    if (exact >= 0) return exact;
  }
  for (const cand of candidates) {
    const partial = headers.findIndex(h => h && h.includes(cand));
    if (partial >= 0) return partial;
  }
  return fallback;
}

const NON_SCORE_HEADER_WORDS = ['motivo', 'feedback', 'comentario', 'observacao', 'justificativa', 'data', 'hora', 'texto', 'descricao'];
function findScoreCol(headers, candidates, fallback = -1) {
  for (const cand of candidates) {
    const exact = headers.findIndex(h => h === cand);
    if (exact >= 0) return exact;
  }
  for (const cand of candidates) {
    const partial = headers.findIndex(h => h && h.includes(cand) && !NON_SCORE_HEADER_WORDS.some(w => h.includes(w)));
    if (partial >= 0) return partial;
  }
  return fallback;
}

export function detectSheetType(sheetName, headerRow) {
  const sn = norm(sheetName);
  const hdrs = normHeaders(headerRow);
  const has = (kw) => hdrs.some(h => h.includes(kw));

  // Ignora abas de fórmula do Excel
  if (sn.includes('formula')) return null;

  // 1) Detecção por nome da aba (padrão Relatório Oficial)
  if (sn === 'agentes base' || (sn.includes('agente') && sn.includes('base'))) return 'agentesBase';
  if (sn === 'fotos agentes' || (sn.includes('foto') && sn.includes('agente'))) return 'fotosAgentes';
  if (sn === 'historico podio' || sn.includes('podio')) return 'historicoPodio';
  if (sn === 'chat nota' || (sn.includes('chat') && sn.includes('nota'))) return 'chatNota';
  if (sn === 'chat') return 'chat';
  if (sn === 'hubsoft' || sn.includes('hubsoft')) return 'hubsoft';
  if (sn.includes('lig') && sn.includes('receb')) return 'ligRecebida';
  if (sn.includes('lig') && sn.includes('efet')) return 'ligEfetuada';
  if (sn.includes('lig') && sn.includes('tabul')) return 'ligTabulacao';
  if (sn.includes('lig') && sn.includes('nota')) return 'ligNota';

  // 2) Detecção automática por cabeçalho (arquivos individuais / exportação bruta do sistema)
  if (has('agente base') && has('funcao') && has('lideranca')) return 'agentesBase';
  if (has('1º lugar') || has('1o lugar') || (has('setor') && has('lugar'))) return 'historicoPodio';
  if (has('imagem') && has('agente') && has('operacao')) return 'fotosAgentes';

  if (has('motivo_fechamento') || has('tipo_atendimento') || has('data_cadastro') || has('usuarios_responsaveis')) {
    return 'hubsoft';
  }
  if (has('score') && (has('satisfacao') || has('finalizado por') || has('feedback score') || has('data criacao'))) {
    return 'chatNota';
  }
  if (has('tempo 1ª resposta') || has('tempo 1a resposta') || has('tempo atendimento') || (has('tabulacao') && has('aberto em'))) {
    return 'chat';
  }
  if (has('ligacao recebida') || has('t.a ligacao recebida')) return 'ligRecebida';
  if (has('ligacao efetuada') || has('efetuadas')) return 'ligEfetuada';
  if (has('avaliacao') && (has('agente base') || has('ramal') || has('ligacao'))) return 'ligNota';
  if (has('tabulacao') && !has('tempo atendimento') && (has('agente base') || has('data'))) return 'ligTabulacao';

  // Hook modular pronto para futura plataforma NATIVE:
  // Quando os arquivos da Native forem enviados, basta adicionar a assinatura de cabeçalhos aqui.
  return null;
}

// ---------- Resolução de Aliases (AGENTES BASE) ----------

export function buildAliasResolver(configAgentsBase = [], configAliases = {}) {
  const byNormNome = new Map();
  const aliasMap = new Map();

  (configAgentsBase || []).forEach(a => {
    const n = norm(a.nome);
    if (!n || n === 'bot service account') return;
    const entry = {
      nome: a.nome,
      normNome: n,
      lider: a.lider || '',
      normLider: norm(a.lider || ''),
      funcao: a.funcao || '',
      normFuncao: norm(a.funcao || '')
    };
    byNormNome.set(n, entry);
    aliasMap.set(n, entry);
  });

  Object.entries(configAliases || {}).forEach(([rawAlias, canonName]) => {
    const na = norm(rawAlias);
    const nc = norm(canonName);
    if (!na || !nc) return;
    const target = byNormNome.get(nc);
    if (target) aliasMap.set(na, target);
  });

  const STOP_WORDS = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);
  const tokens = (s) => norm(s).split(' ').filter(t => t && !STOP_WORDS.has(t));
  const list = [...byNormNome.values()];

  return {
    list,
    resolve(rawPrimary, rawFallback = '', rowLeader = '') {
      const cands = [cleanText(rawPrimary), cleanText(rawFallback)]
        .filter(c => c && c !== '-' && !isLikelyDateOrNumber(c));
      for (const cand of cands) {
        if (isBotName(cand)) return { isBot: true, nome: 'BOT SERVICE ACCOUNT', lider: '', funcao: '' };
        const n = norm(cand);
        if (!n || n === '-') continue;
        // 1) Alias exato (ex.: "Matheus Jovino da Costa Rodrigues_STT_STM" -> "MATHEUS JOVINO")
        if (aliasMap.has(n)) return { isBot: false, ...aliasMap.get(n), matched: true };
        // 2) Tenta limpar sufixo de login "_STT_STM", "(172)", etc.
        const stripped = n.replace(/_[a-z0-9_]+$/i, '').replace(/\(\d+\)/g, '').replace(/[._]+/g, ' ').trim();
        if (stripped && aliasMap.has(stripped)) return { isBot: false, ...aliasMap.get(stripped), matched: true };
        // 3) Matching por tokens completos contra lista canônica
        const ta = tokens(stripped || n);
        if (ta.length >= 2) {
          const matches = list.filter(a => {
            const tb = tokens(a.normNome);
            if (!tb.length) return false;
            const shorter = ta.length <= tb.length ? ta : tb;
            const longerSet = new Set(ta.length <= tb.length ? tb : ta);
            if (shorter.every(t => longerSet.has(t))) return true;
            if (ta.length === 2 || tb.length === 2) {
              return ta[0] === tb[0] && ta[ta.length - 1] === tb[tb.length - 1];
            }
            return false;
          });
          if (matches.length === 1) return { isBot: false, ...matches[0], matched: true };
        }
      }
      const fallbackName = cands[0] || '';
      if (!fallbackName) return null;
      return {
        isBot: false,
        nome: fallbackName.toUpperCase(),
        normNome: norm(fallbackName),
        lider: cleanText(rowLeader),
        funcao: '',
        matched: false
      };
    }
  };
}

// ---------- Criador de Estrutura Mensal Compacta (Dictionary-Encoded) ----------

function createEmptyMonthBucket(ym) {
  return {
    ym,
    v: 1,
    dict: {
      agents: [],
      agentMeta: [], // [lider, funcao] paralelo a dict.agents
      chatTabs: [],
      hubStatus: [],
      hubTipo: [],
      hubMotivo: [],
      hubCidade: [],
      ligTabs: []
    },
    _idx: {
      agents: new Map(),
      chatTabs: new Map(),
      hubStatus: new Map(),
      hubTipo: new Map(),
      hubMotivo: new Map(),
      hubCidade: new Map(),
      ligTabs: new Map()
    },
    blocks: {
      chat: null,
      chatNota: null,
      hubsoft: null,
      ligRecebida: null,
      ligEfetuada: null,
      ligTabulacao: null,
      ligNota: null
    }
  };
}

function hydrateBucketFromFirestore(docData, ym) {
  const b = createEmptyMonthBucket(ym);
  if (!docData) return b;
  const srcDict = docData.dict || {};
  const keys = ['agents', 'chatTabs', 'hubStatus', 'hubTipo', 'hubMotivo', 'hubCidade', 'ligTabs'];
  keys.forEach(k => {
    const arr = Array.isArray(srcDict[k]) ? srcDict[k] : [];
    b.dict[k] = [...arr];
    arr.forEach((val, idx) => b._idx[k].set(val, idx));
  });
  b.dict.agentMeta = Array.isArray(srcDict.agentMeta) ? srcDict.agentMeta.map(m => (Array.isArray(m) ? [...m] : ['', ''])) : b.dict.agents.map(() => ['', '']);

  const srcBlocks = docData.blocks || {};
  Object.keys(b.blocks).forEach(bk => {
    if (srcBlocks[bk]) {
      b.blocks[bk] = JSON.parse(JSON.stringify(srcBlocks[bk]));
    }
  });
  return b;
}

function getOrAddDict(bucket, dictKey, value) {
  const v = cleanText(value);
  if (!v) return -1;
  const map = bucket._idx[dictKey];
  if (map.has(v)) return map.get(v);
  const idx = bucket.dict[dictKey].length;
  bucket.dict[dictKey].push(v);
  map.set(v, idx);
  return idx;
}

function getOrAddAgent(bucket, resolved) {
  const name = cleanText(resolved?.nome);
  if (!name) return -1;
  const map = bucket._idx.agents;
  if (map.has(name)) {
    const idx = map.get(name);
    const meta = bucket.dict.agentMeta[idx] || ['', ''];
    if (!meta[0] && resolved.lider) meta[0] = resolved.lider;
    if (!meta[1] && resolved.funcao) meta[1] = resolved.funcao;
    bucket.dict.agentMeta[idx] = meta;
    return idx;
  }
  const idx = bucket.dict.agents.length;
  bucket.dict.agents.push(name);
  bucket.dict.agentMeta.push([resolved.lider || '', resolved.funcao || '']);
  map.set(name, idx);
  return idx;
}

function incNested(obj, k1, k2, delta = 1) {
  const s1 = String(k1);
  const s2 = String(k2);
  if (!obj[s1]) obj[s1] = {};
  obj[s1][s2] = (obj[s1][s2] || 0) + delta;
}

function serializeMonthBucket(bucket, meta = {}) {
  const cleanBlocks = {};
  Object.entries(bucket.blocks).forEach(([k, val]) => {
    if (val && val.days && Object.keys(val.days).length > 0) {
      // Recalcula resumo do bloco
      const dks = Object.keys(val.days).sort();
      val.minDate = dks[0];
      val.maxDate = dks[dks.length - 1];
      cleanBlocks[k] = val;
    }
  });
  // Converte agentMeta para mapa paralelo simples sem arrays aninhados extras
  const agentMetaFlat = bucket.dict.agentMeta.map(m => `${m?.[0] || ''}|${m?.[1] || ''}`);
  return {
    ym: bucket.ym,
    v: 1,
    dict: {
      agents: bucket.dict.agents,
      agentMetaFlat,
      chatTabs: bucket.dict.chatTabs,
      hubStatus: bucket.dict.hubStatus,
      hubTipo: bucket.dict.hubTipo,
      hubMotivo: bucket.dict.hubMotivo,
      hubCidade: bucket.dict.hubCidade,
      ligTabs: bucket.dict.ligTabs
    },
    blocks: cleanBlocks,
    updatedAt: meta.updatedAt || new Date().toISOString(),
    updatedBy: meta.updatedBy || ''
  };
}

function packMonthDocForFirestore(serialized) {
  const payloadJson = JSON.stringify({
    dict: serialized.dict,
    blocks: serialized.blocks
  });
  return {
    ym: serialized.ym,
    v: 2,
    blocksList: Object.keys(serialized.blocks || {}),
    updatedAt: serialized.updatedAt,
    updatedBy: serialized.updatedBy,
    payloadJson
  };
}

function normalizeLoadedMonthDoc(rawDoc) {
  if (!rawDoc) return null;
  let source = rawDoc;
  if (typeof rawDoc.payloadJson === 'string') {
    try {
      const parsed = JSON.parse(rawDoc.payloadJson);
      source = {
        ...rawDoc,
        dict: parsed.dict || {},
        blocks: parsed.blocks || {}
      };
    } catch {
      return null;
    }
  }
  const d = { ...source, dict: { ...(source.dict || {}) } };
  if (Array.isArray(d.dict.agentMetaFlat) && !Array.isArray(d.dict.agentMeta)) {
    d.dict.agentMeta = d.dict.agentMetaFlat.map(s => {
      const parts = String(s || '').split('|');
      return [parts[0] || '', parts[1] || ''];
    });
  }
  return d;
}

// ---------- Parser de Planilhas / Arquivos (.xlsx / .csv) ----------

const MAX_EXCLUDED_ITEMS = 2000;

function isBlankRow(r) {
  if (!Array.isArray(r) || !r.length) return true;
  for (let i = 0; i < r.length; i++) {
    if (cleanText(r[i]) !== '') return false;
  }
  return true;
}

function parseAgentesBaseRows(rows) {
  if (!rows || rows.length < 2) return { agentsBase: [], aliases: {}, excludedRows: [] };
  const rawHeaders = (rows[0] || []).map(h => cleanText(h));
  const hdrs = normHeaders(rows[0]);
  const iAlias = findCol(hdrs, ['agente base', 'login', 'usuario', 'operador'], 0);
  const iNome = findCol(hdrs, ['agente', 'nome'], 1);
  const iLider = findCol(hdrs, ['lideranca', 'lider', 'supervisor'], 2);
  const iFuncao = findCol(hdrs, ['funcao', 'setor', 'operacao', 'cargo'], 3);

  const seen = new Set();
  const agentsBase = [];
  const aliases = {};
  const excludedRows = [];

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (isBlankRow(r)) continue;
    const alias = cleanText(r[iAlias]);
    const nome = cleanText(r[iNome]) || alias;
    const lider = cleanText(r[iLider]);
    const funcao = cleanText(r[iFuncao]);
    const nNome = norm(nome);

    if (!nNome || nNome === 'agente' || nNome === 'nome' || nNome === 'bot service account') {
      const reason = nNome === 'bot service account'
        ? 'BOT SERVICE ACCOUNT (reservado pelo sistema)'
        : (!nNome ? 'Nome do agente vazio' : 'Linha de cabeçalho repetida');
      excludedRows.push({
        id: `agentesBase_${i + 1}`,
        type: 'agentesBase',
        sheetLabel: 'AGENTES BASE',
        rowNum: i + 1,
        reason,
        rawDate: '',
        rawAgent: nome || alias || '(vazio)',
        rawLeader: lider,
        rawExtra: funcao || alias || '',
        parsedIso: '',
        recoverable: nNome !== 'bot service account',
        restored: false,
        rawRow: r,
        headers: rawHeaders,
        colMap: { iAlias, iNome, iLider, iFuncao }
      });
      continue;
    }

    if (alias) {
      const nAlias = norm(alias);
      if (nAlias && nAlias !== 'bot service account') aliases[nAlias] = nome;
    }
    aliases[nNome] = nome;

    if (!seen.has(nNome)) {
      seen.add(nNome);
      agentsBase.push({ nome, lider: lider === '-' ? '' : lider, funcao: funcao === '-' ? '' : funcao });
    }
  }
  agentsBase.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  return { agentsBase, aliases, excludedRows };
}

function parseFotosAgentesRows(rows) {
  if (!rows || rows.length < 2) return [];
  const hdrs = normHeaders(rows[0]);
  const iAg = findCol(hdrs, ['agente', 'nome'], 0);
  const iImg = findCol(hdrs, ['imagem', 'foto', 'link', 'url'], 1);
  const iOp = findCol(hdrs, ['operacao', 'setor', 'funcao'], 2);
  const iLid = findCol(hdrs, ['lideranca', 'lider'], 3);
  const iSt = findCol(hdrs, ['status'], 4);

  const out = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r) continue;
    const agente = cleanText(r[iAg]);
    const rawUrl = cleanText(r[iImg]);
    const imagem = normalizeImageUrl(rawUrl);
    if (!agente || !imagem) continue;
    out.push({
      agente,
      imagem,
      operacao: cleanText(r[iOp]),
      lideranca: cleanText(r[iLid]),
      status: cleanText(r[iSt]) || 'ATIVO'
    });
  }
  return out;
}

function parseHistoricoPodioRows(rows) {
  if (!rows || rows.length < 2) return [];
  const hdrs = normHeaders(rows[0]);
  const iMes = findCol(hdrs, ['mes', 'competencia', 'data'], 0);
  const iSetor = findCol(hdrs, ['setor', 'operacao'], 1);
  const i1 = findCol(hdrs, ['1º lugar', '1o lugar', '1 lugar', 'primeiro'], 2);
  const i2 = findCol(hdrs, ['2º lugar', '2o lugar', '2 lugar', 'segundo'], 3);
  const i3 = findCol(hdrs, ['3º lugar', '3o lugar', '3 lugar', 'terceiro'], 4);

  const out = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r) continue;
    const mes = formatPodioMes(r[iMes]);
    const setorRaw = norm(cleanText(r[iSetor]));
    if (!mes || norm(mes) === 'mes' || !setorRaw) continue;
    const sector = setorRaw.includes('help') ? 'helpdesk' : setorRaw.includes('tele') ? 'teleoperadores' : '';
    if (!sector) continue;
    out.push({
      mes,
      year: extractYearFromMonthLabel(mes),
      sector,
      first: cleanText(r[i1]),
      second: cleanText(r[i2]),
      third: cleanText(r[i3])
    });
  }
  return out;
}

function ensureMonth(monthsMap, ym) {
  if (!monthsMap.has(ym)) monthsMap.set(ym, createEmptyMonthBucket(ym));
  return monthsMap.get(ym);
}

function ensureTicketsMonth(ticketsMap, ym) {
  if (!ticketsMap.has(ym)) ticketsMap.set(ym, { ym, agents: [], _idx: new Map(), items: [], datesSet: new Set() });
  return ticketsMap.get(ym);
}

function addTicketItem(tBucket, iso, agente, ticket, nota, comentario) {
  let ai = tBucket._idx.get(agente);
  if (ai === undefined) {
    ai = tBucket.agents.length;
    tBucket.agents.push(agente);
    tBucket._idx.set(agente, ai);
  }
  tBucket.datesSet.add(iso);
  tBucket.items.push({
    d: iso,
    a: ai,
    t: ticket || '',
    n: Math.round(nota),
    c: (comentario || '').slice(0, 320)
  });
}

function parseOperationalSheet(type, rows, resolver, monthsMap, ticketsMap, summary, excludedBag = null) {
  if (!rows || rows.length < 2) return;
  const rawHeaders = (rows[0] || []).map(h => cleanText(h));
  const hdrs = normHeaders(rows[0]);
  const stat = {
    type,
    label: BI_BLOCKS[type]?.label || type,
    totalRows: rows.length - 1,
    validHumanRows: 0,
    unratedRows: 0,
    botRows: 0,
    skippedRows: 0,
    minDate: '',
    maxDate: '',
    months: new Set(),
    unmappedAgents: new Set()
  };

  const trackDate = (iso) => {
    if (!stat.minDate || iso < stat.minDate) stat.minDate = iso;
    if (!stat.maxDate || iso > stat.maxDate) stat.maxDate = iso;
    stat.months.add(iso.slice(0, 7));
  };

  const recordSkip = (rowIdx, reason, info = {}, countAsSkipped = true) => {
    if (countAsSkipped) stat.skippedRows++;
    if (!excludedBag) return;
    if (excludedBag.items.length >= MAX_EXCLUDED_ITEMS) {
      excludedBag.overflow++;
      return;
    }
    excludedBag.items.push({
      id: `${type}_${rowIdx + 1}_${excludedBag.items.length}`,
      type,
      sheetLabel: stat.label,
      rowNum: rowIdx + 1,
      reason,
      rawDate: info.rawDate ?? '',
      rawAgent: info.rawAgent ?? '',
      rawLeader: info.rawLeader ?? '',
      rawExtra: info.rawExtra ?? '',
      parsedIso: info.parsedIso ?? '',
      rawScore: info.rawScore ?? '',
      rawQty: info.rawQty ?? '',
      recoverable: info.recoverable !== false,
      restored: false,
      rawRow: info.rawRow || null,
      headers: rawHeaders,
      colMap: info.colMap || null
    });
  };

  if (type === 'chat') {
    const iAg = findAgentCol(hdrs, ['agente', 'atendente', 'analista'], 0);
    const iOp = findAgentCol(hdrs, ['operador', 'usuario'], 10);
    const iLid = findCol(hdrs, ['lideranca', 'lider'], 1);
    const iDt = findCol(hdrs, ['data', 'aberto em', 'data criacao'], 2);
    const iTab = findCol(hdrs, ['tabulacao'], 9);
    const iTmr = findCol(hdrs, ['tempo 1ª resposta', 'tempo 1a resposta', 'tmr'], 17);
    const iTma = findCol(hdrs, ['tempo atendimento', 'tma'], 18);
    const colMap = { iAg, iOp, iLid, iDt, iTab, iTmr, iTma };

    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      if (isBlankRow(r)) continue;
      const dt = parseAnyDate(r[iDt]);
      if (!dt) {
        recordSkip(i, 'Data inválida ou vazia', {
          rawDate: cleanText(r[iDt]),
          rawAgent: cleanText(iAg >= 0 ? r[iAg] : '') || cleanText(iOp >= 0 ? r[iOp] : ''),
          rawLeader: cleanText(r[iLid]),
          rawExtra: cleanText(r[iTab]),
          rawRow: r,
          colMap
        });
        continue;
      }
      const iso = toISO(dt);
      const ym = iso.slice(0, 7);
      const resolved = resolver.resolve(iAg >= 0 ? r[iAg] : '', iOp >= 0 ? r[iOp] : '', r[iLid]);
      if (!resolved) {
        recordSkip(i, 'Agente vazio ou não identificado', {
          rawDate: cleanText(r[iDt]) || dayBR(iso),
          parsedIso: iso,
          rawAgent: cleanText(iAg >= 0 ? r[iAg] : '') || cleanText(iOp >= 0 ? r[iOp] : '') || '(vazio)',
          rawLeader: cleanText(r[iLid]),
          rawExtra: cleanText(r[iTab]),
          rawRow: r,
          colMap
        });
        continue;
      }

      const bucket = ensureMonth(monthsMap, ym);
      if (!bucket.blocks.chat) bucket.blocks.chat = { days: {}, rows: 0, botRows: 0 };
      if (!bucket.blocks.chat.days[iso]) bucket.blocks.chat.days[iso] = { a: {}, h: {}, t: {}, bot: [0, 0, 0] };
      const dayObj = bucket.blocks.chat.days[iso];

      const tab = cleanText(r[iTab]);
      const isTr = norm(tab) === 'transferencia' || norm(tab).includes('transfer');
      trackDate(iso);

      if (resolved.isBot) {
        stat.botRows++;
        bucket.blocks.chat.botRows++;
        dayObj.bot[0]++;
        if (isTr) dayObj.bot[2]++; else dayObj.bot[1]++;
        continue;
      }

      if (!resolved.matched) stat.unmappedAgents.add(resolved.nome);
      stat.validHumanRows++;
      bucket.blocks.chat.rows++;

      const ai = String(getOrAddAgent(bucket, resolved));
      if (!dayObj.a[ai]) dayObj.a[ai] = [0, 0, 0, 0, 0, 0, 0, 0];
      const rec = dayObj.a[ai];
      if (isTr) rec[1]++; else rec[0]++;

      const tmr = parseAnyMins(r[iTmr]);
      const tma = parseAnyMins(r[iTma]);
      if (tmr > 0) { rec[2] = +(rec[2] + tmr).toFixed(4); rec[3]++; }
      if (tma > 0) {
        rec[4] = +(rec[4] + tma).toFixed(4);
        rec[5]++;
        rec[7]++;
        if (tma <= 30) rec[6]++;
      }

      const hr = dt.getHours();
      if (hr >= 7 && hr <= 22) {
        if (!dayObj.h[ai]) dayObj.h[ai] = new Array(16).fill(0);
        dayObj.h[ai][hr - 7]++;
      }

      if (tab) {
        const ti = getOrAddDict(bucket, 'chatTabs', tab);
        if (ti >= 0) incNested(dayObj.t, ai, ti, 1);
      }
    }
  } else if (type === 'chatNota') {
    const iAg = findAgentCol(hdrs, ['agente', 'atendente', 'analista', 'nome agente', 'nome atendente'], 0);
    const iOp = findAgentCol(hdrs, ['operador', 'usuario', 'responsavel', 'colaborador', 'consultor', 'nome operador', 'atendido por'], 9);
    const iLid = findCol(hdrs, ['lideranca', 'lider'], 1);
    const iDt = findCol(hdrs, ['data criacao', 'data', 'inicio', 'abertura'], 2);
    const iTicket = findCol(hdrs, ['id ticket', 'protocolo', 'ticket', 'chamado'], 3);
    const iFinPor = findCol(hdrs, ['finalizado por'], 6);
    const iScore = findScoreCol(hdrs, ['score', 'nota', 'avaliacao', 'csat'], 20);
    const iComent = findCol(hdrs, ['feedback score', 'comentario', 'observacao', 'motivo score'], 23);
    const iMotScore = findCol(hdrs, ['motivo score'], 22);
    const colMap = { iAg, iOp, iLid, iDt, iTicket, iFinPor, iScore, iComent, iMotScore };

    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      if (isBlankRow(r)) continue;
      const dt = parseAnyDate(r[iDt]);
      if (!dt) {
        recordSkip(i, 'Data inválida ou vazia', {
          rawDate: cleanText(r[iDt]),
          rawAgent: cleanText(iAg >= 0 ? r[iAg] : '') || cleanText(iOp >= 0 ? r[iOp] : ''),
          rawLeader: cleanText(r[iLid]),
          rawExtra: [cleanText(r[iTicket]) ? `#${cleanText(r[iTicket])}` : '', cleanText(r[iScore]) ? `Nota: ${cleanText(r[iScore])}` : ''].filter(Boolean).join(' • '),
          rawScore: cleanText(r[iScore]),
          rawRow: r,
          colMap
        });
        continue;
      }
      const iso = toISO(dt);
      const ym = iso.slice(0, 7);

      const rawAg = cleanText(iAg >= 0 ? r[iAg] : '');
      const rawOp = cleanText(iOp >= 0 ? r[iOp] : '');
      const finPor = cleanText(r[iFinPor]);
      const score = parseScore1to5(r[iScore]);

      const bucket = ensureMonth(monthsMap, ym);
      if (!bucket.blocks.chatNota) bucket.blocks.chatNota = { days: {}, rows: 0, botRows: 0, humanTotal: 0, botRated: 0, humanRated: 0 };
      if (!bucket.blocks.chatNota.days[iso]) bucket.blocks.chatNota.days[iso] = { a: {}, bot: [0, 0, 0, 0, 0, 0, 0, 0] };
      const dayObj = bucket.blocks.chatNota.days[iso];

      const botFlag = isBotName(rawAg, finPor) || (!rawAg && isBotName(rawOp, finPor)) || norm(finPor) === 'bot';
      trackDate(iso);

      if (botFlag) {
        stat.botRows++;
        bucket.blocks.chatNota.botRows++;
        dayObj.bot[0]++;
        if (score !== null) {
          bucket.blocks.chatNota.botRated++;
          dayObj.bot[1]++;
          dayObj.bot[2] = +(dayObj.bot[2] + score).toFixed(2);
          const rd = Math.max(1, Math.min(5, Math.round(score)));
          dayObj.bot[2 + rd]++;
        }
        continue;
      }

      const resolved = resolver.resolve(rawAg, rawOp, r[iLid]);
      if (!resolved) {
        recordSkip(i, 'Agente vazio ou não identificado', {
          rawDate: cleanText(r[iDt]) || dayBR(iso),
          parsedIso: iso,
          rawAgent: rawAg || rawOp || '(vazio)',
          rawLeader: cleanText(r[iLid]),
          rawExtra: [cleanText(r[iTicket]) ? `#${cleanText(r[iTicket])}` : '', score !== null ? `Nota: ${score}` : 'Sem nota'].filter(Boolean).join(' • '),
          rawScore: score !== null ? String(score) : cleanText(r[iScore]),
          rawRow: r,
          colMap
        });
        continue;
      }
      if (!resolved.matched) stat.unmappedAgents.add(resolved.nome);

      stat.validHumanRows++;
      bucket.blocks.chatNota.rows++;
      bucket.blocks.chatNota.humanTotal++;

      const ai = String(getOrAddAgent(bucket, resolved));
      if (!dayObj.a[ai]) dayObj.a[ai] = [0, 0, 0, 0, 0, 0, 0, 0];
      const rec = dayObj.a[ai];
      rec[7]++;

      if (score !== null) {
        bucket.blocks.chatNota.humanRated++;
        rec[0] = +(rec[0] + score).toFixed(2);
        rec[1]++;
        const rd = Math.max(1, Math.min(5, Math.round(score)));
        rec[1 + rd]++;

        const tBucket = ensureTicketsMonth(ticketsMap, ym);
        const ticketVal = cleanText(r[iTicket]);
        const fb = cleanText(r[iComent]) || cleanText(r[iMotScore]);
        addTicketItem(tBucket, iso, resolved.nome, ticketVal, score, fb);
      } else {
        stat.unratedRows++;
      }
    }
  } else if (type === 'hubsoft') {
    const iAg = findCol(hdrs, ['agente responsavel', 'agente'], 0);
    const iAgF = findCol(hdrs, ['agente de fechamento'], 2);
    const iRespRaw = findCol(hdrs, ['usuarios_responsaveis', 'usuario_fechamento'], 11);
    const iLid = findCol(hdrs, ['lideranca', 'lider'], 3);
    const iDt = findCol(hdrs, ['data_cadastro', 'data cadastro', 'data'], 7);
    const iMotivo = findCol(hdrs, ['motivo_fechamento', 'motivo', 'fechamento', 'solucao'], 12);
    const iStatus = findCol(hdrs, ['status'], 14);
    const iCidade = findCol(hdrs, ['cidade', 'municipio'], 17);
    const iTipo = findCol(hdrs, ['tipo_atendimento', 'tipo', 'assunto'], 19);
    const colMap = { iAg, iAgF, iRespRaw, iLid, iDt, iMotivo, iStatus, iCidade, iTipo };

    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      if (isBlankRow(r)) continue;
      const dt = parseAnyDate(r[iDt]);
      if (!dt) {
        recordSkip(i, 'Data inválida ou vazia', {
          rawDate: cleanText(r[iDt]),
          rawAgent: cleanText(r[iAg]) || cleanText(r[iAgF]) || cleanText(r[iRespRaw]),
          rawLeader: cleanText(r[iLid]),
          rawExtra: [cleanText(r[iStatus]), cleanText(r[iTipo])].filter(Boolean).join(' • '),
          rawRow: r,
          colMap
        });
        continue;
      }
      const iso = toISO(dt);
      const ym = iso.slice(0, 7);

      const primaryAg = cleanText(r[iAg]) || cleanText(r[iAgF]);
      const resolved = resolver.resolve(primaryAg, r[iRespRaw], r[iLid]);
      if (!resolved || resolved.isBot) {
        if (resolved?.isBot) {
          stat.botRows++;
          recordSkip(i, 'BOT SERVICE ACCOUNT (filtrado no Hubsoft)', {
            rawDate: cleanText(r[iDt]) || dayBR(iso),
            parsedIso: iso,
            rawAgent: primaryAg || cleanText(r[iRespRaw]) || 'BOT SERVICE ACCOUNT',
            rawLeader: cleanText(r[iLid]),
            rawExtra: [cleanText(r[iStatus]), cleanText(r[iTipo])].filter(Boolean).join(' • '),
            rawRow: r,
            colMap
          }, false);
        } else {
          recordSkip(i, 'Agente vazio ou não identificado', {
            rawDate: cleanText(r[iDt]) || dayBR(iso),
            parsedIso: iso,
            rawAgent: primaryAg || cleanText(r[iRespRaw]) || '(vazio)',
            rawLeader: cleanText(r[iLid]),
            rawExtra: [cleanText(r[iStatus]), cleanText(r[iTipo])].filter(Boolean).join(' • '),
            rawRow: r,
            colMap
          });
        }
        continue;
      }
      if (!resolved.matched) stat.unmappedAgents.add(resolved.nome);

      const bucket = ensureMonth(monthsMap, ym);
      if (!bucket.blocks.hubsoft) bucket.blocks.hubsoft = { days: {}, rows: 0 };
      if (!bucket.blocks.hubsoft.days[iso]) bucket.blocks.hubsoft.days[iso] = { a: {}, st: {}, tp: {}, mt: {}, cd: {} };
      const dayObj = bucket.blocks.hubsoft.days[iso];

      trackDate(iso);
      stat.validHumanRows++;
      bucket.blocks.hubsoft.rows++;

      const ai = String(getOrAddAgent(bucket, resolved));
      if (!dayObj.a[ai]) dayObj.a[ai] = [0, 0, 0, 0];
      const rec = dayObj.a[ai];
      rec[0]++;

      const rawSt = cleanText(r[iStatus]);
      const stBucket = classifyHubStatus(rawSt);
      if (stBucket === 'resolvido') rec[1]++;
      else if (stBucket === 'pendente') rec[2]++;
      else if (stBucket === 'aguardando') rec[3]++;

      if (rawSt) {
        const si = getOrAddDict(bucket, 'hubStatus', rawSt);
        if (si >= 0) incNested(dayObj.st, ai, si, 1);
      }
      const tp = cleanText(r[iTipo]);
      if (tp) {
        const ti = getOrAddDict(bucket, 'hubTipo', tp);
        if (ti >= 0) incNested(dayObj.tp, ai, ti, 1);
      }
      const mt = cleanText(r[iMotivo]);
      if (mt) {
        const mi = getOrAddDict(bucket, 'hubMotivo', mt);
        if (mi >= 0) incNested(dayObj.mt, ai, mi, 1);
      }
      const cd = cleanText(r[iCidade]);
      if (cd) {
        const ci = getOrAddDict(bucket, 'hubCidade', cd);
        if (ci >= 0) incNested(dayObj.cd, ai, ci, 1);
      }
    }
  } else if (type === 'ligRecebida') {
    const iDt = findCol(hdrs, ['data', 'dia'], 0);
    const iAg = findCol(hdrs, ['agente'], 1);
    const iLid = findCol(hdrs, ['lideranca', 'lider'], 2);
    const iAgBase = findCol(hdrs, ['agente base', 'ramal', 'operador'], 3);
    const iQty = findCol(hdrs, ['ligacao recebida', 'recebidas', 'atendidas'], 4);
    const iTa = findCol(hdrs, ['t.a ligacao recebida', 'tempo atendimento', 't.a'], 6);
    const iTe = findCol(hdrs, ['t.e ligacao recebida', 'tempo espera', 't.e'], 9);
    const colMap = { iDt, iAg, iLid, iAgBase, iQty, iTa, iTe };

    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      if (isBlankRow(r)) continue;
      const dt = parseAnyDate(r[iDt]);
      if (!dt) {
        recordSkip(i, 'Data inválida ou vazia', {
          rawDate: cleanText(r[iDt]),
          rawAgent: cleanText(r[iAg]) || cleanText(r[iAgBase]),
          rawLeader: cleanText(r[iLid]),
          rawQty: cleanText(r[iQty]),
          rawExtra: cleanText(r[iQty]) ? `Qtd: ${cleanText(r[iQty])}` : '',
          rawRow: r,
          colMap
        });
        continue;
      }
      const iso = toISO(dt);
      const ym = iso.slice(0, 7);
      const resolved = resolver.resolve(r[iAg], r[iAgBase], r[iLid]);
      if (!resolved || resolved.isBot) {
        recordSkip(i, resolved?.isBot ? 'BOT SERVICE ACCOUNT (ignorado)' : 'Agente vazio ou não identificado', {
          rawDate: cleanText(r[iDt]) || dayBR(iso),
          parsedIso: iso,
          rawAgent: cleanText(r[iAg]) || cleanText(r[iAgBase]) || '(vazio)',
          rawLeader: cleanText(r[iLid]),
          rawQty: cleanText(r[iQty]),
          rawExtra: cleanText(r[iQty]) ? `Qtd: ${cleanText(r[iQty])}` : '',
          rawRow: r,
          colMap
        });
        continue;
      }
      if (!resolved.matched) stat.unmappedAgents.add(resolved.nome);

      const qty = parseAnyNum(r[iQty]) ?? 0;
      const tTot = parseAnyMins(r[iTa]) || 0;
      const tEsp = parseAnyMins(r[iTe]) || 0;
      if (qty <= 0 && tTot <= 0 && tEsp <= 0) {
        recordSkip(i, 'Quantidade e tempos zerados', {
          rawDate: cleanText(r[iDt]) || dayBR(iso),
          parsedIso: iso,
          rawAgent: resolved.nome,
          rawLeader: resolved.lider || cleanText(r[iLid]),
          rawQty: String(qty),
          rawExtra: 'Qtd: 0 • T.A: 0',
          rawRow: r,
          colMap
        });
        continue;
      }

      const bucket = ensureMonth(monthsMap, ym);
      if (!bucket.blocks.ligRecebida) bucket.blocks.ligRecebida = { days: {}, rows: 0 };
      if (!bucket.blocks.ligRecebida.days[iso]) bucket.blocks.ligRecebida.days[iso] = { a: {} };
      const dayObj = bucket.blocks.ligRecebida.days[iso];

      trackDate(iso);
      stat.validHumanRows++;
      bucket.blocks.ligRecebida.rows++;

      const ai = String(getOrAddAgent(bucket, resolved));
      if (!dayObj.a[ai]) dayObj.a[ai] = [0, 0, 0];
      dayObj.a[ai][0] += qty;
      dayObj.a[ai][1] = +(dayObj.a[ai][1] + tTot).toFixed(4);
      dayObj.a[ai][2] = +(dayObj.a[ai][2] + tEsp).toFixed(4);
    }
  } else if (type === 'ligEfetuada') {
    const iDt = findCol(hdrs, ['data', 'dia'], 0);
    const iAg = findCol(hdrs, ['agente'], 1);
    const iLid = findCol(hdrs, ['lideranca', 'lider'], 2);
    const iAgBase = findCol(hdrs, ['agente base', 'ramal', 'operador'], 3);
    const iQty = findCol(hdrs, ['ligacao efetuada', 'efetuadas', 'realizadas'], 4);
    const colMap = { iDt, iAg, iLid, iAgBase, iQty };

    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      if (isBlankRow(r)) continue;
      const dt = parseAnyDate(r[iDt]);
      if (!dt) {
        recordSkip(i, 'Data inválida ou vazia', {
          rawDate: cleanText(r[iDt]),
          rawAgent: cleanText(r[iAg]) || cleanText(r[iAgBase]),
          rawLeader: cleanText(r[iLid]),
          rawQty: cleanText(r[iQty]),
          rawExtra: cleanText(r[iQty]) ? `Qtd: ${cleanText(r[iQty])}` : '',
          rawRow: r,
          colMap
        });
        continue;
      }
      const iso = toISO(dt);
      const ym = iso.slice(0, 7);
      const resolved = resolver.resolve(r[iAg], r[iAgBase], r[iLid]);
      if (!resolved || resolved.isBot) {
        recordSkip(i, resolved?.isBot ? 'BOT SERVICE ACCOUNT (ignorado)' : 'Agente vazio ou não identificado', {
          rawDate: cleanText(r[iDt]) || dayBR(iso),
          parsedIso: iso,
          rawAgent: cleanText(r[iAg]) || cleanText(r[iAgBase]) || '(vazio)',
          rawLeader: cleanText(r[iLid]),
          rawQty: cleanText(r[iQty]),
          rawExtra: cleanText(r[iQty]) ? `Qtd: ${cleanText(r[iQty])}` : '',
          rawRow: r,
          colMap
        });
        continue;
      }
      if (!resolved.matched) stat.unmappedAgents.add(resolved.nome);

      const qty = parseAnyNum(r[iQty]) ?? 0;
      if (qty <= 0) {
        recordSkip(i, 'Quantidade zerada ou vazia', {
          rawDate: cleanText(r[iDt]) || dayBR(iso),
          parsedIso: iso,
          rawAgent: resolved.nome,
          rawLeader: resolved.lider || cleanText(r[iLid]),
          rawQty: String(qty),
          rawExtra: 'Qtd: 0',
          rawRow: r,
          colMap
        });
        continue;
      }

      const bucket = ensureMonth(monthsMap, ym);
      if (!bucket.blocks.ligEfetuada) bucket.blocks.ligEfetuada = { days: {}, rows: 0 };
      if (!bucket.blocks.ligEfetuada.days[iso]) bucket.blocks.ligEfetuada.days[iso] = { a: {} };
      const dayObj = bucket.blocks.ligEfetuada.days[iso];

      trackDate(iso);
      stat.validHumanRows++;
      bucket.blocks.ligEfetuada.rows++;

      const ai = String(getOrAddAgent(bucket, resolved));
      dayObj.a[ai] = (dayObj.a[ai] || 0) + qty;
    }
  } else if (type === 'ligTabulacao') {
    const iDt = findCol(hdrs, ['data', 'dia', 'inicio'], 0);
    const iAg = findCol(hdrs, ['agente'], 1);
    const iLid = findCol(hdrs, ['lideranca', 'lider'], 2);
    const iAgBase = findCol(hdrs, ['agente base', 'operador', 'atendente', 'usuario'], 3);
    const iTab = findCol(hdrs, ['tabulacao', 'motivo', 'assunto', 'categoria'], 4);
    const colMap = { iDt, iAg, iLid, iAgBase, iTab };

    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      if (isBlankRow(r)) continue;
      const dt = parseAnyDate(r[iDt]);
      if (!dt) {
        recordSkip(i, 'Data inválida ou vazia', {
          rawDate: cleanText(r[iDt]),
          rawAgent: cleanText(r[iAg]) || cleanText(r[iAgBase]),
          rawLeader: cleanText(r[iLid]),
          rawExtra: cleanText(r[iTab]),
          rawRow: r,
          colMap
        });
        continue;
      }
      const iso = toISO(dt);
      const ym = iso.slice(0, 7);
      const resolved = resolver.resolve(r[iAg], r[iAgBase], r[iLid]);
      if (!resolved || resolved.isBot) {
        recordSkip(i, resolved?.isBot ? 'BOT SERVICE ACCOUNT (ignorado)' : 'Agente vazio ou não identificado', {
          rawDate: cleanText(r[iDt]) || dayBR(iso),
          parsedIso: iso,
          rawAgent: cleanText(r[iAg]) || cleanText(r[iAgBase]) || '(vazio)',
          rawLeader: cleanText(r[iLid]),
          rawExtra: cleanText(r[iTab]),
          rawRow: r,
          colMap
        });
        continue;
      }
      if (!resolved.matched) stat.unmappedAgents.add(resolved.nome);

      const bucket = ensureMonth(monthsMap, ym);
      if (!bucket.blocks.ligTabulacao) bucket.blocks.ligTabulacao = { days: {}, rows: 0 };
      if (!bucket.blocks.ligTabulacao.days[iso]) bucket.blocks.ligTabulacao.days[iso] = { a: {}, t: {} };
      const dayObj = bucket.blocks.ligTabulacao.days[iso];

      trackDate(iso);
      stat.validHumanRows++;
      bucket.blocks.ligTabulacao.rows++;

      const ai = String(getOrAddAgent(bucket, resolved));
      dayObj.a[ai] = (dayObj.a[ai] || 0) + 1;

      const lb = cleanText(r[iTab]);
      if (lb && !/^\d{2}\/\d{2}\/\d{4}/.test(lb)) {
        const ti = getOrAddDict(bucket, 'ligTabs', lb);
        if (ti >= 0) incNested(dayObj.t, ai, ti, 1);
      }
    }
  } else if (type === 'ligNota') {
    const iDt = findCol(hdrs, ['data', 'dia'], 0);
    const iAg = findCol(hdrs, ['agente'], 1);
    const iLid = findCol(hdrs, ['lideranca', 'lider'], 2);
    const iAgBase = findCol(hdrs, ['agente base', 'operador', 'ramal'], 3);
    const iNota = findCol(hdrs, ['avaliacao', 'nota', 'score'], 4);
    const colMap = { iDt, iAg, iLid, iAgBase, iNota };

    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      if (isBlankRow(r)) continue;
      const dt = parseAnyDate(r[iDt]);
      if (!dt) {
        recordSkip(i, 'Data inválida ou vazia', {
          rawDate: cleanText(r[iDt]),
          rawAgent: cleanText(r[iAg]) || cleanText(r[iAgBase]),
          rawLeader: cleanText(r[iLid]),
          rawScore: cleanText(r[iNota]),
          rawExtra: cleanText(r[iNota]) ? `Nota: ${cleanText(r[iNota])}` : '',
          rawRow: r,
          colMap
        });
        continue;
      }
      const iso = toISO(dt);
      const ym = iso.slice(0, 7);
      const resolved = resolver.resolve(r[iAg], r[iAgBase], r[iLid]);
      if (!resolved || resolved.isBot) {
        recordSkip(i, resolved?.isBot ? 'BOT SERVICE ACCOUNT (ignorado)' : 'Agente vazio ou não identificado', {
          rawDate: cleanText(r[iDt]) || dayBR(iso),
          parsedIso: iso,
          rawAgent: cleanText(r[iAg]) || cleanText(r[iAgBase]) || '(vazio)',
          rawLeader: cleanText(r[iLid]),
          rawScore: cleanText(r[iNota]),
          rawExtra: cleanText(r[iNota]) ? `Nota: ${cleanText(r[iNota])}` : '',
          rawRow: r,
          colMap
        });
        continue;
      }
      if (!resolved.matched) stat.unmappedAgents.add(resolved.nome);

      const score = parseScore1to5(r[iNota]);
      const isUnrated = score === null && isUnratedMarker(r[iNota]);
      if (score === null && !isUnrated) {
        recordSkip(i, 'Nota inválida (fora de 1–5)', {
          rawDate: cleanText(r[iDt]) || dayBR(iso),
          parsedIso: iso,
          rawAgent: resolved.nome,
          rawLeader: resolved.lider || cleanText(r[iLid]),
          rawScore: cleanText(r[iNota]),
          rawExtra: `Valor bruto: ${cleanText(r[iNota]) || '(vazio)'}`,
          rawRow: r,
          colMap
        });
        continue;
      }

      const bucket = ensureMonth(monthsMap, ym);
      if (!bucket.blocks.ligNota) bucket.blocks.ligNota = { days: {}, rows: 0 };
      if (!bucket.blocks.ligNota.days[iso]) bucket.blocks.ligNota.days[iso] = { a: {} };
      const dayObj = bucket.blocks.ligNota.days[iso];

      trackDate(iso);
      stat.validHumanRows++;

      const ai = String(getOrAddAgent(bucket, resolved));
      // a[ai]: [notaSum, notaCnt, s1, s2, s3, s4, s5, totalRows]
      if (!dayObj.a[ai]) dayObj.a[ai] = [0, 0, 0, 0, 0, 0, 0, 0];
      const rec = dayObj.a[ai];
      rec[7] = (rec[7] || rec[1] || 0) + 1;

      if (score !== null) {
        bucket.blocks.ligNota.rows++;
        rec[0] = +(rec[0] + score).toFixed(2);
        rec[1]++;
        const rd = Math.max(1, Math.min(5, Math.round(score)));
        rec[1 + rd]++;
      } else {
        stat.unratedRows++;
      }
    }
  }

  summary.sheets.push({
    ...stat,
    months: [...stat.months].sort(),
    unmappedAgents: [...stat.unmappedAgents].sort()
  });
}

export function recomputePayloadEstimates(payload) {
  const monthEstimates = [];
  for (const [ym, bucket] of [...payload.monthsMap.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const serialized = serializeMonthBucket(bucket);
    const bytes = estimateJsonBytes(serialized);
    const blockNames = Object.keys(serialized.blocks);
    const botRows = (serialized.blocks.chatNota?.botRows || 0) + (serialized.blocks.chat?.botRows || 0);
    const humanRows = Object.values(serialized.blocks).reduce((acc, blk) => acc + (blk.rows || 0), 0);
    monthEstimates.push({
      ym,
      bytes,
      kb: +(bytes / 1024).toFixed(1),
      overLimit: bytes > MAX_DOC_BYTES,
      blocks: blockNames,
      botRows,
      humanRows,
      ticketsCount: payload.ticketsMap.get(ym)?.items?.length || 0
    });
  }
  payload.monthEstimates = monthEstimates;
  return monthEstimates;
}

// Restaura um agente que seria removido da Base ao publicar uma aba AGENTES BASE
export function restoreRemovedAgentInPayload(payload, agentName) {
  const list = payload?.summary?.removedAgentsFromBase || [];
  const targetN = norm(agentName);
  const item = list.find(a => norm(a.nome) === targetN);
  if (!item || item.restored) return false;

  const cfgUpd = payload.summary.configUpdates;
  if (!Array.isArray(cfgUpd.agentsBase)) cfgUpd.agentsBase = [];
  if (!cfgUpd.aliases || typeof cfgUpd.aliases !== 'object') cfgUpd.aliases = {};

  if (!cfgUpd.agentsBase.some(a => norm(a.nome) === targetN)) {
    cfgUpd.agentsBase.push({ nome: item.nome, lider: item.lider || '', funcao: item.funcao || '' });
    cfgUpd.agentsBase.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }
  cfgUpd.aliases[targetN] = item.nome;
  (item.aliases || []).forEach(al => {
    const nal = norm(al);
    if (nal && nal !== 'bot service account') cfgUpd.aliases[nal] = item.nome;
  });

  item.restored = true;
  const agSheet = payload.summary.sheets.find(s => s.type === 'agentesBase');
  if (agSheet) agSheet.validHumanRows = cfgUpd.agentsBase.length;
  return true;
}

// Restaura uma linha ignorada/excluída durante o upload diretamente no payload pendente (antes de publicar)
export function restoreExcludedRowInPayload(payload, itemId, overrides = {}) {
  const items = payload?.summary?.excludedRows || [];
  const item = items.find(it => it.id === itemId);
  if (!item || item.restored) throw new Error('Linha não encontrada ou já restaurada.');

  const r = item.rawRow || [];
  const cm = item.colMap || {};
  const ctx = payload._resolverContext || { agentsBase: [], aliases: {} };
  const resolver = buildAliasResolver(ctx.agentsBase || [], ctx.aliases || {});

  if (item.type === 'agentesBase') {
    const nome = cleanText(overrides.agentName || item.rawAgent);
    const nNome = norm(nome);
    if (!nNome || nNome === 'bot service account') throw new Error('Informe um nome válido para restaurar o agente.');
    const funcao = cleanText(overrides.funcao || r[cm.iFuncao] || 'HELPDESK');
    const lider = cleanText(overrides.leader ?? r[cm.iLider] ?? '');
    const cfgUpd = payload.summary.configUpdates;
    if (!Array.isArray(cfgUpd.agentsBase)) cfgUpd.agentsBase = [...(ctx.agentsBase || [])];
    if (!cfgUpd.aliases) cfgUpd.aliases = { ...(ctx.aliases || {}) };
    if (!cfgUpd.agentsBase.some(a => norm(a.nome) === nNome)) {
      cfgUpd.agentsBase.push({ nome, lider: lider === '-' ? '' : lider, funcao });
      cfgUpd.agentsBase.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    }
    cfgUpd.aliases[nNome] = nome;
    const rawAl = cleanText(r[cm.iAlias]);
    if (rawAl && norm(rawAl) !== 'bot service account') cfgUpd.aliases[norm(rawAl)] = nome;

    item.restored = true;
    item.restoredMeta = { agentName: nome, funcao };
    const st = payload.summary.sheets.find(s => s.type === 'agentesBase');
    if (st) {
      st.validHumanRows = cfgUpd.agentsBase.length;
      st.skippedRows = Math.max(0, (st.skippedRows || 0) - 1);
    }
    return item;
  }

  const isoInput = cleanText(overrides.iso || item.parsedIso);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoInput)) {
    throw new Error('Informe uma data válida (AAAA-MM-DD) para restaurar a linha.');
  }
  const ym = isoInput.slice(0, 7);

  const agentInput = cleanText(overrides.agentName || (item.rawAgent === '(vazio)' ? '' : item.rawAgent));
  if (!agentInput || isBotName(agentInput)) {
    throw new Error('Informe um nome de agente humano válido para restaurar a linha.');
  }
  const resolved = resolver.resolve(agentInput, '', overrides.leader ?? item.rawLeader) || {
    nome: agentInput,
    lider: cleanText(overrides.leader ?? item.rawLeader),
    funcao: '',
    isBot: false,
    matched: false
  };

  const bucket = ensureMonth(payload.monthsMap, ym);

  if (item.type === 'chat') {
    if (!bucket.blocks.chat) bucket.blocks.chat = { days: {}, rows: 0, botRows: 0 };
    if (!bucket.blocks.chat.days[isoInput]) bucket.blocks.chat.days[isoInput] = { a: {}, h: {}, t: {}, bot: [0, 0, 0] };
    const dayObj = bucket.blocks.chat.days[isoInput];
    const tab = cleanText(r[cm.iTab]);
    const isTr = norm(tab) === 'transferencia' || norm(tab).includes('transfer');
    const ai = String(getOrAddAgent(bucket, resolved));
    if (!dayObj.a[ai]) dayObj.a[ai] = [0, 0, 0, 0, 0, 0, 0, 0];
    const rec = dayObj.a[ai];
    if (isTr) rec[1]++; else rec[0]++;
    const tmr = parseAnyMins(r[cm.iTmr]);
    const tma = parseAnyMins(r[cm.iTma]);
    if (tmr > 0) { rec[2] = +(rec[2] + tmr).toFixed(4); rec[3]++; }
    if (tma > 0) { rec[4] = +(rec[4] + tma).toFixed(4); rec[5]++; rec[7]++; if (tma <= 30) rec[6]++; }
    if (tab) {
      const ti = getOrAddDict(bucket, 'chatTabs', tab);
      if (ti >= 0) incNested(dayObj.t, ai, ti, 1);
    }
    bucket.blocks.chat.rows++;
  } else if (item.type === 'chatNota') {
    if (!bucket.blocks.chatNota) bucket.blocks.chatNota = { days: {}, rows: 0, botRows: 0, humanTotal: 0, botRated: 0, humanRated: 0 };
    if (!bucket.blocks.chatNota.days[isoInput]) bucket.blocks.chatNota.days[isoInput] = { a: {}, bot: [0, 0, 0, 0, 0, 0, 0, 0] };
    const dayObj = bucket.blocks.chatNota.days[isoInput];
    const score = overrides.score !== undefined && overrides.score !== '' ? parseScore1to5(overrides.score) : parseScore1to5(r[cm.iScore]);
    const ai = String(getOrAddAgent(bucket, resolved));
    if (!dayObj.a[ai]) dayObj.a[ai] = [0, 0, 0, 0, 0, 0, 0, 0];
    const rec = dayObj.a[ai];
    rec[7]++;
    bucket.blocks.chatNota.rows++;
    bucket.blocks.chatNota.humanTotal++;
    if (score !== null) {
      bucket.blocks.chatNota.humanRated++;
      rec[0] = +(rec[0] + score).toFixed(2);
      rec[1]++;
      const rd = Math.max(1, Math.min(5, Math.round(score)));
      rec[1 + rd]++;
      const tBucket = ensureTicketsMonth(payload.ticketsMap, ym);
      const ticketVal = cleanText(r[cm.iTicket]);
      const fb = cleanText(r[cm.iComent]) || cleanText(r[cm.iMotScore]);
      addTicketItem(tBucket, isoInput, resolved.nome, ticketVal, score, fb);
    }
  } else if (item.type === 'hubsoft') {
    if (!bucket.blocks.hubsoft) bucket.blocks.hubsoft = { days: {}, rows: 0 };
    if (!bucket.blocks.hubsoft.days[isoInput]) bucket.blocks.hubsoft.days[isoInput] = { a: {}, st: {}, tp: {}, mt: {}, cd: {} };
    const dayObj = bucket.blocks.hubsoft.days[isoInput];
    const ai = String(getOrAddAgent(bucket, resolved));
    if (!dayObj.a[ai]) dayObj.a[ai] = [0, 0, 0, 0];
    const rec = dayObj.a[ai];
    rec[0]++;
    const rawSt = cleanText(r[cm.iStatus]);
    const stBucket = classifyHubStatus(rawSt);
    if (stBucket === 'resolvido') rec[1]++;
    else if (stBucket === 'pendente') rec[2]++;
    else if (stBucket === 'aguardando') rec[3]++;
    if (rawSt) { const si = getOrAddDict(bucket, 'hubStatus', rawSt); if (si >= 0) incNested(dayObj.st, ai, si, 1); }
    const tp = cleanText(r[cm.iTipo]); if (tp) { const ti = getOrAddDict(bucket, 'hubTipo', tp); if (ti >= 0) incNested(dayObj.tp, ai, ti, 1); }
    const mt = cleanText(r[cm.iMotivo]); if (mt) { const mi = getOrAddDict(bucket, 'hubMotivo', mt); if (mi >= 0) incNested(dayObj.mt, ai, mi, 1); }
    const cd = cleanText(r[cm.iCidade]); if (cd) { const ci = getOrAddDict(bucket, 'hubCidade', cd); if (ci >= 0) incNested(dayObj.cd, ai, ci, 1); }
    bucket.blocks.hubsoft.rows++;
  } else if (item.type === 'ligRecebida') {
    const qty = parseAnyNum(overrides.qty !== undefined && overrides.qty !== '' ? overrides.qty : r[cm.iQty]) ?? 1;
    if (qty <= 0) throw new Error('Informe uma quantidade maior que 0.');
    const tTot = parseAnyMins(r[cm.iTa]) || 0;
    const tEsp = parseAnyMins(r[cm.iTe]) || 0;
    if (!bucket.blocks.ligRecebida) bucket.blocks.ligRecebida = { days: {}, rows: 0 };
    if (!bucket.blocks.ligRecebida.days[isoInput]) bucket.blocks.ligRecebida.days[isoInput] = { a: {} };
    const dayObj = bucket.blocks.ligRecebida.days[isoInput];
    const ai = String(getOrAddAgent(bucket, resolved));
    if (!dayObj.a[ai]) dayObj.a[ai] = [0, 0, 0];
    dayObj.a[ai][0] += qty;
    dayObj.a[ai][1] = +(dayObj.a[ai][1] + tTot).toFixed(4);
    dayObj.a[ai][2] = +(dayObj.a[ai][2] + tEsp).toFixed(4);
    bucket.blocks.ligRecebida.rows++;
  } else if (item.type === 'ligEfetuada') {
    const qty = parseAnyNum(overrides.qty !== undefined && overrides.qty !== '' ? overrides.qty : r[cm.iQty]) ?? 1;
    if (qty <= 0) throw new Error('Informe uma quantidade maior que 0.');
    if (!bucket.blocks.ligEfetuada) bucket.blocks.ligEfetuada = { days: {}, rows: 0 };
    if (!bucket.blocks.ligEfetuada.days[isoInput]) bucket.blocks.ligEfetuada.days[isoInput] = { a: {} };
    const dayObj = bucket.blocks.ligEfetuada.days[isoInput];
    const ai = String(getOrAddAgent(bucket, resolved));
    dayObj.a[ai] = (dayObj.a[ai] || 0) + qty;
    bucket.blocks.ligEfetuada.rows++;
  } else if (item.type === 'ligTabulacao') {
    if (!bucket.blocks.ligTabulacao) bucket.blocks.ligTabulacao = { days: {}, rows: 0 };
    if (!bucket.blocks.ligTabulacao.days[isoInput]) bucket.blocks.ligTabulacao.days[isoInput] = { a: {}, t: {} };
    const dayObj = bucket.blocks.ligTabulacao.days[isoInput];
    const ai = String(getOrAddAgent(bucket, resolved));
    dayObj.a[ai] = (dayObj.a[ai] || 0) + 1;
    const lb = cleanText(r[cm.iTab]);
    if (lb && !/^\d{2}\/\d{2}\/\d{4}/.test(lb)) {
      const ti = getOrAddDict(bucket, 'ligTabs', lb);
      if (ti >= 0) incNested(dayObj.t, ai, ti, 1);
    }
    bucket.blocks.ligTabulacao.rows++;
  } else if (item.type === 'ligNota') {
    const score = parseScore1to5(overrides.score !== undefined && overrides.score !== '' ? overrides.score : r[cm.iNota]);
    if (score === null) throw new Error('Informe uma nota válida entre 1 e 5 para restaurar.');
    if (!bucket.blocks.ligNota) bucket.blocks.ligNota = { days: {}, rows: 0 };
    if (!bucket.blocks.ligNota.days[isoInput]) bucket.blocks.ligNota.days[isoInput] = { a: {} };
    const dayObj = bucket.blocks.ligNota.days[isoInput];
    const ai = String(getOrAddAgent(bucket, resolved));
    if (!dayObj.a[ai]) dayObj.a[ai] = [0, 0, 0, 0, 0, 0, 0];
    const rec = dayObj.a[ai];
    rec[0] = +(rec[0] + score).toFixed(2);
    rec[1]++;
    const rd = Math.max(1, Math.min(5, Math.round(score)));
    rec[1 + rd]++;
    bucket.blocks.ligNota.rows++;
  }

  item.restored = true;
  item.restoredMeta = { iso: isoInput, agentName: resolved.nome };

  const st = payload.summary.sheets.find(s => s.type === item.type);
  if (st) {
    st.validHumanRows = (st.validHumanRows || 0) + 1;
    if (!item.reason.includes('BOT SERVICE ACCOUNT')) {
      st.skippedRows = Math.max(0, (st.skippedRows || 0) - 1);
    }
    if (!st.minDate || isoInput < st.minDate) st.minDate = isoInput;
    if (!st.maxDate || isoInput > st.maxDate) st.maxDate = isoInput;
  }

  recomputePayloadEstimates(payload);
  return item;
}

// Parseia um Workbook SheetJS (ou lista de { sheetName, rows }) de forma assíncrona com callback de progresso
export async function parseWorkbookToBiPayload(sheetsInput, existingConfig = null, onProgress = null) {
  const yieldUI = () => new Promise(r => setTimeout(r, 0));

  // Passo 1: classifica todas as abas
  const classified = [];
  for (const item of sheetsInput) {
    const rows = item.rows || [];
    if (!rows.length) continue;
    const type = item.forcedType || detectSheetType(item.sheetName, rows[0]);
    if (type) classified.push({ type, sheetName: item.sheetName, rows });
  }

  const excludedBag = { items: [], overflow: 0 };
  const summary = {
    sheets: [],
    ignoredSheets: sheetsInput
      .filter(s => !classified.some(c => c.sheetName === s.sheetName))
      .map(s => s.sheetName),
    excludedRows: excludedBag.items,
    excludedOverflow: 0,
    removedAgentsFromBase: [],
    configUpdates: {
      agentsBase: null,
      aliases: null,
      fotosAgentes: null,
      historicoPodio: null
    }
  };

  // Passo 2: lê abas de configuração primeiro (AGENTES BASE precisa vir antes para resolver aliases!)
  let mergedAgentsBase = existingConfig?.agentsBase || [];
  let mergedAliases = { ...(existingConfig?.aliases || {}) };

  for (const sh of classified) {
    if (sh.type === 'agentesBase') {
      if (onProgress) onProgress(`Lendo ${sh.sheetName} (aliases e agentes)...`);
      await yieldUI();
      const parsed = parseAgentesBaseRows(sh.rows);

      // Detecta agentes existentes no Firebase que NÃO estão na nova planilha AGENTES BASE
      const incomingSet = new Set(parsed.agentsBase.map(a => norm(a.nome)));
      const prevAgents = Array.isArray(existingConfig?.agentsBase) ? existingConfig.agentsBase : [];
      const prevAliasesMap = existingConfig?.aliases || {};
      prevAgents.forEach(prev => {
        const pn = norm(prev.nome);
        if (pn && !incomingSet.has(pn)) {
          const agAliases = Object.entries(prevAliasesMap)
            .filter(([k, v]) => norm(v) === pn && norm(k) !== pn)
            .map(([k]) => k);
          summary.removedAgentsFromBase.push({
            nome: prev.nome,
            lider: prev.lider || '',
            funcao: prev.funcao || '',
            aliases: agAliases,
            restored: false
          });
        }
      });

      parsed.excludedRows.forEach(it => {
        if (excludedBag.items.length < MAX_EXCLUDED_ITEMS) excludedBag.items.push(it);
        else excludedBag.overflow++;
      });

      summary.configUpdates.agentsBase = parsed.agentsBase;
      summary.configUpdates.aliases = parsed.aliases;
      mergedAgentsBase = parsed.agentsBase;
      mergedAliases = { ...mergedAliases, ...parsed.aliases };
      summary.sheets.push({
        type: 'agentesBase',
        label: 'AGENTES BASE',
        totalRows: Math.max(0, sh.rows.length - 1),
        validHumanRows: parsed.agentsBase.length,
        botRows: 0,
        skippedRows: parsed.excludedRows.length,
        minDate: '',
        maxDate: '',
        months: [],
        unmappedAgents: []
      });
    } else if (sh.type === 'fotosAgentes') {
      if (onProgress) onProgress(`Lendo ${sh.sheetName}...`);
      await yieldUI();
      const fotos = parseFotosAgentesRows(sh.rows);
      summary.configUpdates.fotosAgentes = fotos;
      summary.sheets.push({
        type: 'fotosAgentes',
        label: 'FOTOS AGENTES',
        totalRows: Math.max(0, sh.rows.length - 1),
        validHumanRows: fotos.length,
        botRows: 0,
        skippedRows: 0,
        minDate: '',
        maxDate: '',
        months: [],
        unmappedAgents: []
      });
    } else if (sh.type === 'historicoPodio') {
      if (onProgress) onProgress(`Lendo ${sh.sheetName}...`);
      await yieldUI();
      const podio = parseHistoricoPodioRows(sh.rows);
      summary.configUpdates.historicoPodio = podio;
      summary.sheets.push({
        type: 'historicoPodio',
        label: 'HISTORICO PODIO',
        totalRows: Math.max(0, sh.rows.length - 1),
        validHumanRows: podio.length,
        botRows: 0,
        skippedRows: 0,
        minDate: '',
        maxDate: '',
        months: [],
        unmappedAgents: []
      });
    }
  }

  const resolver = buildAliasResolver(mergedAgentsBase, mergedAliases);
  const monthsMap = new Map();
  const ticketsMap = new Map();

  // Passo 3: processa abas operacionais
  const opSheets = classified.filter(s => !['agentesBase', 'fotosAgentes', 'historicoPodio'].includes(s.type));
  for (let i = 0; i < opSheets.length; i++) {
    const sh = opSheets[i];
    if (onProgress) onProgress(`Processando ${sh.sheetName} (${(sh.rows.length - 1).toLocaleString('pt-BR')} linhas)...`, (i + 1) / Math.max(opSheets.length, 1));
    await yieldUI();
    parseOperationalSheet(sh.type, sh.rows, resolver, monthsMap, ticketsMap, summary, excludedBag);
  }

  summary.excludedOverflow = excludedBag.overflow;

  const payload = {
    monthsMap,
    ticketsMap,
    summary,
    monthEstimates: [],
    _resolverContext: { agentsBase: mergedAgentsBase, aliases: mergedAliases }
  };
  recomputePayloadEstimates(payload);
  return payload;
}

// ---------- Mesclagem Segura entre Buckets (Modo Mesclar vs Substituir Bloco) ----------

function mergeDayDictMap(targetDay, sourceDay, prop, srcDictArr, targetBucket, targetDictKey, srcAgents, remapAgent) {
  if (!sourceDay?.[prop]) return;
  if (!targetDay[prop]) targetDay[prop] = {};
  Object.entries(sourceDay[prop]).forEach(([srcAi, valMap]) => {
    const newAi = remapAgent(Number(srcAi), srcAgents);
    if (newAi < 0) return;
    Object.entries(valMap || {}).forEach(([srcDictIdx, count]) => {
      const label = srcDictArr[Number(srcDictIdx)];
      if (!label) return;
      const newDi = getOrAddDict(targetBucket, targetDictKey, label);
      if (newDi >= 0) incNested(targetDay[prop], newAi, newDi, count);
    });
  });
}

function mergeBuckets(existingDoc, incomingBucket, mode = 'merge', replaceBlockKeys = null) {
  const target = hydrateBucketFromFirestore(existingDoc, incomingBucket.ym);
  const srcDict = incomingBucket.dict;
  const srcAgents = srcDict.agents || [];
  const srcAgentMeta = srcDict.agentMeta || [];

  const remapAgent = (srcAi) => {
    const name = srcAgents[srcAi];
    if (!name) return -1;
    const meta = srcAgentMeta[srcAi] || ['', ''];
    return getOrAddAgent(target, { nome: name, lider: meta[0], funcao: meta[1] });
  };

  // Se modo = replace_block, zera os blocos solicitados (ou os blocos presentes no incomingBucket)
  if (mode === 'replace_block') {
    const toClear = Array.isArray(replaceBlockKeys) && replaceBlockKeys.length
      ? replaceBlockKeys
      : Object.keys(incomingBucket.blocks).filter(k => incomingBucket.blocks[k]);
    toClear.forEach(bk => { target.blocks[bk] = null; });
  }

  Object.entries(incomingBucket.blocks).forEach(([bk, incBlock]) => {
    if (!incBlock || !incBlock.days) return;
    if (!target.blocks[bk]) {
      target.blocks[bk] = bk === 'chat'
        ? { days: {}, rows: 0, botRows: 0 }
        : bk === 'chatNota'
          ? { days: {}, rows: 0, botRows: 0, humanTotal: 0, botRated: 0, humanRated: 0 }
          : { days: {}, rows: 0 };
    }
    const tgtBlock = target.blocks[bk];

    // Para cada dia presente no arquivo importado, substitui o dia inteiro naquele bloco (idempotente ao reimportar o mesmo dia!)
    Object.entries(incBlock.days).forEach(([iso, srcDay]) => {
      if (bk === 'chat') {
        const nd = { a: {}, h: {}, t: {}, bot: [...(srcDay.bot || [0, 0, 0])] };
        Object.entries(srcDay.a || {}).forEach(([sai, arr]) => {
          const nai = String(remapAgent(Number(sai)));
          if (nai !== '-1') nd.a[nai] = [...arr];
        });
        Object.entries(srcDay.h || {}).forEach(([sai, arr]) => {
          const nai = String(remapAgent(Number(sai)));
          if (nai !== '-1') nd.h[nai] = [...arr];
        });
        mergeDayDictMap(nd, srcDay, 't', srcDict.chatTabs || [], target, 'chatTabs', srcAgents, remapAgent);
        tgtBlock.days[iso] = nd;
      } else if (bk === 'chatNota') {
        const nd = { a: {}, bot: [...(srcDay.bot || [0, 0, 0, 0, 0, 0, 0, 0])] };
        Object.entries(srcDay.a || {}).forEach(([sai, arr]) => {
          const nai = String(remapAgent(Number(sai)));
          if (nai !== '-1') nd.a[nai] = [...arr];
        });
        tgtBlock.days[iso] = nd;
      } else if (bk === 'hubsoft') {
        const nd = { a: {}, st: {}, tp: {}, mt: {}, cd: {} };
        Object.entries(srcDay.a || {}).forEach(([sai, arr]) => {
          const nai = String(remapAgent(Number(sai)));
          if (nai !== '-1') nd.a[nai] = [...arr];
        });
        mergeDayDictMap(nd, srcDay, 'st', srcDict.hubStatus || [], target, 'hubStatus', srcAgents, remapAgent);
        mergeDayDictMap(nd, srcDay, 'tp', srcDict.hubTipo || [], target, 'hubTipo', srcAgents, remapAgent);
        mergeDayDictMap(nd, srcDay, 'mt', srcDict.hubMotivo || [], target, 'hubMotivo', srcAgents, remapAgent);
        mergeDayDictMap(nd, srcDay, 'cd', srcDict.hubCidade || [], target, 'hubCidade', srcAgents, remapAgent);
        tgtBlock.days[iso] = nd;
      } else if (bk === 'ligRecebida') {
        const nd = { a: {} };
        Object.entries(srcDay.a || {}).forEach(([sai, arr]) => {
          const nai = String(remapAgent(Number(sai)));
          if (nai !== '-1') nd.a[nai] = [...arr];
        });
        tgtBlock.days[iso] = nd;
      } else if (bk === 'ligEfetuada') {
        const nd = { a: {} };
        Object.entries(srcDay.a || {}).forEach(([sai, qty]) => {
          const nai = String(remapAgent(Number(sai)));
          if (nai !== '-1') nd.a[nai] = qty;
        });
        tgtBlock.days[iso] = nd;
      } else if (bk === 'ligNota') {
        const nd = { a: {} };
        Object.entries(srcDay.a || {}).forEach(([sai, arr]) => {
          const nai = String(remapAgent(Number(sai)));
          if (nai !== '-1') nd.a[nai] = [...arr];
        });
        tgtBlock.days[iso] = nd;
      } else if (bk === 'ligTabulacao') {
        const nd = { a: {}, t: {} };
        Object.entries(srcDay.a || {}).forEach(([sai, qty]) => {
          const nai = String(remapAgent(Number(sai)));
          if (nai !== '-1') nd.a[nai] = qty;
        });
        mergeDayDictMap(nd, srcDay, 't', srcDict.ligTabs || [], target, 'ligTabs', srcAgents, remapAgent);
        tgtBlock.days[iso] = nd;
      }
    });

    // Recalcula contadores agregados do bloco
    let rows = 0;
    let botRows = 0;
    let humanTotal = 0;
    let botRated = 0;
    let humanRated = 0;
    Object.values(tgtBlock.days).forEach(d => {
      if (bk === 'chat') {
        botRows += d.bot?.[0] || 0;
        Object.values(d.a || {}).forEach(arr => { rows += (arr[0] || 0) + (arr[1] || 0); });
      } else if (bk === 'chatNota') {
        botRows += d.bot?.[0] || 0;
        botRated += d.bot?.[1] || 0;
        Object.values(d.a || {}).forEach(arr => {
          rows += arr[7] || arr[1] || 0;
          humanTotal += arr[7] || arr[1] || 0;
          humanRated += arr[1] || 0;
        });
      } else if (bk === 'hubsoft') {
        Object.values(d.a || {}).forEach(arr => { rows += arr[0] || 0; });
      } else if (bk === 'ligRecebida') {
        Object.values(d.a || {}).forEach(arr => { rows += arr[0] || 0; });
      } else if (bk === 'ligEfetuada' || bk === 'ligTabulacao') {
        Object.values(d.a || {}).forEach(q => { rows += Number(q) || 0; });
      } else if (bk === 'ligNota') {
        Object.values(d.a || {}).forEach(arr => { rows += arr[1] || 0; });
      }
    });
    tgtBlock.rows = rows;
    if (bk === 'chat' || bk === 'chatNota') tgtBlock.botRows = botRows;
    if (bk === 'chatNota') {
      tgtBlock.humanTotal = humanTotal;
      tgtBlock.botRated = botRated;
      tgtBlock.humanRated = humanRated;
    }
  });

  return target;
}

// ---------- Leitura do Firestore (com cache em memória) ----------

function unpackConfigDoc(raw) {
  if (!raw) return null;
  if (typeof raw.payloadJson === 'string') {
    try {
      const p = JSON.parse(raw.payloadJson);
      return {
        agentsBase: p.agentsBase || [],
        aliases: p.aliases || {},
        fotosAgentes: p.fotosAgentes || [],
        historicoPodio: p.historicoPodio || [],
        updatedAt: raw.updatedAt || '',
        updatedBy: raw.updatedBy || '',
        updatedByEmail: raw.updatedByEmail || ''
      };
    } catch { return null; }
  }
  return raw;
}

function packConfigDoc(cfg) {
  return {
    v: 2,
    agentsCount: (cfg.agentsBase || []).length,
    aliasesCount: Object.keys(cfg.aliases || {}).length,
    updatedAt: cfg.updatedAt || new Date().toISOString(),
    updatedBy: cfg.updatedBy || '',
    updatedByEmail: cfg.updatedByEmail || '',
    payloadJson: JSON.stringify({
      agentsBase: cfg.agentsBase || [],
      aliases: cfg.aliases || {},
      fotosAgentes: cfg.fotosAgentes || [],
      historicoPodio: cfg.historicoPodio || []
    })
  };
}

function unpackManifestDoc(raw) {
  if (!raw) return { months: {} };
  if (typeof raw.payloadJson === 'string') {
    try {
      const p = JSON.parse(raw.payloadJson);
      return {
        months: p.months || {},
        updatedAt: raw.updatedAt || '',
        updatedBy: raw.updatedBy || ''
      };
    } catch { return { months: {} }; }
  }
  return { months: raw.months || {}, updatedAt: raw.updatedAt || '', updatedBy: raw.updatedBy || '' };
}

function packManifestDoc(manifest) {
  const months = manifest.months || {};
  return {
    v: 2,
    monthsCount: Object.keys(months).length,
    updatedAt: manifest.updatedAt || new Date().toISOString(),
    updatedBy: manifest.updatedBy || '',
    payloadJson: JSON.stringify({ months })
  };
}

function unpackTicketsHead(head) {
  if (!head) return { agents: [], items: [], parts: 1 };
  if (typeof head.payloadJson === 'string') {
    try {
      const p = JSON.parse(head.payloadJson);
      return {
        agents: p.agents || [],
        items: p.items || [],
        parts: Number(head.parts || 1)
      };
    } catch { return { agents: [], items: [], parts: 1 }; }
  }
  return {
    agents: head.agents || [],
    items: head.items || [],
    parts: Number(head.parts || 1)
  };
}

function unpackTicketsPart(partData) {
  if (!partData) return [];
  if (typeof partData.payloadJson === 'string') {
    try {
      const p = JSON.parse(partData.payloadJson);
      return p.items || [];
    } catch { return []; }
  }
  return partData.items || [];
}

// Helper cache-first (stale-while-revalidate): lê do IndexedDB em ~10ms e atualiza silenciosamente em segundo plano
async function getDocCacheFirst(ref, { force = false, key = '', isUsableCache = null, onFresh = null } = {}) {
  const dbSnapshot = biDb;
  const now = Date.now();
  if (force) {
    try {
      const fresh = await getDocFromServer(ref);
      if (key) bgRefreshAt.set(key, now);
      return fresh;
    } catch {
      const fallback = await getDoc(ref);
      if (key) bgRefreshAt.set(key, now);
      return fallback;
    }
  }

  try {
    const cachedSnap = await getDocFromCache(ref);
    if (cachedSnap.exists() && (!isUsableCache || isUsableCache(cachedSnap))) {
      const lastRefresh = key ? (bgRefreshAt.get(key) || 0) : 0;
      if (!key || (now - lastRefresh) >= BG_REFRESH_COOLDOWN_MS) {
        if (key) bgRefreshAt.set(key, now);
        setTimeout(() => {
          if (biDb !== dbSnapshot) return;
          getDocFromServer(ref).then((freshSnap) => {
            if (biDb !== dbSnapshot) return;
            if (typeof onFresh === 'function') onFresh(freshSnap);
          }).catch(() => { /* offline ou rede lenta: segue com cache local */ });
        }, 0);
      }
      return cachedSnap;
    }
  } catch {
    // Cache miss no IndexedDB: busca normalmente do servidor (e popula o IndexedDB automaticamente)
  }

  const snap = await getDoc(ref);
  if (key) bgRefreshAt.set(key, Date.now());
  return snap;
}

export async function getBiConfig(force = false) {
  if (!biDb) return null;
  if (configCache && !force) return configCache;
  if (!force && configInflight) return configInflight;
  const run = (async () => {
    try {
      const ref = doc(biDb, BI_COLLECTIONS.config, 'base');
      const snap = await getDocCacheFirst(ref, {
        force,
        key: 'cfg:base',
        isUsableCache: (s) => {
          const u = unpackConfigDoc(s.data());
          return Boolean(u && ((u.agentsBase?.length || 0) > 0 || (u.fotosAgentes?.length || 0) > 0 || (u.historicoPodio?.length || 0) > 0));
        },
        onFresh: (freshSnap) => {
          configCache = freshSnap.exists() ? unpackConfigDoc(freshSnap.data()) : null;
        }
      });
      configCache = snap.exists() ? unpackConfigDoc(snap.data()) : null;
      lastBiError = '';
      return configCache;
    } catch (err) {
      lastBiError = err?.code || err?.message || 'error';
      console.warn('[BI-Firebase] Erro ao ler bi_config/base:', err?.message || err);
      return null;
    }
  })();
  configInflight = run;
  try { return await run; } finally { if (configInflight === run) configInflight = null; }
}

export async function getBiManifest(force = false) {
  if (!biDb) return null;
  if (manifestCache && !force) return manifestCache;
  if (!force && manifestInflight) return manifestInflight;
  const run = (async () => {
    try {
      const ref = doc(biDb, BI_COLLECTIONS.config, 'manifest');
      const snap = await getDocCacheFirst(ref, {
        force,
        key: 'cfg:manifest',
        isUsableCache: (s) => {
          const u = unpackManifestDoc(s.data());
          return Boolean(u && u.months && Object.keys(u.months).length > 0);
        },
        onFresh: (freshSnap) => {
          const prev = manifestCache;
          const next = freshSnap.exists() ? unpackManifestDoc(freshSnap.data()) : { months: {} };
          manifestCache = next;
          // Se algum mês foi atualizado no servidor, invalida o cache em RAM desse mês para a próxima leitura pegar o novo
          if (prev?.months && next?.months) {
            Object.entries(next.months).forEach(([ym, info]) => {
              if (prev.months[ym]?.updatedAt !== info?.updatedAt) {
                monthDocCache.delete(ym);
                ticketsCache.delete(ym);
              }
            });
          }
        }
      });
      manifestCache = snap.exists() ? unpackManifestDoc(snap.data()) : { months: {} };
      lastBiError = '';
      return manifestCache;
    } catch (err) {
      lastBiError = err?.code || err?.message || 'error';
      console.warn('[BI-Firebase] Erro ao ler bi_config/manifest:', err?.message || err);
      return null;
    }
  })();
  manifestInflight = run;
  try { return await run; } finally { if (manifestInflight === run) manifestInflight = null; }
}

export async function getBiMonthDoc(ym, force = false, expectedUpdatedAt = '') {
  if (!biDb || !ym) return null;
  if (monthDocCache.has(ym) && !force) {
    const cached = monthDocCache.get(ym);
    if (!expectedUpdatedAt || !cached || cached.updatedAt === expectedUpdatedAt) {
      return cached;
    }
  }
  if (!force && monthDocInflight.has(ym)) return monthDocInflight.get(ym);
  const run = (async () => {
    try {
      const ref = doc(biDb, BI_COLLECTIONS.mensal, ym);
      const snap = await getDocCacheFirst(ref, {
        force,
        key: `mensal:${ym}`,
        isUsableCache: (s) => {
          const raw = s.data();
          if (!raw) return false;
          if (expectedUpdatedAt && raw.updatedAt !== expectedUpdatedAt) return false;
          return true;
        },
        onFresh: (freshSnap) => {
          const freshData = freshSnap.exists() ? normalizeLoadedMonthDoc(freshSnap.data()) : null;
          monthDocCache.set(ym, freshData);
        }
      });
      const data = snap.exists() ? normalizeLoadedMonthDoc(snap.data()) : null;
      monthDocCache.set(ym, data);
      return data;
    } catch (err) {
      lastBiError = err?.code || err?.message || 'error';
      console.warn(`[BI-Firebase] Erro ao ler bi_mensal/${ym}:`, err?.message || err);
      return null;
    }
  })();
  monthDocInflight.set(ym, run);
  try { return await run; } finally { if (monthDocInflight.get(ym) === run) monthDocInflight.delete(ym); }
}

// Helper: verifica se o manifesto em cache pode estar atrasado em relação ao período consultado
function manifestNeedsFreshCheck(manifest, months, endISO, checkTickets = false) {
  if (!manifest || !manifest.months) return true;
  for (const ym of months) {
    const mInfo = manifest.months[ym];
    if (!mInfo) return true;
    const monthEndLimit = endISO.startsWith(ym) ? endISO : `${ym}-31`;
    if (checkTickets) {
      const maxD = mInfo.ticketsMaxDate || mInfo.blocks?.chatNota?.maxDate || '';
      if (!maxD || maxD < monthEndLimit) return true;
    } else {
      const blockMaxes = Object.values(mInfo.blocks || {}).map(b => b?.maxDate || '').filter(Boolean);
      const bestMax = blockMaxes.sort().pop() || '';
      if (!bestMax || bestMax < monthEndLimit) return true;
    }
  }
  return false;
}

// Carrega todos os meses disponíveis no Firebase dentro do intervalo (mesmo que parciais ou faltando algum mês)
export async function loadBiDocsPartial(startISO, endISO, force = false) {
  const months = getMonthsInRange(startISO, endISO);
  if (!biDb || !months.length) {
    return { docs: [], presentMonths: [], missingMonths: months, manifest: null };
  }

  let manifest = await getBiManifest(force);
  if (!force && manifestNeedsFreshCheck(manifest, months, endISO, false)) {
    const freshManifest = await getBiManifest(true).catch(() => null);
    if (freshManifest && freshManifest.months) manifest = freshManifest;
  }
  if (!manifest || !manifest.months) {
    return { docs: [], presentMonths: [], missingMonths: months, manifest: null };
  }

  const presentMonths = [];
  const missingMonths = [];
  months.forEach(ym => {
    const mInfo = manifest.months[ym];
    if (mInfo && mInfo.blocks && Object.keys(mInfo.blocks).length > 0) {
      presentMonths.push(ym);
    } else {
      missingMonths.push(ym);
    }
  });

  if (!presentMonths.length) {
    return { docs: [], presentMonths: [], missingMonths: months, manifest };
  }

  const docs = (await Promise.all(
    presentMonths.map(ym => getBiMonthDoc(ym, force, manifest.months[ym]?.updatedAt || ''))
  )).filter(Boolean);

  return { docs, presentMonths, missingMonths, manifest };
}

// Verifica se TODOS os meses do intervalo possuem os blocos necessários no Firebase
export async function loadBiDocsForRange(startISO, endISO, requiredBlocks = [], force = false) {
  if (!biDb) return { available: false, docs: [], missingMonths: [] };
  const months = getMonthsInRange(startISO, endISO);
  if (!months.length) return { available: false, docs: [], missingMonths: [] };

  let manifest = await getBiManifest(force);
  if (!force && manifestNeedsFreshCheck(manifest, months, endISO, false)) {
    const freshManifest = await getBiManifest(true).catch(() => null);
    if (freshManifest && freshManifest.months) manifest = freshManifest;
  }
  if (!manifest || !manifest.months) return { available: false, docs: [], missingMonths: months };

  const missingMonths = [];
  for (const ym of months) {
    const mInfo = manifest.months[ym];
    if (!mInfo || !mInfo.blocks) {
      missingMonths.push(ym);
      continue;
    }
    const hasAllRequired = requiredBlocks.length === 0
      ? Object.keys(mInfo.blocks).length > 0
      : requiredBlocks.every(bk => Boolean(mInfo.blocks[bk]));
    if (!hasAllRequired) missingMonths.push(ym);
  }

  if (missingMonths.length > 0) {
    return { available: false, docs: [], missingMonths };
  }

  const docs = (await Promise.all(
    months.map(ym => getBiMonthDoc(ym, force, manifest.months[ym]?.updatedAt || ''))
  )).filter(Boolean);
  if (docs.length !== months.length) {
    return { available: false, docs: [], missingMonths: months };
  }
  return { available: true, docs, months, manifest };
}

async function fetchMonthTicketsFromFirestore(ym, expectedUpdatedAt, force = false) {
  if (!force && ticketsCache.has(ym)) {
    const cached = ticketsCache.get(ym);
    if (cached && (!expectedUpdatedAt || (cached.updatedAt && cached.updatedAt === expectedUpdatedAt))) {
      return cached.records;
    }
  }
  const headRef = doc(biDb, BI_COLLECTIONS.tickets, ym);
  const snap = await getDocCacheFirst(headRef, {
    force,
    key: `tickets:${ym}`,
    isUsableCache: (s) => {
      const raw = s.data();
      if (!raw) return false;
      if (expectedUpdatedAt && raw.updatedAt !== expectedUpdatedAt) return false;
      return true;
    },
    onFresh: () => {
      ticketsCache.delete(ym);
    }
  });
  if (!snap.exists()) return null;
  const headData = snap.data() || {};
  const headUpdatedAt = headData.updatedAt || expectedUpdatedAt || '';
  const { agents, items: rawItems, parts } = unpackTicketsHead(headData);
  if (parts > 1) {
    const extraSnaps = await Promise.all(
      Array.from({ length: parts - 1 }, (_, i) =>
        getDocCacheFirst(doc(biDb, BI_COLLECTIONS.tickets, `${ym}_p${i + 2}`), {
          force,
          key: `tickets:${ym}_p${i + 2}`,
          isUsableCache: (s) => {
            const raw = s.data();
            if (!raw) return false;
            if (headUpdatedAt && raw.updatedAt !== headUpdatedAt) return false;
            return true;
          }
        })
      )
    );
    extraSnaps.forEach(ps => {
      if (ps.exists()) rawItems.push(...unpackTicketsPart(ps.data()));
    });
  }
  const monthRecs = rawItems.map(it => {
    const isArr = Array.isArray(it);
    const iso = isArr ? it[0] : it.d;
    const ai = isArr ? it[1] : it.a;
    return {
      iso,
      dataBR: dayBR(iso),
      agente: agents[ai] || '',
      ticket: (isArr ? it[2] : it.t) || '',
      nota: Number(isArr ? it[3] : it.n),
      comentario: (isArr ? it[4] : it.c) || ''
    };
  });
  ticketsCache.set(ym, { updatedAt: headUpdatedAt, records: monthRecs });
  return monthRecs;
}

export async function loadBiTicketsPartial(startISO, endISO, force = false) {
  const months = getMonthsInRange(startISO, endISO);
  if (!biDb || !months.length) {
    return { records: [], coveredDays: new Set(), presentMonths: [], missingMonths: months, monthRanges: {}, fbMaxDate: '' };
  }

  let manifest = await getBiManifest(force);
  if (!force && manifestNeedsFreshCheck(manifest, months, endISO, true)) {
    const freshManifest = await getBiManifest(true).catch(() => null);
    if (freshManifest && freshManifest.months) manifest = freshManifest;
  }
  if (!manifest || !manifest.months) {
    return { records: [], coveredDays: new Set(), presentMonths: [], missingMonths: months, monthRanges: {}, fbMaxDate: '' };
  }

  const records = [];
  const coveredDays = new Set();
  const presentMonths = [];
  const missingMonths = [];
  const monthRanges = {};
  let fbMaxDate = '';

  for (const ym of months) {
    const mInfo = manifest.months[ym];
    if (!mInfo?.blocks?.chatNota && !mInfo?.ticketsCount) {
      missingMonths.push(ym);
      continue;
    }
    const expectedTicketsUpdatedAt = mInfo.ticketsUpdatedAt || mInfo.updatedAt || '';
    const expectedMonthUpdatedAt = mInfo.updatedAt || '';
    const [monthRecs, monthDoc] = await Promise.all([
      fetchMonthTicketsFromFirestore(ym, expectedTicketsUpdatedAt, force).catch(() => null),
      getBiMonthDoc(ym, force, expectedMonthUpdatedAt).catch(() => null)
    ]);
    if (!monthRecs) {
      missingMonths.push(ym);
      continue;
    }
    presentMonths.push(ym);

    let minD = mInfo.ticketsMinDate || mInfo.blocks?.chatNota?.minDate || '';
    let maxD = mInfo.ticketsMaxDate || mInfo.blocks?.chatNota?.maxDate || '';

    monthRecs.forEach(r => {
      if (r.iso) {
        if (!minD || r.iso < minD) minD = r.iso;
        if (!maxD || r.iso > maxD) maxD = r.iso;
      }
      if (r.iso >= startISO && r.iso <= endISO) {
        records.push(r);
        coveredDays.add(r.iso);
      }
    });

    // Também registra os dias presentes no bloco chatNota do mês (mesmo que algum dia não teve nota)
    Object.keys(monthDoc?.blocks?.chatNota?.days || {}).forEach(iso => {
      if (!minD || iso < minD) minD = iso;
      if (!maxD || iso > maxD) maxD = iso;
      if (iso >= startISO && iso <= endISO) coveredDays.add(iso);
    });

    monthRanges[ym] = { minDate: minD, maxDate: maxD, ticketsCount: monthRecs.length };
    if (maxD && maxD > fbMaxDate) fbMaxDate = maxD;
  }

  records.sort((a, b) => b.iso.localeCompare(a.iso) || a.agente.localeCompare(b.agente, 'pt-BR'));
  return { records, coveredDays, presentMonths, missingMonths, monthRanges, fbMaxDate };
}

export async function loadBiTicketsForRange(startISO, endISO, force = false) {
  if (!biDb) return { available: false, records: [] };
  const months = getMonthsInRange(startISO, endISO);
  if (!months.length) return { available: false, records: [] };

  let manifest = await getBiManifest(force);
  if (!force && manifestNeedsFreshCheck(manifest, months, endISO, true)) {
    const freshManifest = await getBiManifest(true).catch(() => null);
    if (freshManifest && freshManifest.months) manifest = freshManifest;
  }
  if (!manifest || !manifest.months) return { available: false, records: [] };

  for (const ym of months) {
    if (!manifest.months[ym]?.blocks?.chatNota && !manifest.months[ym]?.ticketsCount) {
      return { available: false, records: [] };
    }
  }

  const records = [];
  for (const ym of months) {
    const mInfo = manifest.months[ym];
    const monthRecs = await fetchMonthTicketsFromFirestore(ym, mInfo?.ticketsUpdatedAt || mInfo?.updatedAt || '', force);
    if (!monthRecs) return { available: false, records: [] };
    monthRecs.forEach(r => {
      if (r.iso >= startISO && r.iso <= endISO) records.push(r);
    });
  }

  records.sort((a, b) => b.iso.localeCompare(a.iso) || a.agente.localeCompare(b.agente, 'pt-BR'));
  return { available: true, records };
}

// ---------- Publicação / Escrita no Firestore ----------

export async function publishBiPayloadToFirestore(payload, {
  mode = 'merge',
  replaceGroup = 'detected',
  actor = {},
  onProgress = null
} = {}) {
  if (!biDb) throw new Error('Firestore não inicializado.');

  const nowIso = new Date().toISOString();
  const actorLabel = actor.name || actor.email || 'Liderança';

  // 1) Atualiza bi_config/base se houve atualização de AGENTES BASE, FOTOS ou PODIO
  const cfgUpd = payload.summary.configUpdates;
  const hasCfgUpdate = Boolean(cfgUpd.agentsBase || cfgUpd.fotosAgentes || cfgUpd.historicoPodio);
  if (hasCfgUpdate) {
    if (onProgress) onProgress('Salvando configurações (Agentes, Fotos e Pódio)...');
    const currentCfg = (await getBiConfig(true)) || {};
    const nextCfg = {
      agentsBase: cfgUpd.agentsBase || currentCfg.agentsBase || [],
      aliases: cfgUpd.aliases ? { ...(currentCfg.aliases || {}), ...cfgUpd.aliases } : (currentCfg.aliases || {}),
      fotosAgentes: cfgUpd.fotosAgentes || currentCfg.fotosAgentes || [],
      historicoPodio: cfgUpd.historicoPodio || currentCfg.historicoPodio || [],
      updatedAt: nowIso,
      updatedBy: actorLabel,
      updatedByEmail: actor.email || ''
    };
    await setDoc(doc(biDb, BI_COLLECTIONS.config, 'base'), packConfigDoc(nextCfg));
    configCache = nextCfg;
  }

  // 2) Publica cada mês em bi_mensal/{ym} (formato v2 payloadJson -> <20 entradas de índice!)
  const manifest = (await getBiManifest(true)) || { months: {} };
  const nextMonthsManifest = { ...(manifest.months || {}) };
  const replaceBlockKeys = mode === 'replace_block' && replaceGroup !== 'detected'
    ? (BI_BLOCK_GROUPS[replaceGroup] || null)
    : null;

  const ymEntries = [...payload.monthsMap.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const writtenMonths = [];

  const saveManifestCheckpoint = async () => {
    const finalManifest = {
      months: nextMonthsManifest,
      updatedAt: nowIso,
      updatedBy: actorLabel
    };
    await setDoc(doc(biDb, BI_COLLECTIONS.config, 'manifest'), packManifestDoc(finalManifest));
    manifestCache = finalManifest;
  };

  try {
    for (let i = 0; i < ymEntries.length; i++) {
      const [ym, incomingBucket] = ymEntries[i];
      if (onProgress) onProgress(`Gravando mês ${ym} no Firebase (${i + 1}/${ymEntries.length})...`, 0.1 + 0.55 * ((i + 1) / Math.max(ymEntries.length, 1)));

      const existingDoc = await getBiMonthDoc(ym, true);
      const mergedBucket = mergeBuckets(existingDoc, incomingBucket, mode, replaceBlockKeys);
      const serialized = serializeMonthBucket(mergedBucket, { updatedAt: nowIso, updatedBy: actorLabel });
      const packedDoc = packMonthDocForFirestore(serialized);

      const sizeBytes = estimateJsonBytes(packedDoc);
      if (sizeBytes > 980000) {
        throw new Error(`O mês ${ym} ultrapassou o limite de 1 MB do Firestore (${(sizeBytes / 1024).toFixed(0)} KB). Divida a importação por bloco.`);
      }

      await setDoc(doc(biDb, BI_COLLECTIONS.mensal, ym), packedDoc);
      monthDocCache.set(ym, normalizeLoadedMonthDoc(packedDoc));

      const blkMeta = {};
      Object.entries(serialized.blocks).forEach(([bk, blk]) => {
        blkMeta[bk] = {
          rows: blk.rows || 0,
          botRows: blk.botRows || 0,
          minDate: blk.minDate || '',
          maxDate: blk.maxDate || '',
          daysCount: Object.keys(blk.days || {}).length
        };
      });

      const prevMonthMeta = nextMonthsManifest[ym] || {};
      nextMonthsManifest[ym] = {
        ym,
        blocks: blkMeta,
        kb: +(sizeBytes / 1024).toFixed(1),
        botTotal: (serialized.blocks.chatNota?.botRows || 0) + (serialized.blocks.chat?.botRows || 0),
        humanTotal: (serialized.blocks.chatNota?.humanTotal || serialized.blocks.chat?.rows || 0),
        ticketsCount: prevMonthMeta.ticketsCount || 0,
        ticketsMinDate: prevMonthMeta.ticketsMinDate || '',
        ticketsMaxDate: prevMonthMeta.ticketsMaxDate || '',
        ticketsUpdatedAt: prevMonthMeta.ticketsUpdatedAt || '',
        updatedAt: nowIso,
        updatedBy: actorLabel
      };
      writtenMonths.push({ ym, kb: +(sizeBytes / 1024).toFixed(1), blocks: Object.keys(blkMeta) });
    }

    // 3) Publica tickets avaliados (humanos) em bi_tickets/{ym} no formato v2 payloadJson (<20 entradas de índice!)
    const readTicketDocServerFirst = async (docId) => {
      const ref = doc(biDb, BI_COLLECTIONS.tickets, docId);
      try { return await getDocFromServer(ref); } catch { return await getDoc(ref).catch(() => null); }
    };

    const ticketEntries = [...payload.ticketsMap.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    for (let i = 0; i < ticketEntries.length; i++) {
      const [ym, tBucket] = ticketEntries[i];
      if (onProgress) onProgress(`Gravando tickets avaliados ${ym} (${i + 1}/${ticketEntries.length})...`, 0.65 + 0.30 * ((i + 1) / Math.max(ticketEntries.length, 1)));

      let finalItems = [];
      let finalAgents = [];
      const agentIdxMap = new Map();
      const getIdx = (name) => {
        if (agentIdxMap.has(name)) return agentIdxMap.get(name);
        const id = finalAgents.length;
        finalAgents.push(name);
        agentIdxMap.set(name, id);
        return id;
      };

      // No modo mesclar, preserva tickets existentes de outros dias do mesmo mês (lendo direto do servidor)
      if (mode === 'merge') {
        const prevSnap = await readTicketDocServerFirst(ym);
        if (prevSnap?.exists()) {
          const { agents: prevAgents, items: prevItems, parts: prevParts } = unpackTicketsHead(prevSnap.data());
          if (prevParts > 1) {
            const extras = await Promise.all(
              Array.from({ length: prevParts - 1 }, (_, k) => readTicketDocServerFirst(`${ym}_p${k + 2}`))
            );
            extras.forEach(s => { if (s?.exists()) prevItems.push(...unpackTicketsPart(s.data())); });
          }
          prevItems.forEach(it => {
            const isArr = Array.isArray(it);
            const iso = isArr ? it[0] : it.d;
            const ai = isArr ? it[1] : it.a;
            if (!tBucket.datesSet.has(iso)) {
              const agName = prevAgents[ai] || '';
              if (agName && !isLikelyDateOrNumber(agName)) {
                finalItems.push([
                  iso,
                  getIdx(agName),
                  (isArr ? it[2] : it.t) || '',
                  Number(isArr ? it[3] : it.n),
                  (isArr ? it[4] : it.c) || ''
                ]);
              }
            }
          });
        }
      }

      tBucket.items.forEach(it => {
        const isArr = Array.isArray(it);
        const ai = isArr ? it[1] : it.a;
        const agName = tBucket.agents[ai] || '';
        if (agName && !isLikelyDateOrNumber(agName)) {
          finalItems.push([
            isArr ? it[0] : it.d,
            getIdx(agName),
            (isArr ? it[2] : it.t) || '',
            Number(isArr ? it[3] : it.n),
            (isArr ? it[4] : it.c) || ''
          ]);
        }
      });

      // Ordena por data decrescente para que os dias mais recentes fiquem no documento principal (head)
      finalItems.sort((a, b) => String(b[0] || '').localeCompare(String(a[0] || '')));

      let ticketsMinDate = '';
      let ticketsMaxDate = '';
      finalItems.forEach(it => {
        const iso = it[0];
        if (!iso) return;
        if (!ticketsMinDate || iso < ticketsMinDate) ticketsMinDate = iso;
        if (!ticketsMaxDate || iso > ticketsMaxDate) ticketsMaxDate = iso;
      });

      // Divide em chunks respeitando TANTO o limite de itens quanto o limite de ~700 KB por doc do Firestore
      const chunks = [];
      let curChunk = [];
      let curBytes = 0;
      const MAX_CHUNK_BYTES = 700000;
      for (const it of finalItems) {
        const itemBytes = estimateJsonBytes(it) + 2;
        if (curChunk.length > 0 && (curChunk.length >= TICKET_CHUNK_TARGET || (curBytes + itemBytes) > MAX_CHUNK_BYTES)) {
          chunks.push(curChunk);
          curChunk = [];
          curBytes = 0;
        }
        curChunk.push(it);
        curBytes += itemBytes;
      }
      if (curChunk.length > 0) chunks.push(curChunk);

      const parts = Math.max(1, chunks.length);
      await setDoc(doc(biDb, BI_COLLECTIONS.tickets, ym), {
        ym,
        v: 2,
        parts,
        total: finalItems.length,
        minDate: ticketsMinDate,
        maxDate: ticketsMaxDate,
        updatedAt: nowIso,
        updatedBy: actorLabel,
        payloadJson: JSON.stringify({
          agents: finalAgents,
          items: chunks[0] || []
        })
      });
      for (let p = 1; p < parts; p++) {
        await setDoc(doc(biDb, BI_COLLECTIONS.tickets, `${ym}_p${p + 1}`), {
          ym,
          v: 2,
          part: p + 1,
          updatedAt: nowIso,
          payloadJson: JSON.stringify({ items: chunks[p] })
        });
      }

      if (nextMonthsManifest[ym]) {
        nextMonthsManifest[ym].ticketsCount = finalItems.length;
        nextMonthsManifest[ym].ticketsMinDate = ticketsMinDate;
        nextMonthsManifest[ym].ticketsMaxDate = ticketsMaxDate;
        nextMonthsManifest[ym].ticketsUpdatedAt = nowIso;
      }
      ticketsCache.delete(ym);
      bgRefreshAt.delete(`tickets:${ym}`);
    }

    // 4) Salva o manifesto atualizado
    if (onProgress) onProgress('Atualizando índice do Firebase BI...', 0.98);
    await saveManifestCheckpoint();
  } catch (err) {
    // Se já gravou algum mês antes da falha, persiste o manifesto parcial para não perder progresso
    if (writtenMonths.length > 0) {
      await saveManifestCheckpoint().catch(() => {});
    }
    throw err;
  }

  return { writtenMonths, hasCfgUpdate };
}

export async function deleteBiMonthOrBlock(ym, blockGroup = 'all', actor = {}) {
  if (!biDb || !ym) throw new Error('Parâmetros inválidos.');
  const nowIso = new Date().toISOString();
  const actorLabel = actor.name || actor.email || 'Liderança';
  const manifest = (await getBiManifest(true)) || { months: {} };
  const nextMonths = { ...(manifest.months || {}) };

  if (blockGroup === 'all') {
    await deleteDoc(doc(biDb, BI_COLLECTIONS.mensal, ym));
    await deleteDoc(doc(biDb, BI_COLLECTIONS.tickets, ym)).catch(() => {});
    delete nextMonths[ym];
    monthDocCache.delete(ym);
    ticketsCache.delete(ym);
  } else {
    const existing = await getBiMonthDoc(ym, true);
    if (!existing) return;
    const keysToRemove = BI_BLOCK_GROUPS[blockGroup] || [blockGroup];
    const bucket = hydrateBucketFromFirestore(existing, ym);
    keysToRemove.forEach(k => { bucket.blocks[k] = null; });
    const serialized = serializeMonthBucket(bucket, { updatedAt: nowIso, updatedBy: actorLabel });

    if (Object.keys(serialized.blocks).length === 0) {
      await deleteDoc(doc(biDb, BI_COLLECTIONS.mensal, ym));
      delete nextMonths[ym];
      monthDocCache.delete(ym);
    } else {
      const packedDoc = packMonthDocForFirestore(serialized);
      await setDoc(doc(biDb, BI_COLLECTIONS.mensal, ym), packedDoc);
      monthDocCache.set(ym, normalizeLoadedMonthDoc(packedDoc));
      const blkMeta = {};
      Object.entries(serialized.blocks).forEach(([bk, blk]) => {
        blkMeta[bk] = {
          rows: blk.rows || 0,
          botRows: blk.botRows || 0,
          minDate: blk.minDate || '',
          maxDate: blk.maxDate || '',
          daysCount: Object.keys(blk.days || {}).length
        };
      });
      nextMonths[ym] = {
        ym,
        blocks: blkMeta,
        kb: +(estimateJsonBytes(packedDoc) / 1024).toFixed(1),
        botTotal: (serialized.blocks.chatNota?.botRows || 0) + (serialized.blocks.chat?.botRows || 0),
        humanTotal: (serialized.blocks.chatNota?.humanTotal || serialized.blocks.chat?.rows || 0),
        updatedAt: nowIso,
        updatedBy: actorLabel
      };
    }

    if (keysToRemove.includes('chatNota')) {
      await deleteDoc(doc(biDb, BI_COLLECTIONS.tickets, ym)).catch(() => {});
      ticketsCache.delete(ym);
    }
  }

  const finalManifest = { months: nextMonths, updatedAt: nowIso, updatedBy: actorLabel };
  await setDoc(doc(biDb, BI_COLLECTIONS.config, 'manifest'), packManifestDoc(finalManifest));
  manifestCache = finalManifest;
}

export function normalizeBiImageUrl(rawUrl) {
  return normalizeImageUrl(cleanText(rawUrl));
}

// Salva alterações diretas na Base de Agentes / Aliases / Fotos no bi_config/base (sem precisar de arquivo .xlsx)
export async function saveBiConfigDirect({ agentsBase = null, aliases = null, fotosAgentes = null } = {}, actor = {}) {
  if (!biDb) throw new Error('Firestore não inicializado.');
  const nowIso = new Date().toISOString();
  const actorLabel = actor.name || actor.email || 'Liderança';
  const currentCfg = (await getBiConfig(true)) || {};

  const rawAgents = Array.isArray(agentsBase) ? agentsBase : (currentCfg.agentsBase || []);
  const dedupAgents = [];
  const seenNames = new Set();
  rawAgents.forEach(item => {
    const nome = cleanText(item?.nome);
    const nNome = norm(nome);
    if (!nNome || nNome === 'bot service account' || seenNames.has(nNome)) return;
    seenNames.add(nNome);
    dedupAgents.push({
      nome,
      lider: cleanText(item?.lider) === '-' ? '' : cleanText(item?.lider),
      funcao: cleanText(item?.funcao) === '-' ? '' : cleanText(item?.funcao)
    });
  });
  dedupAgents.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

  const baseAliases = aliases && typeof aliases === 'object' ? { ...aliases } : { ...(currentCfg.aliases || {}) };
  const cleanAliases = {};
  Object.entries(baseAliases).forEach(([k, targetName]) => {
    const nk = norm(k);
    const cleanTarget = cleanText(targetName);
    if (!nk || !cleanTarget || nk === 'bot service account') return;
    cleanAliases[nk] = cleanTarget;
  });
  // Garante que o nome oficial normalizado de cada agente sempre mapeie para si mesmo
  dedupAgents.forEach(a => {
    const nn = norm(a.nome);
    if (nn) cleanAliases[nn] = a.nome;
  });

  const nextFotos = Array.isArray(fotosAgentes)
    ? fotosAgentes
      .map(f => ({
        agente: cleanText(f?.agente),
        imagem: normalizeImageUrl(cleanText(f?.imagem)),
        operacao: cleanText(f?.operacao),
        lideranca: cleanText(f?.lideranca),
        status: cleanText(f?.status) || 'ATIVO'
      }))
      .filter(f => f.agente && f.imagem)
    : (currentCfg.fotosAgentes || []);

  const nextCfg = {
    agentsBase: dedupAgents,
    aliases: cleanAliases,
    fotosAgentes: nextFotos,
    historicoPodio: currentCfg.historicoPodio || [],
    updatedAt: nowIso,
    updatedBy: actorLabel,
    updatedByEmail: actor.email || ''
  };

  await setDoc(doc(biDb, BI_COLLECTIONS.config, 'base'), packConfigDoc(nextCfg));
  configCache = nextCfg;
  bgRefreshAt.set('cfg:base', Date.now());
  return nextCfg;
}

// ---------- Helpers de Leitura Agregada para os Relatórios & IPC ----------

// Helper: retorna última data lançada de cada bloco a partir dos docs carregados
export function extractBiLastDates(docs, blockSpecList) {
  return blockSpecList.map(({ key, label }) => {
    let maxDate = '';
    docs.forEach(d => {
      const md = d?.blocks?.[key]?.maxDate || '';
      if (md && md > maxDate) maxDate = md;
    });
    return { label, lastDateISO: maxDate, invalidDates: 0 };
  });
}

// Helper: extrai resumo Humano vs BOT para o período solicitado a partir de chatNota (+ chat se houver)
export function computeBotVsHumanFromDocs(docs, startISO, endISO) {
  const keys = new Set(buildDateKeys(startISO, endISO));
  let botTotal = 0;
  let botRated = 0;
  let botScoreSum = 0;
  let humanTotal = 0;
  let humanRated = 0;
  let humanScoreSum = 0;

  docs.forEach(d => {
    const cn = d?.blocks?.chatNota?.days || {};
    Object.entries(cn).forEach(([iso, dayObj]) => {
      if (!keys.has(iso)) return;
      if (dayObj.bot) {
        botTotal += dayObj.bot[0] || 0;
        botRated += dayObj.bot[1] || 0;
        botScoreSum += dayObj.bot[2] || 0;
      }
      Object.values(dayObj.a || {}).forEach(arr => {
        humanTotal += arr[7] || arr[1] || 0;
        humanRated += arr[1] || 0;
        humanScoreSum += arr[0] || 0;
      });
    });
  });

  const grandTotal = botTotal + humanTotal;
  return {
    botTotal,
    botRated,
    botAvg: botRated ? botScoreSum / botRated : 0,
    humanTotal,
    humanRated,
    humanAvg: humanRated ? humanScoreSum / humanRated : 0,
    grandTotal,
    botPct: grandTotal ? (botTotal / grandTotal) * 100 : 0,
    humanPct: grandTotal ? (humanTotal / grandTotal) * 100 : 0
  };
}
