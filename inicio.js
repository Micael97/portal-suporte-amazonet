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
  MONTH_FULL,
  DEFAULT_SCHEDULES,
  getCurrentYM,
  buildMonthCfg,
  buildMonthDays,
  gridUsesExplicitE,
  gridHasAnyData,
  applyFixedStaffDefaults,
  subscribeStaffChanges
} from './shared/escala-data.js';
import {
  findLoggedInStaff,
  matchSpecialRowToStaff,
  buildMonthSpecialIndex,
  isOffCode,
  isWorkingCode,
  formatFirstLastName
} from './shared/escala-slim-ui.js';
import { resolveBirthdayForUser } from './shared/profile-avatar.js';
import {
  fetchGvizTable,
  fetchAgentsBase,
  matchesSector,
  matchLoggedOperator
} from './shared/sheets-api.js';
import {
  IPC_RULES,
  fetchIpcHelpdeskTables,
  fetchIpcTeleTables,
  computeIpcHelpdesk,
  computeIpcTele
} from './shared/ipc-engine.js';
import {
  parseIntervalSegments,
  parseTimeToMin,
  formatMinToHHMM
} from './shared/jornada-gantt.js';
import { DEFAULT_JORNADA } from './jornada-trabalho.js';
import { SECTOR_QUEUES, NATIVE_CONTACTS } from './native.js';
import { MANUALS } from './pops.js';
import { TABLES as EQUIP_TABLES } from './valor-equipamentos.js';

