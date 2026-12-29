import {
  esc,
  norm,
  toISO,
  dayBR,
  addDaysISO,
  buildDateKeys,
  validateDateRange,
  fmtHMS,
  readCache,
  writeCache
} from './shared/utils.js';
import {
  SHEETS,
  BI_LEADERS,
  parseDate,
  parseMins,
  cTxt,
  cNum,
  findColByLetter,
  findHeaderIdx,
  fetchAgentsBase,
  fetchSheetSmart,
  findAgentInfo,
  matchesLeader,
  matchesSector,
  renderLastDatesBar
} from './shared/sheets-api.js';
import { ensureChartJS, amzDataLabelsPlugin, destroyCharts } from './shared/chart-utils.js';
import {
  loadBiDocsForRange,
  extractBiLastDates,
  computeBotVsHumanFromDocs,
  getLastBiError
} from './shared/bi-firebase.js';

const CACHE_PREFIX = 'amz_relatorio_v9_';
const CACHE_TTL_MS = 30 * 60 * 1000;

const SECTORS = [
  { id: 'helpdesk', label: 'Helpdesk' },
  { id: 'teleoperadores', label: 'Teleoperadores' },
  { id: 'sucesso_cliente', label: 'Sucesso do Cliente' },
  { id: 'todos', label: 'Todos' }
];

const topN = (obj, n = 10) => Object.entries(obj)
  .filter(([k, v]) => k && v > 0)
  .sort((a, b) => b[1] - a[1])
  .slice(0, n);

function resolveAllowedAgent(agentName, rowLeader, sector, leaderFilter, agentsBase) {
  if (norm(agentName) === 'bot service account') return null;
  const info = findAgentInfo(agentName, agentsBase);
  if (sector !== 'todos' && (!info || !matchesSector(info.normFuncao || info.funcao, sector))) return null;
  if (leaderFilter !== 'TODOS') {
    const eff = rowLeader || (info ? (info.normLider || info.lider) : '');
    if (!matchesLeader(eff, leaderFilter)) return null;
  }
  return info ? info.nome : agentName;
}

function aggHubsoft(hubTable, keySet, sector, leaderFilter, agentsBase) {
  const cols = hubTable.cols || [];
  const idxAg = findColByLetter(cols, 'A', 0);
  const idxDt = findColByLetter(cols, 'H', 7);
  const idxStatus = findColByLetter(cols, 'O', 14);
  const idxTipo = findHeaderIdx(cols, ['tipo', 'assunto', 'categoria']);
  const idxMotivo = findHeaderIdx(cols, ['motivo', 'fechamento', 'solucao']);
  const idxCidade = findHeaderIdx(cols, ['cidade', 'municipio', 'local']);

  const agent = {}, status = {}, tipo = {}, motivo = {}, cidade = {};
  let total = 0;

  (hubTable.rows || []).forEach(r => {
    if (!keySet.has(toISO(parseDate(r.c?.[idxDt])))) return;
    const canonAg = resolveAllowedAgent(cTxt(r, idxAg), '', sector, leaderFilter, agentsBase);
    if (canonAg === null) return;
    total++;
    if (canonAg) agent[canonAg] = (agent[canonAg] || 0) + 1;
    const st = cTxt(r, idxStatus); if (st) status[st] = (status[st] || 0) + 1;
    const tp = cTxt(r, idxTipo); if (tp) tipo[tp] = (tipo[tp] || 0) + 1;
    const mt = cTxt(r, idxMotivo); if (mt) motivo[mt] = (motivo[mt] || 0) + 1;
    const cd = cTxt(r, idxCidade); if (cd) cidade[cd] = (cidade[cd] || 0) + 1;
  });

  return {
    total,
    agent: topN(agent, 12),
    status: topN(status, 8),
    tipo: topN(tipo, 10),
    motivo: topN(motivo, 10),
    cidade: topN(cidade, 10)
  };
}

function buildChatDataset(tables, startISO, endISO, sector, leaderFilter, agentsBase, lastDates) {
  const chatRows = tables.chat?.rows || [];
  const notaRows = tables.chatNota?.rows || [];
  const keys = buildDateKeys(startISO, endISO);
  const keySet = new Set(keys);
  const byDay = Object.fromEntries(keys.map(k => [k, { liq: 0, tr: 0, tmaS: 0, tmaC: 0, tmrS: 0, tmrC: 0 }]));
  const byHour = {};
  for (let h = 7; h <= 22; h++) byHour[`${String(h).padStart(2, '0')}h`] = 0;

  const byAgent = {}, byTab = {};
  let liq = 0, tr = 0, slaOk = 0, slaTot = 0, tmaS = 0, tmaC = 0, tmrS = 0, tmrC = 0;

  chatRows.forEach(r => {
    const dt = parseDate(r.c?.[1]);
    const dk = toISO(dt);
    if (!keySet.has(dk)) return;
    const agent = resolveAllowedAgent(cTxt(r, 0), '', sector, leaderFilter, agentsBase);
    if (agent === null) return;

    const tab = cTxt(r, 3);
    const tmr = parseMins(r.c?.[5]);
    const tma = parseMins(r.c?.[6]);
    const isTr = norm(tab) === 'transferencia' || norm(tab).includes('transfer');

    if (isTr) { byDay[dk].tr++; tr++; } else { byDay[dk].liq++; liq++; }
    if (tma > 0) { byDay[dk].tmaS += tma; byDay[dk].tmaC++; tmaS += tma; tmaC++; slaTot++; if (tma <= 30) slaOk++; }
    if (tmr > 0) { byDay[dk].tmrS += tmr; byDay[dk].tmrC++; tmrS += tmr; tmrC++; }
    const hr = dt ? dt.getHours() : null;
    if (hr !== null && hr >= 7 && hr <= 22) byHour[`${String(hr).padStart(2, '0')}h`]++;
    if (agent) {
      if (!byAgent[agent]) byAgent[agent] = { liq: 0, tr: 0 };
      if (isTr) byAgent[agent].tr++; else byAgent[agent].liq++;
    }
    if (tab) byTab[tab] = (byTab[tab] || 0) + 1;
  });

  const stars = { '5 Estrelas': 0, '4 Estrelas': 0, '3 Estrelas': 0, '2 Estrelas': 0, '1 Estrela': 0 };
  let notaSum = 0, notaCnt = 0;
  notaRows.forEach(r => {
    if (!keySet.has(toISO(parseDate(r.c?.[1])))) return;
    if (resolveAllowedAgent(cTxt(r, 0), '', sector, leaderFilter, agentsBase) === null) return;
    let v = cNum(r, 2);
    if (v === null) { const m = cTxt(r, 2).match(/(?:^|[^\d])([1-5])(?:[.,]\d+)?(?:[^\d]|$)/); if (m) v = +m[1]; }
    if (v >= 1 && v <= 5) {
      const rd = Math.max(1, Math.min(5, Math.round(v)));
      stars[rd === 1 ? '1 Estrela' : `${rd} Estrelas`]++;
      notaSum += v; notaCnt++;
    }
  });

  const hub = aggHubsoft(tables.hubsoft || { cols: [], rows: [] }, keySet, sector, leaderFilter, agentsBase);
  const bruto = liq + tr;

  return {
    mode: 'chat',
    sector,
    startISO,
    endISO,
    lastDates,
    kpis: [
      { label: 'Atendimento Líquido', value: liq.toLocaleString('pt-BR'), sub: bruto ? `${((liq / bruto) * 100).toFixed(1)}% do bruto` : 'Sem registros', accent: 'text-cyan-300' },
      { label: 'Transferências', value: tr.toLocaleString('pt-BR'), sub: bruto ? `${((tr / bruto) * 100).toFixed(1)}% do bruto` : 'Sem registros', accent: 'text-amber-300' },
      { label: 'Total Bruto Chat', value: bruto.toLocaleString('pt-BR'), sub: `Hubsoft: ${hub.total.toLocaleString('pt-BR')}`, accent: 'text-white' },
      { label: 'TMA Médio', value: fmtHMS(tmaC ? tmaS / tmaC : 0), sub: slaTot ? `SLA ≤30m: ${((slaOk / slaTot) * 100).toFixed(1)}%` : '—', accent: 'text-blue-300' },
      { label: '1º TMR / Nota', value: notaCnt ? `${(notaSum / notaCnt).toFixed(2)} ★` : '—', sub: `1º TMR: ${fmtHMS(tmrC ? tmrS / tmrC : 0)} • ${notaCnt} notas`, accent: 'text-emerald-300' }
    ],
    daily: keys.map(k => ({
      label: dayBR(k).slice(0, 5),
      liq: byDay[k].liq,
      tr: byDay[k].tr,
      tma: byDay[k].tmaC ? +(byDay[k].tmaS / byDay[k].tmaC).toFixed(2) : 0,
      tmr: byDay[k].tmrC ? +(byDay[k].tmrS / byDay[k].tmrC).toFixed(2) : 0
    })),
    byHour,
    agentList: Object.entries(byAgent).sort((a, b) => (b[1].liq + b[1].tr) - (a[1].liq + a[1].tr)),
    stars,
    starsTotal: notaCnt,
    byTab: topN(byTab, 10),
    hub
  };
}

