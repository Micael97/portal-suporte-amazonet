export function initPops({ container }) {
  if (!container) return;

  container.innerHTML = `
    <div class="rounded-xl border border-slate-800 bg-slate-900 p-10 text-center flex flex-col items-center justify-center min-h-[320px] space-y-3">
      <div class="w-12 h-12 rounded-full bg-amber-950/60 border border-amber-700/70 flex items-center justify-center text-amber-300">
        <svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"></path>
        </svg>
      </div>
      <span class="px-3 py-1 rounded-full bg-amber-950/70 border border-amber-700/80 text-amber-300 text-xs font-extrabold uppercase tracking-wider">
        Em Produção
      </span>
      <h2 class="text-lg font-bold text-white">POPs e Manuais Operacionais</h2>
      <p class="text-xs text-slate-400 max-w-md">
        Esta seção está em desenvolvimento e será disponibilizada em breve para a equipe de suporte.
      </p>
    </div>
  `;
}

export function stopPops() {}
