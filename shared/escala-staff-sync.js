// Sincronização em tempo real da lista de colaboradores das Escalas (Firestore escalas_mensais/_staff_{setor})
import {
  doc,
  onSnapshot,
  setDoc
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import {
  SECTOR_STAFF_KEYS,
  getStaffConfigDocId,
  getDefaultSectorStaff,
  normalizeStaffList,
  applySectorStaffOverride
} from './escala-data.js';

let activeUnsubs = [];
let activeDb = null;

export function stopEscalaStaffSync() {
  activeUnsubs.forEach(u => {
    try { u(); } catch (_) {}
  });
  activeUnsubs = [];
  activeDb = null;
}

export function initEscalaStaffSync(db) {
  if (activeDb === db && activeUnsubs.length > 0) return;
  stopEscalaStaffSync();
  if (!db) return;
  activeDb = db;

  SECTOR_STAFF_KEYS.forEach(sectorKey => {
    const docId = getStaffConfigDocId(sectorKey);
    const unsub = onSnapshot(doc(db, 'escalas_mensais', docId), (snap) => {
      if (snap.exists() && Array.isArray(snap.data()?.staff)) {
        applySectorStaffOverride(sectorKey, snap.data().staff);
      } else {
        applySectorStaffOverride(sectorKey, getDefaultSectorStaff(sectorKey));
      }
    }, (err) => {
      console.warn(`[EscalaStaffSync] Aviso ao ouvir ${docId}:`, err?.message || err);
    });
    activeUnsubs.push(unsub);
  });
}

export async function saveSectorStaffToFirestore(db, sectorKey, rawStaffList, actor = {}) {
  if (!db) throw new Error('Firestore não inicializado.');
  if (!SECTOR_STAFF_KEYS.includes(sectorKey)) throw new Error(`Setor inválido: ${sectorKey}`);
  const normalized = normalizeStaffList(rawStaffList, sectorKey);
  if (!normalized.length) {
    throw new Error('Mantenha pelo menos 1 colaborador no setor antes de salvar.');
  }
  const docId = getStaffConfigDocId(sectorKey);
  const nowIso = new Date().toISOString();
  await setDoc(doc(db, 'escalas_mensais', docId), {
    sector: sectorKey,
    staff: normalized,
    updatedAt: nowIso,
    updatedBy: actor.name || actor.email || 'Liderança',
    updatedByEmail: actor.email || ''
  });
  applySectorStaffOverride(sectorKey, normalized);
  return normalized;
}

export async function resetSectorStaffToDefault(db, sectorKey, actor = {}) {
  const defaults = getDefaultSectorStaff(sectorKey);
  return saveSectorStaffToFirestore(db, sectorKey, defaults, actor);
}
