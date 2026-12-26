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
      el.className = 'hidden fixed bottom-4 left-4 right-4 sm:left-auto sm:right-4 max-w-[calc(100vw-2rem)] bg-slate-900 border px-3.5 py-2 rounded-lg shadow-xl text-xs font-bold z-50';
      document.body.appendChild(el);
    }
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.classList.add('left-4', 'sm:left-auto', 'max-w-[calc(100vw-2rem)]');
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
    }, 2600);
  }

  function fallbackCopy(text, onDone, onError) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.left = '0';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    try {
      ta.focus({ preventScroll: true });
    } catch (_) {
      ta.focus();
    }
    ta.select();
    try {
      ta.setSelectionRange(0, text.length);
    } catch (_) {}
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
      try {
        navigator.clipboard.writeText(str)
          .then(function () { if (onDone) onDone(); })
          .catch(function () { fallbackCopy(str, onDone, onError); });
      } catch (_) {
        fallbackCopy(str, onDone, onError);
      }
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

    let rafPending = false;
    const updateActiveFromScroll = function () {
      rafPending = false;
      const docEl = document.documentElement;
      const atBottom = (window.innerHeight + window.scrollY) >= (docEl.scrollHeight - 24);
      if (atBottom) {
        setActive(chapters[chapters.length - 1].dataset.chapter);
        return;
      }
      const thresholdY = Math.min(180, window.innerHeight * 0.28);
      let currentId = chapters[0].dataset.chapter;
      for (let i = 0; i < chapters.length; i++) {
        if (chapters[i].getBoundingClientRect().top <= thresholdY) {
          currentId = chapters[i].dataset.chapter;
        } else {
          break;
        }
      }
      setActive(currentId);
    };

    const onScroll = function () {
      if (rafPending) return;
      rafPending = true;
      window.requestAnimationFrame(updateActiveFromScroll);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    updateActiveFromScroll();

    links.forEach(function (a) {
      a.addEventListener('click', function () { setActive(a.dataset.toc); });
    });
  }

  function injectStandaloneBackBar() {
    let isEmbedded = false;
    try {
      isEmbedded = window.self !== window.top;
    } catch (_) {
      isEmbedded = true;
    }
    if (isEmbedded) return;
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
            '<span>' + esc(item.q) + '</span>' +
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

  function bootManualCommon() {
    injectStandaloneBackBar();
    initScrollSpy();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootManualCommon);
  } else {
    bootManualCommon();
  }
})();
