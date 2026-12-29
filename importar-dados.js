// Central de Importação BI (.xlsx / .csv -> Firebase) — Exclusivo Liderança
import { esc, dayBR } from './shared/utils.js';
import { ensureXLSX } from './shared/escala-io.js';
import { logLeaderAction } from './shared/audit-log.js';
import { clearSheetsMemoryCache } from './shared/sheets-api.js';
import {
  BI_BLOCKS,
  getBiConfig,
  getBiManifest,
  parseWorkbookToBiPayload,
  publishBiPayloadToFirestore,
  deleteBiMonthOrBlock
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

  function renderTopStats() {
    const months = Object.values(currentManifest?.months || {});
    const totalAgents = currentConfig?.agentsBase?.length || 0;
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
        <p class="text-lg font-extrabold text-emerald-300 mt-0.5">${totalAgents}</p>
        <p class="text-[10px] text-slate-500">${totalAliases} aliases mapeados</p>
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

  refreshInventory(false);
}
