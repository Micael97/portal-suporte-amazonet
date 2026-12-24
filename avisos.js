import {
  collection,
  addDoc,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

import { esc } from "./shared/utils.js";
import { logLeaderAction } from "./shared/audit-log.js";

const MAX_INPUT_MB = 8;
const MAX_BASE64_CHARS = 800000;
let unsub = null;
let keydownHandler = null;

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

  container.innerHTML = `
    <div class="space-y-6">
      <section class="${isLeader ? '' : 'hidden'} bg-slate-900 border border-slate-800 rounded-xl p-5">
        <h2 class="text-sm font-semibold text-blue-400 uppercase mb-3">Publicar Novo Aviso (Liderança)</h2>
        <form id="aviso-form" class="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input id="aviso-titulo" type="text" required placeholder="Título do aviso"
            class="md:col-span-2 px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm text-white" />
          <select id="aviso-categoria" class="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm text-white">
            <option value="geral">Geral</option>
            <option value="instabilidade">Instabilidade</option>
            <option value="massiva">Massiva</option>
            <option value="manutencao">Manutenção</option>
          </select>
          <button id="aviso-submit-btn" type="submit"
            class="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 rounded-lg text-sm font-semibold py-2 text-white transition">
            Publicar
          </button>

          <textarea id="aviso-msg" required rows="2" placeholder="Descrição operacional..."
            class="md:col-span-4 px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm text-white"></textarea>

          <div class="md:col-span-4 flex flex-wrap items-center gap-3">
            <label for="aviso-img"
              class="cursor-pointer inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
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

      <section class="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <h2 class="text-sm font-semibold text-slate-300 uppercase mb-4">Avisos Operacionais</h2>
        <div id="avisos-list" class="space-y-3 text-sm text-slate-400">Carregando...</div>
      </section>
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

  const listEl = container.querySelector('#avisos-list');
  const formEl = container.querySelector('#aviso-form');
  const submitBtn = container.querySelector('#aviso-submit-btn');
  const imgInput = container.querySelector('#aviso-img');
  const imgNameEl = container.querySelector('#aviso-img-name');
  const imgClearBtn = container.querySelector('#aviso-img-clear');

  const modalEl = container.querySelector('#aviso-img-modal');
  const modalImgEl = container.querySelector('#aviso-img-modal-src');
  const modalCloseBtn = container.querySelector('#aviso-img-modal-close');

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
    if (e.key === 'Escape' && !modalEl.classList.contains('hidden')) closeModal();
  };
  document.addEventListener('keydown', keydownHandler);

  const resetImageSelection = () => {
    if (imgInput) imgInput.value = '';
    if (imgNameEl) imgNameEl.textContent = 'Nenhuma imagem selecionada';
    if (imgClearBtn) imgClearBtn.classList.add('hidden');
  };

  if (isLeader && imgInput) {
    imgInput.addEventListener('change', () => {
      const file = imgInput.files?.[0];
      if (!file) {
        resetImageSelection();
        return;
      }
      if (file.size > MAX_INPUT_MB * 1024 * 1024) {
        alert(`A imagem excede o limite de ${MAX_INPUT_MB} MB.`);
        resetImageSelection();
        return;
      }
      imgNameEl.textContent = `${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB)`;
      imgClearBtn.classList.remove('hidden');
    });

    imgClearBtn.addEventListener('click', resetImageSelection);
  }

  if (isLeader && formEl) {
    formEl.addEventListener('submit', async (e) => {
      e.preventDefault();
      const titulo = container.querySelector('#aviso-titulo').value.trim();
      const mensagem = container.querySelector('#aviso-msg').value.trim();
      const categoria = container.querySelector('#aviso-categoria').value;
      if (!titulo || !mensagem) {
        alert('Preencha o título e a mensagem do aviso.');
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Publicando...';

      try {
        let imagemBase64 = '';
        const file = imgInput?.files?.[0];

        if (file) {
          imagemBase64 = await compressImageToBase64(file);
        }

        await addDoc(collection(db, 'avisos'), {
          titulo,
          categoria,
          mensagem,
          imagemBase64,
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

        e.target.reset();
        resetImageSelection();
      } catch (err) {
        alert('Erro ao publicar aviso: ' + err.message);
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Publicar';
      }
    });
  }

  listEl.addEventListener('click', async (e) => {
    const imgEl = e.target.closest('.aviso-img-expand');
    if (imgEl) {
      openModal(imgEl.src);
      return;
    }

    if (!isLeader) return;
    const btn = e.target.closest('.btn-del-aviso');
    if (!btn) return;
    if (!confirm('Deseja realmente excluir este aviso?')) return;

    const docId = btn.dataset.id;
    const prevNotice = noticesById.get(docId);
    btn.disabled = true;
    btn.textContent = 'Excluindo...';

    try {
      await deleteDoc(doc(db, 'avisos', docId));
      logLeaderAction({
        db,
        module: 'avisos',
        action: 'delete',
        summary: `Excluiu aviso "${prevNotice?.titulo || docId}"`,
        target: prevNotice?.categoria ? `Categoria: ${prevNotice.categoria}` : 'Mural de Avisos',
        details: prevNotice?.mensagem || '',
        actor
      });
    } catch (err) {
      alert('Erro ao excluir aviso: ' + err.message);
      btn.disabled = false;
      btn.textContent = 'Excluir';
    }
  });

  const q = query(collection(db, 'avisos'), orderBy('createdAt', 'desc'));
  unsub = onSnapshot(q, (snapshot) => {
    noticesById.clear();
    snapshot.docs.forEach(d => noticesById.set(d.id, d.data() || {}));

    if (snapshot.empty) {
      listEl.innerHTML = '<p class="text-slate-500">Nenhum aviso publicado.</p>';
      return;
    }

    const sanitizeAvisoImageSrc = (raw) => {
      const s = String(raw || '').trim();
      if (!s) return '';
      if (/^https:\/\//i.test(s)) return s;
      if (/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(s)) return s;
      return '';
    };

    listEl.innerHTML = snapshot.docs.map(d => {
      const item = d.data();
      const imgSrc = sanitizeAvisoImageSrc(item.imagemBase64 || item.imagemUrl || '');
      return `
        <div class="p-4 rounded-lg bg-slate-800/70 border border-slate-700 space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <strong class="text-white">${esc(item.titulo)}</strong>
            <div class="flex items-center gap-2 shrink-0">
              <span class="text-xs px-2 py-0.5 rounded bg-slate-700 text-slate-200 uppercase">${esc(item.categoria)}</span>
              ${isLeader ? `
                <button type="button" data-id="${esc(d.id)}"
                  class="btn-del-aviso text-xs px-2.5 py-0.5 rounded bg-rose-950/70 hover:bg-rose-700 border border-rose-800 text-rose-200 font-semibold transition">
                  Excluir
                </button>` : ''}
            </div>
          </div>
          <p class="text-slate-300 whitespace-pre-line">${esc(item.mensagem)}</p>
          ${imgSrc ? `
            <div class="pt-1">
              <img src="${esc(imgSrc)}" alt="Imagem do comunicado" title="Clique para ampliar" referrerpolicy="no-referrer"
                class="aviso-img-expand cursor-zoom-in max-h-80 rounded-lg border border-slate-700 object-contain bg-slate-950/60 hover:opacity-90 transition" />
            </div>` : ''}
        </div>`;
    }).join('');
  }, (err) => {
    listEl.innerHTML = `<p class="text-red-400">Erro ao carregar avisos: ${esc(err.message)}</p>`;
  });
}
