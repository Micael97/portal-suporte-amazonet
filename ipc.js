import {
  esc,
  toISO,
  dayBR,
  addDaysISO,
  buildDateKeys,
  validateDateRange,
  fmtHMS,
  fmtPct
} from './shared/utils.js';
import {
  fetchAgentsBase,
  matchesLeader,
  matchesSector,
  matchLoggedOperator,
  renderLastDatesBar
} from './shared/sheets-api.js';
import { ensureChartJS, ipcBarLabelsPlugin, destroyCharts } from './shared/chart-utils.js';
import {
  IPC_RULES as RULES,
  fetchIpcHelpdeskTables,
  fetchIpcTeleTables,
  computeIpcHelpdesk,
  computeIpcTele
} from './shared/ipc-engine.js';

const LEADERS = ['TODAS', 'MICAEL', 'LEONARDO', 'WILL', 'LUCAS GABRIEL'];
const TEAMS = [
  { id: 'TODAS', label: 'Todas as Equipes' },
  { id: 'MICAEL', label: 'Equipe Micael / Equipe 2' },
  { id: 'LEONARDO', label: 'Equipe Leonardo / Equipe 1' }
];

let activeStopper = null;

export function stopIpc() {
  if (typeof activeStopper === 'function') {
    activeStopper();
    activeStopper = null;
  }
}

