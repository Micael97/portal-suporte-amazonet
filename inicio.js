// Aba Início (Menu Inicial): Hero "Bom turno" conectado aos dados reais (Escala, Aniversário,
// Gameficação/IPC, Avisos/Massivas) + Menu de Busca Rápida (módulos, NATIVE, POPs, Equipamentos).

import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

import {
  esc,
  norm,
  toISO,
  buildDateKeys,
  clamp01,
  copyText,
  readCache,
  writeCache,
  showPortalToast
} from './shared/utils.js';
import {
  SECTORS,
  SHIFT_HOURS,
  MONTH_SHORT,
  DEFAULT_SCHEDULES,
  getCurrentYM,
  buildMonthCfg,
  buildMonthDays,
  gridUsesExplicitE,
  gridHasAnyData,
  applyFixedStaffDefaults
} from './shared/escala-data.js';
import {
  findLoggedInStaff,
  buildMonthSpecialIndex,
  isOffCode,
  isWorkingCode,
  formatFirstLastName
} from './shared/escala-slim-ui.js';
import { resolveBirthdayForUser } from './shared/profile-avatar.js';
import {
  fetchAgentsBase,
  matchesSector,
  matchLoggedOperator
} from './shared/sheets-api.js';
import {
  fetchIpcHelpdeskTables,
  fetchIpcTeleTables,
  computeIpcHelpdesk,
  computeIpcTele
} from './shared/ipc-engine.js';
import { SECTOR_QUEUES, NATIVE_CONTACTS } from './native.js';
import { MANUALS } from './pops.js';
import { TABLES as EQUIP_TABLES } from './valor-equipamentos.js';

const RANK_CACHE_TTL_MS = 10 * 60 * 1000;
const QUICK_SUGGESTIONS = ['ramal', 'LOS', 'roteador', 'escala', 'ZTE', '307'];
const DOW_LONG_BR = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

const PATENTES = [
  { min: 100, label: 'Campeão', icon: '👑' },
  { min: 86,  label: 'Diamante', icon: '💎' },
  { min: 71,  label: 'Platina', icon: '💠' },
  { min: 51,  label: 'Ouro', icon: '🥇' },
  { min: 26,  label: 'Prata', icon: '🥈' },
  { min: 0,   label: 'Bronze', icon: '🥉' }
];

const EQUIP_CAT_LABELS = {
  roteador: 'Roteador',
  onu: 'ONU / ONT',
  radio: 'Rádio',
  acessorio: 'Acessório',
  pj: 'Corporativo (PJ)'
};

const MODULES = [
  {
    id: 'avisos',
    cat: 'operacao',
    group: 'Operação',
    title: 'Avisos Operacionais',
    desc: 'Massivas, instabilidades e comunicados em tempo real',
    defaultMeta: 'Tempo real',
    tone: 'text-rose-300 bg-rose-500/15 border-rose-500/30',
    icon: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
    keywords: 'massiva instabilidade manutencao comunicado aviso alerta'
  },
  {
    id: 'escalas',
    cat: 'operacao',
    group: 'Operação',
    title: 'Escalas & Jornada',
    desc: 'Escala mensal, especiais, atividades e timeline Gantt',
    defaultMeta: 'Grade mensal',
    tone: 'text-sky-300 bg-sky-500/15 border-sky-500/30',
    icon: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
    keywords: 'escala escalas folga ferias plantao horario jornada gantt especial atividades'
  },
  {
    id: 'native',
    cat: 'operacao',
    group: 'Operação',
    title: 'NATIVE (Ramais)',
    desc: 'Filas 300–309 e diretório de ramais com cópia rápida',
    defaultMeta: `${NATIVE_CONTACTS.length} ramais`,
    tone: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30',
    icon: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
    keywords: 'ramal ramais telefone ligacao transferencia fila filas native contato'
  },
  {
    id: 'pops',
    cat: 'consulta',
    group: 'Consulta & Ferramentas',
    title: 'POPs / Manuais',
    desc: 'LOS, Wi-Fi, RF/dBm, RSSI, Latência, Velocidade e Titularidade',
    defaultMeta: `${MANUALS.length} manuais`,
    tone: 'text-indigo-300 bg-indigo-500/15 border-indigo-500/30',
    icon: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
    keywords: 'pop pops manual manuais procedimento los fibra wifi dbm rssi latencia velocidade titularidade'
  },
  {
    id: 'ferramentas',
    cat: 'consulta',
    group: 'Consulta & Ferramentas',
    title: 'Ferramentas Técnicas',
    desc: 'Simulador de Roteadores, Terminal OLT e Compatibilidade',
    defaultMeta: '3 simuladores',
    tone: 'text-cyan-300 bg-cyan-500/15 border-cyan-500/30',
    icon: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
    keywords: 'ferramenta ferramentas roteador simulador terminal putty olt plano compatibilidade'
  },
  {
    id: 'valor-equipamentos',
    cat: 'consulta',
    group: 'Consulta & Ferramentas',
    title: 'Valor Equipamentos',
    desc: 'Preços de ONU/ONT, roteadores e taxas (STM, MAO, PJ)',
    defaultMeta: `${Object.keys(EQUIP_TABLES).length} tabelas`,
    tone: 'text-amber-300 bg-amber-500/15 border-amber-500/30',
    icon: '<line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
    keywords: 'valor valores preco taxa taxas equipamento equipamentos onu ont zte huawei intelbras quebra perda santarem manaus pj'
  },
  {
    id: 'gameficacao',
    cat: 'desempenho',
    group: 'Desempenho & Time',
    title: 'Gameficação',
    desc: 'Ranking mensal, patentes e histórico de campeões da equipe',
    defaultMeta: 'Ranking ativo',
    tone: 'text-yellow-300 bg-yellow-500/15 border-yellow-500/30',
    icon: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
    keywords: 'gameficacao gamificacao ranking pontos podio campeao patente trofeu'
  },
  {
    id: 'ipc',
    cat: 'desempenho',
    group: 'Desempenho & Time',
    title: 'IPC',
    desc: 'Índice de performance e metas individuais do período',
    defaultMeta: 'Indicador',
    tone: 'text-teal-300 bg-teal-500/15 border-teal-500/30',
    icon: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    keywords: 'ipc meta metas desempenho qualidade tmr tma nota hubsoft'
  },
  {
    id: 'relatorio',
    cat: 'desempenho',
    group: 'Desempenho & Time',
    title: 'Relatório Oficial',
    desc: 'Atendimentos chat, ligações e avaliações Hubsoft',
    defaultMeta: 'Consolidado',
    tone: 'text-blue-300 bg-blue-500/15 border-blue-500/30',
    icon: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/><line x1="2" y1="20" x2="22" y2="20"/>',
    keywords: 'relatorio relatorios hubsoft chat ligacao ligacoes nota atendimento'
  },
  {
    id: 'aniversario',
    cat: 'desempenho',
    group: 'Desempenho & Time',
    title: 'Aniversariantes',
    desc: 'Mural mensal e próximos aniversários da equipe',
    defaultMeta: 'Mural mensal',
    tone: 'text-pink-300 bg-pink-500/15 border-pink-500/30',
    icon: '<path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8"/><path d="M2 21h20"/><path d="M7 8v3"/><path d="M12 8v3"/><path d="M17 8v3"/>',
    keywords: 'aniversario aniversarios aniversariantes mural parabens festa bolo'
  },
  {
    id: 'relatorio-lideranca',
    cat: 'gestao',
    group: 'Gestão (Liderança)',
    title: 'Relatório Liderança',
    desc: 'Painel consolidado de produtividade, ligações e notas',
    defaultMeta: 'Liderança',
    tone: 'text-purple-300 bg-purple-500/15 border-purple-500/30',
    icon: '<path d="M12 20V10"/><path d="M18 20V4"/><path d="M6 20v-4"/>',
    leaderOnly: true,
    keywords: 'bi gestao lideranca produtividade consolidado'
  },
  {
    id: 'tickets-avaliados',
    cat: 'gestao',
    group: 'Gestão (Liderança)',
    title: 'Tickets Avaliados',
    desc: 'Notas e feedbacks detalhados de atendimento ao cliente',
    defaultMeta: 'Liderança',
    tone: 'text-purple-300 bg-purple-500/15 border-purple-500/30',
    icon: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
    leaderOnly: true,
    keywords: 'tickets avaliados avaliacao estrela nota feedback'
  },
  {
    id: 'reuniao-semanal',
    cat: 'gestao',
    group: 'Gestão (Liderança)',
    title: 'Reunião Semanal',
    desc: 'Pautas, decisões e acompanhamentos da liderança',
    defaultMeta: 'Liderança',
    tone: 'text-purple-300 bg-purple-500/15 border-purple-500/30',
    icon: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>',
    leaderOnly: true,
    keywords: 'reuniao semanal pauta ata decisao'
  },
  {
    id: 'logs-lideranca',
    cat: 'gestao',
    group: 'Gestão (Liderança)',
    title: 'Logs Liderança',
    desc: 'Histórico auditável de alterações feitas no portal',
    defaultMeta: 'Auditoria',
    tone: 'text-purple-300 bg-purple-500/15 border-purple-500/30',
    icon: '<path d="M12 8v4l3 3"/><circle cx="12" cy="12" r="9"/>',
    leaderOnly: true,
    keywords: 'logs log historico auditoria alteracoes'
  }
];

