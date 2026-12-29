// Gerenciamento de foto de perfil e contagem regressiva de aniversário no cabeçalho:
// - Upload com ajuste automático ao centro (recorte circular 256x256) e ajuste fino opcional
// - Fallback automático para a foto da Gameficação (aba FOTOS AGENTES) ou iniciais
// - Histórico de fotos de perfil por usuário para alternar quando quiser
// - Tempo regressivo em tempo real para o aniversário do agente (aba Aniversários)

import { doc, updateDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { esc, norm, getInitials, readCache, writeCache, showPortalToast } from './utils.js';
import { SHEET_ID, SHEETS, fetchGvizTable, matchAgentName } from './sheets-api.js';
import { getBiConfig } from './bi-firebase.js';

const PHOTOS_CACHE_KEY = 'amz_gamef_photos_v5';
const PHOTOS_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const BDAY_SHEET_URL = "https://docs.google.com/spreadsheets/d/1J6mpxn3e6SjoxKGfFOArk3uEyIp4TSLkMLRgckURQjA/gviz/tq?tqx=out:json&sheet=Anivers%C3%A1rios";
const BDAY_CACHE_KEY = 'amz_aniv_birthdays_v1';
const BDAY_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const LOCAL_PREFIX = 'portal_profile_avatar_';
const MAX_HISTORY = 8;
const MAX_UPLOAD_MB = 10;
const AVATAR_SIZE = 256;
const CROP_VIEW_PX = 160;

let memoryGamefPhotos = readCache(PHOTOS_CACHE_KEY, PHOTOS_CACHE_TTL_MS);
let memoryBirthdays = readCache(BDAY_CACHE_KEY, BDAY_CACHE_TTL_MS);
let activeController = null;

function normalizeImageUrl(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!/^https?:\/\//i.test(url)) return '';
  const driveFile = url.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i);
  if (driveFile) return `https://lh3.googleusercontent.com/d/${driveFile[1]}`;
  const driveId = url.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([^&#]+)/i);
  if (driveId) return `https://lh3.googleusercontent.com/d/${driveId[1]}`;
  return url;
}

function sanitizeAvatarSrc(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^https:\/\//i.test(s)) return s;
  if (/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(s)) return s;
  return '';
}

function parseBirthDayMonth(cell) {
  if (!cell) return null;
  const gvizMatch = String(cell.v || '').match(/Date\(\d+,(\d+),(\d+)(?:,\d+,\d+,\d+)?\)/);
  if (gvizMatch) {
    const month = parseInt(gvizMatch[1], 10) + 1;
    const day = parseInt(gvizMatch[2], 10);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) return { day, month };
    return null;
  }
  const text = String(cell.f || cell.v || '').trim();
  const brMatch = text.match(/^(\d{1,2})\/(\d{1,2})/);
  if (brMatch) {
    const day = parseInt(brMatch[1], 10);
    const month = parseInt(brMatch[2], 10);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) return { day, month };
  }
  return null;
}

