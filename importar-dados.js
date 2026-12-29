// Central de Importação BI (.xlsx / .csv -> Firebase) — Exclusivo Liderança
import { esc, norm, dayBR, showPortalToast } from './shared/utils.js';
import { ensureXLSX } from './shared/escala-io.js';
import { logLeaderAction } from './shared/audit-log.js';
import { clearSheetsMemoryCache, fetchAgentsBase } from './shared/sheets-api.js';
import {
  BI_BLOCKS,
  getBiConfig,
  getBiManifest,
  parseWorkbookToBiPayload,
  publishBiPayloadToFirestore,
  deleteBiMonthOrBlock,
  saveBiConfigDirect,
  normalizeBiImageUrl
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
          <button id="imp-refresh-btn" type="button" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
            Atualizar Status
          </button>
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

      <!-- Gerenciador Direto da Base de Agentes (BI) -->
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

        <div id="imp-agents-feedback" class="hidden rounded-lg p-2.5 text-xs"></div>
        <div id="imp-agents-list" class="space-y-1.5">
          <div class="text-xs text-slate-400 py-4 text-center">Carregando base de agentes...</div>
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
                  <label for="imp-ag-funcao" class="block text-[11px] font-bold uppercase text-slate-300">Setor / Status *</label>
                  <button id="imp-ag-mark-inactive" type="button" class="text-[10px] font-bold text-rose-300 hover:text-rose-200 underline">Marcar Ex-funcionário</button>
                </div>
                <input id="imp-ag-funcao" type="text" list="imp-ag-funcao-list" required placeholder="HELPDESK, TELEOPERADOR ou EX-FUNCIONÁRIO"
                  class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-500" />
                <datalist id="imp-ag-funcao-list">
                  <option value="HELPDESK"></option>
                  <option value="TELEOPERADOR"></option>
                  <option value="SUCESSO DO CLIENTE"></option>
                  <option value="MADRUGADA"></option>
                  <option value="ANALISTA"></option>
                  <option value="LÍDER DE ATENDIMENTO"></option>
                  <option value="SUPERVISOR"></option>
                  <option value="EX-FUNCIONÁRIO"></option>
                </datalist>
              </div>
              <div>
                <label for="imp-ag-lider" class="block text-[11px] font-bold uppercase text-slate-300 mb-1">Liderança / Equipe</label>
                <input id="imp-ag-lider" type="text" list="imp-ag-lider-list" placeholder="Ex.: MICAEL ou LEONARDO"
                  class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-500" />
                <datalist id="imp-ag-lider-list"></datalist>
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
  const agentsFeedbackEl = container.querySelector('#imp-agents-feedback');
  const agentsSyncSheetsBtn = container.querySelector('#imp-agents-sync-sheets-btn');
  const agentAddBtn = container.querySelector('#imp-agent-add-btn');
  const agentModal = container.querySelector('#imp-agent-modal');
  const agentModalTitle = container.querySelector('#imp-agent-modal-title');
  const agentForm = container.querySelector('#imp-agent-form');
  const agOriginalNameEl = container.querySelector('#imp-ag-original-name');
  const agNameEl = container.querySelector('#imp-ag-name');
  const agFuncaoEl = container.querySelector('#imp-ag-funcao');
  const agLiderEl = container.querySelector('#imp-ag-lider');
  const agLiderListEl = container.querySelector('#imp-ag-lider-list');
  const agAliasesEl = container.querySelector('#imp-ag-aliases');
  const agPhotoEl = container.querySelector('#imp-ag-photo');
  const agPhotoPreviewEl = container.querySelector('#imp-ag-photo-preview');
  const agModalErrEl = container.querySelector('#imp-ag-modal-err');
  const agSaveBtn = container.querySelector('#imp-agent-save-btn');
  const agMarkInactiveBtn = container.querySelector('#imp-ag-mark-inactive');
  let agentsStatusFilter = 'ativos';
  let pendingDeleteAgentNorm = '';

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

  function renderMonthsInventory() {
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
    const allUnmapped = [...new Set(summary.sheets.flatMap(s => s.unmappedAgents || []))];
    const hasOverLimit = monthEstimates.some(m => m.overLimit);
    const fileNames = selectedFilesMeta.map(f => `${f.name} (${(f.size / (1024 * 1024)).toFixed(2)} MB)`).join(', ');

    previewWrap.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <h3 class="text-xs font-extrabold uppercase tracking-wider text-sky-300">2. Prévia da Importação — Conferir Antes de Publicar</h3>
          <p class="text-[11px] text-slate-400 mt-0.5 truncate max-w-2xl">Arquivo(s): ${esc(fileNames)}</p>
        </div>
        <button id="imp-cancel-preview" type="button" class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-slate-300 transition">Cancelar</button>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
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
                <td class="py-2 px-3 text-right text-cyan-300 font-semibold">${(s.validHumanRows || 0).toLocaleString('pt-BR')}</td>
                <td class="py-2 px-3 text-right text-violet-300 font-semibold">${(s.botRows || 0).toLocaleString('pt-BR')}</td>
                <td class="py-2 px-3 text-right text-slate-400">${(s.skippedRows || 0).toLocaleString('pt-BR')}</td>
                <td class="py-2 px-3 text-slate-300">${s.minDate ? `${dayBR(s.minDate)} a ${dayBR(s.maxDate)}` : 'Configuração'}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>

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
      renderPreview();
      hideFeedback();
    });

    previewWrap.querySelector('#imp-publish-btn')?.addEventListener('click', handlePublish);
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
      setProgress(false);
      renderPreview();
      showFeedback('ok', 'Arquivo lido com sucesso! Confira o resumo abaixo e clique em <strong>⚡ Publicar no Firebase</strong>.');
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

  monthsListEl.addEventListener('click', async e => {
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

  function refreshLeaderDatalist() {
    const leaders = [...new Set(
      (currentConfig?.agentsBase || [])
        .map(a => String(a.lider || '').trim())
        .filter(Boolean)
    )].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    agLiderListEl.innerHTML = leaders.map(l => `<option value="${esc(l)}"></option>`).join('');
  }

  function renderAgentsManager() {
    const allAgents = Array.isArray(currentConfig?.agentsBase) ? currentConfig.agentsBase : [];
    agentsSyncSheetsBtn.classList.toggle('hidden', allAgents.length > 0);
    refreshLeaderDatalist();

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
      agFuncaoEl.value = agent.funcao || '';
      agLiderEl.value = agent.lider || '';
      agAliasesEl.value = getAliasesForAgent(agent.nome).join(', ');
      const photo = getPhotoForAgent(agent.nome);
      agPhotoEl.value = photo;
      updatePhotoPreview(photo, agent.nome);
    } else {
      agentModalTitle.textContent = 'Novo Agente (Base BI)';
      agOriginalNameEl.value = '';
      agNameEl.value = '';
      agFuncaoEl.value = 'HELPDESK';
      agLiderEl.value = '';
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

  agentAddBtn.addEventListener('click', () => openAgentModal(null));
  container.querySelector('#imp-agent-modal-close')?.addEventListener('click', closeAgentModal);
  container.querySelector('#imp-agent-cancel-btn')?.addEventListener('click', closeAgentModal);
  agentModal.addEventListener('click', e => {
    if (e.target === agentModal) closeAgentModal();
  });

  agMarkInactiveBtn?.addEventListener('click', () => {
    agFuncaoEl.value = 'EX-FUNCIONÁRIO';
    agLiderEl.value = '';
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
    const funcao = agFuncaoEl.value.trim();
    const lider = agLiderEl.value.trim();
    const rawAliases = agAliasesEl.value
      .split(/[,\n;]+/)
      .map(s => s.trim())
      .filter(Boolean);
    const photoUrl = normalizeBiImageUrl(agPhotoEl.value.trim());

    if (!nome || !funcao) {
      agModalErrEl.textContent = 'Informe o nome oficial e o setor/operação do agente.';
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
      // Remove aliases que apontavam para o agente antigo (ou para o nome novo antes desta edição)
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
          status: 'ATIVO'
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
        showAgentsFeedback('ok', `Agente <strong>${esc(targetName)}</strong> removido da base de BI.`);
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
