import {
  esc, norm, toISO, dayBR, addDaysISO, buildDateKeys,
  validateDateRange, fmtHMS, readCache, writeCache
} from './shared/utils.js';
import {
  SHEETS, BI_LEADERS, parseDate, isValidSheetYear, parseMins,
  cTxt, cNum, findColByLetter, findHeaderIdx, fetchAgentsBase, fetchSheetSmart,
  findAgentInfo, matchesLeader, matchesSector
} from './shared/sheets-api.js';
import { ensureChartJS, amzDataLabelsPlugin, destroyCharts } from './shared/chart-utils.js';
import { loadBiDocsForRange, computeBotVsHumanFromDocs } from './shared/bi-firebase.js';

const CACHE_PREFIX = 'amz_rel_lid_v8_';
const CACHE_TTL_MS = 15 * 60 * 1000;

const SECTORS = [
  { id: 'helpdesk', label: 'Helpdesk' },
  { id: 'teleoperadores', label: 'Teleoperadores' }
];

const LEADERS = BI_LEADERS.map(l => (
  l.id === 'TODOS' ? { id: 'TODOS', label: 'Todas' } : l
));

const topN = (obj, n = 10) => Object.entries(obj)
  .filter(([k, v]) => k && v > 0)
  .sort((a, b) => b[1] - a[1])
  .slice(0, n);

function classifyHubStatus(rawStatus) {
  const s = norm(rawStatus);
  if (!s) return null;
  if (s.includes('cancel') || s.includes('inval') || s.includes('duplic') || s.includes('exclu')) return null;
  if (s.includes('aguard')) return 'aguardando';
  if (s.includes('pendent') || s.includes('andament') || s.includes('abert') || s.includes('reabert') || s.includes('atras') || s.includes('fila')) {
    return 'pendente';
  }
  return 'resolvido';
}

function processHubsoft(hubTable, keySet, findAgent) {
  const cols = hubTable?.cols || [];
  const idxAg = findColByLetter(cols, 'A', 0);
  const idxDt = findColByLetter(cols, 'H', 7);
  const idxStatus = findColByLetter(cols, 'O', 14);
  const idxTipo = findHeaderIdx(cols, ['tipo', 'assunto', 'categoria']);
  const idxMotivo = findHeaderIdx(cols, ['motivo', 'fechamento', 'solucao']);

  const tipoMap = {};
  const motivoMap = {};
  let res = 0, pen = 0, agu = 0;

  (hubTable?.rows || []).forEach(r => {
    const dt = parseDate(r.c?.[idxDt]);
    if (!isValidSheetYear(dt) || !keySet.has(toISO(dt))) return;
    const st = findAgent(cTxt(r, idxAg));
    if (!st) return;

    const bucket = classifyHubStatus(cTxt(r, idxStatus));
    if (!bucket) return;
    st[bucket]++;
    if (bucket === 'resolvido') res++;
    else if (bucket === 'pendente') pen++;
    else agu++;

    const tp = cTxt(r, idxTipo);
    if (tp) tipoMap[tp] = (tipoMap[tp] || 0) + 1;

    const mt = cTxt(r, idxMotivo);
    if (mt) motivoMap[mt] = (motivoMap[mt] || 0) + 1;
  });

  return {
    res, pen, agu,
    total: res + pen + agu,
    tipo: topN(tipoMap, 10),
    motivo: topN(motivoMap, 10)
  };
}

function makeAgentLookup(agents, createStats) {
  const statsMap = {};
  agents.forEach(a => {
    statsMap[a.normNome] = createStats(a);
  });
  const resolve = (raw) => {
    const info = findAgentInfo(raw, agents);
    return info ? statsMap[info.normNome] || null : null;
  };
  return { statsMap, resolve };
}

function buildHelpdeskDataset(tables, agents, startISO, endISO, modeLabel) {
  const keys = buildDateKeys(startISO, endISO);
  const keySet = new Set(keys);
  const byDay = Object.fromEntries(keys.map(k => [k, { liq: 0, tr: 0, tmaS: 0, tmaC: 0 }]));
  const byHour = {};
  for (let h = 7; h <= 22; h++) byHour[`${String(h).padStart(2, '0')}h`] = 0;

  const { statsMap, resolve: findAgent } = makeAgentLookup(agents, a => ({
    nome: a.nome, lider: a.lider || '—',
    liq: 0, tr: 0, tmrS: 0, tmrC: 0, tmaS: 0, tmaC: 0,
    notaS: 0, notaC: 0, resolvido: 0, pendente: 0, aguardando: 0
  }));

  const tabMap = {};
  let totLiq = 0, totTr = 0, tmrS = 0, tmrC = 0, tmaS = 0, tmaC = 0;

  // CHAT: A(0), C(1), J(2), R(3), S(4)
  (tables.chat?.rows || []).forEach(r => {
    const dt = parseDate(r.c?.[1]);
    if (!isValidSheetYear(dt)) return;
    const dk = toISO(dt);
    if (!keySet.has(dk)) return;
    const st = findAgent(cTxt(r, 0));
    if (!st) return;

    const tab = cTxt(r, 2);
    const isTr = norm(tab).includes('transfer');
    const tmr = parseMins(r.c?.[3]);
    const tma = parseMins(r.c?.[4]);

    if (isTr) { byDay[dk].tr++; st.tr++; totTr++; }
    else { byDay[dk].liq++; st.liq++; totLiq++; }

    if (tab) tabMap[tab] = (tabMap[tab] || 0) + 1;

    const hr = dt.getHours();
    if (hr >= 7 && hr <= 22) byHour[`${String(hr).padStart(2, '0')}h`]++;

    if (tmr > 0) { st.tmrS += tmr; st.tmrC++; tmrS += tmr; tmrC++; }
    if (tma > 0) { byDay[dk].tmaS += tma; byDay[dk].tmaC++; st.tmaS += tma; st.tmaC++; tmaS += tma; tmaC++; }
  });

  // CHAT NOTA: A(0), C(1), U(2)
  const stars = { '5 Estrelas': 0, '4 Estrelas': 0, '3 Estrelas': 0, '2 Estrelas': 0, '1 Estrela': 0 };
  let notaS = 0, notaC = 0;
  (tables.chatNota?.rows || []).forEach(r => {
    const dt = parseDate(r.c?.[1]);
    if (!isValidSheetYear(dt) || !keySet.has(toISO(dt))) return;
    const st = findAgent(cTxt(r, 0));
    if (!st) return;
    let v = cNum(r, 2);
    if (v === null) { const m = cTxt(r, 2).match(/(?:^|[^\d])([1-5])(?:[.,]\d+)?(?:[^\d]|$)/); if (m) v = +m[1]; }
    if (v >= 1 && v <= 5) {
      const rd = Math.max(1, Math.min(5, Math.round(v)));
      stars[rd === 1 ? '1 Estrela' : `${rd} Estrelas`]++;
      st.notaS += v; st.notaC++; notaS += v; notaC++;
    }
  });

  const hub = processHubsoft(tables.hubsoft, keySet, findAgent);
  const rows = Object.values(statsMap).sort((a, b) => (b.liq + b.tr) - (a.liq + a.tr));
  const hubAgents = [...rows]
    .filter(r => (r.resolvido + r.pendente + r.aguardando) > 0)
    .sort((a, b) => (b.resolvido + b.pendente + b.aguardando) - (a.resolvido + a.pendente + a.aguardando));

  const bruto = totLiq + totTr;

  return {
    sector: 'helpdesk',
    startISO,
    endISO,
    modeLabel,
    kpis: [
      { label: 'Atendimento Líquido', value: totLiq.toLocaleString('pt-BR'), sub: `Bruto: ${bruto.toLocaleString('pt-BR')}`, accent: 'text-cyan-300' },
      { label: 'Transferências', value: totTr.toLocaleString('pt-BR'), sub: bruto ? `${((totTr / bruto) * 100).toFixed(1)}% do bruto` : '—', accent: 'text-amber-300' },
      { label: 'TMA Médio', value: fmtHMS(tmaC ? tmaS / tmaC : 0), sub: `1º TMR: ${fmtHMS(tmrC ? tmrS / tmrC : 0)}`, accent: 'text-blue-300' },
      { label: 'Nota Média (CSAT)', value: notaC ? `${(notaS / notaC).toFixed(2)} ★` : '—', sub: `${notaC} avaliações`, accent: 'text-emerald-300' },
      { label: 'Hubsoft Total', value: hub.total.toLocaleString('pt-BR'), sub: `Res: ${hub.res} • Pen: ${hub.pen} • Agu: ${hub.agu}`, accent: 'text-sky-300' }
    ],
    daily: keys.map(k => ({
      label: dayBR(k).slice(0, 5),
      bar1: byDay[k].liq,
      bar2: byDay[k].tr,
      tma: byDay[k].tmaC ? +(byDay[k].tmaS / byDay[k].tmaC).toFixed(2) : 0
    })),
    byHour,
    stars,
    starsTotal: notaC,
    byTab: topN(tabMap, 10),
    hubTipo: hub.tipo,
    hubMotivo: hub.motivo,
    hubAgents,
    rows
  };
}

