// Base de Conhecimento Expandida da FOX INDIE (100% local + Wikipédia PT-BR gratuita, R$ 0)
// - Camada 2A: Glossário completo de Telecom / Provedor de Internet (ISP) focado no atendimento Amazonet
// - Camada 2B: Indexador automático sob demanda dos 7 manuais HTML de POPs (cache em memória)
// - Camada 3: Consulta automática gratuita na API pública da Wikipédia PT-BR (CORS liberado, sem API key)
// - Utilitário de importação de arquivos (.txt, .md, .csv) para a liderança alimentar a base própria

import { norm } from './utils.js';
import { MANUALS } from '../pops.js';

const STOPWORDS = new Set([
  'a', 'o', 'as', 'os', 'um', 'uma', 'uns', 'umas', 'de', 'da', 'do', 'das', 'dos',
  'em', 'no', 'na', 'nos', 'nas', 'por', 'para', 'pra', 'com', 'sem', 'sob', 'sobre',
  'e', 'ou', 'mas', 'se', 'que', 'qual', 'quais', 'quem', 'onde', 'quando', 'como',
  'porque', 'por que', 'pq', 'eh', 'e', 'sao', 'ser', 'esta', 'estao', 'ter', 'tem',
  'me', 'te', 'meu', 'minha', 'seu', 'sua', 'isso', 'isto', 'aquele', 'aquela',
  'explica', 'explique', 'significa', 'significado', 'funciona', 'serve', 'diferenca',
  'entre', 'fala', 'diga', 'diz', 'quero', 'saber', 'duvida', 'ajuda', 'favor',
  'porfavor', 'fox', 'indie', 'luna', 'cliente', 'suporte'
]);

export function extractQueryTokens(raw) {
  return norm(raw || '')
    .split(/[^a-z0-9]+/)
    .filter(t => t.length >= 2 && !STOPWORDS.has(t));
}

