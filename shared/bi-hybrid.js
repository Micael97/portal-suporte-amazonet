// Motor Híbrido Inteligente de BI (Firebase + Google Sheets dia a dia)
// Garante que períodos parciais no Firebase (ex.: apenas 1 dia importado no mês) sejam
// automaticamente complementados com os dias faltantes do Google Sheets sem duplicidade,
// mantendo leitura 100% instantânea via Firebase quando o período inteiro já está importado.

import { esc, norm, toISO, dayBR, addDaysISO, buildDateKeys } from './utils.js';
import {
  SHEETS,
  parseDate,
  parseMins,
  cTxt,
  cNum,
  findColByLetter,
  findHeaderIdx,
  fetchSheetSmart
} from './sheets-api.js';
import {
  loadBiDocsPartial,
  loadBiTicketsPartial,
  classifyHubStatus,
  isBotName,
  isUnratedMarker,
  isLikelyDateOrNumber,
  getLastBiError
} from './bi-firebase.js';

const BLOCK_SPECS = {
  chat: {
    label: 'Chat',
    sheet: SHEETS.chat,
    cols: 'A, C, J, R, S',
    dateCol: 'C',
    dateIdx: 1,
    skipSundays: false,
    secondary: false
  },
  chatNota: {
    label: 'Chat Nota',
    sheet: SHEETS.chatNota,
    cols: 'A, C, U',
    dateCol: 'C',
    dateIdx: 1,
    skipSundays: false,
    secondary: false
  },
  hubsoft: {
    label: 'Hubsoft',
    sheet: SHEETS.hubsoft,
    cols: '*',
    lightCols: 'A, H',
    dateCol: 'H',
    dateIdx: 7,
    lightDateIdx: 1,
    skipSundays: false,
    secondary: false
  },
  ligRecebida: {
    label: 'Lig. Recebida',
    sheet: SHEETS.ligRecebida,
    cols: 'A, B, C, E, G, J',
    dateCol: 'A',
    dateIdx: 0,
    skipSundays: true,
    secondary: false
  },
  ligEfetuada: {
    label: 'Lig. Efetuada',
    sheet: SHEETS.ligEfetuada,
    cols: 'A, B, C, E',
    dateCol: 'A',
    dateIdx: 0,
    skipSundays: true,
    secondary: false
  },
  ligNota: {
    label: 'Lig. Nota',
    sheet: SHEETS.ligNota,
    cols: 'A, B, C, E',
    dateCol: 'A',
    dateIdx: 0,
    skipSundays: true,
    secondary: true,
    anchorBlock: 'ligRecebida'
  },
  ligTabulacao: {
    label: 'Tabulação',
    sheet: SHEETS.ligTabulacao,
    cols: '*',
    dateCol: 'A',
    dateIdx: 0,
    skipSundays: true,
    secondary: true,
    anchorBlock: 'ligRecebida'
  }
};

function isSundayISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).getDay() === 0;
}

/**
 * Calcula se há dias realmente faltantes no Firebase dentro de [startISO, endISO].
 * Retorna `{ start, end, missingDaysCount }` (intervalo mínimo para consultar no Google Sheets)
 * ou `null` quando o Firebase já cobre todo o período solicitado (tolerando 1 feriado isolado).
 */
