// Utilitários compartilhados do Portal Suporte Amazonet

export const esc = (str) => String(str ?? '').replace(/[&<>"']/g, m => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[m]));

export const norm = (str) => String(str ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/\s+/g, ' ')
  .trim();

export const toISO = (dt) => (dt instanceof Date && !Number.isNaN(dt.getTime()))
  ? `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
  : '';

export const dayBR = (iso) => (iso && iso.includes('-'))
  ? iso.split('-').reverse().join('/')
  : '—';

export function addDaysISO(iso, delta) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + delta);
  return toISO(dt);
}

export function buildDateKeys(startISO, endISO) {
  const keys = [];
  if (!startISO || !endISO || startISO > endISO) return keys;
  const [sy, sm, sd] = startISO.split('-').map(Number);
  const [ey, em, ed] = endISO.split('-').map(Number);
  if (!sy || !sm || !sd || !ey || !em || !ed) return keys;
  const endDt = new Date(ey, em - 1, ed);
  for (let cur = new Date(sy, sm - 1, sd); cur <= endDt; cur.setDate(cur.getDate() + 1)) {
    keys.push(toISO(cur));
    if (keys.length > 366) break;
  }
  return keys;
}

export function validateDateRange(startISO, endISO) {
  if (!startISO || !endISO) return 'Informe a data inicial e a data final.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startISO) || !/^\d{4}-\d{2}-\d{2}$/.test(endISO)) {
    return 'Formato de data inválido.';
  }
  if (startISO > endISO) return 'A data inicial não pode ser maior que a data final.';
  const [sy, sm, sd] = startISO.split('-').map(Number);
  const [ey, em, ed] = endISO.split('-').map(Number);
  const diffDays = Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86400000) + 1;
  if (diffDays > 366) return 'O período máximo de consulta é de 366 dias.';
  return null;
}

// Teleoperadores: Segunda a Sábado (exclui domingo)
export function countWorkdaysMonSat(keys) {
  let c = 0;
  for (const k of keys) {
    const [y, m, d] = k.split('-').map(Number);
    if (new Date(y, m - 1, d).getDay() !== 0) c++;
  }
  return Math.max(c, 1);
}

export function fmtHMS(mins) {
  if (!mins || mins <= 0 || Number.isNaN(mins)) return '00:00:00';
  const sec = Math.round(mins * 60);
  return [Math.floor(sec / 3600), Math.floor((sec % 3600) / 60), sec % 60]
    .map(n => String(n).padStart(2, '0'))
    .join(':');
}

export function fmtDateTimeBR(isoOrDate) {
  if (!isoOrDate) return '';
  const dt = typeof isoOrDate?.toDate === 'function'
    ? isoOrDate.toDate()
    : (isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate));
  if (Number.isNaN(dt.getTime())) return '';
  const d = String(dt.getDate()).padStart(2, '0');
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${d}/${m} às ${hh}:${mm}`;
}

export const fmtPct = (v) => `${(Number(v) || 0).toFixed(1)}%`;
export const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));

export function getCurrentYearMonth(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

const MONTH_ABBR = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

export function buildYearMonths(year) {
  const y = Number(year) || new Date().getFullYear();
  const yy = String(y).slice(-2);
  return MONTH_ABBR.map((abbr, idx) => {
    const m = idx + 1;
    const mm = String(m).padStart(2, '0');
    const lastDay = new Date(y, m, 0).getDate();
    return {
      key: `${y}-${mm}`,
      label: `${abbr}/${yy}`,
      start: `${y}-${mm}-01`,
      end: `${y}-${mm}-${String(lastDay).padStart(2, '0')}`
    };
  });
}

export function copyText(text, onDone, onError) {
  const str = String(text ?? '');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(str)
      .then(() => { if (onDone) onDone(); })
      .catch(() => fallbackCopy(str, onDone, onError));
  } else {
    fallbackCopy(str, onDone, onError);
  }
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
  }
}

// Cache em localStorage com TTL e limite de entradas por prefixo
export function readCache(key, ttlMs = 0) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && '__ts' in parsed && '__data' in parsed) {
      if (ttlMs > 0 && (Date.now() - parsed.__ts) > ttlMs) {
        localStorage.removeItem(key);
        return null;
      }
      return parsed.__data;
    }
    return ttlMs > 0 ? null : parsed;
  } catch {
    return null;
  }
}

export function writeCache(key, data, { prefix = '', maxEntries = 12 } = {}) {
  try {
    if (prefix && maxEntries > 0) {
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(prefix) && k !== key) {
          let ts = 0;
          try {
            const p = JSON.parse(localStorage.getItem(k) || '{}');
            ts = Number(p.__ts) || 0;
          } catch {}
          keys.push({ k, ts });
        }
      }
      if (keys.length >= maxEntries) {
        keys.sort((a, b) => a.ts - b.ts);
        keys.slice(0, keys.length - maxEntries + 1).forEach(item => {
          try { localStorage.removeItem(item.k); } catch {}
        });
      }
    }
    localStorage.setItem(key, JSON.stringify({ __ts: Date.now(), __data: data }));
  } catch {}
}

export function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

let portalToastTimer = null;

export function showPortalToast(message, type = 'success', durationMs = 3200) {
  if (typeof document === 'undefined') return;
  let el = document.getElementById('portal-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'portal-toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }

  const tones = {
    success: 'bg-[#0b1220]/95 border-emerald-500/50 text-emerald-300',
    error: 'bg-[#190b10]/95 border-rose-500/60 text-rose-200',
    warning: 'bg-[#191408]/95 border-amber-500/55 text-amber-200',
    info: 'bg-[#0b1220]/95 border-sky-500/50 text-sky-200'
  };

  el.className = `fixed bottom-4 left-4 right-4 sm:left-auto sm:right-4 max-w-[calc(100vw-2rem)] sm:max-w-sm z-[60] px-3.5 py-2.5 rounded-lg border shadow-2xl text-xs font-semibold backdrop-blur-md transition ${tones[type] || tones.info}`;
  el.textContent = String(message || '');
  el.classList.remove('hidden');

  if (portalToastTimer) clearTimeout(portalToastTimer);
  portalToastTimer = setTimeout(() => {
    el.classList.add('hidden');
  }, durationMs);
}