export function initIpc({ container, isLeader = false, userName = '', userEmail = '' }) {
  stopIpc();
  if (!container) return;

  const todayISO = toISO(new Date());
  const yesterdayISO = addDaysISO(todayISO, -1);

  const state = {
    panel: 'helpdesk',
    startISO: addDaysISO(yesterdayISO, -6),
    endISO: yesterdayISO,
    lideranca: 'TODAS',
    equipe: 'TODAS',
    dayMode: 'uteis',
    autoDetectedSector: false
  };

  let agentsBase = [];
  let charts = [];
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
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
        <div class="flex flex-wrap items-end justify-between gap-2 border-b border-slate-800">
          <div id="ipc-panel-tabs" class="flex items-center gap-1 overflow-x-auto overflow-y-hidden whitespace-nowrap amz-no-scrollbar max-w-full">
            <button type="button" data-panel="helpdesk" class="ipc-tab-btn px-3.5 py-2 text-xs transition border-b-2 border-sky-400 text-white font-semibold shrink-0">IPC Helpdesk</button>
            <button type="button" data-panel="teleoperador" class="ipc-tab-btn px-3.5 py-2 text-xs transition border-b-2 border-transparent text-slate-400 hover:text-slate-200 font-medium shrink-0">IPC Teleoperadores</button>
          </div>

          <div class="flex flex-wrap items-center gap-2 pb-2">
            <span class="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[10px] font-bold uppercase ${isLeader ? 'text-sky-300' : 'text-emerald-300'}">
              ${isLeader ? 'Visão Liderança (Equipe Completa)' : `Visão Individual (${esc(userName || userEmail)})`}
            </span>
            <button id="ipc-rules-btn" type="button" class="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[11px] font-semibold text-slate-300 transition">Regras do Cálculo</button>
            <button id="ipc-refresh" type="button" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">Atualizar</button>
          </div>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-3 ${isLeader ? 'lg:grid-cols-6' : 'lg:grid-cols-3'} gap-2.5 items-end">
          <div>
            <label for="ipc-start" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Data Inicial</label>
            <input id="ipc-start" type="date" value="${state.startISO}" class="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100" />
          </div>
          <div>
            <label for="ipc-end" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Data Final</label>
            <input id="ipc-end" type="date" value="${state.endISO}" class="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100" />
          </div>
          ${isLeader ? `
            <div>
              <label for="ipc-lider" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Liderança</label>
              <select id="ipc-lider" class="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100">
                ${LEADERS.map(l => `<option value="${l}">${esc(l)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label for="ipc-equipe" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Equipe</label>
              <select id="ipc-equipe" class="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100">
                ${TEAMS.map(t => `<option value="${t.id}">${esc(t.label)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label for="ipc-daymode" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Base de Dias (Meta)</label>
              <select id="ipc-daymode" class="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100">
                <option value="uteis" selected>Todos os Dias (Seg–Dom)</option>
                <option value="ativos">Dias Ativos do Agente</option>
              </select>
            </div>
          ` : ''}
          <div>
            <button id="ipc-apply" type="button" class="w-full px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white transition">Aplicar</button>
          </div>
        </div>

        <div id="ipc-last-dates"></div>
        <div id="ipc-rules-box" class="hidden rounded-lg bg-slate-950 border border-slate-800 p-3 text-[11px] text-slate-300 space-y-1">
          <p class="font-bold text-white">Critérios oficiais aplicados no IPC:</p>
          <p><strong class="text-cyan-300">Helpdesk (5 pilares × 20% • Seg–Dom):</strong> Produtividade (48/dia), Qualidade (CSAT 4,5), Prontidão (TMR ≤ 00:02:00), Eficiência (TMA ≤ 00:30:00) e Hubsoft (100%). Penalidade Pro-Rata sobre 20% quando Qtd Notas &lt; 50% da Meta de Chats.</p>
          <p><strong class="text-orange-300">Teleoperadores (6 pilares × 16,67% • Seg–Sáb):</strong> Recebidas (8,3/dia), Efetuadas (25/dia), TMA Recebidas padrão PABX (≤ 00:05:00), Nota (4,5), Tabulação (100%) e Hubsoft (100%). Penalidade Pro-Rata sobre 16,67% quando % Avaliação &lt; 50%.</p>
          <p><strong class="text-amber-300">Meta Global:</strong> <strong>≥ 80,0%</strong>.</p>
        </div>
      </div>

      <div id="ipc-body" class="space-y-4"></div>
    </div>
  `;

  const bodyEl = container.querySelector('#ipc-body');
  const lastDatesEl = container.querySelector('#ipc-last-dates');
  const rulesBox = container.querySelector('#ipc-rules-box');
  const inpStart = container.querySelector('#ipc-start');
  const inpEnd = container.querySelector('#ipc-end');
  const selLider = container.querySelector('#ipc-lider');
  const selEquipe = container.querySelector('#ipc-equipe');
  const selDayMode = container.querySelector('#ipc-daymode');

  const statusBadge = (st) => st === 'META'
    ? '<span class="px-2 py-0.5 rounded bg-emerald-950/70 border border-emerald-700/80 text-emerald-300 text-[10px] font-bold">Meta Atingida</span>'
    : '<span class="px-2 py-0.5 rounded bg-amber-950/70 border border-amber-700/80 text-amber-300 text-[10px] font-bold">Alerta ⚠</span>';

  const ipcColor = (v) => v >= 80 ? '#22c55e' : v >= 65 ? '#f59e0b' : '#ef4444';

  async function renderDashboard(rows, panelType, myReq, periodStart, periodEnd) {
    const Chart = await ensureChartJS();
    if (disposed || myReq !== requestId) return;
    clearCharts();

    if (!rows.length) {
      bodyEl.innerHTML = `
        <div class="rounded-xl border border-amber-800/80 bg-amber-950/30 p-6 text-center text-xs text-amber-200 space-y-1">
          <p class="font-bold">Nenhum colaborador encontrado para este filtro.</p>
          ${!isLeader ? `<p class="text-slate-300">Verifique se o seu nome no cadastro do portal (<strong>${esc(userName || userEmail)}</strong>) corresponde ao nome registrado na aba <strong>AGENTES BASE</strong> para a função selecionada.</p>` : ''}
        </div>`;
      return;
    }

    const isHd = panelType === 'helpdesk';
    const avgIpc = rows.reduce((a, b) => a + b.ipcFinal, 0) / rows.length;
    const onTarget = rows.filter(r => r.ipcFinal >= RULES.globalMeta).length;
    const alertCnt = rows.length - onTarget;
    const topAgent = rows[0];

    const kpiHtml = isLeader
      ? `
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
            <p class="text-[10px] font-bold uppercase text-slate-400">IPC Médio da Equipe</p>
            <p class="text-xl font-extrabold ${avgIpc >= 80 ? 'text-emerald-300' : 'text-amber-300'} mt-1">${fmtPct(avgIpc)}</p>
            <p class="text-[10px] text-slate-400">Meta Global: ${fmtPct(RULES.globalMeta)}</p>
          </div>
          <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
            <p class="text-[10px] font-bold uppercase text-slate-400">Na Meta (≥ 80%)</p>
            <p class="text-xl font-extrabold text-emerald-300 mt-1">${onTarget} / ${rows.length}</p>
            <p class="text-[10px] text-slate-400">${((onTarget / rows.length) * 100).toFixed(0)}% da equipe</p>
          </div>
          <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
            <p class="text-[10px] font-bold uppercase text-slate-400">Em Alerta (&lt; 80%)</p>
            <p class="text-xl font-extrabold text-amber-300 mt-1">${alertCnt}</p>
            <p class="text-[10px] text-slate-400">Acompanhamento prioritário</p>
          </div>
          <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
            <p class="text-[10px] font-bold uppercase text-slate-400">Destaque no Período</p>
            <p class="text-sm font-extrabold text-cyan-300 mt-1 truncate">${esc(topAgent.nome)}</p>
            <p class="text-[10px] text-slate-400">IPC Final: ${fmtPct(topAgent.ipcFinal)}</p>
          </div>
        </div>`
      : `
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
            <p class="text-[10px] font-bold uppercase text-slate-400">Meu IPC Final</p>
            <p class="text-xl font-extrabold ${topAgent.ipcFinal >= 80 ? 'text-emerald-300' : 'text-amber-300'} mt-1">${fmtPct(topAgent.ipcFinal)}</p>
            <p class="text-[10px] text-slate-400">Meta Global: ${fmtPct(RULES.globalMeta)}</p>
          </div>
          <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
            <p class="text-[10px] font-bold uppercase text-slate-400">IPC Bruto</p>
            <p class="text-xl font-extrabold text-white mt-1">${fmtPct(topAgent.ipcBruto)}</p>
            <p class="text-[10px] text-slate-400">Soma ponderada dos pilares</p>
          </div>
          <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
            <p class="text-[10px] font-bold uppercase text-slate-400">Penalidade Pro-Rata</p>
            <p class="text-xl font-extrabold ${topAgent.penalidade > 0 ? 'text-rose-300' : 'text-emerald-300'} mt-1">-${fmtPct(topAgent.penalidade)}</p>
            <p class="text-[10px] text-slate-400">Amostragem CSAT: ${fmtPct(topAgent.pctAval)}</p>
          </div>
          <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
            <p class="text-[10px] font-bold uppercase text-slate-400">Status</p>
            <div class="mt-2">${statusBadge(topAgent.status)}</div>
            <p class="text-[10px] text-slate-400 mt-1">Dias ativos: ${topAgent.diasCount}</p>
          </div>
        </div>`;

    const pillarLabels = isHd
      ? ['Produtividade', 'Qualidade (CSAT)', 'Prontidão (TMR)', 'Eficiência (TMA)', 'Hubsoft']
      : ['Recebidas', 'Efetuadas', 'TMA (Rec.)', 'Nota (CSAT)', 'Tabulação', 'Hubsoft'];

    const pillarKeys = isHd
      ? ['prod', 'qual', 'pron', 'efic', 'hub']
      : ['rec', 'efe', 'tma', 'nota', 'tab', 'hub'];

    const pillarMeans = pillarKeys.map(k => rows.reduce((a, r) => a + r.pilares[k], 0) / rows.length);

    const tableHtml = isHd
      ? `
        <table class="w-full text-left border-collapse text-xs">
          <thead>
            <tr class="bg-slate-800/80 text-slate-300 text-[10px] uppercase">
              ${isLeader ? '<th class="py-2.5 px-2 text-center">#</th>' : ''}
              <th class="py-2.5 px-3">Agente</th>
              <th class="py-2.5 px-2">Liderança</th>
              <th class="py-2.5 px-2 text-right">Líquido (Meta)</th>
              <th class="py-2.5 px-2 text-right">Transf.</th>
              <th class="py-2.5 px-2 text-center">TMR</th>
              <th class="py-2.5 px-2 text-center">TMA</th>
              <th class="py-2.5 px-2 text-center">Nota (% Aval)</th>
              <th class="py-2.5 px-2 text-center">Hubsoft</th>
              <th class="py-2.5 px-2 text-right">Bruto</th>
              <th class="py-2.5 px-2 text-right">Penal.</th>
              <th class="py-2.5 px-2 text-right">IPC Final</th>
              <th class="py-2.5 px-3 text-center">Status</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/80">
            ${rows.map((r, idx) => `
              <tr class="hover:bg-slate-800/40">
                ${isLeader ? `<td class="py-2 px-2 text-center font-bold text-slate-400">${idx + 1}º</td>` : ''}
                <td class="py-2 px-3 font-semibold text-white whitespace-nowrap">${esc(r.nome)}</td>
                <td class="py-2 px-2 text-slate-400 whitespace-nowrap">${esc(r.lider)}</td>
                <td class="py-2 px-2 text-right text-cyan-300 font-bold">${r.liq} <span class="text-[10px] text-slate-500">(${Math.round(r.metaVol)})</span></td>
                <td class="py-2 px-2 text-right text-amber-300">${r.tr}</td>
                <td class="py-2 px-2 text-center text-slate-300">${fmtHMS(r.tmr)}</td>
                <td class="py-2 px-2 text-center text-blue-300">${fmtHMS(r.tma)}</td>
                <td class="py-2 px-2 text-center text-emerald-300">${r.notaC ? `${r.nota.toFixed(2)} (${r.pctAval.toFixed(0)}%)` : '—'}</td>
                <td class="py-2 px-2 text-center text-sky-300">${r.hub} (${r.pctHub.toFixed(0)}%)</td>
                <td class="py-2 px-2 text-right text-slate-300">${fmtPct(r.ipcBruto)}</td>
                <td class="py-2 px-2 text-right ${r.penalidade > 0 ? 'text-rose-300' : 'text-slate-500'}">-${fmtPct(r.penalidade)}</td>
                <td class="py-2 px-2 text-right font-extrabold ${r.ipcFinal >= 80 ? 'text-emerald-300' : 'text-amber-300'}">${fmtPct(r.ipcFinal)}</td>
                <td class="py-2 px-3 text-center whitespace-nowrap">${statusBadge(r.status)}</td>
              </tr>`).join('')}
          </tbody>
        </table>`
      : `
        <table class="w-full text-left border-collapse text-xs">
          <thead>
            <tr class="bg-slate-800/80 text-slate-300 text-[10px] uppercase">
              ${isLeader ? '<th class="py-2.5 px-2 text-center">#</th>' : ''}
              <th class="py-2.5 px-3">Teleoperador</th>
              <th class="py-2.5 px-2">Liderança</th>
              <th class="py-2.5 px-2 text-right">Rec. (Meta)</th>
              <th class="py-2.5 px-2 text-right">Efe. (Meta)</th>
              <th class="py-2.5 px-2 text-center">TMA (Rec.)</th>
              <th class="py-2.5 px-2 text-center">Nota (% Aval)</th>
              <th class="py-2.5 px-2 text-center">Tabul.</th>
              <th class="py-2.5 px-2 text-center">Hubsoft</th>
              <th class="py-2.5 px-2 text-right">Bruto</th>
              <th class="py-2.5 px-2 text-right">Penal.</th>
              <th class="py-2.5 px-2 text-right">IPC Final</th>
              <th class="py-2.5 px-3 text-center">Status</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/80">
            ${rows.map((r, idx) => `
              <tr class="hover:bg-slate-800/40">
                ${isLeader ? `<td class="py-2 px-2 text-center font-bold text-slate-400">${idx + 1}º</td>` : ''}
                <td class="py-2 px-3 font-semibold text-white whitespace-nowrap">${esc(r.nome)}</td>
                <td class="py-2 px-2 text-slate-400 whitespace-nowrap">${esc(r.lider)}</td>
                <td class="py-2 px-2 text-right text-orange-300 font-bold">${r.rec} <span class="text-[10px] text-slate-500">(${r.metaRec.toFixed(0)})</span></td>
                <td class="py-2 px-2 text-right text-blue-300 font-bold">${r.efe} <span class="text-[10px] text-slate-500">(${r.metaEfe.toFixed(0)})</span></td>
                <td class="py-2 px-2 text-center text-rose-300">${fmtHMS(r.tma)}</td>
                <td class="py-2 px-2 text-center text-emerald-300">${r.notaC ? `${r.nota.toFixed(2)} (${r.pctAval.toFixed(0)}%)` : '—'}</td>
                <td class="py-2 px-2 text-center text-amber-300">${r.tab} (${r.pctTab.toFixed(0)}%)</td>
                <td class="py-2 px-2 text-center text-sky-300">${r.hub} (${r.pctHub.toFixed(0)}%)</td>
                <td class="py-2 px-2 text-right text-slate-300">${fmtPct(r.ipcBruto)}</td>
                <td class="py-2 px-2 text-right ${r.penalidade > 0 ? 'text-rose-300' : 'text-slate-500'}">-${fmtPct(r.penalidade)}</td>
                <td class="py-2 px-2 text-right font-extrabold ${r.ipcFinal >= 80 ? 'text-emerald-300' : 'text-amber-300'}">${fmtPct(r.ipcFinal)}</td>
                <td class="py-2 px-3 text-center whitespace-nowrap">${statusBadge(r.status)}</td>
              </tr>`).join('')}
          </tbody>
        </table>`;

    bodyEl.innerHTML = `
      ${kpiHtml}
      <div class="grid grid-cols-1 ${isLeader ? 'lg:grid-cols-2' : ''} gap-4">
        ${isLeader ? `
          <div class="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <h3 class="text-xs font-extrabold uppercase text-white mb-1">Ranking IPC Final por Colaborador</h3>
            <p class="text-[11px] text-slate-400 mb-2">Verde ≥ 80% • Âmbar 65%–79% • Vermelho &lt; 65%</p>
            <div class="relative h-72"><canvas id="ipc-ch-rank"></canvas></div>
          </div>` : ''}
        <div class="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <h3 class="text-xs font-extrabold uppercase text-white mb-1">${isLeader ? 'Atingimento Médio por Pilar (Equipe)' : 'Meu Desempenho por Pilar (%)'}</h3>
          <p class="text-[11px] text-slate-400 mb-2">Período: ${dayBR(periodStart)} a ${dayBR(periodEnd)}</p>
          <div class="relative h-72"><canvas id="ipc-ch-pillars"></canvas></div>
        </div>
      </div>
      <div class="rounded-xl border border-slate-800 bg-slate-900 overflow-x-auto">${tableHtml}</div>
    `;

    if (isLeader) {
      charts.push(new Chart(container.querySelector('#ipc-ch-rank'), {
        type: 'bar',
        plugins: [ipcBarLabelsPlugin],
        data: {
          labels: rows.map(r => r.nome),
          datasets: [{
            data: rows.map(r => +r.ipcFinal.toFixed(1)),
            backgroundColor: rows.map(r => ipcColor(r.ipcFinal)),
            borderRadius: 4,
            maxBarThickness: 22
          }]
        },
        options: {
          indexAxis: 'y', responsive: true, maintainAspectRatio: false,
          layout: { padding: { right: 48 } },
          plugins: { legend: { display: false }, datalabels: { display: false }, ipcBarLabels: { enabled: true } },
          scales: {
            x: { min: 0, max: 105, grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 }, callback: v => `${v}%` } },
            y: { grid: { display: false }, ticks: { color: '#e2e8f0', font: { size: 10 } } }
          }
        }
      }));
    }

    charts.push(new Chart(container.querySelector('#ipc-ch-pillars'), {
      type: 'bar',
      plugins: [ipcBarLabelsPlugin],
      data: {
        labels: pillarLabels,
        datasets: [{
          data: pillarMeans.map(v => +v.toFixed(1)),
          backgroundColor: pillarMeans.map(v => ipcColor(v)),
          borderRadius: 6,
          maxBarThickness: 42
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        layout: { padding: { top: 22 } },
        plugins: { legend: { display: false }, datalabels: { display: false }, ipcBarLabels: { enabled: true } },
        scales: {
          x: { grid: { display: false }, ticks: { color: '#e2e8f0', font: { size: 11 } } },
          y: { min: 0, max: 110, grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 }, callback: v => `${v}%` } }
        }
      }
    }));
  }

  async function load(force = false) {
    const myReq = ++requestId;
    const startISO = inpStart.value;
    const endISO = inpEnd.value;
    const dateErr = validateDateRange(startISO, endISO);
    if (dateErr) {
      clearCharts();
      bodyEl.innerHTML = `<div class="rounded-xl border border-amber-700 bg-amber-950/40 p-5 text-xs text-amber-200">${esc(dateErr)}</div>`;
      return;
    }

    state.startISO = startISO;
    state.endISO = endISO;
    if (selLider) state.lideranca = selLider.value;
    if (selEquipe) state.equipe = selEquipe.value;
    state.dayMode = selDayMode ? selDayMode.value : 'uteis';

    clearCharts();
    bodyEl.innerHTML = `<div class="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-xs text-slate-400">Calculando IPC (${dayBR(startISO)} a ${dayBR(endISO)})...</div>`;

    try {
      if (!agentsBase.length || force) agentsBase = await fetchAgentsBase(force);
      if (disposed || myReq !== requestId) return;

      if (!isLeader && !state.autoDetectedSector) {
        const [self] = matchLoggedOperator(agentsBase, userName, userEmail);
        if (self && matchesSector(self.normFuncao || self.funcao, 'teleoperadores')) state.panel = 'teleoperador';
        state.autoDetectedSector = true;
      }

      const targetPanel = state.panel;

      if (selDayMode && selDayMode.options?.[0]) {
        selDayMode.options[0].textContent = targetPanel === 'helpdesk'
          ? 'Todos os Dias (Seg–Dom)'
          : 'Dias Úteis (Seg–Sáb)';
      }

      container.querySelectorAll('.ipc-tab-btn').forEach(b => {
        const act = b.dataset.panel === targetPanel;
        b.className = act
          ? 'ipc-tab-btn px-3.5 py-2 text-xs transition border-b-2 border-sky-400 text-white font-semibold shrink-0'
          : 'ipc-tab-btn px-3.5 py-2 text-xs transition border-b-2 border-transparent text-slate-400 hover:text-slate-200 font-medium shrink-0';
      });

      const sectorKey = targetPanel === 'helpdesk' ? 'helpdesk' : 'teleoperadores';
      const effLeader = state.equipe !== 'TODAS' ? state.equipe : state.lideranca;

      let targetAgents = agentsBase.filter(a => matchesSector(a.normFuncao || a.funcao, sectorKey));
      if (isLeader) {
        targetAgents = targetAgents.filter(a => matchesLeader(a.normLider, effLeader));
      } else {
        targetAgents = matchLoggedOperator(targetAgents, userName, userEmail);
      }

      const rangeKeys = buildDateKeys(startISO, endISO);

      if (targetPanel === 'helpdesk') {
        const { tables, lastDates } = await fetchIpcHelpdeskTables(startISO, endISO, force);
        if (disposed || myReq !== requestId) return;
        lastDatesEl.innerHTML = renderLastDatesBar(lastDates, endISO);
        const rows = computeIpcHelpdesk(tables, targetAgents, rangeKeys, state.dayMode);
        await renderDashboard(rows, targetPanel, myReq, startISO, endISO);
      } else {
        const { tables, lastDates } = await fetchIpcTeleTables(startISO, endISO, force);
        if (disposed || myReq !== requestId) return;
        lastDatesEl.innerHTML = renderLastDatesBar(lastDates, endISO);
        const rows = computeIpcTele(tables, targetAgents, rangeKeys, state.dayMode);
        await renderDashboard(rows, targetPanel, myReq, startISO, endISO);
      }
    } catch (err) {
      if (disposed || myReq !== requestId) return;
      clearCharts();
      bodyEl.innerHTML = `<div class="rounded-xl border border-rose-800 bg-rose-950/40 p-5 text-xs text-rose-200"><strong>Erro ao carregar IPC:</strong> ${esc(err.message)}</div>`;
    }
  }

  container.querySelector('#ipc-panel-tabs').addEventListener('click', e => {
    const b = e.target.closest('.ipc-tab-btn');
    if (b && b.dataset.panel !== state.panel) { state.panel = b.dataset.panel; load(false); }
  });
  container.querySelector('#ipc-apply').addEventListener('click', () => load(false));
  container.querySelector('#ipc-refresh').addEventListener('click', () => load(true));
  container.querySelector('#ipc-rules-btn').addEventListener('click', () => rulesBox.classList.toggle('hidden'));
  if (selLider) {
    selLider.addEventListener('change', () => {
      if (selLider.value !== 'TODAS' && selEquipe) selEquipe.value = 'TODAS';
      load(false);
    });
  }
  if (selEquipe) {
    selEquipe.addEventListener('change', () => {
      if (selEquipe.value !== 'TODAS' && selLider) selLider.value = 'TODAS';
      load(false);
    });
  }
  if (selDayMode) selDayMode.addEventListener('change', () => load(false));

  load(false);
}
