// Motor único de cálculo IPC (compartilhado por ipc.js e gameficacao.js)

import { norm, toISO, countWorkdaysMonSat, clamp01 } from './utils.js';
import {
  SHEETS,
  parseDate,
  parseMins,
  cTxt,
  cNum,
  findHeaderIdx,
  findAgentInfo,
  fetchSheetSmart
} from './sheets-api.js';
import { loadBiDocsForRange, extractBiLastDates } from './bi-firebase.js';

export const IPC_RULES = {
  globalMeta: 80.0,
  amostragemPiso: 0.50,
  helpdesk: {
    peso: 20.0, // 5 pilares x 20% = 100%
    metaDiaChats: 48,
    metaNota: 4.5,
    metaTmrMin: 2.0,  // 00:02:00
    metaTmaMin: 30.0  // 00:30:00
  },
  tele: {
    peso: 100 / 6, // 6 pilares x 16,67% = 100%
    metaDiaRec: 8.3,
    metaDiaEfe: 25.0,
    metaNota: 4.5,
    metaTmaMin: 5.0 // 00:05:00 (TMA Ligações Recebidas — padrão PABX)
  }
};

export async function fetchIpcHelpdeskTables(startISO, endISO, force = false) {
  try {
    const bi = await loadBiDocsForRange(startISO, endISO, ['chat', 'chatNota', 'hubsoft'], force);
    if (bi.available && bi.docs.length) {
      return {
        tables: { _biDocs: bi.docs, _source: 'firebase' },
        source: 'firebase',
        lastDates: extractBiLastDates(bi.docs, [
          { key: 'chat', label: 'CHAT ⚡' },
          { key: 'chatNota', label: 'CHAT NOTA ⚡' },
          { key: 'hubsoft', label: 'HUBSOFT ⚡' }
        ])
      };
    }
  } catch { /* fallback para Google Sheets */ }

  const [rChat, rChatNota, rHub] = await Promise.all([
    fetchSheetSmart(SHEETS.chat, 'A, C, J, R, S', 'C', 1, startISO, endISO, { force }),
    fetchSheetSmart(SHEETS.chatNota, 'A, C, U', 'C', 1, startISO, endISO, { force }),
    fetchSheetSmart(SHEETS.hubsoft, 'A, H', 'H', 1, startISO, endISO, { fullLocal: true, force })
  ]);

  return {
    tables: {
      chat: rChat.table,
      chatNota: rChatNota.table,
      hubsoft: rHub.table
    },
    source: 'sheets',
    lastDates: [
      { label: 'CHAT', lastDateISO: rChat.meta.lastDateISO, invalidDates: rChat.meta.invalidDates },
      { label: 'CHAT NOTA', lastDateISO: rChatNota.meta.lastDateISO, invalidDates: rChatNota.meta.invalidDates },
      { label: 'HUBSOFT', lastDateISO: rHub.meta.lastDateISO, invalidDates: rHub.meta.invalidDates }
    ]
  };
}