function buildTeleDataset(tables, agents, startISO, endISO, modeLabel) {
  const keys = buildDateKeys(startISO, endISO);
  const keySet = new Set(keys);
  const byDay = Object.fromEntries(keys.map(k => [k, { rec: 0, efe: 0, tRecM: 0 }]));

  const { statsMap, resolve: findAgent } = makeAgentLookup(agents, a => ({
    nome: a.nome, lider: a.lider || '—',
    rec: 0, efe: 0, tRecM: 0, tEspM: 0,
    notaS: 0, notaC: 0, tab: 0,
    resolvido: 0, pendente: 0, aguardando: 0
  }));

  let totRec = 0, totEfe = 0, totRecM = 0, totEspM = 0, totTab = 0;

  // LIG. RECEBIDA: A(0), B(1), E(2), G(3), J(4)
  (tables.ligRecebida?.rows || []).forEach(r => {
    const dt = parseDate(r.c?.[0]);
    if (!isValidSheetYear(dt)) return;
    const dk = toISO(dt);
    if (!keySet.has(dk)) return;
    const st = findAgent(cTxt(r, 1));
    if (!st) return;
    const qty = cNum(r, 2) ?? 0;
    const tTot = parseMins(r.c?.[3]) || 0;
    const tEsp = parseMins(r.c?.[4]) || 0;
    if (qty > 0) { byDay[dk].rec += qty; st.rec += qty; totRec += qty; }
    if (tTot > 0) { byDay[dk].tRecM += tTot; st.tRecM += tTot; totRecM += tTot; }
    if (tEsp > 0) { st.tEspM += tEsp; totEspM += tEsp; }
  });

  // LIG. EFETUADA: A(0), B(1), E(2)
  (tables.ligEfetuada?.rows || []).forEach(r => {
    const dt = parseDate(r.c?.[0]);
    if (!isValidSheetYear(dt)) return;
    const dk = toISO(dt);
    if (!keySet.has(dk)) return;
    const st = findAgent(cTxt(r, 1));
    if (!st) return;
    const qty = cNum(r, 2) ?? 0;
    if (qty > 0) { byDay[dk].efe += qty; st.efe += qty; totEfe += qty; }
  });

  // LIG. NOTA: A(0), B(1), E(2)
  const stars = { '5 Estrelas': 0, '4 Estrelas': 0, '3 Estrelas': 0, '2 Estrelas': 0, '1 Estrela': 0 };
  let notaS = 0, notaC = 0;
  (tables.ligNota?.rows || []).forEach(r => {
    const dt = parseDate(r.c?.[0]);
    if (!isValidSheetYear(dt) || !keySet.has(toISO(dt))) return;
    const st = findAgent(cTxt(r, 1));
    if (!st) return;
    let v = cNum(r, 2);
    if (v === null) { const m = cTxt(r, 2).match(/(?:^|[^\d])([1-5])(?:[.,]\d+)?(?:[^\d]|$)/); if (m) v = +m[1]; }
    if (v >= 1 && v <= 5) {
      const rd = Math.max(1, Math.min(5, Math.round(v)));
      stars[rd === 1 ? '1 Estrela' : `${rd} Estrelas`]++;
      st.notaS += v; st.notaC++; notaS += v; notaC++;
    }
  });

  // LIG. TABULAÇÃO (detecção automática de Data, Agente e Nome da Tabulação)
  const tabTbl = tables.ligTabulacao || { cols: [], rows: [] };
  const tDateIdx = findHeaderIdx(tabTbl.cols, ['data', 'dia', 'inicio'], 0);
  const tAgIdx = findHeaderIdx(tabTbl.cols, ['agente', 'operador', 'atendente', 'usuario', 'nome'], 1);
  const tNameIdx = findHeaderIdx(tabTbl.cols, ['tabula', 'motivo', 'assunto', 'categoria']);
  const tabMap = {};
  (tabTbl.rows || []).forEach(r => {
    const dt = parseDate(r.c?.[tDateIdx]);
    if (!isValidSheetYear(dt) || !keySet.has(toISO(dt))) return;
    const st = findAgent(cTxt(r, tAgIdx));
    if (!st) return;
    st.tab++;
    totTab++;
    const lb = cTxt(r, tNameIdx);
    if (lb && !/^\d{2}\/\d{2}\/\d{4}/.test(lb)) tabMap[lb] = (tabMap[lb] || 0) + 1;
  });

  const hub = processHubsoft(tables.hubsoft, keySet, findAgent);
  const rows = Object.values(statsMap).sort((a, b) => (b.rec + b.efe) - (a.rec + a.efe));
  const hubAgents = [...rows]
    .filter(r => (r.resolvido + r.pendente + r.aguardando) > 0)
    .sort((a, b) => (b.resolvido + b.pendente + b.aguardando) - (a.resolvido + a.pendente + a.aguardando));

  const totLig = totRec + totEfe;
  const tmaPabx = totRec > 0 ? totRecM / totRec : 0;
  const tmeMedio = totRec > 0 ? totEspM / totRec : 0;

  return {
    sector: 'teleoperadores',
    startISO,
    endISO,
    modeLabel,
    kpis: [
      { label: 'Lig. Recebidas', value: totRec.toLocaleString('pt-BR'), sub: `TME Médio: ${fmtHMS(tmeMedio)}`, accent: 'text-orange-300' },
      { label: 'Lig. Efetuadas', value: totEfe.toLocaleString('pt-BR'), sub: `Total Ligações: ${totLig.toLocaleString('pt-BR')}`, accent: 'text-blue-300' },
      { label: 'TMA Médio (PABX)', value: fmtHMS(tmaPabx), sub: 'Apenas Ligações Recebidas', accent: 'text-rose-300' },
      { label: 'Nota / Tabulação', value: notaC ? `${(notaS / notaC).toFixed(2)} ★` : '—', sub: `${notaC} notas • ${totTab} tabul.`, accent: 'text-emerald-300' },
      { label: 'Hubsoft Total', value: hub.total.toLocaleString('pt-BR'), sub: `Res: ${hub.res} • Pen: ${hub.pen} • Agu: ${hub.agu}`, accent: 'text-sky-300' }
    ],
    daily: keys.map(k => ({
      label: dayBR(k).slice(0, 5),
      bar1: byDay[k].rec,
      bar2: byDay[k].efe,
      tma: byDay[k].rec > 0 ? +(byDay[k].tRecM / byDay[k].rec).toFixed(2) : 0
    })),
    byHour: null,
    stars,
    starsTotal: notaC,
    byTab: topN(tabMap, 10),
    hubTipo: hub.tipo,
    hubMotivo: hub.motivo,
    hubAgents,
    rows
  };
}

