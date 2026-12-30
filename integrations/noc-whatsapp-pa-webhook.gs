/**
 * ============================================================================
 * WEBHOOK EM TEMPO REAL: WhatsApp (Z-API / UAZAPI) -> Firebase (Portal Amazonet)
 * Grupo monitorado: CALL CENTER <-> NOC
 * Filtro: Somente boletins "STATUS OPERACIONAL DA REDE" — APENAS PARÁ (PA)
 * Destino Firestore: avisos/noc_status_pa (atualiza ao vivo no portal)
 * Custo de servidor: R$ 0 (roda 24/7 no Google Apps Script)
 * ============================================================================
 *
 * COMO CONFIGURAR (5 minutos):
 * 1. Acesse https://script.google.com -> Novo Projeto -> cole este arquivo inteiro.
 * 2. No Firebase Console (portal-suporte-et) -> Configurações do Projeto ->
 *    Contas de Serviço -> Gerar nova chave privada (.json).
 * 3. No Apps Script: Configurações do Projeto (engrenagem) -> Propriedades do script ->
 *    Adicione estas propriedades:
 *      - FIREBASE_PROJECT_ID   = portal-suporte-et
 *      - FIREBASE_CLIENT_EMAIL = (valor de "client_email" do JSON)
 *      - FIREBASE_PRIVATE_KEY  = (valor de "private_key" do JSON)
 *      - WEBHOOK_SECRET        = (crie uma senha forte, ex.: amz_noc_pa_2026_x9k2)
 *      - TARGET_GROUP_NAME     = CALL CENTER <-> NOC
 *      - TARGET_GROUP_JID      = (opcional: ex. 120363012345678901@g.us para travar pelo ID exato)
 * 4. Clique em Implantar -> Nova implantação -> App da Web:
 *      - Executar como: Eu
 *      - Quem pode acessar: Qualquer pessoa
 *    Copie a URL gerada (ex.: https://script.google.com/macros/s/XXXX/exec)
 * 5. Na Z-API (Webhooks -> "Ao receber") ou na UAZAPI (Webhook -> messages):
 *    Cole: https://script.google.com/macros/s/XXXX/exec?secret=SUA_WEBHOOK_SECRET
 * ============================================================================
 */

function doPost(e) {
  try {
    var props = PropertiesService.getScriptProperties();
    var expectedSecret = (props.getProperty('WEBHOOK_SECRET') || '').trim();
    var reqSecret = (e && e.parameter && e.parameter.secret) ? String(e.parameter.secret).trim() : '';

    if (expectedSecret && reqSecret !== expectedSecret) {
      return jsonResponse({ ok: false, error: 'unauthorized' });
    }

    var rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var payload = JSON.parse(rawBody);

    // Extrai metadados compatíveis tanto com Z-API quanto com UAZAPI
    var extracted = extractIncomingWhatsAppMessage_(payload);
    if (!extracted.text) {
      return jsonResponse({ ok: true, ignored: true, reason: 'no_text' });
    }

    // 1) Verifica se veio do grupo alvo (CALL CENTER <-> NOC)
    if (!matchesTargetGroup_(extracted, props)) {
      return jsonResponse({
        ok: true,
        ignored: true,
        reason: 'other_chat',
        groupName: extracted.groupName,
        chatId: extracted.chatId
      });
    }

    // 2) Verifica se é boletim STATUS OPERACIONAL DA REDE e extrai SOMENTE PA
    var parsed = parseNocBulletinPA_(extracted.text);
    if (!parsed) {
      return jsonResponse({ ok: true, ignored: true, reason: 'not_noc_pa_bulletin' });
    }

    // 3) Grava ao vivo no Firestore em avisos/noc_status_pa (Opção A — direto para os agentes)
    writeNocPaToFirestore_(parsed, props, extracted);

    return jsonResponse({
      ok: true,
      published: true,
      uf: 'PA',
      atualizadoEm: parsed.atualizadoEm,
      eventosPa: parsed.eventosPa.length,
      ativos: parsed.activeCount
    });
  } catch (err) {
    Logger.log('Erro no webhook NOC PA: ' + err.stack);
    return jsonResponse({ ok: false, error: String(err.message || err) });
  }
}