export async function fetchIpcTeleTables(startISO, endISO, force = false) {
  try {
    const bi = await loadBiDocsForRange(startISO, endISO, ['ligRecebida', 'ligEfetuada'], force);
    if (bi.available && bi.docs.length) {
      return {
        tables: { _biDocs: bi.docs, _source: 'firebase' },
        source: 'firebase',
        lastDates: extractBiLastDates(bi.docs, [
          { key: 'ligRecebida', label: 'LIG. RECEBIDA ⚡' },
          { key: 'ligEfetuada', label: 'LIG. EFETUADA ⚡' },
          { key: 'ligNota', label: 'LIG. NOTA ⚡' },
          { key: 'ligTabulacao', label: 'TABULAÇÃO ⚡' },
          { key: 'hubsoft', label: 'HUBSOFT ⚡' }
        ])
      };
    }
  } catch { /* fallback para Google Sheets */ }

  const [rRec, rEfe, rNota, rTab, rHub] = await Promise.all([
    fetchSheetSmart(SHEETS.ligRecebida, 'A, B, E, G, J', 'A', 0, startISO, endISO, { fullLocal: true, force }),
    fetchSheetSmart(SHEETS.ligEfetuada, 'A, B, E', 'A', 0, startISO, endISO, { fullLocal: true, force }),
    fetchSheetSmart(SHEETS.ligNota, 'A, B, E', 'A', 0, startISO, endISO, { fullLocal: true, force }),
    fetchSheetSmart(SHEETS.ligTabulacao, '*', 'A', 0, startISO, endISO, { fullLocal: true, force }),
    fetchSheetSmart(SHEETS.hubsoft, 'A, H', 'H', 1, startISO, endISO, { fullLocal: true, force })
  ]);

  return {
    tables: {
      ligRecebida: rRec.table,
      ligEfetuada: rEfe.table,
      ligNota: rNota.table,
      ligTabulacao: rTab.table,
      hubsoft: rHub.table
    },
    source: 'sheets',
    lastDates: [
      { label: 'LIG. RECEBIDA', lastDateISO: rRec.meta.lastDateISO, invalidDates: rRec.meta.invalidDates },
      { label: 'LIG. EFETUADA', lastDateISO: rEfe.meta.lastDateISO, invalidDates: rEfe.meta.invalidDates },
      { label: 'LIG. NOTA', lastDateISO: rNota.meta.lastDateISO, invalidDates: rNota.meta.invalidDates },
      { label: 'TABULAÇÃO', lastDateISO: rTab.meta.lastDateISO, invalidDates: rTab.meta.invalidDates },
      { label: 'HUBSOFT', lastDateISO: rHub.meta.lastDateISO, invalidDates: rHub.meta.invalidDates }
    ]
  };
}