function buildTeleDataset(tables, startISO, endISO, leaderFilter, agentsBase, lastDates) {
  const recRows = tables.ligRecebida?.rows || [];
  const efeRows = tables.ligEfetuada?.rows || [];
  const notaRows = tables.ligNota?.rows || [];
  const keys = buildDateKeys(startISO, endISO);
  const keySet = new Set(keys);
  const byDay = Object.fromEntries(keys.map(k => [k, { rec: 0, efe: 0, recMin: 0 }]));
  const byAgent = {};
  let totRec = 0, totEfe = 0, tempoRecMin = 0, tempoEspMin = 0;

  recRows.forEach(r => {
    const dk = toISO(parseDate(r.c?.[0]));
    if (!keySet.has(dk)) return;
    const ag = resolveAllowedAgent(cTxt(r, 1), cTxt(r, 2), 'todos', leaderFilter, agentsBase);
    if (ag === null) return;
    const qty = cNum(r, 3) ?? 0;
    if (qty > 0) { byDay[dk].rec += qty; totRec += qty; if (ag) byAgent[ag] = (byAgent[ag] || 0) + qty; }
    const tTot = parseMins(r.c?.[4]);
    if (tTot > 0) { tempoRecMin += tTot; byDay[dk].recMin += tTot; }
    const tEsp = parseMins(r.c?.[5]);
    if (tEsp > 0) tempoEspMin += tEsp;
  });

  efeRows.forEach(r => {
    const dk = toISO(parseDate(r.c?.[0]));
    if (!keySet.has(dk)) return;
    const ag = resolveAllowedAgent(cTxt(r, 1), cTxt(r, 2), 'todos', leaderFilter, agentsBase);
    if (ag === null) return;
    const qty = cNum(r, 3) ?? 0;
    if (qty > 0) { byDay[dk].efe += qty; totEfe += qty; if (ag) byAgent[ag] = (byAgent[ag] || 0) + qty; }
  });

  const stars = { '5 Estrelas': 0, '4 Estrelas': 0, '3 Estrelas': 0, '2 Estrelas': 0, '1 Estrela': 0 };
  let notaSum = 0, notaCnt = 0;
  notaRows.forEach(r => {
    if (!keySet.has(toISO(parseDate(r.c?.[0])))) return;
    if (resolveAllowedAgent(cTxt(r, 1), cTxt(r, 2), 'todos', leaderFilter, agentsBase) === null) return;
    let v = cNum(r, 3);
    if (v === null) { const m = cTxt(r, 3).match(/(?:^|[^\d])([1-5])(?:[.,]\d+)?(?:[^\d]|$)/); if (m) v = +m[1]; }
    if (v >= 1 && v <= 5) {
      const rd = Math.max(1, Math.min(5, Math.round(v)));
      stars[rd === 1 ? '1 Estrela' : `${rd} Estrelas`]++;
      notaSum += v; notaCnt++;
    }
  });

  const tabTbl = tables.ligTabulacao || { cols: [], rows: [] };
  const tDateIdx = findHeaderIdx(tabTbl.cols, ['data', 'dia', 'inicio'], 0);
  const tAgIdx = findHeaderIdx(tabTbl.cols, ['agente', 'operador', 'atendente', 'usuario', 'nome'], -1);
  const tNameIdx = findHeaderIdx(tabTbl.cols, ['tabula', 'motivo', 'assunto', 'categoria']);
  const byTab = {};
  (tabTbl.rows || []).forEach(r => {
    if (!keySet.has(toISO(parseDate(r.c?.[tDateIdx])))) return;
    if (tAgIdx >= 0 && resolveAllowedAgent(cTxt(r, tAgIdx), '', 'todos', leaderFilter, agentsBase) === null) return;
    const lb = cTxt(r, tNameIdx);
    if (lb && !/^\d{2}\/\d{2}\/\d{4}/.test(lb)) byTab[lb] = (byTab[lb] || 0) + 1;
  });

  const hub = aggHubsoft(tables.hubsoft || { cols: [], rows: [] }, keySet, 'teleoperadores', leaderFilter, agentsBase);
  const totLig = totRec + totEfe;
  // TMA padrão PABX: apenas Ligações Recebidas (alinhado com Liderança, IPC e Gameficação)
  const tmaMedioMin = totRec > 0 ? tempoRecMin / totRec : 0;
  const tmeMedioMin = totRec > 0 ? tempoEspMin / totRec : 0;

  return {
    mode: 'tele',
    sector: 'teleoperadores',
    startISO,
    endISO,
    lastDates,
    kpis: [
      { label: 'Lig. Recebidas', value: totRec.toLocaleString('pt-BR'), sub: `TME Médio: ${fmtHMS(tmeMedioMin)}`, accent: 'text-orange-300' },
      { label: 'Lig. Efetuadas', value: totEfe.toLocaleString('pt-BR'), sub: 'Contatos ativos', accent: 'text-blue-300' },
      { label: 'Total Ligações', value: totLig.toLocaleString('pt-BR'), sub: `Hubsoft: ${hub.total.toLocaleString('pt-BR')}`, accent: 'text-white' },
      { label: 'TMA Médio (Rec.)', value: fmtHMS(tmaMedioMin), sub: 'Padrão PABX (Recebidas)', accent: 'text-rose-300' },
      { label: 'Avaliação Média', value: notaCnt ? `${(notaSum / notaCnt).toFixed(2)} ★` : '—', sub: `${notaCnt} avaliações`, accent: 'text-emerald-300' }
    ],
    daily: keys.map(k => ({
      label: dayBR(k).slice(0, 5),
      rec: byDay[k].rec,
      efe: byDay[k].efe,
      tma: byDay[k].rec > 0 ? +(byDay[k].recMin / byDay[k].rec).toFixed(2) : 0
    })),
    byAgent: topN(byAgent, 12),
    stars,
    starsTotal: notaCnt,
    byTab: topN(byTab, 10),
    hub
  };
}

