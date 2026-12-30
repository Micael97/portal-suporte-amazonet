// Cliente compartilhado de Google Sheets (GViz) e matching de agentes

import { esc, norm, toISO, dayBR, addDaysISO } from './utils.js';
import { getBiConfig } from './bi-firebase.js';

export const SHEET_ID = '18_IbqsgdguStBp39QOHUjRzH2kc3iPfXv0GueAQDtl0';

export const SHEETS = {
  agentesBase: 'AGENTES BASE',
  fotosAgentes: 'FOTOS AGENTES',
  historicoPodio: 'HISTORICO PODIO',
  chat: 'CHAT',
  chatNota: 'CHAT NOTA',
  ligRecebida: 'LIG. RECEBIDA',
  ligEfetuada: 'LIG. EFETUADA',
  ligTabulacao: 'LIG. TABULAÇÃO',
  ligNota: 'LIG. NOTA',
  hubsoft: 'HUBSOFT'
};

export const BI_LEADERS = [
  { id: 'TODOS', label: 'Todos' },
  { id: 'MICAEL', label: 'Micael' },
  { id: 'LEONARDO', label: 'Leonardo' },
  { id: 'WILL', label: 'Will' },
  { id: 'LUCAS GABRIEL', label: 'Lucas Gabriel' }
];

const dTypeCache = new Map();
const agentsBaseMemCache = { ts: 0, data: null, inflight: null };
const sheetSmartCache = new Map();
const sheetSmartInflight = new Map();
const AGENTS_MEM_TTL_MS = 10 * 60 * 1000;
const SHEET_MEM_TTL_MS = 5 * 60 * 1000;
const DTYPE_STORAGE_KEY = 'amz_gviz_dtypes_v1';

try {
  const savedDTypes = JSON.parse(sessionStorage.getItem(DTYPE_STORAGE_KEY) || '{}');
  Object.entries(savedDTypes).forEach(([k, v]) => { if (v) dTypeCache.set(k, v); });
} catch { /* noop */ }

function persistDType(cacheKey, dType) {
  dTypeCache.set(cacheKey, dType);
  try {
    const obj = Object.fromEntries(dTypeCache.entries());
    sessionStorage.setItem(DTYPE_STORAGE_KEY, JSON.stringify(obj));
  } catch { /* noop */ }
}

export function clearSheetsMemoryCache() {
  agentsBaseMemCache.ts = 0;
  agentsBaseMemCache.data = null;
  agentsBaseMemCache.inflight = null;
  sheetSmartCache.clear();
  sheetSmartInflight.clear();
}

export function parseGviz(text) {
  const a = text.indexOf('{');
  const b = text.lastIndexOf('}');
  if (a === -1 || b === -1) throw new Error('Resposta inválida do Google Sheets.');
  const json = JSON.parse(text.slice(a, b + 1));
  if (json.status === 'error') {
    throw new Error(json.errors?.[0]?.detailed_message || 'Erro no Sheets.');
  }
  return json.table || { cols: [], rows: [] };
}