// Motor IPC Helpdesk (5 pilares x 20% = 100%, conta todos os dias Seg–Dom)
export function computeIpcHelpdesk(tables, agents, rangeKeys, dayMode = 'periodo') {
  const keySet = new Set(rangeKeys);
  const periodAllDays = Math.max(rangeKeys.length, 1);
  const stats = {};

  agents.forEach(a => {
    stats[a.normNome] = {
      nome: a.nome,
      lider: a.lider || '—',
      funcao: a.funcao || 'HELPDESK',
      liq: 0,
      tr: 0,
      bruto: 0,
      activeDays: new Set(),
      tmrS: 0,
      tmrC: 0,
      tmaS: 0,
      tmaC: 0,
      notaS: 0,
      notaC: 0,
      hub: 0
    };
  });

  const findStat = (raw) => {
    const info = findAgentInfo(raw, agents);
    return info ? stats[info.normNome] : null;
  };

  if (Array.isArray(tables?._biDocs)) {
    tables._biDocs.forEach(doc => {
      const dictAgents = doc?.dict?.agents || [];
      const agentStatByIdx = dictAgents.map(name => findStat(name));

      const chatDays = doc?.blocks?.chat?.days || {};
      Object.entries(chatDays).forEach(([dk, dayObj]) => {
        if (!keySet.has(dk)) return;
        Object.entries(dayObj.a || {}).forEach(([ai, arr]) => {
          const st = agentStatByIdx[Number(ai)];
          if (!st) return;
          const liq = arr[0] || 0;
          const tr = arr[1] || 0;
          if (liq > 0 || tr > 0) {
            st.activeDays.add(dk);
            st.liq += liq;
            st.tr += tr;
            st.bruto += liq + tr;
          }
          if (arr[3] > 0) { st.tmrS += arr[2] || 0; st.tmrC += arr[3]; }
          if (arr[5] > 0) { st.tmaS += arr[4] || 0; st.tmaC += arr[5]; }
        });
      });

      const notaDays = doc?.blocks?.chatNota?.days || {};
      Object.entries(notaDays).forEach(([dk, dayObj]) => {
        if (!keySet.has(dk)) return;
        Object.entries(dayObj.a || {}).forEach(([ai, arr]) => {
          const st = agentStatByIdx[Number(ai)];
          if (!st || !(arr[1] > 0)) return;
          st.notaS += arr[0] || 0;
          st.notaC += arr[1];
        });
      });

      const hubDays = doc?.blocks?.hubsoft?.days || {};
      Object.entries(hubDays).forEach(([dk, dayObj]) => {
        if (!keySet.has(dk)) return;
        Object.entries(dayObj.a || {}).forEach(([ai, arr]) => {
          const st = agentStatByIdx[Number(ai)];
          if (st && arr[0] > 0) st.hub += arr[0];
        });
      });
    });
  } else {
    // CHAT: A(0), C(1), J(2), R(3), S(4)
    (tables.chat?.rows || []).forEach(r => {
      const dk = toISO(parseDate(r.c?.[1]));
      if (!keySet.has(dk)) return;
      const st = findStat(cTxt(r, 0));
      if (!st) return;

      const tab = norm(cTxt(r, 2));
      const isTr = tab === 'transferencia' || tab.includes('transfer');
      const tmr = parseMins(r.c?.[3]);
      const tma = parseMins(r.c?.[4]);

      st.activeDays.add(dk);
      st.bruto++;
      if (isTr) st.tr++; else st.liq++;
      if (tmr > 0) { st.tmrS += tmr; st.tmrC++; }
      if (tma > 0) { st.tmaS += tma; st.tmaC++; }
    });

    // CHAT NOTA: A(0), C(1), U(2)
    (tables.chatNota?.rows || []).forEach(r => {
      if (!keySet.has(toISO(parseDate(r.c?.[1])))) return;
      const st = findStat(cTxt(r, 0));
      if (!st) return;
      let v = cNum(r, 2);
      if (v === null) {
        const m = cTxt(r, 2).match(/[1-5]/);
        if (m) v = +m[0];
      }
      if (v > 0 && v <= 5) { st.notaS += v; st.notaC++; }
    });

    // HUBSOFT: A(0), H(1)
    (tables.hubsoft?.rows || []).forEach(r => {
      if (!keySet.has(toISO(parseDate(r.c?.[1])))) return;
      const st = findStat(cTxt(r, 0));
      if (st) st.hub++;
    });
  }

  const cfg = IPC_RULES.helpdesk;
  return Object.values(stats).map(s => {
    const dias = dayMode === 'ativos' ? Math.max(s.activeDays.size, 1) : periodAllDays;
    const metaVol = cfg.metaDiaChats * dias;

    const tmr = s.tmrC ? s.tmrS / s.tmrC : 0;
    const tma = s.tmaC ? s.tmaS / s.tmaC : 0;
    const nota = s.notaC ? s.notaS / s.notaC : 0;
    const pctAval = s.bruto > 0 ? s.notaC / s.bruto : 0;
    const pctHub = s.liq > 0 ? Math.min(1, s.hub / s.liq) : 0;

    const pProd = clamp01(metaVol > 0 ? s.liq / metaVol : 0);
    const pQual = nota > 0 ? clamp01(nota / cfg.metaNota) : 0;
    const pPron = s.tmrC > 0 ? clamp01(tmr <= cfg.metaTmrMin ? 1 : cfg.metaTmrMin / tmr) : 0;
    const pEfic = s.tmaC > 0 ? clamp01(tma <= cfg.metaTmaMin ? 1 : cfg.metaTmaMin / tma) : 0;
    const pHub = clamp01(pctHub);

    const ipcBruto = (pProd + pQual + pPron + pEfic + pHub) * cfg.peso;
    const metaNotasPiso = metaVol * IPC_RULES.amostragemPiso;
    const pctAmostMeta = clamp01(metaNotasPiso > 0 ? s.notaC / metaNotasPiso : 0);
    const penalidade = (1 - pctAmostMeta) * cfg.peso;
    const ipcFinal = Math.max(0, ipcBruto - penalidade);

    return {
      ...s,
      diasCount: s.activeDays.size,
      metaVol,
      tmr,
      tma,
      nota,
      pctAval: pctAval * 100,
      pctHub: pctHub * 100,
      pilares: {
        prod: pProd * 100,
        qual: pQual * 100,
        pron: pPron * 100,
        efic: pEfic * 100,
        hub: pHub * 100
      },
      ipcBruto,
      penalidade,
      ipcFinal,
      status: ipcFinal >= IPC_RULES.globalMeta ? 'META' : 'ALERTA'
    };
  }).sort((a, b) => b.ipcFinal - a.ipcFinal);
}