function aggHubsoftFromBi(docs, keySet, sector, leaderFilter, agentsBase) {
  const agent = {}, status = {}, tipo = {}, motivo = {}, cidade = {};
  let total = 0;

  docs.forEach(doc => {
    const dictAgents = doc?.dict?.agents || [];
    const dictMeta = doc?.dict?.agentMeta || [];
    const allowed = dictAgents.map((name, idx) => {
      const m = dictMeta[idx] || ['', ''];
      return resolveAllowedAgent(name, m[0], sector, leaderFilter, agentsBase);
    });

    const dStatus = doc?.dict?.hubStatus || [];
    const dTipo = doc?.dict?.hubTipo || [];
    const dMotivo = doc?.dict?.hubMotivo || [];
    const dCidade = doc?.dict?.hubCidade || [];

    const hubDays = doc?.blocks?.hubsoft?.days || {};
    Object.entries(hubDays).forEach(([dk, dayObj]) => {
      if (!keySet.has(dk)) return;
      Object.entries(dayObj.a || {}).forEach(([ai, arr]) => {
        const canonAg = allowed[Number(ai)];
        if (canonAg === null || canonAg === undefined) return;
        const cnt = arr[0] || 0;
        if (cnt > 0) {
          total += cnt;
          if (canonAg) agent[canonAg] = (agent[canonAg] || 0) + cnt;
        }
      });
      const mergeDict = (srcMap, dictArr, targetObj) => {
        Object.entries(srcMap || {}).forEach(([ai, counts]) => {
          const canonAg = allowed[Number(ai)];
          if (canonAg === null || canonAg === undefined) return;
          Object.entries(counts || {}).forEach(([di, c]) => {
            const lbl = dictArr[Number(di)];
            if (lbl && c > 0) targetObj[lbl] = (targetObj[lbl] || 0) + c;
          });
        });
      };
      mergeDict(dayObj.st, dStatus, status);
      mergeDict(dayObj.tp, dTipo, tipo);
      mergeDict(dayObj.mt, dMotivo, motivo);
      mergeDict(dayObj.cd, dCidade, cidade);
    });
  });

  return {
    total,
    agent: topN(agent, 12),
    status: topN(status, 8),
    tipo: topN(tipo, 10),
    motivo: topN(motivo, 10),
    cidade: topN(cidade, 10)
  };
}

function buildChatDatasetFromBi(docs, startISO, endISO, sector, leaderFilter, agentsBase, lastDates) {
  const keys = buildDateKeys(startISO, endISO);
  const keySet = new Set(keys);
  const byDay = Object.fromEntries(keys.map(k => [k, { liq: 0, tr: 0, tmaS: 0, tmaC: 0, tmrS: 0, tmrC: 0 }]));
  const byHour = {};
  for (let h = 7; h <= 22; h++) byHour[`${String(h).padStart(2, '0')}h`] = 0;

  const byAgent = {}, byTab = {};
  let liq = 0, tr = 0, slaOk = 0, slaTot = 0, tmaS = 0, tmaC = 0, tmrS = 0, tmrC = 0;
  const stars = { '5 Estrelas': 0, '4 Estrelas': 0, '3 Estrelas': 0, '2 Estrelas': 0, '1 Estrela': 0 };
  let notaSum = 0, notaCnt = 0;

  docs.forEach(doc => {
    const dictAgents = doc?.dict?.agents || [];
    const dictMeta = doc?.dict?.agentMeta || [];
    const allowed = dictAgents.map((name, idx) => {
      const m = dictMeta[idx] || ['', ''];
      return resolveAllowedAgent(name, m[0], sector, leaderFilter, agentsBase);
    });
    const dTabs = doc?.dict?.chatTabs || [];

    const chatDays = doc?.blocks?.chat?.days || {};
    Object.entries(chatDays).forEach(([dk, dayObj]) => {
      if (!keySet.has(dk)) return;
      Object.entries(dayObj.a || {}).forEach(([ai, arr]) => {
        const ag = allowed[Number(ai)];
        if (ag === null || ag === undefined) return;
        const aLiq = arr[0] || 0;
        const aTr = arr[1] || 0;
        byDay[dk].liq += aLiq; liq += aLiq;
        byDay[dk].tr += aTr; tr += aTr;
        if (arr[3] > 0) { byDay[dk].tmrS += arr[2] || 0; byDay[dk].tmrC += arr[3]; tmrS += arr[2] || 0; tmrC += arr[3]; }
        if (arr[5] > 0) { byDay[dk].tmaS += arr[4] || 0; byDay[dk].tmaC += arr[5]; tmaS += arr[4] || 0; tmaC += arr[5]; }
        slaOk += arr[6] || 0;
        slaTot += arr[7] || 0;
        if (ag && (aLiq > 0 || aTr > 0)) {
          if (!byAgent[ag]) byAgent[ag] = { liq: 0, tr: 0 };
          byAgent[ag].liq += aLiq;
          byAgent[ag].tr += aTr;
        }
      });
      Object.entries(dayObj.h || {}).forEach(([ai, hArr]) => {
        const ag = allowed[Number(ai)];
        if (ag === null || ag === undefined) return;
        for (let idx = 0; idx < 16; idx++) {
          const c = hArr[idx] || 0;
          if (c > 0) byHour[`${String(idx + 7).padStart(2, '0')}h`] += c;
        }
      });
      Object.entries(dayObj.t || {}).forEach(([ai, tabCounts]) => {
        const ag = allowed[Number(ai)];
        if (ag === null || ag === undefined) return;
        Object.entries(tabCounts || {}).forEach(([ti, c]) => {
          const lbl = dTabs[Number(ti)];
          if (lbl && c > 0) byTab[lbl] = (byTab[lbl] || 0) + c;
        });
      });
    });

    const notaDays = doc?.blocks?.chatNota?.days || {};
    Object.entries(notaDays).forEach(([dk, dayObj]) => {
      if (!keySet.has(dk)) return;
      Object.entries(dayObj.a || {}).forEach(([ai, arr]) => {
        const ag = allowed[Number(ai)];
        if (ag === null || ag === undefined) return;
        if (arr[1] > 0) {
          notaSum += arr[0] || 0;
          notaCnt += arr[1];
          stars['1 Estrela'] += arr[2] || 0;
          stars['2 Estrelas'] += arr[3] || 0;
          stars['3 Estrelas'] += arr[4] || 0;
          stars['4 Estrelas'] += arr[5] || 0;
          stars['5 Estrelas'] += arr[6] || 0;
        }
      });
    });
  });

  const hub = aggHubsoftFromBi(docs, keySet, sector, leaderFilter, agentsBase);
  const bruto = liq + tr;
  const botSummary = computeBotVsHumanFromDocs(docs, startISO, endISO);

  return {
    mode: 'chat',
    source: 'firebase',
    sector,
    startISO,
    endISO,
    lastDates,
    botSummary,
    kpis: [
      { label: 'Atendimento Líquido', value: liq.toLocaleString('pt-BR'), sub: bruto ? `${((liq / bruto) * 100).toFixed(1)}% do bruto` : 'Sem registros', accent: 'text-cyan-300' },
      { label: 'Transferências', value: tr.toLocaleString('pt-BR'), sub: bruto ? `${((tr / bruto) * 100).toFixed(1)}% do bruto` : 'Sem registros', accent: 'text-amber-300' },
      { label: 'Total Bruto Chat', value: bruto.toLocaleString('pt-BR'), sub: `Hubsoft: ${hub.total.toLocaleString('pt-BR')}`, accent: 'text-white' },
      { label: 'TMA Médio', value: fmtHMS(tmaC ? tmaS / tmaC : 0), sub: slaTot ? `SLA ≤30m: ${((slaOk / slaTot) * 100).toFixed(1)}%` : '—', accent: 'text-blue-300' },
      { label: '1º TMR / Nota', value: notaCnt ? `${(notaSum / notaCnt).toFixed(2)} ★` : '—', sub: `1º TMR: ${fmtHMS(tmrC ? tmrS / tmrC : 0)} • ${notaCnt} notas`, accent: 'text-emerald-300' }
    ],
    daily: keys.map(k => ({
      label: dayBR(k).slice(0, 5),
      liq: byDay[k].liq,
      tr: byDay[k].tr,
      tma: byDay[k].tmaC ? +(byDay[k].tmaS / byDay[k].tmaC).toFixed(2) : 0,
      tmr: byDay[k].tmrC ? +(byDay[k].tmrS / byDay[k].tmrC).toFixed(2) : 0
    })),
    byHour,
    agentList: Object.entries(byAgent).sort((a, b) => (b[1].liq + b[1].tr) - (a[1].liq + a[1].tr)),
    stars,
    starsTotal: notaCnt,
    byTab: topN(byTab, 10),
    hub
  };
}

