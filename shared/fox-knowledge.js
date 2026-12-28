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
// CAMADA 2A-2 — ROTEIROS REAIS DE ATENDIMENTO (SUPORTE, HELPDESK, SAC & CS)
// ============================================================================
function ptStem(tok) {
  const s = String(tok || '');
  if (s.length <= 4) return s;
  return s.replace(/(?:coes|cao|mento|ando|endo|indo|ar|er|ir|es|s)$/, '') || s.slice(0, 4);
}

export function matchCustomKbSmart(raw, customKb = []) {
  const q = norm(raw || '');
  if (!q || !Array.isArray(customKb) || !customKb.length) return null;
  const qTokens = extractQueryTokens(raw);
  const qStems = qTokens.map(ptStem);

  let best = null;
  let bestScore = 0;

  for (const item of customKb) {
    const kws = String(item.keywords || '').split(/[,;]+/).map(s => norm(s)).filter(Boolean);
    let score = 0;

    for (const kw of kws) {
      if (kw.length < 2) continue;
      if (q === kw) {
        score += 14;
      } else if (q.includes(kw)) {
        score += kw.includes(' ') ? 10 : 6;
      } else {
        const kwTokens = extractQueryTokens(kw);
        if (kwTokens.length) {
          const matched = kwTokens.filter(kt => {
            const ks = ptStem(kt);
            return qTokens.includes(kt) || (ks.length >= 4 && qStems.some(qs => qs.startsWith(ks) || ks.startsWith(qs)));
          }).length;
          if (matched === kwTokens.length) {
            score += kwTokens.length >= 2 ? 8 : 5;
          } else if (kwTokens.length >= 2 && matched / kwTokens.length >= 0.65) {
            score += 4;
          }
        }
      }
    }

    if (score === 0 && qTokens.length >= 2) {
      const titleTokens = extractQueryTokens(item.title || '');
      const titleStems = titleTokens.map(ptStem);
      const overlap = qStems.filter(qs => qs.length >= 4 && titleStems.some(ts => ts.startsWith(qs) || qs.startsWith(ts))).length;
      if (overlap >= 2) score += overlap * 3;
    }

    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }

  return bestScore >= 5 ? best : null;
}