// Motor IPC Teleoperadores (6 pilares x 16,67% = 100%, Seg–Sáb, TMA padrão PABX = apenas Recebidas)
export function computeIpcTele(tables, agents, rangeKeys, dayMode = 'periodo') {
  const keySet = new Set(rangeKeys);
  const periodWorkdays = countWorkdaysMonSat(rangeKeys);
  const stats = {};

  agents.forEach(a => {
    stats[a.normNome] = {
      nome: a.nome,
      lider: a.lider || '—',
      funcao: a.funcao || 'TELEOPERADOR',
      rec: 0,
      efe: 0,
      tot: 0,
      activeDays: new Set(),
      tRecM: 0,
      tEspM: 0,
      notaS: 0,
      notaC: 0,
      avalTotal: 0,
      tab: 0,
      hub: 0
    };
  });

  const findStat = (raw) => {
    const info = findAgentInfo(raw, agents);
    return info ? stats[info.normNome] : null;
  };

  if (Array.isArray(tables?._biDocs)) {
    tables._biDocs.forEach(doc => {
      const dictAgents = doc?.dict?.agents || [];
      const agentStatByIdx = dictAgents.map(name => findStat(name));

      const recDays = doc?.blocks?.ligRecebida?.days || {};
      Object.entries(recDays).forEach(([dk, dayObj]) => {
        if (!keySet.has(dk)) return;
        Object.entries(dayObj.a || {}).forEach(([ai, arr]) => {
          const st = agentStatByIdx[Number(ai)];
          if (!st) return;
          const qty = arr[0] || 0;
          if (qty > 0) { st.rec += qty; st.tot += qty; st.activeDays.add(dk); }
          if (arr[1] > 0) st.tRecM += arr[1];
          if (arr[2] > 0) st.tEspM += arr[2];
        });
      });

      const efeDays = doc?.blocks?.ligEfetuada?.days || {};
      Object.entries(efeDays).forEach(([dk, dayObj]) => {
        if (!keySet.has(dk)) return;
        Object.entries(dayObj.a || {}).forEach(([ai, qty]) => {
          const st = agentStatByIdx[Number(ai)];
          if (!st) return;
          const q = Number(qty) || 0;
          if (q > 0) { st.efe += q; st.tot += q; st.activeDays.add(dk); }
        });
      });

      const notaDays = doc?.blocks?.ligNota?.days || {};
      Object.entries(notaDays).forEach(([dk, dayObj]) => {
        if (!keySet.has(dk)) return;
        Object.entries(dayObj.a || {}).forEach(([ai, arr]) => {
          const st = agentStatByIdx[Number(ai)];
          if (!st || !(arr[1] > 0)) return;
          st.avalTotal += arr[1];
          st.notaS += arr[0] || 0;
          st.notaC += arr[1];
        });
      });

      const tabDays = doc?.blocks?.ligTabulacao?.days || {};
      Object.entries(tabDays).forEach(([dk, dayObj]) => {
        if (!keySet.has(dk)) return;
        Object.entries(dayObj.a || {}).forEach(([ai, qty]) => {
          const st = agentStatByIdx[Number(ai)];
          if (st && qty > 0) st.tab += Number(qty) || 0;
        });
      });

      const hubDays = doc?.blocks?.hubsoft?.days || {};
      Object.entries(hubDays).forEach(([dk, dayObj]) => {
        if (!keySet.has(dk)) return;
        Object.entries(dayObj.a || {}).forEach(([ai, arr]) => {
          const st = agentStatByIdx[Number(ai)];
          if (st && arr[0] > 0) st.hub += arr[0];
        });
      });
    });
  } else {
    // LIG. RECEBIDA: A(0), B(1), E(2), G(3), J(4)
    (tables.ligRecebida?.rows || []).forEach(r => {
      const dk = toISO(parseDate(r.c?.[0]));
      if (!keySet.has(dk)) return;
      const st = findStat(cTxt(r, 1));
      if (!st) return;
      const qty = cNum(r, 2) ?? 0;
      if (qty > 0) { st.rec += qty; st.tot += qty; st.activeDays.add(dk); }
      const tTot = parseMins(r.c?.[3]) || 0;
      const tEsp = parseMins(r.c?.[4]) || 0;
      if (tTot > 0) st.tRecM += tTot;
      if (tEsp > 0) st.tEspM += tEsp;
    });

    // LIG. EFETUADA: A(0), B(1), E(2)
    (tables.ligEfetuada?.rows || []).forEach(r => {
      const dk = toISO(parseDate(r.c?.[0]));
      if (!keySet.has(dk)) return;
      const st = findStat(cTxt(r, 1));
      if (!st) return;
      const qty = cNum(r, 2) ?? 0;
      if (qty > 0) { st.efe += qty; st.tot += qty; st.activeDays.add(dk); }
    });

    // LIG. NOTA: A(0), B(1), E(2)
    (tables.ligNota?.rows || []).forEach(r => {
      if (!keySet.has(toISO(parseDate(r.c?.[0])))) return;
      const st = findStat(cTxt(r, 1));
      if (!st) return;
      let v = cNum(r, 2);
      if (v === null) {
        const m = cTxt(r, 2).match(/(?:^|[^\d])([1-5])(?:[.,]\d+)?(?:[^\d]|$)/);
        if (m) v = parseFloat(m[1]);
      }
      if (v !== null && v >= 1 && v <= 5) {
        st.avalTotal++;
        st.notaS += v;
        st.notaC++;
      }
    });

    // LIG. TABULAÇÃO
    const tabTbl = tables.ligTabulacao || { cols: [], rows: [] };
    const tDateIdx = findHeaderIdx(tabTbl.cols, ['data', 'dia', 'inicio'], 0);
    const tAgIdx = findHeaderIdx(tabTbl.cols, ['agente', 'operador', 'atendente', 'usuario', 'nome'], 1);
    (tabTbl.rows || []).forEach(r => {
      const dk = toISO(parseDate(r.c?.[tDateIdx]));
      if (!keySet.has(dk)) return;
      const st = findStat(cTxt(r, tAgIdx));
      if (st) st.tab++;
    });

    // HUBSOFT: A(0), H(1)
    (tables.hubsoft?.rows || []).forEach(r => {
      if (!keySet.has(toISO(parseDate(r.c?.[1])))) return;
      const st = findStat(cTxt(r, 0));
      if (st) st.hub++;
    });
  }

  const cfg = IPC_RULES.tele;
  return Object.values(stats).map(s => {
    const dias = dayMode === 'ativos' ? Math.max(s.activeDays.size, 1) : periodWorkdays;
    const metaRec = cfg.metaDiaRec * dias;
    const metaEfe = cfg.metaDiaEfe * dias;

    const tma = s.rec > 0 ? s.tRecM / s.rec : 0;
    const tme = s.rec > 0 ? s.tEspM / s.rec : 0;
    const nota = s.notaC ? s.notaS / s.notaC : 0;
    const pctAval = s.rec > 0 ? s.avalTotal / s.rec : 0;
    const pctTab = s.tot > 0 ? Math.min(1, s.tab / s.tot) : 0;
    const pctHub = s.tot > 0 ? Math.min(1, s.hub / s.tot) : 0;

    const pRec = clamp01(metaRec > 0 ? s.rec / metaRec : 0);
    const pEfe = clamp01(metaEfe > 0 ? s.efe / metaEfe : 0);
    const pTma = s.rec > 0 && tma > 0 ? clamp01(tma <= cfg.metaTmaMin ? 1 : cfg.metaTmaMin / tma) : 0;
    const pNota = nota > 0 ? clamp01(nota / cfg.metaNota) : 0;
    const pTab = clamp01(pctTab);
    const pHub = clamp01(pctHub);

    const ipcBruto = (pRec + pEfe + pTma + pNota + pTab + pHub) * cfg.peso;
    const penalidade = pctAval < IPC_RULES.amostragemPiso
      ? ((IPC_RULES.amostragemPiso - pctAval) / IPC_RULES.amostragemPiso) * cfg.peso
      : 0;
    const ipcFinal = Math.max(0, ipcBruto - penalidade);

    return {
      ...s,
      diasCount: s.activeDays.size,
      metaRec,
      metaEfe,
      tma,
      tme,
      nota,
      pctAval: pctAval * 100,
      pctTab: pctTab * 100,
      pctHub: pctHub * 100,
      pilares: {
        rec: pRec * 100,
        efe: pEfe * 100,
        tma: pTma * 100,
        nota: pNota * 100,
        tab: pTab * 100,
        hub: pHub * 100
      },
      ipcBruto,
      penalidade,
      ipcFinal,
      status: ipcFinal >= IPC_RULES.globalMeta ? 'META' : 'ALERTA'
    };
  }).sort((a, b) => b.ipcFinal - a.ipcFinal);
}