let smartIndexCache = null;
let activeStopper = null;

function getPatente(pctNum) {
  return PATENTES.find(p => pctNum >= p.min) || PATENTES[PATENTES.length - 1];
}

function fmtPtNum(v, digits = 1) {
  return (Number(v) || 0).toFixed(digits).replace('.', ',');
}

function timeToMinutes(hhmm) {
  const m = String(hhmm || '').match(/(\d{1,2}):(\d{2})/);
  if (!m) return 9999;
  return Number(m[1]) * 60 + Number(m[2]);
}

function formatHumanTime(hhmm) {
  return String(hhmm || '').replace(/\b0?(\d{1,2}):(\d{2})/g, (_, h, m) => `${Number(h)}h${m === '00' ? '' : m}`);
}

function formatDurationBr(totalMins) {
  const safe = Math.max(0, Math.round(totalMins));
  const h = Math.floor(safe / 60);
  const r = safe % 60;
  if (h && r) return `${h}h${String(r).padStart(2, '0')}`;
  if (h) return `${h}h`;
  if (r) return `${r} min`;
  return 'menos de 1 min';
}

function getEffectiveTurnoForDay(person, dayNum) {
  const raw = String(person?.turno || '').trim();
  if (raw === 'N→Inter') return dayNum <= 14 ? 'N' : 'Inter';
  return raw;
}

function parseShiftRangeMinutes(turnoKey) {
  const raw = SHIFT_HOURS[turnoKey] || '';
  const m = raw.match(/(\d{1,2}:\d{2})\s*(?:às|as|[-–])\s*(\d{1,2}:\d{2})/i);
  if (!m) return null;
  const startMin = timeToMinutes(m[1]);
  const endMin = timeToMinutes(m[2]);
  if (startMin >= 9999 || endMin >= 9999) return null;
  return { startStr: m[1], endStr: m[2], startMin, endMin };
}

function formatBirthdayCountdown(bday, now = new Date()) {
  if (!bday || !bday.day || !bday.month) return '';
  const todayMonth = now.getMonth() + 1;
  const todayDay = now.getDate();
  if (todayMonth === bday.month && todayDay === bday.day) {
    return '🎉 Feliz aniversário hoje!';
  }
  let targetYear = now.getFullYear();
  let target = new Date(targetYear, bday.month - 1, bday.day, 0, 0, 0, 0);
  if (target <= now) {
    target = new Date(targetYear + 1, bday.month - 1, bday.day, 0, 0, 0, 0);
  }
  const diffMs = Math.max(0, target.getTime() - now.getTime());
  const totalMin = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const mins = totalMin % 60;
  return `🎂 ${days}d ${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m p/ aniversário`;
}

