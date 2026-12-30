// Parser de Boletim "STATUS OPERACIONAL DA REDE" (Grupo WhatsApp CALL CENTER <-> NOC)
// Extrai EXCLUSIVAMENTE as informações do Pará (PA): LINKS REDE PA + EVENTOS FTTH - PA.

function stripAccents(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function normalizeUpper(str) {
  return stripAccents(str).toUpperCase().trim();
}

function cleanLine(str) {
  return String(str || '').replace(/\r/g, '').trim();
}

function extractStatusEmoji(text) {
  const s = String(text || '');
  if (s.includes('🔴')) return '🔴';
  if (s.includes('🟡') || s.includes('🟠')) return '🟡';
  if (s.includes('🟢')) return '🟢';
  return '';
}

function classifyEmojiSeverity(emoji, fallbackText = '') {
  if (emoji === '🔴') return 'critico';
  if (emoji === '🟡' || emoji === '🟠') return 'atencao';
  if (emoji === '🟢') return 'normal';
  const u = normalizeUpper(fallbackText);
  if (/ROMPIMENTO|CRITIC|FORA DO AR|INDISPON|MASSIVA|OFFLINE|TOTAL/.test(u)) return 'critico';
  if (/MANUTEN|ATENCA|PARCIAL|ATUANDO|ACIONAD|INSTAB|DEGRAD/.test(u)) return 'atencao';
  return 'normal';
}

function isDividerLine(line) {
  const stripped = cleanLine(line).replace(/\s+/g, '');
  if (!stripped) return false;
  return /^[━═─=\-_]{4,}$/.test(stripped);
}

function isFinishedText(acao, previsao, statusEmoji) {
  if (statusEmoji === '🟢') return true;
  const combined = normalizeUpper(`${acao || ''} ${previsao || ''}`);
  return /FINALIZAD|NORMALIZAD|CONCLUID|RESTABELECID|RESOLVID|ENCERRAD/.test(combined);
}

function extractFieldValue(line, labels) {
  const clean = cleanLine(line);
  for (const label of labels) {
    const rx = new RegExp(`(?:^|[^a-zA-ZÀ-ÿ])${label}\\s*:\\s*(.+)$`, 'i');
    const m = clean.match(rx);
    if (m && m[1]) return m[1].trim();
  }
  return '';
}

/**
 * Verifica se o texto recebido é um boletim operacional do NOC.
 */
export function isNocOperationalBulletin(rawText) {
  const u = normalizeUpper(rawText);
  return (
    u.includes('STATUS OPERACIONAL DA REDE') ||
    (u.includes('LINKS REDE PA') && u.includes('EVENTOS FTTH'))
  );
}

/**
 * Extrai EXCLUSIVAMENTE a seção do Pará (PA) de um boletim do NOC:
 * - Cabeçalho: Atualizado em ...
 * - Resumo Executivo: LINKS REDE PA (ignora LINKS REDE AM)
 * - Eventos FTTH: EVENTOS FTTH - PA (ignora EVENTOS FTTH - AM)
 */
export function parseNocBulletinPA(rawText) {
  const text = String(rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!text || !isNocOperationalBulletin(text)) return null;

  const lines = text.split('\n').map(cleanLine);

  // 1) Data/hora de atualização
  let atualizadoEm = '';
  for (const line of lines) {
    const val = extractFieldValue(line, ['Atualizado(?:\\s+em)?']);
    if (val) {
      atualizadoEm = val;
      break;
    }
  }

  // 2) LINKS REDE PA (somente PA — para imediatamente se entrar em outra seção ou outro estado)
  let linksPa = null;
  let inLinksPa = false;
  for (const line of lines) {
    const u = normalizeUpper(line);

    if (!inLinksPa) {
      if (/\bLINKS\s+REDE\s+PA\b/.test(u)) {
        inLinksPa = true;
        const emoji = extractStatusEmoji(line) || '🟢';
        linksPa = {
          statusEmoji: emoji,
          severity: classifyEmojiSeverity(emoji, line),
          operadoras: '',
          impacto: '',
          cidadesAfetadas: ''
        };
      }
      continue;
    }

    if (
      isDividerLine(line) ||
      /\bLINKS\s+REDE\s+(?!PA\b)[A-Z]{2}\b/.test(u) ||
      u.includes('EVENTOS FTTH') ||
      u.includes('RESUMO EXECUTIVO')
    ) {
      break;
    }
    if (!line) {
      // Linha em branco após já ter lido os campos de LINKS REDE PA encerra o bloco
      if (linksPa && (linksPa.operadoras || linksPa.impacto || linksPa.cidadesAfetadas)) break;
      continue;
    }

    const op = extractFieldValue(line, ['Operadoras?']);
    if (op) { linksPa.operadoras = op; continue; }

    const imp = extractFieldValue(line, ['Impacto']);
    if (imp) {
      linksPa.impacto = imp;
      const impEmoji = extractStatusEmoji(imp);
      if (impEmoji && linksPa.severity === 'normal') {
        linksPa.severity = classifyEmojiSeverity(impEmoji, imp);
      }
      continue;
    }

    const cid = extractFieldValue(line, ['Cidades?\\s+afetadas?']);
    if (cid) { linksPa.cidadesAfetadas = cid; continue; }
  }

  // 3) EVENTOS FTTH - PA (somente PA — ignora totalmente AM e qualquer outro estado)
  const eventosPa = [];
  let inEventosPa = false;
  let curEvent = null;

  const pushCurrent = () => {
    if (!curEvent) return;
    const finished = isFinishedText(curEvent.acao, curEvent.previsao, curEvent.statusEmoji);
    curEvent.ativo = !finished;
    curEvent.severity = finished
      ? 'normal'
      : classifyEmojiSeverity(curEvent.statusEmoji, `${curEvent.evento} ${curEvent.acao}`);
    eventosPa.push(curEvent);
    curEvent = null;
  };

  for (const line of lines) {
    const u = normalizeUpper(line);

    if (!inEventosPa) {
      if (/EVENTOS\s+FTTH\s*[-–—:]?\s*PA\b/.test(u)) {
        inEventosPa = true;
      }
      continue;
    }

    // Se iniciar outra seção (ex.: outro estado ou outro bloco com divisor), encerra PA
    if (/EVENTOS\s+FTTH\s*[-–—:]?\s*(?!PA\b)[A-Z]{2}\b/.test(u)) {
      pushCurrent();
      break;
    }
    if (isDividerLine(line)) {
      pushCurrent();
      break;
    }
    if (!line) continue;

    // Sem eventos no PA
    if (/^(N\/A|SEM\s+EVENTOS|NENHUM\s+EVENTO|SEM\s+OCORRENCIAS)/.test(u) && !curEvent) {
      continue;
    }

    // Início de um bloco POP
    const popVal = extractFieldValue(line, ['POP']);
    if (popVal) {
      pushCurrent();
      const emoji = extractStatusEmoji(line) || '🟡';
      curEvent = {
        statusEmoji: emoji,
        severity: classifyEmojiSeverity(emoji, line),
        pop: popVal,
        slots: [],
        evento: '',
        acao: '',
        previsao: '',
        ativo: true
      };
      continue;
    }

    if (!curEvent) continue;

    // Linhas de SLOT / PON
    if (/^📌/.test(line) || /\bSLOT\b|\bPON\b|\bCTO\b|\bOLT\b/.test(u)) {
      const slotClean = line.replace(/^📌\s*/, '').trim();
      if (slotClean && !/^(EVENTO|ACAO|PREVISAO)\s*:/.test(normalizeUpper(slotClean))) {
        curEvent.slots.push(slotClean);
        continue;
      }
    }

    const ev = extractFieldValue(line, ['Evento']);
    if (ev) { curEvent.evento = ev; continue; }

    const ac = extractFieldValue(line, ['A[cç][aã]o', 'Status']);
    if (ac) { curEvent.acao = ac; continue; }

    const prev = extractFieldValue(line, ['Previs[aã]o']);
    if (prev) { curEvent.previsao = prev; continue; }
  }
  pushCurrent();

  // Se não encontrou nenhuma seção PA no texto, retorna null
  if (!linksPa && !eventosPa.length) return null;

  // 4) Calcula severidade geral e categoria compatível com o mural de Avisos
  const activeEvents = eventosPa.filter(e => e.ativo);
  let overallSeverity = linksPa?.severity || 'normal';
  for (const ev of activeEvents) {
    if (ev.severity === 'critico') overallSeverity = 'critico';
    else if (ev.severity === 'atencao' && overallSeverity !== 'critico') overallSeverity = 'atencao';
  }

  let categoria = 'geral';
  if (overallSeverity === 'critico') {
    const hasRomp = activeEvents.some(e => normalizeUpper(e.evento).includes('ROMPIMENTO'));
    categoria = hasRomp ? 'massiva' : 'instabilidade';
  } else if (overallSeverity === 'atencao') {
    const hasManut = activeEvents.some(e => normalizeUpper(e.evento).includes('MANUTEN'));
    categoria = hasManut ? 'manutencao' : 'instabilidade';
  }

  // 5) Monta texto limpo (somente PA) para exibição padrão e cópia rápida
  const outLines = [];
  outLines.push(`📢 STATUS OPERACIONAL DA REDE — PARÁ (PA)`);
  if (atualizadoEm) outLines.push(`🕒 Atualizado: ${atualizadoEm}`);

  if (linksPa) {
    outLines.push('');
    outLines.push(`${linksPa.statusEmoji || '🟢'} LINKS REDE PA`);
    if (linksPa.operadoras) outLines.push(`🌐 Operadoras: ${linksPa.operadoras}`);
    if (linksPa.impacto) outLines.push(`👥 Impacto: ${linksPa.impacto}`);
    if (linksPa.cidadesAfetadas) outLines.push(`📍 Cidades afetadas: ${linksPa.cidadesAfetadas}`);
  }

  outLines.push('');
  outLines.push('📡 EVENTOS FTTH - PA');
  if (!eventosPa.length) {
    outLines.push('🟢 Sem eventos FTTH registrados no Pará.');
  } else {
    eventosPa.forEach(ev => {
      outLines.push('');
      outLines.push(`${ev.statusEmoji || (ev.ativo ? '🟡' : '🟢')} POP: ${ev.pop}`);
      ev.slots.forEach(s => outLines.push(`📌 ${s}`));
      if (ev.evento) outLines.push(`🚨 Evento: ${ev.evento}`);
      if (ev.acao) outLines.push(`👨‍🔧 Ação: ${ev.acao}`);
      if (ev.previsao) outLines.push(`⏳ Previsão: ${ev.previsao}`);
    });
  }

  const titulo = atualizadoEm
    ? `Status Operacional NOC (PA) — ${atualizadoEm}`.slice(0, 195)
    : 'Status Operacional NOC — Pará (PA)';

  const mensagem = outLines.join('\n').slice(0, 4900);

  return {
    uf: 'PA',
    atualizadoEm,
    overallSeverity,
    categoria,
    titulo,
    mensagem,
    linksPa: linksPa || {
      statusEmoji: '🟢',
      severity: 'normal',
      operadoras: 'Normal',
      impacto: '🟢 Sem Impacto',
      cidadesAfetadas: 'N/A'
    },
    eventosPa,
    activeCount: activeEvents.length,
    totalEvents: eventosPa.length
  };
}