export const SUPPORT_PLAYBOOKS = [
  {
    id: 'pb_migracao_plano',
    topic: 'migracao_plano',
    title: 'Como Oferecer Migração / Upgrade de Plano',
    phrases: ['migracao de plano', 'migrar de plano', 'migrar plano', 'oferecer migracao', 'oferecer upgrade', 'trocar de plano', 'mudar de plano', 'subir plano', 'aumentar velocidade', 'aumentar plano', 'upgrade de plano', 'downgrade'],
    keywords: ['migracao', 'migrar', 'upgrade', 'downgrade', 'oferecer', 'plano', 'planos', 'mega'],
    minScore: 6,
    summary: 'Para <strong>oferecer uma migração (upgrade) de plano</strong> de forma natural e consultiva no atendimento, siga este roteiro:',
    bullets: [
      '🎯 <strong>1. Sondagem rápida (identifique a dor):</strong> pergunte quantos aparelhos usam a rede ao mesmo tempo (TVs 4K, celulares, câmeras, jogos, home office). Se o cliente reclama de lentidão com plano de entrada (ex.: 100M) e muitos dispositivos, o upgrade resolve na raiz!',
      '🔌 <strong>2. Confira compatibilidade do equipamento antes de ofertar:</strong> consulte <strong>Ferramentas → Compatibilidade de Planos</strong>! Planos acima de 100 Mega exigem equipamento <strong>Gigabit (1000M) + Wi-Fi 5 GHz / Wi-Fi 6</strong> (se o equipamento for Fast 100M, será necessário troca/adequação).',
      '💬 <strong>3. Abordagem consultiva (exemplo):</strong> <em>"Pelo perfil de uso da sua casa com vários aparelhos simultâneos, um plano acima entrega muito mais folga e estabilidade no Wi-Fi 5 GHz. Quer que eu verifique as condições de migração disponíveis pro seu contrato?"</em>',
      '📋 <strong>4. Regras de fechamento:</strong> confirme se está falando com o <strong>titular</strong>, valide financeiro em dia no Hubsoft, informe fidelidade/valores oficiais vigentes e encaminhe ou finalize junto ao <strong>Comercial / Retenção</strong> conforme a fila NATIVE.'
    ],
    mask: 'Cliente demonstrou interesse / perfil para migração de plano (upgrade). Realizada sondagem de uso simultâneo, verificada compatibilidade do equipamento em Ferramentas e encaminhado/orientado sobre condições comerciais vigentes.',
    tab: 'ferramentas'
  },
  {
    id: 'pb_dyinggasp_terminal',
    topic: 'dyinggasp',
    title: 'DyingGasp e Status no Terminal / OLT',
    phrases: ['dyinggasp', 'dying gasp', 'ultimo suspiro', 'phase state', 'terminal olt', 'quando usar o terminal', 'dyinggasp com los'],
    keywords: ['dyinggasp', 'terminal', 'olt', 'working', 'offline', 'energia', 'tomada'],
    minScore: 6,
    summary: 'Na consulta de diagnóstico no <strong>Terminal / OLT</strong>, o campo <code>Phase State</code> mostra exatamente por que a ONU caiu:',
    bullets: [
      '✅ <strong>working:</strong> ONU online e comunicando normalmente com a OLT.',
      '⚡ <strong>DyingGasp:</strong> a ONU enviou o "último suspiro" antes de apagar — indica <strong>falta de energia elétrica, fonte desligada ou tomada solta</strong> na residência.',
      '🔴 <strong>LOS / OffLine:</strong> perda de sinal óptico (fibra rompida, dobrada ou conector solto) ou perda de comunicação sem aviso elétrico.',
      '⚠️ <strong>Atenção (DyingGasp + LED LOS aceso na casa):</strong> acontece quando falta energia e a fibra também está sem sinal, ou a fonte está oscilando/danificada. Peça ao cliente para testar outra tomada e confira o histórico de desconexões no <strong>Terminal</strong>.'
    ],
    mask: 'Verificado status da ONU via Terminal/OLT (Phase State: DyingGasp / OffLine). Orientado cliente sobre conferência de energia elétrica, fonte e tomada antes de abertura de O.S.',
    tab: 'ferramentas'
  },
  {
    id: 'pb_sem_internet_geral',
    topic: 'sem_internet',
    title: 'Roteiro: Cliente Sem Internet (PON Verde / Sem Navegar)',
    phrases: ['sem internet', 'sem acesso', 'sem conexao', 'nao navega', 'parou de funcionar', 'caiu a internet', 'pon verde sem internet', 'wan apagado', 'wan vermelho'],
    keywords: ['sem', 'internet', 'conexao', 'navega', 'parou', 'pon', 'wan'],
    minScore: 6,
    summary: 'Quando o cliente está <strong>sem internet</strong> (e <em>não</em> está com LED LOS vermelho na ONU), siga esta ordem para resolver rápido:',
    bullets: [
      '1️⃣ <strong>Massivas e Financeiro:</strong> cheque primeiro os <strong>Avisos Operacionais</strong> (massiva na região/CTO) e o status no <strong>Hubsoft</strong> (suspensão/bloqueio financeiro).',
      '2️⃣ <strong>Autenticação PPPoE / OLT:</strong> valide se a ONU está <code>working</code> com sinal dBm normal (-14 a -25 dBm) e se a sessão PPPoE subiu (sem MAC travado).',
      '3️⃣ <strong>Cabo WAN e Reinício:</strong> se houver roteador separado, confirme o cabo vindo da ONU na porta <strong>WAN</strong> (não LAN) e faça reinício elétrico de 30 segundos (desligue ONU e roteador, ligue primeiro a ONU e depois o roteador).',
      '4️⃣ <strong>Teste cruzado:</strong> confirme se o problema ocorre em <em>todos</em> os aparelhos ou apenas em um dispositivo específico (se for só um, foque em Wi-Fi/DNS daquele aparelho).'
    ],
    mask: 'Cliente relatou ausência de conexão. Validada inexistência de massiva e bloqueio financeiro; conferidos status na OLT, sessão PPPoE, porta WAN e realizado reinício elétrico dos equipamentos.',
    tab: 'avisos'
  },
  {
    id: 'pb_lentidao_oscilacao',
    topic: 'lentidao',
    title: 'Roteiro: Internet Lenta, Oscilando ou Travando',
    phrases: ['internet lenta', 'esta lenta', 'ta lenta', 'muito lenta', 'oscilando', 'caindo toda hora', 'travando muito', 'lentidao no wifi', 'nao chega velocidade', 'nao bate velocidade'],
    keywords: ['lenta', 'lentidao', 'oscilando', 'oscilacao', 'travando', 'caindo', 'quedas', 'buffer'],
    minScore: 6,
    summary: 'Roteiro estruturado para resolver <strong>lentidão, oscilação ou travamentos</strong> sem pular etapas:',
    bullets: [
      '1️⃣ <strong>Sinal Óptico (dBm):</strong> confira na OLT se o sinal está entre <strong>-14 e -25 dBm</strong>. Abaixo de -27 dBm gera quedas e lentidão mesmo online!',
      '2️⃣ <strong>Banda Wi-Fi e Distância:</strong> confirme se o cliente está no <strong>Wi-Fi 5 GHz</strong> próximo ao roteador (no 2.4 GHz raramente passa de 50–80 Mega e sofre interferência de vizinhos).',
      '3️⃣ <strong>Teste Cabeado (Gigabit vs Fast):</strong> no cabo, se travar em ~94 Mega em plano acima de 100M, a placa de rede, porta LAN ou cabo (4 vias) negociou em <strong>Fast 100 Mbps</strong> em vez de Gigabit.',
      '4️⃣ <strong>Ajustes remotos (ACS / Roteador):</strong> verifique dispositivos consumindo banda, troque para canal Wi-Fi menos congestionado, valide DNS (<code>1.1.1.1</code> / <code>8.8.8.8</code>) e faça reinício elétrico.'
    ],
    mask: 'Cliente relatou lentidão/oscilação. Verificado sinal óptico dentro do padrão, conferida banda Wi-Fi (2.4 vs 5 GHz), analisados canais/dispositivos conectados e realizados testes de velocidade com o cliente.',
    tab: 'pops'
  },
  {
    id: 'pb_troca_senha_wifi',
    topic: 'senha_wifi',
    title: 'Troca de Senha ou Nome do Wi-Fi (SSID)',
    phrases: ['trocar senha', 'mudar senha', 'alterar senha', 'senha do wifi', 'senha do wi-fi', 'nome do wifi', 'mudar nome da rede', 'alterar ssid', 'esqueci a senha do wifi'],
    keywords: ['senha', 'ssid', 'trocar', 'alterar', 'mudar', 'wifi', 'wi-fi'],
    minScore: 6,
    summary: 'Checklist seguro para <strong>troca de senha ou nome (SSID) do Wi-Fi</strong>:',
    bullets: [
      '🔐 <strong>1. Confirmação de segurança:</strong> valide os dados do <strong>titular</strong> (CPF / nome completo / endereço) antes de qualquer alteração na rede.',
      '🛠️ <strong>2. Alteração:</strong> faça via <strong>ACS / TR-069</strong> (ou acesso remoto autorizado). Oriente uma senha de no mínimo <strong>8 caracteres</strong> (sem acentos nem espaços para evitar erro em Smart TVs e câmeras).',
      '📱 <strong>3. Reconexão:</strong> avise o cliente que todos os aparelhos (celulares, TVs, câmeras Wi-Fi) vão desconectar na hora e precisarão selecionar a rede novamente (ou clicar em <em>"Esquecer rede"</em>) e digitar a nova senha.'
    ],
    mask: 'Confirmados dados de segurança do titular e realizada alteração de nome/senha da rede Wi-Fi conforme solicitado. Cliente orientado a reconectar os dispositivos na rede atualizada.',
    tab: 'ferramentas'
  },
  {
    id: 'pb_smart_tv_nao_conecta',
    topic: 'smart_tv',
    title: 'Smart TV ou Celular não Encontra / não Conecta no Wi-Fi',
    phrases: ['tv nao conecta', 'smart tv', 'tv nao acha wifi', 'celular nao conecta', 'nao aparece a rede 5g', 'nao encontra o wifi', 'aparelho nao conecta'],
    keywords: ['tv', 'smart', 'televisao', 'celular', 'notebook', 'encontra', 'conecta', 'aparece'],
    minScore: 6,
    summary: 'Quando <strong>apenas a Smart TV ou um aparelho específico</strong> não conecta ou não enxerga o Wi-Fi:',
    bullets: [
      '📺 <strong>Rede 5 GHz invisível:</strong> muitas Smart TVs e celulares mais antigos só enxergam <strong>2.4 GHz</strong> (ou não enxergam canais altos 5 GHz como 149+ / DFS). Oriente conectar na rede <strong>2.4 GHz</strong> ou fixe o canal 5 GHz entre <strong>36 e 48</strong>.',
      '🔑 <strong>Criptografia e caracteres:</strong> se o roteador estiver só em <strong>WPA3</strong>, TVs antigas falham — ajuste para <strong>WPA2/WPA3 misto</strong> ou <strong>WPA2-PSK (AES)</strong> e evite acentos/emojis no nome ou senha do Wi-Fi.',
      '⚡ <strong>Reinício elétrico real da TV:</strong> desligar no controle deixa a TV em standby. Peça para tirar a TV <strong>da tomada por 30 segundos</strong>, esquecer a rede Wi-Fi e conectar novamente (também conferir data/hora da TV).'
    ],
    mask: 'Cliente relatou falha de conexão em dispositivo específico (Smart TV/celular). Validada compatibilidade de banda 2.4/5 GHz, criptografia WPA2 e orientado reinício elétrico do aparelho com reconexão à rede.',
    tab: 'pops'
  },
  {
    id: 'pb_site_app_especifico',
    topic: 'site_app',
    title: 'Site ou App Específico não Abre (Banco, WhatsApp, Globoplay, Jogo)',
    phrases: ['site nao abre', 'app nao abre', 'aplicativo nao abre', 'nao carrega', 'banco nao abre', 'whatsapp nao funciona', 'globoplay', 'netflix nao abre', 'jogo nao conecta'],
    keywords: ['site', 'app', 'aplicativo', 'banco', 'whatsapp', 'netflix', 'globoplay', 'abre', 'carrega'],
    minScore: 6,
    summary: 'Quando a internet funciona no geral, mas <strong>um site ou aplicativo específico não abre</strong>:',
    bullets: [
      '📲 <strong>1. Teste em dados móveis (4G/5G):</strong> se também falhar no 4G, o serviço/app está com instabilidade própria (não é a fibra).',
      '🧭 <strong>2. Teste de DNS e IPv6:</strong> se abrir no 4G e falhar no Wi-Fi, teste trocar o DNS para <code>1.1.1.1</code> ou <code>8.8.8.8</code> e verifique se a pilha <strong>IPv4 + IPv6</strong> está ativa na sessão PPPoE.',
      '🎮 <strong>3. Jogos / Apps sensíveis a CGNAT:</strong> verifique se há erro de NAT/porta ou bloqueio de IP temporário no serviço.',
      '📞 <strong>4. Escalonamento ao NOC:</strong> se afetar vários sites ou persistir após teste de DNS, colete o <strong>domínio/IP, print do erro e resultado de ping/traceroute</strong> e acione o <strong>NOC</strong>.'
    ],
    mask: 'Cliente relatou falha de acesso em site/aplicativo específico com demais serviços normais. Realizados testes de comparação em 4G, validação de DNS e pilha IPv4/IPv6.',
    tab: 'native'
  },
  {
    id: 'pb_cancelamento_retencao',
    topic: 'cancelamento',
    title: 'Cancelamento e Fluxo de Retenção',
    phrases: ['quer cancelar', 'cancelar contrato', 'cancelamento', 'pediu cancelamento', 'como reter', 'retencao', 'fidelidade', 'multa contratual'],
    keywords: ['cancelamento', 'cancelar', 'retencao', 'reter', 'fidelidade', 'multa', 'desistir'],
    minScore: 6,
    summary: 'Quando o cliente solicita <strong>cancelamento</strong>, o objetivo é acolher, entender a causa real e encaminhar corretamente:',
    bullets: [
      '🤝 <strong>1. Escuta ativa e empatia:</strong> não debata nem pressione — pergunte com calma o motivo principal (<em>instabilidade técnica, valor/financeiro ou mudança de endereço</em>).',
      '🔧 <strong>2. Motivo técnico:</strong> se for por quedas/lentidão, verifique o histórico e ofereça solução imediata (ajuste remoto ou prioridade de reparo) antes de encerrar o contrato.',
      '🏠 <strong>3. Mudança de endereço:</strong> ofereça transferir a instalação para o novo endereço (verificando viabilidade de cobertura).',
      '📞 <strong>4. Encaminhamento oficial:</strong> confirme titularidade, registre todo o contexto no Hubsoft e transfira para a fila de <strong>Retenção / Sucesso do Cliente</strong> na NATIVE (nunca prometa isenção de multa sem validação da Retenção).'
    ],
    mask: 'Cliente manifestou intenção de cancelamento. Realizada escuta ativa para levantamento do motivo e encaminhado atendimento à equipe de Retenção/CS com histórico completo no Hubsoft.',
    tab: 'native'
  },
  {
    id: 'pb_visita_tecnica_os',
    topic: 'visita_tecnica',
    title: 'Abertura de O.S., Visita Técnica e Agendamento',
    phrases: ['visita tecnica', 'abrir os', 'abrir o.s', 'ordem de servico', 'agendar visita', 'reagendar visita', 'prazo de visita', 'tecnico ir'],
    keywords: ['visita', 'tecnica', 'agendamento', 'reagendamento', 'reagendar', 'agendar', 'tecnico', 'prazo'],
    minScore: 6,
    summary: 'Checklist antes de abrir <strong>Ordem de Serviço (O.S.) / Visita Técnica</strong> para evitar retorno indevido:',
    bullets: [
      '✅ <strong>1. Triagem obrigatória feita:</strong> confirme sinal óptico na OLT, cor/estado dos LEDs (PON/LOS/WAN), energia elétrica (não ser DyingGasp) e reinício de 30s.',
      '📍 <strong>2. Dados completos no Hubsoft:</strong> valide <strong>endereço completo, ponto de referência, 2 telefones de contato atualizados</strong> e quem estará no local para receber o técnico.',
      '🕒 <strong>3. Período e alinhamento:</strong> informe a janela de atendimento conforme o setor de <strong>Agendamento (PA / AM)</strong> na NATIVE e oriente que haja um responsável maior de idade no local.',
      '⚠️ <strong>4. Visita improdutiva / taxa:</strong> quando a causa for interna/mudança de cômodo ou mau uso, alinhe previamente os valores oficiais em <strong>Valor Equipamentos</strong>.'
    ],
    mask: 'Realizados testes remotos sem normalização. Confirmados endereço, ponto de referência, telefones de contato e disponibilidade do responsável no local para abertura/agendamento de O.S. técnica.',
    tab: 'native'
  },
  {
    id: 'pb_equipamento_queimado',
    topic: 'equipamento_queimado',
    title: 'Equipamento Queimado, Fonte com Defeito ou Troca',
    phrases: ['equipamento queimado', 'roteador queimou', 'onu queimou', 'nao liga', 'luz apagada', 'fonte queimada', 'troca de equipamento', 'comodato', 'equipamento danificado'],
    keywords: ['queimado', 'queimou', 'fonte', 'nao liga', 'apagada', 'danificado', 'comodato', 'quebrou'],
    minScore: 6,
    summary: 'Quando o equipamento do cliente <strong>não liga ou sofreu dano elétrico/físico</strong>:',
    bullets: [
      '🔌 <strong>1. Teste básico de energia:</strong> peça para testar a fonte em <strong>outra tomada diretamente na parede</strong> (sem benjamim/filtro de linha) e verificar se o LED <code>Power</code> acende.',
      '⚡ <strong>2. Conferir DyingGasp:</strong> no Terminal/OLT, se constar <code>DyingGasp</code> e não ligar em outra tomada, há forte indício de fonte ou ONU queimada.',
      '💰 <strong>3. Comodato vs Mau Uso:</strong> defeito natural de equipamento em comodato segue troca técnica; em casos de dano físico, perda ou não devolução, consulte os valores oficiais em <strong>Valor Equipamentos</strong> (Santarém, Manaus ou PJ).'
    ],
    mask: 'Cliente relata equipamento sem ligar / suspeita de fonte ou ONU danificada. Testado em tomada alternativa sem resposta do LED Power; aberto procedimento para troca técnica e alinhadas normas de comodato.',
    tab: 'valor-equipamentos'
  },
  {
    id: 'pb_compatibilidade_planos',
    topic: 'compatibilidade',
    title: 'Compatibilidade de Equipamentos com Planos (Fast vs Gigabit)',
    phrases: ['compatibilidade de plano', 'qual roteador suporta', 'qual onu suporta', 'equipamento suporta', 'suporta 500 mega', 'suporta 300 mega', 'suporta 600 mega', 'suporta 1 giga', 'fast ou gigabit'],
    keywords: ['compatibilidade', 'compativel', 'suporta', 'gigabit', 'fast', '100m', '300m', '500m', '1000m'],
    minScore: 6,
    summary: 'Para saber se o roteador ou ONU do cliente entrega o plano contratado:',
    bullets: [
      '🟠 <strong>Equipamentos Fast (10/100 Mbps):</strong> limitados fisicamente a <strong>até 100 Mega</strong> (~94 Mbps reais no cabo). Não devem ser usados em planos de 200 Mega ou superiores.',
      '🔵 <strong>Gigabit AC1200 (Wi-Fi 5 Dual Band):</strong> portas 1000 Mbps no cabo; recomendado para planos de <strong>200 a 500 Mega</strong> (no Wi-Fi 5 GHz entrega ~250–450 Mega perto do roteador).',
      '🟣 <strong>Gigabit AX / Wi-Fi 6 (AX1800 / AX3000):</strong> ideal para planos de <strong>600 Mega a 1 Gbps</strong> e casas com muitos dispositivos simultâneos.',
      '🛠️ <strong>Consulta exata dos 23 modelos da Amazonet:</strong> clique abaixo em <strong>Ferramentas → Compatibilidade de Planos</strong> para filtrar por plano e ver foto e limite real de cada equipamento!'
    ],
    tab: 'ferramentas'
  },
  {
    id: 'pb_boas_praticas_atendimento',
    topic: 'boas_praticas',
    title: 'Boas Práticas de Atendimento & Nota 5 no Hubsoft',
    phrases: ['boas praticas', 'como atender bem', 'nota 5', 'pesquisa de satisfacao', 'script de atendimento', 'como abordar cliente', 'cliente irritado', 'cliente nervoso'],
    keywords: ['atender', 'abordagem', 'empatia', 'irritado', 'nervoso', 'satisfacao', 'nota', 'script'],
    minScore: 6,
    summary: 'Dicas rápidas para manter o atendimento acolhedor, objetivo e buscar <strong>Nota 5 na avaliação</strong>:',
    bullets: [
      '👋 <strong>Abertura clara:</strong> cumprimente pelo nome, mostre disposição imediata e confirme o motivo do contato em 1 frase.',
      '🗣️ <strong>Traduza termos técnicos:</strong> em vez de falar só <em>"atenuação óptica de -29 dBm"</em>, explique: <em>"Identifiquei que o sinal da fibra está chegando fraco no aparelho, por isso está oscilando"</em>.',
      '🧘 <strong>Cliente irritado:</strong> valide o sentimento primeiro (<em>"Entendo sua frustração, vamos priorizar a solução agora"</em>) e evite respostas robóticas ou defensivas.',
      '✅ <strong>Encerramento padrão:</strong> recapitule o que foi resolvido, pergunte se há mais alguma dúvida e convide com cordialidade para responder à pesquisa de satisfação.'
    ],
    tab: ''
  }
];

export function matchSupportPlaybooks(raw) {
  const q = norm(raw || '');
  if (!q) return null;
  const qTokens = extractQueryTokens(raw);
  const qStems = qTokens.map(ptStem);

  let best = null;
  let bestScore = 0;

  for (const pb of SUPPORT_PLAYBOOKS) {
    let score = 0;

    for (const ph of pb.phrases || []) {
      const nph = norm(ph);
      if (nph && q.includes(nph)) {
        score += 10;
      }
    }

    let kwHits = 0;
    for (const kw of pb.keywords || []) {
      const nkw = norm(kw);
      const ks = ptStem(nkw);
      if (q.includes(nkw)) {
        score += 3;
        kwHits += 1;
      } else if (ks.length >= 4 && qStems.some(qs => qs.startsWith(ks) || ks.startsWith(qs))) {
        score += 2.5;
        kwHits += 1;
      }
    }
    if (kwHits >= 2) score += 2;

    if (score >= (pb.minScore || 6) && score > bestScore) {
      bestScore = score;
      best = pb;
    }
  }
  return best;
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