function buildTeleDatasetFromBi(docs, startISO, endISO, leaderFilter, agentsBase, lastDates) {
  const keys = buildDateKeys(startISO, endISO);
  const keySet = new Set(keys);
  const byDay = Object.fromEntries(keys.map(k => [k, { rec: 0, efe: 0, recMin: 0 }]));
  const byAgent = {}, byTab = {};
  let totRec = 0, totEfe = 0, tempoRecMin = 0, tempoEspMin = 0;
  const stars = { '5 Estrelas': 0, '4 Estrelas': 0, '3 Estrelas': 0, '2 Estrelas': 0, '1 Estrela': 0 };
  let notaSum = 0, notaCnt = 0;

  docs.forEach(doc => {
    const dictAgents = doc?.dict?.agents || [];
    const dictMeta = doc?.dict?.agentMeta || [];
    const allowed = dictAgents.map((name, idx) => {
      const m = dictMeta[idx] || ['', ''];
      return resolveAllowedAgent(name, m[0], 'todos', leaderFilter, agentsBase);
    });
    const dLigTabs = doc?.dict?.ligTabs || [];

    Object.entries(doc?.blocks?.ligRecebida?.days || {}).forEach(([dk, dayObj]) => {
      if (!keySet.has(dk)) return;
      Object.entries(dayObj.a || {}).forEach(([ai, arr]) => {
        const ag = allowed[Number(ai)];
        if (ag === null || ag === undefined) return;
        const qty = arr[0] || 0;
        if (qty > 0) { byDay[dk].rec += qty; totRec += qty; if (ag) byAgent[ag] = (byAgent[ag] || 0) + qty; }
        if (arr[1] > 0) { tempoRecMin += arr[1]; byDay[dk].recMin += arr[1]; }
        if (arr[2] > 0) tempoEspMin += arr[2];
      });
    });

    Object.entries(doc?.blocks?.ligEfetuada?.days || {}).forEach(([dk, dayObj]) => {
      if (!keySet.has(dk)) return;
      Object.entries(dayObj.a || {}).forEach(([ai, qty]) => {
        const ag = allowed[Number(ai)];
        if (ag === null || ag === undefined) return;
        const q = Number(qty) || 0;
        if (q > 0) { byDay[dk].efe += q; totEfe += q; if (ag) byAgent[ag] = (byAgent[ag] || 0) + q; }
      });
    });

    Object.entries(doc?.blocks?.ligNota?.days || {}).forEach(([dk, dayObj]) => {
      if (!keySet.has(dk)) return;
      Object.entries(dayObj.a || {}).forEach(([ai, arr]) => {
        const ag = allowed[Number(ai)];
        if (ag === null || ag === undefined) return;
        if (arr[1] > 0) {
          notaSum += arr[0] || 0;
          notaCnt += arr[1];
          stars['1 Estrela'] += arr[2] || 0;
          stars['2 Estrelas'] += arr[3] || 0;
          stars['3 Estrelas'] += arr[4] || 0;
          stars['4 Estrelas'] += arr[5] || 0;
          stars['5 Estrelas'] += arr[6] || 0;
        }
      });
    });

    Object.entries(doc?.blocks?.ligTabulacao?.days || {}).forEach(([dk, dayObj]) => {
      if (!keySet.has(dk)) return;
      Object.entries(dayObj.t || {}).forEach(([ai, tabCounts]) => {
        const ag = allowed[Number(ai)];
        if (ag === null || ag === undefined) return;
        Object.entries(tabCounts || {}).forEach(([ti, c]) => {
          const lbl = dLigTabs[Number(ti)];
          if (lbl && c > 0) byTab[lbl] = (byTab[lbl] || 0) + c;
        });
      });
    });
  });

  const hub = aggHubsoftFromBi(docs, keySet, 'teleoperadores', leaderFilter, agentsBase);
  const totLig = totRec + totEfe;
  const tmaMedioMin = totRec > 0 ? tempoRecMin / totRec : 0;
  const tmeMedioMin = totRec > 0 ? tempoEspMin / totRec : 0;

  return {
    mode: 'tele',
    source: 'firebase',
    sector: 'teleoperadores',
    startISO,
    endISO,
    lastDates,
    kpis: [
      { label: 'Lig. Recebidas', value: totRec.toLocaleString('pt-BR'), sub: `TME Médio: ${fmtHMS(tmeMedioMin)}`, accent: 'text-orange-300' },
      { label: 'Lig. Efetuadas', value: totEfe.toLocaleString('pt-BR'), sub: 'Contatos ativos', accent: 'text-blue-300' },
      { label: 'Total Ligações', value: totLig.toLocaleString('pt-BR'), sub: `Hubsoft: ${hub.total.toLocaleString('pt-BR')}`, accent: 'text-white' },
      { label: 'TMA Médio (Rec.)', value: fmtHMS(tmaMedioMin), sub: 'Padrão PABX (Recebidas)', accent: 'text-rose-300' },
      { label: 'Avaliação Média', value: notaCnt ? `${(notaSum / notaCnt).toFixed(2)} ★` : '—', sub: `${notaCnt} avaliações`, accent: 'text-emerald-300' }
    ],
    daily: keys.map(k => ({
      label: dayBR(k).slice(0, 5),
      rec: byDay[k].rec,
      efe: byDay[k].efe,
      tma: byDay[k].rec > 0 ? +(byDay[k].recMin / byDay[k].rec).toFixed(2) : 0
    })),
    byAgent: topN(byAgent, 12),
    stars,
    starsTotal: notaCnt,
    byTab: topN(byTab, 10),
    hub
  };
}

let activeStopper = null;

export function stopRelatorio() {
  if (typeof activeStopper === 'function') {
    activeStopper();
    activeStopper = null;
  }
}