function processHubsoftFromBi(docs, keySet, findAgent) {
  const tipoMap = {};
  const motivoMap = {};
  let res = 0, pen = 0, agu = 0;

  docs.forEach(doc => {
    const dictAgents = doc?.dict?.agents || [];
    const agentStatByIdx = dictAgents.map(name => findAgent(name));
    const dTipo = doc?.dict?.hubTipo || [];
    const dMotivo = doc?.dict?.hubMotivo || [];

    Object.entries(doc?.blocks?.hubsoft?.days || {}).forEach(([dk, dayObj]) => {
      if (!keySet.has(dk)) return;
      Object.entries(dayObj.a || {}).forEach(([ai, arr]) => {
        const st = agentStatByIdx[Number(ai)];
        if (!st) return;
        const r = arr[1] || 0;
        const p = arr[2] || 0;
        const a = arr[3] || 0;
        st.resolvido += r; res += r;
        st.pendente += p; pen += p;
        st.aguardando += a; agu += a;
      });
      Object.entries(dayObj.tp || {}).forEach(([ai, counts]) => {
        if (!agentStatByIdx[Number(ai)]) return;
        Object.entries(counts || {}).forEach(([ti, c]) => {
          const lbl = dTipo[Number(ti)];
          if (lbl && c > 0) tipoMap[lbl] = (tipoMap[lbl] || 0) + c;
        });
      });
      Object.entries(dayObj.mt || {}).forEach(([ai, counts]) => {
        if (!agentStatByIdx[Number(ai)]) return;
        Object.entries(counts || {}).forEach(([mi, c]) => {
          const lbl = dMotivo[Number(mi)];
          if (lbl && c > 0) motivoMap[lbl] = (motivoMap[lbl] || 0) + c;
        });
      });
    });
  });

  return {
    res, pen, agu,
    total: res + pen + agu,
    tipo: topN(tipoMap, 10),
    motivo: topN(motivoMap, 10)
  };
}

function buildHelpdeskDatasetFromBi(docs, agents, startISO, endISO, modeLabel) {
  const keys = buildDateKeys(startISO, endISO);
  const keySet = new Set(keys);
  const byDay = Object.fromEntries(keys.map(k => [k, { liq: 0, tr: 0, tmaS: 0, tmaC: 0 }]));
  const byHour = {};
  for (let h = 7; h <= 22; h++) byHour[`${String(h).padStart(2, '0')}h`] = 0;

  const { statsMap, resolve: findAgent } = makeAgentLookup(agents, a => ({
    nome: a.nome, lider: a.lider || '—',
    liq: 0, tr: 0, tmrS: 0, tmrC: 0, tmaS: 0, tmaC: 0,
    notaS: 0, notaC: 0, resolvido: 0, pendente: 0, aguardando: 0
  }));

  const tabMap = {};
  let totLiq = 0, totTr = 0, tmrS = 0, tmrC = 0, tmaS = 0, tmaC = 0;
  const stars = { '5 Estrelas': 0, '4 Estrelas': 0, '3 Estrelas': 0, '2 Estrelas': 0, '1 Estrela': 0 };
  let notaS = 0, notaC = 0;

  docs.forEach(doc => {
    const dictAgents = doc?.dict?.agents || [];
    const agentStatByIdx = dictAgents.map(name => findAgent(name));
    const dTabs = doc?.dict?.chatTabs || [];

    Object.entries(doc?.blocks?.chat?.days || {}).forEach(([dk, dayObj]) => {
      if (!keySet.has(dk)) return;
      Object.entries(dayObj.a || {}).forEach(([ai, arr]) => {
        const st = agentStatByIdx[Number(ai)];
        if (!st) return;
        const aLiq = arr[0] || 0;
        const aTr = arr[1] || 0;
        byDay[dk].liq += aLiq; st.liq += aLiq; totLiq += aLiq;
        byDay[dk].tr += aTr; st.tr += aTr; totTr += aTr;
        if (arr[3] > 0) { st.tmrS += arr[2] || 0; st.tmrC += arr[3]; tmrS += arr[2] || 0; tmrC += arr[3]; }
        if (arr[5] > 0) { byDay[dk].tmaS += arr[4] || 0; byDay[dk].tmaC += arr[5]; st.tmaS += arr[4] || 0; st.tmaC += arr[5]; tmaS += arr[4] || 0; tmaC += arr[5]; }
      });
      Object.entries(dayObj.h || {}).forEach(([ai, hArr]) => {
        if (!agentStatByIdx[Number(ai)]) return;
        for (let idx = 0; idx < 16; idx++) {
          const c = hArr[idx] || 0;
          if (c > 0) byHour[`${String(idx + 7).padStart(2, '0')}h`] += c;
        }
      });
      Object.entries(dayObj.t || {}).forEach(([ai, tabCounts]) => {
        if (!agentStatByIdx[Number(ai)]) return;
        Object.entries(tabCounts || {}).forEach(([ti, c]) => {
          const lbl = dTabs[Number(ti)];
          if (lbl && c > 0) tabMap[lbl] = (tabMap[lbl] || 0) + c;
        });
      });
    });

    Object.entries(doc?.blocks?.chatNota?.days || {}).forEach(([dk, dayObj]) => {
      if (!keySet.has(dk)) return;
      Object.entries(dayObj.a || {}).forEach(([ai, arr]) => {
        const st = agentStatByIdx[Number(ai)];
        if (!st || !(arr[1] > 0)) return;
        st.notaS += arr[0] || 0; st.notaC += arr[1];
        notaS += arr[0] || 0; notaC += arr[1];
        stars['1 Estrela'] += arr[2] || 0;
        stars['2 Estrelas'] += arr[3] || 0;
        stars['3 Estrelas'] += arr[4] || 0;
        stars['4 Estrelas'] += arr[5] || 0;
        stars['5 Estrelas'] += arr[6] || 0;
      });
    });
  });

  const hub = processHubsoftFromBi(docs, keySet, findAgent);
  const rows = Object.values(statsMap).sort((a, b) => (b.liq + b.tr) - (a.liq + a.tr));
  const hubAgents = [...rows]
    .filter(r => (r.resolvido + r.pendente + r.aguardando) > 0)
    .sort((a, b) => (b.resolvido + b.pendente + b.aguardando) - (a.resolvido + a.pendente + a.aguardando));
  const bruto = totLiq + totTr;

  return {
    sector: 'helpdesk',
    source: 'firebase',
    startISO,
    endISO,
    modeLabel,
    botSummary: computeBotVsHumanFromDocs(docs, startISO, endISO),
    kpis: [
      { label: 'Atendimento Líquido', value: totLiq.toLocaleString('pt-BR'), sub: `Bruto: ${bruto.toLocaleString('pt-BR')}`, accent: 'text-cyan-300' },
      { label: 'Transferências', value: totTr.toLocaleString('pt-BR'), sub: bruto ? `${((totTr / bruto) * 100).toFixed(1)}% do bruto` : '—', accent: 'text-amber-300' },
      { label: 'TMA Médio', value: fmtHMS(tmaC ? tmaS / tmaC : 0), sub: `1º TMR: ${fmtHMS(tmrC ? tmrS / tmrC : 0)}`, accent: 'text-blue-300' },
      { label: 'Nota Média (CSAT)', value: notaC ? `${(notaS / notaC).toFixed(2)} ★` : '—', sub: `${notaC} avaliações`, accent: 'text-emerald-300' },
      { label: 'Hubsoft Total', value: hub.total.toLocaleString('pt-BR'), sub: `Res: ${hub.res} • Pen: ${hub.pen} • Agu: ${hub.agu}`, accent: 'text-sky-300' }
    ],
    daily: keys.map(k => ({
      label: dayBR(k).slice(0, 5),
      bar1: byDay[k].liq,
      bar2: byDay[k].tr,
      tma: byDay[k].tmaC ? +(byDay[k].tmaS / byDay[k].tmaC).toFixed(2) : 0
    })),
    byHour,
    stars,
    starsTotal: notaC,
    byTab: topN(tabMap, 10),
    hubTipo: hub.tipo,
    hubMotivo: hub.motivo,
    hubAgents,
    rows
  };
}