// ============================================================================
// CAMADA 2A — GLOSSÁRIO COMPLETO DE TELECOM / PROVEDOR (ISP)
// ============================================================================
export const ISP_GLOSSARY = [
  {
    id: 'isp_cgnat',
    topic: 'cgnat',
    title: 'CGNAT (Carrier-Grade NAT / NAT de Operadora)',
    keywords: ['cgnat', 'cg-nat', 'cg nat', '100.64', 'nat de operadora', 'nat estrito', 'nat moderado', 'nat tipo 3', 'ip compartilhado', 'compartilhamento de ip'],
    summary: '<strong>CGNAT (Carrier-Grade NAT)</strong> é uma tecnologia usada pelos provedores de internet para <strong>compartilhar um mesmo IPv4 público entre vários clientes</strong>, usando internamente a faixa privada <code>100.64.0.0/10</code> (ex.: IP na WAN começando com <code>100.64...</code> a <code>100.127...</code>).',
    bullets: [
      '🌍 <strong>Por que existe?</strong> Os endereços IPv4 no mundo acabaram (esgotamento do IPv4). O CGNAT permite que todos naveguem normalmente enquanto a internet migra para o <strong>IPv6</strong>.',
      '🎮 <strong>Quando o cliente percebe?</strong> No uso comum (YouTube, redes sociais, bancos, WhatsApp) não muda nada. Pode impactar quem usa <strong>acesso externo direto a câmeras/DVR por IP</strong>, <strong>servidores locais</strong>, <strong>abertura de portas (Port Forwarding)</strong> ou alguns <strong>jogos online (NAT Estrito / Tipo 3)</strong>.',
      '🛠️ <strong>Como conferir no atendimento?</strong> Olhe o IP da WAN no roteador/ONU ou Hubsoft: se estiver entre <code>100.64.x.x</code> e <code>100.127.x.x</code>, o cliente está em CGNAT.',
      '✅ <strong>Qual a solução?</strong> Para câmeras modernas, usar acesso em <strong>nuvem/P2P</strong> (Intelbras Cloud, Hik-Connect) resolve sem sair do CGNAT. Para jogos ou serviços compatíveis, validar se o <strong>IPv6</strong> está ativo. Se o cliente realmente precisar de acesso direto por IPv4/portas, orientar sobre a contratação de <strong>IP Público / IP Fixo</strong> ou escalonar conforme regra comercial/NOC.'
    ],
    mask: 'Cliente questionou sobre CGNAT / acesso externo / tipo de NAT. Explicado o funcionamento do compartilhamento IPv4 (faixa 100.64.0.0/10), validado IPv6 ativo na sessão PPPoE e orientado sobre uso de nuvem/P2P ou contratação de IP Público conforme necessidade.',
    tab: 'pops'
  },
  {
    id: 'isp_ipv6',
    topic: 'ipv6',
    title: 'IPv4 vs IPv6 (Dual Stack)',
    keywords: ['ipv6', 'ipv4', 'dual stack', 'dual-stack', 'prefixo', '/56', '/64', 'dhcpv6', 'slaac'],
    summary: '<strong>IPv6</strong> é a nova geração de endereçamento da internet (128 bits, ex.: <code>2804:...</code>) criada para substituir o <strong>IPv4</strong> (32 bits, ex.: <code>191.x.x.x</code>), que se esgotou.',
    bullets: [
      '🚀 <strong>Vantagem prática:</strong> no IPv6 cada equipamento recebe um endereço <strong>público real</strong> (sem CGNAT), melhorando rotas diretas, jogos compatíveis e estabilidade em redes modernas.',
      '🔀 <strong>Dual Stack:</strong> significa que a conexão entrega <strong>IPv4 + IPv6 ao mesmo tempo</strong>, garantindo compatibilidade com sites antigos e novos.',
      '🛠️ <strong>Dica de suporte:</strong> se alguns sites abrem (Google/YouTube/Facebook) e outros não (bancos/sites antigos), teste se o <strong>IPv4</strong> caiu e só o IPv6 está ativo (ou o inverso — problema de DNS/MTU).'
    ],
    mask: 'Validada pilha dupla (IPv4/IPv6) na autenticação do cliente e realizados testes de navegação e resolução DNS.',
    tab: 'pops'
  },
  {
    id: 'isp_ip_publico_fixo',
    topic: 'ip_publico',
    title: 'IP Público, IP Privado e IP Fixo',
    keywords: ['ip publico', 'ip valido', 'ip fixo', 'ip estatico', 'ip dinamico', 'ip privado', 'ip dedicado'],
    summary: 'Entender a diferença entre <strong>IP Privado</strong>, <strong>IP Público Dinâmico</strong> e <strong>IP Fixo</strong> evita promessas erradas no atendimento:',
    bullets: [
      '🏠 <strong>IP Privado (LAN / CGNAT):</strong> usado dentro da rede local (<code>192.168.x.x</code>, <code>10.x.x.x</code>) ou no CGNAT (<code>100.64.x.x</code>). Não é acessível diretamente de fora da internet.',
      '🌐 <strong>IP Público Dinâmico:</strong> endereço válido na internet atribuído exclusivamente ao cliente, mas pode mudar quando a sessão PPPoE reconecta.',
      '📌 <strong>IP Fixo (Estático):</strong> endereço público exclusivo que <strong>nunca muda</strong>. Muito pedido por empresas (PJ), sistemas de ERP, VPN corporativa e DVR antigo.',
      '💡 <strong>Atenção:</strong> verifique sempre com o Comercial/NOC a disponibilidade e valor mensal antes de confirmar liberação de IP Público/Fixo.'
    ],
    tab: 'native'
  },
  {
    id: 'isp_pppoe',
    topic: 'pppoe',
    title: 'PPPoE (Autenticação do Cliente)',
    keywords: ['pppoe', 'autenticacao', 'autenticar', 'concentrador', 'bng', 'bras', 'erro 651', 'erro 691', 'sessao travada', 'usuario pppoe'],
    summary: '<strong>PPPoE (Point-to-Point Protocol over Ethernet)</strong> é o protocolo que autentica o <strong>usuário e senha</strong> do cliente no concentrador (BNG/MikroTik/Huawei) para liberar o acesso à internet.',
    bullets: [
      '🔑 <strong>Quando falha a autenticação:</strong> o sinal óptico (PON) pode estar <strong>verde e normal</strong>, mas o cliente fica sem internet porque a sessão PPPoE não subiu.',
      '🔍 <strong>Causas mais comuns:</strong> roteador resetado de fábrica (perdeu login PPPoE), senha alterada, <strong>MAC travado</strong> na sessão antiga, bloqueio financeiro/suspensão ou cabo invertido (LAN em vez de WAN).',
      '🛠️ <strong>Checklist rápido:</strong> conferir status do contrato (ativo/bloqueado), validar login/senha PPPoE, checar se há sessão presa (desconectar/limpar MAC se aplicável) e confirmar cabo na porta <strong>WAN</strong>.'
    ],
    mask: 'Verificada autenticação PPPoE no concentrador/Hubsoft. Conferidos credenciais, porta WAN e limpeza de sessão/MAC para restabelecimento da conexão.',
    tab: 'pops'
  },
  {
    id: 'isp_dns',
    topic: 'dns',
    title: 'DNS (Sistema de Nomes de Domínio)',
    keywords: ['dns', 'servidor dns', 'resolucao de nomes', '8.8.8.8', '1.1.1.1', 'nao resolve', 'site nao abre'],
    summary: '<strong>DNS (Domain Name System)</strong> é a "agenda telefônica" da internet: traduz nomes como <code>google.com</code> para endereços IP numéricos.',
    bullets: [
      '⚠️ <strong>Sintoma clássico de falha de DNS:</strong> o cliente está conectado no Wi-Fi, às vezes até recebe WhatsApp ou pinga <code>8.8.8.8</code>, mas <strong>sites não abrem</strong> ou exibem <code>DNS_PROBE_FINISHED</code>.',
      '🧪 <strong>Teste rápido:</strong> testar DNS público conhecido (Google <code>8.8.8.8</code> / <code>8.8.4.4</code> ou Cloudflare <code>1.1.1.1</code>) no roteador ou dispositivo. Se normalizar, o DNS configurado anteriormente estava falhando.',
      '🛡️ <strong>Atenção:</strong> nunca deixe DNS desconhecido/suspeito configurado no roteador (pode indicar invasão/DNS Hijacking).'
    ],
    mask: 'Identificada falha de resolução DNS. Ajustados servidores DNS no equipamento/roteador e validada abertura normal de sites e aplicativos.',
    tab: 'pops'
  },
  {
    id: 'isp_dhcp',
    topic: 'dhcp',
    title: 'DHCP (Distribuição Automática de IP)',
    keywords: ['dhcp', 'conflito de ip', 'sem endereco ip', 'obtendo endereco ip', 'lease', 'faixa de ip', '169.254'],
    summary: '<strong>DHCP</strong> é o serviço do roteador que entrega automaticamente um <strong>endereço IP local, máscara, gateway e DNS</strong> para cada celular, TV ou PC que conecta na rede.',
    bullets: [
      '📱 <strong>Sintoma de falha:</strong> celular fica preso em <em>"Obtendo endereço IP..."</em> ou PC pega IP <code>169.254.x.x</code> (APIPA = não conseguiu falar com o servidor DHCP).',
      '🚨 <strong>Erro muito comum em casa com 2 roteadores:</strong> os dois roteadores com DHCP ligado na mesma rede (cabo plugado em LAN-LAN) causam <strong>conflito de IP</strong> e quedas aleatórias.',
      '✅ <strong>Como corrigir:</strong> reiniciar o roteador, verificar se há cabo em loop ou segundo roteador com DHCP duplicado (em modo repetidor/AP, o DHCP do secundário deve ficar <strong>desativado</strong>).'
    ],
    tab: 'pops'
  },
  {
    id: 'isp_bridge_router',
    topic: 'bridge',
    title: 'Modo Bridge vs Modo Roteador (Duplo NAT)',
    keywords: ['bridge', 'modo bridge', 'duplo nat', 'double nat', 'roteador proprio', 'ap', 'access point'],
    summary: 'Define quem faz o trabalho de autenticar e gerenciar a rede do cliente:',
    bullets: [
      '🌉 <strong>ONU em Modo Bridge:</strong> funciona apenas como uma "ponte transparente" convertendo fibra em cabo de rede. Quem disca o <strong>PPPoE</strong>, gerencia DHCP e distribui Wi-Fi é o <strong>roteador</strong> ligado na porta WAN.',
      '📡 <strong>ONT em Modo Roteador (Router):</strong> a própria ONU/ONT da fibra já autentica PPPoE, faz NAT, DHCP e distribui Wi-Fi.',
      '⚠️ <strong>Duplo NAT (Double NAT):</strong> acontece quando a ONT já está em modo Roteador <strong>e</strong> o cliente liga outro roteador próprio pela porta WAN. Gera lentidão em jogos, falha em câmeras e dificuldade de gerenciamento. Solução: colocar a ONT em <strong>Bridge</strong> ou configurar o 2º roteador em modo <strong>Access Point (AP)</strong>.'
    ],
    tab: 'pops'
  },
  {
    id: 'isp_nat_portas_dmz',
    topic: 'nat',
    title: 'NAT, Redirecionamento de Portas, DMZ e UPnP',
    keywords: ['nat', 'port forwarding', 'redirecionamento de porta', 'abrir porta', 'abertura de porta', 'dmz', 'upnp', 'dvr', 'camera', 'acesso remoto'],
    summary: 'Recursos usados quando um equipamento interno (câmera, DVR, console de game, servidor) precisa receber conexões vindas da internet:',
    bullets: [
      '🚪 <strong>Port Forwarding (Redirecionamento de Portas):</strong> direciona uma porta específica (ex.: <code>37777</code> do DVR) para o IP fixo interno daquele aparelho na LAN.',
      '🔓 <strong>DMZ:</strong> expõe <em>todas</em> as portas para um único IP interno (usado só em testes ou casos específicos — menos seguro que abrir apenas a porta necessária).',
      '🎮 <strong>UPnP:</strong> permite que jogos/consoles peçam abertura automática de portas no roteador.',
      '🚨 <strong>Regra de ouro:</strong> redirecionamento de portas e DMZ <strong>NÃO funcionam atrás de CGNAT</strong> — o cliente precisa ter <strong>IP Público válido</strong> (ou usar acesso via nuvem/P2P do fabricante).'
    ],
    tab: 'pops'
  },
  {
    id: 'isp_gpon_ftth',
    topic: 'gpon',
    title: 'FTTH / GPON: OLT, Splitter, CTO, Drop e Conectores (APC/UPC)',
    keywords: ['gpon', 'epon', 'ftth', 'olt', 'cto', 'splitter', 'drop', 'apc', 'upc', 'conector verde', 'conector azul', 'pon', 'fibra optica'],
    summary: 'Caminho completo da internet em fibra óptica (<strong>FTTH</strong> — Fiber To The Home) da central da Amazonet até a casa do cliente:',
    bullets: [
      '🏢 <strong>OLT:</strong> equipamento principal na central do provedor que envia o sinal de luz pela fibra.',
      '🔀 <strong>Splitter / CTO (Caixa de Terminação Óptica):</strong> fica no poste da rua e divide a luz de uma fibra para vários clientes (ex.: 1:8 ou 1:16).',
      '🧵 <strong>Cabo Drop:</strong> o cabo de fibra preto que vai da CTO no poste até a residência.',
      '🟢 <strong>Conector APC (Verde — polimento angular 8°) vs 🔵 UPC (Azul — plano):</strong> <strong>nunca misture verde com azul!</strong> Encaixar APC em UPC gera alta atenuação, reflexão e pode danificar o conector.',
      '📦 <strong>ONU / ONT:</strong> fica na casa do cliente e converte a luz da fibra em internet (cabo e/ou Wi-Fi).'
    ],
    tab: 'pops'
  },
  {
    id: 'isp_mesh_cabo',
    topic: 'mesh',
    title: 'Rede Mesh, Repetidor e Cabo de Rede (Cat5e vs Cat6 / Fast vs Gigabit)',
    keywords: ['mesh', 'repetidor', 'cabo de rede', 'cat5', 'cat5e', 'cat6', 'rj45', 'cabo utp', 'ethernet', 'barra 100', '100mbps', 'gigabit'],
    summary: 'Boas práticas para ampliar o Wi-Fi e garantir que o plano contratado passe inteiro:',
    bullets: [
      '🕸️ <strong>Rede Mesh vs Repetidor comum:</strong> o <strong>Mesh</strong> cria uma rede única inteligente (roaming suave sem cair a chamada ao andar pela casa). Repetidor simples costuma cortar a velocidade pela metade e aumentar o ping.',
      '🔌 <strong>Cabo Cat5e / Cat6 (8 vias):</strong> suporta <strong>Gigabit (1000 Mbps)</strong>. Se o cabo tiver crimpagem ruim ou só 4 vias (Cat5 antigo/danificado), a placa cai para <strong>Fast Ethernet (100 Mbps)</strong> e trava o SpeedTest em ~94 Mbps!',
      '✅ <strong>Dica rápida:</strong> sempre que o plano for acima de 100 Mega e no cabo bater 90–95 Mega cravados, verifique se a placa de rede / porta LAN / cabo negociou em <strong>100 Mbps</strong> em vez de <strong>1.0 Gbps</strong>.'
    ],
    tab: 'pops'
  },
  {
    id: 'isp_vlan_mtu_perda',
    topic: 'vlan_mtu',
    title: 'VLAN, MTU, Perda de Pacotes (Packet Loss) e Bufferbloat',
    keywords: ['vlan', 'mtu', 'packet loss', 'perda de pacote', 'perda de pacotes', 'bufferbloat', 'tracert', 'traceroute', 'mtr', 'rota'],
    summary: 'Termos técnicos avançados que aparecem no suporte N2 / NOC:',
    bullets: [
      '🏷️ <strong>VLAN:</strong> separa logicamente o tráfego na mesma fibra (ex.: uma VLAN para Internet, outra para Gerência/TR-069 ou Telefonia). VLAN errada impede a ONU/roteador de autenticar.',
      '📦 <strong>MTU (ex.: 1492 em PPPoE / 1500 Ethernet):</strong> tamanho máximo de cada pacote. MTU mal ajustado causa sintoma clássico de <em>"alguns sites abrem e outros ficam carregando infinito"</em>.',
      '📉 <strong>Perda de Pacotes (Packet Loss):</strong> porcentagem de dados que somem no caminho. Acima de <strong>1%</strong> já causa travamento em jogos, voz picotando no VoIP e quedas em reuniões.',
      '🧭 <strong>Traceroute / MTR:</strong> mostra em qual salto (roteador do cliente, rede interna do provedor ou rota internacional) está ocorrendo latência alta ou perda de pacotes — ouro para escalonar ao <strong>NOC</strong>!'
    ],
    tab: 'pops'
  },
  {
    id: 'isp_tr069_acs',
    topic: 'tr069',
    title: 'TR-069 / ACS (Gerenciamento Remoto de ONU/Roteador)',
    keywords: ['tr069', 'tr-069', 'acs', 'preset', 'gerencia remota', 'acesso remoto roteador', 'cwmp'],
    summary: '<strong>TR-069 (CWMP)</strong> é o protocolo que permite ao sistema <strong>ACS</strong> da Amazonet enxergar e configurar a ONU/roteador do cliente remotamente (trocar senha Wi-Fi, canal, reiniciar, checar clientes conectados) sem precisar ir até o local.',
    bullets: [
      '🔧 <strong>Uso no atendimento:</strong> agiliza alterações de SSID/senha Wi-Fi, verificação de dispositivos conectados e diagnóstico de sinal/temperatura.',
      '⚠️ <strong>Quando não comunica no ACS:</strong> ONU offline/desligada, cliente trocou para roteador particular sem suporte ao ACS, ou firmware/URL de gerência desconfigurada.'
    ],
    tab: 'pops'
  }
];