export function computeMissingRange(coveredSet, startISO, endISO, { skipSundays = false, todayISO = '' } = {}) {
  if (!startISO || !endISO || startISO > endISO) return null;
  const today = todayISO || toISO(new Date());
  const yesterday = addDaysISO(today, -1);

  // Não força consulta no Sheets apenas porque o dia de hoje ainda não foi consolidado,
  // exceto se o usuário filtrou especificamente o dia de hoje.
  const checkEnd = (endISO >= today && startISO < today) ? yesterday : endISO;
  let expected = buildDateKeys(startISO, checkEnd);
  if (skipSundays) expected = expected.filter(d => !isSundayISO(d));
  if (!expected.length) return null;

  const covered = coveredSet instanceof Set ? coveredSet : new Set(coveredSet || []);
  const presentIndices = [];
  for (let i = 0; i < expected.length; i++) {
    if (covered.has(expected[i])) presentIndices.push(i);
  }

  if (presentIndices.length === 0) {
    return {
      start: expected[0],
      end: expected[expected.length - 1],
      missingDaysCount: expected.length
    };
  }
  if (presentIndices.length === expected.length) return null;

  const firstPresentIdx = presentIndices[0];
  const lastPresentIdx = presentIndices[presentIndices.length - 1];

  const realRuns = [];
  let i = 0;
  while (i < expected.length) {
    if (covered.has(expected[i])) {
      i++;
      continue;
    }
    const runStart = i;
    while (i < expected.length && !covered.has(expected[i])) i++;
    const runEnd = i - 1;
    const len = runEnd - runStart + 1;

    const isPrefix = runEnd < firstPresentIdx;
    const isSuffix = runStart > lastPresentIdx;
    const isInterior = !isPrefix && !isSuffix;

    const isRealGap =
      (isSuffix && len >= 1) ||
      (isPrefix && (len >= 2 || presentIndices.length < 5)) ||
      (isInterior && len >= 2);

    if (isRealGap) {
      realRuns.push({ start: expected[runStart], end: expected[runEnd], len });
    }
  }

  if (!realRuns.length) return null;
  const missingDaysCount = realRuns.reduce((acc, r) => acc + r.len, 0);
  return {
    start: realRuns[0].start,
    end: realRuns[realRuns.length - 1].end,
    missingDaysCount
  };
}

