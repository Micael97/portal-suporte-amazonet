// Registrador centralizado de logs de auditoria da liderança (Firestore: logs_lideranca)

import {
  collection,
  addDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export const AUDIT_COLLECTION = 'logs_lideranca';

export const AUDIT_MODULES = {
  avisos: {
    label: 'Avisos',
    badgeCls: 'bg-sky-500/15 text-sky-300 border-sky-500/35'
  },
  escalas: {
    label: 'Escalas da Equipe',
    badgeCls: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35'
  },
  atividades: {
    label: 'Atividades Teleop.',
    badgeCls: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35'
  },
  escalas_especiais: {
    label: 'Escalas Especiais',
    badgeCls: 'bg-violet-500/15 text-violet-300 border-violet-500/35'
  },
  jornada: {
    label: 'Jornada de Trabalho',
    badgeCls: 'bg-teal-500/15 text-teal-300 border-teal-500/35'
  },
  reuniao: {
    label: 'Reunião Semanal',
    badgeCls: 'bg-amber-500/15 text-amber-300 border-amber-500/35'
  },
  importacao_bi: {
    label: 'Importação BI',
    badgeCls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
  }
};

export const AUDIT_ACTIONS = {
  create: {
    label: 'Criação',
    badgeCls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
  },
  update: {
    label: 'Edição',
    badgeCls: 'bg-blue-500/15 text-blue-300 border-blue-500/35'
  },
  publish: {
    label: 'Publicação',
    badgeCls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50'
  },
  status: {
    label: 'Status',
    badgeCls: 'bg-sky-500/15 text-sky-200 border-sky-500/35'
  },
  visibility: {
    label: 'Visibilidade',
    badgeCls: 'bg-purple-500/15 text-purple-300 border-purple-500/35'
  },
  maintenance: {
    label: 'Manutenção',
    badgeCls: 'bg-amber-500/20 text-amber-200 border-amber-400/50'
  },
  import: {
    label: 'Importação',
    badgeCls: 'bg-cyan-500/15 text-cyan-200 border-cyan-500/35'
  },
  takeover: {
    label: 'Assumiu Edição',
    badgeCls: 'bg-orange-500/20 text-orange-200 border-orange-400/50'
  },
  discard: {
    label: 'Descarte',
    badgeCls: 'bg-slate-600/30 text-slate-200 border-slate-500/40'
  },
  delete: {
    label: 'Exclusão',
    badgeCls: 'bg-rose-500/15 text-rose-300 border-rose-500/40'
  }
};

function clipText(value, maxLen) {
  const s = String(value || '').trim();
  if (s.length <= maxLen) return s;
  return `${s.slice(0, maxLen - 1)}…`;
}

export async function logLeaderAction({
  db,
  module,
  action,
  summary,
  details = '',
  target = '',
  actor = {}
}) {
  if (!db || !module || !action || !summary) return false;

  const nowMs = Date.now();
  const payload = {
    module: String(module).trim(),
    action: String(action).trim(),
    summary: clipText(summary, 240),
    details: clipText(details, 600),
    target: clipText(target, 140),
    actorUid: String(actor.uid || '').trim(),
    actorName: clipText(actor.name || actor.email || 'Liderança', 100),
    actorEmail: clipText(actor.email || '', 120),
    actorRole: String(actor.role || '').trim().toLowerCase(),
    createdAt: new Date(nowMs).toISOString(),
    createdAtMs: nowMs,
    serverAt: serverTimestamp()
  };

  try {
    await addDoc(collection(db, AUDIT_COLLECTION), payload);
    return true;
  } catch (err) {
    // Auditoria nunca deve bloquear ou quebrar a ação principal do usuário
    console.warn(`[AuditLog] Falha ao registrar log (${module}/${action}):`, err?.message || err);
    return false;
  }
}