export function matchIspGlossary(raw) {
  const q = norm(raw || '');
  if (!q) return null;
  const tokens = extractQueryTokens(raw);
  let best = null;
  let bestScore = 0;

  for (const item of ISP_GLOSSARY) {
    let score = 0;
    for (const kw of item.keywords) {
      const nkw = norm(kw);
      if (!nkw) continue;
      if (q === nkw) score += 12;
      else if (nkw.length >= 3 && new RegExp(`(^|[^a-z0-9])${nkw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(q)) {
        score += nkw.includes(' ') ? 8 : 6;
      } else if (nkw.length >= 4 && q.includes(nkw)) {
        score += 4;
      }
    }
    if (score === 0 && tokens.length) {
      const hay = norm(`${item.title} ${item.keywords.join(' ')}`);
      const hits = tokens.filter(t => t.length >= 3 && hay.includes(t)).length;
      if (hits >= 2) score += hits * 2;
    }
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }
  return bestScore >= 4 ? best : null;
}

// ============================================================================
// CAMADA 2B — INDEXADOR AUTOMÁTICO DOS 7 MANUAIS HTML DE POPS (CACHE EM MEMÓRIA)
// ============================================================================
let manualChunksPromise = null;

function cleanText(str) {
  return String(str || '').replace(/\s+/g, ' ').trim();
}

function extractSectionsFromHtml(html, manual) {
  const chunks = [];
  try {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script, style, nav, button, svg, iframe, input, select, textarea').forEach(el => el.remove());

    const headings = Array.from(doc.querySelectorAll('h1, h2, h3, h4'));
    headings.forEach(h => {
      const headingText = cleanText(h.textContent);
      if (!headingText || headingText.length < 4) return;

      const parentSection = h.closest('section, article, .card, main') || h.parentElement;
      const pieces = [];
      let sibling = h.nextElementSibling;
      let steps = 0;
      while (sibling && steps < 6) {
        if (/^H[1-4]$/.test(sibling.tagName)) break;
        const txt = cleanText(sibling.textContent);
        if (txt && txt.length >= 20) pieces.push(txt);
        sibling = sibling.nextElementSibling;
        steps += 1;
      }
      if (!pieces.length && parentSection) {
        const fallbackTxt = cleanText(parentSection.textContent).replace(headingText, '').trim();
        if (fallbackTxt.length >= 25) pieces.push(fallbackTxt);
      }
      const body = pieces.join(' ').slice(0, 620);
      if (body.length < 25) return;

      chunks.push({
        manualId: manual.id,
        manualCode: manual.code,
        manualLabel: manual.label,
        heading: headingText.slice(0, 120),
        snippet: body.length >= 420 ? `${body.slice(0, 415).trim()}…` : body,
        searchHeading: norm(headingText),
        searchFull: norm(`${manual.code} ${manual.shortTitle} ${manual.keywords || ''} ${headingText} ${body}`)
      });
    });
  } catch (err) {
    console.warn('[FOX INDIE] Falha ao indexar manual:', manual.file, err);
  }
  return chunks;
}

export async function loadManualChunks() {
  if (!manualChunksPromise) {
    manualChunksPromise = Promise.all(
      (MANUALS || []).map(async (m) => {
        try {
          const res = await fetch(`./${m.file}`, { cache: 'force-cache' });
          if (!res.ok) return [];
          const html = await res.text();
          return extractSectionsFromHtml(html, m);
        } catch {
          return [];
        }
      })
    ).then(lists => lists.flat());
  }
  return manualChunksPromise;
}

export async function searchManualsContent(raw) {
  const tokens = extractQueryTokens(raw).filter(t => t.length >= 3);
  if (!tokens.length) return null;
  const chunks = await loadManualChunks();
  if (!chunks.length) return null;

  let best = null;
  let bestScore = 0;

  for (const ch of chunks) {
    let score = 0;
    let matchedTokens = 0;
    for (const tok of tokens) {
      const reWord = new RegExp(`(^|[^a-z0-9])${tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
      if (reWord.test(ch.searchHeading)) {
        score += 5;
        matchedTokens += 1;
      } else if (reWord.test(ch.searchFull)) {
        score += 2;
        matchedTokens += 1;
      }
    }
    const coverage = matchedTokens / tokens.length;
    if (matchedTokens === 0) continue;
    if (tokens.length >= 2 && coverage < 0.5) continue;
    if (tokens.length === 1 && score < 5) continue;

    const total = score + (coverage === 1 ? 3 : 0);
    if (total > bestScore) {
      bestScore = total;
      best = ch;
    }
  }
  return bestScore >= 5 ? best : null;
}

// ============================================================================
// CAMADA 3 — CONSULTA AUTOMÁTICA GRATUITA NA WIKIPÉDIA PT-BR (CORS LIBERADO, R$ 0)
// ============================================================================
const WIKI_CACHE = new Map();

const INTERNAL_PROCEDURAL_RE = /\b(como\s+(?:posso|faco|fazer|oferecer|solicitar|abrir|lancar|registrar|cancelar|transferir|vender|agendar|reagendar|cobrar|liberar|desbloquear|trocar|mudar|alterar|atender|tratar|proceder)|oferecer|migracao\s+de\s+plano|migrar\s+plano|upgrade|downgrade|fidelidade|multa|cancelamento|desconto|fatura|boleto|segunda\s+via|hubsoft|amazonet|mania|visita\s+tecnica|ordem\s+de\s+servico|agendamento|reagendamento|procedimento|protocolo\s+interno|plano\s+de\s+internet|contrato|instalacao|retirada\s+de\s+equipamento|comodato)\b/;

const DEFINITIONAL_START_RE = /^(?:o\s+que\s+(?:e|é|sao|são|significa)|qual\s+(?:e|é)\s+o\s+significado\s+de|me\s+explica(?:\s+o\s+que\s+(?:e|é))?|explique(?:\s+o\s+que\s+(?:e|é))?|como\s+funciona|para\s+que\s+serve|defina|definicao\s+de|definição\s+de)\b/i;

const OFFTOPIC_DESC_RE = /\b(politic|presidente|senador|deputad|governador|prefeit|futebolist|jogador|cantor|cantora|ator|atriz|filme|novela|album|banda|municipio|comuna|escritor|jornalista|empresari|club\s+de\s+futebol|time\s+de\s+futebol|selecao)\b/;

function cleanWikiQuery(raw) {
  let s = String(raw || '').trim();
  s = s.replace(/^[¿?¡!\s]+|[¿?¡!\s]+$/g, '');
  s = s.replace(/^(?:luna|fox\s+indie)[,:\s-]+/i, '');
  s = s.replace(/^(o\s+que\s+(?:e|é|sao|são|significa)|qual\s+(?:e|é)\s+o\s+significado\s+de|me\s+explica(?:\s+o\s+que\s+(?:e|é))?|explique(?:\s+o\s+que\s+(?:e|é))?|como\s+funciona|para\s+que\s+serve|defina|definicao\s+de|definição\s+de)\s+/i, '');
  s = s.replace(/^(?:o|a|os|as|um|uma)\s+/i, '');
  s = s.replace(/[?!.]+$/g, '').trim();
  return s;
}

export function isEligibleForWikipedia(raw) {
  const trimmed = String(raw || '').trim();
  const qNorm = norm(trimmed);
  if (!qNorm || qNorm.length < 2) return false;
  // Nunca consultar Wikipédia para procedimentos internos/comerciais da empresa
  if (INTERNAL_PROCEDURAL_RE.test(qNorm)) return false;

  const cleaned = cleanWikiQuery(trimmed);
  const tokens = extractQueryTokens(cleaned);
  if (!tokens.length || tokens.length > 4) return false;

  const isDefinitional = DEFINITIONAL_START_RE.test(trimmed.replace(/^(?:luna|fox\s+indie)[,:\s-]+/i, ''));
  // Permite perguntas conceituais ("o que é X", "como funciona X") ou termos curtos (1 a 3 palavras)
  return isDefinitional || tokens.length <= 3;
}

function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function titleMatchesQuery(titleNorm, termNorm, qTokens) {
  if (!titleNorm || !termNorm) return false;
  if (titleNorm === termNorm) return true;
  if (termNorm.length >= 3 && new RegExp(`(^|[^a-z0-9])${escapeRegex(termNorm)}([^a-z0-9]|$)`).test(titleNorm)) {
    return true;
  }
  if (!qTokens.length) return false;
  const matched = qTokens.filter(tok =>
    tok.length >= 2 && new RegExp(`(^|[^a-z0-9])${escapeRegex(tok)}([^a-z0-9]|$)`).test(titleNorm)
  ).length;
  if (qTokens.length === 1) return matched === 1;
  return (matched / qTokens.length) >= 0.6;
}

export async function searchWikipediaPt(raw) {
  if (!isEligibleForWikipedia(raw)) return null;
  const term = cleanWikiQuery(raw);
  if (!term || term.length < 2 || term.length > 80) return null;

  const termNorm = norm(term);
  if (WIKI_CACHE.has(termNorm)) return WIKI_CACHE.get(termNorm);

  try {
    const searchUrl = `https://pt.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(term)}&srlimit=5&utf8=1&format=json&origin=*`;
    const searchRes = await fetch(searchUrl, { signal: AbortSignal.timeout ? AbortSignal.timeout(5500) : undefined });
    if (!searchRes.ok) return null;
    const searchData = await searchRes.json();
    const hits = searchData?.query?.search || [];
    if (!hits.length) {
      WIKI_CACHE.set(termNorm, null);
      return null;
    }

    const qTokens = extractQueryTokens(term);
    const isShortAcronym = /^[a-z0-9-]{2,7}$/.test(termNorm);

    // 1º tenta correspondência direta no título (nunca cai cegamente no hits[0]!)
    let chosen = hits.find(h => titleMatchesQuery(norm(h.title), termNorm, qTokens)) || null;

    // 2º para siglas técnicas (ex.: BGP -> "Border Gateway Protocol"), aceita se o snippet/resumo definir a sigla exata
    if (!chosen && isShortAcronym) {
      chosen = hits.find(h => {
        const snipNorm = norm(String(h.snippet || '').replace(/<[^>]+>/g, ' '));
        return new RegExp(`(^|[^a-z0-9])${escapeRegex(termNorm)}([^a-z0-9]|$)`).test(snipNorm);
      }) || null;
      // Fallback caso o mock/API não traga snippet para a sigla, valida na frase inicial do resumo abaixo
      if (!chosen && hits.length === 1) {
        chosen = hits[0];
      }
    }

    if (!chosen) {
      WIKI_CACHE.set(termNorm, null);
      return null;
    }

    const summaryUrl = `https://pt.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(chosen.title)}`;
    const sumRes = await fetch(summaryUrl, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout ? AbortSignal.timeout(5500) : undefined
    });
    if (!sumRes.ok) return null;
    const sumData = await sumRes.json();
    const extract = cleanText(sumData?.extract || '');
    if (!extract || extract.length < 30 || sumData?.type === 'disambiguation') {
      WIKI_CACHE.set(termNorm, null);
      return null;
    }

    const titleNorm = norm(sumData.title || chosen.title);
    const descNorm = norm(sumData.description || '');
    const leadNorm = norm(extract.slice(0, 180));

    // Rejeita biografias, políticos, artistas, filmes e municípios fora de contexto
    if (OFFTOPIC_DESC_RE.test(descNorm)) {
      WIKI_CACHE.set(termNorm, null);
      return null;
    }

    // Validação final: ou o título bate com o termo, ou a sigla aparece explicitamente na frase inicial do resumo
    const validTitle = titleMatchesQuery(titleNorm, termNorm, qTokens);
    const validAcronymLead = isShortAcronym && new RegExp(`(^|[^a-z0-9])${escapeRegex(termNorm)}([^a-z0-9]|$)`).test(leadNorm);
    if (!validTitle && !validAcronymLead) {
      WIKI_CACHE.set(termNorm, null);
      return null;
    }

    const result = {
      title: sumData.title || chosen.title,
      description: sumData.description || '',
      extract: extract.length > 460 ? `${extract.slice(0, 455).trim()}…` : extract,
      url: sumData?.content_urls?.desktop?.page || `https://pt.wikipedia.org/wiki/${encodeURIComponent(chosen.title)}`
    };
    WIKI_CACHE.set(termNorm, result);
    return result;
  } catch (err) {
    console.warn('[Luna] Falha ao consultar Wikipédia PT-BR:', err);
    return null;
  }
}

export function buildGoogleSearchUrl(raw) {
  const term = cleanWikiQuery(raw) || String(raw || '').trim();
  return `https://www.google.com/search?q=${encodeURIComponent(`${term} telecom provedor internet`)}`;
}

// ============================================================================
// IMPORTADOR DE ARQUIVOS (.txt / .md / .csv) PARA A LIDERANÇA
// ============================================================================
function parseCsvRow(line, sep) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === sep && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export function parseKnowledgeImportText(content, filename = '') {
  const text = String(content || '').replace(/\r\n/g, '\n').replace(/^\uFEFF/, '').trim();
  if (!text) return [];
  const ext = String(filename || '').split('.').pop().toLowerCase();
  const items = [];
  const baseStamp = Date.now();

  // 1. Formato CSV (colunas: Tema;Palavras-chave;Resposta;Máscara;Aba)
  if (ext === 'csv' || (!text.includes('##') && text.split('\n')[0].includes(';'))) {
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
    const sep = (lines[0].match(/;/g) || []).length >= (lines[0].match(/,/g) || []).length ? ';' : ',';
    const startIdx = /tema|titulo|pergunta|title|keyword|palavra/i.test(lines[0]) ? 1 : 0;

    for (let i = startIdx; i < lines.length; i += 1) {
      const cols = parseCsvRow(lines[i], sep);
      const title = (cols[0] || '').slice(0, 110);
      const keywords = (cols[1] || title).slice(0, 220);
      const reply = (cols[2] || '').slice(0, 1200);
      const mask = (cols[3] || '').slice(0, 600);
      const tab = (cols[4] || '').trim().toLowerCase();
      if (title && reply) {
        items.push({
          id: `kb_imp_${baseStamp}_${i}`,
          title,
          keywords,
          reply,
          mask,
          tab: ['pops', 'escalas', 'native', 'valor-equipamentos', 'ferramentas', 'avisos', 'gameficacao', 'ipc'].includes(tab) ? tab : ''
        });
      }
    }
    if (items.length) return items;
  }

  // 2. Formato Markdown / TXT estruturado por cabeçalhos (# / ##) ou blocos separados por ---
  const blocks = /^#{1,3}\s+/m.test(text)
    ? text.split(/(?=^#{1,3}\s+)/m)
    : text.split(/\n\s*---+\s*\n|\n{2,}/);

  blocks.forEach((blk, idx) => {
    const cleanBlk = blk.trim();
    if (!cleanBlk || cleanBlk.length < 15) return;

    const lines = cleanBlk.split('\n').map(l => l.trim()).filter(Boolean);
    if (!lines.length) return;

    let title = lines[0].replace(/^#{1,3}\s*/, '').replace(/^(?:tema|t[ií]tulo|pergunta|p)\s*:\s*/i, '').trim();
    let keywords = '';
    let mask = '';
    const replyLines = [];

    for (let i = 1; i < lines.length; i += 1) {
      const ln = lines[i];
      if (/^(?:palavras?[- ]?chave|keywords?|tags?)\s*:/i.test(ln)) {
        keywords = ln.replace(/^[^:]+:\s*/, '').trim();
      } else if (/^(?:m[aá]scara|mask)\s*:/i.test(ln)) {
        mask = ln.replace(/^[^:]+:\s*/, '').trim();
      } else {
        replyLines.push(ln.replace(/^(?:resposta|r)\s*:\s*/i, '').trim());
      }
    }

    // Se o bloco tem só 1 linha (ex.: "Tema: explicação longa...")
    if (!replyLines.length && title.includes(':')) {
      const colonIdx = title.indexOf(':');
      const left = title.slice(0, colonIdx).trim();
      const right = title.slice(colonIdx + 1).trim();
      if (left.length >= 2 && right.length >= 15) {
        title = left;
        replyLines.push(right);
      }
    }

    const reply = replyLines.join('\n').trim();
    if (!title || !reply) return;

    const autoKw = keywords || [title, ...extractQueryTokens(title)].join(', ');
    items.push({
      id: `kb_imp_${baseStamp}_${idx}`,
      title: title.slice(0, 110),
      keywords: autoKw.slice(0, 220),
      reply: reply.slice(0, 1200),
      mask: mask.slice(0, 600),
      tab: ''
    });
  });

  // 3. Fallback: arquivo inteiro como 1 tópico usando o nome do arquivo
  if (!items.length && text.length >= 20) {
    const fallbackTitle = (filename || 'Documento Importado').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    items.push({
      id: `kb_imp_${baseStamp}_0`,
      title: fallbackTitle.slice(0, 110),
      keywords: [fallbackTitle, ...extractQueryTokens(fallbackTitle)].join(', ').slice(0, 220),
      reply: text.slice(0, 1200),
      mask: '',
      tab: ''
    });
  }

  return items.slice(0, 40);
}