function createVirtualDoc() {
  return {
    ym: 'sheets_hybrid',
    v: 2,
    _fromSheets: true,
    dict: {
      agents: [],
      agentMeta: [],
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
    blocks: {}
  };
}

function getOrAddDict(vDoc, key, value) {
  const v = String(value || '').trim();
  if (!v) return -1;
  const map = vDoc._idx[key];
  if (map.has(v)) return map.get(v);
  const idx = vDoc.dict[key].length;
  vDoc.dict[key].push(v);
  map.set(v, idx);
  return idx;
}

function getOrAddAgent(vDoc, name, leader = '') {
  const cleanName = String(name || '').trim();
  if (!cleanName) return -1;
  const cleanLeader = String(leader || '').trim();
  const map = vDoc._idx.agents;
  if (map.has(cleanName)) {
    const idx = map.get(cleanName);
    if (cleanLeader && !vDoc.dict.agentMeta[idx][0]) {
      vDoc.dict.agentMeta[idx][0] = cleanLeader;
    }
    return idx;
  }
  const idx = vDoc.dict.agents.length;
  vDoc.dict.agents.push(cleanName);
  vDoc.dict.agentMeta.push([cleanLeader, '']);
  map.set(cleanName, idx);
  return idx;
}

function incNested(obj, k1, k2, delta = 1) {
  const s1 = String(k1);
  const s2 = String(k2);
  if (!obj[s1]) obj[s1] = {};
  obj[s1][s2] = (obj[s1][s2] || 0) + delta;
}

function parseScoreVal(r, idx) {
  const txt = cTxt(r, idx);
  if (isUnratedMarker(txt)) return null;
  let v = cNum(r, idx);
  if (v !== null && v >= 1 && v <= 5) return v;
  if (!txt) return null;
  const m = txt.match(/(?:^|[^\d])([1-5])(?:[.,]\d+)?(?:[^\d]|$)/);
  return m ? parseFloat(m[1]) : null;
}

function populateVirtualBlockFromSheet(vDoc, blockKey, table, coveredSet, startISO, endISO, { lightHubsoft = false } = {}) {
  const rows = table?.rows || [];
  if (!rows.length) return;

  const allowDate = (iso) => Boolean(iso) && iso >= startISO && iso <= endISO && !coveredSet.has(iso);
  const ensureBlock = (init) => {
    if (!vDoc.blocks[blockKey]) vDoc.blocks[blockKey] = init;
    return vDoc.blocks[blockKey];
  };

  if (blockKey === 'chat') {
    // A(0), C(1), J(2), R(3), S(4)
    const blk = ensureBlock({ days: {}, rows: 0, botRows: 0, minDate: '', maxDate: '' });
    rows.forEach(r => {
      const dt = parseDate(r.c?.[1]);
      const iso = toISO(dt);
      if (!allowDate(iso)) return;
      const rawAg = cTxt(r, 0);
      const tab = cTxt(r, 2);
      const isTr = norm(tab) === 'transferencia' || norm(tab).includes('transfer');
      if (!blk.days[iso]) blk.days[iso] = { a: {}, h: {}, t: {}, bot: [0, 0, 0] };
      const dayObj = blk.days[iso];

      if (isBotName(rawAg)) {
        blk.botRows++;
        dayObj.bot[0]++;
        if (isTr) dayObj.bot[2]++; else dayObj.bot[1]++;
        return;
      }
      if (!rawAg) return;

      const ai = String(getOrAddAgent(vDoc, rawAg));
      if (ai === '-1') return;
      blk.rows++;
      if (!dayObj.a[ai]) dayObj.a[ai] = [0, 0, 0, 0, 0, 0, 0, 0];
      const rec = dayObj.a[ai];
      if (isTr) rec[1]++; else rec[0]++;

      const tmr = parseMins(r.c?.[3]);
      const tma = parseMins(r.c?.[4]);
      if (tmr > 0) { rec[2] += tmr; rec[3]++; }
      if (tma > 0) {
        rec[4] += tma;
        rec[5]++;
        rec[7]++;
        if (tma <= 30) rec[6]++;
      }

      const hr = dt ? dt.getHours() : null;
      if (hr !== null && hr >= 7 && hr <= 22) {
        if (!dayObj.h[ai]) dayObj.h[ai] = new Array(16).fill(0);
        dayObj.h[ai][hr - 7]++;
      }
      if (tab) {
        const ti = getOrAddDict(vDoc, 'chatTabs', tab);
        if (ti >= 0) incNested(dayObj.t, ai, ti, 1);
      }
    });
  } else if (blockKey === 'chatNota') {
    // A(0), C(1), U(2)
    const blk = ensureBlock({ days: {}, rows: 0, botRows: 0, humanTotal: 0, botRated: 0, humanRated: 0, minDate: '', maxDate: '' });
    rows.forEach(r => {
      const iso = toISO(parseDate(r.c?.[1]));
      if (!allowDate(iso)) return;
      const rawAg = cTxt(r, 0);
      const score = parseScoreVal(r, 2);
      if (!blk.days[iso]) blk.days[iso] = { a: {}, bot: [0, 0, 0, 0, 0, 0, 0, 0] };
      const dayObj = blk.days[iso];

      if (isBotName(rawAg)) {
        blk.botRows++;
        dayObj.bot[0]++;
        if (score !== null) {
          blk.botRated++;
          dayObj.bot[1]++;
          dayObj.bot[2] += score;
          const rd = Math.max(1, Math.min(5, Math.round(score)));
          dayObj.bot[2 + rd]++;
        }
        return;
      }
      if (!rawAg) return;

      const ai = String(getOrAddAgent(vDoc, rawAg));
      if (ai === '-1') return;
      blk.rows++;
      blk.humanTotal++;
      if (!dayObj.a[ai]) dayObj.a[ai] = [0, 0, 0, 0, 0, 0, 0, 0];
      const rec = dayObj.a[ai];
      rec[7]++;
      if (score !== null) {
        blk.humanRated++;
        rec[0] += score;
        rec[1]++;
        const rd = Math.max(1, Math.min(5, Math.round(score)));
        rec[1 + rd]++;
      }
    });
  } else if (blockKey === 'hubsoft') {
    const blk = ensureBlock({ days: {}, rows: 0, minDate: '', maxDate: '' });
    const cols = table.cols || [];
    const idxAg = lightHubsoft ? 0 : findColByLetter(cols, 'A', 0);
    const idxDt = lightHubsoft ? 1 : findColByLetter(cols, 'H', 7);
    const idxStatus = lightHubsoft ? -1 : findColByLetter(cols, 'O', 14);
    const idxTipo = lightHubsoft ? -1 : findHeaderIdx(cols, ['tipo', 'assunto', 'categoria']);
    const idxMotivo = lightHubsoft ? -1 : findHeaderIdx(cols, ['motivo', 'fechamento', 'solucao']);
    const idxCidade = lightHubsoft ? -1 : findHeaderIdx(cols, ['cidade', 'municipio', 'local']);

    rows.forEach(r => {
      const iso = toISO(parseDate(r.c?.[idxDt]));
      if (!allowDate(iso)) return;
      const rawAg = cTxt(r, idxAg);
      if (!rawAg || isBotName(rawAg)) return;
      const ai = String(getOrAddAgent(vDoc, rawAg));
      if (ai === '-1') return;

      if (!blk.days[iso]) blk.days[iso] = { a: {}, st: {}, tp: {}, mt: {}, cd: {} };
      const dayObj = blk.days[iso];
      blk.rows++;
      if (!dayObj.a[ai]) dayObj.a[ai] = [0, 0, 0, 0];
      const rec = dayObj.a[ai];
      rec[0]++;

      if (!lightHubsoft) {
        const rawSt = cTxt(r, idxStatus);
        const stBucket = classifyHubStatus(rawSt);
        if (stBucket === 'resolvido') rec[1]++;
        else if (stBucket === 'pendente') rec[2]++;
        else if (stBucket === 'aguardando') rec[3]++;

        if (rawSt) {
          const si = getOrAddDict(vDoc, 'hubStatus', rawSt);
          if (si >= 0) incNested(dayObj.st, ai, si, 1);
        }
        const tp = cTxt(r, idxTipo);
        if (tp) {
          const ti = getOrAddDict(vDoc, 'hubTipo', tp);
          if (ti >= 0) incNested(dayObj.tp, ai, ti, 1);
        }
        const mt = cTxt(r, idxMotivo);
        if (mt) {
          const mi = getOrAddDict(vDoc, 'hubMotivo', mt);
          if (mi >= 0) incNested(dayObj.mt, ai, mi, 1);
        }
        const cd = cTxt(r, idxCidade);
        if (cd) {
          const ci = getOrAddDict(vDoc, 'hubCidade', cd);
          if (ci >= 0) incNested(dayObj.cd, ai, ci, 1);
        }
      }
    });
  } else if (blockKey === 'ligRecebida') {
    // A(0), B(1), C(2), E(3), G(4), J(5)
    const blk = ensureBlock({ days: {}, rows: 0, minDate: '', maxDate: '' });
    rows.forEach(r => {
      const iso = toISO(parseDate(r.c?.[0]));
      if (!allowDate(iso)) return;
      const rawAg = cTxt(r, 1);
      if (!rawAg || isBotName(rawAg)) return;
      const qty = cNum(r, 3) ?? 0;
      const tTot = parseMins(r.c?.[4]) || 0;
      const tEsp = parseMins(r.c?.[5]) || 0;
      if (qty <= 0 && tTot <= 0 && tEsp <= 0) return;

      const ai = String(getOrAddAgent(vDoc, rawAg, cTxt(r, 2)));
      if (ai === '-1') return;
      if (!blk.days[iso]) blk.days[iso] = { a: {} };
      const dayObj = blk.days[iso];
      blk.rows += qty || 1;
      if (!dayObj.a[ai]) dayObj.a[ai] = [0, 0, 0];
      dayObj.a[ai][0] += qty;
      dayObj.a[ai][1] += tTot;
      dayObj.a[ai][2] += tEsp;
    });
  } else if (blockKey === 'ligEfetuada') {
    // A(0), B(1), C(2), E(3)
    const blk = ensureBlock({ days: {}, rows: 0, minDate: '', maxDate: '' });
    rows.forEach(r => {
      const iso = toISO(parseDate(r.c?.[0]));
      if (!allowDate(iso)) return;
      const rawAg = cTxt(r, 1);
      if (!rawAg || isBotName(rawAg)) return;
      const qty = cNum(r, 3) ?? 0;
      if (qty <= 0) return;

      const ai = String(getOrAddAgent(vDoc, rawAg, cTxt(r, 2)));
      if (ai === '-1') return;
      if (!blk.days[iso]) blk.days[iso] = { a: {} };
      blk.rows += qty;
      blk.days[iso].a[ai] = (blk.days[iso].a[ai] || 0) + qty;
    });
  } else if (blockKey === 'ligNota') {
    // A(0), B(1), C(2), E(3)
    const blk = ensureBlock({ days: {}, rows: 0, minDate: '', maxDate: '' });
    rows.forEach(r => {
      const iso = toISO(parseDate(r.c?.[0]));
      if (!allowDate(iso)) return;
      const rawAg = cTxt(r, 1);
      if (!rawAg || isBotName(rawAg)) return;
      const score = parseScoreVal(r, 3);
      if (score === null) return;

      const ai = String(getOrAddAgent(vDoc, rawAg, cTxt(r, 2)));
      if (ai === '-1') return;
      if (!blk.days[iso]) blk.days[iso] = { a: {} };
      blk.rows++;
      if (!blk.days[iso].a[ai]) blk.days[iso].a[ai] = [0, 0, 0, 0, 0, 0, 0];
      const rec = blk.days[iso].a[ai];
      rec[0] += score;
      rec[1]++;
      const rd = Math.max(1, Math.min(5, Math.round(score)));
      rec[1 + rd]++;
    });
  } else if (blockKey === 'ligTabulacao') {
    const blk = ensureBlock({ days: {}, rows: 0, minDate: '', maxDate: '' });
    const cols = table.cols || [];
    const idxDt = findColByLetter(cols, 'A', 0);
    const idxAg = findColByLetter(cols, 'B', 1);
    const idxLid = findColByLetter(cols, 'C', 2);
    const idxTab = findHeaderIdx(cols, ['tabulacao', 'motivo', 'assunto', 'categoria'], 4);

    rows.forEach(r => {
      const iso = toISO(parseDate(r.c?.[idxDt]));
      if (!allowDate(iso)) return;
      const rawAg = cTxt(r, idxAg);
      if (!rawAg || isBotName(rawAg)) return;
      const ai = String(getOrAddAgent(vDoc, rawAg, cTxt(r, idxLid)));
      if (ai === '-1') return;
      if (!blk.days[iso]) blk.days[iso] = { a: {}, t: {} };
      blk.rows++;
      blk.days[iso].a[ai] = (blk.days[iso].a[ai] || 0) + 1;
      const lb = cTxt(r, idxTab);
      if (lb && !/^\d{2}\/\d{2}\/\d{4}/.test(lb)) {
        const ti = getOrAddDict(vDoc, 'ligTabs', lb);
        if (ti >= 0) incNested(blk.days[iso].t, ai, ti, 1);
      }
    });
  }

  const blk = vDoc.blocks[blockKey];
  if (blk && blk.days) {
    const dks = Object.keys(blk.days).sort();
    blk.minDate = dks[0] || '';
    blk.maxDate = dks[dks.length - 1] || '';
  }
}

/**
 * Carrega dados BI combinando Firebase (instantâneo) + Google Sheets (apenas nos dias faltantes).
 * - Se o Firebase já cobre todo o período, faz ZERO consultas ao Google Sheets.
 * - Se o Firebase só tem parte do mês (ex.: apenas 29/12), busca 01/12..28/12 no Google Sheets
 *   e mescla sem duplicidade com os dias do Firebase.
 */
export async function loadHybridBiForRange(startISO, endISO, blockKeys = [], { force = false, lightHubsoft = false } = {}) {
  const uniqueBlocks = [...new Set(blockKeys.filter(bk => BLOCK_SPECS[bk]))];
  let fbPartial = { docs: [], presentMonths: [], missingMonths: [], manifest: null };
  try {
    fbPartial = await loadBiDocsPartial(startISO, endISO, force);
  } catch { /* fallback silencioso para Google Sheets */ }

  const fbDocs = fbPartial.docs || [];

  // Coleta dias cobertos pelo Firebase por bloco (dentro do período) e última data de cada bloco no Firebase
  const coveredByBlock = {};
  const fbMaxDateByBlock = {};
  uniqueBlocks.forEach(bk => {
    const set = new Set();
    let maxD = '';
    fbDocs.forEach(d => {
      const blk = d?.blocks?.[bk];
      if (!blk) return;
      if (blk.maxDate && blk.maxDate > maxD) maxD = blk.maxDate;
      Object.keys(blk.days || {}).forEach(iso => {
        if (iso >= startISO && iso <= endISO) set.add(iso);
      });
    });
    coveredByBlock[bk] = set;
    fbMaxDateByBlock[bk] = maxD;
  });

  // Determina quais blocos precisam de complemento no Google Sheets
  const primaryMissing = {};
  uniqueBlocks.forEach(bk => {
    const spec = BLOCK_SPECS[bk];
    if (!spec.secondary) {
      primaryMissing[bk] = computeMissingRange(coveredByBlock[bk], startISO, endISO, {
        skipSundays: spec.skipSundays
      });
    }
  });

  const sheetsJobs = [];
  uniqueBlocks.forEach(bk => {
    const spec = BLOCK_SPECS[bk];
    let missing = null;
    if (!spec.secondary) {
      missing = primaryMissing[bk];
    } else {
      // Blocos secundários (ligNota, ligTabulacao): seguem a lacuna do bloco âncora
      // ou buscam tudo se não houver nenhum registro desse bloco no Firebase no período
      const anchorMiss = spec.anchorBlock ? primaryMissing[spec.anchorBlock] : null;
      if (coveredByBlock[bk].size === 0) {
        missing = anchorMiss || computeMissingRange(coveredByBlock[bk], startISO, endISO, { skipSundays: spec.skipSundays });
      } else if (anchorMiss) {
        missing = anchorMiss;
      }
    }
    if (missing) {
      sheetsJobs.push({ bk, spec, missing });
    }
  });

  const vDoc = createVirtualDoc();
  let hasVirtualData = false;
  const warns = [];
  const diagLines = [];
  const sheetsMetaByBlock = {};
  let failedBlocks = 0;

  if (sheetsJobs.length) {
    await Promise.all(sheetsJobs.map(async ({ bk, spec, missing }) => {
      try {
        const useCols = (bk === 'hubsoft' && lightHubsoft) ? spec.lightCols : spec.cols;
        const useDateIdx = (bk === 'hubsoft' && lightHubsoft) ? spec.lightDateIdx : spec.dateIdx;
        const res = await fetchSheetSmart(spec.sheet, useCols, spec.dateCol, useDateIdx, missing.start, missing.end, {
          fullLocal: false,
          force
        });
        sheetsMetaByBlock[bk] = { ...res.meta, queriedStart: missing.start, queriedEnd: missing.end };
        populateVirtualBlockFromSheet(vDoc, bk, res.table, coveredByBlock[bk], startISO, endISO, { lightHubsoft });
        if (vDoc.blocks[bk] && Object.keys(vDoc.blocks[bk].days || {}).length > 0) {
          hasVirtualData = true;
        }
      } catch (err) {
        failedBlocks++;
        warns.push(`${spec.sheet}: ${err.message}`);
        sheetsMetaByBlock[bk] = { error: err.message, queriedStart: missing.start, queriedEnd: missing.end };
      }
    }));
  }

  const anyFbInRange = uniqueBlocks.some(bk => coveredByBlock[bk].size > 0);
  const source = !sheetsJobs.length
    ? 'firebase'
    : (anyFbInRange ? 'hybrid' : 'sheets');

  const biErr = getLastBiError();
  if (source === 'firebase') {
    diagLines.push(`<p class="font-bold text-emerald-300 mb-1">⚡ Fonte: Firebase BI (${dayBR(startISO)} a ${dayBR(endISO)})</p>`);
    diagLines.push(`<div>Meses lidos do Firebase: <strong class="text-emerald-300">${esc(fbPartial.presentMonths.join(', '))}</strong> (leitura instantânea sem Google Sheets)</div>`);
  } else if (source === 'hybrid') {
    diagLines.push(`<p class="font-bold text-sky-300 mb-1">⚡+📄 Fonte Híbrida: Firebase BI + Google Sheets (${dayBR(startISO)} a ${dayBR(endISO)})</p>`);
    diagLines.push(`<div class="text-slate-300">Dias já importados vieram do Firebase e os dias faltantes foram completados automaticamente pela planilha. Para 100% Firebase instantâneo, importe o mês completo em <em>Importar Dados (.xlsx)</em>.</div>`);
  } else {
    diagLines.push(`<p class="font-bold text-white mb-1">📄 Fonte: Google Sheets (${dayBR(startISO)} a ${dayBR(endISO)})</p>`);
    if (biErr && String(biErr).includes('permission')) {
      diagLines.push('<div class="text-amber-300"><strong>Firebase BI:</strong> Regras do Firestore pendentes para <code>bi_config</code>/<code>bi_mensal</code> (usando Google Sheets).</div>');
    }
  }

  const lastDates = uniqueBlocks.map(bk => {
    const spec = BLOCK_SPECS[bk];
    const fbMax = fbMaxDateByBlock[bk] || '';
    const fbDaysCnt = coveredByBlock[bk].size;
    const shMeta = sheetsMetaByBlock[bk];
    const shMax = shMeta?.lastDateISO || '';
    const bestMax = fbMax >= shMax ? fbMax : shMax;

    let tag = spec.label;
    if (fbDaysCnt > 0 && shMeta && !shMeta.error && (vDoc.blocks[bk]?.rows || 0) > 0) {
      tag = `${spec.label} ⚡+Planilha`;
    } else if (fbDaysCnt > 0 && !shMeta) {
      tag = `${spec.label} ⚡`;
    }

    if (shMeta) {
      if (shMeta.error) {
        diagLines.push(`<div class="text-rose-300"><strong>${esc(spec.sheet)}:</strong> Falha ao completar ${dayBR(shMeta.queriedStart)} a ${dayBR(shMeta.queriedEnd)} (${esc(shMeta.error)})</div>`);
      } else {
        diagLines.push(`<div><strong class="text-blue-300">${esc(spec.sheet)}:</strong> ${shMeta.rows} linhas (${dayBR(shMeta.queriedStart)} a ${dayBR(shMeta.queriedEnd)})${fbDaysCnt > 0 ? ` + ${fbDaysCnt} dia(s) ⚡ Firebase` : ''} • Última data: ${dayBR(bestMax)} • Modo: ${shMeta.filteredServer ? 'Servidor' : 'Local'}</div>`);
      }
    } else if (fbDaysCnt > 0) {
      diagLines.push(`<div><strong class="text-emerald-300">${esc(spec.label)} ⚡:</strong> ${fbDaysCnt} dia(s) no Firebase • Última data: ${dayBR(fbMax)}</div>`);
    }

    return {
      label: tag,
      lastDateISO: bestMax,
      invalidDates: shMeta?.invalidDates || 0
    };
  });

  const docs = hasVirtualData ? [...fbDocs, vDoc] : [...fbDocs];

  return {
    docs,
    source,
    lastDates,
    diagLines,
    warns,
    failedBlocks,
    attemptedSheets: sheetsJobs.length,
    presentMonths: fbPartial.presentMonths
  };
}

/**
 * Carrega Tickets Avaliados de forma híbrida (Firebase + complemento do Google Sheets nos dias faltantes).
 */
export async function loadHybridTicketsForRange(startISO, endISO, { force = false } = {}) {
  let fbRes = { records: [], coveredDays: new Set(), presentMonths: [], missingMonths: [], monthRanges: {}, fbMaxDate: '' };
  try {
    fbRes = await loadBiTicketsPartial(startISO, endISO, force);
  } catch { /* fallback para Google Sheets */ }

  const coveredDays = new Set(fbRes.coveredDays || []);
  const corruptedDays = new Set();
  const cleanFbRecords = [];
  (fbRes.records || []).forEach(r => {
    if (!r.agente || isLikelyDateOrNumber(r.agente)) {
      if (r.iso) corruptedDays.add(r.iso);
      return;
    }
    cleanFbRecords.push(r);
  });

  // Dias intermediários sem avaliação (ex.: feriado 25/12 ou domingo) dentro do intervalo já
  // importado no Firebase (minDate..maxDate do mês) não precisam consultar o Google Sheets.
  const allRangeDays = buildDateKeys(startISO, endISO);
  Object.entries(fbRes.monthRanges || {}).forEach(([ym, rng]) => {
    if (!rng?.minDate || !rng?.maxDate) return;
    allRangeDays.forEach(d => {
      if (d.startsWith(ym) && d >= rng.minDate && d <= rng.maxDate && !corruptedDays.has(d)) {
        coveredDays.add(d);
      }
    });
  });

  // Se algum dia no Firebase tiver agente corrompido (ex.: serial de data 46385.0002), remove esse dia
  // de coveredDays para tentar recuperar no Google Sheets automaticamente.
  corruptedDays.forEach(d => coveredDays.delete(d));

  const missing = computeMissingRange(coveredDays, startISO, endISO, { skipSundays: false });

  if (!missing) {
    return {
      records: cleanFbRecords,
      source: 'firebase',
      fbCount: cleanFbRecords.length,
      sheetsCount: 0,
      fbMaxDate: fbRes.fbMaxDate || '',
      corruptedDays: [],
      unresolvedCorruptedDays: []
    };
  }

  const records = cleanFbRecords.filter(r => !corruptedDays.has(r.iso));
  const sheetsRecoveredDays = new Set();
  let sheetsAddedCount = 0;

  try {
    const { table } = await fetchSheetSmart(SHEETS.chatNota, '*', 'C', 2, missing.start, missing.end, { force });
    const cols = table.cols || [];
    const normLabels = cols.map(c => norm(c.label));
    const nonAgentWords = ['data', 'hora', 'tempo', 'criacao', 'abertura', 'score', 'nota', 'avaliacao', 'ticket', 'protocolo', 'feedback', 'comentario', 'finalizado por'];
    const findSafeAgentCol = (kws, fallback = -1) => {
      for (const kw of kws) {
        const exact = normLabels.findIndex(l => l === kw);
        if (exact >= 0) return exact;
      }
      for (const kw of kws) {
        const part = normLabels.findIndex(l => l && l.includes(kw) && !nonAgentWords.some(w => l.includes(w)));
        if (part >= 0) return part;
      }
      return fallback;
    };

    const idxAgente = findSafeAgentCol(['agente', 'atendente', 'analista'], 0);
    const idxOperador = findSafeAgentCol(['operador', 'usuario', 'responsavel'], -1);
    const idxData = findHeaderIdx(cols, ['data criacao', 'data', 'inicio', 'criacao', 'abertura'], 2);
    const idxNota = findHeaderIdx(cols, ['score', 'nota', 'avaliacao', 'estrela', 'csat'], 20);
    let idxTicket = findHeaderIdx(cols, ['id ticket', 'protocolo', 'ticket', 'chamado', 'codigo'], -1);
    if (idxTicket < 0) {
      idxTicket = cols.findIndex(c => /\bid\b/.test(norm(c.label)));
      if (idxTicket < 0) idxTicket = 1;
    }
    const idxComent = findHeaderIdx(cols, ['feedback score', 'comentario', 'observacao', 'feedback', 'justificativa', 'mensagem', 'motivo score'], -1);

    (table.rows || []).forEach(r => {
      const dt = parseDate(r.c?.[idxData]);
      const iso = toISO(dt);
      if (!iso || iso < startISO || iso > endISO || coveredDays.has(iso)) return;

      const primaryAg = idxAgente >= 0 ? cTxt(r, idxAgente) : '';
      const fallbackAg = idxOperador >= 0 ? cTxt(r, idxOperador) : '';
      const agente = (primaryAg && !isLikelyDateOrNumber(primaryAg))
        ? primaryAg
        : ((fallbackAg && !isLikelyDateOrNumber(fallbackAg)) ? fallbackAg : '');
      if (!agente || isBotName(agente)) return;

      const nota = parseScoreVal(r, idxNota);
      if (nota === null) return;

      records.push({
        iso,
        dataBR: dayBR(iso),
        agente,
        ticket: idxTicket >= 0 ? cTxt(r, idxTicket) : '',
        nota,
        comentario: idxComent >= 0 ? cTxt(r, idxComent) : ''
      });
      sheetsAddedCount++;
      sheetsRecoveredDays.add(iso);
    });
  } catch (err) {
    // Se já temos dados do Firebase, não quebramos a tela caso o Google Sheets esteja indisponível
    if (!records.length && !fbRes.presentMonths?.length) throw err;
  }

  records.sort((a, b) => b.iso.localeCompare(a.iso) || a.agente.localeCompare(b.agente, 'pt-BR'));
  const unresolvedCorruptedDays = [...corruptedDays].filter(d => !sheetsRecoveredDays.has(d)).sort();
  const source = records.length > 0
    ? (sheetsAddedCount === 0 ? 'firebase' : (cleanFbRecords.length > 0 ? 'hybrid' : 'sheets'))
    : (fbRes.presentMonths?.length > 0 ? 'firebase' : 'sheets');

  return {
    records,
    source,
    fbCount: cleanFbRecords.length,
    sheetsCount: sheetsAddedCount,
    fbMaxDate: fbRes.fbMaxDate || '',
    corruptedDays: [...corruptedDays].sort(),
    unresolvedCorruptedDays
  };
}
