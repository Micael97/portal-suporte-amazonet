import {
  collection,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

import { esc, showPortalToast } from "./shared/utils.js";
import { logLeaderAction } from "./shared/audit-log.js";
import { parseNocBulletinPA } from "./shared/noc-pa-parser.js";

const NOC_PA_DOC_ID = 'noc_status_pa';
const MAX_INPUT_MB = 8;
const MAX_BASE64_CHARS = 800000;
let unsub = null;
let keydownHandler = null;

const CATEGORY_ORDER = ['todos', 'massiva', 'instabilidade', 'manutencao', 'geral'];

const CATEGORY_META = {
  massiva: {
    label: 'Massiva',
    borderCls: 'border-l-rose-500',
    badgeCls: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
    dotCls: 'bg-rose-400'
  },
  instabilidade: {
    label: 'Instabilidade',
    borderCls: 'border-l-amber-400',
    badgeCls: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    dotCls: 'bg-amber-400'
  },
  manutencao: {
    label: 'Manutenção',
    borderCls: 'border-l-sky-400',
    badgeCls: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
    dotCls: 'bg-sky-400'
  },
  geral: {
    label: 'Geral',
    borderCls: 'border-l-slate-500',
    badgeCls: 'bg-slate-700/70 text-slate-200 border-slate-600/70',
    dotCls: 'bg-slate-400'
  }
};

function getCategoryKey(raw) {
  const k = String(raw || 'geral').trim().toLowerCase();
  return CATEGORY_META[k] ? k : 'geral';
}

function formatAvisoDate(ts) {
  if (!ts) return 'Agora';
  let d = null;
  if (typeof ts?.toDate === 'function') d = ts.toDate();
  else if (typeof ts?.seconds === 'number') d = new Date(ts.seconds * 1000);
  else if (ts instanceof Date) d = ts;
  else if (typeof ts === 'number' || typeof ts === 'string') d = new Date(ts);
  if (!d || Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} às ${hh}:${mi}`;
}

function renderAvisosSkeleton() {
  return [1, 2, 3].map(() => `
    <div class="rounded-xl bg-slate-900 border border-slate-800 border-l-[3px] border-l-slate-700 p-4 space-y-2.5 animate-pulse">
      <div class="flex items-center gap-2">
        <div class="h-4 w-20 rounded-md bg-slate-800"></div>
        <div class="h-3 w-32 rounded bg-slate-800/80"></div>
      </div>
      <div class="h-4 w-2/3 rounded bg-slate-800"></div>
      <div class="h-3 w-full rounded bg-slate-800/70"></div>
      <div class="h-3 w-4/5 rounded bg-slate-800/70"></div>
    </div>
  `).join('');
}

function parseStoredNocPa(data) {
  if (!data) return null;
  if (typeof data.nocPaJson === 'string' && data.nocPaJson.trim()) {
    try {
      const parsed = JSON.parse(data.nocPaJson);
      if (parsed && typeof parsed === 'object') return parsed;
    } catch { /* fallback to parser */ }
  }
  return parseNocBulletinPA(data.mensagem || '');
}

function renderNocPaCardHtml(parsed, docData, { isLeader = false, confirmingDelete = false } = {}) {
  if (!parsed) return '';
  const sev = parsed.overallSeverity || 'normal';
  const sevCfg = sev === 'critico'
    ? {
        border: 'border-rose-500/50 border-l-rose-500',
        bg: 'bg-rose-950/20',
        pill: 'bg-rose-500/20 border-rose-500/40 text-rose-200',
        dot: 'bg-rose-400',
        label: 'Alerta Crítico (PA)'
      }
    : sev === 'atencao'
      ? {
          border: 'border-amber-500/45 border-l-amber-400',
          bg: 'bg-amber-950/15',
          pill: 'bg-amber-500/20 border-amber-500/40 text-amber-200',
          dot: 'bg-amber-400',
          label: `${parsed.activeCount || 1} Manutenção Ativa (PA)`
        }
      : {
          border: 'border-emerald-500/35 border-l-emerald-400',
          bg: 'bg-emerald-950/10',
          pill: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200',
          dot: 'bg-emerald-400',
          label: 'Rede PA Normal'
        };

  const links = parsed.linksPa || {};
  const eventos = Array.isArray(parsed.eventosPa) ? parsed.eventosPa : [];
  const updatedLabel = parsed.atualizadoEm || formatAvisoDate(docData?.updatedAt || docData?.createdAt);
  const sourceLabel = docData?.authorName || 'NOC • WhatsApp (CALL CENTER <-> NOC)';

  return `
    <section class="rounded-xl bg-slate-900 border ${sevCfg.border} border-l-[4px] overflow-hidden shadow-lg">
      <!-- Cabeçalho do Status NOC PA -->
      <div class="px-4 py-3 border-b border-slate-800/90 ${sevCfg.bg} flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2 min-w-0">
          <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-500/35 text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
            <span class="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse"></span>
            NOC • PA (Ao Vivo)
          </span>
          <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wider ${sevCfg.pill}">
            <span class="w-1.5 h-1.5 rounded-full ${sevCfg.dot}"></span>
            ${esc(sevCfg.label)}
          </span>
          ${updatedLabel ? `<span class="text-[11px] text-slate-300 font-medium">Atualizado: <strong class="text-white">${esc(updatedLabel)}</strong></span>` : ''}
        </div>

        <div class="flex flex-wrap items-center gap-1.5 shrink-0">
          <button type="button" id="noc-pa-copy-btn"
            class="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-slate-200 transition">
            Copiar Resumo PA
          </button>
          ${isLeader ? `
            <button type="button" id="noc-pa-edit-btn"
              class="px-2.5 py-1 rounded-md bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/40 text-[11px] font-bold text-sky-200 transition">
              Atualizar
            </button>
            ${confirmingDelete ? `
              <span class="text-[10px] text-rose-300 font-bold pl-1">Remover?</span>
              <button type="button" id="noc-pa-confirm-del" class="text-[10px] px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white font-bold transition">Sim</button>
              <button type="button" id="noc-pa-cancel-del" class="text-[10px] px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold transition">Não</button>
            ` : `
              <button type="button" id="noc-pa-ask-del"
                class="px-2 py-1 rounded-md bg-rose-950/60 hover:bg-rose-700 border border-rose-800/80 text-[11px] font-semibold text-rose-200 transition">
                Limpar
              </button>
            `}
          ` : ''}
        </div>
      </div>

      <!-- Corpo estruturado (somente PA) -->
      <div class="p-4 space-y-3">
        <!-- Faixa LINKS REDE PA -->
        <div class="rounded-lg border border-slate-800 bg-slate-950/75 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div class="flex items-center gap-2 font-bold text-white">
            <span>${esc(links.statusEmoji || '🟢')}</span>
            <span class="uppercase tracking-wide text-[11px]">Links Rede PA</span>
          </div>
          <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-300">
            <span>Operadoras: <strong class="text-white">${esc(links.operadoras || 'Normal')}</strong></span>
            <span>Impacto: <strong class="text-white">${esc(links.impacto || 'Sem Impacto')}</strong></span>
            <span>Cidades: <strong class="text-white">${esc(links.cidadesAfetadas || 'N/A')}</strong></span>
          </div>
        </div>

        <!-- EVENTOS FTTH - PA -->
        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2">
            <p class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Eventos FTTH — Pará (PA)</p>
            <span class="text-[10px] text-slate-500">${esc(sourceLabel)}</span>
          </div>

          ${!eventos.length ? `
            <div class="rounded-lg border border-emerald-500/25 bg-emerald-950/15 px-3.5 py-2.5 text-xs text-emerald-200 font-medium">
              🟢 Nenhum evento FTTH registrado no Pará neste boletim.
            </div>
          ` : `
            <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              ${eventos.map(ev => {
                const isActive = ev.ativo !== false;
                const cardCls = !isActive
                  ? 'border-emerald-500/30 bg-emerald-950/10'
                  : ev.severity === 'critico'
                    ? 'border-rose-500/45 bg-rose-950/20'
                    : 'border-amber-500/40 bg-amber-950/15';
                const statusBadge = !isActive
                  ? '<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 border border-emerald-500/35 text-emerald-200">Finalizado</span>'
                  : ev.severity === 'critico'
                    ? '<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 border border-rose-500/40 text-rose-200">Crítico</span>'
                    : '<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 border border-amber-500/40 text-amber-200">Em andamento</span>';

                return `
                  <div class="rounded-lg border ${cardCls} p-3 space-y-2 text-xs">
                    <div class="flex items-center justify-between gap-2">
                      <div class="font-extrabold text-white flex items-center gap-1.5 min-w-0">
                        <span>${esc(ev.statusEmoji || (isActive ? '🟡' : '🟢'))}</span>
                        <span class="truncate">POP: ${esc(ev.pop || '—')}</span>
                      </div>
                      ${statusBadge}
                    </div>

                    ${(ev.slots || []).length ? `
                      <div class="flex flex-wrap gap-1">
                        ${ev.slots.map(sl => `<span class="px-2 py-0.5 rounded bg-slate-950/90 border border-slate-700/80 font-mono text-[10px] text-sky-300 font-semibold">${esc(sl)}</span>`).join('')}
                      </div>
                    ` : ''}

                    <div class="space-y-1 text-[11px] text-slate-300 leading-relaxed">
                      ${ev.evento ? `<p><span class="text-slate-400">Evento:</span> <strong class="text-white">${esc(ev.evento)}</strong></p>` : ''}
                      ${ev.acao ? `<p><span class="text-slate-400">Ação:</span> <span class="text-slate-100">${esc(ev.acao)}</span></p>` : ''}
                      ${ev.previsao ? `<p><span class="text-slate-400">Previsão:</span> <span class="text-slate-100">${esc(ev.previsao)}</span></p>` : ''}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>
      </div>
    </section>
  `;
}

export function stopAvisos() {
  if (unsub) {
    unsub();
    unsub = null;
  }
  if (keydownHandler) {
    document.removeEventListener('keydown', keydownHandler);
    keydownHandler = null;
  }
}

function compressImageToBase64(file, maxWidth = 1000, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler o arquivo de imagem.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Arquivo inválido ou corrompido.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length > MAX_BASE64_CHARS) {
          reject(new Error('Mesmo após compressão, a imagem ficou muito grande para o Firestore. Tente uma imagem menor.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export function initAvisos({
  db,
  container,
  isLeader = false,
  userUid = '',
  userName = '',
  userEmail = '',
  userRole = ''
}) {
  stopAvisos();
  if (!container) return;

  const actor = {
    uid: userUid,
    name: String(userName || userEmail || 'Líder').trim(),
    email: userEmail,
    role: userRole
  };
  const noticesById = new Map();
  let allNotices = [];
  let activeCategory = 'todos';
  let composerOpen = false;
  let initialLoaded = false;

  container.innerHTML = `
    <div class="space-y-4">
      <!-- Barra superior slim com filtros semânticos e botões da liderança -->
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-0">
        <div id="avisos-cat-tabs" class="flex items-center gap-1 overflow-x-auto overflow-y-hidden whitespace-nowrap amz-no-scrollbar min-w-0"></div>
        ${isLeader ? `
          <div class="pb-2 flex items-center gap-2 shrink-0">
            <button id="aviso-open-noc-modal" type="button"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-xs font-bold text-emerald-200 transition">
              <span>📡 Boletim NOC (PA)</span>
            </button>
            <button id="aviso-toggle-composer" type="button"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white transition">
              <span>+ Novo Aviso</span>
            </button>
          </div>` : ''}
      </div>

      <!-- Formulário retrátil da liderança -->
      <section id="aviso-composer" class="hidden bg-slate-900 border border-sky-500/35 rounded-xl p-4 sm:p-5 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h2 id="aviso-composer-title" class="text-xs font-bold text-sky-300 uppercase tracking-wider">Publicar Novo Aviso (Liderança)</h2>
            <p class="text-[11px] text-slate-400">O comunicado aparece imediatamente para toda a operação.</p>
          </div>
          <button id="aviso-close-composer" type="button" class="text-xs text-slate-400 hover:text-white px-2 py-1 rounded hover:bg-slate-800 transition">Fechar</button>
        </div>
        <form id="aviso-form" class="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input id="aviso-titulo" type="text" required placeholder="Título do aviso"
            class="md:col-span-2 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500" />
          <select id="aviso-categoria" class="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white">
            <option value="geral">Geral</option>
            <option value="instabilidade">Instabilidade</option>
            <option value="massiva">Massiva</option>
            <option value="manutencao">Manutenção</option>
          </select>
          <button id="aviso-submit-btn" type="submit"
            class="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 rounded-lg text-xs font-bold py-2 text-white transition">
            Publicar Aviso
          </button>

          <textarea id="aviso-msg" required rows="3" placeholder="Descrição operacional detalhada..."
            class="md:col-span-4 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500"></textarea>

          <div class="md:col-span-4 flex flex-wrap items-center gap-3">
            <label for="aviso-img"
              class="cursor-pointer inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
              <svg class="w-4 h-4 text-sky-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="2"></rect>
                <circle cx="8.5" cy="8.5" r="1.5"></circle>
                <polyline points="21 15 16 10 5 21"></polyline>
              </svg>
              <span>Anexar imagem (opcional)</span>
            </label>
            <input id="aviso-img" type="file" accept="image/*" class="hidden" />
            <span id="aviso-img-name" class="text-xs text-slate-400 truncate max-w-xs">Nenhuma imagem selecionada</span>
            <button id="aviso-img-clear" type="button" class="hidden text-xs text-rose-400 hover:text-rose-300 font-semibold">Remover</button>
          </div>
        </form>
      </section>

      <!-- Card Ao Vivo: Status Operacional NOC — Pará (PA) -->
      <div id="noc-pa-live-card" class="hidden"></div>

      <!-- Lista de avisos -->
      <div id="avisos-list" class="space-y-3 text-sm text-slate-400">${renderAvisosSkeleton()}</div>
    </div>

    <!-- Modal Importar / Testar Boletim NOC (Somente PA) -->
    <div id="noc-pa-modal" class="hidden fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div class="w-full max-w-2xl rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div class="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-950/70">
          <div>
            <h3 class="text-sm font-extrabold text-white">Boletim NOC — Filtro Automático Pará (PA)</h3>
            <p class="text-[11px] text-slate-400">Cole a mensagem do grupo <strong>CALL CENTER &lt;-&gt; NOC</strong> — o portal ignora AM e publica somente PA ao vivo.</p>
          </div>
          <button id="noc-pa-modal-close" type="button" class="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold">✕</button>
        </div>

        <div class="p-4 space-y-3 overflow-y-auto">
          <div>
            <label for="noc-pa-raw-input" class="block text-[11px] font-bold uppercase text-slate-300 mb-1">Mensagem do WhatsApp (CALL CENTER &lt;-&gt; NOC)</label>
            <textarea id="noc-pa-raw-input" rows="7" placeholder="Cole aqui o boletim 📢 STATUS OPERACIONAL DA REDE..."
              class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 font-mono focus:outline-none focus:border-sky-500"></textarea>
          </div>

          <div id="noc-pa-preview-box" class="hidden rounded-xl border border-slate-800 bg-slate-950/70 p-3 space-y-2 text-xs"></div>

          <div class="rounded-lg border border-sky-800/50 bg-sky-950/25 px-3 py-2 text-[11px] text-sky-200/90 leading-relaxed">
            <strong>Integração automática (Z-API / UAZAPI):</strong> assim que o Webhook em <code>integrations/noc-whatsapp-pa-webhook.gs</code> estiver ativo, este card será atualizado automaticamente em tempo real sempre que o NOC publicar no grupo <strong>CALL CENTER &lt;-&gt; NOC</strong>.
          </div>

          <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
            <button id="noc-pa-cancel-btn" type="button" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-300">Cancelar</button>
            <button id="noc-pa-publish-btn" type="button" disabled
              class="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-extrabold text-white transition">
              Publicar Status PA Agora
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Modal de Expansão de Imagem (Lightbox) -->
    <div id="aviso-img-modal" class="hidden fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4">
      <button id="aviso-img-modal-close" type="button" title="Fechar (ESC)"
        class="absolute top-4 right-4 w-10 h-10 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-bold text-lg flex items-center justify-center transition">
        ✕
      </button>
      <img id="aviso-img-modal-src" alt="Imagem ampliada"
        class="max-w-[95vw] max-h-[90vh] rounded-xl border border-slate-700 shadow-2xl object-contain" />
    </div>
  `;

  const catTabsEl = container.querySelector('#avisos-cat-tabs');
  const nocPaLiveEl = container.querySelector('#noc-pa-live-card');
  const listEl = container.querySelector('#avisos-list');
  const composerEl = container.querySelector('#aviso-composer');
  const composerTitleEl = container.querySelector('#aviso-composer-title');
  const toggleComposerBtn = container.querySelector('#aviso-toggle-composer');
  const openNocModalBtn = container.querySelector('#aviso-open-noc-modal');
  const closeComposerBtn = container.querySelector('#aviso-close-composer');
  const formEl = container.querySelector('#aviso-form');
  const submitBtn = container.querySelector('#aviso-submit-btn');
  const imgInput = container.querySelector('#aviso-img');
  const imgNameEl = container.querySelector('#aviso-img-name');
  const imgClearBtn = container.querySelector('#aviso-img-clear');

  const nocModalEl = container.querySelector('#noc-pa-modal');
  const nocModalCloseBtn = container.querySelector('#noc-pa-modal-close');
  const nocCancelBtn = container.querySelector('#noc-pa-cancel-btn');
  const nocRawInputEl = container.querySelector('#noc-pa-raw-input');
  const nocPreviewBoxEl = container.querySelector('#noc-pa-preview-box');
  const nocPublishBtn = container.querySelector('#noc-pa-publish-btn');

  const modalEl = container.querySelector('#aviso-img-modal');
  const modalImgEl = container.querySelector('#aviso-img-modal-src');
  const modalCloseBtn = container.querySelector('#aviso-img-modal-close');

  let editingAvisoId = null;
  let existingEditImage = '';
  let removeExistingImage = false;
  let pendingDeleteId = '';
  let confirmingNocDelete = false;
  let parsedNocPreview = null;

  const resetComposerMode = () => {
    editingAvisoId = null;
    existingEditImage = '';
    removeExistingImage = false;
    formEl?.reset();
    if (composerTitleEl) composerTitleEl.textContent = 'Publicar Novo Aviso (Liderança)';
    if (submitBtn) submitBtn.textContent = 'Publicar Aviso';
    resetImageSelection();
  };

  const setComposerOpen = (open, keepEditState = false) => {
    if (!isLeader || !composerEl) return;
    composerOpen = Boolean(open);
    if (!composerOpen || !keepEditState) resetComposerMode();
    composerEl.classList.toggle('hidden', !composerOpen);
    if (toggleComposerBtn) {
      toggleComposerBtn.innerHTML = composerOpen ? '<span>✕ Fechar</span>' : '<span>+ Novo Aviso</span>';
      toggleComposerBtn.className = composerOpen
        ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition'
        : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white transition';
    }
    if (composerOpen) {
      container.querySelector('#aviso-titulo')?.focus();
    }
  };

  toggleComposerBtn?.addEventListener('click', () => setComposerOpen(!composerOpen));
  closeComposerBtn?.addEventListener('click', () => setComposerOpen(false));

  const closeNocModal = () => {
    nocModalEl?.classList.add('hidden');
  };

  const renderNocPreview = () => {
    if (!nocPreviewBoxEl || !nocPublishBtn) return;
    const raw = nocRawInputEl?.value || '';
    if (!raw.trim()) {
      parsedNocPreview = null;
      nocPreviewBoxEl.classList.add('hidden');
      nocPreviewBoxEl.innerHTML = '';
      nocPublishBtn.disabled = true;
      return;
    }
    const parsed = parseNocBulletinPA(raw);
    parsedNocPreview = parsed;
    if (!parsed) {
      nocPreviewBoxEl.className = 'rounded-xl border border-amber-700/60 bg-amber-950/30 p-3 text-xs text-amber-200';
      nocPreviewBoxEl.innerHTML = 'Nenhuma seção do <strong>Pará (PA)</strong> foi reconhecida neste texto. Certifique-se de colar o boletim <code>📢 STATUS OPERACIONAL DA REDE</code> contendo <code>LINKS REDE PA</code> ou <code>EVENTOS FTTH - PA</code>.';
      nocPreviewBoxEl.classList.remove('hidden');
      nocPublishBtn.disabled = true;
      return;
    }
    nocPreviewBoxEl.className = 'rounded-xl border border-emerald-700/50 bg-slate-950/80 p-3 space-y-2 text-xs';
    nocPreviewBoxEl.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
        <span class="font-extrabold text-emerald-300">✓ Prévia filtrada (Somente PA — AM ignorado)</span>
        <span class="text-[11px] text-slate-400">${esc(parsed.atualizadoEm || 'Agora')} • ${parsed.eventosPa.length} evento(s) PA</span>
      </div>
      <pre class="text-[11px] text-slate-200 whitespace-pre-wrap font-sans leading-relaxed max-h-52 overflow-y-auto">${esc(parsed.mensagem)}</pre>
    `;
    nocPreviewBoxEl.classList.remove('hidden');
    nocPublishBtn.disabled = false;
  };

  const openNocModal = () => {
    if (!isLeader || !nocModalEl) return;
    if (nocRawInputEl) nocRawInputEl.value = '';
    renderNocPreview();
    nocModalEl.classList.remove('hidden');
    nocRawInputEl?.focus();
  };

  openNocModalBtn?.addEventListener('click', openNocModal);
  nocModalCloseBtn?.addEventListener('click', closeNocModal);
  nocCancelBtn?.addEventListener('click', closeNocModal);
  nocModalEl?.addEventListener('click', (e) => {
    if (e.target === nocModalEl) closeNocModal();
  });
  nocRawInputEl?.addEventListener('input', renderNocPreview);

  nocPublishBtn?.addEventListener('click', async () => {
    if (!isLeader || !parsedNocPreview) return;
    nocPublishBtn.disabled = true;
    nocPublishBtn.textContent = 'Publicando...';
    try {
      const p = parsedNocPreview;
      await setDoc(doc(db, 'avisos', NOC_PA_DOC_ID), {
        titulo: p.titulo,
        categoria: p.categoria,
        mensagem: p.mensagem,
        imagemBase64: '',
        source: 'noc_whatsapp_pa',
        uf: 'PA',
        nocPaJson: JSON.stringify(p),
        authorName: `NOC PA • via ${actor.name}`,
        ativo: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        updatedBy: actor.name
      });

      logLeaderAction({
        db,
        module: 'avisos',
        action: 'update',
        summary: `Atualizou Status NOC (PA) — ${p.atualizadoEm || 'agora'}`,
        target: `${p.eventosPa.length} evento(s) PA`,
        details: p.mensagem.slice(0, 600),
        actor
      });

      closeNocModal();
      showPortalToast('Status NOC (PA) publicado ao vivo para toda a operação!', 'success');
    } catch (err) {
      showPortalToast(`Erro ao publicar Status NOC (PA): ${err.message}`, 'error');
    } finally {
      nocPublishBtn.disabled = false;
      nocPublishBtn.textContent = 'Publicar Status PA Agora';
    }
  });

  const closeModal = () => {
    modalEl.classList.add('hidden');
    modalImgEl.removeAttribute('src');
  };

  const openModal = (src) => {
    if (!src) return;
    modalImgEl.src = src;
    modalEl.classList.remove('hidden');
  };

  modalCloseBtn.addEventListener('click', closeModal);
  modalEl.addEventListener('click', (e) => {
    if (e.target === modalEl) closeModal();
  });

  keydownHandler = (e) => {
    if (e.key === 'Escape') {
      if (!modalEl.classList.contains('hidden')) closeModal();
      else if (nocModalEl && !nocModalEl.classList.contains('hidden')) closeNocModal();
    }
  };
  document.addEventListener('keydown', keydownHandler);

  const resetImageSelection = () => {
    if (imgInput) imgInput.value = '';
    if (imgNameEl) imgNameEl.textContent = 'Nenhuma imagem selecionada';
    if (imgClearBtn) imgClearBtn.classList.add('hidden');
  };

  const sanitizeAvisoImageSrc = (raw) => {
    const s = String(raw || '').trim();
    if (!s) return '';
    if (/^https:\/\//i.test(s)) return s;
    if (/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(s)) return s;
    return '';
  };

  function getNocPaNotice() {
    return allNotices.find(n => n.id === NOC_PA_DOC_ID || n.data?.source === 'noc_whatsapp_pa') || null;
  }

  function renderNocPaLiveCard() {
    if (!nocPaLiveEl) return;
    const nocEntry = getNocPaNotice();
    if (!nocEntry) {
      nocPaLiveEl.classList.add('hidden');
      nocPaLiveEl.innerHTML = '';
      return;
    }
    const nocCat = getCategoryKey(nocEntry.data?.categoria);
    const shouldShow = activeCategory === 'todos' || activeCategory === nocCat || activeCategory === 'manutencao';
    if (!shouldShow) {
      nocPaLiveEl.classList.add('hidden');
      return;
    }
    const parsed = parseStoredNocPa(nocEntry.data);
    if (!parsed) {
      nocPaLiveEl.classList.add('hidden');
      nocPaLiveEl.innerHTML = '';
      return;
    }
    nocPaLiveEl.innerHTML = renderNocPaCardHtml(parsed, nocEntry.data, {
      isLeader,
      confirmingDelete: confirmingNocDelete
    });
    nocPaLiveEl.classList.remove('hidden');
  }

  nocPaLiveEl?.addEventListener('click', async (e) => {
    const nocEntry = getNocPaNotice();
    if (!nocEntry) return;

    if (e.target.closest('#noc-pa-copy-btn')) {
      const txt = nocEntry.data?.mensagem || '';
      if (txt && navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(txt)
          .then(() => showPortalToast('Resumo NOC (PA) copiado!', 'success'))
          .catch(() => showPortalToast('Não foi possível copiar.', 'error'));
      }
      return;
    }

    if (!isLeader) return;

    if (e.target.closest('#noc-pa-edit-btn')) {
      openNocModal();
      return;
    }

    if (e.target.closest('#noc-pa-ask-del')) {
      confirmingNocDelete = true;
      renderNocPaLiveCard();
      return;
    }

    if (e.target.closest('#noc-pa-cancel-del')) {
      confirmingNocDelete = false;
      renderNocPaLiveCard();
      return;
    }

    if (e.target.closest('#noc-pa-confirm-del')) {
      try {
        await deleteDoc(doc(db, 'avisos', nocEntry.id));
        confirmingNocDelete = false;
        logLeaderAction({
          db,
          module: 'avisos',
          action: 'delete',
          summary: 'Limpou painel Status NOC (PA)',
          target: 'Status Operacional NOC (PA)',
          actor
        });
        showPortalToast('Painel Status NOC (PA) removido.', 'info');
      } catch (err) {
        showPortalToast(`Erro ao limpar Status NOC (PA): ${err.message}`, 'error');
      }
    }
  });

  function renderCategoryTabs() {
    const counts = { todos: allNotices.length, massiva: 0, instabilidade: 0, manutencao: 0, geral: 0 };
    allNotices.forEach(n => {
      const k = getCategoryKey(n.data?.categoria);
      counts[k] = (counts[k] || 0) + 1;
    });

    catTabsEl.innerHTML = CATEGORY_ORDER.map(key => {
      const active = activeCategory === key;
      const meta = CATEGORY_META[key];
      const label = key === 'todos' ? 'Todos' : meta.label;
      const dot = key !== 'todos'
        ? `<span class="w-1.5 h-1.5 rounded-full ${meta.dotCls} shrink-0"></span>`
        : '';
      return `
        <button type="button" data-cat="${key}"
          class="aviso-cat-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs transition shrink-0 ${
            active
              ? 'border-b-2 border-sky-400 text-white font-semibold'
              : 'border-b-2 border-transparent text-slate-400 hover:text-slate-200 font-medium'
          }">
          ${dot}
          <span>${esc(label)}</span>
          <span class="text-[10px] font-mono px-1.5 py-0.5 rounded-full ${active ? 'bg-sky-500/20 text-sky-300' : 'bg-slate-800 text-slate-400'}">${counts[key] || 0}</span>
        </button>`;
    }).join('');
  }

  function renderNoticesList() {
    renderCategoryTabs();
    renderNocPaLiveCard();
    if (!initialLoaded) return;

    const nocEntry = getNocPaNotice();
    const regularNotices = nocEntry
      ? allNotices.filter(n => n.id !== nocEntry.id)
      : allNotices;

    const filtered = activeCategory === 'todos'
      ? regularNotices
      : regularNotices.filter(n => getCategoryKey(n.data?.categoria) === activeCategory);

    if (!filtered.length) {
      if (nocEntry && !nocPaLiveEl?.classList.contains('hidden')) {
        listEl.innerHTML = '';
        return;
      }
      const emptyLabel = activeCategory === 'todos'
        ? 'Nenhum aviso operacional publicado no momento.'
        : `Nenhum aviso encontrado na categoria "${CATEGORY_META[activeCategory]?.label || activeCategory}".`;
      listEl.innerHTML = `
        <div class="rounded-xl bg-slate-900 border border-slate-800 p-8 text-center space-y-1.5">
          <p class="text-xs font-semibold text-slate-300">${esc(emptyLabel)}</p>
          ${activeCategory !== 'todos'
            ? '<button type="button" class="aviso-reset-filter mt-1 text-xs text-sky-400 hover:text-sky-300 font-semibold">Mostrar todos os avisos</button>'
            : ''}
        </div>`;
      return;
    }

    listEl.innerHTML = filtered.map(({ id, data: item }) => {
      const catKey = getCategoryKey(item.categoria);
      const meta = CATEGORY_META[catKey];
      const imgSrc = sanitizeAvisoImageSrc(item.imagemBase64 || item.imagemUrl || '');
      const dateStr = formatAvisoDate(item.createdAt);
      const authorStr = String(item.authorName || '').trim();
      const editedTag = item.updatedAt ? ' • Editado' : '';
      const metaLine = [dateStr, authorStr ? `Por ${authorStr}` : ''].filter(Boolean).join(' • ') + editedTag;
      const isConfirmingDel = pendingDeleteId === id;

      return `
        <article class="rounded-xl bg-slate-900 border border-slate-800 border-l-[3px] ${meta.borderCls} p-4 space-y-2.5 transition hover:border-slate-700">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2 min-w-0">
              <span class="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border ${meta.badgeCls}">
                <span class="w-1.5 h-1.5 rounded-full ${meta.dotCls}"></span>
                ${esc(meta.label)}
              </span>
              ${metaLine ? `<span class="text-[11px] text-slate-400">${esc(metaLine)}</span>` : ''}
            </div>
            ${isLeader ? `
              <div class="flex items-center gap-1.5 shrink-0">
                ${isConfirmingDel ? `
                  <span class="text-[10px] text-rose-300 font-bold">Excluir?</span>
                  <button type="button" data-id="${esc(id)}" class="btn-confirm-del-aviso text-[10px] px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white font-bold transition">Sim</button>
                  <button type="button" class="btn-cancel-del-aviso text-[10px] px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold transition">Não</button>
                ` : `
                  <button type="button" data-id="${esc(id)}"
                    class="btn-edit-aviso text-[11px] px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold transition">
                    Editar
                  </button>
                  <button type="button" data-id="${esc(id)}"
                    class="btn-del-aviso text-[11px] px-2.5 py-1 rounded-md bg-rose-950/60 hover:bg-rose-700 border border-rose-800/80 text-rose-200 font-semibold transition">
                    Excluir
                  </button>
                `}
              </div>` : ''}
          </div>
          <h3 class="text-sm sm:text-[15px] font-bold text-white leading-snug">${esc(item.titulo)}</h3>
          <p class="text-xs sm:text-sm text-slate-300 leading-relaxed whitespace-pre-line">${esc(item.mensagem)}</p>
          ${imgSrc ? `
            <div class="pt-1">
              <img src="${esc(imgSrc)}" alt="Imagem do comunicado" title="Clique para ampliar" referrerpolicy="no-referrer"
                class="aviso-img-expand cursor-zoom-in max-h-80 rounded-lg border border-slate-700 object-contain bg-slate-950/60 hover:opacity-90 transition" />
            </div>` : ''}
        </article>`;
    }).join('');
  }

  catTabsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.aviso-cat-btn');
    if (!btn) return;
    activeCategory = btn.dataset.cat || 'todos';
    renderNoticesList();
  });

  if (isLeader && imgInput) {
    imgInput.addEventListener('change', () => {
      const file = imgInput.files?.[0];
      if (!file) {
        resetImageSelection();
        return;
      }
      if (file.size > MAX_INPUT_MB * 1024 * 1024) {
        showPortalToast(`A imagem excede o limite de ${MAX_INPUT_MB} MB.`, 'error');
        resetImageSelection();
        return;
      }
      removeExistingImage = false;
      imgNameEl.textContent = `${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB)`;
      imgClearBtn.classList.remove('hidden');
    });

    imgClearBtn.addEventListener('click', () => {
      if (editingAvisoId && existingEditImage) {
        removeExistingImage = true;
      }
      resetImageSelection();
    });
  }

  if (isLeader && formEl) {
    formEl.addEventListener('submit', async (e) => {
      e.preventDefault();
      const titulo = container.querySelector('#aviso-titulo').value.trim();
      const mensagem = container.querySelector('#aviso-msg').value.trim();
      const categoria = container.querySelector('#aviso-categoria').value;
      if (!titulo || !mensagem) {
        showPortalToast('Preencha o título e a mensagem do aviso.', 'error');
        return;
      }

      const isEditing = Boolean(editingAvisoId);
      submitBtn.disabled = true;
      submitBtn.textContent = isEditing ? 'Salvando...' : 'Publicando...';

      try {
        let imagemBase64 = isEditing
          ? (removeExistingImage ? '' : existingEditImage)
          : '';
        const file = imgInput?.files?.[0];

        if (file) {
          imagemBase64 = await compressImageToBase64(file);
        }

        if (isEditing) {
          await updateDoc(doc(db, 'avisos', editingAvisoId), {
            titulo,
            categoria,
            mensagem,
            imagemBase64,
            updatedAt: serverTimestamp(),
            updatedBy: actor.name
          });

          logLeaderAction({
            db,
            module: 'avisos',
            action: 'update',
            summary: `Editou aviso "${titulo}"`,
            target: `Categoria: ${categoria}`,
            details: `${mensagem}${imagemBase64 ? ' • (com imagem anexada)' : ''}`,
            actor
          });

          setComposerOpen(false);
          showPortalToast('Aviso atualizado com sucesso!', 'success');
        } else {
          await addDoc(collection(db, 'avisos'), {
            titulo,
            categoria,
            mensagem,
            imagemBase64,
            authorName: actor.name,
            ativo: true,
            createdAt: serverTimestamp()
          });

          logLeaderAction({
            db,
            module: 'avisos',
            action: 'create',
            summary: `Publicou aviso "${titulo}"`,
            target: `Categoria: ${categoria}`,
            details: `${mensagem}${imagemBase64 ? ' • (com imagem anexada)' : ''}`,
            actor
          });

          setComposerOpen(false);
          showPortalToast('Aviso publicado com sucesso!', 'success');
        }
      } catch (err) {
        showPortalToast(`Erro ao ${isEditing ? 'atualizar' : 'publicar'} aviso: ${err.message}`, 'error');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = editingAvisoId ? 'Salvar Alterações' : 'Publicar Aviso';
      }
    });
  }

  listEl.addEventListener('click', async (e) => {
    const resetBtn = e.target.closest('.aviso-reset-filter');
    if (resetBtn) {
      activeCategory = 'todos';
      renderNoticesList();
      return;
    }

    const imgEl = e.target.closest('.aviso-img-expand');
    if (imgEl) {
      openModal(imgEl.src);
      return;
    }

    if (!isLeader) return;

    const editBtn = e.target.closest('.btn-edit-aviso');
    if (editBtn) {
      const docId = editBtn.dataset.id;
      const item = noticesById.get(docId);
      if (!item) return;
      editingAvisoId = docId;
      existingEditImage = String(item.imagemBase64 || '');
      removeExistingImage = false;
      container.querySelector('#aviso-titulo').value = item.titulo || '';
      container.querySelector('#aviso-categoria').value = getCategoryKey(item.categoria);
      container.querySelector('#aviso-msg').value = item.mensagem || '';
      if (composerTitleEl) composerTitleEl.textContent = 'Editando Aviso (Liderança)';
      if (submitBtn) submitBtn.textContent = 'Salvar Alterações';
      if (imgInput) imgInput.value = '';
      if (existingEditImage) {
        if (imgNameEl) imgNameEl.textContent = 'Imagem atual mantida (anexe outra para substituir)';
        if (imgClearBtn) imgClearBtn.classList.remove('hidden');
      } else {
        resetImageSelection();
      }
      setComposerOpen(true, true);
      composerEl?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }

    const askDelBtn = e.target.closest('.btn-del-aviso');
    if (askDelBtn) {
      pendingDeleteId = askDelBtn.dataset.id;
      renderNoticesList();
      return;
    }

    if (e.target.closest('.btn-cancel-del-aviso')) {
      pendingDeleteId = '';
      renderNoticesList();
      return;
    }

    const confirmBtn = e.target.closest('.btn-confirm-del-aviso');
    if (!confirmBtn) return;

    const docId = confirmBtn.dataset.id;
    const prevNotice = noticesById.get(docId);
    confirmBtn.disabled = true;
    confirmBtn.textContent = '...';

    try {
      await deleteDoc(doc(db, 'avisos', docId));
      if (editingAvisoId === docId) setComposerOpen(false);
      pendingDeleteId = '';
      logLeaderAction({
        db,
        module: 'avisos',
        action: 'delete',
        summary: `Excluiu aviso "${prevNotice?.titulo || docId}"`,
        target: prevNotice?.categoria ? `Categoria: ${prevNotice.categoria}` : 'Mural de Avisos',
        details: prevNotice?.mensagem || '',
        actor
      });
      showPortalToast('Aviso excluído.', 'info');
    } catch (err) {
      showPortalToast('Erro ao excluir aviso: ' + err.message, 'error');
      pendingDeleteId = '';
      renderNoticesList();
    }
  });

  renderCategoryTabs();

  const q = query(collection(db, 'avisos'), orderBy('createdAt', 'desc'));
  unsub = onSnapshot(q, (snapshot) => {
    initialLoaded = true;
    noticesById.clear();
    allNotices = snapshot.docs.map(d => {
      const data = d.data() || {};
      noticesById.set(d.id, data);
      return { id: d.id, data };
    });
    renderNoticesList();
  }, (err) => {
    listEl.innerHTML = `<div class="rounded-xl bg-rose-950/40 border border-rose-800 p-4 text-xs text-rose-300">Erro ao carregar avisos: ${esc(err.message)}</div>`;
  });
}