export function initRelatorio(container) {
  stopRelatorio();
  if (!container) return;

  const todayISO = toISO(new Date());
  const yesterdayISO = addDaysISO(todayISO, -1);

  let activeSector = 'helpdesk';
  let activeLeader = 'TODOS';
  let activePreset = 'semanal';
  let startISO = addDaysISO(yesterdayISO, -6);
  let endISO = yesterdayISO;
  let charts = [];
  let cachedAgentsBase = null;
  let requestId = 0;
  let disposed = false;

  const clearCharts = () => destroyCharts(charts);

  activeStopper = () => {
    disposed = true;
    requestId++;
    clearCharts();
  };

  container.innerHTML = `
    <div class="space-y-4">
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5 space-y-3">
        <div class="flex flex-wrap items-end justify-between gap-3 border-b border-slate-800">
          <div id="rel-sector-tabs" class="flex items-center gap-1 overflow-x-auto overflow-y-hidden whitespace-nowrap amz-no-scrollbar max-w-full">
            ${SECTORS.map(s => `<button type="button" data-sector="${s.id}" class="rel-sec-btn px-3.5 py-2 text-xs transition shrink-0">${esc(s.label)}</button>`).join('')}
          </div>
          <div class="flex flex-wrap items-center gap-1.5 pb-2">
            <div class="flex items-center gap-1.5">
              <label for="rel-leader-select" class="text-[10px] font-bold uppercase text-slate-400">Liderança:</label>
              <select id="rel-leader-select" class="h-8 px-2 rounded-lg bg-slate-950 border border-slate-700 text-xs font-semibold text-slate-100">
                ${BI_LEADERS.map(l => `<option value="${l.id}">${esc(l.label)}</option>`).join('')}
              </select>
            </div>
            <button id="rel-diag-toggle" type="button" class="h-8 px-2.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[11px] font-semibold text-slate-300 transition">Fonte</button>
            <button id="rel-refresh" type="button" class="h-8 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">Atualizar</button>
          </div>
        </div>

        <div class="flex flex-wrap items-end justify-between gap-2">
          <div class="flex flex-wrap items-end gap-1.5">
            <div>
              <label for="rel-date-start" class="block text-[10px] font-bold uppercase text-slate-400 mb-0.5">Início</label>
              <input id="rel-date-start" type="date" value="${startISO}" class="w-[126px] h-8 px-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100" />
            </div>
            <span class="text-[11px] text-slate-500 pb-1.5">a</span>
            <div>
              <label for="rel-date-end" class="block text-[10px] font-bold uppercase text-slate-400 mb-0.5">Fim</label>
              <input id="rel-date-end" type="date" value="${endISO}" class="w-[126px] h-8 px-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100" />
            </div>
            <button id="rel-apply-dates" type="button" class="h-8 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white transition">Aplicar</button>
          </div>
          <div id="rel-presets" class="flex flex-wrap items-center gap-1">
            <button type="button" data-preset="diario" class="rel-pre-btn h-8 px-2.5 rounded-lg text-[11px] font-semibold transition">Ontem</button>
            <button type="button" data-preset="semanal" class="rel-pre-btn h-8 px-2.5 rounded-lg text-[11px] font-bold transition">7 dias</button>
            <button type="button" data-preset="mensal" class="rel-pre-btn h-8 px-2.5 rounded-lg text-[11px] font-semibold transition">31 dias</button>
            <button type="button" data-preset="mes_atual" class="rel-pre-btn h-8 px-2.5 rounded-lg text-[11px] font-semibold transition">Mês Atual</button>
          </div>
        </div>

        <div id="rel-last-dates"></div>
        <div id="rel-diag-panel" class="hidden rounded-lg bg-slate-950 border border-slate-800 p-3 text-[11px] text-slate-300 space-y-1"></div>
      </div>

      <div id="rel-alert" class="hidden rounded-xl border px-4 py-3 text-xs"></div>
      <div id="rel-body" class="space-y-4"></div>
    </div>`;

  const bodyEl = container.querySelector('#rel-body');
  const alertEl = container.querySelector('#rel-alert');
  const diagEl = container.querySelector('#rel-diag-panel');
  const lastDatesEl = container.querySelector('#rel-last-dates');
  const inpStart = container.querySelector('#rel-date-start');
  const inpEnd = container.querySelector('#rel-date-end');
  const selLeader = container.querySelector('#rel-leader-select');

  const addChart = (Chart, id, cfg) => {
    const el = container.querySelector(`#${id}`);
    if (!el) return;
    const localPlugins = Array.isArray(cfg.plugins) ? [...cfg.plugins, amzDataLabelsPlugin] : [amzDataLabelsPlugin];
    charts.push(new Chart(el, { ...cfg, plugins: localPlugins }));
  };

  const card = (id, title, sub = '', full = false, empty = false) => `
    <div class="rounded-xl border border-slate-800 bg-slate-900 p-4 flex flex-col gap-2 ${full ? 'lg:col-span-2' : ''}">
      <div><h3 class="text-xs font-extrabold uppercase tracking-wider text-white">${esc(title)}</h3>${sub ? `<p class="text-[11px] text-slate-400">${esc(sub)}</p>` : ''}</div>
      ${empty
        ? `<div class="h-56 flex items-center justify-center rounded-lg bg-slate-950/60 border border-slate-800/80 text-xs text-slate-500">Sem registros para este gráfico no período/filtro selecionado.</div>`
        : `<div class="relative w-full ${full ? 'h-80' : 'h-64'}"><canvas id="${id}"></canvas></div>`}
    </div>`;

  const hBar = (Chart, id, entries, color) => {
    if (!entries.length) return;
    addChart(Chart, id, {
      type: 'bar',
      data: { labels: entries.map(e => e[0]), datasets: [{ data: entries.map(e => e[1]), backgroundColor: color, borderRadius: 4, maxBarThickness: 22 }] },
      options: {
        indexAxis: 'y', responsive: true, maintainAspectRatio: false, layout: { padding: { right: 42 } }, plugins: { legend: { display: false } },
        scales: { x: { grace: '12%', grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } }, y: { grid: { display: false }, ticks: { color: '#e2e8f0', font: { size: 10 } } } }
      }
    });
  };

  const doughnut = (Chart, id, stars, total) => {
    if (!total) return;
    addChart(Chart, id, {
      type: 'doughnut',
      data: { labels: Object.keys(stars), datasets: [{ data: Object.values(stars), backgroundColor: ['#22c55e', '#38bdf8', '#facc15', '#fb923c', '#ef4444'], borderColor: '#0f172a', borderWidth: 2 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: window.innerWidth < 640 ? 'bottom' : 'right', labels: { color: '#cbd5e1', font: { size: 11 }, boxWidth: 12 } } } }
    });
  };

  async function render(ds, myReq) {
    const Chart = await ensureChartJS();
    if (disposed || myReq !== requestId) return;
    clearCharts();
    lastDatesEl.innerHTML = renderLastDatesBar(ds.lastDates, ds.endISO);

    const kpis = `<div class="grid grid-cols-2 md:grid-cols-5 gap-3">${ds.kpis.map(k => `
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
        <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400 truncate">${esc(k.label)}</p>
        <p class="text-lg font-extrabold ${k.accent} mt-1 truncate">${esc(k.value)}</p>
        <p class="text-[10px] text-slate-400 mt-0.5 truncate">${esc(k.sub)}</p>
      </div>`).join('')}</div>`;

    const durationTooltip = {
      callbacks: { label: ctx => ctx.dataset.valueFormat === 'duration' ? `${ctx.dataset.label}: ${fmtHMS(ctx.parsed.y)}` : `${ctx.dataset.label}: ${Number(ctx.parsed.y).toLocaleString('pt-BR')}` }
    };

    if (ds.mode === 'chat') {
      const hasDaily = ds.daily.some(d => d.liq > 0 || d.tr > 0);
      const hasHour = Object.values(ds.byHour).some(v => v > 0);
      const sectorLabel = SECTORS.find(s => s.id === (ds.sector || activeSector))?.label || 'Helpdesk';
      const bs = ds.botSummary;
      const botStrip = (bs && bs.grandTotal > 0) ? `
        <div class="rounded-xl border border-violet-500/30 bg-slate-900 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-3 text-xs">
            <span class="px-2 py-0.5 rounded-md bg-violet-500/15 border border-violet-500/35 text-violet-300 font-bold text-[10px] uppercase tracking-wider">Humano × BOT</span>
            <span class="text-slate-200"><strong class="text-cyan-300">${bs.humanTotal.toLocaleString('pt-BR')}</strong> Humanos (${bs.humanPct.toFixed(1)}%)</span>
            <span class="text-slate-500">•</span>
            <span class="text-slate-200"><strong class="text-violet-300">${bs.botTotal.toLocaleString('pt-BR')}</strong> BOT SERVICE ACCOUNT (${bs.botPct.toFixed(1)}%)</span>
            ${bs.botRated > 0 ? `<span class="text-slate-500">•</span><span class="text-slate-300">Nota BOT: <strong class="text-emerald-300">${bs.botAvg.toFixed(2)} ★</strong> (${bs.botRated.toLocaleString('pt-BR')})</span>` : ''}
          </div>
          <div class="w-full sm:w-56 h-2 rounded-full bg-slate-800 overflow-hidden flex shrink-0">
            <div class="bg-cyan-400 h-full" style="width:${bs.humanPct.toFixed(1)}%" title="Humano"></div>
            <div class="bg-violet-400 h-full" style="width:${bs.botPct.toFixed(1)}%" title="BOT"></div>
          </div>
        </div>` : '';

      bodyEl.innerHTML = `${kpis}${botStrip}<div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        ${card('ch-main', `Atendimento Líquido × Transferência + TMA / 1º TMR (${sectorLabel})`, `Período: ${dayBR(ds.startISO)} a ${dayBR(ds.endISO)} • Tempos em duração (HH:MM:SS)`, true, !hasDaily)}
        ${card('ch-hour', 'Distribuição por Hora (07h às 22h)', 'Volume por faixa horária', false, !hasHour)}
        ${card('ch-stars', 'Avaliação (Estrelas)', 'Scores > 0 na aba CHAT NOTA', false, !ds.starsTotal)}
        ${card('ch-agent', 'Atendimento Chat por Agente', 'Líquido vs. Transferência', false, !ds.agentList.length)}
        ${card('ch-hub-ag', 'Atendimento Hubsoft por Agente', 'Registros na aba HUBSOFT', false, !ds.hub.agent.length)}
        ${card('ch-tab', 'Tabulação Chat (Top 10)', 'Coluna J da aba CHAT', false, !ds.byTab.length)}
        ${card('ch-hub-st', 'Status Hubsoft', 'Coluna O da aba HUBSOFT', false, !ds.hub.status.length)}
        ${card('ch-cid', 'Atendimento por Cidade Hubsoft (Top 10)', 'Demanda por município', false, !ds.hub.cidade.length)}
        ${card('ch-tipo', 'Tipo de Atendimento Hubsoft (Top 10)', 'Classificação dos chamados', false, !ds.hub.tipo.length)}
        ${card('ch-mot', 'Motivo de Fechamento Hubsoft (Top 10)', 'Causas de encerramento', false, !ds.hub.motivo.length)}
      </div>`;

      if (hasDaily) {
        const maxTmr = Math.max(...ds.daily.map(d => d.tmr), 1);
        addChart(Chart, 'ch-main', {
          type: 'bar',
          data: {
            labels: ds.daily.map(d => d.label),
            datasets: [
              { label: 'Atendimento Líquido', data: ds.daily.map(d => d.liq), backgroundColor: '#06b6d4', borderRadius: 4, yAxisID: 'y' },
              { label: 'Transferência', data: ds.daily.map(d => d.tr), backgroundColor: '#f59e0b', borderRadius: 4, yAxisID: 'y' },
              { label: 'TMA', data: ds.daily.map(d => d.tma), valueFormat: 'duration', labelPosition: 'top', type: 'line', borderColor: '#38bdf8', backgroundColor: '#38bdf8', borderWidth: 1.5, pointRadius: 2.5, tension: 0.3, yAxisID: 'y1' },
              { label: '1º TMR', data: ds.daily.map(d => d.tmr), valueFormat: 'duration', labelPosition: 'top', type: 'line', borderColor: '#10b981', backgroundColor: '#10b981', borderWidth: 1.5, pointRadius: 2.5, tension: 0.3, yAxisID: 'y2' }
            ]
          },
          options: {
            responsive: true, maintainAspectRatio: false, layout: { padding: { top: 24 } },
            plugins: { legend: { labels: { color: '#cbd5e1', font: { size: 11 } } }, tooltip: durationTooltip },
            scales: {
              x: { grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
              y: { position: 'left', grace: '20%', grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
              y1: { position: 'right', grace: '20%', grid: { display: false }, ticks: { color: '#38bdf8', font: { size: 10 }, callback: v => fmtHMS(v) } },
              y2: { display: false, min: 0, suggestedMax: Math.max(5, Math.ceil(maxTmr * 2.8)) }
            }
          }
        });
      }
      if (hasHour) {
        addChart(Chart, 'ch-hour', {
          type: 'bar',
          data: { labels: Object.keys(ds.byHour), datasets: [{ data: Object.values(ds.byHour), backgroundColor: '#06b6d4', borderRadius: 4 }] },
          options: { responsive: true, maintainAspectRatio: false, layout: { padding: { top: 20 } }, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false }, ticks: { color: '#94a3b8', font: { size: 10 } } }, y: { grace: '15%', grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } } } }
        });
      }
      doughnut(Chart, 'ch-stars', ds.stars, ds.starsTotal);
      if (ds.agentList.length) {
        addChart(Chart, 'ch-agent', {
          type: 'bar',
          data: { labels: ds.agentList.map(a => a[0]), datasets: [{ label: 'Líquido', data: ds.agentList.map(a => a[1].liq), backgroundColor: '#06b6d4', borderRadius: 4 }, { label: 'Transferência', data: ds.agentList.map(a => a[1].tr), backgroundColor: '#f59e0b', borderRadius: 4 }] },
          options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, layout: { padding: { right: 42 } }, plugins: { legend: { labels: { color: '#cbd5e1', font: { size: 10 } } } }, scales: { x: { grace: '12%', grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } }, y: { grid: { display: false }, ticks: { color: '#e2e8f0', font: { size: 10 } } } } }
        });
      }
      hBar(Chart, 'ch-hub-ag', ds.hub.agent, '#0ea5e9');
      hBar(Chart, 'ch-tab', ds.byTab, '#0891b2');
      hBar(Chart, 'ch-hub-st', ds.hub.status, '#6366f1');
      hBar(Chart, 'ch-cid', ds.hub.cidade, '#06b6d4');
      hBar(Chart, 'ch-tipo', ds.hub.tipo, '#38bdf8');
      hBar(Chart, 'ch-mot', ds.hub.motivo, '#0e7490');
    } else {
      const hasDaily = ds.daily.some(d => d.rec > 0 || d.efe > 0);
      bodyEl.innerHTML = `${kpis}<div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        ${card('ch-main', 'Atendimento Lig. Recebida e Efetuada + TMA', `Período: ${dayBR(ds.startISO)} a ${dayBR(ds.endISO)} • TMA em duração (HH:MM:SS)`, true, !hasDaily)}
        ${card('ch-stars', 'Avaliação (Estrelas)', 'Notas > 0 na aba LIG. NOTA', false, !ds.starsTotal)}
        ${card('ch-agent', 'Atendimento por Agente', 'Recebidas + Efetuadas', false, !ds.byAgent.length)}
        ${card('ch-hub-ag', 'Atendimento Hubsoft por Agente', 'Registros na aba HUBSOFT', false, !ds.hub.agent.length)}
        ${card('ch-tab', 'Tabulação (Top 10)', 'Aba LIG. TABULAÇÃO', false, !ds.byTab.length)}
        ${card('ch-cid', 'Atendimento por Cidade Hubsoft (Top 10)', 'Demanda por município', false, !ds.hub.cidade.length)}
        ${card('ch-tipo', 'Tipo de Atendimento Hubsoft (Top 10)', 'Classificação dos chamados', false, !ds.hub.tipo.length)}
        ${card('ch-mot', 'Motivo de Fechamento Hubsoft (Top 10)', 'Causas de encerramento', false, !ds.hub.motivo.length)}
      </div>`;

      if (hasDaily) {
        addChart(Chart, 'ch-main', {
          type: 'bar',
          data: {
            labels: ds.daily.map(d => d.label),
            datasets: [
              { label: 'Lig. Recebida', data: ds.daily.map(d => d.rec), backgroundColor: '#f97316', borderRadius: 4, yAxisID: 'y' },
              { label: 'Lig. Efetuada', data: ds.daily.map(d => d.efe), backgroundColor: '#2563eb', borderRadius: 4, yAxisID: 'y' },
              { label: 'TMA (Rec.)', data: ds.daily.map(d => d.tma), valueFormat: 'duration', labelPosition: 'top', type: 'line', borderColor: '#f43f5e', backgroundColor: '#f43f5e', borderWidth: 1.5, pointRadius: 2.5, tension: 0.3, yAxisID: 'y1' }
            ]
          },
          options: {
            responsive: true, maintainAspectRatio: false, layout: { padding: { top: 24 } },
            plugins: { legend: { labels: { color: '#cbd5e1', font: { size: 11 } } }, tooltip: durationTooltip },
            scales: {
              x: { grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
              y: { position: 'left', grace: '20%', grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
              y1: { position: 'right', grace: '20%', grid: { display: false }, ticks: { color: '#f43f5e', font: { size: 10 }, callback: v => fmtHMS(v) } }
            }
          }
        });
      }
      doughnut(Chart, 'ch-stars', ds.stars, ds.starsTotal);
      hBar(Chart, 'ch-agent', ds.byAgent, '#f97316');
      hBar(Chart, 'ch-hub-ag', ds.hub.agent, '#fb923c');
      hBar(Chart, 'ch-tab', ds.byTab, '#ea580c');
      hBar(Chart, 'ch-cid', ds.hub.cidade, '#f97316');
      hBar(Chart, 'ch-tipo', ds.hub.tipo, '#fb923c');
      hBar(Chart, 'ch-mot', ds.hub.motivo, '#c2410c');
    }
  }

  function syncButtons() {
    container.querySelectorAll('.rel-sec-btn').forEach(b => {
      const act = b.dataset.sector === activeSector;
      b.className = act
        ? 'rel-sec-btn px-3.5 py-2 text-xs transition border-b-2 border-sky-400 text-white font-semibold shrink-0'
        : 'rel-sec-btn px-3.5 py-2 text-xs transition border-b-2 border-transparent text-slate-400 hover:text-slate-200 font-medium shrink-0';
    });
    container.querySelectorAll('.rel-pre-btn').forEach(b => {
      const act = b.dataset.preset === activePreset;
      b.className = act ? 'rel-pre-btn px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-800 text-blue-300 border border-blue-500/60 transition' : 'rel-pre-btn px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800 transition';
    });
  }

  async function load(force = false) {
    syncButtons();
    alertEl.classList.add('hidden');

    // Snapshot imutável dos parâmetros da requisição (evita race condition e cache corrompido)
    const myReq = ++requestId;
    const reqSector = activeSector;
    const reqLeader = activeLeader;
    const reqStart = startISO;
    const reqEnd = endISO;

    const dateErr = validateDateRange(reqStart, reqEnd);
    if (dateErr) {
      alertEl.className = 'rounded-xl border border-amber-700 bg-amber-950/40 text-amber-200 px-4 py-3 text-xs';
      alertEl.textContent = dateErr;
      alertEl.classList.remove('hidden');
      return;
    }

    const cKey = `${CACHE_PREFIX}${reqSector}_${reqLeader}_${reqStart}_${reqEnd}`;
    const cached = !force ? readCache(cKey, CACHE_TTL_MS) : null;
    if (cached) {
      await render(cached, myReq);
      if (disposed || myReq !== requestId) return;
    } else {
      clearCharts();
      bodyEl.innerHTML = `<div class="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-xs text-slate-400">Carregando indicadores (${dayBR(reqStart)} a ${dayBR(reqEnd)})...</div>`;
    }

    try {
      const warns = [];
      let agentsBase = cachedAgentsBase;
      let agentsFailed = false;
      if (!agentsBase || !agentsBase.length || force) {
        try {
          agentsBase = await fetchAgentsBase(force);
          cachedAgentsBase = agentsBase;
        } catch (err) {
          agentsFailed = true;
          warns.push(`AGENTES BASE: ${err.message}`);
          agentsBase = [];
        }
      }
      if (disposed || myReq !== requestId) return;

      if (agentsFailed && reqSector !== 'todos') {
        alertEl.className = 'rounded-xl border border-amber-700 bg-amber-950/40 text-amber-200 px-4 py-3 text-xs';
        alertEl.innerHTML = `<strong>Atenção na leitura:</strong> ${esc(warns.join(' | '))}`;
        alertEl.classList.remove('hidden');
        if (!cached) {
          bodyEl.innerHTML = `<div class="rounded-xl border border-rose-800 bg-rose-950/40 p-5 text-xs text-rose-200"><strong>Não foi possível carregar a base de agentes.</strong> Tente clicar em "Atualizar".</div>`;
        }
        return;
      }

      const isTele = reqSector === 'teleoperadores';

      // 1) Tenta leitura instantânea direto do Firebase BI (bi_mensal)
      try {
        const reqBlocks = isTele ? ['ligRecebida', 'ligEfetuada'] : ['chat', 'chatNota', 'hubsoft'];
        const bi = await loadBiDocsForRange(reqStart, reqEnd, reqBlocks, force);
        if (disposed || myReq !== requestId) return;
        if (bi.available && bi.docs.length) {
          const lastDates = extractBiLastDates(bi.docs, isTele
            ? [
                { key: 'ligRecebida', label: 'Lig. Recebida ⚡' },
                { key: 'ligEfetuada', label: 'Lig. Efetuada ⚡' },
                { key: 'ligNota', label: 'Lig. Nota ⚡' },
                { key: 'ligTabulacao', label: 'Tabulação ⚡' },
                { key: 'hubsoft', label: 'Hubsoft ⚡' }
              ]
            : [
                { key: 'chat', label: 'Chat ⚡' },
                { key: 'chatNota', label: 'Chat Nota ⚡' },
                { key: 'hubsoft', label: 'Hubsoft ⚡' }
              ]);
          diagEl.innerHTML = `<p class="font-bold text-emerald-300 mb-1">⚡ Fonte: Firebase BI (${dayBR(reqStart)} a ${dayBR(reqEnd)})</p><div><strong class="text-emerald-300">AGENTES BASE:</strong> ${agentsBase.length} agentes • Meses lidos: ${esc(bi.months.join(', '))} (leitura instantânea sem Google Sheets)</div>`;
          const ds = isTele
            ? buildTeleDatasetFromBi(bi.docs, reqStart, reqEnd, reqLeader, agentsBase, lastDates)
            : buildChatDatasetFromBi(bi.docs, reqStart, reqEnd, reqSector, reqLeader, agentsBase, lastDates);
          if (agentsBase.length) writeCache(cKey, ds, { prefix: CACHE_PREFIX, maxEntries: 12 });
          await render(ds, myReq);
          return;
        }
      } catch { /* fallback silencioso para Google Sheets */ }

      const jobs = isTele
        ? [
            { k: 'ligRecebida', label: 'Lig. Recebida', s: SHEETS.ligRecebida, cols: 'A, B, C, E, G, J', d: 'A', di: 0, fullLocal: false },
            { k: 'ligEfetuada', label: 'Lig. Efetuada', s: SHEETS.ligEfetuada, cols: 'A, B, C, E', d: 'A', di: 0, fullLocal: false },
            { k: 'ligNota', label: 'Lig. Nota', s: SHEETS.ligNota, cols: 'A, B, C, E', d: 'A', di: 0, fullLocal: false },
            { k: 'ligTabulacao', label: 'Tabulação', s: SHEETS.ligTabulacao, cols: '*', d: 'A', di: 0, fullLocal: false },
            { k: 'hubsoft', label: 'Hubsoft', s: SHEETS.hubsoft, cols: '*', d: 'H', di: 7, fullLocal: false }
          ]
        : [
            { k: 'chat', label: 'Chat', s: SHEETS.chat, cols: 'A, C, F, J, P, R, S', d: 'C', di: 1, fullLocal: false },
            { k: 'chatNota', label: 'Chat Nota', s: SHEETS.chatNota, cols: 'A, C, U', d: 'C', di: 1, fullLocal: false },
            { k: 'hubsoft', label: 'Hubsoft', s: SHEETS.hubsoft, cols: '*', d: 'H', di: 7, fullLocal: false }
          ];

      const tables = {};
      const lastDates = [];
      const biErr = getLastBiError();
      const biNote = biErr && String(biErr).includes('permission')
        ? '<div class="text-amber-300"><strong>Firebase BI:</strong> Regras do Firestore pendentes para <code>bi_config</code>/<code>bi_mensal</code> (usando Google Sheets).</div>'
        : '<div class="text-slate-400"><strong>Fonte:</strong> Google Sheets (importe este mês em <em>Importar Dados (.xlsx)</em> para leitura instantânea via Firebase).</div>';
      const diagLines = [biNote, `<div><strong class="text-emerald-300">AGENTES BASE:</strong> ${agentsBase.length} agentes</div>`];
      let jobFailCount = 0;

      await Promise.all(jobs.map(async job => {
        try {
          const res = await fetchSheetSmart(job.s, job.cols, job.d, job.di, reqStart, reqEnd, { fullLocal: job.fullLocal, force });
          tables[job.k] = res.table;
          lastDates.push({ label: job.label, lastDateISO: res.meta.lastDateISO, invalidDates: res.meta.invalidDates });
          diagLines.push(`<div><strong class="text-blue-300">${esc(res.meta.sheetName)}:</strong> ${res.meta.rows} linhas • Última data: ${dayBR(res.meta.lastDateISO)} • Modo: ${res.meta.filteredServer ? 'Servidor' : 'Local'}</div>`);
        } catch (e) {
          jobFailCount++;
          warns.push(`${job.s}: ${e.message}`);
          tables[job.k] = { cols: [], rows: [] };
          lastDates.push({ label: job.label, lastDateISO: '' });
          diagLines.push(`<div class="text-rose-300"><strong>${esc(job.s)}:</strong> Falha (${esc(e.message)})</div>`);
        }
      }));

      if (disposed || myReq !== requestId) return;

      diagEl.innerHTML = `<p class="font-bold text-white mb-1">Status da Planilha (${dayBR(reqStart)} a ${dayBR(reqEnd)})</p>${diagLines.join('')}`;

      if (cached && jobFailCount === jobs.length) {
        alertEl.className = 'rounded-xl border border-amber-700 bg-amber-950/40 text-amber-200 px-4 py-3 text-xs';
        alertEl.innerHTML = `<strong>Exibindo dados em cache (falha ao atualizar):</strong> ${esc(warns.join(' | '))}`;
        alertEl.classList.remove('hidden');
        return;
      }

      const ds = isTele
        ? buildTeleDataset(tables, reqStart, reqEnd, reqLeader, agentsBase, lastDates)
        : buildChatDataset(tables, reqStart, reqEnd, reqSector, reqLeader, agentsBase, lastDates);

      if (!warns.length && agentsBase.length) {
        writeCache(cKey, ds, { prefix: CACHE_PREFIX, maxEntries: 12 });
      }
      await render(ds, myReq);
      if (disposed || myReq !== requestId) return;

      if (warns.length) {
        alertEl.className = 'rounded-xl border border-amber-700 bg-amber-950/40 text-amber-200 px-4 py-3 text-xs';
        alertEl.innerHTML = `<strong>Atenção na leitura:</strong> ${esc(warns.join(' | '))}`;
        alertEl.classList.remove('hidden');
      }
    } catch (e) {
      if (disposed || myReq !== requestId) return;
      if (!cached) bodyEl.innerHTML = `<div class="rounded-xl border border-rose-800 bg-rose-950/40 p-5 text-xs text-rose-200"><strong>Erro:</strong> ${esc(e.message)}</div>`;
    }
  }

  container.querySelector('#rel-sector-tabs').addEventListener('click', e => {
    const b = e.target.closest('.rel-sec-btn');
    if (b && b.dataset.sector !== activeSector) { activeSector = b.dataset.sector; load(false); }
  });
  selLeader.addEventListener('change', () => { activeLeader = selLeader.value; load(false); });
  container.querySelector('#rel-presets').addEventListener('click', e => {
    const b = e.target.closest('.rel-pre-btn');
    if (!b) return;
    activePreset = b.dataset.preset;
    const nowToday = toISO(new Date());
    const nowYesterday = addDaysISO(nowToday, -1);
    if (activePreset === 'diario') { startISO = nowYesterday; endISO = nowYesterday; }
    else if (activePreset === 'semanal') { startISO = addDaysISO(nowYesterday, -6); endISO = nowYesterday; }
    else if (activePreset === 'mensal') { startISO = addDaysISO(nowYesterday, -30); endISO = nowYesterday; }
    else if (activePreset === 'mes_atual') { startISO = `${nowToday.slice(0, 7)}-01`; endISO = nowToday; }
    inpStart.value = startISO; inpEnd.value = endISO; load(false);
  });
  container.querySelector('#rel-apply-dates').addEventListener('click', () => { activePreset = 'custom'; startISO = inpStart.value; endISO = inpEnd.value; load(false); });
  container.querySelector('#rel-diag-toggle').addEventListener('click', () => diagEl.classList.toggle('hidden'));
  container.querySelector('#rel-refresh').addEventListener('click', () => load(true));

  load(false);
}