function buildTeleDatasetFromBi(docs, agents, startISO, endISO, modeLabel) {
  const keys = buildDateKeys(startISO, endISO);
  const keySet = new Set(keys);
  const byDay = Object.fromEntries(keys.map(k => [k, { rec: 0, efe: 0, tRecM: 0 }]));

  const { statsMap, resolve: findAgent } = makeAgentLookup(agents, a => ({
    nome: a.nome, lider: a.lider || '—',
    rec: 0, efe: 0, tRecM: 0, tEspM: 0,
    notaS: 0, notaC: 0, tab: 0,
    resolvido: 0, pendente: 0, aguardando: 0
  }));

  let totRec = 0, totEfe = 0, totRecM = 0, totEspM = 0, totTab = 0;
  const stars = { '5 Estrelas': 0, '4 Estrelas': 0, '3 Estrelas': 0, '2 Estrelas': 0, '1 Estrela': 0 };
  let notaS = 0, notaC = 0;
  const tabMap = {};

  docs.forEach(doc => {
    const dictAgents = doc?.dict?.agents || [];
    const agentStatByIdx = dictAgents.map(name => findAgent(name));
    const dLigTabs = doc?.dict?.ligTabs || [];

    Object.entries(doc?.blocks?.ligRecebida?.days || {}).forEach(([dk, dayObj]) => {
      if (!keySet.has(dk)) return;
      Object.entries(dayObj.a || {}).forEach(([ai, arr]) => {
        const st = agentStatByIdx[Number(ai)];
        if (!st) return;
        const qty = arr[0] || 0;
        const tTot = arr[1] || 0;
        const tEsp = arr[2] || 0;
        if (qty > 0) { byDay[dk].rec += qty; st.rec += qty; totRec += qty; }
        if (tTot > 0) { byDay[dk].tRecM += tTot; st.tRecM += tTot; totRecM += tTot; }
        if (tEsp > 0) { st.tEspM += tEsp; totEspM += tEsp; }
      });
    });

    Object.entries(doc?.blocks?.ligEfetuada?.days || {}).forEach(([dk, dayObj]) => {
      if (!keySet.has(dk)) return;
      Object.entries(dayObj.a || {}).forEach(([ai, qty]) => {
        const st = agentStatByIdx[Number(ai)];
        if (!st) return;
        const q = Number(qty) || 0;
        if (q > 0) { byDay[dk].efe += q; st.efe += q; totEfe += q; }
      });
    });

    Object.entries(doc?.blocks?.ligNota?.days || {}).forEach(([dk, dayObj]) => {
      if (!keySet.has(dk)) return;
      Object.entries(dayObj.a || {}).forEach(([ai, arr]) => {
        const st = agentStatByIdx[Number(ai)];
        if (!st || !(arr[1] > 0)) return;
        st.notaS += arr[0] || 0; st.notaC += arr[1];
        notaS += arr[0] || 0; notaC += arr[1];
        stars['1 Estrela'] += arr[2] || 0;
        stars['2 Estrelas'] += arr[3] || 0;
        stars['3 Estrelas'] += arr[4] || 0;
        stars['4 Estrelas'] += arr[5] || 0;
        stars['5 Estrelas'] += arr[6] || 0;
      });
    });

    Object.entries(doc?.blocks?.ligTabulacao?.days || {}).forEach(([dk, dayObj]) => {
      if (!keySet.has(dk)) return;
      Object.entries(dayObj.a || {}).forEach(([ai, qty]) => {
        const st = agentStatByIdx[Number(ai)];
        if (!st) return;
        const q = Number(qty) || 0;
        if (q > 0) { st.tab += q; totTab += q; }
      });
      Object.entries(dayObj.t || {}).forEach(([ai, counts]) => {
        if (!agentStatByIdx[Number(ai)]) return;
        Object.entries(counts || {}).forEach(([ti, c]) => {
          const lbl = dLigTabs[Number(ti)];
          if (lbl && c > 0) tabMap[lbl] = (tabMap[lbl] || 0) + c;
        });
      });
    });
  });

  const hub = processHubsoftFromBi(docs, keySet, findAgent);
  const rows = Object.values(statsMap).sort((a, b) => (b.rec + b.efe) - (a.rec + a.efe));
  const hubAgents = [...rows]
    .filter(r => (r.resolvido + r.pendente + r.aguardando) > 0)
    .sort((a, b) => (b.resolvido + b.pendente + b.aguardando) - (a.resolvido + a.pendente + a.aguardando));

  const totLig = totRec + totEfe;
  const tmaPabx = totRec > 0 ? totRecM / totRec : 0;
  const tmeMedio = totRec > 0 ? totEspM / totRec : 0;

  return {
    sector: 'teleoperadores',
    source: 'firebase',
    startISO,
    endISO,
    modeLabel,
    kpis: [
      { label: 'Lig. Recebidas', value: totRec.toLocaleString('pt-BR'), sub: `TME Médio: ${fmtHMS(tmeMedio)}`, accent: 'text-orange-300' },
      { label: 'Lig. Efetuadas', value: totEfe.toLocaleString('pt-BR'), sub: `Total Ligações: ${totLig.toLocaleString('pt-BR')}`, accent: 'text-blue-300' },
      { label: 'TMA Médio (PABX)', value: fmtHMS(tmaPabx), sub: 'Apenas Ligações Recebidas', accent: 'text-rose-300' },
      { label: 'Nota / Tabulação', value: notaC ? `${(notaS / notaC).toFixed(2)} ★` : '—', sub: `${notaC} notas • ${totTab} tabul.`, accent: 'text-emerald-300' },
      { label: 'Hubsoft Total', value: hub.total.toLocaleString('pt-BR'), sub: `Res: ${hub.res} • Pen: ${hub.pen} • Agu: ${hub.agu}`, accent: 'text-sky-300' }
    ],
    daily: keys.map(k => ({
      label: dayBR(k).slice(0, 5),
      bar1: byDay[k].rec,
      bar2: byDay[k].efe,
      tma: byDay[k].rec > 0 ? +(byDay[k].tRecM / byDay[k].rec).toFixed(2) : 0
    })),
    byHour: null,
    stars,
    starsTotal: notaC,
    byTab: topN(tabMap, 10),
    hubTipo: hub.tipo,
    hubMotivo: hub.motivo,
    hubAgents,
    rows
  };
}