async function loadGamificationPhotosMap() {
  if (memoryGamefPhotos && Object.keys(memoryGamefPhotos).length) return memoryGamefPhotos;
  const cached = readCache(PHOTOS_CACHE_KEY, PHOTOS_CACHE_TTL_MS);
  if (cached && Object.keys(cached).length) {
    memoryGamefPhotos = cached;
    return memoryGamefPhotos;
  }
  const map = {};
  try {
    const biCfg = await getBiConfig(false);
    if (biCfg?.fotosAgentes?.length) {
      biCfg.fotosAgentes.forEach(item => {
        const key = norm(item.agente);
        const imgUrl = normalizeImageUrl(item.imagem);
        if (key.length >= 3 && imgUrl) map[key] = imgUrl;
      });
      if (Object.keys(map).length) {
        memoryGamefPhotos = map;
        writeCache(PHOTOS_CACHE_KEY, map);
        return map;
      }
    }
  } catch { /* fallback para Sheets */ }

  try {
    const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(SHEETS.fotosAgentes)}`;
    const table = await fetchGvizTable(url);
    (table.rows || []).forEach(r => {
      const cells = (r.c || []).map(c => String(c?.f ?? c?.v ?? '').trim());
      const urlCell = cells.find(c => /^https?:\/\//i.test(c));
      if (!urlCell) return;
      const imgUrl = normalizeImageUrl(urlCell);
      cells.filter(c => c && !/^https?:\/\//i.test(c)).forEach(tc => {
        const key = norm(tc);
        if (key.length >= 3 && !key.includes('foto') && !key.includes('link')) map[key] = imgUrl;
      });
    });
    memoryGamefPhotos = map;
    writeCache(PHOTOS_CACHE_KEY, map);
    return map;
  } catch (err) {
    console.warn('Não foi possível consultar fotos da Gameficação:', err?.message || err);
    return memoryGamefPhotos || map;
  }
}

async function loadBirthdaysMap() {
  if (memoryBirthdays && Object.keys(memoryBirthdays).length) return memoryBirthdays;
  const cached = readCache(BDAY_CACHE_KEY, BDAY_CACHE_TTL_MS);
  if (cached && Object.keys(cached).length) {
    memoryBirthdays = cached;
    return memoryBirthdays;
  }
  const map = {};
  try {
    const table = await fetchGvizTable(BDAY_SHEET_URL);
    (table.rows || []).forEach(r => {
      const cells = r.c || [];
      const nome = String(cells[0]?.v || '').trim();
      const parsed = parseBirthDayMonth(cells[4]);
      if (!nome || !parsed) return;
      const key = norm(nome);
      if (key.length >= 3) map[key] = parsed;
    });
    memoryBirthdays = map;
    writeCache(BDAY_CACHE_KEY, map);
    return map;
  } catch (err) {
    console.warn('Não foi possível consultar aniversários para contagem regressiva:', err?.message || err);
    return memoryBirthdays || map;
  }
}

function buildNameCandidates(userName, userEmail = '') {
  const candidates = [];
  const rawName = String(userName || '').trim();
  if (rawName) candidates.push(rawName);
  const emailPrefix = String(userEmail || '').split('@')[0].replace(/[._-]+/g, ' ').trim();
  if (emailPrefix && norm(emailPrefix) !== norm(rawName)) candidates.push(emailPrefix);
  return candidates;
}

export async function resolveGamificationPhotoForUser(userName, userEmail = '') {
  const photosMap = await loadGamificationPhotosMap();
  if (!photosMap || !Object.keys(photosMap).length) return '';

  const candidates = buildNameCandidates(userName, userEmail);
  const keys = Object.keys(photosMap);
  for (const cand of candidates) {
    const key = norm(cand);
    if (!key) continue;
    if (photosMap[key]) return sanitizeAvatarSrc(photosMap[key]);
    const matched = keys.find(k => matchAgentName(k, key));
    if (matched) return sanitizeAvatarSrc(photosMap[matched]);
  }
  return '';
}

export async function resolveBirthdayForUser(userName, userEmail = '') {
  const bdayMap = await loadBirthdaysMap();
  if (!bdayMap || !Object.keys(bdayMap).length) return null;

  const candidates = buildNameCandidates(userName, userEmail);
  const keys = Object.keys(bdayMap);
  for (const cand of candidates) {
    const key = norm(cand);
    if (!key) continue;
    if (bdayMap[key]) return bdayMap[key];
    const matched = keys.find(k => matchAgentName(k, key));
    if (matched) return bdayMap[matched];
  }
  return null;
}

function isLeapYear(y) {
  return (y % 4 === 0 && y % 100 !== 0) || (y % 400 === 0);
}

function computeBirthdayCountdown(bday, now = new Date()) {
  if (!bday || !bday.day || !bday.month) return null;
  const dd = String(bday.day).padStart(2, '0');
  const mm = String(bday.month).padStart(2, '0');
  const dateLabel = `${dd}/${mm}`;

  const curYear = now.getFullYear();
  const isToday =
    (now.getMonth() + 1 === bday.month && now.getDate() === bday.day)
    || (bday.month === 2 && bday.day === 29 && !isLeapYear(curYear) && now.getMonth() + 1 === 2 && now.getDate() === 28);

  if (isToday) {
    return {
      isToday: true,
      shortText: '🎂 Feliz aniversário hoje!',
      fullText: `🎂 Feliz aniversário hoje! (${dateLabel})`,
      title: `Parabéns pelo seu aniversário (${dateLabel})!`
    };
  }

  const makeTarget = (year) => {
    const effDay = (bday.month === 2 && bday.day === 29 && !isLeapYear(year)) ? 28 : bday.day;
    return new Date(year, bday.month - 1, effDay, 0, 0, 0, 0);
  };

  let target = makeTarget(curYear);
  if (target.getTime() <= now.getTime()) {
    target = makeTarget(curYear + 1);
  }

  const diffSec = Math.max(0, Math.floor((target.getTime() - now.getTime()) / 1000));
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;

  const hh = String(hours).padStart(2, '0');
  const mi = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');

  const compactTime = days > 0 ? `${days}d ${hh}h ${mi}m ${ss}s` : `${hh}h ${mi}m ${ss}s`;
  return {
    isToday: false,
    shortText: `🎂 ${compactTime}`,
    fullText: `🎂 Aniversário (${dateLabel}) em ${compactTime}`,
    title: `Tempo regressivo para o seu aniversário (${dateLabel}): ${days} dia(s), ${hh}h ${mi}m ${ss}s`
  };
}

function normalizeStoredProfile(raw) {
  if (!raw || typeof raw !== 'object') {
    return { mode: 'gamification', activeId: '', history: [], updatedAt: 0 };
  }
  const mode = ['custom', 'gamification', 'initials'].includes(raw.mode) ? raw.mode : 'gamification';
  const rawHistory = Array.isArray(raw.history) ? raw.history : [];
  const seenIds = new Set();
  const history = [];
  for (const item of rawHistory) {
    if (!item || typeof item !== 'object') continue;
    const src = sanitizeAvatarSrc(item.dataUrl || item.url || '');
    if (!src) continue;
    const id = String(item.id || `ph_${history.length + 1}`).slice(0, 48);
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    history.push({
      id,
      dataUrl: src,
      addedAt: Number(item.addedAt) || Date.now()
    });
    if (history.length >= MAX_HISTORY) break;
  }
  let activeId = String(raw.activeId || '');
  if (mode === 'custom' && (!activeId || !history.some(h => h.id === activeId))) {
    activeId = history[0]?.id || '';
  }
  return {
    mode: mode === 'custom' && !activeId ? 'gamification' : mode,
    activeId,
    history,
    updatedAt: Number(raw.updatedAt) || 0
  };
}

function readLocalProfile(uid) {
  if (!uid) return null;
  try {
    const raw = localStorage.getItem(`${LOCAL_PREFIX}${uid}`);
    return raw ? normalizeStoredProfile(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function writeLocalProfile(uid, profile) {
  if (!uid) return;
  try {
    localStorage.setItem(`${LOCAL_PREFIX}${uid}`, JSON.stringify(profile));
  } catch (err) {
    console.warn('Não foi possível salvar histórico de foto localmente:', err?.message || err);
  }
}

function mergeProfiles(remoteRaw, localRaw) {
  const remote = remoteRaw ? normalizeStoredProfile(remoteRaw) : null;
  const local = localRaw ? normalizeStoredProfile(localRaw) : null;
  if (!remote && !local) return normalizeStoredProfile(null);
  if (!remote) return local;
  if (!local) return remote;
  return local.updatedAt > remote.updatedAt ? local : remote;
}

function formatShortDate(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

function renderCroppedAvatarDataUrl(img, { zoom = 1, offsetX = 0, offsetY = 0 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_SIZE;
  canvas.height = AVATAR_SIZE;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const nw = img.naturalWidth || img.width || 1;
  const nh = img.naturalHeight || img.height || 1;
  const baseScale = Math.max(AVATAR_SIZE / nw, AVATAR_SIZE / nh);
  const scale = baseScale * zoom;
  const drawW = nw * scale;
  const drawH = nh * scale;

  const maxShiftX = Math.max(0, (drawW - AVATAR_SIZE) / 2);
  const maxShiftY = Math.max(0, (drawH - AVATAR_SIZE) / 2);
  const clampedX = Math.max(-1, Math.min(1, offsetX));
  const clampedY = Math.max(-1, Math.min(1, offsetY));

  const dx = (AVATAR_SIZE - drawW) / 2 + clampedX * maxShiftX;
  const dy = (AVATAR_SIZE - drawH) / 2 + clampedY * maxShiftY;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
  ctx.drawImage(img, dx, dy, drawW, drawH);

  let dataUrl = canvas.toDataURL('image/jpeg', 0.84);
  if (dataUrl.length > 75000) {
    dataUrl = canvas.toDataURL('image/jpeg', 0.72);
  }
  return dataUrl;
}

export function stopProfileAvatar() {
  if (activeController) {
    activeController.destroy();
    activeController = null;
  }
}

export function initProfileAvatar({
  db,
  avatarBtn,
  countdownEl = null,
  userUid = '',
  userName = '',
  userEmail = '',
  userCargo = '',
  firestoreProfilePhoto = null
}) {
  stopProfileAvatar();
  if (!avatarBtn) return;

  let disposed = false;
  let bdayTimer = null;
  const uid = String(userUid || '').trim();
  const displayName = String(userName || userEmail || 'Usuário').trim();
  const initials = getInitials(displayName);

  const state = {
    profile: mergeProfiles(firestoreProfilePhoto, readLocalProfile(uid)),
    gamificationUrl: '',
    gamificationChecked: false,
    birthday: null,
    syncMode: 'unknown', // 'cloud' | 'local' | 'unknown'
    lastUploadedImg: null,
    lastUploadedId: '',
    cropImg: null,
    cropZoom: 1,
    cropOffsetX: 0,
    cropOffsetY: 0,
    dragging: false,
    dragStartX: 0,
    dragStartY: 0,
    dragOriginOffsetX: 0,
    dragOriginOffsetY: 0
  };

  function getActivePhotoInfo() {
    const p = state.profile;
    if (p.mode === 'custom') {
      const found = p.history.find(h => h.id === p.activeId) || p.history[0];
      if (found) {
        return { src: found.dataUrl, source: 'custom', label: 'Foto personalizada' };
      }
    }
    if (p.mode !== 'initials' && state.gamificationUrl) {
      return { src: state.gamificationUrl, source: 'gamification', label: 'Foto da Gameficação' };
    }
    return { src: '', source: 'initials', label: 'Iniciais do nome' };
  }

  function renderHeaderAvatar() {
    if (disposed || !avatarBtn) return;
    const info = getActivePhotoInfo();
    avatarBtn.innerHTML = '';

    const fallbackSpan = document.createElement('span');
    fallbackSpan.className = 'w-full h-full flex items-center justify-center text-[11px] font-bold text-sky-200 select-none';
    fallbackSpan.textContent = initials;

    if (info.src) {
      const img = document.createElement('img');
      img.src = info.src;
      img.alt = displayName;
      img.referrerPolicy = 'no-referrer';
      img.className = 'w-full h-full object-cover object-center block';
      img.addEventListener('error', () => {
        img.remove();
        fallbackSpan.classList.remove('hidden');
      });
      fallbackSpan.classList.add('hidden');
      avatarBtn.appendChild(img);
    }
    avatarBtn.appendChild(fallbackSpan);

    const hoverOverlay = document.createElement('span');
    hoverOverlay.setAttribute('aria-hidden', 'true');
    hoverOverlay.className = 'pointer-events-none absolute inset-0 rounded-full bg-slate-950/60 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity';
    hoverOverlay.innerHTML = `
      <svg class="w-3.5 h-3.5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path>
        <circle cx="12" cy="13" r="4"></circle>
      </svg>`;
    avatarBtn.appendChild(hoverOverlay);
  }

  function renderBirthdayCountdown() {
    if (disposed) return;
    const modalBdayEl = modalEl?.querySelector('#amz-pp-bday');
    const info = computeBirthdayCountdown(state.birthday);

    if (!info) {
      if (countdownEl) {
        countdownEl.textContent = '';
        countdownEl.classList.add('hidden');
      }
      if (modalBdayEl) {
        modalBdayEl.textContent = '';
        modalBdayEl.classList.add('hidden');
      }
      return;
    }

    if (countdownEl) {
      countdownEl.textContent = info.shortText;
      countdownEl.title = info.title;
      countdownEl.classList.remove('hidden');
      countdownEl.classList.toggle('text-amber-300', info.isToday);
      countdownEl.classList.toggle('font-semibold', info.isToday);
      countdownEl.classList.toggle('text-sky-300/90', !info.isToday);
    }

    if (modalBdayEl) {
      modalBdayEl.textContent = info.fullText;
      modalBdayEl.classList.remove('hidden');
      modalBdayEl.classList.toggle('text-amber-300', info.isToday);
      modalBdayEl.classList.toggle('text-sky-300/90', !info.isToday);
    }
  }

  function startBirthdayTicker() {
    if (bdayTimer) clearInterval(bdayTimer);
    renderBirthdayCountdown();
    if (!state.birthday) return;
    bdayTimer = setInterval(renderBirthdayCountdown, 1000);
  }

  async function persistProfile() {
    state.profile.updatedAt = Date.now();
    writeLocalProfile(uid, state.profile);
    renderHeaderAvatar();
    renderModalContent();

    if (!db || !uid) {
      state.syncMode = 'local';
      renderSyncBadge();
      return;
    }

    try {
      await updateDoc(doc(db, 'users', uid), {
        profilePhoto: {
          mode: state.profile.mode,
          activeId: state.profile.activeId,
          history: state.profile.history,
          updatedAt: state.profile.updatedAt
        }
      });
      if (!disposed) {
        state.syncMode = 'cloud';
        renderSyncBadge();
      }
    } catch (err) {
      if (!disposed) {
        state.syncMode = 'local';
        renderSyncBadge();
      }
      if (err?.code !== 'permission-denied') {
        console.warn('Aviso ao sincronizar foto de perfil:', err?.message || err);
      }
    }
  }

  let modalEl = document.getElementById('amz-profile-photo-modal');
  if (!modalEl) {
    modalEl = document.createElement('div');
    modalEl.id = 'amz-profile-photo-modal';
    modalEl.setAttribute('role', 'dialog');
    modalEl.setAttribute('aria-modal', 'true');
    modalEl.setAttribute('aria-label', 'Foto de Perfil');
    modalEl.className = 'hidden fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4';
    document.body.appendChild(modalEl);
  }

  modalEl.innerHTML = `
    <div class="w-full max-w-md rounded-2xl border border-slate-700/80 bg-[#0b1220] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
      <div class="px-4 py-3 border-b border-slate-800 bg-slate-950/70 flex items-center justify-between gap-2">
        <div>
          <h3 class="text-sm font-bold text-white">Foto de Perfil</h3>
          <p class="text-[11px] text-slate-400">Ao enviar uma foto, ela já se ajusta automaticamente ao centro</p>
        </div>
        <button id="amz-pp-close" type="button" title="Fechar (ESC)"
          class="w-7 h-7 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 flex items-center justify-center transition font-bold">
          ✕
        </button>
      </div>

      <div class="p-4 space-y-4 overflow-y-auto">
        <!-- Cabeçalho do usuário + prévia atual -->
        <div class="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 space-y-2.5">
          <div class="flex items-center gap-3">
            <div id="amz-pp-current" class="w-14 h-14 sm:w-16 sm:h-16 rounded-full overflow-hidden border-2 border-sky-400/50 bg-sky-500/15 flex items-center justify-center shrink-0"></div>
            <div class="min-w-0 flex-1 space-y-1">
              <p class="text-sm font-bold text-white truncate">${esc(displayName)}</p>
              ${userCargo ? `<p class="text-[11px] text-slate-400 truncate">${esc(userCargo)}</p>` : ''}
              <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span id="amz-pp-source-tag" class="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-md text-[10px] font-semibold bg-sky-500/15 border border-sky-400/35 text-sky-300"></span>
                <button id="amz-pp-open-adjust" type="button"
                  class="hidden px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] font-semibold text-slate-200 transition">
                  Ajustar
                </button>
              </div>
            </div>
            <label for="amz-pp-file"
              class="cursor-pointer shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white transition">
              <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                <polyline points="17 8 12 3 7 8"></polyline>
                <line x1="12" y1="3" x2="12" y2="15"></line>
              </svg>
              <span>Nova foto</span>
            </label>
            <input id="amz-pp-file" type="file" accept="image/*" class="hidden" />
          </div>
          <p id="amz-pp-bday" class="hidden pt-2 border-t border-slate-800/80 text-[11px] font-mono tabular-nums text-sky-300/90"></p>
        </div>

        <!-- Ajuste fino opcional (aberto somente se o usuário clicar em "Ajustar") -->
        <div id="amz-pp-crop-box" class="hidden rounded-xl border border-sky-500/40 bg-slate-950/80 p-4 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-bold text-sky-300">Ajuste fino de enquadramento</span>
            <button id="amz-pp-crop-reset" type="button" class="text-[11px] text-slate-400 hover:text-white transition">Centralizar</button>
          </div>

          <div class="flex flex-col items-center gap-2">
            <div id="amz-pp-crop-stage"
              class="relative w-40 h-40 rounded-full overflow-hidden border-2 border-sky-400 bg-slate-900 cursor-grab active:cursor-grabbing select-none touch-none shadow-lg">
              <canvas id="amz-pp-crop-canvas" width="256" height="256" class="w-full h-full block pointer-events-none"></canvas>
            </div>
            <p class="text-[10px] text-slate-400">Arraste a foto no círculo ou use os controles abaixo</p>
          </div>

          <div class="space-y-2 text-[11px]">
            <label class="flex items-center gap-2.5">
              <span class="w-16 text-slate-400 font-medium">Zoom</span>
              <input id="amz-pp-zoom" type="range" min="1" max="2.5" step="0.02" value="1" class="flex-1 accent-sky-400" />
              <span id="amz-pp-zoom-val" class="w-10 text-right font-mono text-slate-300">1.0x</span>
            </label>
            <label class="flex items-center gap-2.5">
              <span class="w-16 text-slate-400 font-medium">Horizontal</span>
              <input id="amz-pp-pos-x" type="range" min="-1" max="1" step="0.02" value="0" class="flex-1 accent-sky-400" />
            </label>
            <label class="flex items-center gap-2.5">
              <span class="w-16 text-slate-400 font-medium">Vertical</span>
              <input id="amz-pp-pos-y" type="range" min="-1" max="1" step="0.02" value="0" class="flex-1 accent-sky-400" />
            </label>
          </div>

          <div class="flex items-center justify-end gap-2 pt-1">
            <button id="amz-pp-crop-cancel" type="button"
              class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
              Cancelar
            </button>
            <button id="amz-pp-crop-save" type="button"
              class="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white transition">
              Aplicar ajuste
            </button>
          </div>
        </div>

        <!-- Opções padrão (Gameficação e Iniciais) -->
        <div class="space-y-2">
          <p class="text-[11px] font-bold uppercase tracking-wider text-slate-400">Opções padrão</p>
          <div id="amz-pp-defaults" class="grid grid-cols-2 gap-2.5"></div>
        </div>

        <!-- Histórico de fotos enviadas -->
        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2">
            <p class="text-[11px] font-bold uppercase tracking-wider text-slate-400">Histórico de fotos</p>
            <span id="amz-pp-hist-count" class="text-[10px] font-mono text-slate-500">0/${MAX_HISTORY}</span>
          </div>
          <div id="amz-pp-history" class="grid grid-cols-4 gap-2.5"></div>
        </div>
      </div>

      <div class="px-4 py-2.5 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between gap-2 text-[11px] text-slate-400">
        <span id="amz-pp-sync-note">Alterações aplicadas automaticamente</span>
        <button id="amz-pp-done" type="button"
          class="px-3 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
          Concluir
        </button>
      </div>
    </div>
  `;

  const currentPreviewEl = modalEl.querySelector('#amz-pp-current');
  const sourceTagEl = modalEl.querySelector('#amz-pp-source-tag');
  const openAdjustBtn = modalEl.querySelector('#amz-pp-open-adjust');
  const fileInput = modalEl.querySelector('#amz-pp-file');
  const cropBoxEl = modalEl.querySelector('#amz-pp-crop-box');
  const cropStageEl = modalEl.querySelector('#amz-pp-crop-stage');
  const cropCanvasEl = modalEl.querySelector('#amz-pp-crop-canvas');
  const zoomInput = modalEl.querySelector('#amz-pp-zoom');
  const zoomValEl = modalEl.querySelector('#amz-pp-zoom-val');
  const posXInput = modalEl.querySelector('#amz-pp-pos-x');
  const posYInput = modalEl.querySelector('#amz-pp-pos-y');
  const defaultsEl = modalEl.querySelector('#amz-pp-defaults');
  const historyEl = modalEl.querySelector('#amz-pp-history');
  const histCountEl = modalEl.querySelector('#amz-pp-hist-count');
  const syncNoteEl = modalEl.querySelector('#amz-pp-sync-note');

  function renderSyncBadge() {
    if (!syncNoteEl) return;
    if (state.syncMode === 'cloud') {
      syncNoteEl.textContent = 'Sincronizado na sua conta do portal';
    } else if (state.syncMode === 'local') {
      syncNoteEl.textContent = 'Salvo neste navegador';
    } else {
      syncNoteEl.textContent = 'Clique em uma foto do histórico para trocar';
    }
  }

  function drawCropPreview() {
    if (!state.cropImg || !cropCanvasEl) return;
    const ctx = cropCanvasEl.getContext('2d');
    const img = state.cropImg;
    const nw = img.naturalWidth || img.width || 1;
    const nh = img.naturalHeight || img.height || 1;
    const baseScale = Math.max(AVATAR_SIZE / nw, AVATAR_SIZE / nh);
    const scale = baseScale * state.cropZoom;
    const drawW = nw * scale;
    const drawH = nh * scale;
    const maxShiftX = Math.max(0, (drawW - AVATAR_SIZE) / 2);
    const maxShiftY = Math.max(0, (drawH - AVATAR_SIZE) / 2);
    const dx = (AVATAR_SIZE - drawW) / 2 + state.cropOffsetX * maxShiftX;
    const dy = (AVATAR_SIZE - drawH) / 2 + state.cropOffsetY * maxShiftY;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
    ctx.drawImage(img, dx, dy, drawW, drawH);

    if (zoomValEl) zoomValEl.textContent = `${state.cropZoom.toFixed(1)}x`;
    if (zoomInput) zoomInput.value = String(state.cropZoom);
    if (posXInput) posXInput.value = String(state.cropOffsetX);
    if (posYInput) posYInput.value = String(state.cropOffsetY);
  }

  function closeCropEditor() {
    state.cropImg = null;
    state.cropZoom = 1;
    state.cropOffsetX = 0;
    state.cropOffsetY = 0;
    cropBoxEl?.classList.add('hidden');
  }

  function renderModalContent() {
    if (disposed || !modalEl) return;
    const info = getActivePhotoInfo();

    currentPreviewEl.innerHTML = '';
    const bigInitials = document.createElement('span');
    bigInitials.className = 'w-full h-full flex items-center justify-center text-lg font-extrabold text-sky-200';
    bigInitials.textContent = initials;
    if (info.src) {
      const img = document.createElement('img');
      img.src = info.src;
      img.alt = displayName;
      img.referrerPolicy = 'no-referrer';
      img.className = 'w-full h-full object-cover object-center block';
      img.addEventListener('error', () => {
        img.remove();
        bigInitials.classList.remove('hidden');
      });
      bigInitials.classList.add('hidden');
      currentPreviewEl.appendChild(img);
    }
    currentPreviewEl.appendChild(bigInitials);

    if (sourceTagEl) sourceTagEl.textContent = info.label;
    if (openAdjustBtn) {
      const canAdjust = Boolean(
        state.lastUploadedImg
        && state.profile.mode === 'custom'
        && state.profile.activeId === state.lastUploadedId
      );
      openAdjustBtn.classList.toggle('hidden', !canAdjust);
    }
    renderBirthdayCountdown();

    const isGamefActive = info.source === 'gamification';
    const isInitActive = info.source === 'initials';
    defaultsEl.innerHTML = `
      <button type="button" data-pp-mode="gamification" ${state.gamificationUrl ? '' : 'disabled'}
        class="amz-pp-default-btn flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition ${
          isGamefActive
            ? 'border-sky-400 bg-sky-500/15'
            : (state.gamificationUrl
              ? 'border-slate-800 bg-slate-950/60 hover:border-slate-600'
              : 'border-slate-800/60 bg-slate-950/30 opacity-55 cursor-not-allowed')
        }">
        <div class="w-10 h-10 rounded-full overflow-hidden border border-slate-700 bg-slate-800 flex items-center justify-center shrink-0">
          ${state.gamificationUrl
            ? `<img src="${esc(state.gamificationUrl)}" alt="Foto da Gameficação" referrerpolicy="no-referrer" class="w-full h-full object-cover object-center" />`
            : `<span class="text-sm">🏆</span>`}
        </div>
        <div class="min-w-0">
          <p class="text-xs font-bold text-white truncate">Gameficação</p>
          <p class="text-[10px] text-slate-400 truncate">
            ${state.gamificationUrl
              ? (isGamefActive ? 'Em uso (padrão)' : 'Usar foto padrão')
              : (state.gamificationChecked ? 'Sem foto na planilha' : 'Buscando...')}
          </p>
        </div>
      </button>

      <button type="button" data-pp-mode="initials"
        class="amz-pp-default-btn flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition ${
          isInitActive
            ? 'border-sky-400 bg-sky-500/15'
            : 'border-slate-800 bg-slate-950/60 hover:border-slate-600'
        }">
        <div class="w-10 h-10 rounded-full border border-sky-400/40 bg-sky-500/15 text-sky-200 text-xs font-bold flex items-center justify-center shrink-0">
          ${esc(initials)}
        </div>
        <div class="min-w-0">
          <p class="text-xs font-bold text-white truncate">Apenas iniciais</p>
          <p class="text-[10px] text-slate-400 truncate">${isInitActive ? 'Em uso' : 'Exibir iniciais'}</p>
        </div>
      </button>
    `;

    const hist = state.profile.history;
    if (histCountEl) histCountEl.textContent = `${hist.length}/${MAX_HISTORY}`;

    if (!hist.length) {
      historyEl.innerHTML = `
        <div class="col-span-4 rounded-xl border border-dashed border-slate-800 bg-slate-950/40 px-3 py-5 text-center text-[11px] text-slate-400">
          Nenhuma foto enviada ainda. As fotos que você adicionar ficarão salvas aqui para trocar quando quiser.
        </div>`;
    } else {
      historyEl.innerHTML = hist.map(item => {
        const isActive = state.profile.mode === 'custom' && state.profile.activeId === item.id;
        return `
          <div class="relative group flex flex-col items-center gap-1">
            <button type="button" data-pp-select="${esc(item.id)}"
              title="Usar esta foto${item.addedAt ? ` (${formatShortDate(item.addedAt)})` : ''}"
              class="amz-pp-hist-pick relative w-16 h-16 rounded-full overflow-hidden border-2 transition ${
                isActive
                  ? 'border-sky-400 ring-2 ring-sky-400/35'
                  : 'border-slate-700 hover:border-sky-400/70'
              }">
              <img src="${esc(item.dataUrl)}" alt="Foto do histórico" class="w-full h-full object-cover object-center block" />
              ${isActive ? '<span class="absolute bottom-0 inset-x-0 bg-sky-600/90 text-[9px] font-bold text-white py-0.5 text-center leading-none">Ativa</span>' : ''}
            </button>
            <button type="button" data-pp-delete="${esc(item.id)}" title="Remover do histórico"
              class="amz-pp-hist-del absolute -top-1 right-1 w-5 h-5 rounded-full bg-slate-900 hover:bg-rose-600 border border-slate-600 hover:border-rose-400 text-[10px] font-bold text-slate-300 hover:text-white flex items-center justify-center transition">
              ✕
            </button>
            <span class="text-[9px] text-slate-500 font-mono">${esc(formatShortDate(item.addedAt))}</span>
          </div>`;
      }).join('');
    }
    renderSyncBadge();
  }

  function openModal() {
    if (disposed) return;
    closeCropEditor();
    renderModalContent();
    modalEl.classList.remove('hidden');
  }

  function closeModal() {
    closeCropEditor();
    modalEl.classList.add('hidden');
  }

  const onAvatarClick = () => openModal();
  const onCloseClick = () => closeModal();
  const onBackdropClick = (e) => {
    if (e.target === modalEl) closeModal();
  };
  const onKeyDown = (e) => {
    if (e.key === 'Escape' && !modalEl.classList.contains('hidden')) closeModal();
  };

  // Ao enviar uma foto, centraliza e aplica automaticamente sem exigir passos manuais extras
  const onFileChange = () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showPortalToast('Selecione um arquivo de imagem válido.', 'error');
      fileInput.value = '';
      return;
    }
    if (file.size > MAX_UPLOAD_MB * 1024 * 1024) {
      showPortalToast(`A imagem excede o limite de ${MAX_UPLOAD_MB} MB.`, 'error');
      fileInput.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => showPortalToast('Não foi possível ler a imagem selecionada.', 'error');
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => showPortalToast('Arquivo de imagem inválido ou corrompido.', 'error');
      img.onload = async () => {
        try {
          const dataUrl = renderCroppedAvatarDataUrl(img, { zoom: 1, offsetX: 0, offsetY: 0 });
          const newId = `ph_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          state.lastUploadedImg = img;
          state.lastUploadedId = newId;
          state.profile.history = [
            { id: newId, dataUrl, addedAt: Date.now() },
            ...state.profile.history
          ].slice(0, MAX_HISTORY);
          state.profile.mode = 'custom';
          state.profile.activeId = newId;
          fileInput.value = '';
          closeCropEditor();
          await persistProfile();
          showPortalToast('Foto ajustada automaticamente ao centro e aplicada!', 'success');
        } catch (err) {
          showPortalToast('Erro ao processar imagem: ' + (err?.message || err), 'error');
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const onOpenAdjustClick = () => {
    if (!state.lastUploadedImg) return;
    state.cropImg = state.lastUploadedImg;
    state.cropZoom = 1;
    state.cropOffsetX = 0;
    state.cropOffsetY = 0;
    cropBoxEl.classList.remove('hidden');
    drawCropPreview();
  };

  const onZoomInput = () => {
    state.cropZoom = Math.max(1, Math.min(2.5, Number(zoomInput.value) || 1));
    drawCropPreview();
  };
  const onPosXInput = () => {
    state.cropOffsetX = Math.max(-1, Math.min(1, Number(posXInput.value) || 0));
    drawCropPreview();
  };
  const onPosYInput = () => {
    state.cropOffsetY = Math.max(-1, Math.min(1, Number(posYInput.value) || 0));
    drawCropPreview();
  };
  const onCropReset = () => {
    state.cropZoom = 1;
    state.cropOffsetX = 0;
    state.cropOffsetY = 0;
    drawCropPreview();
  };

  const onPointerDown = (e) => {
    if (!state.cropImg) return;
    state.dragging = true;
    state.dragStartX = e.clientX;
    state.dragStartY = e.clientY;
    state.dragOriginOffsetX = state.cropOffsetX;
    state.dragOriginOffsetY = state.cropOffsetY;
    cropStageEl.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e) => {
    if (!state.dragging || !state.cropImg) return;
    const dx = e.clientX - state.dragStartX;
    const dy = e.clientY - state.dragStartY;
    const sensitivity = 1.6 / CROP_VIEW_PX;
    state.cropOffsetX = Math.max(-1, Math.min(1, state.dragOriginOffsetX + dx * sensitivity));
    state.cropOffsetY = Math.max(-1, Math.min(1, state.dragOriginOffsetY + dy * sensitivity));
    drawCropPreview();
  };
  const onPointerUp = (e) => {
    if (!state.dragging) return;
    state.dragging = false;
    cropStageEl.releasePointerCapture?.(e.pointerId);
  };

  const onCropSave = async () => {
    if (!state.cropImg) return;
    try {
      const dataUrl = renderCroppedAvatarDataUrl(state.cropImg, {
        zoom: state.cropZoom,
        offsetX: state.cropOffsetX,
        offsetY: state.cropOffsetY
      });
      const existingIdx = state.profile.history.findIndex(h => h.id === state.lastUploadedId);
      if (existingIdx !== -1) {
        state.profile.history[existingIdx] = {
          ...state.profile.history[existingIdx],
          dataUrl
        };
        state.profile.activeId = state.lastUploadedId;
      } else {
        const newId = `ph_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        state.lastUploadedId = newId;
        state.profile.history = [
          { id: newId, dataUrl, addedAt: Date.now() },
          ...state.profile.history
        ].slice(0, MAX_HISTORY);
        state.profile.activeId = newId;
      }
      state.profile.mode = 'custom';
      closeCropEditor();
      await persistProfile();
      showPortalToast('Enquadramento da foto atualizado!', 'success');
    } catch (err) {
      showPortalToast('Erro ao processar imagem: ' + (err?.message || err), 'error');
    }
  };

  const onModalClick = async (e) => {
    const defBtn = e.target.closest('.amz-pp-default-btn');
    if (defBtn && !defBtn.disabled) {
      const mode = defBtn.dataset.ppMode;
      if (mode === 'gamification' && state.gamificationUrl) {
        state.profile.mode = 'gamification';
        await persistProfile();
        showPortalToast('Usando foto da Gameficação!', 'success');
      } else if (mode === 'initials') {
        state.profile.mode = 'initials';
        await persistProfile();
        showPortalToast('Avatar alterado para iniciais.', 'info');
      }
      return;
    }

    const pickBtn = e.target.closest('.amz-pp-hist-pick');
    if (pickBtn) {
      const id = pickBtn.dataset.ppSelect;
      if (state.profile.history.some(h => h.id === id)) {
        state.profile.mode = 'custom';
        state.profile.activeId = id;
        await persistProfile();
        showPortalToast('Foto de perfil atualizada!', 'success');
      }
      return;
    }

    const delBtn = e.target.closest('.amz-pp-hist-del');
    if (delBtn) {
      const id = delBtn.dataset.ppDelete;
      state.profile.history = state.profile.history.filter(h => h.id !== id);
      if (state.lastUploadedId === id) {
        state.lastUploadedImg = null;
        state.lastUploadedId = '';
      }
      if (state.profile.mode === 'custom' && state.profile.activeId === id) {
        if (state.profile.history.length) {
          state.profile.activeId = state.profile.history[0].id;
        } else {
          state.profile.activeId = '';
          state.profile.mode = 'gamification';
        }
      }
      await persistProfile();
      showPortalToast('Foto removida do histórico.', 'info');
    }
  };

  const closeBtn = modalEl.querySelector('#amz-pp-close');
  const doneBtn = modalEl.querySelector('#amz-pp-done');
  const cropResetBtn = modalEl.querySelector('#amz-pp-crop-reset');
  const cropCancelBtn = modalEl.querySelector('#amz-pp-crop-cancel');
  const cropSaveBtn = modalEl.querySelector('#amz-pp-crop-save');

  const onDefaultsImgError = (e) => {
    const img = e.target;
    if (!img || img.tagName !== 'IMG') return;
    const parent = img.parentElement;
    img.remove();
    if (parent && !parent.textContent.trim()) {
      const span = document.createElement('span');
      span.className = 'text-sm';
      span.textContent = '🏆';
      parent.appendChild(span);
    }
  };

  avatarBtn.addEventListener('click', onAvatarClick);
  openAdjustBtn?.addEventListener('click', onOpenAdjustClick);
  closeBtn?.addEventListener('click', onCloseClick);
  doneBtn?.addEventListener('click', onCloseClick);
  modalEl.addEventListener('click', onBackdropClick);
  modalEl.addEventListener('click', onModalClick);
  defaultsEl?.addEventListener('error', onDefaultsImgError, true);
  document.addEventListener('keydown', onKeyDown);
  fileInput?.addEventListener('change', onFileChange);
  zoomInput?.addEventListener('input', onZoomInput);
  posXInput?.addEventListener('input', onPosXInput);
  posYInput?.addEventListener('input', onPosYInput);
  cropResetBtn?.addEventListener('click', onCropReset);
  cropCancelBtn?.addEventListener('click', closeCropEditor);
  cropSaveBtn?.addEventListener('click', onCropSave);
  cropStageEl?.addEventListener('pointerdown', onPointerDown);
  cropStageEl?.addEventListener('pointermove', onPointerMove);
  cropStageEl?.addEventListener('pointerup', onPointerUp);
  cropStageEl?.addEventListener('pointercancel', onPointerUp);

  renderHeaderAvatar();

  resolveGamificationPhotoForUser(displayName, userEmail).then((url) => {
    if (disposed) return;
    state.gamificationUrl = url || '';
    state.gamificationChecked = true;
    renderHeaderAvatar();
    if (!modalEl.classList.contains('hidden')) renderModalContent();
  });

  resolveBirthdayForUser(displayName, userEmail).then((bday) => {
    if (disposed) return;
    state.birthday = bday;
    startBirthdayTicker();
  });

  activeController = {
    destroy() {
      disposed = true;
      if (bdayTimer) {
        clearInterval(bdayTimer);
        bdayTimer = null;
      }
      if (countdownEl) {
        countdownEl.textContent = '';
        countdownEl.classList.add('hidden');
      }
      closeModal();
      avatarBtn.removeEventListener('click', onAvatarClick);
      openAdjustBtn?.removeEventListener('click', onOpenAdjustClick);
      closeBtn?.removeEventListener('click', onCloseClick);
      doneBtn?.removeEventListener('click', onCloseClick);
      modalEl.removeEventListener('click', onBackdropClick);
      modalEl.removeEventListener('click', onModalClick);
      defaultsEl?.removeEventListener('error', onDefaultsImgError, true);
      document.removeEventListener('keydown', onKeyDown);
      fileInput?.removeEventListener('change', onFileChange);
      zoomInput?.removeEventListener('input', onZoomInput);
      posXInput?.removeEventListener('input', onPosXInput);
      posYInput?.removeEventListener('input', onPosYInput);
      cropResetBtn?.removeEventListener('click', onCropReset);
      cropCancelBtn?.removeEventListener('click', closeCropEditor);
      cropSaveBtn?.removeEventListener('click', onCropSave);
      cropStageEl?.removeEventListener('pointerdown', onPointerDown);
      cropStageEl?.removeEventListener('pointermove', onPointerMove);
      cropStageEl?.removeEventListener('pointerup', onPointerUp);
      cropStageEl?.removeEventListener('pointercancel', onPointerUp);
    }
  };
}
