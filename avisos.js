import {
  collection,
  addDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const esc = (str) => String(str || '').replace(/[&<>"']/g, m => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[m]));

let unsub = null;

export function stopAvisos() {
  if (unsub) {
    unsub();
    unsub = null;
  }
}

export function initAvisos({ db, container, isLeader }) {
  stopAvisos();
  if (!container) return;

  container.innerHTML = `
    <div class="space-y-6">
      <section class="${isLeader ? '' : 'hidden'} bg-slate-900 border border-slate-800 rounded-xl p-5">
        <h2 class="text-sm font-semibold text-blue-400 uppercase mb-3">Publicar Novo Aviso (Liderança)</h2>
        <form id="aviso-form" class="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input id="aviso-titulo" type="text" required placeholder="Título do aviso"
            class="md:col-span-2 px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm" />
          <select id="aviso-categoria" class="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm">
            <option value="geral">Geral</option>
            <option value="instabilidade">Instabilidade</option>
            <option value="massiva">Massiva</option>
            <option value="manutencao">Manutenção</option>
          </select>
          <button type="submit" class="bg-emerald-600 hover:bg-emerald-500 rounded-lg text-sm font-semibold py-2">Publicar</button>
          <textarea id="aviso-msg" required rows="2" placeholder="Descrição operacional..."
            class="md:col-span-4 px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm"></textarea>
        </form>
      </section>

      <section class="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <h2 class="text-sm font-semibold text-slate-300 uppercase mb-4">Avisos Operacionais</h2>
        <div id="avisos-list" class="space-y-3 text-sm text-slate-400">Carregando...</div>
      </section>
    </div>
  `;

  const listEl = container.querySelector('#avisos-list');
  const formEl = container.querySelector('#aviso-form');

  if (isLeader && formEl) {
    formEl.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await addDoc(collection(db, 'avisos'), {
          titulo: container.querySelector('#aviso-titulo').value.trim(),
          categoria: container.querySelector('#aviso-categoria').value,
          mensagem: container.querySelector('#aviso-msg').value.trim(),
          ativo: true,
          createdAt: serverTimestamp()
        });
        e.target.reset();
      } catch (err) {
        alert('Erro ao publicar aviso: ' + err.message);
      }
    });
  }

  const q = query(collection(db, 'avisos'), orderBy('createdAt', 'desc'));
  unsub = onSnapshot(q, (snapshot) => {
    if (snapshot.empty) {
      listEl.innerHTML = '<p class="text-slate-500">Nenhum aviso publicado.</p>';
      return;
    }
    listEl.innerHTML = snapshot.docs.map(d => {
      const item = d.data();
      return `
        <div class="p-4 rounded-lg bg-slate-800/70 border border-slate-700">
          <div class="flex items-center justify-between mb-1">
            <strong class="text-white">${esc(item.titulo)}</strong>
            <span class="text-xs px-2 py-0.5 rounded bg-slate-700 text-slate-200 uppercase">${esc(item.categoria)}</span>
          </div>
          <p class="text-slate-300 whitespace-pre-line">${esc(item.mensagem)}</p>
        </div>`;
    }).join('');
  }, (err) => {
    listEl.innerHTML = `<p class="text-red-400">Erro ao carregar avisos: ${esc(err.message)}</p>`;
  });
}
