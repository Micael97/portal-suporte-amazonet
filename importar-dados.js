// Central de Importação BI (.xlsx / .csv -> Firebase) — Exclusivo Liderança
import { esc, norm, dayBR, showPortalToast } from './shared/utils.js';
import { ensureXLSX } from './shared/escala-io.js';
import { logLeaderAction } from './shared/audit-log.js';
import { clearSheetsMemoryCache, fetchAgentsBase } from './shared/sheets-api.js';
import {
  BI_BLOCKS,
  getBiConfig,
  getBiManifest,
  getBiMonthDoc,
  loadBiTicketsPartial,
  parseWorkbookToBiPayload,
  publishBiPayloadToFirestore,
  deleteBiMonthOrBlock,
  saveBiConfigDirect,
  normalizeBiImageUrl,
  restoreExcludedRowInPayload,
  restoreRemovedAgentInPayload,
  excelSerialToDate
} from './shared/bi-firebase.js';

const MONTH_NAMES_PT = {
  '01': 'Jan', '02': 'Fev', '03': 'Mar', '04': 'Abr', '05': 'Mai', '06': 'Jun',
  '07': 'Jul', '08': 'Ago', '09': 'Set', '10': 'Out', '11': 'Nov', '12': 'Dez'
};

function fmtYM(ym) {
  const [y, m] = String(ym || '').split('-');
  return `${MONTH_NAMES_PT[m] || m}/${y || ''}`;
}

function fmtIsoBR(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function colIndexToLetter(idx) {
  let n = Number(idx);
  if (!Number.isInteger(n) || n < 0) return '?';
  let out = '';
  while (n >= 0) {
    out = String.fromCharCode((n % 26) + 65) + out;
    n = Math.floor(n / 26) - 1;
  }
  return out;
}

function formatRawCellForInspect(val) {
  if (val === null || val === undefined) return { text: '(vazio)', sub: '', isEmpty: true };
  const s = String(val).trim();
  if (!s) return { text: '(vazio)', sub: '', isEmpty: true };

  const num = typeof val === 'number'
    ? val
    : (/^\d{5}(?:\.\d+)?$/.test(s) ? parseFloat(s) : NaN);
  if (Number.isFinite(num) && num >= 40000 && num <= 65000) {
    const dt = excelSerialToDate(num);
    if (dt) {
      const dd = String(dt.getDate()).padStart(2, '0');
      const mm = String(dt.getMonth() + 1).padStart(2, '0');
      const yyyy = dt.getFullYear();
      const hasTime = (num % 1) > 0.00001;
      const timeStr = hasTime
        ? ` ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}:${String(dt.getSeconds()).padStart(2, '0')}`
        : '';
      return { text: `${dd}/${mm}/${yyyy}${timeStr}`, sub: `serial: ${s}`, isEmpty: false };
    }
  }
  return { text: s, sub: '', isEmpty: false };
}

function getColRoleLabel(colIdx, colMap) {
  if (!colMap || typeof colMap !== 'object') return '';
  const labels = {
    iDate: 'Data',
    iAg: 'Agente',
    iOp: 'Operador',
    iNome: 'Nome',
    iAlias: 'Alias',
    iLid: 'Líder',
    iLider: 'Líder',
    iFuncao: 'Setor',
    iScore: 'Nota',
    iQty: 'Qtd',
    iTab: 'Tabulação',
    iStatus: 'Status',
    iTipo: 'Tipo',
    iMotivo: 'Motivo',
    iCidade: 'Cidade',
    iProtocolo: 'Protocolo',
    iId: 'ID',
    iDur: 'Duração',
    iTma: 'TMA',
    iTme: 'TME',
    iTmo: 'TMO'
  };
  const found = [];
  Object.entries(colMap).forEach(([k, v]) => {
    if (v === colIdx && labels[k] && !found.includes(labels[k])) found.push(labels[k]);
  });
  return found.join(' / ');
}

function clearReportCaches() {
  clearSheetsMemoryCache();
  try {
    const prefixes = ['amz_relatorio_', 'amz_rel_lid_', 'amz_gamef_', 'amz_ipc_', 'amz_inicio_perf_'];
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && prefixes.some(p => k.startsWith(p))) {
        localStorage.removeItem(k);
      }
    }
  } catch { /* noop */ }
}

let activeStopper = null;

export function stopImportarDados() {
  if (typeof activeStopper === 'function') {
    activeStopper();
    activeStopper = null;
  }
}