function svgIcon(paths, cls = 'w-4 h-4') {
  return `<svg class="${cls} shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

function buildSmartIndex() {
  if (smartIndexCache) return smartIndexCache;

  const list = [];

  // 1. Filas NATIVE (300–309)
  SECTOR_QUEUES.forEach(q => {
    list.push({
      kind: 'Fila NATIVE',
      title: `${q.sector} (Fila)`,
      detail: `Ramal ${q.ramal} • Região ${q.region} • Clique para copiar`,
      copy: q.ramal,
      priority: 3,
      searchKey: norm(`${q.ramal} ${q.sector} ${q.region} fila ramal ramais native transferencia`)
    });
  });

  // 2. Contatos NATIVE (todos com ramal preenchido)
  NATIVE_CONTACTS.forEach(c => {
    const ramal = String(c.ramal || '').trim();
    if (!ramal) return;
    list.push({
      kind: 'Ramal NATIVE',
      title: c.name,
      detail: `${c.sector}${c.role ? ` • ${c.role}` : ''} • Fila ${c.queue || '—'}`,
      copy: ramal,
      priority: 2,
      searchKey: norm(`${ramal} ${c.name} ${c.user || ''} ${c.sector} ${c.sub || ''} ${c.role || ''} ${c.queue || ''} ramal ramais native`)
    });
  });

  // 3. Manuais / POPs
  MANUALS.forEach(m => {
    list.push({
      kind: 'Manual POP',
      title: m.label,
      detail: m.desc,
      open: 'pops',
      priority: 3,
      searchKey: norm(`${m.label} ${m.shortTitle} ${m.areaLabel} ${m.desc} ${m.keywords} pop manual`)
    });
  });

  // 4. Ferramentas técnicas
  [
    { title: 'Simulador de Roteadores', detail: 'Guias interativos de configuração de roteadores e ONUs', kw: 'roteador simulador configurar wifi pppoe senha ferramenta' },
    { title: 'Terminal OLT / PuTTY', detail: 'Comandos de consulta e diagnóstico óptico passo a passo', kw: 'terminal olt putty comandos gpon onu fibra ferramenta' },
    { title: 'Compatibilidade de Planos', detail: 'Verifique equipamentos compatíveis por velocidade contratada', kw: 'compatibilidade plano velocidade equipamento roteador gigabit ferramenta' }
  ].forEach(f => {
    list.push({
      kind: 'Ferramenta',
      title: f.title,
      detail: f.detail,
      open: 'ferramentas',
      priority: 2,
      searchKey: norm(`${f.title} ${f.detail} ${f.kw}`)
    });
  });

  // 5. Equipamentos e taxas (agrupados por nome normalizado entre Santarém, Manaus e PJ)
  const equipByName = new Map();
  Object.values(EQUIP_TABLES).forEach(tbl => {
    (tbl.items || []).forEach(it => {
      const k = norm(it.name);
      if (!equipByName.has(k)) {
        equipByName.set(k, {
          name: it.name,
          cat: it.cat,
          prices: []
        });
      }
      const entry = equipByName.get(k);
      entry.prices.push(`${tbl.label}: ${it.price}`);
    });
  });

  equipByName.forEach(eq => {
    const catLbl = EQUIP_CAT_LABELS[eq.cat] || 'Equipamento';
    list.push({
      kind: 'Equipamento',
      title: eq.name,
      detail: `${eq.prices.slice(0, 2).join(' • ')} • ${catLbl}`,
      open: 'valor-equipamentos',
      priority: 1,
      searchKey: norm(`${eq.name} ${catLbl} ${eq.prices.join(' ')} equipamento valor preco quebra`)
    });
  });

  smartIndexCache = list;
  return smartIndexCache;
}

function drawHeroArc(rootEl) {
  if (!rootEl) return;
  const arc = rootEl.querySelector('#inicio-hero-arc');
  const g = rootEl.querySelector('#inicio-hero-marcas');
  if (!arc || !g || typeof arc.getTotalLength !== 'function') return;
  const L = arc.getTotalLength();
  if (!L) return;
  const f = clamp01(Number(arc.dataset.f));
  const isEsp = arc.dataset.isEsp === '1';
  const accent = isEsp ? '#f59e0b' : '#38bdf8';
  const at = x => arc.getPointAtLength(L * clamp01(x));
  const p0 = at(0.005);
  const p1 = at(0.995);
  const cur = at(f);
  g.innerHTML = `
    <circle cx="${p0.x.toFixed(1)}" cy="${p0.y.toFixed(1)}" r="3.5" fill="#94a3b8"></circle>
    <text x="${p0.x.toFixed(1)}" y="${(p0.y + 22).toFixed(1)}" fill="#cbd5e1" font-size="12" font-weight="700" text-anchor="start">${esc(arc.dataset.start || '')}</text>
    <circle cx="${p1.x.toFixed(1)}" cy="${p1.y.toFixed(1)}" r="3.5" fill="#94a3b8"></circle>
    <text x="${p1.x.toFixed(1)}" y="${(p1.y + 22).toFixed(1)}" fill="#cbd5e1" font-size="12" font-weight="700" text-anchor="end">${esc(arc.dataset.end || '')}</text>
    <g>
      <circle class="esc-arc-pulse" cx="${cur.x.toFixed(1)}" cy="${cur.y.toFixed(1)}" r="10" fill="${accent}"></circle>
      <circle cx="${cur.x.toFixed(1)}" cy="${cur.y.toFixed(1)}" r="7" fill="#ffffff"></circle>
      <circle cx="${cur.x.toFixed(1)}" cy="${cur.y.toFixed(1)}" r="3.6" fill="${accent}"></circle>
    </g>
  `;
}

export function stopInicio() {
  if (typeof activeStopper === 'function') {
    activeStopper();
    activeStopper = null;
  }
}

export function initInicio({
  db,
  container,
  isLeader = false,
  isCreator = false,
  userRole = 'operador',
  userSector = '',
  userName = '',
  userEmail = '',
  userCargo = '',
  onNavigate
}) {
  stopInicio();
  if (!container) return;

  let disposed = false;
  const unsubs = [];
  let clockTimer = null;

  const loggedStaff = findLoggedInStaff(userName, userEmail);
  const nowInit = new Date();
  const currentYM = getCurrentYM();
  const monthCfg = buildMonthCfg(currentYM, true);
  const allDays = buildMonthDays(monthCfg);

  const fallbackDefaultKey = loggedStaff ? `${currentYM}_${loggedStaff.sectorKey}` : '';
  const fallbackGrid = loggedStaff
    ? applyFixedStaffDefaults(DEFAULT_SCHEDULES[fallbackDefaultKey] || {}, loggedStaff.sectorKey, monthCfg)
    : {};

  const state = {
    search: '',
    activeCat: 'todos',
    bday: null,
    myGrid: fallbackGrid,
    blockedOp: false,
    specialDocs: {},
    avisosTotal: 0,
    massivaCount: 0,
    instabCount: 0,
    avisosLoaded: false,
    rankStatus: 'loading', // 'loading' | 'agent' | 'team' | 'unavailable'
    rankData: null
  };

  const displayName = String(userName || loggedStaff?.person?.name || userEmail.split('@')[0] || 'Colaborador').trim();
  const firstName = displayName.split(/\s+/)[0] || 'Colaborador';

  function computeBadgeText() {
    if (isCreator) return 'O CRIADOR • LIDERANÇA';
    if (userRole === 'supervisor') return 'SUPERVISOR • LIDERANÇA';
    const secLabel = loggedStaff ? (SECTORS[loggedStaff.sectorKey]?.label || '') : '';
    const cargoClean = String(userCargo || '').trim();
    if (secLabel && cargoClean && norm(secLabel) !== norm(cargoClean)) {
      return `${secLabel.toUpperCase()} • ${cargoClean.toUpperCase()}`;
    }
    if (secLabel) return `${secLabel.toUpperCase()} • SUPORTE`;
    if (cargoClean) return cargoClean.toUpperCase();
    return isLeader ? 'LIDERANÇA • SUPORTE' : 'SUPORTE AMAZONET';
  }

  function computeTodayShiftInfo() {
    const now = new Date();
    const todayKey = String(now.getDate()).padStart(2, '0');
    const todayNum = Number(todayKey) || 1;
    const isSameMonth = now.getFullYear() === monthCfg.year && now.getMonth() === monthCfg.month;

    if (!loggedStaff || !isSameMonth) {
      return { hasStaff: false, todayWorkingCount: 0, sectorTotal: 0 };
    }

    const { sectorKey, person } = loggedStaff;
    const secCfg = SECTORS[sectorKey];
    const grid = state.myGrid || {};
    const pSched = grid[person.id] || {};
    const hasExplicitE = gridUsesExplicitE(grid);
    const useImplicitE = !hasExplicitE && gridHasAnyData(grid);

    let todayWorkingCount = 0;
    const sectorTotal = secCfg?.staff?.length || 0;
    (secCfg?.staff || []).forEach(st => {
      const c = (grid[st.id] || {})[todayKey] || '';
      if (isWorkingCode(c, useImplicitE)) todayWorkingCount++;
    });

    if (state.blockedOp) {
      return {
        hasStaff: true,
        blocked: true,
        todayWorkingCount,
        sectorTotal
      };
    }

    const specialIndex = buildMonthSpecialIndex({
      specialDocs: state.specialDocs,
      sectorKey,
      monthCfg,
      isLeader,
      staffList: secCfg?.staff || []
    });
    const specialToday = specialIndex[todayKey] || null;
    const spMe = specialToday?.byStaffId?.[person.id] || null;
    const rawCode = pSched[todayKey] || '';
    const workingToday = isWorkingCode(rawCode, useImplicitE) || Boolean(spMe);

    // Próxima folga/ausência no mês
    let nextOffDay = null;
    for (const dObj of allDays) {
      const dNum = Number(dObj.key);
      if (dNum <= todayNum) continue;
      const c = pSched[dObj.key] || '';
      if (isOffCode(c)) {
        nextOffDay = dObj;
        break;
      }
    }
    const nextOffText = nextOffDay
      ? `Próxima folga: ${Number(nextOffDay.key) === todayNum + 1 ? 'amanhã, ' : ''}${DOW_LONG_BR[nextOffDay.dowIdx]}, dia ${nextOffDay.d}/${MONTH_SHORT[monthCfg.month]}`
      : `Sem mais folgas registradas em ${MONTH_SHORT[monthCfg.month]}`;

    const turnoHoje = getEffectiveTurnoForDay(person, todayNum);
    const parsedBase = parseShiftRangeMinutes(turnoHoje);
    const startStr = spMe && spMe.entradaFmt !== '—' ? spMe.entradaFmt : (parsedBase?.startStr || '08:00');
    const endStr = spMe && spMe.saidaFmt !== '—' ? spMe.saidaFmt : (parsedBase?.endStr || '18:00');
    const startMin = timeToMinutes(startStr);
    const endMin = timeToMinutes(endStr);
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const validRange = startMin < 9999 && endMin < 9999 && endMin > startMin;
    const frac = validRange ? clamp01((nowMin - startMin) / (endMin - startMin)) : 0;

    let remaining = '';
    if (workingToday && validRange) {
      if (nowMin < startMin) remaining = `Seu turno começa em ${formatDurationBr(startMin - nowMin)}`;
      else if (nowMin >= endMin) remaining = 'Seu turno de hoje já terminou';
      else remaining = `Faltam ${formatDurationBr(endMin - nowMin)} para você sair`;
    }

    const startLbl = formatHumanTime(startStr);
    const endLbl = formatHumanTime(endStr);

    return {
      hasStaff: true,
      blocked: false,
      workingToday,
      rawCode,
      isSpecial: Boolean(spMe),
      specialTitle: specialToday?.title || '',
      shiftShort: `${startLbl} às ${endLbl}`,
      startLbl,
      endLbl,
      validRange,
      frac,
      remaining,
      nextOffText,
      todayWorkingCount,
      sectorTotal
    };
  }

  function renderRankBarHtml() {
    if (state.rankStatus === 'loading') {
      return `
        <button type="button" data-open="gameficacao"
          class="w-full text-left rounded-xl bg-amber-500/10 hover:bg-amber-500/15 border border-amber-400/30 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 transition group">
          <div class="flex items-center gap-2 text-xs">
            <span>🏆</span>
            <span class="font-bold text-amber-200/90">Consultando sua posição na Gameficação...</span>
          </div>
          <span class="text-[11px] font-bold text-amber-200 group-hover:text-white transition">Ver ranking →</span>
        </button>
      `;
    }

    if (state.rankStatus === 'agent' && state.rankData) {
      const r = state.rankData;
      const pct = Math.min(100, Math.max(4, Math.round(r.ipcFinal)));
      return `
        <button type="button" data-open="gameficacao"
          class="w-full text-left rounded-xl bg-amber-500/10 hover:bg-amber-500/15 border border-amber-400/35 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 transition group">
          <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
            <span class="inline-flex items-center gap-1.5 font-extrabold text-amber-300">
              <span>🏆</span>
              <span>Sua posição: ${r.pos}º lugar</span>
              <span class="text-amber-200/75 font-semibold">(de ${r.total})</span>
            </span>
            <span class="text-slate-500">•</span>
            <span class="font-bold text-emerald-300 tabular-nums">IPC ${fmtPtNum(r.ipcFinal)}%</span>
            <span class="text-slate-500">•</span>
            <span class="font-semibold text-white">${r.patente.icon} ${esc(r.patente.label)}</span>
            ${r.gapText ? `<span class="text-[11px] text-slate-400 hidden sm:inline">(${esc(r.gapText)})</span>` : ''}
          </div>
          <div class="flex items-center gap-2.5 shrink-0">
            <div class="w-20 h-1.5 rounded-full bg-slate-950/90 border border-slate-800 overflow-hidden hidden sm:block">
              <div class="h-full bg-gradient-to-r from-amber-400 to-emerald-400 rounded-full" style="width:${pct}%"></div>
            </div>
            <span class="text-[11px] font-bold text-amber-200 group-hover:text-white transition">Ver ranking →</span>
          </div>
        </button>
      `;
    }

    if (state.rankStatus === 'team' && state.rankData) {
      const t = state.rankData;
      const pct = Math.min(100, Math.max(4, Math.round(t.avgIpc)));
      return `
        <button type="button" data-open="gameficacao"
          class="w-full text-left rounded-xl bg-amber-500/10 hover:bg-amber-500/15 border border-amber-400/35 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 transition group">
          <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
            <span class="inline-flex items-center gap-1.5 font-extrabold text-amber-300">
              <span>🏆</span>
              <span>Ranking ${esc(t.sectorLabel)}: Top 1 ${esc(t.top1Name)}</span>
            </span>
            <span class="text-slate-500">•</span>
            <span class="font-bold text-white tabular-nums">IPC ${fmtPtNum(t.top1Ipc)}%</span>
            <span class="text-slate-500">•</span>
            <span class="font-semibold text-emerald-300 tabular-nums">Média equipe ${fmtPtNum(t.avgIpc)}%</span>
          </div>
          <div class="flex items-center gap-2.5 shrink-0">
            <div class="w-20 h-1.5 rounded-full bg-slate-950/90 border border-slate-800 overflow-hidden hidden sm:block">
              <div class="h-full bg-gradient-to-r from-amber-400 to-emerald-400 rounded-full" style="width:${pct}%"></div>
            </div>
            <span class="text-[11px] font-bold text-amber-200 group-hover:text-white transition">Ver ranking →</span>
          </div>
        </button>
      `;
    }

    return `
      <button type="button" data-open="gameficacao"
        class="w-full text-left rounded-xl bg-amber-500/10 hover:bg-amber-500/15 border border-amber-400/30 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 transition group">
        <div class="flex items-center gap-2 text-xs">
          <span>🏆</span>
          <span class="font-bold text-amber-200">Gameficação &amp; IPC</span>
          <span class="text-slate-400 hidden sm:inline">• Consulte o ranking atualizado da equipe</span>
        </div>
        <span class="text-[11px] font-bold text-amber-200 group-hover:text-white transition">Ver ranking →</span>
      </button>
    `;
  }

  function renderAvisosButtonHtml() {
    if (state.massivaCount > 0) {
      const label = state.massivaCount === 1 ? '⚠ 1 Massiva ativa' : `⚠ ${state.massivaCount} Massivas ativas`;
      return `
        <button type="button" data-open="avisos"
          class="px-4 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/45 text-xs sm:text-[13px] font-bold text-rose-200 transition">
          ${esc(label)}
        </button>
      `;
    }
    if (state.instabCount > 0) {
      const label = state.instabCount === 1 ? '⚡ 1 Instabilidade' : `⚡ ${state.instabCount} Instabilidades`;
      return `
        <button type="button" data-open="avisos"
          class="px-4 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/45 text-xs sm:text-[13px] font-bold text-amber-200 transition">
          ${esc(label)}
        </button>
      `;
    }
    const label = state.avisosLoaded ? `Avisos (${state.avisosTotal})` : 'Avisos Operacionais';
    return `
      <button type="button" data-open="avisos"
        class="px-4 py-2 rounded-xl bg-slate-900/85 hover:bg-slate-800 border border-slate-700 text-xs sm:text-[13px] font-bold text-slate-100 transition">
        ${esc(label)}
      </button>
    `;
  }

  function renderHeroHtml(shift) {
    const bdayTxt = formatBirthdayCountdown(state.bday);
    const badgeTxt = computeBadgeText();

    let subtitleHtml = '';
    if (shift.hasStaff && shift.blocked) {
      subtitleHtml = `
        <p class="text-sm sm:text-[15px] text-slate-300 leading-relaxed">
          <span class="text-amber-300 font-semibold">Escala em atualização pela liderança.</span>
          Assim que for liberada, o acompanhamento do seu turno aparecerá aqui.
        </p>
      `;
    } else if (shift.hasStaff && shift.workingToday) {
      subtitleHtml = `
        <p class="text-sm sm:text-[15px] text-slate-300 leading-relaxed">
          Hoje você trabalha das <strong class="text-white">${esc(shift.shiftShort)}</strong>${
            shift.isSpecial ? ' <span class="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/45 text-amber-200 text-[11px] font-bold align-middle">★ Especial</span>' : ''
          }${
            shift.rawCode === 'HE' ? ' <span class="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/45 text-amber-200 text-[11px] font-bold align-middle">HE</span>' : ''
          }${
            shift.remaining ? ` <span class="text-slate-500 mx-1">•</span> <span class="text-sky-300 font-bold">${esc(shift.remaining)}</span>` : ''
          }
          <span class="text-slate-500 mx-1">•</span>
          <span>${esc(shift.nextOffText)}</span>
        </p>
      `;
    } else if (shift.hasStaff && !shift.workingToday) {
      const offLabel = shift.rawCode === 'FER' ? 'férias' : (shift.rawCode === 'FE' ? 'feriado' : 'folga');
      subtitleHtml = `
        <p class="text-sm sm:text-[15px] text-slate-300 leading-relaxed">
          Hoje você está de <strong class="text-emerald-300">${esc(offLabel)}</strong>
          <span class="text-slate-500 mx-1">•</span>
          <span>${esc(shift.nextOffText)}</span>
        </p>
      `;
    } else {
      subtitleHtml = `
        <p class="text-sm sm:text-[15px] text-slate-300 leading-relaxed">
          Bem-vindo ao Portal de Suporte Técnico Amazonet. Acesse rapidamente escalas, avisos, ramais NATIVE, manuais POP e indicadores abaixo.
        </p>
      `;
    }

    const arcPath = 'M16 68 C135 20 295 10 424 32';
    const arcBlock = shift.hasStaff && !shift.blocked && shift.workingToday && shift.validRange
      ? `
        <div class="pt-3 flex justify-center">
          <svg viewBox="0 0 440 94" class="w-full max-w-[420px] h-auto block overflow-visible" role="img" aria-label="Progresso do turno ${esc(shift.shiftShort)}">
            <path class="esc-arc-base" d="${arcPath}" fill="none" stroke-width="7.5" stroke-linecap="round"></path>
            <path id="inicio-hero-arc" class="esc-arc-fill${shift.isSpecial ? ' esc-arc-fill-esp' : ''}"
              data-f="${shift.frac.toFixed(4)}"
              data-start="${esc(shift.startLbl)}"
              data-end="${esc(shift.endLbl)}"
              data-is-esp="${shift.isSpecial ? '1' : '0'}"
              d="${arcPath}" pathLength="100" fill="none" stroke-width="7.5" stroke-linecap="round"
              style="stroke-dasharray:${(shift.frac * 100).toFixed(2)} 200;${shift.frac > 0 ? '' : 'opacity:0'}"></path>
            <g id="inicio-hero-marcas"></g>
          </svg>
        </div>
      `
      : '';

    return `
      <section class="esc-hero-dia rounded-2xl px-5 py-5 sm:px-7 sm:py-6 space-y-3.5">
        <!-- Linha 1: Badge do setor + Contagem regressiva do aniversário -->
        <div class="flex flex-wrap items-center gap-2.5 text-xs">
          <span class="px-3 py-1 rounded-full bg-sky-500/15 border border-sky-400/45 text-sky-200 font-extrabold uppercase tracking-wide text-[11px]">
            ${esc(badgeTxt)}
          </span>
          ${bdayTxt ? `<span id="inicio-bday-txt" class="text-sky-300/95 font-mono text-xs tabular-nums">${esc(bdayTxt)}</span>` : ''}
        </div>

        <!-- Linha 2: Saudação + Resumo do turno -->
        <div class="space-y-1.5">
          <h1 class="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">Bom turno, ${esc(firstName)}!</h1>
          ${subtitleHtml}
        </div>

        <!-- Linha 3: Posição na Gameficação / IPC dentro do próprio card -->
        <div id="inicio-rank-slot">${renderRankBarHtml()}</div>

        <!-- Linha 4: Botões de ação rápida -->
        <div class="flex flex-wrap items-center gap-2.5 pt-0.5">
          <button type="button" data-open="escalas"
            class="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs sm:text-[13px] font-bold text-white shadow-sm transition">
            Abrir minha Escala
          </button>
          <span id="inicio-avisos-btn-slot">${renderAvisosButtonHtml()}</span>
          <button type="button" data-open="native"
            class="px-4 py-2 rounded-xl bg-slate-900/85 hover:bg-slate-800 border border-slate-700 text-xs sm:text-[13px] font-bold text-slate-100 transition">
            Ramais NATIVE
          </button>
        </div>

        <!-- Linha 5: Arco SVG centralizado abaixo dos botões -->
        ${arcBlock}
      </section>
    `;
  }

  function getDynamicModuleMeta(mod, shift) {
    if (mod.id === 'avisos' && state.avisosLoaded) {
      if (state.massivaCount > 0) return `${state.massivaCount} massiva${state.massivaCount > 1 ? 's' : ''}`;
      return state.avisosTotal ? `${state.avisosTotal} ativo${state.avisosTotal > 1 ? 's' : ''}` : 'Sem avisos';
    }
    if (mod.id === 'escalas' && shift.sectorTotal > 0) {
      return `${shift.todayWorkingCount}/${shift.sectorTotal} hoje`;
    }
    if (mod.id === 'gameficacao' && state.rankStatus === 'agent' && state.rankData) {
      return `${state.rankData.pos}º lugar`;
    }
    if (mod.id === 'ipc' && state.rankStatus === 'agent' && state.rankData) {
      return `IPC ${fmtPtNum(state.rankData.ipcFinal)}%`;
    }
    return mod.defaultMeta;
  }

  function renderSearchResultsHtml(shift) {
    const q = norm(state.search.trim());
    const mods = MODULES.filter(m => {
      if (m.leaderOnly && !isLeader) return false;
      if (!q && state.activeCat !== 'todos' && m.cat !== state.activeCat) return false;
      if (!q) return true;
      return norm(`${m.title} ${m.desc} ${m.group} ${m.keywords}`).includes(q);
    });

    let smartHits = [];
    let extraSmartCount = 0;
    if (q) {
      const smartCatalog = buildSmartIndex();
      const matched = smartCatalog
        .filter(it => it.searchKey.includes(q))
        .sort((a, b) => {
          const aExact = (a.copy && norm(a.copy) === q) || norm(a.title).startsWith(q) ? 1 : 0;
          const bExact = (b.copy && norm(b.copy) === q) || norm(b.title).startsWith(q) ? 1 : 0;
          if (aExact !== bExact) return bExact - aExact;
          return (b.priority || 0) - (a.priority || 0);
        });
      if (matched.length > 12) {
        extraSmartCount = matched.length - 12;
        smartHits = matched.slice(0, 12);
      } else {
        smartHits = matched;
      }
    }

    const smartSection = smartHits.length ? `
      <div class="space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2 px-1">
          <h3 class="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
            Resultados Diretos (${smartHits.length}${extraSmartCount ? `+${extraSmartCount}` : ''})
          </h3>
          <span class="text-[11px] text-slate-500">Ramais, POPs, Ferramentas e Equipamentos</span>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          ${smartHits.map(it => it.copy
            ? `<button type="button" data-copy="${esc(it.copy)}" data-copy-title="${esc(it.title)}"
                class="text-left p-3 rounded-xl bg-slate-950/80 border border-slate-800 hover:border-emerald-500/50 flex items-center justify-between gap-2.5 transition">
                <div class="min-w-0">
                  <span class="text-[10px] font-bold uppercase text-emerald-300">${esc(it.kind)}</span>
                  <div class="text-xs font-bold text-white truncate mt-0.5">${esc(it.title)}</div>
                  <div class="text-[11px] text-slate-400 truncate">${esc(it.detail)}</div>
                </div>
                <span class="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/40 font-mono text-xs font-extrabold text-emerald-300 shrink-0">${esc(it.copy)}</span>
              </button>`
            : `<button type="button" data-open="${esc(it.open)}"
                class="text-left p-3 rounded-xl bg-slate-950/80 border border-slate-800 hover:border-sky-500/50 flex items-center justify-between gap-2.5 transition">
                <div class="min-w-0">
                  <span class="text-[10px] font-bold uppercase text-sky-300">${esc(it.kind)}</span>
                  <div class="text-xs font-bold text-white truncate mt-0.5">${esc(it.title)}</div>
                  <div class="text-[11px] text-slate-400 truncate">${esc(it.detail)}</div>
                </div>
                <span class="text-xs font-bold text-sky-400 shrink-0">→</span>
              </button>`).join('')}
        </div>
      </div>` : '';

    const groups = [...new Set(mods.map(m => m.group))];
    const modsSection = groups.length ? groups.map(grp => `
      <div class="space-y-2.5">
        <h3 class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 px-1">${esc(grp)}</h3>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          ${mods.filter(m => m.group === grp).map(m => {
            const metaTxt = getDynamicModuleMeta(m, shift);
            return `
              <button type="button" data-open="${esc(m.id)}"
                class="group text-left p-3.5 rounded-xl bg-slate-950/75 border border-slate-800 hover:border-sky-500/50 hover:bg-slate-900/90 transition flex items-start gap-3">
                <div class="w-9 h-9 rounded-lg border ${m.tone} flex items-center justify-center shrink-0 group-hover:scale-105 transition">
                  ${svgIcon(m.icon, 'w-4 h-4')}
                </div>
                <div class="min-w-0 flex-1">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-bold text-white group-hover:text-sky-300 truncate">${esc(m.title)}</span>
                    <span class="px-2 py-0.5 rounded-full bg-slate-900 border border-slate-800 text-[10px] font-semibold text-slate-300 shrink-0">${esc(metaTxt)}</span>
                  </div>
                  <p class="text-[11px] text-slate-400 leading-snug mt-1">${esc(m.desc)}</p>
                </div>
              </button>`;
          }).join('')}
        </div>
      </div>
    `).join('') : '';

    if (!smartSection && !modsSection) {
      return `
        <div class="py-10 text-center text-xs text-slate-400">
          Nenhum resultado encontrado para "<strong class="text-white">${esc(state.search)}</strong>".
        </div>
      `;
    }

    return `<div class="space-y-4">${smartSection}${modsSection}</div>`;
  }

  function renderCategoryTabsHtml() {
    const cats = [
      ['todos', 'Todos'],
      ['operacao', 'Operação'],
      ['consulta', 'Consulta & Ferramentas'],
      ['desempenho', 'Desempenho & Time'],
      ...(isLeader ? [['gestao', 'Gestão (Liderança)']] : [])
    ];
    return cats.map(([k, lbl]) => `
      <button type="button" data-cat="${k}"
        class="pb-2 whitespace-nowrap border-b-2 transition ${state.activeCat === k && !state.search ? 'border-sky-400 text-white font-bold' : 'border-transparent text-slate-400 hover:text-slate-200 font-medium'}">
        ${esc(lbl)}
      </button>
    `).join('');
  }

  function renderFull() {
    if (disposed || !container) return;
    const shift = computeTodayShiftInfo();
    container.innerHTML = `
      <div class="space-y-4">
        <div id="inicio-hero-wrap">${renderHeroHtml(shift)}</div>

        <section class="rounded-2xl border border-slate-800 bg-slate-900/95 p-4 sm:p-5 space-y-4">
          <div class="space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 class="text-sm sm:text-base font-extrabold text-white">Menu de Busca Rápida</h2>
                <p class="text-xs text-slate-400">Encontre qualquer aba, ramal NATIVE, manual POP, ferramenta ou equipamento</p>
              </div>
              <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span class="text-slate-500">Sugestões:</span>
                ${QUICK_SUGGESTIONS.map(s => `
                  <button type="button" data-quick-search="${esc(s)}"
                    class="px-2 py-0.5 rounded-md bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-sky-300 transition">
                    ${esc(s)}
                  </button>`).join('')}
              </div>
            </div>

            <div class="relative">
              <svg class="w-4 h-4 text-sky-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
              </svg>
              <input id="inicio-search" type="search" value="${esc(state.search)}"
                placeholder="Digite o que procura... Ex.: ramal 307, LOS, roteador, ZTE, escala, férias, IPC..."
                class="w-full pl-10 pr-20 py-2.5 rounded-xl bg-slate-950 border border-slate-700/90 focus:border-sky-400 focus:outline-none text-xs sm:text-sm text-white placeholder-slate-500 transition" />
              <button type="button" id="inicio-clear-search"
                class="${state.search ? '' : 'hidden '}absolute right-3 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 transition">
                Limpar
              </button>
            </div>

            <div id="inicio-cat-tabs" class="flex items-center gap-3 overflow-x-auto border-b border-slate-800 text-xs amz-no-scrollbar">
              ${renderCategoryTabsHtml()}
            </div>
          </div>

          <div id="inicio-search-results">${renderSearchResultsHtml(shift)}</div>
        </section>
      </div>
    `;
    drawHeroArc(container);
  }

  function updateHeroAndBadges() {
    if (disposed || !container) return;
    const shift = computeTodayShiftInfo();
    const heroWrap = container.querySelector('#inicio-hero-wrap');
    if (heroWrap) {
      heroWrap.innerHTML = renderHeroHtml(shift);
      drawHeroArc(container);
    }
    const resultsWrap = container.querySelector('#inicio-search-results');
    if (resultsWrap) {
      resultsWrap.innerHTML = renderSearchResultsHtml(shift);
    }
  }

  function updateSearchOnly() {
    if (disposed || !container) return;
    const shift = computeTodayShiftInfo();
    const clearBtn = container.querySelector('#inicio-clear-search');
    if (clearBtn) clearBtn.classList.toggle('hidden', !state.search);
    const catTabs = container.querySelector('#inicio-cat-tabs');
    if (catTabs) catTabs.innerHTML = renderCategoryTabsHtml();
    const resultsWrap = container.querySelector('#inicio-search-results');
    if (resultsWrap) resultsWrap.innerHTML = renderSearchResultsHtml(shift);
  }

  function onInput(e) {
    if (e.target && e.target.id === 'inicio-search') {
      state.search = e.target.value;
      updateSearchOnly();
    }
  }

  function onClick(e) {
    if (e.target.closest('#inicio-clear-search')) {
      state.search = '';
      const inp = container.querySelector('#inicio-search');
      if (inp) {
        inp.value = '';
        inp.focus();
      }
      updateSearchOnly();
      return;
    }

    const qs = e.target.closest('[data-quick-search]');
    if (qs) {
      state.search = qs.dataset.quickSearch || '';
      const inp = container.querySelector('#inicio-search');
      if (inp) {
        inp.value = state.search;
        inp.focus();
      }
      updateSearchOnly();
      return;
    }

    const cat = e.target.closest('[data-cat]');
    if (cat) {
      state.activeCat = cat.dataset.cat || 'todos';
      state.search = '';
      const inp = container.querySelector('#inicio-search');
      if (inp) inp.value = '';
      updateSearchOnly();
      return;
    }

    const copyBtn = e.target.closest('[data-copy]');
    if (copyBtn) {
      const ramal = copyBtn.dataset.copy || '';
      const title = copyBtn.dataset.copyTitle || '';
      copyText(
        ramal,
        () => showPortalToast(`Ramal ${ramal}${title ? ` (${title})` : ''} copiado!`, 'success', 2200),
        () => showPortalToast(`Não foi possível copiar o ramal ${ramal}.`, 'error', 2400)
      );
      return;
    }

    const openBtn = e.target.closest('[data-open]');
    if (openBtn && typeof onNavigate === 'function') {
      const targetTab = openBtn.dataset.open;
      if (targetTab) onNavigate(targetTab);
    }
  }

  container.addEventListener('input', onInput);
  container.addEventListener('click', onClick);

  // Render imediato (com fallback de escala e skeleton de posição)
  renderFull();

  // 1. Aniversário em tempo real
  resolveBirthdayForUser(userName, userEmail).then(bday => {
    if (disposed || !bday) return;
    state.bday = bday;
    updateHeroAndBadges();
  }).catch(() => {});

  // 2. Avisos / Massivas em tempo real (Firestore)
  if (db) {
    try {
      const avisosQ = query(collection(db, 'avisos'), orderBy('createdAt', 'desc'), limit(25));
      const unsubAvisos = onSnapshot(avisosQ, (snap) => {
        if (disposed) return;
        let massivas = 0;
        let instabs = 0;
        snap.docs.forEach(d => {
          const cat = String(d.data()?.categoria || 'geral').trim().toLowerCase();
          if (cat === 'massiva') massivas++;
          else if (cat === 'instabilidade') instabs++;
        });
        state.avisosTotal = snap.size;
        state.massivaCount = massivas;
        state.instabCount = instabs;
        state.avisosLoaded = true;
        updateHeroAndBadges();
      }, () => {
        if (disposed) return;
        state.avisosLoaded = true;
        updateHeroAndBadges();
      });
      unsubs.push(unsubAvisos);
    } catch (err) {
      console.warn('Início: não foi possível ouvir avisos:', err?.message || err);
    }

    // 3. Escala mensal e Escalas Especiais do setor do usuário logado
    if (loggedStaff) {
      const secKey = loggedStaff.sectorKey;
      const defaultSchedKey = `${currentYM}_${secKey}`;
      try {
        const unsubSched = onSnapshot(doc(db, 'escalas_mensais', defaultSchedKey), (snap) => {
          if (disposed) return;
          if (snap.exists()) {
            const d = snap.data() || {};
            const editActive = Boolean(d.editSession?.active);
            state.blockedOp = editActive && !isLeader;
            const rawGrid = (d.grid && Object.keys(d.grid).length)
              ? d.grid
              : (DEFAULT_SCHEDULES[defaultSchedKey] || {});
            state.myGrid = applyFixedStaffDefaults(rawGrid, secKey, monthCfg);
          } else {
            state.blockedOp = false;
            state.myGrid = applyFixedStaffDefaults(DEFAULT_SCHEDULES[defaultSchedKey] || {}, secKey, monthCfg);
          }
          updateHeroAndBadges();
        }, () => {});
        unsubs.push(unsubSched);
      } catch (err) {
        console.warn('Início: não foi possível ouvir escala mensal:', err?.message || err);
      }

      const spDocKey = secKey === 'sucesso_cliente'
        ? 'sucesso_cliente'
        : ((secKey === 'helpdesk' || secKey === 'teleoperadores') ? 'relacionamento' : null);

      if (spDocKey) {
        try {
          const unsubSp = onSnapshot(doc(db, 'escalas_especiais', spDocKey), (snap) => {
            if (disposed) return;
            const list = snap.exists() && Array.isArray(snap.data()?.list) ? snap.data().list : [];
            state.specialDocs[spDocKey] = list;
            updateHeroAndBadges();
          }, () => {});
          unsubs.push(unsubSp);
        } catch (err) {
          console.warn('Início: não foi possível ouvir escalas especiais:', err?.message || err);
        }
      }
    }
  }

  // 4. Posição real na Gameficação / IPC (assíncrono com cache local de 10 min)
  async function loadGamificationPosition() {
    const startISO = `${currentYM}-01`;
    const endISO = toISO(nowInit);
    const rangeKeys = buildDateKeys(startISO, endISO);
    if (!rangeKeys.length) {
      state.rankStatus = 'unavailable';
      updateHeroAndBadges();
      return;
    }

    const guessedPanel = (loggedStaff?.sectorKey === 'teleoperadores' || userSector === 'teleoperadores')
      ? 'teleoperadores'
      : 'helpdesk';

    const cacheKey = `amz_inicio_rank_v1_${currentYM}_${guessedPanel}_${norm(userEmail || userName || 'anon')}`;
    const cached = readCache(cacheKey, RANK_CACHE_TTL_MS);
    if (cached && cached.status && cached.data) {
      if (disposed) return;
      state.rankStatus = cached.status;
      state.rankData = cached.data;
      updateHeroAndBadges();
      return;
    }

    try {
      const agents = await fetchAgentsBase(false);
      if (disposed) return;

      const matchedOps = matchLoggedOperator(agents, userName, userEmail);
      const matchedOp = matchedOps[0] || null;
      let targetPanel = guessedPanel;
      if (matchedOp) {
        if (matchesSector(matchedOp.normFuncao || matchedOp.funcao, 'teleoperadores')) {
          targetPanel = 'teleoperadores';
        } else if (matchesSector(matchedOp.normFuncao || matchedOp.funcao, 'helpdesk')) {
          targetPanel = 'helpdesk';
        }
      }

      const sectorAgents = agents.filter(a => matchesSector(a.normFuncao || a.funcao, targetPanel));
      if (!sectorAgents.length) {
        state.rankStatus = 'unavailable';
        updateHeroAndBadges();
        return;
      }

      const { tables } = targetPanel === 'helpdesk'
        ? await fetchIpcHelpdeskTables(startISO, endISO, false)
        : await fetchIpcTeleTables(startISO, endISO, false);
      if (disposed) return;

      const rows = targetPanel === 'helpdesk'
        ? computeIpcHelpdesk(tables, sectorAgents, rangeKeys, 'periodo')
        : computeIpcTele(tables, sectorAgents, rangeKeys, 'periodo');

      if (!rows.length) {
        state.rankStatus = 'unavailable';
        updateHeroAndBadges();
        return;
      }

      // Tenta localizar o operador logado no ranking calculado
      const myIdx = matchedOp
        ? rows.findIndex(r => norm(r.nome) === matchedOp.normNome)
        : -1;

      if (myIdx >= 0) {
        const me = rows[myIdx];
        const pos = myIdx + 1;
        let gapText = 'Líder do mês!';
        if (pos > 1) {
          const above = rows[myIdx - 1];
          const diff = Math.max(0.1, (above.ipcFinal || 0) - (me.ipcFinal || 0));
          gapText = `faltam ${fmtPtNum(diff)} p.p. p/ o ${pos - 1}º lugar`;
        }
        const payload = {
          pos,
          total: rows.length,
          ipcFinal: me.ipcFinal || 0,
          patente: getPatente(me.ipcFinal || 0),
          gapText
        };
        state.rankStatus = 'agent';
        state.rankData = payload;
        writeCache(cacheKey, { status: 'agent', data: payload });
      } else {
        const top1 = rows[0];
        const avgIpc = rows.reduce((acc, r) => acc + (r.ipcFinal || 0), 0) / rows.length;
        const payload = {
          sectorLabel: targetPanel === 'teleoperadores' ? 'Teleoperadores' : 'Helpdesk',
          top1Name: formatFirstLastName(top1.nome),
          top1Ipc: top1.ipcFinal || 0,
          avgIpc
        };
        state.rankStatus = 'team';
        state.rankData = payload;
        writeCache(cacheKey, { status: 'team', data: payload });
      }

      if (!disposed) updateHeroAndBadges();
    } catch (err) {
      if (disposed) return;
      console.warn('Início: ranking Gameficação indisponível no momento:', err?.message || err);
      state.rankStatus = 'unavailable';
      updateHeroAndBadges();
    }
  }

  loadGamificationPosition();

  // Atualiza arco de progresso do turno + contagem regressiva a cada 60s
  clockTimer = setInterval(() => {
    if (disposed) return;
    updateHeroAndBadges();
  }, 60000);

  activeStopper = () => {
    disposed = true;
    if (clockTimer) {
      clearInterval(clockTimer);
      clockTimer = null;
    }
    while (unsubs.length) {
      const fn = unsubs.pop();
      try { if (typeof fn === 'function') fn(); } catch (_) { /* noop */ }
    }
    container.removeEventListener('input', onInput);
    container.removeEventListener('click', onClick);
  };
}