function doGet() {
  return jsonResponse({ ok: true, service: 'Amazonet NOC PA Webhook (Z-API / UAZAPI)' });
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Normaliza payload recebido da Z-API ou da UAZAPI.
 */
function extractIncomingWhatsAppMessage_(body) {
  var msgObj = body.message && typeof body.message === 'object' ? body.message : null;
  var dataObj = body.data && typeof body.data === 'object' ? body.data : null;
  var chatObj = body.chat && typeof body.chat === 'object' ? body.chat : null;

  var chatId = String(
    body.phone ||
    body.chatId ||
    (msgObj && (msgObj.chatid || msgObj.chatId || msgObj.remoteJid)) ||
    (chatObj && (chatObj.wa_chatid || chatObj.id)) ||
    (dataObj && (dataObj.chatid || dataObj.remoteJid || dataObj.phone)) ||
    ''
  ).trim();

  var isGroup = Boolean(
    body.isGroup === true ||
    (msgObj && (msgObj.isGroup === true || msgObj.isGroupMsg === true)) ||
    (chatObj && chatObj.wa_isGroup === true) ||
    (dataObj && dataObj.isGroup === true) ||
    chatId.indexOf('@g.us') !== -1 ||
    chatId.indexOf('-group') !== -1
  );

  var groupName = String(
    body.chatName ||
    body.groupName ||
    (chatObj && (chatObj.name || chatObj.wa_name || chatObj.subject)) ||
    (msgObj && (msgObj.groupName || msgObj.chatName)) ||
    (dataObj && (dataObj.chatName || dataObj.groupName)) ||
    ''
  ).trim();

  var text = '';
  if (body.text && typeof body.text === 'object' && body.text.message) {
    text = String(body.text.message); // Z-API padrão
  } else if (typeof body.text === 'string') {
    text = body.text;
  } else if (msgObj && typeof msgObj.text === 'string') {
    text = msgObj.text; // UAZAPI padrão
  } else if (msgObj && typeof msgObj.content === 'string') {
    text = msgObj.content;
  } else if (msgObj && msgObj.content && typeof msgObj.content.text === 'string') {
    text = msgObj.content.text;
  } else if (typeof body.message === 'string') {
    text = body.message;
  } else if (dataObj && typeof dataObj.text === 'string') {
    text = dataObj.text;
  } else if (dataObj && dataObj.text && dataObj.text.message) {
    text = String(dataObj.text.message);
  } else if (body.image && body.image.caption) {
    text = String(body.image.caption);
  }

  var senderName = String(
    body.senderName ||
    (msgObj && (msgObj.senderName || msgObj.pushName)) ||
    (dataObj && dataObj.senderName) ||
    'NOC'
  ).trim();

  return {
    isGroup: isGroup,
    chatId: chatId,
    groupName: groupName,
    senderName: senderName,
    text: text.trim()
  };
}

function matchesTargetGroup_(extracted, props) {
  if (!extracted.isGroup) return false;

  var targetJid = (props.getProperty('TARGET_GROUP_JID') || '').trim();
  if (targetJid) {
    return extracted.chatId === targetJid;
  }

  var targetName = normalizeUpper_(props.getProperty('TARGET_GROUP_NAME') || 'CALL CENTER <-> NOC');
  var incomingName = normalizeUpper_(extracted.groupName || '');
  if (!incomingName) return false;

  if (incomingName === targetName) return true;
  return incomingName.indexOf('CALL CENTER') !== -1 && incomingName.indexOf('NOC') !== -1;
}

// ---------- Parser Somente PA (espelho exato de shared/noc-pa-parser.js) ----------

function normalizeUpper_(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
}

function extractStatusEmoji_(text) {
  var s = String(text || '');
  if (s.indexOf('🔴') !== -1) return '🔴';
  if (s.indexOf('🟡') !== -1 || s.indexOf('🟠') !== -1) return '🟡';
  if (s.indexOf('🟢') !== -1) return '🟢';
  return '';
}

function classifyEmojiSeverity_(emoji, fallbackText) {
  if (emoji === '🔴') return 'critico';
  if (emoji === '🟡' || emoji === '🟠') return 'atencao';
  if (emoji === '🟢') return 'normal';
  var u = normalizeUpper_(fallbackText || '');
  if (/ROMPIMENTO|CRITIC|FORA DO AR|INDISPON|MASSIVA|OFFLINE|TOTAL/.test(u)) return 'critico';
  if (/MANUTEN|ATENCA|PARCIAL|ATUANDO|ACIONAD|INSTAB|DEGRAD/.test(u)) return 'atencao';
  return 'normal';
}

function isDividerLine_(line) {
  var stripped = String(line || '').replace(/\s+/g, '');
  return stripped.length > 0 && /^[━═─=\-_]{4,}$/.test(stripped);
}

function isFinishedText_(acao, previsao, statusEmoji) {
  if (statusEmoji === '🟢') return true;
  var combined = normalizeUpper_((acao || '') + ' ' + (previsao || ''));
  return /FINALIZAD|NORMALIZAD|CONCLUID|RESTABELECID|RESOLVID|ENCERRAD/.test(combined);
}

function extractFieldValue_(line, labels) {
  var clean = String(line || '').trim();
  for (var i = 0; i < labels.length; i++) {
    var rx = new RegExp('(?:^|[^a-zA-ZÀ-ÿ])' + labels[i] + '\\s*:\\s*(.+)$', 'i');
    var m = clean.match(rx);
    if (m && m[1]) return m[1].trim();
  }
  return '';
}

function parseNocBulletinPA_(rawText) {
  var text = String(rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  var upperAll = normalizeUpper_(text);
  if (
    upperAll.indexOf('STATUS OPERACIONAL DA REDE') === -1 &&
    !(upperAll.indexOf('LINKS REDE PA') !== -1 && upperAll.indexOf('EVENTOS FTTH') !== -1)
  ) {
    return null;
  }

  var lines = text.split('\n').map(function (l) { return l.trim(); });
  var atualizadoEm = '';
  for (var i = 0; i < lines.length; i++) {
    var dtVal = extractFieldValue_(lines[i], ['Atualizado(?:\\s+em)?']);
    if (dtVal) {
      atualizadoEm = dtVal;
      break;
    }
  }

  // LINKS REDE PA
  var linksPa = null;
  var inLinksPa = false;
  for (var j = 0; j < lines.length; j++) {
    var line = lines[j];
    var u = normalizeUpper_(line);
    if (!inLinksPa) {
      if (/\bLINKS\s+REDE\s+PA\b/.test(u)) {
        inLinksPa = true;
        var em = extractStatusEmoji_(line) || '🟢';
        linksPa = {
          statusEmoji: em,
          severity: classifyEmojiSeverity_(em, line),
          operadoras: '',
          impacto: '',
          cidadesAfetadas: ''
        };
      }
      continue;
    }
    if (
      isDividerLine_(line) ||
      /\bLINKS\s+REDE\s+(?!PA\b)[A-Z]{2}\b/.test(u) ||
      u.indexOf('EVENTOS FTTH') !== -1 ||
      u.indexOf('RESUMO EXECUTIVO') !== -1
    ) {
      break;
    }
    if (!line) {
      if (linksPa && (linksPa.operadoras || linksPa.impacto || linksPa.cidadesAfetadas)) break;
      continue;
    }
    var op = extractFieldValue_(line, ['Operadoras?']);
    if (op) { linksPa.operadoras = op; continue; }
    var imp = extractFieldValue_(line, ['Impacto']);
    if (imp) {
      linksPa.impacto = imp;
      var impEm = extractStatusEmoji_(imp);
      if (impEm && linksPa.severity === 'normal') {
        linksPa.severity = classifyEmojiSeverity_(impEm, imp);
      }
      continue;
    }
    var cid = extractFieldValue_(line, ['Cidades?\\s+afetadas?']);
    if (cid) { linksPa.cidadesAfetadas = cid; continue; }
  }

  // EVENTOS FTTH - PA
  var eventosPa = [];
  var inEventosPa = false;
  var curEvent = null;

  function pushCurrent() {
    if (!curEvent) return;
    var finished = isFinishedText_(curEvent.acao, curEvent.previsao, curEvent.statusEmoji);
    curEvent.ativo = !finished;
    curEvent.severity = finished
      ? 'normal'
      : classifyEmojiSeverity_(curEvent.statusEmoji, curEvent.evento + ' ' + curEvent.acao);
    eventosPa.push(curEvent);
    curEvent = null;
  }

  for (var k = 0; k < lines.length; k++) {
    var ln = lines[k];
    var up = normalizeUpper_(ln);
    if (!inEventosPa) {
      if (/EVENTOS\s+FTTH\s*[-–—:]?\s*PA\b/.test(up)) {
        inEventosPa = true;
      }
      continue;
    }
    if (/EVENTOS\s+FTTH\s*[-–—:]?\s*(?!PA\b)[A-Z]{2}\b/.test(up) || isDividerLine_(ln)) {
      pushCurrent();
      break;
    }
    if (!ln) continue;
    if (/^(N\/A|SEM\s+EVENTOS|NENHUM\s+EVENTO|SEM\s+OCORRENCIAS)/.test(up) && !curEvent) continue;

    var popVal = extractFieldValue_(ln, ['POP']);
    if (popVal) {
      pushCurrent();
      var popEm = extractStatusEmoji_(ln) || '🟡';
      curEvent = {
        statusEmoji: popEm,
        severity: classifyEmojiSeverity_(popEm, ln),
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

    if (/^📌/.test(ln) || /\bSLOT\b|\bPON\b|\bCTO\b|\bOLT\b/.test(up)) {
      var slotClean = ln.replace(/^📌\s*/, '').trim();
      if (slotClean && !/^(EVENTO|ACAO|PREVISAO)\s*:/.test(normalizeUpper_(slotClean))) {
        curEvent.slots.push(slotClean);
        continue;
      }
    }
    var ev = extractFieldValue_(ln, ['Evento']);
    if (ev) { curEvent.evento = ev; continue; }
    var ac = extractFieldValue_(ln, ['A[cç][aã]o', 'Status']);
    if (ac) { curEvent.acao = ac; continue; }
    var prev = extractFieldValue_(ln, ['Previs[aã]o']);
    if (prev) { curEvent.previsao = prev; continue; }
  }
  pushCurrent();

  if (!linksPa && !eventosPa.length) return null;

  var activeEvents = eventosPa.filter(function (e) { return e.ativo; });
  var overallSeverity = (linksPa && linksPa.severity) || 'normal';
  for (var m = 0; m < activeEvents.length; m++) {
    if (activeEvents[m].severity === 'critico') overallSeverity = 'critico';
    else if (activeEvents[m].severity === 'atencao' && overallSeverity !== 'critico') overallSeverity = 'atencao';
  }

  var categoria = 'geral';
  if (overallSeverity === 'critico') {
    var hasRomp = activeEvents.some(function (e) { return normalizeUpper_(e.evento).indexOf('ROMPIMENTO') !== -1; });
    categoria = hasRomp ? 'massiva' : 'instabilidade';
  } else if (overallSeverity === 'atencao') {
    var hasManut = activeEvents.some(function (e) { return normalizeUpper_(e.evento).indexOf('MANUTEN') !== -1; });
    categoria = hasManut ? 'manutencao' : 'instabilidade';
  }

  var out = [];
  out.push('📢 STATUS OPERACIONAL DA REDE — PARÁ (PA)');
  if (atualizadoEm) out.push('🕒 Atualizado: ' + atualizadoEm);
  if (linksPa) {
    out.push('');
    out.push((linksPa.statusEmoji || '🟢') + ' LINKS REDE PA');
    if (linksPa.operadoras) out.push('🌐 Operadoras: ' + linksPa.operadoras);
    if (linksPa.impacto) out.push('👥 Impacto: ' + linksPa.impacto);
    if (linksPa.cidadesAfetadas) out.push('📍 Cidades afetadas: ' + linksPa.cidadesAfetadas);
  }
  out.push('');
  out.push('📡 EVENTOS FTTH - PA');
  if (!eventosPa.length) {
    out.push('🟢 Sem eventos FTTH registrados no Pará.');
  } else {
    eventosPa.forEach(function (e) {
      out.push('');
      out.push((e.statusEmoji || (e.ativo ? '🟡' : '🟢')) + ' POP: ' + e.pop);
      e.slots.forEach(function (s) { out.push('📌 ' + s); });
      if (e.evento) out.push('🚨 Evento: ' + e.evento);
      if (e.acao) out.push('👨‍🔧 Ação: ' + e.acao);
      if (e.previsao) out.push('⏳ Previsão: ' + e.previsao);
    });
  }

  var titulo = atualizadoEm
    ? ('Status Operacional NOC (PA) — ' + atualizadoEm).slice(0, 195)
    : 'Status Operacional NOC — Pará (PA)';

  return {
    uf: 'PA',
    atualizadoEm: atualizadoEm,
    overallSeverity: overallSeverity,
    categoria: categoria,
    titulo: titulo,
    mensagem: out.join('\n').slice(0, 4900),
    linksPa: linksPa || { statusEmoji: '🟢', severity: 'normal', operadoras: 'Normal', impacto: '🟢 Sem Impacto', cidadesAfetadas: 'N/A' },
    eventosPa: eventosPa,
    activeCount: activeEvents.length,
    totalEvents: eventosPa.length
  };
}

// ---------- Gravação Autenticada no Firestore via Service Account ----------

function getFirestoreAccessToken_(props) {
  var email = (props.getProperty('FIREBASE_CLIENT_EMAIL') || '').trim();
  var privateKey = (props.getProperty('FIREBASE_PRIVATE_KEY') || '').replace(/\\n/g, '\n').trim();
  if (!email || !privateKey) {
    throw new Error('Configure FIREBASE_CLIENT_EMAIL e FIREBASE_PRIVATE_KEY nas Propriedades do script.');
  }

  var now = Math.floor(Date.now() / 1000);
  var header = Utilities.base64EncodeWebSafe(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  var claim = Utilities.base64EncodeWebSafe(JSON.stringify({
    iss: email,
    scope: 'https://www.googleapis.com/auth/datastore',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600
  }));

  var toSign = header + '.' + claim;
  var sigBytes = Utilities.computeRsaSha256Signature(toSign, privateKey);
  var jwt = toSign + '.' + Utilities.base64EncodeWebSafe(sigBytes);

  var resp = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', {
    method: 'post',
    contentType: 'application/x-www-form-urlencoded',
    payload: {
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt
    },
    muteHttpExceptions: true
  });

  var body = JSON.parse(resp.getContentText() || '{}');
  if (!body.access_token) {
    throw new Error('Falha OAuth2 Firebase: ' + resp.getContentText());
  }
  return body.access_token;
}

function writeNocPaToFirestore_(parsed, props, extracted) {
  var projectId = (props.getProperty('FIREBASE_PROJECT_ID') || 'portal-suporte-et').trim();
  var token = getFirestoreAccessToken_(props);
  var nowIso = new Date().toISOString();
  var url = 'https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(projectId) +
    '/databases/(default)/documents/avisos/noc_status_pa';

  var body = {
    fields: {
      titulo: { stringValue: parsed.titulo },
      categoria: { stringValue: parsed.categoria },
      mensagem: { stringValue: parsed.mensagem },
      imagemBase64: { stringValue: '' },
      source: { stringValue: 'noc_whatsapp_pa' },
      uf: { stringValue: 'PA' },
      nocPaJson: { stringValue: JSON.stringify(parsed) },
      authorName: { stringValue: 'NOC • WhatsApp (' + (extracted.groupName || 'CALL CENTER <-> NOC') + ')' },
      ativo: { booleanValue: true },
      createdAt: { timestampValue: nowIso },
      updatedAt: { timestampValue: nowIso }
    }
  };

  var resp = UrlFetchApp.fetch(url, {
    method: 'patch',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + token },
    payload: JSON.stringify(body),
    muteHttpExceptions: true
  });

  var code = resp.getResponseCode();
  if (code < 200 || code >= 300) {
    throw new Error('Erro Firestore (' + code + '): ' + resp.getContentText());
  }
}

/**
 * Função de teste manual dentro do editor do Google Apps Script:
 * Selecione "testarComExemploReal" e clique em Executar para testar o envio ao Portal!
 */
function testarComExemploReal() {
  var sample = [
    '📢 STATUS OPERACIONAL DA REDE',
    '🕒 Atualizado: 30/12/2026 - 12:38 (AMT)',
    '',
    '━━━━━━━━━━━━━━━━━━━━━━',
    '📊 RESUMO EXECUTIVO',
    '',
    '🟢 LINKS REDE AM',
    '🌐 Operadoras: Normal',
    '👥 Impacto: 🟢 Sem Impacto',
    '📍 Cidades afetadas: N/A',
    '',
    '🟢 LINKS REDE PA',
    '🌐 Operadoras: Normal',
    '👥 Impacto: 🟢 Sem Impacto',
    '📍 Cidades afetadas: N/A',
    '',
    '═════════════════',
    '📡 EVENTOS FTTH - AM',
    '',
    '🟡 POP: SÃO JOSÉ',
    '📌 SLOT 3 PON 5',
    '🚨 Evento: ROMPIMENTO',
    '👨‍🔧 Ação: Equipe acionada.',
    '⏳ Previsão: N/A',
    '',
    '═════════════════',
    '📡 EVENTOS FTTH - PA',
    '',
    '🟡 POP: ALENQUER',
    '📌 SLOT 4 PON 5',
    '🚨 Evento: MANUTENÇÃO CORRETIVA DE SINAL',
    '👨‍🔧 Ação: Equipe atuando',
    '⏳ Previsão: N/A'
  ].join('\n');

  var parsed = parseNocBulletinPA_(sample);
  Logger.log(JSON.stringify(parsed, null, 2));

  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('FIREBASE_CLIENT_EMAIL') && props.getProperty('FIREBASE_PRIVATE_KEY')) {
    writeNocPaToFirestore_(parsed, props, { groupName: 'CALL CENTER <-> NOC' });
    Logger.log('Gravado com sucesso em avisos/noc_status_pa!');
  } else {
    Logger.log('Parser OK! Configure as propriedades FIREBASE_CLIENT_EMAIL e FIREBASE_PRIVATE_KEY para gravar no Firestore.');
  }
}