export function initImportarDados({ db, container, isLeader, userUid, userRole, userName, userEmail }) {
  stopImportarDados();
  if (!container) return;

  if (!isLeader) {
    container.innerHTML = `<div class="rounded-xl border border-rose-800 bg-rose-950/40 p-5 text-xs text-rose-200">Acesso restrito à Liderança.</div>`;
    return;
  }

  let disposed = false;
  let pendingPayload = null;
  let selectedFilesMeta = [];
  let busy = false;
  let currentManifest = null;
  let currentConfig = null;

  activeStopper = () => {
    disposed = true;
    pendingPayload = null;
  };

  container.innerHTML = `
    <div class="space-y-4">
      <!-- Abas Principais (Estilo Minimalista) -->
      <div id="imp-main-tabs" role="tablist" class="flex items-center gap-6 border-b border-slate-800 px-1 overflow-x-auto">
        <button type="button" role="tab" data-imp-tab="importar" aria-selected="true"
          class="imp-main-tab-btn whitespace-nowrap pb-2.5 pt-1 text-xs sm:text-sm font-bold border-b-2 border-sky-400 text-sky-300 transition flex items-center gap-2">
          <span>Central de Importação (.xlsx / .csv)</span>
          <span id="imp-tab-months-cnt" class="px-1.5 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/30 text-[10px] font-bold text-sky-300">0</span>
        </button>
        <button type="button" role="tab" data-imp-tab="agentes" aria-selected="false"
          class="imp-main-tab-btn whitespace-nowrap pb-2.5 pt-1 text-xs sm:text-sm font-semibold border-b-2 border-transparent text-slate-400 hover:text-slate-200 transition flex items-center gap-2">
          <span>Gerenciar Base de Agentes (BI)</span>
          <span id="imp-tab-agentes-cnt" class="px-1.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-300">0</span>
        </button>
      </div>

      <!-- ABA 1: Importar Dados, Prévia e Meses Ativos -->
      <div id="imp-panel-importar" class="space-y-4">
      <!-- Cabeçalho -->
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div class="flex items-center gap-2">
              <span class="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-sky-500/15 text-sky-300 border border-sky-500/30">BI Firebase</span>
              <h2 class="text-sm sm:text-base font-extrabold text-white tracking-tight">Central de Importação de Dados (.xlsx / .csv)</h2>
            </div>
            <p class="text-xs text-slate-400 mt-1">
              Suba o <strong class="text-slate-200">Relatório Oficial (.xlsx)</strong> ou arquivos individuais de cada sistema. O portal limpa, mapeia agentes, separa <strong class="text-violet-300">Humano × BOT</strong> e salva direto no Firebase para carregamento instantâneo em todos os gráficos.
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button id="imp-open-export-btn" type="button" class="px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-xs font-bold text-emerald-200 transition">
              ⬇ Exportar Dados (.xlsx)
            </button>
            <button id="imp-refresh-btn" type="button" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
              Atualizar Status
            </button>
          </div>
        </div>

        <div id="imp-top-stats" class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1"></div>
      </div>

      <!-- Área de Upload -->
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate-200">1. Selecionar Arquivos (.xlsx, .xls ou .csv)</h3>
          <div class="flex items-center gap-2">
            <label for="imp-force-type" class="text-[11px] text-slate-400">Tipo do arquivo:</label>
            <select id="imp-force-type" class="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100">
              <option value="auto">Detecção Automática (Recomendado)</option>
              <option value="chat">CHAT (Atendimentos)</option>
              <option value="chatNota">CHAT NOTA (Avaliações + BOT)</option>
              <option value="hubsoft">HUBSOFT (Chamados)</option>
              <option value="ligRecebida">LIG. RECEBIDA</option>
              <option value="ligEfetuada">LIG. EFETUADA</option>
              <option value="ligTabulacao">LIG. TABULAÇÃO</option>
              <option value="ligNota">LIG. NOTA</option>
              <option value="agentesBase">AGENTES BASE (Cadastro & Aliases)</option>
              <option value="fotosAgentes">FOTOS AGENTES</option>
              <option value="historicoPodio">HISTORICO PODIO</option>
            </select>
          </div>
        </div>

        <div id="imp-dropzone" class="relative rounded-xl border-2 border-dashed border-slate-700 hover:border-sky-500/70 bg-slate-950/60 p-6 text-center transition cursor-pointer">
          <input id="imp-file-input" type="file" multiple accept=".xlsx,.xls,.csv" class="hidden" />
          <div class="flex flex-col items-center gap-2">
            <div class="w-11 h-11 rounded-full bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-300">
              <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                <polyline points="17 8 12 3 7 8"></polyline>
                <line x1="12" y1="3" x2="12" y2="15"></line>
              </svg>
            </div>
            <p class="text-xs sm:text-sm font-bold text-white">Arraste e solte seus arquivos aqui ou clique para selecionar</p>
            <p class="text-[11px] text-slate-400 max-w-xl">
              Aceita o arquivo completo (<span class="text-slate-200 font-medium">Relatório Oficial.xlsx</span>) ou múltiplos arquivos individuais (<span class="text-slate-200">CHAT</span>, <span class="text-slate-200">CHAT NOTA</span>, <span class="text-slate-200">HUBSOFT</span>, <span class="text-slate-200">LIGAÇÕES</span>).
              <span class="text-sky-300">Pronto para substituição futura pela plataforma Native.</span>
            </p>
          </div>
        </div>

        <div id="imp-progress-wrap" class="hidden rounded-lg border border-sky-800/60 bg-sky-950/30 p-3 space-y-2">
          <div class="flex items-center justify-between text-xs">
            <span id="imp-progress-text" class="text-sky-200 font-semibold">Lendo arquivo...</span>
            <span id="imp-progress-pct" class="text-sky-300 font-mono text-[11px]">0%</span>
          </div>
          <div class="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div id="imp-progress-bar" class="h-full bg-sky-400 transition-all duration-200" style="width: 10%"></div>
          </div>
        </div>

        <div id="imp-feedback" class="hidden rounded-lg p-3 text-xs"></div>
      </div>

      <!-- Prévia antes de Publicar -->
      <div id="imp-preview-wrap" class="hidden rounded-xl border border-sky-500/40 bg-slate-900 p-4 space-y-4"></div>

      <!-- Meses Já Importados no Firebase -->
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate-200">Meses Ativos no Firebase (Leitura Instantânea)</h3>
            <p class="text-[11px] text-slate-400">Meses listados abaixo carregam direto do Firebase. Meses não listados continuam funcionando via Google Sheets automaticamente.</p>
          </div>
        </div>
        <div id="imp-months-list" class="space-y-2.5">
          <div class="text-xs text-slate-400 py-4 text-center">Carregando histórico do Firebase...</div>
        </div>
      </div>
      </div>

      <!-- ABA 2: Gerenciador Direto da Base de Agentes (BI) -->
      <div id="imp-panel-agentes" class="hidden space-y-4">
      <div id="imp-agents-section" class="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div class="flex items-center gap-2">
              <span class="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">Cadastro Direto</span>
              <h3 class="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-white">Gerenciar Base de Agentes (BI)</h3>
            </div>
            <p class="text-[11px] text-slate-400 mt-1">
              Adicione, edite ou exclua agentes, equipes, setores, logins (aliases) e fotos direto pelo site — sem precisar subir arquivo Excel. Reflete em <strong class="text-slate-200">Início, IPC, Gameficação e Relatórios</strong>.
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button id="imp-agents-export-btn" type="button" class="px-2.5 py-1.5 rounded-lg bg-emerald-950/60 hover:bg-emerald-900/60 border border-emerald-700/60 text-xs font-semibold text-emerald-200 transition">
              ⬇ Exportar Base (.xlsx)
            </button>
            <button id="imp-agents-sync-sheets-btn" type="button" class="hidden px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
              Puxar do Google Sheets
            </button>
            <button id="imp-agent-add-btn" type="button" class="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white transition">
              + Novo Agente
            </button>
          </div>
        </div>

        <!-- Filtro Principal: Ativos (com setor) vs Inativos (ex-funcionários) -->
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
          <div id="imp-agents-status-tabs" class="inline-flex items-center gap-1 rounded-lg bg-slate-950/90 border border-slate-800 p-1">
            <button type="button" data-status-filter="ativos" class="imp-ag-status-btn px-3 py-1 rounded-md text-xs font-bold transition">
              Ativos <span id="imp-cnt-ativos" class="ml-1 text-[10px] opacity-80">0</span>
            </button>
            <button type="button" data-status-filter="inativos" class="imp-ag-status-btn px-3 py-1 rounded-md text-xs font-semibold transition">
              Inativos (Ex-funcionários) <span id="imp-cnt-inativos" class="ml-1 text-[10px] opacity-80">0</span>
            </button>
            <button type="button" data-status-filter="todos" class="imp-ag-status-btn px-3 py-1 rounded-md text-xs font-semibold transition">
              Todos <span id="imp-cnt-todos" class="ml-1 text-[10px] opacity-80">0</span>
            </button>
          </div>
          <span id="imp-agents-count" class="text-[11px] text-slate-400 font-semibold px-1"></span>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <input id="imp-agents-search" type="text" placeholder="Buscar agente, setor, líder ou alias..."
            class="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500" />
          <select id="imp-agents-sector-filter" class="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-sky-500">
            <option value="all">Todos os setores</option>
            <option value="helpdesk">Helpdesk</option>
            <option value="teleoperadores">Teleoperadores</option>
            <option value="sucesso_cliente">Sucesso do Cliente</option>
            <option value="madrugada">Madrugada</option>
            <option value="analista">Analista</option>
            <option value="lideranca">Liderança / Supervisor</option>
            <option value="outros">Outros</option>
          </select>
        </div>

        <div id="imp-agents-trash-bar" class="hidden rounded-lg border border-amber-700/60 bg-amber-950/30 p-2.5 text-xs space-y-1.5"></div>
        <div id="imp-agents-feedback" class="hidden rounded-lg p-2.5 text-xs"></div>
        <div id="imp-agents-list" class="space-y-1.5">
          <div class="text-xs text-slate-400 py-4 text-center">Carregando base de agentes...</div>
        </div>
      </div>
      </div>

      <!-- Modal Exportar Dados (.xlsx) -->
      <div id="imp-export-modal" class="hidden fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
        <div class="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden">
          <div class="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-950/60">
            <div>
              <h4 class="text-sm font-extrabold text-white">Exportar Dados do Portal (.xlsx)</h4>
              <p class="text-[11px] text-slate-400">Baixe planilhas Excel prontas para análise, backup ou edição externa</p>
            </div>
            <button id="imp-export-modal-close" type="button" class="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold">✕</button>
          </div>
          <div class="p-4 space-y-3">
            <!-- Opção 1: Base de Agentes -->
            <div class="rounded-xl border border-slate-800 bg-slate-950/70 p-3 flex flex-wrap items-center justify-between gap-3">
              <div class="min-w-0 flex-1">
                <p class="text-xs font-bold text-white">Base de Agentes, Aliases, Fotos e Pódio</p>
                <p class="text-[11px] text-slate-400 mt-0.5">Exporta as abas <code>AGENTES BASE</code>, <code>FOTOS AGENTES</code> e <code>HISTORICO PODIO</code> no padrão oficial de reimportação.</p>
              </div>
              <button id="imp-exp-base-btn" type="button" class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white transition shrink-0">
                ⬇ Baixar Base
              </button>
            </div>

            <!-- Opção 2: Mês do Firebase -->
            <div class="rounded-xl border border-slate-800 bg-slate-950/70 p-3 space-y-2.5">
              <div>
                <p class="text-xs font-bold text-white">Dados Consolidados por Mês (Firebase BI)</p>
                <p class="text-[11px] text-slate-400 mt-0.5">Exporta resumos diários de <code>CHAT</code>, <code>CHAT NOTA</code> (+ BOT), <code>HUBSOFT</code>, <code>LIGAÇÕES</code> e <code>TICKETS AVALIADOS</code>.</p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <select id="imp-exp-month-select" class="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-500"></select>
                <button id="imp-exp-month-btn" type="button" class="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white transition shrink-0">
                  ⬇ Baixar Mês
                </button>
              </div>
            </div>

            <!-- Opção 3: Backup Completo -->
            <div class="rounded-xl border border-slate-800 bg-slate-950/70 p-3 flex flex-wrap items-center justify-between gap-3">
              <div class="min-w-0 flex-1">
                <p class="text-xs font-bold text-white">Backup Completo do Firebase BI</p>
                <p class="text-[11px] text-slate-400 mt-0.5">Um único arquivo <code>.xlsx</code> contendo a Base de Agentes + todos os meses ativos consolidados.</p>
              </div>
              <button id="imp-exp-all-btn" type="button" class="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-bold text-white transition shrink-0">
                ⬇ Backup Total
              </button>
            </div>

            <div id="imp-export-status" class="hidden rounded-lg border border-sky-800/60 bg-sky-950/30 px-3 py-2 text-xs text-sky-200"></div>
          </div>
        </div>
      </div>

      <!-- Modal Adicionar / Editar Agente BI -->
      <div id="imp-agent-modal" class="hidden fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
        <div class="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden">
          <div class="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-950/60">
            <div>
              <h4 id="imp-agent-modal-title" class="text-sm font-extrabold text-white">Novo Agente</h4>
              <p class="text-[11px] text-slate-400">Salvo direto em <code class="text-sky-300">bi_config/base</code> no Firebase</p>
            </div>
            <button id="imp-agent-modal-close" type="button" class="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold">✕</button>
          </div>
          <form id="imp-agent-form" class="p-4 space-y-3">
            <input type="hidden" id="imp-ag-original-name" value="" />
            <div>
              <label for="imp-ag-name" class="block text-[11px] font-bold uppercase text-slate-300 mb-1">Nome Oficial do Agente *</label>
              <input id="imp-ag-name" type="text" required placeholder="Ex.: Lucas Mota Bentes"
                class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-500" />
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div class="flex items-center justify-between mb-1">
                  <label for="imp-ag-funcao-select" class="block text-[11px] font-bold uppercase text-slate-300">Setor / Status *</label>
                  <button id="imp-ag-mark-inactive" type="button" class="text-[10px] font-bold text-rose-300 hover:text-rose-200 underline">Marcar Ex-funcionário</button>
                </div>
                <select id="imp-ag-funcao-select" required
                  class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-500 cursor-pointer">
                </select>
                <input id="imp-ag-funcao-custom" type="text" placeholder="Digite o nome do setor..."
                  class="hidden mt-1.5 w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-sky-600/70 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-400" />
              </div>
              <div>
                <label for="imp-ag-lider-select" class="block text-[11px] font-bold uppercase text-slate-300 mb-1">Liderança / Equipe</label>
                <select id="imp-ag-lider-select"
                  class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-500 cursor-pointer">
                </select>
                <input id="imp-ag-lider-custom" type="text" placeholder="Digite o nome da liderança..."
                  class="hidden mt-1.5 w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-sky-600/70 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-400" />
              </div>
            </div>

            <div>
              <label for="imp-ag-aliases" class="block text-[11px] font-bold uppercase text-slate-300 mb-1">Logins / Aliases nos Relatórios (opcional)</label>
              <textarea id="imp-ag-aliases" rows="2" placeholder="Ex.: lucas.bentes, lucas mota, lucas m. (separados por vírgula ou linha)"
                class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"></textarea>
              <p class="text-[10px] text-slate-500 mt-0.5">Usado para juntar automaticamente os atendimentos de Chat, Hubsoft e Ligações nesse agente. O nome oficial já é incluído automaticamente.</p>
            </div>

            <div class="flex items-start gap-3">
              <div class="flex-1">
                <label for="imp-ag-photo" class="block text-[11px] font-bold uppercase text-slate-300 mb-1">URL da Foto (opcional — Gameficação / Avatar)</label>
                <input id="imp-ag-photo" type="url" placeholder="https://... (aceita link do Google Drive)"
                  class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500" />
              </div>
              <div id="imp-ag-photo-preview" class="w-12 h-12 mt-5 rounded-full border border-slate-700 bg-slate-950 flex items-center justify-center text-xs font-bold text-slate-400 overflow-hidden shrink-0">
                ?
              </div>
            </div>

            <div id="imp-ag-modal-err" class="hidden rounded-lg border border-rose-700 bg-rose-950/50 px-3 py-2 text-xs text-rose-200"></div>

            <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button id="imp-agent-cancel-btn" type="button" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-300">Cancelar</button>
              <button id="imp-agent-save-btn" type="submit" class="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-extrabold text-white transition">Salvar no Firebase</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `;

  const mainTabsEl = container.querySelector('#imp-main-tabs');
  const panelImportarEl = container.querySelector('#imp-panel-importar');
  const panelAgentesEl = container.querySelector('#imp-panel-agentes');
  const tabMonthsCntEl = container.querySelector('#imp-tab-months-cnt');
  const tabAgentesCntEl = container.querySelector('#imp-tab-agentes-cnt');
  const topStatsEl = container.querySelector('#imp-top-stats');
  const dropzoneEl = container.querySelector('#imp-dropzone');
  const fileInputEl = container.querySelector('#imp-file-input');
  const forceTypeEl = container.querySelector('#imp-force-type');
  const progressWrap = container.querySelector('#imp-progress-wrap');
  const progressText = container.querySelector('#imp-progress-text');
  const progressPct = container.querySelector('#imp-progress-pct');
  const progressBar = container.querySelector('#imp-progress-bar');
  const feedbackEl = container.querySelector('#imp-feedback');
  const previewWrap = container.querySelector('#imp-preview-wrap');
  const monthsListEl = container.querySelector('#imp-months-list');
  const agentsListEl = container.querySelector('#imp-agents-list');
  const agentsStatusTabsEl = container.querySelector('#imp-agents-status-tabs');
  const cntAtivosEl = container.querySelector('#imp-cnt-ativos');
  const cntInativosEl = container.querySelector('#imp-cnt-inativos');
  const cntTodosEl = container.querySelector('#imp-cnt-todos');
  const agentsSearchEl = container.querySelector('#imp-agents-search');
  const agentsSectorFilterEl = container.querySelector('#imp-agents-sector-filter');
  const agentsCountEl = container.querySelector('#imp-agents-count');
  const agentsTrashBarEl = container.querySelector('#imp-agents-trash-bar');
  const agentsFeedbackEl = container.querySelector('#imp-agents-feedback');
  const agentsExportBtn = container.querySelector('#imp-agents-export-btn');
  const agentsSyncSheetsBtn = container.querySelector('#imp-agents-sync-sheets-btn');
  const agentAddBtn = container.querySelector('#imp-agent-add-btn');
  const openExportBtn = container.querySelector('#imp-open-export-btn');
  const exportModal = container.querySelector('#imp-export-modal');
  const expMonthSelectEl = container.querySelector('#imp-exp-month-select');
  const expStatusEl = container.querySelector('#imp-export-status');
  const agentModal = container.querySelector('#imp-agent-modal');
  const agentModalTitle = container.querySelector('#imp-agent-modal-title');
  const agentForm = container.querySelector('#imp-agent-form');
  const agOriginalNameEl = container.querySelector('#imp-ag-original-name');
  const agNameEl = container.querySelector('#imp-ag-name');
  const agFuncaoSelectEl = container.querySelector('#imp-ag-funcao-select');
  const agFuncaoCustomEl = container.querySelector('#imp-ag-funcao-custom');
  const agLiderSelectEl = container.querySelector('#imp-ag-lider-select');
  const agLiderCustomEl = container.querySelector('#imp-ag-lider-custom');
  const agAliasesEl = container.querySelector('#imp-ag-aliases');
  const agPhotoEl = container.querySelector('#imp-ag-photo');
  const agPhotoPreviewEl = container.querySelector('#imp-ag-photo-preview');
  const agModalErrEl = container.querySelector('#imp-ag-modal-err');
  const agSaveBtn = container.querySelector('#imp-agent-save-btn');
  const agMarkInactiveBtn = container.querySelector('#imp-ag-mark-inactive');
  let activeMainTab = 'importar';
  let agentsStatusFilter = 'ativos';
  let pendingDeleteAgentNorm = '';
  let recentlyDeletedAgents = [];
  const excludedUi = {
    open: true,
    sheetFilter: 'all',
    reasonFilter: 'all',
    search: '',
    limit: 25,
    editingId: '',
    inspectingId: '',
    showEmptyCols: false
  };

  function setActiveMainTab(tab) {
    activeMainTab = tab === 'agentes' ? 'agentes' : 'importar';
    panelImportarEl?.classList.toggle('hidden', activeMainTab !== 'importar');
    panelAgentesEl?.classList.toggle('hidden', activeMainTab !== 'agentes');
    mainTabsEl?.querySelectorAll('[data-imp-tab]').forEach(btn => {
      const isAct = btn.dataset.impTab === activeMainTab;
      btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
      btn.classList.toggle('border-sky-400', isAct);
      btn.classList.toggle('text-sky-300', isAct);
      btn.classList.toggle('font-bold', isAct);
      btn.classList.toggle('border-transparent', !isAct);
      btn.classList.toggle('text-slate-400', !isAct);
      btn.classList.toggle('font-semibold', !isAct);
      const badge = btn.querySelector('span[id$="-cnt"]');
      if (badge) {
        badge.className = isAct
          ? 'px-1.5 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/30 text-[10px] font-bold text-sky-300'
          : 'px-1.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-300';
      }
    });
  }

  mainTabsEl?.addEventListener('click', e => {
    const btn = e.target.closest('[data-imp-tab]');
    if (!btn) return;
    setActiveMainTab(btn.dataset.impTab);
  });

  function setProgress(visible, text = '', pct = 0) {
    progressWrap.classList.toggle('hidden', !visible);
    if (visible) {
      progressText.textContent = text;
      const p = Math.max(5, Math.min(100, Math.round(pct)));
      progressPct.textContent = `${p}%`;
      progressBar.style.width = `${p}%`;
    }
  }

  function showFeedback(type, msg) {
    const styles = {
      ok: 'border border-emerald-700/70 bg-emerald-950/40 text-emerald-200',
      warn: 'border border-amber-700/70 bg-amber-950/40 text-amber-200',
      err: 'border border-rose-700/70 bg-rose-950/40 text-rose-200'
    };
    feedbackEl.className = `rounded-lg p-3 text-xs ${styles[type] || styles.warn}`;
    feedbackEl.innerHTML = msg;
    feedbackEl.classList.remove('hidden');
  }

  function hideFeedback() {
    feedbackEl.classList.add('hidden');
  }

  function isInactiveAgent(ag) {
    const f = norm(ag?.funcao || '');
    if (!f || f === '-') return true;
    return (
      f.includes('ex-funcion') ||
      f.includes('ex funcion') ||
      f.includes('exfuncion') ||
      f.includes('inativ') ||
      f.includes('desligad')
    );
  }

  function renderTopStats() {
    const months = Object.values(currentManifest?.months || {});
    const allAgents = Array.isArray(currentConfig?.agentsBase) ? currentConfig.agentsBase : [];
    const activeAgents = allAgents.filter(a => !isInactiveAgent(a)).length;
    const inactiveAgents = allAgents.length - activeAgents;
    const totalAliases = Object.keys(currentConfig?.aliases || {}).length;
    const totalKb = months.reduce((acc, m) => acc + (Number(m.kb) || 0), 0);
    const lastUpd = currentManifest?.updatedAt || currentConfig?.updatedAt || '';

    if (tabMonthsCntEl) tabMonthsCntEl.textContent = String(months.length);
    if (tabAgentesCntEl) tabAgentesCntEl.textContent = String(activeAgents);

    topStatsEl.innerHTML = `
      <div class="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
        <p class="text-[10px] font-bold uppercase text-slate-400">Meses no Firebase</p>
        <p class="text-lg font-extrabold text-sky-300 mt-0.5">${months.length}</p>
        <p class="text-[10px] text-slate-500">Leitura instantânea ativa</p>
      </div>
      <div class="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
        <p class="text-[10px] font-bold uppercase text-slate-400">Base de Agentes</p>
        <p class="text-lg font-extrabold text-emerald-300 mt-0.5">${activeAgents} <span class="text-xs font-semibold text-slate-400">ativos</span></p>
        <p class="text-[10px] text-slate-500">${inactiveAgents} inativo(s) • ${totalAliases} aliases</p>
      </div>
      <div class="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
        <p class="text-[10px] font-bold uppercase text-slate-400">Armazenamento BI</p>
        <p class="text-lg font-extrabold text-white mt-0.5">${totalKb.toFixed(0)} KB</p>
        <p class="text-[10px] text-slate-500">Limite grátis: 1.000.000 KB</p>
      </div>
      <div class="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
        <p class="text-[10px] font-bold uppercase text-slate-400">Última Importação</p>
        <p class="text-xs font-bold text-slate-100 mt-1 truncate">${esc(fmtIsoBR(lastUpd))}</p>
        <p class="text-[10px] text-slate-500 truncate">${esc(currentManifest?.updatedBy || currentConfig?.updatedBy || 'Nenhuma ainda')}</p>
      </div>
    `;
  }

  function syncExportModalMonths() {
    if (!expMonthSelectEl) return;
    const months = Object.values(currentManifest?.months || {}).sort((a, b) => String(b.ym).localeCompare(String(a.ym)));
    if (!months.length) {
      expMonthSelectEl.innerHTML = '<option value="">Nenhum mês salvo no Firebase</option>';
      return;
    }
    expMonthSelectEl.innerHTML = [
      ...months.map(m => `<option value="${esc(m.ym)}">${esc(fmtYM(m.ym))} (${Number(m.kb || 0).toFixed(1)} KB)</option>`),
      ...(months.length > 1 ? ['<option value="__ALL__">Todos os meses ativos</option>'] : [])
    ].join('');
  }

  function setExportStatus(msg = '', visible = true) {
    if (!expStatusEl) return;
    if (!visible || !msg) {
      expStatusEl.classList.add('hidden');
      expStatusEl.textContent = '';
      return;
    }
    expStatusEl.textContent = msg;
    expStatusEl.classList.remove('hidden');
  }

  function appendSheetWithWidths(XLSX, wb, name, aoa) {
    const safeName = String(name || 'Dados').replace(/[\\/?*[\]:]/g, ' ').slice(0, 31);
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const colWidths = [];
    aoa.slice(0, 200).forEach(row => {
      row.forEach((cell, cIdx) => {
        const len = String(cell ?? '').length;
        colWidths[cIdx] = Math.min(48, Math.max(colWidths[cIdx] || 10, len + 2));
      });
    });
    ws['!cols'] = colWidths.map(w => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, ws, safeName);
  }

  function buildConfigSheetsAoa(cfg) {
    const agents = Array.isArray(cfg?.agentsBase) ? cfg.agentsBase : [];
    const aliasesMap = cfg?.aliases || {};
    const fotos = Array.isArray(cfg?.fotosAgentes) ? cfg.fotosAgentes : [];
    const podio = Array.isArray(cfg?.historicoPodio) ? cfg.historicoPodio : [];

    // 1) AGENTES BASE (1 linha por alias para reimportação 100% compatível)
    const agRows = [['AGENTE BASE', 'AGENTE', 'LIDERANÇA', 'FUNÇÃO', 'STATUS']];
    agents.forEach(ag => {
      const nTarget = norm(ag.nome);
      const agAliases = Object.entries(aliasesMap)
        .filter(([k, v]) => norm(v) === nTarget && norm(k) !== nTarget)
        .map(([k]) => k)
        .sort((a, b) => a.localeCompare(b, 'pt-BR'));
      const status = isInactiveAgent(ag) ? 'INATIVO' : 'ATIVO';
      if (!agAliases.length) {
        agRows.push([ag.nome, ag.nome, ag.lider || '', ag.funcao || '', status]);
      } else {
        agAliases.forEach(al => {
          agRows.push([al, ag.nome, ag.lider || '', ag.funcao || '', status]);
        });
      }
    });

    // 2) FOTOS AGENTES
    const fotoRows = [['AGENTE', 'IMAGEM', 'OPERAÇÃO', 'LIDERANÇA', 'STATUS']];
    fotos.forEach(f => {
      fotoRows.push([f.agente || '', f.imagem || '', f.operacao || '', f.lideranca || '', f.status || 'ATIVO']);
    });

    // 3) HISTORICO PODIO
    const podioRows = [['MÊS', 'SETOR', '1º LUGAR', '2º LUGAR', '3º LUGAR']];
    podio.forEach(p => {
      podioRows.push([p.mes || '', p.sector || '', p.first || '', p.second || '', p.third || '']);
    });

    return { agRows, fotoRows, podioRows };
  }

  async function appendMonthSheetsToWorkbook(XLSX, wb, ymList, onStep = null) {
    const chatRows = [['MÊS', 'DATA', 'AGENTE', 'LIDERANÇA', 'SETOR', 'ATEND. LÍQUIDO', 'TRANSFERÊNCIAS', 'TOTAL BRUTO', '1º TMR MÉDIO (MIN)', 'TMA MÉDIO (MIN)', 'SLA ≤30M (%)']];
    const notaRows = [['MÊS', 'DATA', 'AGENTE', 'LIDERANÇA', 'TOTAL ATEND.', 'AVALIAÇÕES', 'NOTA MÉDIA', '5★', '4★', '3★', '2★', '1★']];
    const hubRows = [['MÊS', 'DATA', 'AGENTE', 'LIDERANÇA', 'TOTAL', 'RESOLVIDO', 'PENDENTE', 'AGUARDANDO']];
    const ligRows = [['MÊS', 'DATA', 'AGENTE', 'LIDERANÇA', 'LIG. RECEBIDAS', 'LIG. EFETUADAS', 'TMA REC. (MIN)', 'TME REC. (MIN)', 'TABULAÇÕES', 'QTD NOTAS', 'NOTA MÉDIA']];
    const ticketRows = [['DATA', 'AGENTE', 'TICKET / PROTOCOLO', 'NOTA', 'COMENTÁRIO']];

    for (let idx = 0; idx < ymList.length; idx++) {
      const ym = ymList[idx];
      if (onStep) onStep(`Lendo ${fmtYM(ym)} (${idx + 1}/${ymList.length})...`);
      const mInfo = currentManifest?.months?.[ym];
      const monthDoc = await getBiMonthDoc(ym, false, mInfo?.updatedAt || '');
      if (!monthDoc) continue;

      const dAgents = monthDoc.dict?.agents || [];
      const dMeta = monthDoc.dict?.agentMeta || [];
      const agentInfo = (ai) => {
        const i = Number(ai);
        const meta = dMeta[i] || ['', ''];
        return { nome: dAgents[i] || `Agente #${i}`, lider: meta[0] || '', setor: meta[1] || '' };
      };

      // CHAT
      Object.entries(monthDoc.blocks?.chat?.days || {}).sort((a, b) => a[0].localeCompare(b[0])).forEach(([iso, dayObj]) => {
        if (dayObj.bot?.[0] > 0) {
          chatRows.push([ym, dayBR(iso), 'BOT SERVICE ACCOUNT', 'BOT', 'BOT', dayObj.bot[1] || 0, dayObj.bot[2] || 0, dayObj.bot[0] || 0, '', '', '']);
        }
        Object.entries(dayObj.a || {}).forEach(([ai, arr]) => {
          const info = agentInfo(ai);
          const liq = arr[0] || 0;
          const tr = arr[1] || 0;
          const tmrAvg = arr[3] > 0 ? +((arr[2] || 0) / arr[3]).toFixed(2) : '';
          const tmaAvg = arr[5] > 0 ? +((arr[4] || 0) / arr[5]).toFixed(2) : '';
          const slaPct = arr[7] > 0 ? +(((arr[6] || 0) / arr[7]) * 100).toFixed(1) : '';
          chatRows.push([ym, dayBR(iso), info.nome, info.lider, info.setor, liq, tr, liq + tr, tmrAvg, tmaAvg, slaPct]);
        });
      });

      // CHAT NOTA
      Object.entries(monthDoc.blocks?.chatNota?.days || {}).sort((a, b) => a[0].localeCompare(b[0])).forEach(([iso, dayObj]) => {
        if (dayObj.bot?.[0] > 0) {
          const bAvg = dayObj.bot[1] > 0 ? +((dayObj.bot[2] || 0) / dayObj.bot[1]).toFixed(2) : '';
          notaRows.push([ym, dayBR(iso), 'BOT SERVICE ACCOUNT', 'BOT', dayObj.bot[0] || 0, dayObj.bot[1] || 0, bAvg, dayObj.bot[7] || 0, dayObj.bot[6] || 0, dayObj.bot[5] || 0, dayObj.bot[4] || 0, dayObj.bot[3] || 0]);
        }
        Object.entries(dayObj.a || {}).forEach(([ai, arr]) => {
          const info = agentInfo(ai);
          const cnt = arr[1] || 0;
          const avg = cnt > 0 ? +((arr[0] || 0) / cnt).toFixed(2) : '';
          notaRows.push([ym, dayBR(iso), info.nome, info.lider, arr[7] || cnt, cnt, avg, arr[6] || 0, arr[5] || 0, arr[4] || 0, arr[3] || 0, arr[2] || 0]);
        });
      });

      // HUBSOFT
      Object.entries(monthDoc.blocks?.hubsoft?.days || {}).sort((a, b) => a[0].localeCompare(b[0])).forEach(([iso, dayObj]) => {
        Object.entries(dayObj.a || {}).forEach(([ai, arr]) => {
          const info = agentInfo(ai);
          hubRows.push([ym, dayBR(iso), info.nome, info.lider, arr[0] || 0, arr[1] || 0, arr[2] || 0, arr[3] || 0]);
        });
      });

      // LIGAÇÕES (consolida recebida + efetuada + tabulação + nota por dia/agente)
      const ligMap = new Map();
      const ensureLig = (iso, ai) => {
        const key = `${iso}|${ai}`;
        if (!ligMap.has(key)) {
          const info = agentInfo(ai);
          ligMap.set(key, { iso, nome: info.nome, lider: info.lider, rec: 0, efe: 0, tRec: 0, tEsp: 0, tab: 0, nSum: 0, nCnt: 0 });
        }
        return ligMap.get(key);
      };
      Object.entries(monthDoc.blocks?.ligRecebida?.days || {}).forEach(([iso, d]) => {
        Object.entries(d.a || {}).forEach(([ai, arr]) => {
          const row = ensureLig(iso, ai);
          row.rec += arr[0] || 0;
          row.tRec += arr[1] || 0;
          row.tEsp += arr[2] || 0;
        });
      });
      Object.entries(monthDoc.blocks?.ligEfetuada?.days || {}).forEach(([iso, d]) => {
        Object.entries(d.a || {}).forEach(([ai, q]) => {
          ensureLig(iso, ai).efe += Number(q) || 0;
        });
      });
      Object.entries(monthDoc.blocks?.ligTabulacao?.days || {}).forEach(([iso, d]) => {
        Object.entries(d.a || {}).forEach(([ai, q]) => {
          ensureLig(iso, ai).tab += Number(q) || 0;
        });
      });
      Object.entries(monthDoc.blocks?.ligNota?.days || {}).forEach(([iso, d]) => {
        Object.entries(d.a || {}).forEach(([ai, arr]) => {
          const row = ensureLig(iso, ai);
          row.nSum += arr[0] || 0;
          row.nCnt += arr[1] || 0;
        });
      });
      [...ligMap.values()].sort((a, b) => a.iso.localeCompare(b.iso) || a.nome.localeCompare(b.nome, 'pt-BR')).forEach(r => {
        const tmaRec = r.rec > 0 ? +(r.tRec / r.rec).toFixed(2) : '';
        const tmeRec = r.rec > 0 ? +(r.tEsp / r.rec).toFixed(2) : '';
        const nAvg = r.nCnt > 0 ? +(r.nSum / r.nCnt).toFixed(2) : '';
        ligRows.push([ym, dayBR(r.iso), r.nome, r.lider, r.rec, r.efe, tmaRec, tmeRec, r.tab, r.nCnt, nAvg]);
      });

      // TICKETS AVALIADOS
      const [y, m] = ym.split('-').map(Number);
      const lastDay = new Date(y, m, 0).getDate();
      const tRes = await loadBiTicketsPartial(`${ym}-01`, `${ym}-${String(lastDay).padStart(2, '0')}`, false).catch(() => ({ records: [] }));
      (tRes.records || []).forEach(t => {
        ticketRows.push([t.dataBR || dayBR(t.iso), t.agente || '', t.ticket || '', t.nota ?? '', t.comentario || '']);
      });
    }

    if (chatRows.length > 1) appendSheetWithWidths(XLSX, wb, 'CHAT (Diário)', chatRows);
    if (notaRows.length > 1) appendSheetWithWidths(XLSX, wb, 'CHAT NOTA (Diário)', notaRows);
    if (hubRows.length > 1) appendSheetWithWidths(XLSX, wb, 'HUBSOFT (Diário)', hubRows);
    if (ligRows.length > 1) appendSheetWithWidths(XLSX, wb, 'LIGAÇÕES (Diário)', ligRows);
    if (ticketRows.length > 1) appendSheetWithWidths(XLSX, wb, 'TICKETS AVALIADOS', ticketRows);
    return (chatRows.length - 1) + (notaRows.length - 1) + (hubRows.length - 1) + (ligRows.length - 1) + (ticketRows.length - 1);
  }

  async function exportBaseToXlsx() {
    if (busy) return;
    busy = true;
    setExportStatus('Gerando planilha da Base de Agentes...');
    try {
      const XLSX = await ensureXLSX();
      const cfg = currentConfig || (await getBiConfig(false)) || {};
      const { agRows, fotoRows, podioRows } = buildConfigSheetsAoa(cfg);
      if (agRows.length <= 1 && fotoRows.length <= 1 && podioRows.length <= 1) {
        showPortalToast('Nenhum dado na Base de Agentes para exportar.', 'warn');
        setExportStatus('', false);
        return;
      }
      const wb = XLSX.utils.book_new();
      appendSheetWithWidths(XLSX, wb, 'AGENTES BASE', agRows);
      if (fotoRows.length > 1) appendSheetWithWidths(XLSX, wb, 'FOTOS AGENTES', fotoRows);
      if (podioRows.length > 1) appendSheetWithWidths(XLSX, wb, 'HISTORICO PODIO', podioRows);
      const stamp = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(wb, `amazonet-base-agentes-${stamp}.xlsx`);
      setExportStatus('Exportação concluída!', true);
      showPortalToast('Base de Agentes exportada (.xlsx)!', 'ok');
    } catch (err) {
      setExportStatus(`Erro ao exportar: ${err.message || err}`, true);
      showPortalToast(`Erro ao exportar: ${err.message || err}`, 'error');
    } finally {
      busy = false;
    }
  }

  async function exportMonthsToXlsx(ymSelection, includeConfig = false) {
    if (busy) return;
    const allYms = Object.keys(currentManifest?.months || {}).sort((a, b) => b.localeCompare(a));
    const ymList = ymSelection === '__ALL__' ? allYms : (ymSelection ? [ymSelection] : []);
    if (!ymList.length && !includeConfig) {
      showPortalToast('Nenhum mês salvo no Firebase para exportar.', 'warn');
      return;
    }
    busy = true;
    setExportStatus('Carregando leitor Excel e dados do Firebase...');
    try {
      const XLSX = await ensureXLSX();
      const wb = XLSX.utils.book_new();
      if (includeConfig) {
        const cfg = currentConfig || (await getBiConfig(false)) || {};
        const { agRows, fotoRows, podioRows } = buildConfigSheetsAoa(cfg);
        if (agRows.length > 1) appendSheetWithWidths(XLSX, wb, 'AGENTES BASE', agRows);
        if (fotoRows.length > 1) appendSheetWithWidths(XLSX, wb, 'FOTOS AGENTES', fotoRows);
        if (podioRows.length > 1) appendSheetWithWidths(XLSX, wb, 'HISTORICO PODIO', podioRows);
      }
      const totalRows = ymList.length
        ? await appendMonthSheetsToWorkbook(XLSX, wb, ymList, (msg) => setExportStatus(msg))
        : 0;
      if (!wb.SheetNames.length) {
        showPortalToast('Nenhum registro encontrado para exportar.', 'warn');
        setExportStatus('', false);
        return;
      }
      const stamp = new Date().toISOString().slice(0, 10);
      const fname = includeConfig
        ? `amazonet-backup-completo-bi-${stamp}.xlsx`
        : ymSelection === '__ALL__'
          ? `amazonet-dados-bi-todos-meses-${stamp}.xlsx`
          : `amazonet-dados-bi-${ymSelection}.xlsx`;
      XLSX.writeFile(wb, fname);
      setExportStatus(`Download iniciado (${totalRows.toLocaleString('pt-BR')} linhas operacionais).`, true);
      showPortalToast(`Exportação concluída: ${fname}`, 'ok');
    } catch (err) {
      setExportStatus(`Erro ao exportar: ${err.message || err}`, true);
      showPortalToast(`Erro ao exportar: ${err.message || err}`, 'error');
    } finally {
      busy = false;
    }
  }

  async function exportExcludedRowsToXlsx() {
    if (!pendingPayload) return;
    const items = pendingPayload.summary?.excludedRows || [];
    const removedAgs = pendingPayload.summary?.removedAgentsFromBase || [];
    if (!items.length && !removedAgs.length) {
      showPortalToast('Nenhuma linha excluída ou ignorada para exportar.', 'warn');
      return;
    }
    try {
      const XLSX = await ensureXLSX();
      const wb = XLSX.utils.book_new();
      if (items.length) {
        const rows = [['ABA', 'LINHA EXCEL', 'QUEM (AGENTE BRUTO)', 'DATA BRUTA', 'LIDERANÇA', 'MOTIVO DA EXCLUSÃO', 'DETALHES', 'STATUS']];
        items.forEach(it => {
          rows.push([
            it.sheetLabel,
            it.rowNum,
            it.rawAgent || '(vazio)',
            it.rawDate || '—',
            it.rawLeader || '',
            it.reason,
            it.rawExtra || '',
            it.restored ? `RESTAURADO (${it.restoredMeta?.agentName || ''} ${it.restoredMeta?.iso ? dayBR(it.restoredMeta.iso) : ''})`.trim() : 'IGNORADO'
          ]);
        });
        appendSheetWithWidths(XLSX, wb, 'LINHAS EXCLUÍDAS', rows);
      }
      if (removedAgs.length) {
        const agRows = [['AGENTE REMOVIDO DA BASE', 'SETOR', 'LIDERANÇA', 'ALIASES', 'STATUS']];
        removedAgs.forEach(a => {
          agRows.push([a.nome, a.funcao || '', a.lider || '', (a.aliases || []).join(', '), a.restored ? 'RESTAURADO' : 'SERIA REMOVIDO']);
        });
        appendSheetWithWidths(XLSX, wb, 'AGENTES REMOVIDOS', agRows);
      }
      const stamp = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(wb, `amazonet-analise-excluidos-upload-${stamp}.xlsx`);
      showPortalToast('Planilha de análise de excluídos baixada (.xlsx)!', 'ok');
    } catch (err) {
      showPortalToast(`Erro ao exportar excluídos: ${err.message || err}`, 'error');
    }
  }

  function renderMonthsInventory() {
    syncExportModalMonths();
    const months = Object.values(currentManifest?.months || {}).sort((a, b) => String(b.ym).localeCompare(String(a.ym)));
    if (!months.length) {
      monthsListEl.innerHTML = `
        <div class="rounded-lg border border-slate-800/80 bg-slate-950/60 p-6 text-center space-y-1">
          <p class="text-xs font-semibold text-slate-300">Nenhum mês importado no Firebase ainda.</p>
          <p class="text-[11px] text-slate-500">Suba o Relatório Oficial (.xlsx) acima para ativar a leitura ultrarrápida. Enquanto isso, o portal segue lendo normalmente do Google Sheets.</p>
        </div>`;
      return;
    }

    const blockOrder = ['chat', 'chatNota', 'hubsoft', 'ligRecebida', 'ligEfetuada', 'ligTabulacao', 'ligNota'];
    monthsListEl.innerHTML = months.map(m => {
      const blocks = m.blocks || {};
      const hdReady = Boolean(blocks.chat && blocks.chatNota && blocks.hubsoft);
      const teleReady = Boolean(blocks.ligRecebida && blocks.ligEfetuada);
      const botTot = Number(m.botTotal || 0);
      const humTot = Number(m.humanTotal || 0);
      const totMix = botTot + humTot;
      const botPct = totMix > 0 ? ((botTot / totMix) * 100).toFixed(1) : '0.0';
      const humPct = totMix > 0 ? ((humTot / totMix) * 100).toFixed(1) : '0.0';

      return `
        <div class="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-sm font-extrabold text-white">${esc(fmtYM(m.ym))}</span>
              <span class="px-2 py-0.5 rounded text-[10px] font-bold ${hdReady ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30' : 'bg-slate-800 text-slate-400 border border-slate-700'}">Helpdesk ${hdReady ? '✓ Firebase' : 'Parcial'}</span>
              <span class="px-2 py-0.5 rounded text-[10px] font-bold ${teleReady ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30' : 'bg-slate-800 text-slate-400 border border-slate-700'}">Tele ${teleReady ? '✓ Firebase' : 'Parcial'}</span>
              <span class="text-[11px] text-slate-400 font-mono">${Number(m.kb || 0).toFixed(1)} KB</span>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="text-[10px] text-slate-500 mr-1">${esc(m.updatedBy || '')} • ${esc(fmtIsoBR(m.updatedAt))}</span>
              <button type="button" data-exp-ym="${esc(m.ym)}" class="imp-exp-month-card-btn px-2 py-1 rounded bg-emerald-950/60 hover:bg-emerald-900/60 border border-emerald-700/60 text-[10px] font-semibold text-emerald-200 transition">⬇ Exportar .xlsx</button>
              ${(blocks.ligRecebida || blocks.ligEfetuada || blocks.ligTabulacao || blocks.ligNota)
                ? `<button type="button" data-del-ym="${esc(m.ym)}" data-del-group="ligacoes" class="imp-del-btn px-2 py-1 rounded bg-amber-950/50 hover:bg-amber-900/60 border border-amber-700/50 text-[10px] font-semibold text-amber-200 transition">Limpar Ligações</button>`
                : ''}
              <button type="button" data-del-ym="${esc(m.ym)}" data-del-group="all" class="imp-del-btn px-2 py-1 rounded bg-rose-950/50 hover:bg-rose-900/60 border border-rose-800/60 text-[10px] font-semibold text-rose-200 transition">Remover Mês</button>
            </div>
          </div>

          <div class="flex flex-wrap gap-1.5">
            ${blockOrder.map(bk => {
              const info = blocks[bk];
              const lbl = BI_BLOCKS[bk]?.label || bk;
              if (!info) {
                return `<span class="px-2 py-0.5 rounded border border-slate-800 bg-slate-900/70 text-[10px] text-slate-500">${esc(lbl)}: —</span>`;
              }
              return `<span class="px-2 py-0.5 rounded border border-sky-800/60 bg-sky-950/30 text-[10px] text-sky-200 font-medium">${esc(lbl)}: <strong>${Number(info.rows || 0).toLocaleString('pt-BR')}</strong>${info.maxDate ? ` (até ${dayBR(info.maxDate).slice(0, 5)})` : ''}</span>`;
            }).join('')}
          </div>

          ${totMix > 0 ? `
            <div class="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-slate-300">
              <span class="text-cyan-300 font-semibold">Humano: ${humTot.toLocaleString('pt-BR')} (${humPct}%)</span>
              <span class="text-violet-300 font-semibold">BOT SERVICE ACCOUNT: ${botTot.toLocaleString('pt-BR')} (${botPct}%)</span>
              <div class="flex-1 min-w-[120px] h-1.5 rounded-full bg-slate-800 overflow-hidden flex">
                <div class="bg-cyan-400 h-full" style="width:${humPct}%"></div>
                <div class="bg-violet-400 h-full" style="width:${botPct}%"></div>
              </div>
            </div>` : ''}
        </div>`;
    }).join('');
  }

  function renderPreview() {
    if (!pendingPayload) {
      previewWrap.classList.add('hidden');
      previewWrap.innerHTML = '';
      return;
    }

    const { summary, monthEstimates } = pendingPayload;
    const totalHuman = summary.sheets.reduce((a, s) => a + (s.validHumanRows || 0), 0);
    const totalBot = summary.sheets.reduce((a, s) => a + (s.botRows || 0), 0);
    const excludedRows = Array.isArray(summary.excludedRows) ? summary.excludedRows : [];
    const removedAgents = Array.isArray(summary.removedAgentsFromBase) ? summary.removedAgentsFromBase : [];
    const activeExcludedCount = excludedRows.filter(it => !it.restored).length;
    const restoredExcludedCount = excludedRows.length - activeExcludedCount;
    const pendingRemovedAgents = removedAgents.filter(a => !a.restored);
    const allUnmapped = [...new Set(summary.sheets.flatMap(s => s.unmappedAgents || []))];
    const hasOverLimit = monthEstimates.some(m => m.overLimit);
    const fileNames = selectedFilesMeta.map(f => `${f.name} (${(f.size / (1024 * 1024)).toFixed(2)} MB)`).join(', ');

    // Opções únicas de filtros da análise de excluídos
    const sheetOptions = [...new Set(excludedRows.map(it => it.sheetLabel))];
    const reasonOptions = [...new Set(excludedRows.map(it => it.reason))];
    const qTokens = norm(excludedUi.search || '').split(/\s+/).filter(Boolean);
    const filteredExcluded = excludedRows.filter(it => {
      if (excludedUi.sheetFilter !== 'all' && it.sheetLabel !== excludedUi.sheetFilter) return false;
      if (excludedUi.reasonFilter !== 'all' && it.reason !== excludedUi.reasonFilter) return false;
      if (qTokens.length) {
        const hay = norm(`${it.sheetLabel} linha ${it.rowNum} ${it.rawAgent} ${it.rawDate} ${it.reason} ${it.rawExtra}`);
        if (!qTokens.every(tok => hay.includes(tok))) return false;
      }
      return true;
    });
    const visibleExcluded = filteredExcluded.slice(0, excludedUi.limit);

    const knownAgentsForRestore = [
      ...new Set([
        ...(currentConfig?.agentsBase || []).map(a => a.nome),
        ...(summary.configUpdates?.agentsBase || []).map(a => a.nome)
      ].filter(Boolean))
    ].sort((a, b) => a.localeCompare(b, 'pt-BR'));

    previewWrap.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <h3 class="text-xs font-extrabold uppercase tracking-wider text-sky-300">2. Prévia da Importação — Conferir Antes de Publicar</h3>
          <p class="text-[11px] text-slate-400 mt-0.5 truncate max-w-2xl">Arquivo(s): ${esc(fileNames)}</p>
        </div>
        <button id="imp-cancel-preview" type="button" class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-slate-300 transition">Cancelar</button>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <div class="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
          <p class="text-[10px] font-bold uppercase text-slate-400">Abas Reconhecidas</p>
          <p class="text-lg font-extrabold text-white mt-0.5">${summary.sheets.length}</p>
        </div>
        <div class="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
          <p class="text-[10px] font-bold uppercase text-slate-400">Registros Humanos</p>
          <p class="text-lg font-extrabold text-cyan-300 mt-0.5">${totalHuman.toLocaleString('pt-BR')}</p>
        </div>
        <div class="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
          <p class="text-[10px] font-bold uppercase text-slate-400">BOT SERVICE ACCOUNT</p>
          <p class="text-lg font-extrabold text-violet-300 mt-0.5">${totalBot.toLocaleString('pt-BR')}</p>
          <p class="text-[10px] text-slate-500">Preservado p/ Humano × BOT</p>
        </div>
        <div class="rounded-lg border ${activeExcludedCount > 0 ? 'border-amber-600/60 bg-amber-950/20' : 'border-slate-800 bg-slate-950/70'} p-3">
          <p class="text-[10px] font-bold uppercase text-slate-400">Excluídos / Ignorados</p>
          <p class="text-lg font-extrabold ${activeExcludedCount > 0 ? 'text-amber-300' : 'text-slate-300'} mt-0.5">${activeExcludedCount.toLocaleString('pt-BR')}</p>
          <p class="text-[10px] text-slate-500">${restoredExcludedCount > 0 ? `${restoredExcludedCount} restaurado(s)` : 'Clique abaixo p/ analisar'}</p>
        </div>
        <div class="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
          <p class="text-[10px] font-bold uppercase text-slate-400">Meses Impactados</p>
          <p class="text-lg font-extrabold text-emerald-300 mt-0.5">${monthEstimates.length}</p>
        </div>
      </div>

      <!-- Detalhamento por Aba -->
      <div class="overflow-x-auto rounded-lg border border-slate-800">
        <table class="w-full text-left border-collapse text-xs">
          <thead>
            <tr class="bg-slate-800/70 text-[10px] uppercase text-slate-300">
              <th class="py-2 px-3">Relatório / Aba</th>
              <th class="py-2 px-3 text-right">Humanos</th>
              <th class="py-2 px-3 text-right">BOT</th>
              <th class="py-2 px-3 text-right">Ignorados</th>
              <th class="py-2 px-3">Período</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/80">
            ${summary.sheets.map(s => `
              <tr>
                <td class="py-2 px-3 font-bold text-white">${esc(s.label)}</td>
                <td class="py-2 px-3 text-right text-cyan-300 font-semibold">
                  ${(s.validHumanRows || 0).toLocaleString('pt-BR')}
                  ${(s.unratedRows || 0) > 0 ? `<div class="text-[10px] font-normal text-slate-400">(${s.unratedRows.toLocaleString('pt-BR')} sem nota "-")</div>` : ''}
                </td>
                <td class="py-2 px-3 text-right text-violet-300 font-semibold">${(s.botRows || 0).toLocaleString('pt-BR')}</td>
                <td class="py-2 px-3 text-right">
                  ${(s.skippedRows || 0) > 0
                    ? `<button type="button" data-filter-exc-sheet="${esc(s.label)}" class="text-amber-300 hover:text-amber-200 underline font-bold">${(s.skippedRows || 0).toLocaleString('pt-BR')} (ver)</button>`
                    : `<span class="text-slate-500">0</span>`}
                </td>
                <td class="py-2 px-3 text-slate-300">${s.minDate ? `${dayBR(s.minDate)} a ${dayBR(s.maxDate)}` : 'Configuração'}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>

      <!-- Agentes que seriam excluídos da Base ao importar AGENTES BASE -->
      ${removedAgents.length ? `
        <div class="rounded-xl border border-rose-600/50 bg-rose-950/20 p-3.5 space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p class="text-xs font-extrabold text-rose-200">
                ⚠ Agentes que seriam removidos da Base (${pendingRemovedAgents.length} pendente${pendingRemovedAgents.length === 1 ? '' : 's'} de ${removedAgents.length})
              </p>
              <p class="text-[11px] text-rose-200/80 mt-0.5">Estes agentes existem hoje no Firebase, mas não estão na planilha <em>AGENTES BASE</em> enviada. Clique em <strong>Restaurar</strong> para mantê-los antes de publicar.</p>
            </div>
            ${pendingRemovedAgents.length > 1 ? `
              <button id="imp-restore-all-removed-agents" type="button" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[11px] font-bold text-white transition">
                ↺ Restaurar Todos (${pendingRemovedAgents.length})
              </button>` : ''}
          </div>
          <div class="max-h-52 overflow-y-auto rounded-lg border border-rose-900/60 divide-y divide-rose-900/40 bg-slate-950/60">
            ${removedAgents.map(a => `
              <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                <div class="min-w-0">
                  <span class="font-bold text-white">${esc(a.nome)}</span>
                  <span class="ml-2 text-[11px] text-slate-400">${esc(a.funcao || 'Sem setor')}${a.lider ? ` • Líder: ${esc(a.lider)}` : ''}</span>
                </div>
                ${a.restored
                  ? `<span class="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-[10px] font-bold text-emerald-300">✓ Restaurado</span>`
                  : `<button type="button" data-restore-removed-agent="${esc(a.nome)}" class="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-[11px] font-bold text-white transition">↺ Restaurar</button>`}
              </div>`).join('')}
          </div>
        </div>` : ''}

      <!-- Painel de Análise & Restauração de Linhas Excluídas / Ignoradas -->
      ${excludedRows.length ? `
        <div id="imp-excluded-panel" class="rounded-xl border border-amber-700/50 bg-slate-950/70 p-3.5 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p class="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                Análise de Linhas Ignoradas / Excluídas (${activeExcludedCount.toLocaleString('pt-BR')} ignorada${activeExcludedCount === 1 ? '' : 's'}${restoredExcludedCount > 0 ? ` • ${restoredExcludedCount} restaurada(s)` : ''})
              </p>
              <p class="text-[11px] text-slate-400 mt-0.5">
                Veja exatamente qual linha, quem e o motivo pelo qual não entrou na importação. Clique em <strong class="text-sky-300">Ver linha</strong> para inspecionar todas as colunas da planilha ou em <strong class="text-emerald-300">Restaurar</strong> para corrigir e incluir antes de publicar.${summary.excludedOverflow > 0 ? ` <span class="text-amber-300">(+${summary.excludedOverflow.toLocaleString('pt-BR')} linhas extras além do limite de exibição de 2.000)</span>` : ''}
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              <button id="imp-export-excluded-btn" type="button" class="px-2.5 py-1 rounded-lg bg-emerald-950/60 hover:bg-emerald-900/60 border border-emerald-700/60 text-[11px] font-semibold text-emerald-200 transition">
                ⬇ Exportar Excluídos (.xlsx)
              </button>
              <button id="imp-toggle-excluded-btn" type="button" class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-slate-200 transition">
                ${excludedUi.open ? 'Ocultar lista' : 'Mostrar lista'}
              </button>
            </div>
          </div>

          ${excludedUi.open ? `
            <datalist id="imp-restore-agents-list">
              ${knownAgentsForRestore.map(n => `<option value="${esc(n)}"></option>`).join('')}
            </datalist>
            <div class="flex flex-wrap items-center gap-2">
              <select id="imp-exc-sheet-filter" class="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100">
                <option value="all">Todas as abas (${excludedRows.length})</option>
                ${sheetOptions.map(sh => `<option value="${esc(sh)}" ${excludedUi.sheetFilter === sh ? 'selected' : ''}>${esc(sh)}</option>`).join('')}
              </select>
              <select id="imp-exc-reason-filter" class="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100">
                <option value="all">Todos os motivos</option>
                ${reasonOptions.map(rs => `<option value="${esc(rs)}" ${excludedUi.reasonFilter === rs ? 'selected' : ''}>${esc(rs)}</option>`).join('')}
              </select>
              <input id="imp-exc-search" type="text" value="${esc(excludedUi.search)}" placeholder="Filtrar por agente, data ou nº da linha..."
                class="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500" />
              <span class="text-[11px] text-slate-400 font-semibold">${filteredExcluded.length.toLocaleString('pt-BR')} exibida(s)</span>
            </div>

            ${!visibleExcluded.length ? `
              <div class="rounded-lg border border-slate-800 bg-slate-900/60 p-4 text-center text-xs text-slate-400">Nenhuma linha excluída corresponde a este filtro.</div>
            ` : `
              <div class="overflow-x-auto rounded-lg border border-slate-800 max-h-[30rem] overflow-y-auto">
                <table class="w-full text-left border-collapse text-xs">
                  <thead class="sticky top-0 z-10 bg-slate-900 border-b border-slate-800 text-[10px] uppercase text-slate-400">
                    <tr>
                      <th class="py-2 px-2.5">Aba / Linha</th>
                      <th class="py-2 px-2.5">Quem (Agente)</th>
                      <th class="py-2 px-2.5">Data</th>
                      <th class="py-2 px-2.5">Motivo da Exclusão</th>
                      <th class="py-2 px-2.5">Detalhes</th>
                      <th class="py-2 px-2.5 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-800/70">
                    ${visibleExcluded.map(it => {
                      const isEditing = excludedUi.editingId === it.id && !it.restored;
                      const isInspecting = excludedUi.inspectingId === it.id;
                      const needsQty = it.type === 'ligRecebida' || it.type === 'ligEfetuada';
                      const needsScore = it.type === 'ligNota' || it.type === 'chatNota';

                      let inspectRowHtml = '';
                      if (isInspecting) {
                        const rawRow = Array.isArray(it.rawRow) ? it.rawRow : [];
                        const headers = Array.isArray(it.headers) ? it.headers : [];
                        const totalCols = Math.max(rawRow.length, headers.length);
                        const cells = [];
                        for (let cIdx = 0; cIdx < totalCols; cIdx++) {
                          const letter = colIndexToLetter(cIdx);
                          const headerText = String(headers[cIdx] ?? '').trim() || `Coluna ${letter}`;
                          const formatted = formatRawCellForInspect(rawRow[cIdx]);
                          const role = getColRoleLabel(cIdx, it.colMap);
                          cells.push({ cIdx, letter, headerText, formatted, role });
                        }
                        const filledCount = cells.filter(c => !c.formatted.isEmpty).length;
                        const hiddenEmptyCount = cells.filter(c => c.formatted.isEmpty && !c.role).length;
                        const displayedCells = excludedUi.showEmptyCols
                          ? cells
                          : cells.filter(c => !c.formatted.isEmpty || Boolean(c.role));

                        inspectRowHtml = `
                          <tr class="bg-slate-950/95">
                            <td colspan="6" class="p-3 border-t border-sky-500/40">
                              <div class="space-y-2.5">
                                <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800">
                                  <div class="flex flex-wrap items-center gap-2">
                                    <span class="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-500/35 text-[11px] font-bold font-mono text-sky-300">
                                      Linha ${it.rowNum} • ${esc(it.sheetLabel)}
                                    </span>
                                    <span class="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-[10px] font-bold text-amber-200">
                                      ${esc(it.reason)}
                                    </span>
                                    <span class="text-[11px] text-slate-400">
                                      ${filledCount} preenchida(s) de ${totalCols} coluna(s)
                                    </span>
                                  </div>
                                  <div class="flex flex-wrap items-center gap-1.5">
                                    ${hiddenEmptyCount > 0 ? `
                                      <button type="button" data-toggle-empty-cols="1" class="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-slate-300 transition">
                                        ${excludedUi.showEmptyCols ? 'Ocultar colunas vazias' : `Mostrar ${hiddenEmptyCount} coluna(s) vazia(s)`}
                                      </button>` : ''}
                                    ${!it.restored && it.recoverable ? `
                                      <button type="button" data-open-restore-row="${esc(it.id)}" class="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-[11px] font-bold text-white transition">
                                        ↺ Restaurar esta linha
                                      </button>` : ''}
                                    <button type="button" data-inspect-row="${esc(it.id)}" class="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-slate-300 transition">
                                      ✕ Fechar
                                    </button>
                                  </div>
                                </div>

                                ${!totalCols ? `
                                  <p class="text-[11px] text-slate-400 italic">Conteúdo bruto desta linha não está disponível.</p>
                                ` : `
                                  <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                                    ${displayedCells.map(c => {
                                      const isProblemKey = Boolean(c.role) && c.formatted.isEmpty;
                                      const cardCls = isProblemKey
                                        ? 'border-amber-600/60 bg-amber-950/20'
                                        : c.role
                                          ? 'border-sky-800/60 bg-sky-950/20'
                                          : 'border-slate-800 bg-slate-900/70';
                                      return `
                                        <div class="rounded-lg border ${cardCls} px-2.5 py-1.5 space-y-0.5">
                                          <div class="flex items-center justify-between gap-1.5">
                                            <span class="text-[10px] font-semibold text-slate-400 truncate" title="${esc(c.headerText)}">
                                              <span class="font-mono text-sky-400 font-bold mr-1">${esc(c.letter)}</span>${esc(c.headerText)}
                                            </span>
                                            ${c.role ? `<span class="px-1.5 py-0.2 rounded text-[9px] font-bold uppercase shrink-0 ${isProblemKey ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40' : 'bg-sky-500/15 text-sky-300 border border-sky-500/30'}">${esc(c.role)}</span>` : ''}
                                          </div>
                                          <p class="text-[11px] break-words ${c.formatted.isEmpty ? (isProblemKey ? 'text-amber-300 italic font-semibold' : 'text-slate-500 italic') : 'text-slate-100 font-medium'}">
                                            ${esc(c.formatted.text)}
                                          </p>
                                          ${c.formatted.sub ? `<p class="text-[10px] font-mono text-slate-500">${esc(c.formatted.sub)}</p>` : ''}
                                        </div>`;
                                    }).join('')}
                                  </div>
                                `}
                              </div>
                            </td>
                          </tr>`;
                      }

                      return `
                        <tr class="${it.restored ? 'bg-emerald-950/15' : isInspecting ? 'bg-sky-950/25' : 'hover:bg-slate-800/40'}">
                          <td class="py-2 px-2.5 whitespace-nowrap font-mono text-[11px] text-sky-300">
                            ${esc(it.sheetLabel)}
                            <button type="button" data-inspect-row="${esc(it.id)}" title="Clique para ver todas as colunas da linha ${it.rowNum}"
                              class="ml-1 px-1.5 py-0.5 rounded bg-slate-800 hover:bg-sky-600/30 border border-slate-700 hover:border-sky-500/50 text-[10px] font-bold text-slate-200 transition">
                              L${it.rowNum}
                            </button>
                          </td>
                          <td class="py-2 px-2.5 font-semibold text-white max-w-[180px] truncate" title="${esc(it.rawAgent || '(vazio)')}">${esc(it.rawAgent || '(vazio)')}</td>
                          <td class="py-2 px-2.5 whitespace-nowrap text-slate-300 font-mono text-[11px]">${esc(it.rawDate || '—')}</td>
                          <td class="py-2 px-2.5">
                            <span class="inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-bold bg-amber-500/15 text-amber-200 border-amber-500/35">${esc(it.reason)}</span>
                          </td>
                          <td class="py-2 px-2.5 text-[11px] text-slate-400 max-w-[200px] truncate" title="${esc(it.rawExtra || '')}">${esc(it.rawExtra || '—')}</td>
                          <td class="py-2 px-2.5 text-right whitespace-nowrap">
                            <div class="inline-flex items-center justify-end gap-1.5">
                              <button type="button" data-inspect-row="${esc(it.id)}"
                                class="px-2 py-1 rounded ${isInspecting ? 'bg-sky-500/25 border-sky-400/60 text-sky-200' : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'} border text-[11px] font-semibold transition">
                                ${isInspecting ? 'Ocultar' : 'Ver linha'}
                              </button>
                              ${it.restored
                                ? `<span class="inline-flex items-center px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-[10px] font-bold text-emerald-300">✓ Restaurado</span>`
                                : it.recoverable
                                  ? `<button type="button" data-open-restore-row="${esc(it.id)}" class="px-2.5 py-1 rounded bg-emerald-600/90 hover:bg-emerald-500 text-[11px] font-bold text-white transition">↺ Restaurar</button>`
                                  : `<span class="text-[10px] text-slate-500 px-1">Sistema</span>`}
                            </div>
                          </td>
                        </tr>
                        ${inspectRowHtml}
                        ${isEditing ? `
                          <tr class="bg-slate-900/95">
                            <td colspan="6" class="p-3 border-t border-emerald-700/40">
                              <div class="flex flex-wrap items-end gap-2" data-restore-form="${esc(it.id)}">
                                ${it.type !== 'agentesBase' ? `
                                  <div>
                                    <label class="block text-[10px] font-bold uppercase text-slate-400 mb-0.5">Data *</label>
                                    <input type="date" data-rf="iso" value="${esc(it.parsedIso || '')}"
                                      class="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-white" />
                                  </div>` : ''}
                                <div class="flex-1 min-w-[170px]">
                                  <label class="block text-[10px] font-bold uppercase text-slate-400 mb-0.5">Agente *</label>
                                  <input type="text" list="imp-restore-agents-list" data-rf="agent" value="${esc(it.rawAgent === '(vazio)' ? '' : (it.rawAgent || ''))}" placeholder="Nome oficial do agente..."
                                    class="w-full px-2.5 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-white" />
                                </div>
                                ${it.type === 'agentesBase' ? `
                                  <div>
                                    <label class="block text-[10px] font-bold uppercase text-slate-400 mb-0.5">Setor / Status</label>
                                    <select data-rf="funcao" class="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-white">
                                      <option value="HELPDESK">HELPDESK</option>
                                      <option value="TELEOPERADOR">TELEOPERADOR</option>
                                      <option value="SUCESSO DO CLIENTE">SUCESSO DO CLIENTE</option>
                                      <option value="MADRUGADA">MADRUGADA</option>
                                      <option value="ANALISTA">ANALISTA</option>
                                      <option value="LÍDER DE ATENDIMENTO">LÍDER DE ATENDIMENTO</option>
                                      <option value="SUPERVISOR">SUPERVISOR</option>
                                      <option value="EX-FUNCIONÁRIO">EX-FUNCIONÁRIO</option>
                                    </select>
                                  </div>` : ''}
                                ${needsQty ? `
                                  <div class="w-24">
                                    <label class="block text-[10px] font-bold uppercase text-slate-400 mb-0.5">Qtd *</label>
                                    <input type="number" min="1" step="1" data-rf="qty" value="${esc(Number(it.rawQty) > 0 ? it.rawQty : '1')}"
                                      class="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-white" />
                                  </div>` : ''}
                                ${needsScore ? `
                                  <div class="w-24">
                                    <label class="block text-[10px] font-bold uppercase text-slate-400 mb-0.5">Nota (1–5)${it.type === 'ligNota' ? ' *' : ''}</label>
                                    <input type="number" min="1" max="5" step="0.1" data-rf="score" value="${esc(it.rawScore || '')}"
                                      class="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-white" />
                                  </div>` : ''}
                                <div class="flex items-center gap-1.5">
                                  <button type="button" data-confirm-restore-row="${esc(it.id)}" class="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white transition">✓ Confirmar</button>
                                  <button type="button" data-cancel-restore-row="1" class="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 transition">Cancelar</button>
                                </div>
                              </div>
                            </td>
                          </tr>` : ''}`;
                    }).join('')}
                  </tbody>
                </table>
              </div>
              ${filteredExcluded.length > visibleExcluded.length ? `
                <div class="text-center pt-1">
                  <button id="imp-exc-load-more" type="button" class="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-slate-200 transition">
                    Mostrar mais (${Math.min(50, filteredExcluded.length - visibleExcluded.length)} de ${filteredExcluded.length - visibleExcluded.length} restantes)
                  </button>
                </div>` : ''}
            `}
          ` : ''}
        </div>` : ''}

      ${monthEstimates.length ? `
        <div class="space-y-1.5">
          <p class="text-[11px] font-bold uppercase tracking-wider text-slate-300">Tamanho Estimado no Firebase (Limite: 1.000 KB/mês)</p>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            ${monthEstimates.map(m => `
              <div class="rounded-lg border ${m.overLimit ? 'border-rose-600 bg-rose-950/30' : 'border-slate-800 bg-slate-950/60'} p-2.5 text-[11px] space-y-1">
                <div class="flex items-center justify-between">
                  <span class="font-extrabold text-white">${esc(fmtYM(m.ym))}</span>
                  <span class="font-mono font-bold ${m.overLimit ? 'text-rose-300' : 'text-emerald-300'}">${m.kb} KB</span>
                </div>
                <p class="text-[10px] text-slate-400 truncate">Blocos: ${esc(m.blocks.map(b => BI_BLOCKS[b]?.label || b).join(', '))}</p>
                ${m.ticketsCount ? `<p class="text-[10px] text-sky-300">${m.ticketsCount.toLocaleString('pt-BR')} tickets avaliados (humanos)</p>` : ''}
              </div>`).join('')}
          </div>
        </div>` : ''}

      ${allUnmapped.length ? `
        <div class="rounded-lg border border-amber-700/60 bg-amber-950/30 p-3 text-[11px] text-amber-200">
          <strong>Aviso (${allUnmapped.length} nomes fora do AGENTES BASE):</strong> ${esc(allUnmapped.slice(0, 12).join(', '))}${allUnmapped.length > 12 ? ` e +${allUnmapped.length - 12}...` : ''}. Eles ainda serão salvos, mas se forem aliases novos atualize a aba <em>AGENTES BASE</em>.
        </div>` : ''}

      ${summary.ignoredSheets.length ? `
        <p class="text-[11px] text-slate-500">Abas ignoradas automaticamente (fórmulas/auxiliares): ${esc(summary.ignoredSheets.join(', '))}</p>` : ''}

      <!-- Modo de Gravação -->
      <div class="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-3">
        <p class="text-xs font-extrabold uppercase tracking-wider text-slate-200">3. Como gravar no Firebase?</p>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          <label class="flex items-start gap-2.5 rounded-lg border border-sky-500/50 bg-sky-950/20 p-3 cursor-pointer">
            <input type="radio" name="imp-mode" value="merge" checked class="mt-0.5 accent-sky-400" />
            <div>
              <p class="text-xs font-bold text-white">Mesclar (Atualizar dias do arquivo)</p>
              <p class="text-[11px] text-slate-400 mt-0.5">Ideal para atualizações diárias/semanais. Substitui apenas os dias presentes neste arquivo e mantém o resto do mês intacto.</p>
            </div>
          </label>
          <label class="flex items-start gap-2.5 rounded-lg border border-slate-700 bg-slate-900/60 p-3 cursor-pointer">
            <input type="radio" name="imp-mode" value="replace_block" class="mt-0.5 accent-amber-400" />
            <div class="space-y-1.5 flex-1">
              <p class="text-xs font-bold text-amber-300">Substituir Bloco Inteiro no Mês</p>
              <p class="text-[11px] text-slate-400">Apaga o bloco antigo do mês e grava apenas os novos dados (ideal para trocar PABX antigo pela plataforma Native).</p>
              <select id="imp-replace-group" class="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-[11px] text-slate-100">
                <option value="detected">Substituir apenas os blocos presentes no arquivo</option>
                <option value="ligacoes">Substituir TODAS as Ligações (Recebida, Efetuada, Tabulação, Nota)</option>
                <option value="chat">Substituir Chat (Chat + Chat Nota)</option>
                <option value="hubsoft">Substituir Hubsoft</option>
              </select>
            </div>
          </label>
        </div>

        <div class="flex flex-wrap items-center justify-end gap-2 pt-1">
          <button id="imp-publish-btn" type="button" ${hasOverLimit ? 'disabled' : ''} class="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 text-xs font-extrabold transition shadow-lg shadow-sky-500/20">
            ⚡ Publicar no Firebase
          </button>
        </div>
      </div>
    `;

    previewWrap.classList.remove('hidden');

    previewWrap.querySelector('#imp-cancel-preview')?.addEventListener('click', () => {
      pendingPayload = null;
      selectedFilesMeta = [];
      fileInputEl.value = '';
      excludedUi.editingId = '';
      excludedUi.inspectingId = '';
      excludedUi.showEmptyCols = false;
      excludedUi.sheetFilter = 'all';
      excludedUi.reasonFilter = 'all';
      excludedUi.search = '';
      excludedUi.limit = 25;
      renderPreview();
      hideFeedback();
    });

    previewWrap.querySelector('#imp-publish-btn')?.addEventListener('click', handlePublish);
    previewWrap.querySelector('#imp-export-excluded-btn')?.addEventListener('click', exportExcludedRowsToXlsx);
    previewWrap.querySelector('#imp-toggle-excluded-btn')?.addEventListener('click', () => {
      excludedUi.open = !excludedUi.open;
      renderPreview();
    });
    previewWrap.querySelector('#imp-exc-sheet-filter')?.addEventListener('change', (e) => {
      excludedUi.sheetFilter = e.target.value;
      excludedUi.limit = 25;
      renderPreview();
    });
    previewWrap.querySelector('#imp-exc-reason-filter')?.addEventListener('change', (e) => {
      excludedUi.reasonFilter = e.target.value;
      excludedUi.limit = 25;
      renderPreview();
    });
    previewWrap.querySelector('#imp-exc-search')?.addEventListener('input', (e) => {
      excludedUi.search = e.target.value;
      excludedUi.limit = 25;
      const pos = e.target.selectionStart;
      renderPreview();
      const nextInp = previewWrap.querySelector('#imp-exc-search');
      if (nextInp) {
        nextInp.focus();
        try { nextInp.setSelectionRange(pos, pos); } catch { /* noop */ }
      }
    });
    previewWrap.querySelector('#imp-exc-load-more')?.addEventListener('click', () => {
      excludedUi.limit += 50;
      renderPreview();
    });
    previewWrap.querySelector('#imp-restore-all-removed-agents')?.addEventListener('click', () => {
      let count = 0;
      (pendingPayload.summary?.removedAgentsFromBase || []).forEach(a => {
        if (!a.restored && restoreRemovedAgentInPayload(pendingPayload, a.nome)) count++;
      });
      if (count > 0) {
        showPortalToast(`${count} agente(s) restaurado(s) na prévia!`, 'ok');
        renderPreview();
      }
    });

    previewWrap.querySelectorAll('[data-filter-exc-sheet]').forEach(btn => {
      btn.addEventListener('click', () => {
        excludedUi.open = true;
        excludedUi.sheetFilter = btn.dataset.filterExcSheet || 'all';
        excludedUi.limit = 25;
        renderPreview();
        previewWrap.querySelector('#imp-excluded-panel')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    });

    previewWrap.querySelectorAll('[data-restore-removed-agent]').forEach(btn => {
      btn.addEventListener('click', () => {
        const agName = btn.dataset.restoreRemovedAgent;
        if (restoreRemovedAgentInPayload(pendingPayload, agName)) {
          showPortalToast(`Agente ${agName} restaurado na prévia!`, 'ok');
          renderPreview();
        }
      });
    });

    previewWrap.querySelectorAll('[data-inspect-row]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.inspectRow || '';
        excludedUi.inspectingId = excludedUi.inspectingId === id ? '' : id;
        renderPreview();
      });
    });

    previewWrap.querySelectorAll('[data-toggle-empty-cols]').forEach(btn => {
      btn.addEventListener('click', () => {
        excludedUi.showEmptyCols = !excludedUi.showEmptyCols;
        renderPreview();
      });
    });

    previewWrap.querySelectorAll('[data-open-restore-row]').forEach(btn => {
      btn.addEventListener('click', () => {
        excludedUi.editingId = btn.dataset.openRestoreRow || '';
        renderPreview();
      });
    });

    previewWrap.querySelectorAll('[data-cancel-restore-row]').forEach(btn => {
      btn.addEventListener('click', () => {
        excludedUi.editingId = '';
        renderPreview();
      });
    });

    previewWrap.querySelectorAll('[data-confirm-restore-row]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.confirmRestoreRow;
        const formBox = previewWrap.querySelector(`[data-restore-form="${CSS.escape(id)}"]`);
        if (!formBox) return;
        const overrides = {
          iso: formBox.querySelector('[data-rf="iso"]')?.value?.trim() || '',
          agentName: formBox.querySelector('[data-rf="agent"]')?.value?.trim() || '',
          funcao: formBox.querySelector('[data-rf="funcao"]')?.value?.trim() || '',
          qty: formBox.querySelector('[data-rf="qty"]')?.value?.trim() || '',
          score: formBox.querySelector('[data-rf="score"]')?.value?.trim() || ''
        };
        try {
          restoreExcludedRowInPayload(pendingPayload, id, overrides);
          excludedUi.editingId = '';
          showPortalToast('Linha restaurada! Será incluída ao publicar no Firebase.', 'ok');
          renderPreview();
        } catch (err) {
          showPortalToast(err.message || 'Não foi possível restaurar a linha.', 'error');
        }
      });
    });
  }

  async function refreshInventory(force = false) {
    try {
      const [cfg, man] = await Promise.all([getBiConfig(force), getBiManifest(force)]);
      if (disposed) return;
      currentConfig = cfg;
      currentManifest = man || { months: {} };
      renderTopStats();
      renderMonthsInventory();
      renderAgentsManager();
    } catch (err) {
      if (disposed) return;
      monthsListEl.innerHTML = `<div class="rounded-lg border border-rose-800 bg-rose-950/40 p-4 text-xs text-rose-200">Erro ao consultar Firebase: ${esc(err.message)}. Verifique se as Regras do Firestore para <code>bi_config</code> e <code>bi_mensal</code> já foram aplicadas.</div>`;
    }
  }

  async function handleFiles(fileList) {
    if (busy || !fileList?.length) return;
    busy = true;
    hideFeedback();
    pendingPayload = null;
    renderPreview();

    const files = [...fileList];
    selectedFilesMeta = files.map(f => ({ name: f.name, size: f.size }));

    try {
      setProgress(true, 'Carregando leitor Excel (SheetJS)...', 8);
      const XLSX = await ensureXLSX();
      if (disposed) return;

      const forcedType = forceTypeEl.value === 'auto' ? null : forceTypeEl.value;
      const sheetsInput = [];

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setProgress(true, `Lendo arquivo ${file.name} (${i + 1}/${files.length})...`, 12 + (i / files.length) * 35);
        await new Promise(r => setTimeout(r, 10));

        const buf = await file.arrayBuffer();
        if (disposed) return;

        const wb = XLSX.read(buf, {
          type: 'array',
          dense: true,
          cellDates: false,
          cellStyles: false,
          cellHTML: false,
          cellFormula: false
        });

        for (const sheetName of wb.SheetNames) {
          if (/formula/i.test(sheetName)) continue;
          const ws = wb.Sheets[sheetName];
          if (!ws) continue;
          const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true });
          if (rows && rows.length >= 2) {
            sheetsInput.push({
              sheetName: wb.SheetNames.length === 1 ? `${file.name} :: ${sheetName}` : sheetName,
              rows,
              forcedType
            });
          }
        }
      }

      if (!sheetsInput.length) {
        showFeedback('warn', 'Nenhuma planilha com dados válidos foi encontrada nos arquivos enviados.');
        setProgress(false);
        busy = false;
        return;
      }

      const existingCfg = currentConfig || (await getBiConfig(false));
      const payload = await parseWorkbookToBiPayload(sheetsInput, existingCfg, (msg, ratio = 0.5) => {
        if (!disposed) setProgress(true, msg, 50 + ratio * 45);
      });

      if (disposed) return;
      if (!payload.summary.sheets.length) {
        showFeedback('warn', 'Não foi possível identificar automaticamente o tipo do relatório. Selecione manualmente em <strong>Tipo do arquivo</strong> e tente novamente.');
        setProgress(false);
        busy = false;
        return;
      }

      pendingPayload = payload;
      excludedUi.open = true;
      excludedUi.sheetFilter = 'all';
      excludedUi.reasonFilter = 'all';
      excludedUi.search = '';
      excludedUi.limit = 25;
      excludedUi.editingId = '';
      excludedUi.inspectingId = '';
      excludedUi.showEmptyCols = false;
      setProgress(false);
      renderPreview();
      const excCnt = (payload.summary?.excludedRows || []).length;
      const remAgCnt = (payload.summary?.removedAgentsFromBase || []).length;
      const extraHint = (excCnt > 0 || remAgCnt > 0)
        ? ` Foram detectadas <strong>${excCnt} linha(s) ignorada(s)</strong>${remAgCnt > 0 ? ` e <strong>${remAgCnt} agente(s) removido(s) da base</strong>` : ''} — você pode analisar e restaurar abaixo antes de publicar.`
        : '';
      showFeedback('ok', `Arquivo lido com sucesso!${extraHint} Confira o resumo abaixo e clique em <strong>⚡ Publicar no Firebase</strong>.`);
    } catch (err) {
      if (!disposed) {
        setProgress(false);
        showFeedback('err', `<strong>Erro ao ler arquivo:</strong> ${esc(err.message || String(err))}`);
      }
    } finally {
      busy = false;
    }
  }

  async function handlePublish() {
    if (busy || !pendingPayload) return;
    busy = true;
    hideFeedback();

    const mode = previewWrap.querySelector('input[name="imp-mode"]:checked')?.value || 'merge';
    const replaceGroup = previewWrap.querySelector('#imp-replace-group')?.value || 'detected';
    const btn = previewWrap.querySelector('#imp-publish-btn');
    if (btn) btn.disabled = true;

    try {
      const actor = { uid: userUid, name: userName, email: userEmail, role: userRole };
      const res = await publishBiPayloadToFirestore(pendingPayload, {
        mode,
        replaceGroup,
        actor,
        onProgress: (msg, ratio = 0.5) => {
          if (!disposed) setProgress(true, msg, Math.round(ratio * 100));
        }
      });

      if (disposed) return;
      clearReportCaches();

      const monthsText = res.writtenMonths.map(m => `${fmtYM(m.ym)} (${m.kb} KB)`).join(', ');
      logLeaderAction({
        db,
        module: 'importacao_bi',
        action: 'import',
        summary: `Importação BI publicada no Firebase (${mode === 'replace_block' ? 'Substituir bloco' : 'Mesclar'})`,
        details: `Arquivos: ${selectedFilesMeta.map(f => f.name).join(', ')} | Meses: ${monthsText || 'Apenas Config'}`,
        target: res.writtenMonths.map(m => m.ym).join(', ') || 'bi_config',
        actor
      });

      pendingPayload = null;
      selectedFilesMeta = [];
      fileInputEl.value = '';
      renderPreview();
      setProgress(false);
      showFeedback('ok', `<strong>Publicado no Firebase com sucesso!</strong> ${monthsText ? `Meses atualizados: ${esc(monthsText)}.` : 'Configurações atualizadas.'} Os relatórios e o painel inicial já estão usando os dados instantâneos.`);
      await refreshInventory(true);
    } catch (err) {
      if (!disposed) {
        setProgress(false);
        if (btn) btn.disabled = false;
        showFeedback('err', `<strong>Falha ao publicar no Firebase:</strong> ${esc(err.message || String(err))}`);
      }
    } finally {
      busy = false;
    }
  }

  // Eventos de Upload (Click & Drag-and-drop)
  dropzoneEl.addEventListener('click', () => { if (!busy) fileInputEl.click(); });
  fileInputEl.addEventListener('change', () => {
    if (fileInputEl.files?.length) handleFiles(fileInputEl.files);
  });

  ['dragenter', 'dragover'].forEach(ev => {
    dropzoneEl.addEventListener(ev, e => {
      e.preventDefault();
      dropzoneEl.classList.add('border-sky-400', 'bg-sky-950/20');
    });
  });
  ['dragleave', 'drop'].forEach(ev => {
    dropzoneEl.addEventListener(ev, e => {
      e.preventDefault();
      dropzoneEl.classList.remove('border-sky-400', 'bg-sky-950/20');
    });
  });
  dropzoneEl.addEventListener('drop', e => {
    const files = e.dataTransfer?.files;
    if (files?.length) handleFiles(files);
  });

  container.querySelector('#imp-refresh-btn').addEventListener('click', () => refreshInventory(true));

  // Modal e Botões de Exportação (.xlsx)
  const openExportModal = () => {
    syncExportModalMonths();
    setExportStatus('', false);
    exportModal?.classList.remove('hidden');
  };
  const closeExportModal = () => {
    exportModal?.classList.add('hidden');
  };
  openExportBtn?.addEventListener('click', openExportModal);
  agentsExportBtn?.addEventListener('click', () => exportBaseToXlsx());
  container.querySelector('#imp-export-modal-close')?.addEventListener('click', closeExportModal);
  exportModal?.addEventListener('click', e => {
    if (e.target === exportModal) closeExportModal();
  });
  container.querySelector('#imp-exp-base-btn')?.addEventListener('click', () => exportBaseToXlsx());
  container.querySelector('#imp-exp-month-btn')?.addEventListener('click', () => {
    const ymVal = expMonthSelectEl?.value || '';
    exportMonthsToXlsx(ymVal, false);
  });
  container.querySelector('#imp-exp-all-btn')?.addEventListener('click', () => {
    exportMonthsToXlsx('__ALL__', true);
  });

  monthsListEl.addEventListener('click', async e => {
    const expBtn = e.target.closest('.imp-exp-month-card-btn');
    if (expBtn && !busy) {
      exportMonthsToXlsx(expBtn.dataset.expYm, false);
      return;
    }

    const btn = e.target.closest('.imp-del-btn');
    if (!btn || busy) return;
    const ym = btn.dataset.delYm;
    const grp = btn.dataset.delGroup;
    const label = grp === 'ligacoes' ? `apenas os dados de LIGAÇÕES de ${fmtYM(ym)}` : `TODOS os dados de ${fmtYM(ym)} do Firebase`;
    if (!window.confirm(`Deseja realmente remover ${label}?\n(Os gráficos voltarão a consultar o Google Sheets automaticamente para este período.)`)) return;

    busy = true;
    hideFeedback();
    try {
      const actor = { uid: userUid, name: userName, email: userEmail, role: userRole };
      setProgress(true, `Removendo ${label}...`, 60);
      await deleteBiMonthOrBlock(ym, grp, actor);
      if (disposed) return;
      clearReportCaches();
      logLeaderAction({
        db,
        module: 'importacao_bi',
        action: 'delete',
        summary: `Removido ${label} do BI Firebase`,
        target: ym,
        actor
      });
      setProgress(false);
      showFeedback('ok', `Removido com sucesso: ${esc(label)}.`);
      await refreshInventory(true);
    } catch (err) {
      if (!disposed) {
        setProgress(false);
        showFeedback('err', `<strong>Erro ao remover:</strong> ${esc(err.message || String(err))}`);
      }
    } finally {
      busy = false;
    }
  });

  // ---------- Gerenciador Direto da Base de Agentes (BI) ----------

  function showAgentsFeedback(type, msg) {
    const styles = {
      ok: 'border border-emerald-700/70 bg-emerald-950/40 text-emerald-200',
      warn: 'border border-amber-700/70 bg-amber-950/40 text-amber-200',
      err: 'border border-rose-700/70 bg-rose-950/40 text-rose-200'
    };
    agentsFeedbackEl.className = `rounded-lg p-2.5 text-xs ${styles[type] || styles.warn}`;
    agentsFeedbackEl.innerHTML = msg;
    agentsFeedbackEl.classList.remove('hidden');
  }

  function hideAgentsFeedback() {
    agentsFeedbackEl.classList.add('hidden');
  }

  function classifyAgentSector(funcao) {
    if (isInactiveAgent({ funcao })) return 'inativo';
    const f = norm(funcao || '');
    if (f.includes('help') || f.includes('suporte')) return 'helpdesk';
    if (f.includes('tele') || f.includes('call') || f.includes('fone') || f.includes('ligac')) return 'teleoperadores';
    if (f.includes('sucesso') || f === 'cs') return 'sucesso_cliente';
    if (f.includes('madrug')) return 'madrugada';
    if (f.includes('analist')) return 'analista';
    if (f.includes('lider') || f.includes('superv') || f.includes('gest')) return 'lideranca';
    return 'outros';
  }

  function getAliasesForAgent(agentName) {
    const nTarget = norm(agentName);
    const aliasesMap = currentConfig?.aliases || {};
    const out = [];
    Object.entries(aliasesMap).forEach(([k, val]) => {
      if (norm(val) === nTarget && norm(k) !== nTarget) {
        out.push(k);
      }
    });
    return out.sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }

  function getPhotoForAgent(agentName) {
    const nTarget = norm(agentName);
    const list = currentConfig?.fotosAgentes || [];
    const hit = list.find(f => norm(f.agente) === nTarget);
    return hit?.imagem || '';
  }

  function updatePhotoPreview(rawUrl, fallbackName = '') {
    const url = normalizeBiImageUrl(rawUrl || '');
    const initials = String(fallbackName || '?')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(p => p[0]?.toUpperCase() || '')
      .join('') || '?';
    agPhotoPreviewEl.textContent = initials;
    if (!url) return;
    const img = document.createElement('img');
    img.src = url;
    img.alt = '';
    img.className = 'w-full h-full object-cover object-center';
    img.addEventListener('error', () => {
      agPhotoPreviewEl.textContent = initials;
    });
    agPhotoPreviewEl.innerHTML = '';
    agPhotoPreviewEl.appendChild(img);
  }

  const DEFAULT_SECTORS = [
    'HELPDESK',
    'TELEOPERADOR',
    'SUCESSO DO CLIENTE',
    'MADRUGADA',
    'ANALISTA',
    'LÍDER DE ATENDIMENTO',
    'SUPERVISOR',
    'EX-FUNCIONÁRIO'
  ];

  const DEFAULT_LEADERS = ['MICAEL', 'LEONARDO', 'WILL', 'LUCAS GABRIEL'];

  function populateAgentModalDropdowns(selectedFuncao = '', selectedLider = '') {
    const allAgents = Array.isArray(currentConfig?.agentsBase) ? currentConfig.agentsBase : [];

    // 1) Setor / Status
    const sectorMap = new Map();
    DEFAULT_SECTORS.forEach(s => sectorMap.set(norm(s), s));
    allAgents.forEach(a => {
      const f = String(a?.funcao || '').trim();
      const nf = norm(f);
      if (f && f !== '-' && !sectorMap.has(nf)) sectorMap.set(nf, f);
    });
    const sectorList = [...sectorMap.values()];
    agFuncaoSelectEl.innerHTML = [
      ...sectorList.map(s => `<option value="${esc(s)}">${esc(s)}</option>`),
      '<option value="__CUSTOM__">Outro (digitar manualmente)...</option>'
    ].join('');

    const targetFunc = String(selectedFuncao || '').trim();
    const matchedFunc = targetFunc ? sectorMap.get(norm(targetFunc)) : '';
    if (matchedFunc) {
      agFuncaoSelectEl.value = matchedFunc;
      agFuncaoCustomEl.value = '';
      agFuncaoCustomEl.classList.add('hidden');
      agFuncaoCustomEl.required = false;
    } else if (targetFunc) {
      agFuncaoSelectEl.value = '__CUSTOM__';
      agFuncaoCustomEl.value = targetFunc;
      agFuncaoCustomEl.classList.remove('hidden');
      agFuncaoCustomEl.required = true;
    } else {
      agFuncaoSelectEl.value = 'EX-FUNCIONÁRIO';
      agFuncaoCustomEl.value = '';
      agFuncaoCustomEl.classList.add('hidden');
      agFuncaoCustomEl.required = false;
    }

    // 2) Liderança / Equipe
    const leaderMap = new Map();
    DEFAULT_LEADERS.forEach(l => leaderMap.set(norm(l), l));
    allAgents.forEach(a => {
      const l = String(a?.lider || '').trim();
      const nl = norm(l);
      if (l && l !== '-' && !leaderMap.has(nl)) leaderMap.set(nl, l);
    });
    const leaderList = [...leaderMap.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    agLiderSelectEl.innerHTML = [
      '<option value="">Sem liderança</option>',
      ...leaderList.map(l => `<option value="${esc(l)}">${esc(l)}</option>`),
      '<option value="__CUSTOM__">Outro (digitar manualmente)...</option>'
    ].join('');

    const targetLid = String(selectedLider || '').trim();
    const matchedLid = targetLid ? leaderMap.get(norm(targetLid)) : '';
    if (!targetLid) {
      agLiderSelectEl.value = '';
      agLiderCustomEl.value = '';
      agLiderCustomEl.classList.add('hidden');
    } else if (matchedLid) {
      agLiderSelectEl.value = matchedLid;
      agLiderCustomEl.value = '';
      agLiderCustomEl.classList.add('hidden');
    } else {
      agLiderSelectEl.value = '__CUSTOM__';
      agLiderCustomEl.value = targetLid;
      agLiderCustomEl.classList.remove('hidden');
    }
  }

  function renderDeletedAgentsTrashBar() {
    if (!agentsTrashBarEl) return;
    if (!recentlyDeletedAgents.length) {
      agentsTrashBarEl.classList.add('hidden');
      agentsTrashBarEl.innerHTML = '';
      return;
    }
    agentsTrashBarEl.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="font-bold text-amber-200">Excluídos nesta sessão (${recentlyDeletedAgents.length}) — clique para restaurar:</span>
        <button type="button" id="imp-clear-trash-btn" class="text-[10px] text-slate-400 hover:text-slate-200 underline">Dispensar</button>
      </div>
      <div class="flex flex-wrap gap-1.5">
        ${recentlyDeletedAgents.map(a => `
          <button type="button" data-restore-deleted-ag="${esc(a.nome)}"
            class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-950/70 hover:bg-emerald-900/80 border border-emerald-600/50 text-[11px] font-semibold text-emerald-200 transition">
            <span>↺ ${esc(a.nome)}</span>
            <span class="text-[10px] text-emerald-300/70">(${esc(a.funcao || 'Sem setor')})</span>
          </button>`).join('')}
      </div>
    `;
    agentsTrashBarEl.classList.remove('hidden');
  }

  function renderAgentsManager() {
    const allAgents = Array.isArray(currentConfig?.agentsBase) ? currentConfig.agentsBase : [];
    agentsSyncSheetsBtn.classList.toggle('hidden', allAgents.length > 0);
    renderDeletedAgentsTrashBar();

    const activeCount = allAgents.filter(a => !isInactiveAgent(a)).length;
    const inactiveCount = allAgents.length - activeCount;
    if (cntAtivosEl) cntAtivosEl.textContent = String(activeCount);
    if (cntInativosEl) cntInativosEl.textContent = String(inactiveCount);
    if (cntTodosEl) cntTodosEl.textContent = String(allAgents.length);

    agentsStatusTabsEl?.querySelectorAll('.imp-ag-status-btn').forEach(btn => {
      const fKey = btn.dataset.statusFilter;
      const isAct = fKey === agentsStatusFilter;
      if (isAct) {
        btn.className = fKey === 'inativos'
          ? 'imp-ag-status-btn px-3 py-1 rounded-md text-xs font-bold transition bg-rose-500/20 text-rose-200 border border-rose-500/40'
          : 'imp-ag-status-btn px-3 py-1 rounded-md text-xs font-bold transition bg-emerald-500/20 text-emerald-200 border border-emerald-500/40';
      } else {
        btn.className = 'imp-ag-status-btn px-3 py-1 rounded-md text-xs font-semibold transition text-slate-400 hover:text-slate-200 border border-transparent';
      }
    });

    const isViewingInactive = agentsStatusFilter === 'inativos';
    agentsSectorFilterEl.classList.toggle('hidden', isViewingInactive);

    const qTokens = norm(agentsSearchEl.value || '').split(/\s+/).filter(Boolean);
    const secFilter = isViewingInactive ? 'all' : (agentsSectorFilterEl.value || 'all');

    const statusPool = allAgents.filter(ag => {
      const inactive = isInactiveAgent(ag);
      if (agentsStatusFilter === 'ativos') return !inactive;
      if (agentsStatusFilter === 'inativos') return inactive;
      return true;
    });

    const filtered = statusPool.filter(ag => {
      if (secFilter !== 'all' && classifyAgentSector(ag.funcao) !== secFilter) return false;
      if (!qTokens.length) return true;
      const aliases = getAliasesForAgent(ag.nome);
      const hay = norm(`${ag.nome} ${ag.funcao || ''} ${ag.lider || ''} ${aliases.join(' ')}`);
      return qTokens.every(tok => hay.includes(tok));
    });

    const scopeLabel = agentsStatusFilter === 'ativos'
      ? 'ativo(s)'
      : agentsStatusFilter === 'inativos'
        ? 'inativo(s)'
        : 'agente(s)';
    agentsCountEl.textContent = `${filtered.length} de ${statusPool.length} ${scopeLabel}`;

    if (!allAgents.length) {
      agentsListEl.innerHTML = `
        <div class="rounded-lg border border-slate-800/80 bg-slate-950/60 p-5 text-center space-y-2">
          <p class="text-xs font-semibold text-slate-300">Nenhum agente salvo em <code class="text-sky-300">bi_config/base</code> ainda.</p>
          <p class="text-[11px] text-slate-500">Clique em <strong>Puxar do Google Sheets</strong> para trazer a base atual com 1 clique, ou em <strong>+ Novo Agente</strong> para cadastrar manualmente.</p>
        </div>`;
      return;
    }

    if (!filtered.length) {
      agentsListEl.innerHTML = `<div class="rounded-lg border border-slate-800/80 bg-slate-950/60 p-4 text-center text-xs text-slate-400">Nenhum agente ${agentsStatusFilter === 'ativos' ? 'ativo ' : (agentsStatusFilter === 'inativos' ? 'inativo ' : '')}encontrado para esse filtro.</div>`;
      return;
    }

    const sectorBadge = (funcao) => {
      const cat = classifyAgentSector(funcao);
      const cls = cat === 'inativo'
        ? 'bg-rose-500/15 text-rose-300 border-rose-500/35'
        : cat === 'helpdesk'
          ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
          : cat === 'teleoperadores'
            ? 'bg-violet-500/15 text-violet-300 border-violet-500/30'
            : cat === 'sucesso_cliente'
              ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
              : cat === 'madrugada'
                ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                : cat === 'analista'
                  ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                  : cat === 'lideranca'
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : 'bg-slate-800 text-slate-300 border-slate-700';
      const label = cat === 'inativo' ? (funcao || 'EX-FUNCIONÁRIO') : (funcao || 'Sem setor');
      return `<span class="inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-bold ${cls}">${esc(label)}</span>`;
    };

    agentsListEl.innerHTML = `
      <div class="overflow-x-auto rounded-xl border border-slate-800">
        <table class="w-full text-left border-collapse text-xs">
          <thead>
            <tr class="bg-slate-950/80 text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
              <th class="py-2 px-3">Agente</th>
              <th class="py-2 px-3">Setor</th>
              <th class="py-2 px-3">Liderança / Equipe</th>
              <th class="py-2 px-3">Aliases (Logins)</th>
              <th class="py-2 px-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/70">
            ${filtered.map(ag => {
              const nName = norm(ag.nome);
              const aliases = getAliasesForAgent(ag.nome);
              const photo = getPhotoForAgent(ag.nome);
              const initials = ag.nome.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]?.toUpperCase() || '').join('') || '?';
              const isConfirming = pendingDeleteAgentNorm === nName;
              return `
                <tr class="hover:bg-slate-800/35 transition">
                  <td class="py-2 px-3">
                    <div class="flex items-center gap-2.5">
                      <div class="w-7 h-7 rounded-full border border-slate-700 bg-slate-800 flex items-center justify-center text-[10px] font-extrabold text-sky-300 overflow-hidden shrink-0">
                        ${photo ? `<img src="${esc(photo)}" alt="" class="w-full h-full object-cover object-center imp-ag-avatar-img" data-fallback="${esc(initials)}" />` : esc(initials)}
                      </div>
                      <span class="font-bold text-slate-100">${esc(ag.nome)}</span>
                    </div>
                  </td>
                  <td class="py-2 px-3 whitespace-nowrap">${sectorBadge(ag.funcao)}</td>
                  <td class="py-2 px-3 text-slate-300 whitespace-nowrap">${esc(ag.lider || '—')}</td>
                  <td class="py-2 px-3">
                    ${aliases.length
                      ? `<div class="flex flex-wrap gap-1">${aliases.slice(0, 4).map(al => `<span class="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] text-slate-400 font-mono">${esc(al)}</span>`).join('')}${aliases.length > 4 ? `<span class="text-[10px] text-slate-500">+${aliases.length - 4}</span>` : ''}</div>`
                      : `<span class="text-[10px] text-slate-500">Apenas nome oficial</span>`}
                  </td>
                  <td class="py-2 px-3 text-right whitespace-nowrap">
                    ${isConfirming ? `
                      <div class="inline-flex items-center gap-1.5">
                        <span class="text-[10px] text-rose-300 font-semibold">Excluir?</span>
                        <button type="button" data-ag-confirm-del="${esc(ag.nome)}" class="px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-[10px] font-bold text-white transition">Sim</button>
                        <button type="button" data-ag-cancel-del="1" class="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-slate-300 transition">Não</button>
                      </div>
                    ` : `
                      <div class="inline-flex items-center gap-1.5">
                        <button type="button" data-ag-edit="${esc(ag.nome)}" class="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-slate-200 transition">Editar</button>
                        <button type="button" data-ag-ask-del="${esc(ag.nome)}" class="px-2 py-1 rounded-md bg-rose-950/60 hover:bg-rose-900/70 border border-rose-800/60 text-[11px] font-semibold text-rose-200 transition">Excluir</button>
                      </div>
                    `}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;

    agentsListEl.querySelectorAll('.imp-ag-avatar-img').forEach(img => {
      img.addEventListener('error', () => {
        const fb = img.dataset.fallback || '?';
        const parent = img.parentElement;
        if (parent) parent.textContent = fb;
      });
    });
  }

  function openAgentModal(agent = null) {
    agModalErrEl.classList.add('hidden');
    if (agent) {
      agentModalTitle.textContent = `Editar Agente — ${agent.nome}`;
      agOriginalNameEl.value = agent.nome;
      agNameEl.value = agent.nome;
      populateAgentModalDropdowns(agent.funcao || '', agent.lider || '');
      agAliasesEl.value = getAliasesForAgent(agent.nome).join(', ');
      const photo = getPhotoForAgent(agent.nome);
      agPhotoEl.value = photo;
      updatePhotoPreview(photo, agent.nome);
    } else {
      agentModalTitle.textContent = 'Novo Agente (Base BI)';
      agOriginalNameEl.value = '';
      agNameEl.value = '';
      populateAgentModalDropdowns('HELPDESK', '');
      agAliasesEl.value = '';
      agPhotoEl.value = '';
      updatePhotoPreview('', '?');
    }
    agentModal.classList.remove('hidden');
    agNameEl.focus();
  }

  function closeAgentModal() {
    agentModal.classList.add('hidden');
  }

  agFuncaoSelectEl.addEventListener('change', () => {
    const isCustom = agFuncaoSelectEl.value === '__CUSTOM__';
    agFuncaoCustomEl.classList.toggle('hidden', !isCustom);
    agFuncaoCustomEl.required = isCustom;
    if (isCustom) agFuncaoCustomEl.focus();
  });

  agLiderSelectEl.addEventListener('change', () => {
    const isCustom = agLiderSelectEl.value === '__CUSTOM__';
    agLiderCustomEl.classList.toggle('hidden', !isCustom);
    if (isCustom) agLiderCustomEl.focus();
  });

  agentAddBtn.addEventListener('click', () => openAgentModal(null));
  container.querySelector('#imp-agent-modal-close')?.addEventListener('click', closeAgentModal);
  container.querySelector('#imp-agent-cancel-btn')?.addEventListener('click', closeAgentModal);
  agentModal.addEventListener('click', e => {
    if (e.target === agentModal) closeAgentModal();
  });

  agMarkInactiveBtn?.addEventListener('click', () => {
    agFuncaoSelectEl.value = 'EX-FUNCIONÁRIO';
    agFuncaoCustomEl.value = '';
    agFuncaoCustomEl.classList.add('hidden');
    agFuncaoCustomEl.required = false;
    agLiderSelectEl.value = '';
    agLiderCustomEl.value = '';
    agLiderCustomEl.classList.add('hidden');
  });

  agentsStatusTabsEl?.addEventListener('click', e => {
    const btn = e.target.closest('.imp-ag-status-btn');
    if (!btn) return;
    const next = btn.dataset.statusFilter;
    if (next && next !== agentsStatusFilter) {
      agentsStatusFilter = next;
      pendingDeleteAgentNorm = '';
      renderAgentsManager();
    }
  });

  agPhotoEl.addEventListener('input', () => updatePhotoPreview(agPhotoEl.value, agNameEl.value));
  agNameEl.addEventListener('input', () => {
    if (!agPhotoEl.value.trim()) updatePhotoPreview('', agNameEl.value);
  });

  agentsSearchEl.addEventListener('input', renderAgentsManager);
  agentsSectorFilterEl.addEventListener('change', renderAgentsManager);

  agentsTrashBarEl?.addEventListener('click', async e => {
    if (e.target.closest('#imp-clear-trash-btn')) {
      recentlyDeletedAgents = [];
      renderDeletedAgentsTrashBar();
      return;
    }
    const btn = e.target.closest('[data-restore-deleted-ag]');
    if (!btn || busy) return;
    const targetName = btn.dataset.restoreDeletedAg;
    const snap = recentlyDeletedAgents.find(a => norm(a.nome) === norm(targetName));
    if (!snap) return;

    busy = true;
    hideAgentsFeedback();
    try {
      const nNome = norm(snap.nome);
      const nextAgents = [...(currentConfig?.agentsBase || [])].filter(a => norm(a.nome) !== nNome);
      nextAgents.push({ nome: snap.nome, lider: snap.lider || '', funcao: snap.funcao || '' });
      const nextAliases = { ...(currentConfig?.aliases || {}) };
      nextAliases[nNome] = snap.nome;
      (snap.aliases || []).forEach(al => {
        const nal = norm(al);
        if (nal && nal !== 'bot service account') nextAliases[nal] = snap.nome;
      });
      const nextFotos = [...(currentConfig?.fotosAgentes || [])].filter(f => norm(f.agente) !== nNome);
      if (snap.photo) {
        nextFotos.push({ agente: snap.nome, imagem: snap.photo, operacao: snap.funcao || '', lideranca: snap.lider || '', status: 'ATIVO' });
      }
      const actor = { uid: userUid, name: userName, email: userEmail, role: userRole };
      currentConfig = await saveBiConfigDirect({ agentsBase: nextAgents, aliases: nextAliases, fotosAgentes: nextFotos }, actor);
      if (disposed) return;
      clearReportCaches();
      recentlyDeletedAgents = recentlyDeletedAgents.filter(a => norm(a.nome) !== nNome);
      logLeaderAction({
        db,
        module: 'importacao_bi',
        action: 'restore_agent',
        summary: `Restaurou agente BI: ${snap.nome} (${snap.funcao || 'Sem setor'})`,
        target: snap.nome,
        actor
      });
      renderTopStats();
      renderAgentsManager();
      showAgentsFeedback('ok', `Agente <strong>${esc(snap.nome)}</strong> restaurado no Firebase!`);
      showPortalToast(`Agente ${snap.nome} restaurado!`, 'ok');
    } catch (err) {
      if (!disposed) showAgentsFeedback('err', `Erro ao restaurar agente: ${esc(err.message || String(err))}`);
    } finally {
      busy = false;
    }
  });

  agentsSyncSheetsBtn.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    hideAgentsFeedback();
    agentsSyncSheetsBtn.disabled = true;
    agentsSyncSheetsBtn.textContent = 'Importando...';
    try {
      const sheetAgents = await fetchAgentsBase(true);
      if (disposed) return;
      if (!sheetAgents.length) {
        showAgentsFeedback('warn', 'Nenhum agente retornado da planilha do Google Sheets.');
        return;
      }
      const agentsBase = sheetAgents.map(a => ({ nome: a.nome, lider: a.lider || '', funcao: a.funcao || '' }));
      const aliases = {};
      agentsBase.forEach(a => { aliases[norm(a.nome)] = a.nome; });
      const actor = { uid: userUid, name: userName, email: userEmail, role: userRole };
      currentConfig = await saveBiConfigDirect({ agentsBase, aliases }, actor);
      clearReportCaches();
      logLeaderAction({
        db,
        module: 'importacao_bi',
        action: 'sync_agents',
        summary: `Importou ${agentsBase.length} agentes do Google Sheets para o Firebase BI`,
        target: 'bi_config/base',
        actor
      });
      renderTopStats();
      renderAgentsManager();
      showAgentsFeedback('ok', `<strong>${agentsBase.length} agentes</strong> importados do Google Sheets para o Firebase. Agora você pode adicionar, editar ou excluir qualquer um direto aqui.`);
      showPortalToast(`${agentsBase.length} agentes sincronizados!`, 'ok');
    } catch (err) {
      if (!disposed) showAgentsFeedback('err', `Falha ao puxar do Sheets: ${esc(err.message || String(err))}`);
    } finally {
      busy = false;
      if (!disposed) {
        agentsSyncSheetsBtn.disabled = false;
        agentsSyncSheetsBtn.textContent = 'Puxar do Google Sheets';
      }
    }
  });

  agentForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    agModalErrEl.classList.add('hidden');

    const origName = agOriginalNameEl.value.trim();
    const origNorm = norm(origName);
    const nome = agNameEl.value.trim();
    const nNome = norm(nome);
    const funcao = (agFuncaoSelectEl.value === '__CUSTOM__' ? agFuncaoCustomEl.value : agFuncaoSelectEl.value).trim();
    const lider = (agLiderSelectEl.value === '__CUSTOM__' ? agLiderCustomEl.value : agLiderSelectEl.value).trim();
    const rawAliases = agAliasesEl.value
      .split(/[,\n;]+/)
      .map(s => s.trim())
      .filter(Boolean);
    const photoUrl = normalizeBiImageUrl(agPhotoEl.value.trim());

    if (!nome || !funcao) {
      agModalErrEl.textContent = 'Informe o nome oficial e selecione o setor/status do agente.';
      agModalErrEl.classList.remove('hidden');
      return;
    }
    if (nNome === 'bot service account') {
      agModalErrEl.textContent = 'BOT SERVICE ACCOUNT é reservado pelo sistema.';
      agModalErrEl.classList.remove('hidden');
      return;
    }

    const existingList = [...(currentConfig?.agentsBase || [])];
    const duplicate = existingList.find(a => norm(a.nome) === nNome && norm(a.nome) !== origNorm);
    if (duplicate) {
      agModalErrEl.textContent = `Já existe um agente chamado "${duplicate.nome}" na base.`;
      agModalErrEl.classList.remove('hidden');
      return;
    }

    busy = true;
    agSaveBtn.disabled = true;
    agSaveBtn.textContent = 'Salvando...';
    try {
      const nextAgents = existingList.filter(a => norm(a.nome) !== origNorm && norm(a.nome) !== nNome);
      nextAgents.push({ nome, lider, funcao });

      const nextAliases = { ...(currentConfig?.aliases || {}) };
      Object.keys(nextAliases).forEach(k => {
        const targetN = norm(nextAliases[k]);
        if ((origNorm && targetN === origNorm) || targetN === nNome) {
          delete nextAliases[k];
        }
      });
      nextAliases[nNome] = nome;
      rawAliases.forEach(al => {
        const nal = norm(al);
        if (nal && nal !== 'bot service account') nextAliases[nal] = nome;
      });

      const nextFotos = [...(currentConfig?.fotosAgentes || [])].filter(
        f => norm(f.agente) !== origNorm && norm(f.agente) !== nNome
      );
      if (photoUrl) {
        nextFotos.push({
          agente: nome,
          imagem: photoUrl,
          operacao: funcao,
          lideranca: lider,
          status: isInactiveAgent({ funcao }) ? 'INATIVO' : 'ATIVO'
        });
      }

      const actor = { uid: userUid, name: userName, email: userEmail, role: userRole };
      currentConfig = await saveBiConfigDirect({
        agentsBase: nextAgents,
        aliases: nextAliases,
        fotosAgentes: nextFotos
      }, actor);
      if (disposed) return;

      clearReportCaches();
      logLeaderAction({
        db,
        module: 'importacao_bi',
        action: origName ? 'edit_agent' : 'add_agent',
        summary: origName
          ? `Editou agente BI: ${origName}${origName !== nome ? ` → ${nome}` : ''} (${funcao})`
          : `Adicionou agente BI: ${nome} (${funcao})`,
        details: `Liderança: ${lider || '—'} | Aliases: ${rawAliases.join(', ') || 'nenhum'}`,
        target: nome,
        actor
      });

      closeAgentModal();
      pendingDeleteAgentNorm = '';
      renderTopStats();
      renderAgentsManager();
      showAgentsFeedback('ok', origName
        ? `Agente <strong>${esc(nome)}</strong> atualizado no Firebase.`
        : `Agente <strong>${esc(nome)}</strong> adicionado à base de BI.`);
      showPortalToast(origName ? `Agente ${nome} atualizado!` : `Agente ${nome} adicionado!`, 'ok');
    } catch (err) {
      if (!disposed) {
        agModalErrEl.textContent = `Erro ao salvar no Firebase: ${err.message || String(err)}`;
        agModalErrEl.classList.remove('hidden');
      }
    } finally {
      busy = false;
      if (!disposed) {
        agSaveBtn.disabled = false;
        agSaveBtn.textContent = 'Salvar no Firebase';
      }
    }
  });

  agentsListEl.addEventListener('click', async e => {
    const editBtn = e.target.closest('[data-ag-edit]');
    if (editBtn) {
      const targetName = editBtn.dataset.agEdit;
      const agent = (currentConfig?.agentsBase || []).find(a => norm(a.nome) === norm(targetName));
      if (agent) openAgentModal(agent);
      return;
    }

    const askDelBtn = e.target.closest('[data-ag-ask-del]');
    if (askDelBtn) {
      pendingDeleteAgentNorm = norm(askDelBtn.dataset.agAskDel);
      renderAgentsManager();
      return;
    }

    if (e.target.closest('[data-ag-cancel-del]')) {
      pendingDeleteAgentNorm = '';
      renderAgentsManager();
      return;
    }

    const confirmDelBtn = e.target.closest('[data-ag-confirm-del]');
    if (confirmDelBtn && !busy) {
      const targetName = confirmDelBtn.dataset.agConfirmDel;
      const targetNorm = norm(targetName);
      const removedObj = (currentConfig?.agentsBase || []).find(a => norm(a.nome) === targetNorm);
      const removedSnapshot = removedObj
        ? {
            nome: removedObj.nome,
            lider: removedObj.lider || '',
            funcao: removedObj.funcao || '',
            aliases: getAliasesForAgent(removedObj.nome),
            photo: getPhotoForAgent(removedObj.nome)
          }
        : null;

      busy = true;
      hideAgentsFeedback();
      try {
        const nextAgents = (currentConfig?.agentsBase || []).filter(a => norm(a.nome) !== targetNorm);
        const nextAliases = { ...(currentConfig?.aliases || {}) };
        Object.keys(nextAliases).forEach(k => {
          if (norm(nextAliases[k]) === targetNorm) delete nextAliases[k];
        });
        const nextFotos = (currentConfig?.fotosAgentes || []).filter(f => norm(f.agente) !== targetNorm);

        const actor = { uid: userUid, name: userName, email: userEmail, role: userRole };
        currentConfig = await saveBiConfigDirect({
          agentsBase: nextAgents,
          aliases: nextAliases,
          fotosAgentes: nextFotos
        }, actor);
        if (disposed) return;

        if (removedSnapshot) {
          recentlyDeletedAgents = [
            removedSnapshot,
            ...recentlyDeletedAgents.filter(a => norm(a.nome) !== targetNorm)
          ].slice(0, 15);
        }

        clearReportCaches();
        logLeaderAction({
          db,
          module: 'importacao_bi',
          action: 'delete_agent',
          summary: `Excluiu agente BI: ${targetName}`,
          target: targetName,
          actor
        });

        pendingDeleteAgentNorm = '';
        renderTopStats();
        renderAgentsManager();
        showAgentsFeedback('ok', `Agente <strong>${esc(targetName)}</strong> removido da base de BI. Caso tenha sido engano, clique em <strong>Restaurar</strong> na barra acima.`);
        showPortalToast(`Agente ${targetName} removido.`, 'ok');
      } catch (err) {
        if (!disposed) showAgentsFeedback('err', `Erro ao excluir agente: ${esc(err.message || String(err))}`);
      } finally {
        busy = false;
      }
    }
  });

  refreshInventory(false);
}