const RANK_CACHE_TTL_MS = 10 * 60 * 1000;
const PERF_CLOSED_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const ANIV_SHEET_URL = "https://docs.google.com/spreadsheets/d/1J6mpxn3e6SjoxKGfFOArk3uEyIp4TSLkMLRgckURQjA/gviz/tq?tqx=out:json&sheet=Anivers%C3%A1rios";
const ANIV_MONTH_CACHE_KEY = 'amz_aniv_all_list_v1';
const ANIV_MONTH_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const WEATHER_STM_URL = "https://api.open-meteo.com/v1/forecast?latitude=-2.4431&longitude=-54.7083&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day&hourly=temperature_2m,precipitation_probability,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&models=ecmwf_ifs025&timezone=America%2FSantarem&forecast_days=5";
const WEATHER_AQ_STM_URL = "https://air-quality-api.open-meteo.com/v1/air-quality?latitude=-2.4431&longitude=-54.7083&current=us_aqi,pm2_5,pm10&timezone=America%2FSantarem";
const WEATHER_CACHE_KEY = 'amz_weather_stm_v2';
const WEATHER_CACHE_TTL_MS = 10 * 60 * 1000;
const QUICK_SUGGESTIONS = ['ramal', 'LOS', 'roteador', 'escala', 'ZTE', '307'];
const DOW_LONG_BR = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const DOW_SHORT_BR = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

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
  },
  {
    id: 'importar-dados',
    cat: 'gestao',
    group: 'Gestão (Liderança)',
    title: 'Importar Dados (.xlsx)',
    desc: 'Subir planilhas .xlsx/.csv direto para o Firebase BI (Humano × BOT)',
    defaultMeta: 'BI Firebase',
    tone: 'text-sky-300 bg-sky-500/15 border-sky-500/30',
    icon: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
    leaderOnly: true,
    keywords: 'importar importacao dados xlsx csv excel firebase bi planilha bot native'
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

function fmtMinSec(minsFloat) {
  const n = Number(minsFloat);
  if (!Number.isFinite(n) || n <= 0) return '—';
  const totalSec = Math.round(n * 60);
  const mm = Math.floor(totalSec / 60);
  const ss = totalSec % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function buildPerformanceMonthOptions(refDate = new Date(), count = 12) {
  const list = [];
  const baseYear = refDate.getFullYear();
  const baseMonth = refDate.getMonth();
  const todayISO = toISO(refDate);

  for (let i = 0; i < count; i += 1) {
    const dt = new Date(baseYear, baseMonth - i, 1);
    const y = dt.getFullYear();
    const mIdx = dt.getMonth();
    const mm = String(mIdx + 1).padStart(2, '0');
    const yy = String(y).slice(-2);
    const lastDay = new Date(y, mIdx + 1, 0).getDate();
    const lastDD = String(lastDay).padStart(2, '0');
    const ym = `${y}-${mm}`;
    const startISO = `${y}-${mm}-01`;
    const fullEndISO = `${y}-${mm}-${lastDD}`;
    const isCurrent = i === 0;
    const queryEndISO = (isCurrent && todayISO < fullEndISO) ? todayISO : fullEndISO;
    const rangeLabel = `01/${mm}/${yy} a ${lastDD}/${mm}/${yy}`;
    const monthName = MONTH_FULL[mIdx] || MONTH_SHORT[mIdx] || mm;

    list.push({
      ym,
      year: y,
      monthIdx: mIdx,
      monthName,
      startISO,
      fullEndISO,
      queryEndISO,
      isCurrent,
      rangeLabel,
      optionLabel: `${monthName}/${y} (${rangeLabel})`
    });
  }
  return list;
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
  const targetYear = now.getFullYear();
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

function parseBirthDayMonth(cell) {
  if (!cell) return null;
  const gvizMatch = String(cell.v || '').match(/Date\(\d+,(\d+),(\d+)(?:,\d+,\d+,\d+)?\)/);
  if (gvizMatch) {
    const month = parseInt(gvizMatch[1], 10) + 1;
    const day = parseInt(gvizMatch[2], 10);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) return { day, month };
    return null;
  }
  const text = String(cell.f || cell.v || '').trim();
  const brMatch = text.match(/^(\d{1,2})\/(\d{1,2})/);
  if (brMatch) {
    const day = parseInt(brMatch[1], 10);
    const month = parseInt(brMatch[2], 10);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) return { day, month };
  }
  return null;
}

async function loadAllBirthdaysList() {
  const cached = readCache(ANIV_MONTH_CACHE_KEY, ANIV_MONTH_CACHE_TTL_MS);
  if (Array.isArray(cached) && cached.length) return cached;
  const list = [];
  try {
    const table = await fetchGvizTable(ANIV_SHEET_URL);
    (table.rows || []).forEach(r => {
      const cells = r.c || [];
      const nome = String(cells[0]?.v || '').trim();
      const cargo = String(cells[1]?.v || '').trim();
      const parsed = parseBirthDayMonth(cells[4]);
      if (!nome || !parsed) return;
      list.push({ nome, cargo, day: parsed.day, month: parsed.month });
    });
    if (list.length) writeCache(ANIV_MONTH_CACHE_KEY, list);
  } catch (err) {
    console.warn('Início: não foi possível carregar aniversariantes do mês:', err?.message || err);
  }
  return list;
}

function getDayPhase(nowMin) {
  if (nowMin >= 360 && nowMin < 1020) {
    const isMorning = nowMin < 720;
    return {
      key: 'day',
      label: isMorning ? 'Manhã' : 'Tarde',
      pill: isMorning ? '☀️ Dia • Manhã' : '☀️ Dia • Tarde',
      pillCls: 'bg-amber-500/15 border-amber-400/40 text-amber-200',
      arcColor: '#38bdf8',
      heroCls: ''
    };
  }
  if (nowMin >= 1020 && nowMin < 1110) {
    return {
      key: 'sunset',
      label: 'Entardecer',
      pill: '🌅 Entardecer',
      pillCls: 'bg-orange-500/15 border-orange-400/45 text-orange-200',
      arcColor: '#fb923c',
      heroCls: 'amz-hero-sunset'
    };
  }
  const isDawn = nowMin < 360;
  return {
    key: 'night',
    label: isDawn ? 'Madrugada' : 'Noite',
    pill: isDawn ? '🌌 Noite • Madrugada' : '🌙 Noite',
    pillCls: 'bg-indigo-500/20 border-indigo-400/45 text-indigo-200',
    arcColor: '#818cf8',
    heroCls: 'amz-hero-night'
  };
}

function extractSpecialIntervalText(spRow, isTele) {
  if (!spRow) return '';
  if (isTele) {
    const parts = [];
    (spRow.intsFmt || []).forEach((val, idx) => {
      if (val && val !== '—') {
        const sMin = parseTimeToMin(val);
        if (sMin !== null) {
          const dur = idx === 1 ? 20 : 10;
          parts.push(`${idx + 1}º: ${formatMinToHHMM(sMin)}–${formatMinToHHMM(sMin + dur)}`);
        }
      }
    });
    return parts.join(' | ');
  }
  const rawInt = String(spRow.intervaloFmt || '').trim();
  if (!rawInt || rawInt === '—') return '';
  const m = rawInt.match(/(\d{1,2}:\d{2})\s*(?:\/|–|-|às)\s*(\d{1,2}:\d{2})/);
  if (m) return `Almoço: ${m[1]}–${m[2]}`;
  return `Intervalo: ${rawInt}`;
}

function findLoggedJornadaRow(rows, userName, userEmail, staffName = '') {
  if (!Array.isArray(rows) || !rows.length) return null;
  const candidates = [];
  if (staffName) candidates.push(staffName);
  if (userName && norm(userName) !== norm(staffName)) candidates.push(userName);
  const emailLocal = String(userEmail || '').split('@')[0].replace(/[._-]+/g, ' ').trim();
  if (emailLocal && !candidates.some(c => norm(c) === norm(emailLocal))) candidates.push(emailLocal);

  for (const cand of candidates) {
    const matched = matchSpecialRowToStaff(cand, rows);
    if (matched) return matched;
  }
  return null;
}

function computeBreakInfo(intervalText, nowMin) {
  const allSegs = parseIntervalSegments(intervalText);
  const primary = allSegs.filter(s => !s.optional);
  const list = primary.length ? primary : allSegs;
  if (!list.length) return null;

  const breaks = list.map((seg, idx) => {
    const startLbl = formatHumanTime(seg.startStr);
    const endLbl = formatHumanTime(seg.endStr);
    const shortLbl = seg.kind === 'almoco'
      ? 'Almoço'
      : (seg.shortLabel && seg.shortLabel.includes('Int') ? seg.shortLabel : `${idx + 1}º Int.`);
    return {
      label: shortLbl,
      start: seg.startMin,
      end: seg.endMin,
      text: seg.kind === 'almoco' ? `${startLbl} às ${endLbl}` : `${startLbl}–${endLbl}`
    };
  });

  const summaryText = breaks.length === 1
    ? `${breaks[0].label}: ${breaks[0].text}`
    : breaks.map(b => `${b.label} ${b.text}`).join(' • ');

  const current = breaks.find(b => nowMin >= b.start && nowMin < b.end);
  if (current) {
    return {
      breaks,
      summaryText,
      inBreak: true,
      badgeCls: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200',
      statusText: `Em ${current.label.toLowerCase()} agora • volta em ${formatDurationBr(current.end - nowMin)}`
    };
  }
  const next = breaks.find(b => b.start > nowMin);
  if (next) {
    return {
      breaks,
      summaryText,
      inBreak: false,
      badgeCls: 'bg-sky-500/15 border-sky-400/35 text-sky-200',
      statusText: `${next.label} em ${formatDurationBr(next.start - nowMin)}`
    };
  }
  return {
    breaks,
    summaryText,
    inBreak: false,
    badgeCls: 'bg-slate-800/80 border-slate-700 text-slate-300',
    statusText: 'Intervalo concluído'
  };
}

function drawHeroArc(rootEl, shift) {
  if (!rootEl || !shift) return;
  const arc = rootEl.querySelector('#inicio-hero-arc');
  const g = rootEl.querySelector('#inicio-hero-marcas');
  if (!arc || !g || typeof arc.getTotalLength !== 'function') return;
  const L = arc.getTotalLength();
  if (!L) return;

  const f = clamp01(shift.frac);
  const phase = shift.phase || getDayPhase(shift.nowMin || 0);
  const at = x => arc.getPointAtLength(L * clamp01(x));
  const p0 = at(0.005);
  const p1 = at(0.995);
  const cur = at(f);
  const span = Math.max(1, (shift.endMin || 0) - (shift.startMin || 0));
  const dAttr = arc.getAttribute('d') || '';

  // Segmentos de intervalo destacados em verde sobre a curva
  const breaksList = shift.breakInfo?.breaks || [];
  const breakMarkersSvg = breaksList.map(b => {
    const bfStart = clamp01((b.start - shift.startMin) / span);
    const bfEnd = clamp01((b.end - shift.startMin) / span);
    const bfMid = (bfStart + bfEnd) / 2;
    const pm = at(bfMid);
    const segLen = Math.max(2.2, (bfEnd - bfStart) * 100);
    const offset = -(bfStart * 100);
    const lbl = breaksList.length === 1 ? b.text : b.label;
    return `
      <path d="${dAttr}" pathLength="100" fill="none"
        stroke="#34d399" stroke-width="8.5" stroke-linecap="butt"
        stroke-dasharray="${segLen.toFixed(2)} 200" stroke-dashoffset="${offset.toFixed(2)}"
        opacity="0.85"></path>
      <circle cx="${pm.x.toFixed(1)}" cy="${pm.y.toFixed(1)}" r="3.2" fill="#064e3b" stroke="#6ee7b7" stroke-width="1.6"></circle>
      <text x="${pm.x.toFixed(1)}" y="${(pm.y - 14).toFixed(1)}" fill="#6ee7b7" font-size="11" font-weight="700" text-anchor="middle">☕ ${esc(lbl)}</text>
    `;
  }).join('');

  // Estrelinhas sutis no fundo quando for noite/madrugada
  const nightStarsSvg = phase.key === 'night' ? `
    <g opacity="0.85">
      <circle class="amz-bg-star" cx="85" cy="20" r="1.4" fill="#c7d2fe"></circle>
      <circle class="amz-bg-star" style="animation-delay:0.8s" cx="165" cy="11" r="1.1" fill="#e0e7ff"></circle>
      <circle class="amz-bg-star" style="animation-delay:1.4s" cx="278" cy="9" r="1.5" fill="#93c5fd"></circle>
      <circle class="amz-bg-star" style="animation-delay:0.4s" cx="355" cy="16" r="1.2" fill="#c7d2fe"></circle>
      <circle class="amz-bg-star" style="animation-delay:1.9s" cx="408" cy="10" r="1.1" fill="#e0e7ff"></circle>
    </g>
  ` : '';

  // Marcador celestial animado (Sol / Pôr do Sol / Lua + Estrelas)
  let celestialIcon = '';
  if (phase.key === 'day') {
    celestialIcon = `
      <g transform="translate(${cur.x.toFixed(1)}, ${cur.y.toFixed(1)})">
        <circle class="amz-celestial-halo" cx="0" cy="0" r="16" fill="#fbbf24"></circle>
        <g class="amz-sun-rays" stroke="#fde047" stroke-width="2" stroke-linecap="round">
          <line x1="0" y1="-13" x2="0" y2="-9.5"></line>
          <line x1="0" y1="9.5" x2="0" y2="13"></line>
          <line x1="-13" y1="0" x2="-9.5" y2="0"></line>
          <line x1="9.5" y1="0" x2="13" y2="0"></line>
          <line x1="-9.2" y1="-9.2" x2="-6.8" y2="-6.8"></line>
          <line x1="6.8" y1="6.8" x2="9.2" y2="9.2"></line>
          <line x1="9.2" y1="-9.2" x2="6.8" y2="-6.8"></line>
          <line x1="-6.8" y1="6.8" x2="-9.2" y2="9.2"></line>
        </g>
        <circle cx="0" cy="0" r="7.2" fill="#fbbf24" stroke="#fef9c3" stroke-width="1.6"></circle>
        <circle cx="-1.8" cy="-1.8" r="2.2" fill="#fef9c3" opacity="0.85"></circle>
      </g>
    `;
  } else if (phase.key === 'sunset') {
    celestialIcon = `
      <g transform="translate(${cur.x.toFixed(1)}, ${cur.y.toFixed(1)})">
        <circle class="amz-celestial-halo" cx="0" cy="0" r="16" fill="#fb923c"></circle>
        <g class="amz-sun-rays" stroke="#fdba74" stroke-width="1.9" stroke-linecap="round">
          <line x1="0" y1="-12.5" x2="0" y2="-9"></line>
          <line x1="-12.5" y1="0" x2="-9" y2="0"></line>
          <line x1="9" y1="0" x2="12.5" y2="0"></line>
          <line x1="-8.8" y1="-8.8" x2="-6.4" y2="-6.4"></line>
          <line x1="8.8" y1="-8.8" x2="6.4" y2="-6.4"></line>
        </g>
        <circle cx="0" cy="0" r="7.2" fill="#f97316" stroke="#fed7aa" stroke-width="1.5"></circle>
        <line x1="-10" y1="7.5" x2="10" y2="7.5" stroke="#fdba74" stroke-width="1.6" stroke-linecap="round" opacity="0.9"></line>
      </g>
    `;
  } else {
    celestialIcon = `
      <g transform="translate(${cur.x.toFixed(1)}, ${cur.y.toFixed(1)})">
        <circle class="amz-celestial-halo" cx="0" cy="0" r="15.5" fill="#818cf8"></circle>
        <g class="amz-moon-body">
          <circle cx="0" cy="0" r="8.2" fill="#0f172a" stroke="#a5b4fc" stroke-width="1.4"></circle>
          <path d="M 2.5 -5.8 A 6.2 6.2 0 1 0 5.5 3.6 A 4.8 4.8 0 1 1 2.5 -5.8 Z" fill="#e0e7ff"></path>
        </g>
        <circle class="amz-star-twinkle-1" cx="11.5" cy="-8.5" r="1.8" fill="#fde68a"></circle>
        <circle class="amz-star-twinkle-2" cx="-11" cy="-7" r="1.4" fill="#c7d2fe"></circle>
        <circle class="amz-star-twinkle-3" cx="12.5" cy="5.5" r="1.3" fill="#93c5fd"></circle>
      </g>
    `;
  }

  const nowHHMM = formatMinToHHMM(shift.nowMin);
  const inBreak = Boolean(shift.breakInfo?.inBreak);
  const curLabel = inBreak
    ? `☕ Em intervalo (${nowHHMM})`
    : `${nowHHMM} • ${phase.label}`;
  const curLabelFill = inBreak
    ? '#6ee7b7'
    : (phase.key === 'day' ? '#fde68a' : (phase.key === 'sunset' ? '#fdba74' : '#c7d2fe'));

  const startLbl = shift.startLbl || '';
  const endLbl = shift.endLbl || '';
  const startY = p0.y + 24;
  const endY = p1.y + 26;

  // Alinhamento horizontal inteligente mantendo o texto dentro das bordas do arco
  const estCurW = curLabel.length * 6.9 + 10;
  const halfCurW = estCurW / 2;
  let curAnchor = 'middle';
  let curTextX = cur.x;
  if (cur.x + halfCurW >= p1.x) {
    curAnchor = 'end';
    curTextX = p1.x;
  } else if (cur.x - halfCurW <= p0.x) {
    curAnchor = 'start';
    curTextX = p0.x;
  }

  // Posição vertical sem sobrepor os horários de entrada (p0) ou saída (p1)
  const curSpanLeft = curAnchor === 'start' ? curTextX : (curAnchor === 'end' ? curTextX - estCurW : curTextX - halfCurW);
  const curSpanRight = curAnchor === 'start' ? curTextX + estCurW : (curAnchor === 'end' ? curTextX : curTextX + halfCurW);
  const startSpanRight = p0.x + startLbl.length * 7.6 + 8;
  const endSpanLeft = p1.x - (endLbl.length * 7.6 + 8);

  let curY = cur.y + 28;
  const nearEnd = curSpanRight > (endSpanLeft - 10) && curSpanLeft < (p1.x + 6);
  const nearStart = curSpanLeft < (startSpanRight + 10) && curSpanRight > (p0.x - 6);
  if (nearEnd && Math.abs(curY - endY) < 20) {
    curY = Math.max(curY, endY + 20);
  }
  if (nearStart && Math.abs(curY - startY) < 20) {
    curY = Math.max(curY, startY + 19);
  }

  g.innerHTML = `
    ${nightStarsSvg}
    ${breakMarkersSvg}
    <circle cx="${p0.x.toFixed(1)}" cy="${p0.y.toFixed(1)}" r="3.5" fill="#94a3b8"></circle>
    <text id="inicio-arc-start-lbl" x="${p0.x.toFixed(1)}" y="${startY.toFixed(1)}" fill="#cbd5e1" font-size="12" font-weight="700" text-anchor="start">${esc(startLbl)}</text>
    <circle cx="${p1.x.toFixed(1)}" cy="${p1.y.toFixed(1)}" r="3.5" fill="#94a3b8"></circle>
    <text id="inicio-arc-end-lbl" x="${p1.x.toFixed(1)}" y="${endY.toFixed(1)}" fill="#cbd5e1" font-size="12" font-weight="700" text-anchor="end">${esc(endLbl)}</text>
    ${celestialIcon}
    <text id="inicio-arc-cur-lbl" x="${curTextX.toFixed(1)}" y="${curY.toFixed(1)}"
      fill="${curLabelFill}" font-size="11.5" font-weight="800" text-anchor="${curAnchor}">${esc(curLabel)}</text>
  `;

  // Verificação real de colisão via bounding box (garante 0% de sobreposição em qualquer fonte/zoom)
  try {
    const curEl = g.querySelector('#inicio-arc-cur-lbl');
    const endEl = g.querySelector('#inicio-arc-end-lbl');
    const startEl = g.querySelector('#inicio-arc-start-lbl');
    if (curEl && typeof curEl.getBBox === 'function') {
      const boxesOverlap = (a, b, padX = 8, padY = 5) =>
        a.x < (b.x + b.width + padX) &&
        (a.x + a.width + padX) > b.x &&
        a.y < (b.y + b.height + padY) &&
        (a.y + a.height + padY) > b.y;

      const curBox = curEl.getBBox();
      if (endEl && typeof endEl.getBBox === 'function') {
        const endBox = endEl.getBBox();
        if (boxesOverlap(curBox, endBox)) {
          const nextY = Math.max(curY, endBox.y + endBox.height + 16);
          curEl.setAttribute('y', nextY.toFixed(1));
        }
      }
      if (startEl && typeof startEl.getBBox === 'function') {
        const updatedCurBox = curEl.getBBox();
        const startBox = startEl.getBBox();
        if (boxesOverlap(updatedCurBox, startBox)) {
          const nextY = Math.max(parseFloat(curEl.getAttribute('y')) || curY, startBox.y + startBox.height + 15);
          curEl.setAttribute('y', nextY.toFixed(1));
        }
      }
    }
  } catch { /* fallback já aplicado via cálculo estimado */ }
}

function mapWmoWeather(code, isDay = 1) {
  const c = Number(code);
  const day = Boolean(isDay);
  if (c === 0) return { icon: day ? '☀️' : '🌙', label: day ? 'Céu limpo' : 'Noite limpa', isStorm: false };
  if (c === 1) return { icon: day ? '🌤️' : '🌙', label: 'Poucas nuvens', isStorm: false };
  if (c === 2) return { icon: day ? '⛅' : '☁️', label: 'Parcialmente nublado', isStorm: false };
  if (c === 3) return { icon: '☁️', label: 'Nublado', isStorm: false };
  if (c === 45 || c === 48) return { icon: '🌫️', label: 'Neblina', isStorm: false };
  if (c >= 51 && c <= 57) return { icon: '🌦️', label: 'Garoa', isStorm: false };
  if (c >= 61 && c <= 65) return { icon: '🌧️', label: c === 65 ? 'Chuva forte' : 'Chuva', isStorm: false };
  if (c >= 80 && c <= 82) return { icon: c === 82 ? '🌧️' : '🌦️', label: c === 82 ? 'Chuva forte' : 'Pancadas de chuva', isStorm: false };
  if (c >= 95 && c <= 99) return { icon: '⛈️', label: 'Tempestade', isStorm: true };
  return { icon: day ? '⛅' : '☁️', label: 'Tempo instável', isStorm: false };
}

function mapAirQualitySmoke(usAqi, pm25) {
  const aqi = Number.isFinite(usAqi) ? Math.round(usAqi) : null;
  const pm = Number.isFinite(pm25) ? Math.round(pm25) : null;
  if (aqi === null && pm === null) return null;
  if ((aqi !== null && aqi >= 201) || (pm !== null && pm >= 150)) {
    return { level: 4, label: 'Fumaça crítica', badge: '🌫️ Fumaça crítica', tone: 'rose', aqi, pm25: pm };
  }
  if ((aqi !== null && aqi >= 151) || (pm !== null && pm >= 55)) {
    return { level: 3, label: 'Fumaça densa', badge: '🌫️ Fumaça densa', tone: 'rose', aqi, pm25: pm };
  }
  if ((aqi !== null && aqi >= 101) || (pm !== null && pm >= 35)) {
    return { level: 2, label: 'Fumaça / Ar ruim', badge: '🌫️ Fumaça', tone: 'amber', aqi, pm25: pm };
  }
  if ((aqi !== null && aqi >= 51) || (pm !== null && pm >= 15)) {
    return { level: 1, label: 'Ar moderado', badge: 'Ar moderado', tone: 'slate', aqi, pm25: pm };
  }
  return { level: 0, label: 'Ar bom', badge: 'Ar bom', tone: 'emerald', aqi, pm25: pm };
}

async function loadSantaremWeather() {
  const cached = readCache(WEATHER_CACHE_KEY, WEATHER_CACHE_TTL_MS);
  if (cached && typeof cached.temp === 'number') return cached;

  try {
    const [res, aqRes] = await Promise.all([
      fetch(WEATHER_STM_URL, { method: 'GET' }),
      fetch(WEATHER_AQ_STM_URL, { method: 'GET' }).catch(() => null)
    ]);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const cur = json?.current;
    if (!cur || typeof cur.temperature_2m !== 'number') return null;

    let airQuality = null;
    if (aqRes && aqRes.ok) {
      try {
        const aqJson = await aqRes.json();
        const aqCur = aqJson?.current || {};
        airQuality = mapAirQualitySmoke(
          typeof aqCur.us_aqi === 'number' ? aqCur.us_aqi : NaN,
          typeof aqCur.pm2_5 === 'number' ? aqCur.pm2_5 : NaN
        );
      } catch {
        airQuality = null;
      }
    }

    const wmo = mapWmoWeather(cur.weather_code, cur.is_day);
    const hasHeavySmoke = Boolean(airQuality && airQuality.level >= 2);
    const isRainOrStorm = wmo.isStorm || (Number(cur.weather_code) >= 51 && Number(cur.weather_code) <= 82);
    const effectiveIcon = (hasHeavySmoke && !isRainOrStorm) ? '🌫️' : wmo.icon;
    const effectiveLabel = (hasHeavySmoke && !isRainOrStorm) ? airQuality.label : wmo.label;

    const curTimeStr = String(cur.time || '');
    const updatedHHMM = curTimeStr.length >= 16 ? curTimeStr.slice(11, 16) : '';

    // Próximas 6 faixas horárias (de 2 em 2 horas a partir da hora atual)
    const hTimes = Array.isArray(json?.hourly?.time) ? json.hourly.time : [];
    const hTemps = Array.isArray(json?.hourly?.temperature_2m) ? json.hourly.temperature_2m : [];
    const hProbs = Array.isArray(json?.hourly?.precipitation_probability) ? json.hourly.precipitation_probability : [];
    const hCodes = Array.isArray(json?.hourly?.weather_code) ? json.hourly.weather_code : [];
    const hIsDay = Array.isArray(json?.hourly?.is_day) ? json.hourly.is_day : [];

    const curHourPrefix = curTimeStr.slice(0, 13);
    let startIdx = hTimes.findIndex(t => String(t || '').slice(0, 13) >= curHourPrefix);
    if (startIdx < 0) startIdx = 0;

    const currentRainChance = typeof hProbs[startIdx] === 'number'
      ? Math.round(hProbs[startIdx])
      : Math.round(Number(json?.daily?.precipitation_probability_max?.[0] || 0));

    const hourly = [];
    for (let idx = startIdx + 1; idx < hTimes.length && hourly.length < 6; idx += 2) {
      const tStr = String(hTimes[idx] || '');
      const hh = tStr.length >= 13 ? `${tStr.slice(11, 13)}h` : '';
      const hw = mapWmoWeather(hCodes[idx], hIsDay[idx] ?? 1);
      hourly.push({
        h: hh,
        icon: hw.icon,
        temp: Math.round(Number(hTemps[idx] ?? cur.temperature_2m)),
        rain: Math.round(Number(hProbs[idx] ?? 0))
      });
    }

    // Próximos 5 dias
    const dTimes = Array.isArray(json?.daily?.time) ? json.daily.time : [];
    const dCodes = Array.isArray(json?.daily?.weather_code) ? json.daily.weather_code : [];
    const dMax = Array.isArray(json?.daily?.temperature_2m_max) ? json.daily.temperature_2m_max : [];
    const dMin = Array.isArray(json?.daily?.temperature_2m_min) ? json.daily.temperature_2m_min : [];
    const dRain = Array.isArray(json?.daily?.precipitation_probability_max) ? json.daily.precipitation_probability_max : [];

    const daily = dTimes.slice(0, 5).map((iso, i) => {
      const parts = String(iso || '').split('-');
      const dt = parts.length === 3
        ? new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
        : null;
      const dw = mapWmoWeather(dCodes[i], 1);
      const dayLbl = i === 0 ? 'Hoje' : (dt ? DOW_SHORT_BR[dt.getDay()] : iso);
      const dateLbl = parts.length === 3 ? `${parts[2]}/${MONTH_SHORT[Number(parts[1]) - 1] || parts[1]}` : '';
      return {
        day: dayLbl,
        date: dateLbl,
        icon: dw.icon,
        max: Math.round(Number(dMax[i] ?? cur.temperature_2m)),
        min: Math.round(Number(dMin[i] ?? cur.temperature_2m)),
        rain: Math.round(Number(dRain[i] ?? 0))
      };
    });

    const parsed = {
      temp: Math.round(cur.temperature_2m),
      feels: Math.round(Number(cur.apparent_temperature ?? cur.temperature_2m)),
      humidity: Math.round(Number(cur.relative_humidity_2m ?? 0)),
      wind: Math.round(Number(cur.wind_speed_10m ?? 0)),
      rainChance: currentRainChance,
      icon: effectiveIcon,
      label: effectiveLabel,
      isStorm: wmo.isStorm,
      airQuality,
      updatedHHMM,
      hourly,
      daily
    };

    writeCache(WEATHER_CACHE_KEY, parsed);
    return parsed;
  } catch (err) {
    console.warn('Início: clima de Santarém-PA indisponível no momento:', err?.message || err);
    return null;
  }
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

  let loggedStaff = findLoggedInStaff(userName, userEmail);
  const nowInit = new Date();
  const currentYM = getCurrentYM();
  const perfMonths = buildPerformanceMonthOptions(nowInit, 12);
  const monthCfg = buildMonthCfg(currentYM, true);
  const allDays = buildMonthDays(monthCfg);

  const fallbackDefaultKey = loggedStaff ? `${currentYM}_${loggedStaff.sectorKey}` : '';
  const fallbackGrid = loggedStaff
    ? applyFixedStaffDefaults(DEFAULT_SCHEDULES[fallbackDefaultKey] || {}, loggedStaff.sectorKey, monthCfg)
    : {};

  let perfReqId = 0;

  const state = {
    search: '',
    activeCat: 'todos',
    bday: null,
    monthBirthdays: [],
    monthBirthdaysLoaded: false,
    weather: null,
    weatherExpanded: false,
    jornadaRows: DEFAULT_JORNADA,
    myGrid: fallbackGrid,
    blockedOp: false,
    specialDocs: {},
    avisosTotal: 0,
    massivaCount: 0,
    instabCount: 0,
    avisosLoaded: false,
    rankStatus: 'loading', // 'loading' | 'agent' | 'team' | 'unavailable'
    rankData: null,
    perfMonth: perfMonths[0]?.ym || currentYM,
    perfStatus: 'loading', // 'loading' | 'agent' | 'team' | 'empty' | 'unavailable'
    perfData: null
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
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const phase = getDayPhase(nowMin);
    const todayKey = String(now.getDate()).padStart(2, '0');
    const todayNum = Number(todayKey) || 1;
    const isSameMonth = now.getFullYear() === monthCfg.year && now.getMonth() === monthCfg.month;

    if (!loggedStaff || !isSameMonth) {
      return { hasStaff: false, todayWorkingCount: 0, sectorTotal: 0, nowMin, phase };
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
        sectorTotal,
        nowMin,
        phase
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
    const jornadaRow = findLoggedJornadaRow(state.jornadaRows, userName, userEmail, person.name);

    const startStr = spMe && spMe.entradaFmt !== '—'
      ? spMe.entradaFmt
      : (parsedBase?.startStr || jornadaRow?.entrada || '08:00');
    const endStr = spMe && spMe.saidaFmt !== '—'
      ? spMe.saidaFmt
      : (parsedBase?.endStr || jornadaRow?.saida || '18:00');
    const startMin = timeToMinutes(startStr);
    const endMin = timeToMinutes(endStr);
    const validRange = startMin < 9999 && endMin < 9999 && endMin > startMin;
    const frac = validRange ? clamp01((nowMin - startMin) / (endMin - startMin)) : 0;

    // Intervalo real do colaborador (Escala Especial sobrescreve a Jornada padrão)
    const rawIntervalText = spMe
      ? extractSpecialIntervalText(spMe, Boolean(specialToday?.isTele))
      : String(jornadaRow?.intervalo || '').trim();
    const breakInfo = workingToday && rawIntervalText
      ? computeBreakInfo(rawIntervalText, nowMin)
      : null;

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
      startMin,
      endMin,
      nowMin,
      phase,
      breakInfo,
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
    const phase = shift.phase || getDayPhase(new Date().getHours() * 60 + new Date().getMinutes());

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

    const breakBarHtml = shift.hasStaff && !shift.blocked && shift.workingToday && shift.breakInfo
      ? `
        <div id="inicio-break-bar" class="rounded-xl bg-slate-950/60 border border-slate-800/90 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div class="flex flex-wrap items-center gap-2 min-w-0">
            <span class="inline-flex items-center gap-1.5 font-extrabold text-emerald-300 shrink-0">
              <span>☕</span>
              <span>Seu intervalo:</span>
            </span>
            <span class="font-mono font-semibold text-slate-100 tabular-nums">${esc(shift.breakInfo.summaryText)}</span>
          </div>
          <span class="px-2.5 py-0.5 rounded-full border text-[11px] font-bold shrink-0 ${shift.breakInfo.badgeCls}">
            ${esc(shift.breakInfo.statusText)}
          </span>
        </div>
      `
      : '';

    const arcPath = 'M16 74 C135 26 295 16 424 38';
    const arcStroke = shift.isSpecial ? '#f59e0b' : phase.arcColor;
    const arcBlock = shift.hasStaff && !shift.blocked && shift.workingToday && shift.validRange
      ? `
        <div class="pt-3 flex justify-center">
          <svg viewBox="0 0 440 124" class="w-full max-w-[440px] h-auto block overflow-visible" role="img" aria-label="Progresso do turno ${esc(shift.shiftShort)} — ${esc(phase.label)}">
            <path class="esc-arc-base" d="${arcPath}" fill="none" stroke-width="7.5" stroke-linecap="round"></path>
            <path id="inicio-hero-arc" class="esc-arc-fill"
              d="${arcPath}" pathLength="100" fill="none" stroke="${arcStroke}" stroke-width="7.5" stroke-linecap="round"
              style="stroke-dasharray:${(shift.frac * 100).toFixed(2)} 200;${shift.frac > 0 ? '' : 'opacity:0'}"></path>
            <g id="inicio-hero-marcas"></g>
          </svg>
        </div>
      `
      : '';

    return `
      <section class="esc-hero-dia ${phase.heroCls} rounded-2xl px-5 py-5 sm:px-7 sm:py-6 space-y-3.5">
        <!-- Linha 1: Badge do setor + Contagem regressiva do aniversário + Indicador Dia/Noite -->
        <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div class="flex flex-wrap items-center gap-2.5">
            <span class="px-3 py-1 rounded-full bg-sky-500/15 border border-sky-400/45 text-sky-200 font-extrabold uppercase tracking-wide text-[11px]">
              ${esc(badgeTxt)}
            </span>
            ${bdayTxt ? `<span id="inicio-bday-txt" class="text-sky-300/95 font-mono text-xs tabular-nums">${esc(bdayTxt)}</span>` : ''}
          </div>
          <span id="inicio-phase-pill" class="px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${phase.pillCls}">
            ${esc(phase.pill)}
          </span>
        </div>

        <!-- Linha 2: Saudação + Resumo do turno -->
        <div class="space-y-1.5">
          <h1 class="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">Bom turno, ${esc(firstName)}!</h1>
          ${subtitleHtml}
        </div>

        <!-- Faixa Slim do Intervalo do Colaborador -->
        ${breakBarHtml}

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

        <!-- Linha 5: Arco SVG + Clima minimalista de Santarém-PA logo abaixo da curva -->
        <div class="space-y-2">
          ${arcBlock}
          <div id="inicio-weather-wrap">${renderMinimalWeatherHtml()}</div>
        </div>
      </section>
    `;
  }

  function renderMinimalWeatherHtml() {
    const w = state.weather;
    if (!w) return '';

    const aq = w.airQuality || null;
    const hasSmokeAlert = Boolean(aq && aq.level >= 2);
    const isCriticalSmoke = Boolean(aq && aq.level >= 3);

    const pillCls = (w.isStorm || isCriticalSmoke)
      ? 'bg-rose-500/15 hover:bg-rose-500/25 border-rose-400/45 text-rose-200'
      : (hasSmokeAlert
        ? 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-400/45 text-amber-100'
        : 'bg-slate-950/55 hover:bg-slate-900/80 border-slate-700/80 text-slate-200');

    const aqTextCls = aq
      ? (aq.tone === 'rose' ? 'text-rose-300' : (aq.tone === 'amber' ? 'text-amber-300' : (aq.tone === 'emerald' ? 'text-emerald-300' : 'text-slate-300')))
      : 'text-slate-300';

    const forecastPanel = state.weatherExpanded ? `
      <div id="inicio-weather-panel" class="mt-2.5 mx-auto max-w-2xl rounded-xl bg-slate-950/75 border ${w.isStorm || isCriticalSmoke ? 'border-rose-400/40' : (hasSmokeAlert ? 'border-amber-400/35' : 'border-slate-800')} p-3 sm:p-3.5 space-y-2.5 text-xs">
        <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800/80 text-[11px] text-slate-400">
          <span>
            Santarém-PA • Sensação <strong class="text-slate-200">${w.feels}°C</strong> • Umidade <strong class="text-slate-200">${w.humidity}%</strong> • Vento <strong class="text-slate-200">${w.wind} km/h</strong>${aq ? ` • <strong class="${aqTextCls}">${esc(aq.label)}</strong>${aq.pm25 !== null ? ` <span class="text-slate-400">(PM2.5: ${aq.pm25} µg/m³${aq.aqi !== null ? ` • AQI ${aq.aqi}` : ''})</span>` : ''}` : ''}
          </span>
          <span class="flex items-center gap-2 text-slate-500">
            <span>${w.updatedHHMM ? `Atualizado ${esc(w.updatedHHMM)} • ` : ''}ECMWF</span>
            <a href="https://www.google.com/search?q=clima+Santarem+PA" target="_blank" rel="noopener noreferrer"
              class="text-sky-400 hover:text-sky-300 font-semibold underline decoration-sky-400/40">Google Clima ↗</a>
          </span>
        </div>

        ${w.isStorm ? `
          <div class="rounded-lg bg-rose-500/15 border border-rose-400/40 px-2.5 py-1.5 text-[11px] font-semibold text-rose-200">
            ⚡ Alerta de tempestade em Santarém-PA — atenção a possíveis oscilações de energia e massivas.
          </div>
        ` : ''}

        ${hasSmokeAlert ? `
          <div class="rounded-lg ${isCriticalSmoke ? 'bg-rose-500/15 border-rose-400/40 text-rose-200' : 'bg-amber-500/15 border-amber-400/40 text-amber-200'} border px-2.5 py-1.5 text-[11px] font-semibold">
            🌫️ ${esc(aq.label)} em Santarém-PA${aq.pm25 !== null ? ` (PM2.5: ${aq.pm25} µg/m³)` : ''} — a fumaça densa pode reduzir a radiação solar e alterar a temperatura local em relação ao modelo.
          </div>
        ` : ''}

        ${w.hourly.length ? `
          <div class="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
            ${w.hourly.map(hr => `
              <div class="rounded-lg bg-slate-900/75 border border-slate-800/80 px-2 py-1.5 text-center">
                <div class="text-[10px] font-mono text-slate-400">${esc(hr.h)}</div>
                <div class="text-sm leading-tight my-0.5">${hr.icon}</div>
                <div class="text-[11px] font-bold text-white tabular-nums">${hr.temp}°</div>
                <div class="text-[10px] ${hr.rain >= 60 ? 'text-sky-300' : 'text-slate-500'} tabular-nums">💧${hr.rain}%</div>
              </div>
            `).join('')}
          </div>
        ` : ''}

        ${w.daily.length ? `
          <div class="grid grid-cols-1 sm:grid-cols-5 gap-1.5 pt-1 border-t border-slate-800/70">
            ${w.daily.map(d => `
              <div class="rounded-lg bg-slate-900/60 border border-slate-800/75 px-2.5 py-1.5 flex sm:flex-col items-center justify-between sm:text-center gap-1 text-[11px]">
                <span class="font-bold text-slate-300">${esc(d.day)} <span class="text-[10px] font-normal text-slate-500">${esc(d.date)}</span></span>
                <span class="text-sm leading-none">${d.icon}</span>
                <span class="tabular-nums text-slate-300"><strong class="text-white">${d.max}°</strong> / ${d.min}° <span class="text-sky-300 text-[10px]">💧${d.rain}%</span></span>
              </div>
            `).join('')}
          </div>
        ` : ''}
      </div>
    ` : '';

    return `
      <div class="flex flex-col items-center">
        <button type="button" id="inicio-weather-toggle" aria-expanded="${state.weatherExpanded ? 'true' : 'false'}"
          class="inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 px-3 py-1 rounded-full border text-[11px] transition ${pillCls}"
          title="Clique para ${state.weatherExpanded ? 'recolher' : 'ver'} a previsão por hora, qualidade do ar e próximos 5 dias em Santarém-PA">
          <span class="text-sm leading-none">${w.icon}</span>
          <span class="font-bold text-white">Santarém ${w.temp}°C</span>
          <span class="text-slate-400">•</span>
          <span>${esc(w.label)}</span>
          <span class="text-slate-400">•</span>
          <span class="${w.rainChance >= 60 ? 'text-sky-300 font-semibold' : 'text-slate-300'} tabular-nums">💧 ${w.rainChance}%</span>
          ${hasSmokeAlert && aq.aqi !== null ? `<span class="${aqTextCls} font-bold tabular-nums">• AQI ${aq.aqi}</span>` : ''}
          ${w.isStorm ? '<span class="text-rose-300 font-bold">• Risco massivas</span>' : ''}
          <span class="text-sky-300/90 font-semibold ml-0.5">${state.weatherExpanded ? 'Ocultar ▲' : 'Previsão ▾'}</span>
        </button>
        ${forecastPanel}
      </div>
    `;
  }

  function renderMonthBirthdaysCardHtml() {
    if (!state.monthBirthdays.length) return '';
    const now = new Date();
    const todayDay = now.getDate();
    const monthName = MONTH_FULL[now.getMonth()] || MONTH_SHORT[now.getMonth()] || 'Mês';
    const monthShort = MONTH_SHORT[now.getMonth()] || '';

    const list = state.monthBirthdays.map(p => ({
      ...p,
      shortName: formatFirstLastName(p.nome),
      isToday: p.day === todayDay,
      dateStr: `${String(p.day).padStart(2, '0')}/${monthShort}`
    }));

    const todayList = list.filter(p => p.isToday);
    const hasToday = todayList.length > 0;
    const heading = hasToday
      ? (todayList.length === 1 ? '🎉 Aniversariante de Hoje' : '🎉 Aniversariantes de Hoje')
      : `🎈 Aniversariantes de ${monthName}`;
    const message = hasToday
      ? 'Dia de festa no time! 🎉 Envie um parabéns especial e torne o dia do seu colega ainda mais feliz.'
      : 'Tem celebração na equipe este mês! 🎂 Aproveite para mandar um parabéns especial aos colegas aniversariantes.';

    return `
      <section class="amz-bday-card rounded-2xl px-4 py-3.5 sm:px-5 sm:py-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-start gap-3 min-w-0 flex-1">
            <div class="amz-bday-float w-10 h-10 rounded-xl bg-pink-500/20 border border-pink-400/40 flex items-center justify-center text-xl shrink-0" aria-hidden="true">
              🎂
            </div>
            <div class="min-w-0 space-y-1.5">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-[11px] font-extrabold uppercase tracking-wider text-pink-300">${esc(heading)}</span>
                <span class="px-2 py-0.5 rounded-full bg-pink-500/15 border border-pink-400/35 text-[10px] font-bold text-pink-200">
                  ${list.length} no mês
                </span>
              </div>
              <p class="text-xs sm:text-[13px] text-slate-200 leading-snug">${esc(message)}</p>
              <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
                ${list.map(p => `
                  <button type="button" data-open="aniversario" title="${esc(p.nome)}${p.cargo ? ` • ${p.cargo}` : ''}"
                    class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs transition ${
                      p.isToday
                        ? 'bg-pink-500/20 hover:bg-pink-500/30 border-pink-400/55 text-white font-bold'
                        : 'bg-slate-950/75 hover:bg-slate-800 border-slate-700/90 text-slate-200 font-semibold'
                    }">
                    <span>${p.isToday ? '🥳' : '🎂'}</span>
                    <span>${esc(p.shortName)}</span>
                    <span class="text-[11px] ${p.isToday ? 'text-pink-200' : 'text-slate-400'} font-mono">${p.isToday ? 'HOJE' : esc(p.dateStr)}</span>
                  </button>
                `).join('')}
              </div>
            </div>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <button type="button" data-open="aniversario"
              class="px-3 py-1.5 rounded-xl bg-pink-500/15 hover:bg-pink-500/25 border border-pink-400/40 text-xs font-bold text-pink-200 hover:text-white transition">
              Ver Mural →
            </button>
          </div>
        </div>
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
    if (mod.id === 'aniversario' && state.monthBirthdaysLoaded) {
      const cnt = state.monthBirthdays.length;
      return cnt ? `${cnt} este mês` : 'Mural mensal';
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

  function renderMonthlyPerformanceCardHtml() {
    const activeMonth = perfMonths.find(m => m.ym === state.perfMonth) || perfMonths[0];
    const periodText = activeMonth ? activeMonth.rangeLabel : '';
    const isAgent = state.perfStatus === 'agent' && state.perfData;
    const isTeam = state.perfStatus === 'team' && state.perfData;

    const getPillarTone = (pctVal) => {
      if (pctVal >= 80) return { text: 'text-emerald-300', bar: 'from-emerald-500 to-emerald-400', border: 'border-emerald-500/25' };
      if (pctVal >= 65) return { text: 'text-amber-300', bar: 'from-amber-500 to-amber-400', border: 'border-amber-500/25' };
      return { text: 'text-rose-300', bar: 'from-rose-500 to-rose-400', border: 'border-rose-500/25' };
    };

    const renderPillarBars = (pillars) => {
      const colsCls = pillars.length >= 6
        ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6'
        : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5';
      return `
        <div class="grid ${colsCls} gap-2.5">
          ${pillars.map(p => {
            const pctNum = Math.max(0, Number(p.pct || 0));
            const barH = Math.min(100, Math.max(4, Math.round(pctNum)));
            const tone = getPillarTone(pctNum);
            return `
              <div class="rounded-xl bg-slate-950/75 border border-slate-800/90 hover:${tone.border} px-3 py-3 flex flex-col items-center justify-between gap-2 transition">
                <div class="text-sm sm:text-base font-extrabold ${tone.text} tabular-nums leading-none">
                  ${fmtPtNum(pctNum, 1)}%
                </div>

                <div class="relative w-10 sm:w-12 h-24 rounded-lg bg-slate-900/90 border border-slate-800/90 overflow-hidden flex items-end justify-center">
                  <div class="w-full rounded-t-md bg-gradient-to-t ${tone.bar} transition-all duration-500" style="height:${barH}%"></div>
                  <div class="absolute inset-x-0 border-t border-dashed border-white/40 pointer-events-none" style="bottom:80%" title="Meta 80%"></div>
                </div>

                <div class="w-full text-center space-y-0.5">
                  <p class="text-[11px] font-bold text-slate-200 truncate" title="${esc(p.label)}">${esc(p.label)}</p>
                  <p class="text-xs font-extrabold text-white tabular-nums truncate" title="Valor bruto feito">${esc(p.raw)}</p>
                  ${p.meta ? `<p class="text-[10px] text-slate-400 truncate">${esc(p.meta)}</p>` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    };

    let summaryPillHtml = '';
    if (isAgent) {
      const d = state.perfData;
      const onMeta = (d.ipcFinal || 0) >= IPC_RULES.globalMeta;
      summaryPillHtml = `
        <span class="px-2 py-0.5 rounded-full ${onMeta ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300' : 'bg-amber-500/15 border-amber-400/40 text-amber-200'} border text-[10.5px] font-bold tabular-nums">
          IPC ${fmtPtNum(d.ipcFinal)}% • 🏆 ${d.pos}º/${d.total}
        </span>`;
    } else if (isTeam) {
      const t = state.perfData;
      const onMeta = (t.avgIpc || 0) >= IPC_RULES.globalMeta;
      summaryPillHtml = `
        <span class="px-2 py-0.5 rounded-full ${onMeta ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300' : 'bg-sky-500/15 border-sky-400/35 text-sky-200'} border text-[10.5px] font-bold tabular-nums">
          ${esc(t.sectorLabel)} • IPC Médio ${fmtPtNum(t.avgIpc)}% (${t.onMetaCount}/${t.totalAgents} na meta)
        </span>`;
    }

    let bodyHtml = '';
    if (state.perfStatus === 'loading') {
      bodyHtml = `
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 animate-pulse">
          ${Array.from({ length: 5 }).map(() => `
            <div class="rounded-xl bg-slate-950/60 border border-slate-800/80 px-3 py-4 flex flex-col items-center gap-2.5">
              <div class="h-3.5 w-12 rounded bg-slate-800"></div>
              <div class="h-24 w-10 rounded-lg bg-slate-800/80"></div>
              <div class="h-2.5 w-16 rounded bg-slate-800"></div>
              <div class="h-3 w-14 rounded bg-slate-800/70"></div>
            </div>
          `).join('')}
        </div>
      `;
    } else if ((isAgent || isTeam) && Array.isArray(state.perfData.pillars) && state.perfData.pillars.length) {
      bodyHtml = renderPillarBars(state.perfData.pillars);
    } else if (state.perfStatus === 'empty') {
      bodyHtml = `
        <div class="rounded-xl bg-slate-950/60 border border-slate-800/80 px-3.5 py-3 text-xs text-slate-400">
          Sem registros no período <strong class="text-slate-200">${esc(periodText)}</strong>. Selecione outro mês ao lado.
        </div>
      `;
    } else {
      bodyHtml = `
        <div class="rounded-xl bg-slate-950/60 border border-slate-800/80 px-3.5 py-3 text-xs text-slate-400 flex flex-wrap items-center justify-between gap-2">
          <span>Não foi possível carregar os pilares de <strong class="text-slate-200">${esc(periodText)}</strong>.</span>
          <button type="button" id="inicio-perf-retry" class="px-2.5 py-1 rounded-lg bg-sky-600/20 hover:bg-sky-600/35 border border-sky-400/40 text-[11px] font-bold text-sky-200 transition">Tentar novamente</button>
        </div>
      `;
    }

    return `
      <section class="rounded-2xl border border-slate-800 bg-slate-900/95 p-4 sm:p-5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2.5">
          <div class="flex flex-wrap items-center gap-2 min-w-0">
            <span class="text-base leading-none">📊</span>
            <h2 class="text-sm sm:text-base font-extrabold text-white">Atingimento Médio por Pilar</h2>
            <span class="px-2 py-0.5 rounded-lg bg-sky-500/15 border border-sky-400/35 font-mono text-[11px] font-bold text-sky-200">
              ${esc(periodText)}
            </span>
            ${summaryPillHtml}
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <label for="inicio-perf-month" class="sr-only">Selecionar mês</label>
            <select id="inicio-perf-month"
              class="h-8 px-2.5 rounded-xl bg-slate-950 border border-slate-700 hover:border-sky-400/60 focus:border-sky-400 focus:outline-none text-xs font-semibold text-slate-100 transition cursor-pointer">
              ${perfMonths.map(m => `
                <option value="${esc(m.ym)}" ${m.ym === state.perfMonth ? 'selected' : ''}>${esc(m.optionLabel)}</option>
              `).join('')}
            </select>
            <button type="button" data-open="ipc"
              class="h-8 px-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700/90 text-xs font-bold text-sky-300 hover:text-white transition shrink-0">
              Ver IPC →
            </button>
          </div>
        </div>

        ${bodyHtml}
      </section>
    `;
  }

  function renderFull() {
    if (disposed || !container) return;
    const shift = computeTodayShiftInfo();
    container.innerHTML = `
      <div class="space-y-4">
        <div id="inicio-hero-wrap">${renderHeroHtml(shift)}</div>
        <div id="inicio-perf-wrap">${renderMonthlyPerformanceCardHtml()}</div>
        <div id="inicio-bday-wrap">${renderMonthBirthdaysCardHtml()}</div>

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
    drawHeroArc(container, shift);
  }

  function updatePerfOnly() {
    if (disposed || !container) return;
    const perfWrap = container.querySelector('#inicio-perf-wrap');
    if (perfWrap) perfWrap.innerHTML = renderMonthlyPerformanceCardHtml();
  }

  function updateHeroAndBadges() {
    if (disposed || !container) return;
    const shift = computeTodayShiftInfo();
    const heroWrap = container.querySelector('#inicio-hero-wrap');
    if (heroWrap) {
      heroWrap.innerHTML = renderHeroHtml(shift);
      drawHeroArc(container, shift);
    }
    const perfWrap = container.querySelector('#inicio-perf-wrap');
    if (perfWrap) {
      perfWrap.innerHTML = renderMonthlyPerformanceCardHtml();
    }
    const bdayWrap = container.querySelector('#inicio-bday-wrap');
    if (bdayWrap) {
      bdayWrap.innerHTML = renderMonthBirthdaysCardHtml();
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

  function onChange(e) {
    if (e.target && e.target.id === 'inicio-perf-month') {
      const nextYm = e.target.value;
      if (nextYm && nextYm !== state.perfMonth) {
        state.perfMonth = nextYm;
        loadPerformanceForMonth(nextYm, false);
      }
    }
  }

  function onClick(e) {
    if (e.target.closest('#inicio-perf-retry')) {
      loadPerformanceForMonth(state.perfMonth, true);
      return;
    }

    if (e.target.closest('#inicio-weather-toggle')) {
      state.weatherExpanded = !state.weatherExpanded;
      const wrap = container.querySelector('#inicio-weather-wrap');
      if (wrap) wrap.innerHTML = renderMinimalWeatherHtml();
      return;
    }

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
  container.addEventListener('change', onChange);
  container.addEventListener('click', onClick);

  // Render imediato (com fallback de escala e skeleton de posição)
  renderFull();

  // Clima e previsão ao vivo de Santarém-PA (Open-Meteo, cache 20 min)
  loadSantaremWeather().then(weather => {
    if (disposed || !weather) return;
    state.weather = weather;
    const wrap = container.querySelector('#inicio-weather-wrap');
    if (wrap) wrap.innerHTML = renderMinimalWeatherHtml();
  }).catch(() => {});

  // 1. Aniversário do colaborador + Aniversariantes do mês (Google Sheets com cache 12h)
  resolveBirthdayForUser(userName, userEmail).then(bday => {
    if (disposed || !bday) return;
    state.bday = bday;
    updateHeroAndBadges();
  }).catch(() => {});

  loadAllBirthdaysList().then(allBdays => {
    if (disposed) return;
    const curMonth = new Date().getMonth() + 1;
    state.monthBirthdays = (allBdays || [])
      .filter(p => p.month === curMonth)
      .sort((a, b) => a.day - b.day);
    state.monthBirthdaysLoaded = true;
    updateHeroAndBadges();
  }).catch(() => {});

  // 2. Avisos / Massivas + Jornada de Trabalho em tempo real (Firestore)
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

    // Jornada de Trabalho (horários e intervalos oficiais)
    try {
      const unsubJornada = onSnapshot(doc(db, 'jornada_trabalho', 'padrao'), (snap) => {
        if (disposed) return;
        if (snap.exists() && Array.isArray(snap.data()?.rows) && snap.data().rows.length) {
          state.jornadaRows = snap.data().rows;
          updateHeroAndBadges();
        }
      }, () => {});
      unsubs.push(unsubJornada);
    } catch (err) {
      console.warn('Início: não foi possível ouvir jornada de trabalho:', err?.message || err);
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
            if (snap.exists()) {
              const d = snap.data() || {};
              if (Array.isArray(d.schedules) && d.schedules.length) {
                state.specialDocs[spDocKey] = d.schedules;
              } else if (Array.isArray(d.list) && d.list.length) {
                state.specialDocs[spDocKey] = d.list;
              } else if (d.title || Array.isArray(d.helpdeskRows) || Array.isArray(d.teleRows)) {
                state.specialDocs[spDocKey] = [d];
              } else {
                state.specialDocs[spDocKey] = [];
              }
            } else {
              state.specialDocs[spDocKey] = [];
            }
            updateHeroAndBadges();
          }, () => {});
          unsubs.push(unsubSp);
        } catch (err) {
          console.warn('Início: não foi possível ouvir escalas especiais:', err?.message || err);
        }
      }
    }
  }

  // 4. Desempenho Mensal + Posição real na Gameficação / IPC (por mês selecionado no menu suspenso)
  async function loadPerformanceForMonth(ymKey, force = false) {
    const myReq = ++perfReqId;
    const mOpt = perfMonths.find(m => m.ym === ymKey) || perfMonths[0];
    if (!mOpt) return;

    const isCurrentMonth = mOpt.ym === currentYM;
    const rangeKeys = buildDateKeys(mOpt.startISO, mOpt.queryEndISO);

    state.perfStatus = 'loading';
    state.perfData = null;
    updatePerfOnly();

    if (!rangeKeys.length) {
      state.perfStatus = 'empty';
      if (isCurrentMonth) {
        state.rankStatus = 'unavailable';
        updateHeroAndBadges();
      } else {
        updatePerfOnly();
      }
      return;
    }

    const guessedPanel = (loggedStaff?.sectorKey === 'teleoperadores' || userSector === 'teleoperadores')
      ? 'teleoperadores'
      : 'helpdesk';

    const cacheKey = `amz_inicio_perf_v3_${mOpt.ym}_${guessedPanel}_${norm(userEmail || userName || 'anon')}`;
    const ttlMs = isCurrentMonth ? RANK_CACHE_TTL_MS : PERF_CLOSED_CACHE_TTL_MS;
    if (!force) {
      const cached = readCache(cacheKey, ttlMs);
      if (cached && cached.status) {
        if (disposed || myReq !== perfReqId) return;
        state.perfStatus = cached.status;
        state.perfData = cached.data || null;
        if (isCurrentMonth && (cached.status === 'agent' || cached.status === 'team') && cached.data) {
          state.rankStatus = cached.status;
          state.rankData = cached.data;
          updateHeroAndBadges();
        } else {
          if (isCurrentMonth && cached.status === 'empty') {
            state.rankStatus = 'unavailable';
            updateHeroAndBadges();
          } else {
            updatePerfOnly();
          }
        }
        return;
      }
    }

    try {
      const agents = await fetchAgentsBase(force);
      if (disposed || myReq !== perfReqId) return;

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
        state.perfStatus = 'empty';
        if (isCurrentMonth) {
          state.rankStatus = 'unavailable';
          updateHeroAndBadges();
        } else {
          updatePerfOnly();
        }
        return;
      }

      const { tables } = targetPanel === 'helpdesk'
        ? await fetchIpcHelpdeskTables(mOpt.startISO, mOpt.queryEndISO, force)
        : await fetchIpcTeleTables(mOpt.startISO, mOpt.queryEndISO, force);
      if (disposed || myReq !== perfReqId) return;

      const rows = targetPanel === 'helpdesk'
        ? computeIpcHelpdesk(tables, sectorAgents, rangeKeys, 'periodo')
        : computeIpcTele(tables, sectorAgents, rangeKeys, 'periodo');

      if (!rows.length) {
        state.perfStatus = 'empty';
        writeCache(cacheKey, { status: 'empty', data: null });
        if (isCurrentMonth) {
          state.rankStatus = 'unavailable';
          updateHeroAndBadges();
        } else {
          updatePerfOnly();
        }
        return;
      }

      const myIdx = matchedOp
        ? rows.findIndex(r => norm(r.nome) === matchedOp.normNome)
        : -1;

      if (myIdx >= 0) {
        const me = rows[myIdx];
        const hasActivity = targetPanel === 'helpdesk'
          ? ((me.bruto || 0) > 0 || (me.notaC || 0) > 0 || (me.hub || 0) > 0)
          : ((me.tot || 0) > 0 || (me.notaC || 0) > 0 || (me.hub || 0) > 0 || (me.tab || 0) > 0);

        if (!hasActivity) {
          state.perfStatus = 'empty';
          state.perfData = null;
          writeCache(cacheKey, { status: 'empty', data: null });
          if (isCurrentMonth) {
            state.rankStatus = 'unavailable';
            updateHeroAndBadges();
          } else {
            updatePerfOnly();
          }
          return;
        }

        const pos = myIdx + 1;
        let gapText = 'Líder do mês!';
        if (pos > 1) {
          const above = rows[myIdx - 1];
          const diff = Math.max(0.1, (above.ipcFinal || 0) - (me.ipcFinal || 0));
          gapText = `faltam ${fmtPtNum(diff)} p.p. p/ o ${pos - 1}º lugar`;
        }

        const pillars = targetPanel === 'teleoperadores'
          ? [
              { label: 'Recebidas', pct: me.pilares?.rec || 0, raw: `${(me.rec || 0).toLocaleString('pt-BR')} lig.`, meta: `meta ${Math.round(me.metaRec || 0)}` },
              { label: 'Efetuadas', pct: me.pilares?.efe || 0, raw: `${(me.efe || 0).toLocaleString('pt-BR')} lig.`, meta: `meta ${Math.round(me.metaEfe || 0)}` },
              { label: 'TMA (Rec.)', pct: me.pilares?.tma || 0, raw: fmtMinSec(me.tma), meta: 'meta ≤ 05:00' },
              { label: 'Nota (CSAT)', pct: me.pilares?.nota || 0, raw: me.nota > 0 ? `${fmtPtNum(me.nota, 2)} ★` : '—', meta: `${me.notaC || 0} notas` },
              { label: 'Tabulação', pct: me.pilares?.tab || 0, raw: `${(me.tab || 0).toLocaleString('pt-BR')} tab.`, meta: `${fmtPtNum(me.pctTab || 0, 0)}%` },
              { label: 'Hubsoft', pct: me.pilares?.hub || 0, raw: `${(me.hub || 0).toLocaleString('pt-BR')} reg.`, meta: `${fmtPtNum(me.pctHub || 0, 0)}%` }
            ]
          : [
              { label: 'Produtividade', pct: me.pilares?.prod || 0, raw: `${(me.liq || 0).toLocaleString('pt-BR')} chats`, meta: `meta ${Math.round(me.metaVol || 0).toLocaleString('pt-BR')}` },
              { label: 'Qualidade', pct: me.pilares?.qual || 0, raw: me.nota > 0 ? `${fmtPtNum(me.nota, 2)} ★` : '—', meta: `${me.notaC || 0} notas` },
              { label: 'Prontidão (TMR)', pct: me.pilares?.pron || 0, raw: fmtMinSec(me.tmr), meta: 'meta ≤ 02:00' },
              { label: 'Eficiência (TMA)', pct: me.pilares?.efic || 0, raw: fmtMinSec(me.tma), meta: 'meta ≤ 30:00' },
              { label: 'Hubsoft', pct: me.pilares?.hub || 0, raw: `${(me.hub || 0).toLocaleString('pt-BR')} reg.`, meta: `${fmtPtNum(me.pctHub || 0, 0)}%` }
            ];

        const payload = {
          panel: targetPanel,
          sectorLabel: targetPanel === 'teleoperadores' ? 'Teleoperadores' : 'Helpdesk',
          pos,
          total: rows.length,
          ipcFinal: me.ipcFinal || 0,
          patente: getPatente(me.ipcFinal || 0),
          gapText,
          diasCount: me.diasCount || 0,
          nota: me.nota || 0,
          notaC: me.notaC || 0,
          pctAval: me.pctAval || 0,
          pctHub: me.pctHub || 0,
          hub: me.hub || 0,
          liq: me.liq || 0,
          tr: me.tr || 0,
          metaVol: me.metaVol || 0,
          tmr: me.tmr || 0,
          tma: me.tma || 0,
          rec: me.rec || 0,
          efe: me.efe || 0,
          metaRec: me.metaRec || 0,
          metaEfe: me.metaEfe || 0,
          tab: me.tab || 0,
          pctTab: me.pctTab || 0,
          pillars
        };

        state.perfStatus = 'agent';
        state.perfData = payload;
        writeCache(cacheKey, { status: 'agent', data: payload });
        if (isCurrentMonth) {
          state.rankStatus = 'agent';
          state.rankData = payload;
        }
      } else {
        const totalVolume = rows.reduce((acc, r) => acc + (targetPanel === 'teleoperadores' ? (r.tot || 0) : (r.liq || 0)), 0);
        if (totalVolume === 0 && rows.every(r => (r.ipcFinal || 0) <= 0)) {
          state.perfStatus = 'empty';
          state.perfData = null;
          writeCache(cacheKey, { status: 'empty', data: null });
          if (isCurrentMonth) {
            state.rankStatus = 'unavailable';
            updateHeroAndBadges();
          } else {
            updatePerfOnly();
          }
          return;
        }

        const top1 = rows[0];
        const avgIpc = rows.reduce((acc, r) => acc + (r.ipcFinal || 0), 0) / rows.length;
        const onMetaCount = rows.filter(r => (r.ipcFinal || 0) >= IPC_RULES.globalMeta).length;
        const meanP = (k) => rows.reduce((acc, r) => acc + (r.pilares?.[k] || 0), 0) / rows.length;

        let teamPillars = [];
        if (targetPanel === 'teleoperadores') {
          const totRec = rows.reduce((a, r) => a + (r.rec || 0), 0);
          const totEfe = rows.reduce((a, r) => a + (r.efe || 0), 0);
          const totRecM = rows.reduce((a, r) => a + (r.tRecM || 0), 0);
          const totNotaS = rows.reduce((a, r) => a + (r.notaS || 0), 0);
          const totNotaC = rows.reduce((a, r) => a + (r.notaC || 0), 0);
          const totTab = rows.reduce((a, r) => a + (r.tab || 0), 0);
          const totHub = rows.reduce((a, r) => a + (r.hub || 0), 0);
          const teamTma = totRec > 0 ? totRecM / totRec : 0;
          const teamNota = totNotaC > 0 ? totNotaS / totNotaC : 0;
          teamPillars = [
            { label: 'Recebidas', pct: meanP('rec'), raw: `${totRec.toLocaleString('pt-BR')} lig.`, meta: `${rows.length} agentes` },
            { label: 'Efetuadas', pct: meanP('efe'), raw: `${totEfe.toLocaleString('pt-BR')} lig.`, meta: `total ${(totRec + totEfe).toLocaleString('pt-BR')}` },
            { label: 'TMA (Rec.)', pct: meanP('tma'), raw: fmtMinSec(teamTma), meta: 'meta ≤ 05:00' },
            { label: 'Nota (CSAT)', pct: meanP('nota'), raw: teamNota > 0 ? `${fmtPtNum(teamNota, 2)} ★` : '—', meta: `${totNotaC.toLocaleString('pt-BR')} notas` },
            { label: 'Tabulação', pct: meanP('tab'), raw: `${totTab.toLocaleString('pt-BR')} tab.`, meta: 'total setor' },
            { label: 'Hubsoft', pct: meanP('hub'), raw: `${totHub.toLocaleString('pt-BR')} reg.`, meta: 'total setor' }
          ];
        } else {
          const totLiq = rows.reduce((a, r) => a + (r.liq || 0), 0);
          const totBruto = rows.reduce((a, r) => a + (r.bruto || 0), 0);
          const totTmrS = rows.reduce((a, r) => a + (r.tmrS || 0), 0);
          const totTmrC = rows.reduce((a, r) => a + (r.tmrC || 0), 0);
          const totTmaS = rows.reduce((a, r) => a + (r.tmaS || 0), 0);
          const totTmaC = rows.reduce((a, r) => a + (r.tmaC || 0), 0);
          const totNotaS = rows.reduce((a, r) => a + (r.notaS || 0), 0);
          const totNotaC = rows.reduce((a, r) => a + (r.notaC || 0), 0);
          const totHub = rows.reduce((a, r) => a + (r.hub || 0), 0);
          const teamTmr = totTmrC > 0 ? totTmrS / totTmrC : 0;
          const teamTma = totTmaC > 0 ? totTmaS / totTmaC : 0;
          const teamNota = totNotaC > 0 ? totNotaS / totNotaC : 0;
          teamPillars = [
            { label: 'Produtividade', pct: meanP('prod'), raw: `${totLiq.toLocaleString('pt-BR')} chats`, meta: `bruto ${totBruto.toLocaleString('pt-BR')}` },
            { label: 'Qualidade', pct: meanP('qual'), raw: teamNota > 0 ? `${fmtPtNum(teamNota, 2)} ★` : '—', meta: `${totNotaC.toLocaleString('pt-BR')} notas` },
            { label: 'Prontidão (TMR)', pct: meanP('pron'), raw: fmtMinSec(teamTmr), meta: 'meta ≤ 02:00' },
            { label: 'Eficiência (TMA)', pct: meanP('efic'), raw: fmtMinSec(teamTma), meta: 'meta ≤ 30:00' },
            { label: 'Hubsoft', pct: meanP('hub'), raw: `${totHub.toLocaleString('pt-BR')} reg.`, meta: totLiq > 0 ? `${Math.round((totHub / totLiq) * 100)}% chats` : 'total setor' }
          ];
        }

        const payload = {
          panel: targetPanel,
          sectorLabel: targetPanel === 'teleoperadores' ? 'Teleoperadores' : 'Helpdesk',
          top1Name: formatFirstLastName(top1.nome),
          top1Ipc: top1.ipcFinal || 0,
          top1Patente: getPatente(top1.ipcFinal || 0),
          avgIpc,
          onMetaCount,
          totalAgents: rows.length,
          totalVolume,
          pillars: teamPillars
        };

        state.perfStatus = 'team';
        state.perfData = payload;
        writeCache(cacheKey, { status: 'team', data: payload });
        if (isCurrentMonth) {
          state.rankStatus = 'team';
          state.rankData = payload;
        }
      }

      if (!disposed && myReq === perfReqId) {
        if (isCurrentMonth) updateHeroAndBadges();
        else updatePerfOnly();
      }
    } catch (err) {
      if (disposed || myReq !== perfReqId) return;
      console.warn('Início: desempenho mensal indisponível no momento:', err?.message || err);
      state.perfStatus = 'unavailable';
      state.perfData = null;
      if (isCurrentMonth) {
        state.rankStatus = 'unavailable';
        updateHeroAndBadges();
      } else {
        updatePerfOnly();
      }
    }
  }

  loadPerformanceForMonth(state.perfMonth, false);

  unsubs.push(subscribeStaffChanges((changedSector) => {
    if (disposed) return;
    loggedStaff = findLoggedInStaff(userName, userEmail);
    if (loggedStaff && loggedStaff.sectorKey === changedSector) {
      state.schedGrid = applyFixedStaffDefaults(state.schedGrid || {}, changedSector, monthCfg);
    }
    updateHeroAndBadges();
  }));

  // Atualiza arco de progresso do turno + contagem regressiva a cada 60s
  clockTimer = setInterval(() => {
    if (disposed) return;
    updateHeroAndBadges();
  }, 60000);

  activeStopper = () => {
    disposed = true;
    perfReqId += 1;
    if (clockTimer) {
      clearInterval(clockTimer);
      clockTimer = null;
    }
    while (unsubs.length) {
      const fn = unsubs.pop();
      try { if (typeof fn === 'function') fn(); } catch (_) { /* noop */ }
    }
    container.removeEventListener('input', onInput);
    container.removeEventListener('change', onChange);
    container.removeEventListener('click', onClick);
  };
}
