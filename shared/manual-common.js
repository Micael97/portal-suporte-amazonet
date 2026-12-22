/* Utilitários compartilhados pelas páginas HTML independentes (manuais e simuladores) */
(function () {
  let toastTimer = null;

  function esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }

  function norm(str) {
    return String(str ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function showToast(msg, isError) {
    let el = document.getElementById('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      el.className = 'hidden fixed bottom-4 right-4 bg-slate-900 border px-3.5 py-2 rounded-lg shadow-xl text-xs font-bold z-50';
      document.body.appendChild(el);
    }
    el.classList.remove('border-emerald-500/60', 'text-emerald-300', 'border-rose-500/60', 'text-rose-300');
    if (isError) {
      el.classList.add('border-rose-500/60', 'text-rose-300');
    } else {
      el.classList.add('border-emerald-500/60', 'text-emerald-300');
    }
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.add('hidden');
    }, 2400);
  }

  function fallbackCopy(text, onDone, onError) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (_) {
      ok = false;
    }
    document.body.removeChild(ta);
    if (ok) {
      if (onDone) onDone();
    } else if (onError) {
      onError();
    } else {
      showToast('Não foi possível copiar automaticamente. Copie manualmente.', true);
    }
  }

  function copyText(text, onDone, onError) {
    const str = String(text ?? '');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(str)
        .then(function () { if (onDone) onDone(); })
        .catch(function () { fallbackCopy(str, onDone, onError); });
    } else {
      fallbackCopy(str, onDone, onError);
    }
  }

  function initScrollSpy() {
    const chapters = Array.from(document.querySelectorAll('section[data-chapter]'));
    const links = Array.from(document.querySelectorAll('#toc-nav a[data-toc]'));
    if (!chapters.length || !links.length) return;

    const setActive = function (id) {
      links.forEach(function (a) {
        a.classList.toggle('active', a.dataset.toc === id);
      });
    };

    if (typeof IntersectionObserver !== 'undefined') {
      const observer = new IntersectionObserver(function (entries) {
        const visible = entries
          .filter(function (e) { return e.isIntersecting; })
          .sort(function (a, b) { return a.boundingClientRect.top - b.boundingClientRect.top; });
        if (visible.length) setActive(visible[0].target.dataset.chapter);
      }, { rootMargin: '-10% 0px -65% 0px', threshold: 0.05 });

      chapters.forEach(function (sec) { observer.observe(sec); });
    }

    links.forEach(function (a) {
      a.addEventListener('click', function () { setActive(a.dataset.toc); });
    });
  }

  function injectStandaloneBackBar() {
    if (window.self !== window.top) return;
    if (document.getElementById('amz-standalone-bar')) return;

    const bar = document.createElement('div');
    bar.id = 'amz-standalone-bar';
    bar.className = 'w-full max-w-6xl mx-auto mb-3 flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border border-slate-800 bg-slate-900/85 text-[11px] text-slate-300 shrink-0';
    bar.innerHTML =
      '<a href="./index.html" class="inline-flex items-center gap-1.5 font-bold text-sky-300 hover:text-sky-200 transition">← Voltar ao Portal Amazonet</a>' +
      '<span class="text-slate-500 hidden sm:inline">Modo Tela Cheia</span>';
    document.body.insertBefore(bar, document.body.firstChild);
  }

  function renderFaq(containerId, items) {
    const wrap = document.getElementById(containerId);
    if (!wrap || !Array.isArray(items)) return;
    wrap.innerHTML = items.map(function (item, idx) {
      return (
        '<details ' + (idx === 0 ? 'open ' : '') + 'class="sub-box rounded-xl overflow-hidden">' +
          '<summary class="px-4 py-3 flex items-center justify-between gap-3 font-bold text-slate-100 hover:bg-slate-800/40 transition cursor-pointer">' +
            '<span>' + item.q + '</span>' +
            '<span class="chev text-sky-400 transition-transform shrink-0">▾</span>' +
          '</summary>' +
          '<div class="px-4 pb-3.5 pt-1 text-slate-300 leading-relaxed border-t border-slate-800/70">' +
            item.a +
          '</div>' +
        '</details>'
      );
    }).join('');
  }

  window.AMZManual = {
    esc: esc,
    norm: norm,
    showToast: showToast,
    copyText: copyText,
    initScrollSpy: initScrollSpy,
    renderFaq: renderFaq,
    injectStandaloneBackBar: injectStandaloneBackBar
  };

  document.addEventListener('DOMContentLoaded', function () {
    injectStandaloneBackBar();
    initScrollSpy();
  });
})();