let activeStop = null;

export function stopRelatorioLideranca() {
  if (activeStop) {
    activeStop();
    activeStop = null;
  }
}

export function initRelatorioLideranca(arg) {
  stopRelatorioLideranca();

  const container = (arg && arg.nodeType === 1) ? arg : arg?.container;
  if (!container) return;

  const todayISO = toISO(new Date());
  const yesterdayISO = addDaysISO(todayISO, -1);

  const state = {
    sector: 'helpdesk',
    viewMode: 'equipe',
    startISO: addDaysISO(yesterdayISO, -6),
    endISO: yesterdayISO,
    leader: 'TODOS',
    agent: ''
  };

  let agentsBase = [];
  let charts = [];
  let requestId = 0;
  let disposed = false;

  activeStop = () => {
    disposed = true;
    requestId++;
    destroyCharts(charts);
  };

  container.innerHTML = `
    <div class="space-y-4">
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5 space-y-3">
        <div class="flex flex-wrap items-end justify-between gap-2 border-b border-slate-800">
          <div id="lid-sector-tabs" class="flex items-center gap-1 overflow-x-auto overflow-y-hidden whitespace-nowrap amz-no-scrollbar max-w-full">
            ${SECTORS.map(s => `
              <button type="button" data-sector="${s.id}" class="lid-sec-btn px-3.5 py-2 text-xs transition shrink-0">${esc(s.label)}</button>
            `).join('')}
          </div>

          <div class="pb-2">
            <button id="lid-refresh" type="button" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
              Atualizar
            </button>
          </div>
        </div>

        <div class="flex flex-wrap items-end gap-2">
          <div class="flex items-end gap-1.5">
            <div>
              <label for="lid-start" class="block text-[10px] font-bold uppercase text-slate-400 mb-0.5">Início</label>
              <input id="lid-start" type="date" value="${state.startISO}" class="w-[126px] h-8 px-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100" />
            </div>
            <span class="text-[11px] text-slate-500 pb-1.5">a</span>
            <div>
              <label for="lid-end" class="block text-[10px] font-bold uppercase text-slate-400 mb-0.5">Fim</label>
              <input id="lid-end" type="date" value="${state.endISO}" class="w-[126px] h-8 px-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100" />
            </div>
          </div>
          <button id="lid-apply" type="button" class="h-8 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white transition">
            Aplicar
          </button>

          <div class="hidden sm:block h-7 w-px bg-slate-800 mx-0.5"></div>

          <div>
            <label for="lid-view-mode" class="block text-[10px] font-bold uppercase text-slate-400 mb-0.5">Exibição</label>
            <select id="lid-view-mode" class="w-[106px] h-8 px-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100">
              <option value="equipe" selected>Equipe</option>
              <option value="individual">Individual</option>
            </select>
          </div>
          <div>
            <label for="lid-leader" class="block text-[10px] font-bold uppercase text-slate-400 mb-0.5">Liderança</label>
            <select id="lid-leader" class="w-[136px] h-8 px-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100">
              ${LEADERS.map(l => `<option value="${l.id}">${esc(l.label)}</option>`).join('')}
            </select>
          </div>
          <div id="lid-agent-wrap" class="hidden">
            <label for="lid-agent" class="block text-[10px] font-bold uppercase text-slate-400 mb-0.5">Operador</label>
            <select id="lid-agent" class="w-[170px] h-8 px-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100"></select>
          </div>
        </div>
      </div>

      <div id="lid-body" class="space-y-4"></div>
    </div>
  `;

  const bodyEl = container.querySelector('#lid-body');
  const inpStart = container.querySelector('#lid-start');
  const inpEnd = container.querySelector('#lid-end');
  const selViewMode = container.querySelector('#lid-view-mode');
  const selLeader = container.querySelector('#lid-leader');
  const agentWrap = container.querySelector('#lid-agent-wrap');
  const selAgent = container.querySelector('#lid-agent');

  function syncButtons() {
    agentWrap.classList.toggle('hidden', state.viewMode !== 'individual');

    container.querySelectorAll('.lid-sec-btn').forEach(b => {
      const act = b.dataset.sector === state.sector;
      b.className = act
        ? 'lid-sec-btn px-3.5 py-2 text-xs transition border-b-2 border-sky-400 text-white font-semibold shrink-0'
        : 'lid-sec-btn px-3.5 py-2 text-xs transition border-b-2 border-transparent text-slate-400 hover:text-slate-200 font-medium shrink-0';
    });
  }

  function populateAgentSelect(sectorAgents, leaderFilter) {
    const filtered = sectorAgents.filter(a => matchesLeader(a.normLider, leaderFilter));
    if (!filtered.length) {
      selAgent.innerHTML = '<option value="">Nenhum operador encontrado</option>';
      state.agent = '';
      return filtered;
    }

    selAgent.innerHTML = filtered
      .map(a => `<option value="${esc(a.normNome)}">${esc(a.nome)}</option>`)
      .join('');

    if (filtered.some(a => a.normNome === state.agent)) {
      selAgent.value = state.agent;
    } else {
      state.agent = filtered[0].normNome;
      selAgent.value = state.agent;
    }
    return filtered;
  }

  function renderHBar(Chart, canvasId, entries, color) {
    const el = container.querySelector(`#${canvasId}`);
    if (!el || !entries.length) return;
    charts.push(new Chart(el, {
      type: 'bar',
      plugins: [amzDataLabelsPlugin],
      data: {
        labels: entries.map(e => e[0]),
        datasets: [{ data: entries.map(e => e[1]), backgroundColor: color, borderRadius: 4, maxBarThickness: 22 }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { right: 48 } },
        plugins: { legend: { display: false }, datalabels: { display: false } },
        scales: {
          x: { grace: '12%', grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
          y: { grid: { display: false }, ticks: { color: '#e2e8f0', font: { size: 10 } } }
        }
      }
    }));
  }

  async function renderDashboard(ds, myReq) {
    const Chart = await ensureChartJS();
    if (disposed || myReq !== requestId) return;
    destroyCharts(charts);

    const isHd = ds.sector === 'helpdesk';
    const hasDaily = ds.daily.some(d => d.bar1 > 0 || d.bar2 > 0);
    const hasHub = ds.hubAgents.length > 0;
    const hasHour = Boolean(ds.byHour && Object.values(ds.byHour).some(v => v > 0));
    const hubHeight = Math.max(220, ds.hubAgents.length * 36 + 64);
    const rankingBarColor = isHd ? '#06b6d4' : '#f97316';

    const kpiHtml = `
      <div class="grid grid-cols-2 md:grid-cols-5 gap-3">
        ${ds.kpis.map(k => `
          <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
            <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400 truncate">${esc(k.label)}</p>
            <p class="text-lg font-extrabold ${k.accent} mt-1 truncate">${esc(k.value)}</p>
            <p class="text-[10px] text-slate-400 mt-0.5 truncate">${esc(k.sub)}</p>
          </div>`).join('')}
      </div>
    `;

    const chartCard = (id, title, sub, hasData, emptyMsg = 'Sem registros para este filtro.', heightClass = 'h-64') => `
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-2">
        <div>
          <h3 class="text-xs font-extrabold uppercase tracking-wider text-white">${esc(title)}</h3>
          <p class="text-[11px] text-slate-400">${esc(sub)}</p>
        </div>
        ${hasData
          ? `<div class="relative w-full ${heightClass}"><canvas id="${id}"></canvas></div>`
          : `<div class="h-56 flex items-center justify-center rounded-lg bg-slate-950/60 border border-slate-800 text-xs text-slate-500 text-center px-4">${esc(emptyMsg)}</div>`
        }
      </div>
    `;

    const tableHtml = isHd
      ? `
        <table class="w-full text-left border-collapse text-xs">
          <thead>
            <tr class="bg-slate-800/80 text-slate-300 text-[10px] uppercase">
              <th class="py-2.5 px-3">Operador</th>
              <th class="py-2.5 px-2">Liderança</th>
              <th class="py-2.5 px-2 text-right">Líquido</th>
              <th class="py-2.5 px-2 text-right">Transf.</th>
              <th class="py-2.5 px-2 text-center">1º TMR</th>
              <th class="py-2.5 px-2 text-center">TMA Médio</th>
              <th class="py-2.5 px-2 text-center">Nota (CSAT)</th>
              <th class="py-2.5 px-2 text-right text-emerald-300">Resolvido</th>
              <th class="py-2.5 px-2 text-right text-amber-300">Pendente</th>
              <th class="py-2.5 px-2 text-right text-sky-300">Aguardando</th>
              <th class="py-2.5 px-3 text-right">Total Hubsoft</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/80">
            ${ds.rows.map(r => {
              const hubTot = r.resolvido + r.pendente + r.aguardando;
              return `
                <tr class="hover:bg-slate-800/40">
                  <td class="py-2 px-3 font-semibold text-white whitespace-nowrap">${esc(r.nome)}</td>
                  <td class="py-2 px-2 text-slate-400 whitespace-nowrap">${esc(r.lider)}</td>
                  <td class="py-2 px-2 text-right font-bold text-cyan-300">${r.liq}</td>
                  <td class="py-2 px-2 text-right text-amber-300">${r.tr}</td>
                  <td class="py-2 px-2 text-center text-slate-300">${fmtHMS(r.tmrC ? r.tmrS / r.tmrC : 0)}</td>
                  <td class="py-2 px-2 text-center text-blue-300">${fmtHMS(r.tmaC ? r.tmaS / r.tmaC : 0)}</td>
                  <td class="py-2 px-2 text-center text-emerald-300">${r.notaC ? `${(r.notaS / r.notaC).toFixed(2)} (${r.notaC})` : '—'}</td>
                  <td class="py-2 px-2 text-right text-emerald-300">${r.resolvido}</td>
                  <td class="py-2 px-2 text-right text-amber-300">${r.pendente}</td>
                  <td class="py-2 px-2 text-right text-sky-300">${r.aguardando}</td>
                  <td class="py-2 px-3 text-right font-extrabold text-white">${hubTot}</td>
                </tr>`;
            }).join('')}
          </tbody>
        </table>`
      : `
        <table class="w-full text-left border-collapse text-xs">
          <thead>
            <tr class="bg-slate-800/80 text-slate-300 text-[10px] uppercase">
              <th class="py-2.5 px-3">Teleoperador</th>
              <th class="py-2.5 px-2">Liderança</th>
              <th class="py-2.5 px-2 text-right">Recebidas</th>
              <th class="py-2.5 px-2 text-right">Efetuadas</th>
              <th class="py-2.5 px-2 text-center">TMA (Rec.)</th>
              <th class="py-2.5 px-2 text-center">Nota (CSAT)</th>
              <th class="py-2.5 px-2 text-right">Tabul.</th>
              <th class="py-2.5 px-2 text-right text-emerald-300">Resolvido</th>
              <th class="py-2.5 px-2 text-right text-amber-300">Pendente</th>
              <th class="py-2.5 px-2 text-right text-sky-300">Aguardando</th>
              <th class="py-2.5 px-3 text-right">Total Hubsoft</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/80">
            ${ds.rows.map(r => {
              const hubTot = r.resolvido + r.pendente + r.aguardando;
              return `
                <tr class="hover:bg-slate-800/40">
                  <td class="py-2 px-3 font-semibold text-white whitespace-nowrap">${esc(r.nome)}</td>
                  <td class="py-2 px-2 text-slate-400 whitespace-nowrap">${esc(r.lider)}</td>
                  <td class="py-2 px-2 text-right font-bold text-orange-300">${r.rec}</td>
                  <td class="py-2 px-2 text-right font-bold text-blue-300">${r.efe}</td>
                  <td class="py-2 px-2 text-center text-rose-300">${fmtHMS(r.rec > 0 ? r.tRecM / r.rec : 0)}</td>
                  <td class="py-2 px-2 text-center text-emerald-300">${r.notaC ? `${(r.notaS / r.notaC).toFixed(2)} (${r.notaC})` : '—'}</td>
                  <td class="py-2 px-2 text-right text-amber-300">${r.tab}</td>
                  <td class="py-2 px-2 text-right text-emerald-300">${r.resolvido}</td>
                  <td class="py-2 px-2 text-right text-amber-300">${r.pendente}</td>
                  <td class="py-2 px-2 text-right text-sky-300">${r.aguardando}</td>
                  <td class="py-2 px-3 text-right font-extrabold text-white">${hubTot}</td>
                </tr>`;
            }).join('')}
          </tbody>
        </table>`;

    const bs = ds.botSummary;
    const botStrip = (isHd && bs && bs.grandTotal > 0) ? `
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

    bodyEl.innerHTML = `
      ${kpiHtml}
      ${botStrip}

      <div class="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-2">
        <div>
          <h3 class="text-xs font-extrabold uppercase tracking-wider text-white">Atendimentos vs TMA</h3>
          <p class="text-[11px] text-slate-400">
            Modo: ${esc(ds.modeLabel)} • Período: ${dayBR(ds.startISO)} a ${dayBR(ds.endISO)} • ${isHd ? 'Helpdesk (Seg–Dom)' : 'Teleoperadores (TMA padrão PABX — Recebidas)'}${ds.source === 'firebase' ? ' • ⚡ Firebase BI' : ''}
          </p>
        </div>
        ${hasDaily
          ? `<div class="relative w-full h-80"><canvas id="lid-ch-daily"></canvas></div>`
          : `<div class="h-56 flex items-center justify-center rounded-lg bg-slate-950/60 border border-slate-800 text-xs text-slate-500">Sem atendimentos registrados neste período.</div>`
        }
      </div>

      ${isHd
        ? chartCard('lid-ch-hour', 'Distribuição de Atendimento por Hora (07h às 22h)', `Volume horário — ${ds.modeLabel}`, hasHour, 'Sem registros horários neste período.', 'h-64')
        : chartCard('lid-ch-hour', 'Distribuição de Atendimento por Hora (07h às 22h)', 'Indisponível para Teleoperadores', false, 'As abas LIG. RECEBIDA e LIG. EFETUADA consolidam apenas totais diários (sem horário por ligação).')
      }

      <div class="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-2">
        <div>
          <h3 class="text-xs font-extrabold uppercase tracking-wider text-white">Operadores × Status Hubsoft</h3>
          <p class="text-[11px] text-slate-400">Resolvido, Pendente e Aguardando (${esc(ds.modeLabel)})</p>
        </div>
        ${hasHub
          ? `<div class="relative w-full" style="height:${hubHeight}px"><canvas id="lid-ch-hub"></canvas></div>`
          : `<div class="h-56 flex items-center justify-center rounded-lg bg-slate-950/60 border border-slate-800 text-xs text-slate-500">Sem registros Hubsoft para este filtro.</div>`
        }
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        ${chartCard('lid-ch-stars', 'Avaliação (Notas)', `${isHd ? 'Aba CHAT NOTA' : 'Aba LIG. NOTA'} • Total: ${ds.starsTotal} avaliações`, ds.starsTotal > 0, 'Sem avaliações registradas neste período.', 'h-72')}
        ${chartCard('lid-ch-tab', 'Tabulações (Top 10)', isHd ? 'Coluna J da aba CHAT' : 'Aba LIG. TABULAÇÃO', ds.byTab.length > 0, 'Sem tabulações registradas neste período.', 'h-72')}
        ${chartCard('lid-ch-tipo', 'Tipo de Atendimento (Hubsoft — Top 10)', `Classificação dos chamados (${ds.modeLabel})`, ds.hubTipo.length > 0, 'Sem registros de tipo de atendimento no Hubsoft.', 'h-72')}
        ${chartCard('lid-ch-motivo', 'Motivo de Fechamento (Hubsoft — Top 10)', `Causas de encerramento (${ds.modeLabel})`, ds.hubMotivo.length > 0, 'Sem registros de motivo de fechamento no Hubsoft.', 'h-72')}
      </div>

      <div class="rounded-xl border border-slate-800 bg-slate-900 overflow-x-auto">${tableHtml}</div>
    `;

    if (hasDaily) {
      const lineColor = isHd ? '#38bdf8' : '#f43f5e';
      charts.push(new Chart(container.querySelector('#lid-ch-daily'), {
        type: 'bar',
        plugins: [amzDataLabelsPlugin],
        data: {
          labels: ds.daily.map(d => d.label),
          datasets: [
            {
              label: isHd ? 'Líquido' : 'Lig. Recebida',
              data: ds.daily.map(d => d.bar1),
              backgroundColor: isHd ? '#06b6d4' : '#f97316',
              borderRadius: 4,
              yAxisID: 'y'
            },
            {
              label: isHd ? 'Transferência' : 'Lig. Efetuada',
              data: ds.daily.map(d => d.bar2),
              backgroundColor: isHd ? '#f59e0b' : '#2563eb',
              borderRadius: 4,
              yAxisID: 'y'
            },
            {
              label: isHd ? 'TMA' : 'TMA (Rec.)',
              data: ds.daily.map(d => d.tma),
              valueFormat: 'duration',
              type: 'line',
              borderColor: lineColor,
              backgroundColor: lineColor,
              borderWidth: 1.5,
              pointRadius: 2.5,
              tension: 0.3,
              yAxisID: 'y1'
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          layout: { padding: { top: 24 } },
          plugins: {
            legend: { labels: { color: '#cbd5e1', font: { size: 11 } } },
            datalabels: { display: false },
            tooltip: {
              callbacks: {
                label: ctx => ctx.dataset.valueFormat === 'duration'
                  ? `${ctx.dataset.label}: ${fmtHMS(ctx.parsed.y)}`
                  : `${ctx.dataset.label}: ${Number(ctx.parsed.y).toLocaleString('pt-BR')}`
              }
            }
          },
          scales: {
            x: { grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
            y: { position: 'left', grace: '20%', grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
            y1: { position: 'right', grace: '20%', grid: { display: false }, ticks: { color: lineColor, font: { size: 10 }, callback: v => fmtHMS(v) } }
          }
        }
      }));
    }

    if (isHd && hasHour) {
      charts.push(new Chart(container.querySelector('#lid-ch-hour'), {
        type: 'bar',
        plugins: [amzDataLabelsPlugin],
        data: {
          labels: Object.keys(ds.byHour),
          datasets: [{ data: Object.values(ds.byHour), backgroundColor: '#06b6d4', borderRadius: 4 }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          layout: { padding: { top: 20 } },
          plugins: { legend: { display: false }, datalabels: { display: false } },
          scales: {
            x: { grid: { display: false }, ticks: { color: '#94a3b8', font: { size: 10 } } },
            y: { grace: '15%', grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } }
          }
        }
      }));
    }

    if (hasHub) {
      charts.push(new Chart(container.querySelector('#lid-ch-hub'), {
        type: 'bar',
        plugins: [amzDataLabelsPlugin],
        data: {
          labels: ds.hubAgents.map(a => a.nome),
          datasets: [
            { label: 'Resolvido', data: ds.hubAgents.map(a => a.resolvido), backgroundColor: '#22c55e', borderRadius: 3, maxBarThickness: 22 },
            { label: 'Pendente', data: ds.hubAgents.map(a => a.pendente), backgroundColor: '#f59e0b', borderRadius: 3, maxBarThickness: 22 },
            { label: 'Aguardando', data: ds.hubAgents.map(a => a.aguardando), backgroundColor: '#38bdf8', borderRadius: 3, maxBarThickness: 22 }
          ]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          layout: { padding: { right: 54 } },
          plugins: {
            legend: { labels: { color: '#cbd5e1', font: { size: 11 } } },
            datalabels: { display: false }
          },
          scales: {
            x: { stacked: true, grace: '12%', grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
            y: { stacked: true, grid: { display: false }, ticks: { color: '#e2e8f0', font: { size: 10 } } }
          }
        }
      }));
    }

    if (ds.starsTotal > 0) {
      const starEntries = Object.entries(ds.stars);
      charts.push(new Chart(container.querySelector('#lid-ch-stars'), {
        type: 'pie',
        plugins: [amzDataLabelsPlugin],
        data: {
          labels: starEntries.map(([k, v]) => `${k}: ${v}`),
          datasets: [{
            data: starEntries.map(([, v]) => v),
            backgroundColor: ['#22c55e', '#38bdf8', '#facc15', '#fb923c', '#ef4444'],
            borderColor: '#0f172a',
            borderWidth: 2
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            datalabels: { display: false },
            legend: { position: window.innerWidth < 640 ? 'bottom' : 'right', labels: { color: '#cbd5e1', font: { size: 11 }, boxWidth: 12 } },
            tooltip: {
              callbacks: {
                label: ctx => {
                  const val = Number(ctx.parsed) || 0;
                  const pct = ds.starsTotal ? ((val / ds.starsTotal) * 100).toFixed(1) : '0.0';
                  return `${ctx.label} (${pct}%)`;
                }
              }
            }
          }
        }
      }));
    }

    renderHBar(Chart, 'lid-ch-tab', ds.byTab, rankingBarColor);
    renderHBar(Chart, 'lid-ch-tipo', ds.hubTipo, rankingBarColor);
    renderHBar(Chart, 'lid-ch-motivo', ds.hubMotivo, rankingBarColor);
  }

  async function load(force = false) {
    const myReq = ++requestId;
    const reqSector = state.sector;
    const reqStart = inpStart.value;
    const reqEnd = inpEnd.value;
    const reqViewMode = selViewMode.value;
    const reqLeader = selLeader.value;

    state.startISO = reqStart;
    state.endISO = reqEnd;
    state.viewMode = reqViewMode;
    state.leader = reqLeader;
    syncButtons();

    const dateErr = validateDateRange(reqStart, reqEnd);
    if (dateErr) {
      destroyCharts(charts);
      bodyEl.innerHTML = `<div class="rounded-xl border border-amber-700 bg-amber-950/40 p-4 text-xs text-amber-200">${esc(dateErr)}</div>`;
      return;
    }

    destroyCharts(charts);
    bodyEl.innerHTML = `<div class="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-xs text-slate-400">Carregando Relatório Liderança — ${reqSector === 'helpdesk' ? 'Helpdesk' : 'Teleoperadores'} (${dayBR(reqStart)} a ${dayBR(reqEnd)})...</div>`;

    try {
      if (!agentsBase.length || force) {
        agentsBase = await fetchAgentsBase(force);
      }
      if (disposed || myReq !== requestId) return;

      const sectorAgents = agentsBase.filter(a => matchesSector(a.normFuncao, reqSector));
      const leaderFiltered = populateAgentSelect(sectorAgents, reqLeader);

      let targetAgents = leaderFiltered;
      let effectiveAgentKey = 'TODOS';
      if (reqViewMode === 'individual') {
        state.agent = selAgent.value;
        effectiveAgentKey = state.agent || 'NONE';
        targetAgents = leaderFiltered.filter(a => a.normNome === state.agent);
      }

      const cKey = `${CACHE_PREFIX}${reqSector}_${reqViewMode}_${reqLeader}_${effectiveAgentKey}_${reqStart}_${reqEnd}`;
      const cached = !force ? readCache(cKey, CACHE_TTL_MS) : null;
      if (cached) {
        await renderDashboard(cached, myReq);
        return;
      }

      const modeLabel = reqViewMode === 'individual'
        ? `INDIVIDUAL • ${targetAgents[0]?.nome || 'SEM OPERADOR'}`
        : (reqLeader !== 'TODOS' ? `EQUIPE ${reqLeader}` : 'EQUIPE');

      let ds = null;
      try {
        const reqBlocks = reqSector === 'helpdesk' ? ['chat', 'chatNota', 'hubsoft'] : ['ligRecebida', 'ligEfetuada'];
        const bi = await loadBiDocsForRange(reqStart, reqEnd, reqBlocks, force);
        if (disposed || myReq !== requestId) return;
        if (bi.available && bi.docs.length) {
          ds = reqSector === 'helpdesk'
            ? buildHelpdeskDatasetFromBi(bi.docs, targetAgents, reqStart, reqEnd, modeLabel)
            : buildTeleDatasetFromBi(bi.docs, targetAgents, reqStart, reqEnd, modeLabel);
        }
      } catch { /* fallback silencioso para Google Sheets */ }

      if (!ds && reqSector === 'helpdesk') {
        const [chatRes, chatNotaRes, hubRes] = await Promise.all([
          fetchSheetSmart(SHEETS.chat, 'A, C, J, R, S', 'C', 1, reqStart, reqEnd, { force }),
          fetchSheetSmart(SHEETS.chatNota, 'A, C, U', 'C', 1, reqStart, reqEnd, { force }),
          fetchSheetSmart(SHEETS.hubsoft, '*', 'H', 7, reqStart, reqEnd, { force })
        ]);
        if (disposed || myReq !== requestId) return;
        ds = buildHelpdeskDataset(
          { chat: chatRes.table, chatNota: chatNotaRes.table, hubsoft: hubRes.table },
          targetAgents,
          reqStart,
          reqEnd,
          modeLabel
        );
      } else if (!ds) {
        const [recRes, efeRes, tabRes, notaRes, hubRes] = await Promise.all([
          fetchSheetSmart(SHEETS.ligRecebida, 'A, B, E, G, J', 'A', 0, reqStart, reqEnd, { force }),
          fetchSheetSmart(SHEETS.ligEfetuada, 'A, B, E', 'A', 0, reqStart, reqEnd, { force }),
          fetchSheetSmart(SHEETS.ligTabulacao, '*', 'A', 0, reqStart, reqEnd, { force }),
          fetchSheetSmart(SHEETS.ligNota, 'A, B, E', 'A', 0, reqStart, reqEnd, { force }),
          fetchSheetSmart(SHEETS.hubsoft, '*', 'H', 7, reqStart, reqEnd, { force })
        ]);
        if (disposed || myReq !== requestId) return;
        ds = buildTeleDataset(
          {
            ligRecebida: recRes.table,
            ligEfetuada: efeRes.table,
            ligTabulacao: tabRes.table,
            ligNota: notaRes.table,
            hubsoft: hubRes.table
          },
          targetAgents,
          reqStart,
          reqEnd,
          modeLabel
        );
      }

      writeCache(cKey, ds, { prefix: CACHE_PREFIX, maxEntries: 12 });
      await renderDashboard(ds, myReq);
    } catch (err) {
      if (disposed || myReq !== requestId) return;
      bodyEl.innerHTML = `<div class="rounded-xl border border-rose-800 bg-rose-950/40 p-5 text-xs text-rose-200"><strong>Erro ao carregar Relatório Liderança:</strong> ${esc(err.message)}</div>`;
    }
  }

  container.querySelector('#lid-sector-tabs').addEventListener('click', e => {
    const b = e.target.closest('.lid-sec-btn');
    if (b && b.dataset.sector !== state.sector) {
      state.sector = b.dataset.sector;
      state.agent = '';
      load(false);
    }
  });

  selViewMode.addEventListener('change', () => {
    state.viewMode = selViewMode.value;
    load(false);
  });

  selLeader.addEventListener('change', () => {
    state.leader = selLeader.value;
    state.agent = '';
    load(false);
  });

  selAgent.addEventListener('change', () => {
    state.agent = selAgent.value;
    load(false);
  });

  const onDateKey = (e) => { if (e.key === 'Enter') load(false); };
  inpStart.addEventListener('keydown', onDateKey);
  inpEnd.addEventListener('keydown', onDateKey);

  container.querySelector('#lid-apply').addEventListener('click', () => load(false));
  container.querySelector('#lid-refresh').addEventListener('click', () => load(true));

  load(false);
}