export async function fetchGvizTable(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} ao consultar Google Sheets.`);
  return parseGviz(await res.text());
}

export function isValidSheetYear(dt) {
  return Boolean(dt) && !Number.isNaN(dt.getTime()) && dt.getFullYear() >= 2020 && dt.getFullYear() <= 2100;
}

export function parseDate(cell) {
  if (!cell) return null;
  if (typeof cell.v === 'string') {
    const g = cell.v.match(/Date\((\d+),(\d+),(\d+)(?:,(\d+),(\d+),(\d+))?\)/);
    if (g) return new Date(+g[1], +g[2], +g[3], +(g[4] || 0), +(g[5] || 0), +(g[6] || 0));
  }
  const txt = String(cell.f || cell.v || '').trim();
  const br = txt.match(/(?:^|\D)(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})(?!\d)(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (br) {
    const day = +br[1];
    const month = +br[2];
    const year = br[3].length === 2 ? 2000 + +br[3] : +br[3];
    const dt = new Date(year, month - 1, day, +(br[4] || 0), +(br[5] || 0), +(br[6] || 0));
    if (dt.getFullYear() === year && dt.getMonth() === month - 1 && dt.getDate() === day) return dt;
    return null;
  }
  const iso = txt.match(/(?:^|\D)(\d{4})-(\d{2})-(\d{2})(?!\d)(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (iso) {
    const year = +iso[1];
    const month = +iso[2];
    const day = +iso[3];
    const dt = new Date(year, month - 1, day, +(iso[4] || 0), +(iso[5] || 0), +(iso[6] || 0));
    if (dt.getFullYear() === year && dt.getMonth() === month - 1 && dt.getDate() === day) return dt;
    return null;
  }
  return null;
}

export function parseMins(cell) {
  if (!cell) return null;
  if (Array.isArray(cell.v) && cell.v.length >= 2) {
    return (+cell.v[0] || 0) * 60 + (+cell.v[1] || 0) + (+cell.v[2] || 0) / 60;
  }
  // Checa cell.f (ex.: "26:30:00") antes do Date(...) de 1899 do GViz para preservar durações >= 24h
  const fmtTxt = String(cell.f || '').trim();
  const fHms = fmtTxt.match(/^(\d+):(\d{2}):(\d{2})$/);
  if (fHms) return +fHms[1] * 60 + +fHms[2] + (+fHms[3] / 60);
  const fHm = fmtTxt.match(/^(\d+):(\d{2})$/);
  if (fHm) return +fHm[1] * 60 + +fHm[2];

  if (typeof cell.v === 'string') {
    const g = cell.v.match(/Date\((\d+),(\d+),(\d+),(\d+),(\d+),(\d+)\)/);
    if (g) {
      const y = +g[1], mo = +g[2], d = +g[3], h = +g[4], mi = +g[5], s = +g[6];
      let extraDays = 0;
      if (y <= 1900) {
        const diffDays = Math.round((Date.UTC(y, mo, d) - Date.UTC(1899, 11, 30)) / 86400000);
        if (diffDays > 0) extraDays = diffDays;
      }
      return extraDays * 1440 + h * 60 + mi + s / 60;
    }
  }
  const txt = String(cell.f || cell.v || '').trim();
  const hms = txt.match(/^(\d+):(\d{2}):(\d{2})$/);
  if (hms) return +hms[1] * 60 + +hms[2] + (+hms[3] / 60);
  const hm = txt.match(/^(\d+):(\d{2})$/);
  if (hm) return +hm[1] * 60 + +hm[2];
  const n = typeof cell.v === 'number' ? cell.v : parseFloat(txt.replace(',', '.'));
  return (!Number.isNaN(n) && n > 0) ? (n < 1 ? n * 1440 : n) : null;
}

export const cTxt = (r, i) => (i < 0 || !r?.c?.[i]) ? '' : String(r.c[i].f ?? r.c[i].v ?? '').trim();

export const cNum = (r, i) => {
  if (i < 0 || !r?.c?.[i]) return null;
  const v = r.c[i].v;
  if (typeof v === 'number') return v;
  const raw = String(r.c[i].f ?? v ?? '').trim();
  if (!raw) return null;
  let cleaned = raw.replace(/[^\d.,-]/g, '');
  if (!cleaned) return null;
  if (cleaned.includes(',')) {
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, '');
  }
  const n = parseFloat(cleaned);
  return Number.isNaN(n) ? null : n;
};

export const findColByLetter = (cols, letter, fallback = -1) => {
  const idx = (cols || []).findIndex(c => String(c.id || '').toUpperCase() === String(letter || '').toUpperCase());
  return idx >= 0 ? idx : fallback;
};

export const findHeaderIdx = (cols, kws, fallback = -1) => {
  const lb = (cols || []).map(c => norm(c.label));
  for (const kw of kws) {
    const i = lb.findIndex(l => l.includes(kw));
    if (i >= 0) return i;
  }
  return fallback;
};

export function scanDatesInfo(rows, colIndex) {
  let maxISO = '';
  let invalidCount = 0;
  for (const r of (rows || [])) {
    const dt = parseDate(r.c?.[colIndex]);
    if (!dt) continue;
    if (!isValidSheetYear(dt)) {
      invalidCount++;
      continue;
    }
    const dk = toISO(dt);
    if (dk > maxISO) maxISO = dk;
  }
  return { maxISO, invalidCount };
}

export async function fetchAgentsBase(force = false) {
  const now = Date.now();
  if (!force && agentsBaseMemCache.data && (now - agentsBaseMemCache.ts) < AGENTS_MEM_TTL_MS) {
    return agentsBaseMemCache.data;
  }
  if (!force && agentsBaseMemCache.inflight) {
    return agentsBaseMemCache.inflight;
  }

  const runner = (async () => {
    try {
      const biCfg = await getBiConfig(force);
      if (biCfg?.agentsBase?.length) {
        const seenBi = new Set();
        const biList = [];
        biCfg.agentsBase.forEach(a => {
          const nome = String(a?.nome || '').trim();
          const lider = String(a?.lider || '').trim();
          const funcao = String(a?.funcao || '').trim();
          const n = norm(nome);
          if (!n || n === 'nome' || n === 'agente' || n === 'bot service account' || seenBi.has(n)) return;
          seenBi.add(n);
          biList.push({
            nome,
            normNome: n,
            lider,
            normLider: norm(lider),
            funcao,
            normFuncao: norm(funcao)
          });
        });
        if (biList.length) {
          const sorted = biList.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
          agentsBaseMemCache.data = sorted;
          agentsBaseMemCache.ts = Date.now();
          return sorted;
        }
      }
    } catch { /* fallback silencioso para Google Sheets */ }

    const bust = force ? `&_=${Date.now()}` : '';
    const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(SHEETS.agentesBase)}&tq=${encodeURIComponent('select B, C, D')}${bust}`;
    const table = await fetchGvizTable(url);
    const seen = new Set();
    const list = [];
    (table.rows || []).forEach(r => {
      const nome = cTxt(r, 0);
      const lider = cTxt(r, 1);
      const funcao = cTxt(r, 2);
      const n = norm(nome);
      if (!n || n === 'nome' || n === 'agente' || n === 'bot service account' || seen.has(n)) return;
      seen.add(n);
      list.push({
        nome,
        normNome: n,
        lider,
        normLider: norm(lider),
        funcao,
        normFuncao: norm(funcao)
      });
    });
    const sorted = list.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    agentsBaseMemCache.data = sorted;
    agentsBaseMemCache.ts = Date.now();
    return sorted;
  })();

  agentsBaseMemCache.inflight = runner;
  try {
    return await runner;
  } finally {
    if (agentsBaseMemCache.inflight === runner) agentsBaseMemCache.inflight = null;
  }
}

export async function fetchSheetSmart(
  sheetName,
  selectCols,
  dateCol,
  dateIdxInSelect,
  startISO,
  endISO,
  { fullLocal = false, force = false } = {}
) {
  const reqKey = `${sheetName}|${selectCols}|${dateCol}|${fullLocal ? 'FULL' : `${startISO}..${endISO}`}`;
  const now = Date.now();
  if (!force) {
    const cached = sheetSmartCache.get(reqKey);
    if (cached && (now - cached.ts) < SHEET_MEM_TTL_MS) {
      return cached.value;
    }
    if (sheetSmartInflight.has(reqKey)) {
      return sheetSmartInflight.get(reqKey);
    }
  }

  const runner = (async () => {
    const bust = force ? `&_=${Date.now()}` : '';
    const base = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(sheetName)}`;

    if (fullLocal) {
      const table = await fetchGvizTable(`${base}&tq=${encodeURIComponent(`select ${selectCols}`)}${bust}`);
      const info = scanDatesInfo(table.rows, dateIdxInSelect);
      const out = {
        table,
        meta: {
          sheetName,
          rows: table.rows.length,
          dateCol: `${dateCol} (local)`,
          filteredServer: false,
          lastDateISO: info.maxISO,
          invalidDates: info.invalidCount
        }
      };
      sheetSmartCache.set(reqKey, { ts: Date.now(), value: out });
      return out;
    }

    const cacheKey = `${sheetName}::${dateCol}`;
    let dType = !force ? dTypeCache.get(cacheKey) : null;

    const [metaTable, maxTable] = await Promise.all([
      dType
        ? Promise.resolve(null)
        : fetchGvizTable(`${base}&tq=${encodeURIComponent(`select ${dateCol} limit 1`)}${bust}`),
      fetchGvizTable(`${base}&tq=${encodeURIComponent(`select max(${dateCol})`)}${bust}`).catch(() => null)
    ]);

    if (!dType) {
      dType = metaTable?.cols?.[0]?.type || 'string';
      persistDType(cacheKey, dType);
    }

    let serverMaxISO = '';
    if (maxTable) {
      const dt = parseDate(maxTable.rows?.[0]?.c?.[0]);
      if (isValidSheetYear(dt)) serverMaxISO = toISO(dt);
    }

    const endNextISO = addDaysISO(endISO, 1);
    let q = `select ${selectCols}`;
    let filteredServer = false;
    if (dType === 'date' && startISO && endISO) {
      q = `select ${selectCols} where ${dateCol} >= date '${startISO}' and ${dateCol} <= date '${endISO}'`;
      filteredServer = true;
    } else if (dType === 'datetime' && startISO && endNextISO) {
      q = `select ${selectCols} where ${dateCol} >= datetime '${startISO} 00:00:00' and ${dateCol} < datetime '${endNextISO} 00:00:00'`;
      filteredServer = true;
    }

    let table = await fetchGvizTable(`${base}&tq=${encodeURIComponent(q)}${bust}`);
    let info = scanDatesInfo(table.rows, dateIdxInSelect);

    // Fallback robusto para planilhas com coluna mista texto/data ou tipo de coluna em cache divergente:
    // 1) Se a consulta filtrada no servidor retornou 0 linhas, tenta leitura completa com filtro local.
    // 2) Se pediu >= 7 dias e o filtro do servidor só achou <= 1 dia único, verifica leitura completa (pode haver linhas salvas como texto).
    const reqSpanDays = (startISO && endISO && startISO <= endISO)
      ? Math.round((Date.UTC(...endISO.split('-').map((v, i) => i === 1 ? +v - 1 : +v)) - Date.UTC(...startISO.split('-').map((v, i) => i === 1 ? +v - 1 : +v))) / 86400000) + 1
      : 1;
    let uniqueDaysCount = 0;
    if (filteredServer && table.rows.length > 0 && reqSpanDays >= 7) {
      const seenDays = new Set();
      for (const r of table.rows) {
        const dk = toISO(parseDate(r.c?.[dateIdxInSelect]));
        if (dk && dk >= startISO && dk <= endISO) {
          seenDays.add(dk);
          if (seenDays.size >= 2) break;
        }
      }
      uniqueDaysCount = seenDays.size;
    }

    const shouldFallbackFull = filteredServer && (
      !table.rows.length ||
      (reqSpanDays >= 7 && uniqueDaysCount <= 1)
    );

    if (shouldFallbackFull) {
      try {
        const fb = await fetchGvizTable(`${base}&tq=${encodeURIComponent(`select ${selectCols}`)}${bust}`);
        if (fb.rows.length > table.rows.length) {
          table = fb;
          filteredServer = false;
          info = scanDatesInfo(table.rows, dateIdxInSelect);
          // Marca como 'string' para evitar falhas repetidas em colunas mistas nesta sessão
          persistDType(cacheKey, 'string');
        }
      } catch { /* mantém resultado parcial caso o fallback exceda tempo */ }
    }

    const out = {
      table,
      meta: {
        sheetName,
        rows: table.rows.length,
        dateCol,
        filteredServer,
        lastDateISO: info.maxISO > serverMaxISO ? info.maxISO : serverMaxISO,
        invalidDates: info.invalidCount
      }
    };
    sheetSmartCache.set(reqKey, { ts: Date.now(), value: out });
    return out;
  })();

  sheetSmartInflight.set(reqKey, runner);
  try {
    return await runner;
  } finally {
    if (sheetSmartInflight.get(reqKey) === runner) sheetSmartInflight.delete(reqKey);
  }
}

const STOP_WORDS = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);

function nameTokens(normName) {
  return normName.split(' ').filter(t => t && !STOP_WORDS.has(t));
}

// Matching estrito por tokens completos (evita colisão entre nomes parciais como "Lucas" ou nomes do meio conflitantes)
export function matchAgentName(rawName, targetNorm) {
  const a = norm(rawName);
  const b = norm(targetNorm);
  if (!a || !b) return false;
  if (a === b) return true;

  const ta = nameTokens(a);
  const tb = nameTokens(b);
  if (!ta.length || !tb.length) return false;

  if (ta.length === 1 || tb.length === 1) {
    return ta.length === 1 && tb.length === 1 && ta[0] === tb[0];
  }

  const shorter = ta.length <= tb.length ? ta : tb;
  const longerSet = new Set(ta.length <= tb.length ? tb : ta);

  // Todos os tokens significativos do nome mais curto existem no nome completo (ex.: "Micael Sousa" -> "Micael Alexander Brito Sousa")
  if (shorter.every(t => longerSet.has(t))) return true;

  // Primeiro e último nome idênticos somente quando ao menos um lado tem apenas 2 tokens (evita colisão de nomes do meio distintos)
  if (ta.length === 2 || tb.length === 2) {
    return ta[0] === tb[0] && ta[ta.length - 1] === tb[tb.length - 1];
  }
  return false;
}

// Busca o melhor agente sem ambiguidade (exato -> tokens completos -> único primeiro nome se 1 palavra)
export function findAgentInfo(rawName, agentsBase) {
  const n = norm(rawName);
  if (!n || !agentsBase?.length) return null;

  const exact = agentsBase.find(a => a.normNome === n);
  if (exact) return exact;

  const tokenMatches = agentsBase.filter(a => matchAgentName(n, a.normNome));
  if (tokenMatches.length === 1) return tokenMatches[0];
  if (tokenMatches.length > 1) {
    // Desempata pelo maior número de tokens em comum
    const rawSet = new Set(nameTokens(n));
    let best = null;
    let bestScore = -1;
    let tie = false;
    for (const cand of tokenMatches) {
      const score = nameTokens(cand.normNome).filter(t => rawSet.has(t)).length;
      if (score > bestScore) {
        bestScore = score;
        best = cand;
        tie = false;
      } else if (score === bestScore) {
        tie = true;
      }
    }
    if (!tie && best) return best;
  }

  // Fallback para nome único (ex.: "Wilken" ou "Syndel") somente se houver correspondência única
  const parts = nameTokens(n);
  if (parts.length === 1 && parts[0].length >= 3) {
    const firstMatches = agentsBase.filter(a => nameTokens(a.normNome)[0] === parts[0]);
    if (firstMatches.length === 1) return firstMatches[0];
  }

  return null;
}

// Identifica exclusivamente o operador logado sem expor colegas com nome parecido
export function matchLoggedOperator(agents, userName, userEmail) {
  if (!agents?.length) return [];
  const nUser = norm(userName);
  const emailPrefix = norm(String(userEmail || '').split('@')[0].replace(/[._-]+/g, ' '));

  if (nUser) {
    const byName = findAgentInfo(nUser, agents);
    if (byName) return [byName];
  }
  if (emailPrefix && nameTokens(emailPrefix).length >= 2) {
    const byEmail = findAgentInfo(emailPrefix, agents);
    if (byEmail) return [byEmail];
  }
  if (emailPrefix && nameTokens(emailPrefix).length === 1 && emailPrefix.length >= 4) {
    const exactSingle = agents.filter(a => nameTokens(a.normNome)[0] === emailPrefix);
    if (exactSingle.length === 1) return [exactSingle[0]];
  }
  return [];
}

export function matchesLeader(leaderText, selectedLeader) {
  if (!selectedLeader || selectedLeader === 'TODOS' || selectedLeader === 'TODAS') return true;
  const l = norm(leaderText);
  const t = norm(selectedLeader);
  if (!l) return false;
  return t === 'will' ? (l.includes('will') || l.includes('wilkem') || l.includes('wilken')) : l.includes(t);
}

export function matchesSector(funcaoText, selectedSector) {
  if (!selectedSector || selectedSector === 'todos') return true;
  const f = norm(funcaoText);
  if (!f) return false;
  if (selectedSector === 'teleoperadores') return f.includes('teleoperador') || f.includes('ligac');
  if (selectedSector === 'helpdesk') return !f.includes('teleoperador') && (f.includes('helpdesk') || f.includes('chat') || f.includes('suporte'));
  if (selectedSector === 'sucesso_cliente') return f.includes('sucesso') || f.includes('cs') || f.includes('relacionamento');
  return true;
}

export function renderLastDatesBar(lastDates, refEndISO) {
  if (!lastDates?.length) return '';
  return `
    <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80">
      <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Última data lançada:</span>
      ${lastDates.map(item => {
        const dt = item.lastDateISO;
        const isBehind = !dt || (refEndISO && dt < refEndISO);
        const hasInv = (item.invalidDates || 0) > 0;
        const cls = hasInv
          ? 'bg-rose-950/60 border-rose-700 text-rose-200'
          : !dt
            ? 'bg-rose-950/60 border-rose-800 text-rose-300'
            : isBehind
              ? 'bg-amber-950/50 border-amber-700/80 text-amber-200'
              : 'bg-emerald-950/40 border-emerald-800/70 text-emerald-300';
        return `<span class="px-2 py-0.5 rounded-md border text-[10px] font-semibold ${cls}">${esc(item.label)}: ${dt ? dayBR(dt) : 'Sem data'}${isBehind ? ' ⚠' : ''}${hasInv ? ` (${item.invalidDates} ano inválido)` : ''}</span>`;
      }).join('')}
    </div>`;
}
