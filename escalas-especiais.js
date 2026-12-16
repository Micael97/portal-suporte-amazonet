import {
  doc,
  onSnapshot,
  setDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const LETTERHEAD_IMG = './papel-timbrado.png';

const DOC_SECTORS = {
  relacionamento: {
    label: 'Relacionamento ao Cliente',
    hasTwoTables: true,
    defaultData: {
      active: true,
      sectorTitle: 'Setor: Relacionamento ao Cliente',
      title: 'ESCALA DE TRABALHO - SÁBADO',
      description:
        'Escala de trabalho para o dia 12/12/2026. Serão escalados os colaboradores abaixo para atender às demandas operacionais do dia, garantindo a continuidade do atendimento aos clientes e o funcionamento dos serviços essenciais. Solicitamos que todos os colaboradores escalados cumpram rigorosamente os horários estabelecidos e comuniquem previamente qualquer impossibilidade de comparecimento.',
      helpdeskRows: [
        { id: 'h1', name: 'Lucas Bentes', entrada: '07:00:00', intervalo: '', saida: '14:00:00' },
        { id: 'h2', name: 'Murilo Marinho', entrada: '07:00:00', intervalo: '', saida: '14:00:00' },
        { id: 'h3', name: 'Iane Brito', entrada: '09:00:00', intervalo: '', saida: '14:00:00' },
        { id: 'h4', name: 'Giovanna Galvão', entrada: '09:00:00', intervalo: '', saida: '14:00:00' },
        { id: 'h5', name: 'Domingos Farias', entrada: '09:00:00', intervalo: '', saida: '14:00:00' },
        { id: 'h6', name: 'Juan Victor', entrada: '09:00:00', intervalo: '', saida: '14:00:00' },
        { id: 'h7', name: 'Jesue Leão', entrada: '09:00:00', intervalo: '', saida: '14:00:00' },
        { id: 'h8', name: 'Rodolfo Tavares', entrada: '09:00:00', intervalo: '', saida: '14:00:00' }
      ],
      teleRows: [
        { id: 't1', name: 'Antônio Freitas', entrada: '08:00:00', int1: '09:00:00', int2: '11:00:00', int3: '13:00:00', saida: '14:00:00' },
        { id: 't2', name: 'Evely Castro', entrada: '08:00:00', int1: '09:00:00', int2: '11:00:00', int3: '13:00:00', saida: '14:00:00' },
        { id: 't3', name: 'Matheus Jovino', entrada: '08:00:00', int1: '09:10:00', int2: '11:20:00', int3: '13:10:00', saida: '14:00:00' },
        { id: 't4', name: 'Jean Silva', entrada: '08:00:00', int1: '09:20:00', int2: '11:30:00', int3: '13:20:00', saida: '14:00:00' },
        { id: 't5', name: 'Victória Nogueira', entrada: '08:00:00', int1: '09:20:00', int2: '11:30:00', int3: '13:20:00', saida: '14:00:00' }
      ],
      sigLeftTitle: 'Líder do Setor',
      sigLeftSub: 'Relacionamento ao Cliente',
      sigRightTitle: 'Wilkem Duarte',
      sigRightSub: 'Supervisor de Atendimento',
      updatedAt: '',
      updatedBy: ''
    }
  },
  sucesso_cliente: {
    label: 'Sucesso do Cliente',
    hasTwoTables: false,
    defaultData: {
      active: false,
      sectorTitle: 'Setor: Sucesso do Cliente',
      title: 'ESCALA DE TRABALHO - ESPECIAL',
      description:
        'Escala especial de atendimento do setor Sucesso do Cliente. Solicitamos que todos os colaboradores escalados cumpram rigorosamente os horários estabelecidos e comuniquem previamente qualquer impossibilidade de comparecimento.',
      helpdeskRows: [
        { id: 'cs1', name: 'Adria Tamiles Lima Paulo', entrada: '08:00:00', intervalo: '', saida: '14:00:00' },
        { id: 'cs2', name: 'Geraldo Figueira dos Santos', entrada: '08:00:00', intervalo: '', saida: '14:00:00' },
        { id: 'cs3', name: 'Gisele Paz Alves', entrada: '08:00:00', intervalo: '', saida: '14:00:00' },
        { id: 'cs4', name: 'José Neto Lemos Nascimento', entrada: '08:00:00', intervalo: '', saida: '14:00:00' },
        { id: 'cs5', name: 'Phelipe Cunha Moreira', entrada: '08:00:00', intervalo: '', saida: '14:00:00' },
        { id: 'cs6', name: 'Raíssa Victória Palheta de Freitas', entrada: '08:00:00', intervalo: '', saida: '14:00:00' },
        { id: 'cs7', name: 'Rosenilda Vieira Lima', entrada: '08:00:00', intervalo: '', saida: '14:00:00' }
      ],
      teleRows: [],
      sigLeftTitle: 'Líder do Setor',
      sigLeftSub: 'Sucesso do Cliente',
      sigRightTitle: 'Wilkem Duarte',
      sigRightSub: 'Supervisor de Atendimento',
      updatedAt: '',
      updatedBy: ''
    }
  }
};

const esc = (str) => String(str ?? '').replace(/[&<>"']/g, m => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[m]));

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function makeId(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function fmtDateTimeBR(iso) {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  const d = String(dt.getDate()).padStart(2, '0');
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${d}/${m} às ${hh}:${mm}`;
}

function getLetterheadUrl() {
  try {
    return new URL(LETTERHEAD_IMG, window.location.href).href;
  } catch {
    return LETTERHEAD_IMG;
  }
}

function buildOfficialDocumentHTML(data, hasTwoTables) {
  const hdRows = Array.isArray(data.helpdeskRows) ? data.helpdeskRows : [];
  const tpRows = Array.isArray(data.teleRows) ? data.teleRows : [];
  const mainTableTitle = hasTwoTables ? 'Helpdesk' : 'Equipe Escalada';
  const bgUrl = getLetterheadUrl();

  return `
    <div class="amz-sheet" style="position:relative;width:794px;min-height:1123px;margin:0 auto;background-color:#ffffff;background-image:url('${esc(bgUrl)}');background-size:100% 100%;background-repeat:no-repeat;background-position:top center;color:#0f172a;font-family:Arial,Helvetica,sans-serif;box-shadow:0 20px 45px rgba(0,0,0,0.45);border-radius:4px;overflow:hidden;box-sizing:border-box;padding:86px 46px 142px 46px;display:flex;flex-direction:column;">
      <!-- CABEÇALHO DO DOCUMENTO -->
      <div style="text-align:center;margin-bottom:14px;">
        <div style="font-size:14px;font-weight:800;color:#0d1b66;letter-spacing:0.3px;">${esc(data.sectorTitle)}</div>
        <h1 style="font-size:19px;font-weight:900;color:#0f172a;margin:4px 0 0 0;text-transform:uppercase;letter-spacing:0.5px;">
          ${esc(data.title)}
        </h1>
      </div>

      ${data.description ? `
        <div style="font-size:11.5px;line-height:1.45;color:#1e293b;text-align:justify;margin-bottom:16px;padding:9px 12px;background:rgba(248,250,252,0.92);border-left:4px solid #0d1b66;border-radius:3px;">
          <strong style="color:#0d1b66;">Descrição:</strong> ${esc(data.description)}
        </div>` : ''}

      <!-- TABELA 1: HELPDESK / EQUIPE -->
      <div style="margin-bottom:18px;">
        <div style="font-size:13px;font-weight:800;color:#0d1b66;text-transform:uppercase;margin-bottom:4px;border-bottom:2px solid #e31e24;padding-bottom:2px;display:inline-block;">
          ${esc(mainTableTitle)}
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:11.5px;margin-top:3px;background:rgba(255,255,255,0.95);">
          <thead>
            <tr style="background:#0d1b66;color:#ffffff;">
              <th style="border:1px solid #0d1b66;padding:6px 8px;text-align:left;">Colaborador</th>
              <th style="border:1px solid #0d1b66;padding:6px 8px;text-align:center;width:105px;">Entrada</th>
              <th style="border:1px solid #0d1b66;padding:6px 8px;text-align:center;width:145px;">Intervalo</th>
              <th style="border:1px solid #0d1b66;padding:6px 8px;text-align:center;width:105px;">Saída</th>
            </tr>
          </thead>
          <tbody>
            ${hdRows.length ? hdRows.map((r, i) => `
              <tr style="background:${i % 2 === 0 ? 'rgba(255,255,255,0.95)' : 'rgba(241,245,249,0.95)'};">
                <td style="border:1px solid #cbd5e1;padding:5px 8px;font-weight:600;color:#0f172a;">${esc(r.name)}</td>
                <td style="border:1px solid #cbd5e1;padding:5px 8px;text-align:center;font-family:monospace;font-weight:700;color:#0d1b66;">${esc(r.entrada)}</td>
                <td style="border:1px solid #cbd5e1;padding:5px 8px;text-align:center;font-family:monospace;color:#334155;">${esc(r.intervalo || '—')}</td>
                <td style="border:1px solid #cbd5e1;padding:5px 8px;text-align:center;font-family:monospace;font-weight:700;color:#0d1b66;">${esc(r.saida)}</td>
              </tr>`).join('') : `
              <tr><td colspan="4" style="border:1px solid #cbd5e1;padding:10px;text-align:center;color:#64748b;">Nenhum colaborador escalado.</td></tr>`}
          </tbody>
        </table>
      </div>

      <!-- TABELA 2: TELEOPERADOR (quando aplicável) -->
      ${hasTwoTables ? `
        <div style="margin-bottom:20px;">
          <div style="font-size:13px;font-weight:800;color:#0d1b66;text-transform:uppercase;margin-bottom:4px;border-bottom:2px solid #e31e24;padding-bottom:2px;display:inline-block;">
            Teleoperador
          </div>
          <table style="width:100%;border-collapse:collapse;font-size:11px;margin-top:3px;background:rgba(255,255,255,0.95);">
            <thead>
              <tr style="background:#0d1b66;color:#ffffff;">
                <th style="border:1px solid #0d1b66;padding:6px 6px;text-align:left;">Colaborador</th>
                <th style="border:1px solid #0d1b66;padding:6px 5px;text-align:center;">Entrada</th>
                <th style="border:1px solid #0d1b66;padding:6px 5px;text-align:center;">1° Intervalo</th>
                <th style="border:1px solid #0d1b66;padding:6px 5px;text-align:center;">2° Intervalo</th>
                <th style="border:1px solid #0d1b66;padding:6px 5px;text-align:center;">3° Intervalo</th>
                <th style="border:1px solid #0d1b66;padding:6px 5px;text-align:center;">Saída</th>
              </tr>
            </thead>
            <tbody>
              ${tpRows.length ? tpRows.map((r, i) => `
                <tr style="background:${i % 2 === 0 ? 'rgba(255,255,255,0.95)' : 'rgba(241,245,249,0.95)'};">
                  <td style="border:1px solid #cbd5e1;padding:5px 6px;font-weight:600;color:#0f172a;">${esc(r.name)}</td>
                  <td style="border:1px solid #cbd5e1;padding:5px 5px;text-align:center;font-family:monospace;font-weight:700;color:#0d1b66;">${esc(r.entrada)}</td>
                  <td style="border:1px solid #cbd5e1;padding:5px 5px;text-align:center;font-family:monospace;color:#334155;">${esc(r.int1)}</td>
                  <td style="border:1px solid #cbd5e1;padding:5px 5px;text-align:center;font-family:monospace;color:#334155;">${esc(r.int2)}</td>
                  <td style="border:1px solid #cbd5e1;padding:5px 5px;text-align:center;font-family:monospace;color:#334155;">${esc(r.int3)}</td>
                  <td style="border:1px solid #cbd5e1;padding:5px 5px;text-align:center;font-family:monospace;font-weight:700;color:#0d1b66;">${esc(r.saida)}</td>
                </tr>`).join('') : `
                <tr><td colspan="6" style="border:1px solid #cbd5e1;padding:10px;text-align:center;color:#64748b;">Nenhum teleoperador escalado.</td></tr>`}
            </tbody>
          </table>
        </div>` : ''}

      <!-- ASSINATURAS -->
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:48px;margin-top:auto;padding-top:28px;text-align:center;">
        <div>
          <div style="border-top:1px solid #334155;padding-top:5px;font-size:12px;font-weight:800;color:#0f172a;">${esc(data.sigLeftTitle || 'Líder do Setor')}</div>
          <div style="font-size:10.5px;color:#475569;">${esc(data.sigLeftSub || '')}</div>
        </div>
        <div>
          <div style="border-top:1px solid #334155;padding-top:5px;font-size:12px;font-weight:800;color:#0f172a;">${esc(data.sigRightTitle || 'Wilkem Duarte')}</div>
          <div style="font-size:10.5px;color:#475569;">${esc(data.sigRightSub || 'Supervisor de Atendimento')}</div>
        </div>
      </div>
    </div>
  `;
}

let activeStopper = null;

export function stopEscalasEspeciais() {
  if (typeof activeStopper === 'function') {
    activeStopper();
    activeStopper = null;
  }
}

export function initEscalasEspeciais({
  db,
  container,
  isLeader = false,
  isCreator = false,
  userRole = '',
  userSector = '',
  userName = '',
  userEmail = ''
}) {
  if (!container) return;
  stopEscalasEspeciais();

  const normalizedRole = String(userRole || '').trim().toLowerCase();
  const normalizedSector = String(userSector || '').trim().toLowerCase();
  const isSupervisor = normalizedRole === 'supervisor';
  const myName = String(userName || userEmail || 'Líder').trim();

  const initialSector = normalizedSector === 'sucesso_cliente' ? 'sucesso_cliente' : 'relacionamento';
  let unsub = null;

  const state = {
    sector: initialSector,
    editMode: false,
    data: clone(DOC_SECTORS[initialSector].defaultData),
    draft: null
  };

  function canManageSector(sectorKey = state.sector) {
    if (!isLeader) return false;
    if (isCreator || isSupervisor) return true;
    if (sectorKey === 'sucesso_cliente') return normalizedSector === 'sucesso_cliente';
    return normalizedSector !== 'sucesso_cliente';
  }

  container.innerHTML = `
    <div class="space-y-4 w-full max-w-full">
      <!-- Barra de Controle -->
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5 space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div id="esp-sector-tabs" class="flex flex-wrap items-center gap-1.5">
            ${Object.entries(DOC_SECTORS).map(([key, cfg]) => `
              <button type="button" data-sector="${key}" class="esp-sector-btn px-3 py-1.5 rounded-lg text-xs font-bold transition">
                ${esc(cfg.label)}
              </button>
            `).join('')}
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button id="esp-print-btn" type="button"
              class="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white transition">
              🖨️ Imprimir / Salvar PDF (RH)
            </button>
            ${isLeader ? `
              <button id="esp-edit-btn" type="button"
                class="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white transition">
                Editar Escala Especial
              </button>
            ` : ''}
          </div>
        </div>

        <div id="esp-meta-bar" class="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400"></div>
        <div id="esp-feedback" class="hidden rounded-lg px-3 py-2 text-xs border"></div>
      </div>

      <!-- Editor (somente liderança autorizada) -->
      <div id="esp-editor-box" class="hidden rounded-xl border border-amber-500/40 bg-slate-900 p-4 space-y-4"></div>

      <!-- Folha Oficial Timbrada (padrão RH) -->
      <div id="esp-doc-preview" class="w-full overflow-x-auto pb-2"></div>
    </div>
  `;

  const sectorTabsEl = container.querySelector('#esp-sector-tabs');
  const printBtn = container.querySelector('#esp-print-btn');
  const editBtn = container.querySelector('#esp-edit-btn');
  const metaBarEl = container.querySelector('#esp-meta-bar');
  const feedbackEl = container.querySelector('#esp-feedback');
  const editorBox = container.querySelector('#esp-editor-box');
  const docPreviewEl = container.querySelector('#esp-doc-preview');

  function showFeedback(type, msg) {
    const styles = {
      ok: 'bg-emerald-950/50 border-emerald-700 text-emerald-200',
      warn: 'bg-amber-950/50 border-amber-700 text-amber-200',
      err: 'bg-rose-950/50 border-rose-700 text-rose-200'
    };
    feedbackEl.className = `rounded-lg px-3 py-2 text-xs border ${styles[type] || styles.warn}`;
    feedbackEl.textContent = msg;
    feedbackEl.classList.remove('hidden');
  }

  function printOfficialPDF() {
    const cfg = DOC_SECTORS[state.sector];
    const htmlDoc = buildOfficialDocumentHTML(state.data, cfg.hasTwoTables);
    const win = window.open('', '_blank', 'width=860,height=1100');
    if (!win) {
      showFeedback('warn', 'Pop-up bloqueado pelo navegador. Libere pop-ups para gerar o PDF.');
      return;
    }
    win.document.write(`
      <!DOCTYPE html>
      <html lang="pt-BR">
      <head>
        <meta charset="UTF-8" />
        <title>${esc(state.data.title || 'Escala Especial - Amazonet')}</title>
        <style>
          * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          @page { size: A4 portrait; margin: 0; }
          html, body { margin: 0; padding: 0; background: #ffffff; }
          .amz-sheet {
            width: 210mm !important;
            min-height: 297mm !important;
            box-shadow: none !important;
            border: none !important;
            border-radius: 0 !important;
            margin: 0 !important;
          }
        </style>
      </head>
      <body>${htmlDoc}</body>
      </html>
    `);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 450);
  }

  function subscribeSector() {
    if (typeof unsub === 'function') { unsub(); unsub = null; }
    state.editMode = false;
    state.draft = null;
    feedbackEl.classList.add('hidden');

    const def = clone(DOC_SECTORS[state.sector].defaultData);
    state.data = def;
    render();

    if (!db) return;
    unsub = onSnapshot(doc(db, 'escalas_especiais', state.sector), (snap) => {
      if (snap.exists()) {
        const d = snap.data() || {};
        state.data = {
          active: d.active !== undefined ? Boolean(d.active) : def.active,
          sectorTitle: String(d.sectorTitle || def.sectorTitle),
          title: String(d.title || def.title),
          description: String(d.description ?? def.description),
          helpdeskRows: Array.isArray(d.helpdeskRows)
            ? d.helpdeskRows.map(r => ({
                id: r.id || makeId('h'),
                name: String(r.name || ''),
                entrada: String(r.entrada || ''),
                intervalo: String(r.intervalo || ''),
                saida: String(r.saida || '')
              }))
            : def.helpdeskRows,
          teleRows: Array.isArray(d.teleRows) ? d.teleRows : def.teleRows,
          sigLeftTitle: String(d.sigLeftTitle || def.sigLeftTitle),
          sigLeftSub: String(d.sigLeftSub ?? def.sigLeftSub),
          sigRightTitle: String(d.sigRightTitle || def.sigRightTitle),
          sigRightSub: String(d.sigRightSub ?? def.sigRightSub),
          updatedAt: String(d.updatedAt || ''),
          updatedBy: String(d.updatedBy || '')
        };
      } else {
        state.data = clone(def);
      }
      render();
    }, (err) => {
      showFeedback('warn', `Aviso Firestore: ${err.message}`);
    });
  }

  async function saveSpecialSchedule() {
    if (!db || !canManageSector() || !state.draft) return;
    const d = state.draft;
    const payload = {
      sector: state.sector,
      active: Boolean(d.active),
      sectorTitle: String(d.sectorTitle || '').trim(),
      title: String(d.title || '').trim() || 'ESCALA DE TRABALHO - ESPECIAL',
      description: String(d.description || '').trim(),
      helpdeskRows: (d.helpdeskRows || [])
        .map(r => ({
          id: r.id || makeId('h'),
          name: String(r.name || '').trim(),
          entrada: String(r.entrada || '').trim(),
          intervalo: String(r.intervalo || '').trim(),
          saida: String(r.saida || '').trim()
        }))
        .filter(r => r.name),
      teleRows: (d.teleRows || [])
        .map(r => ({
          id: r.id || makeId('t'),
          name: String(r.name || '').trim(),
          entrada: String(r.entrada || '').trim(),
          int1: String(r.int1 || '').trim(),
          int2: String(r.int2 || '').trim(),
          int3: String(r.int3 || '').trim(),
          saida: String(r.saida || '').trim()
        }))
        .filter(r => r.name),
      sigLeftTitle: String(d.sigLeftTitle || '').trim(),
      sigLeftSub: String(d.sigLeftSub || '').trim(),
      sigRightTitle: String(d.sigRightTitle || '').trim(),
      sigRightSub: String(d.sigRightSub || '').trim(),
      updatedAt: new Date().toISOString(),
      updatedBy: myName
    };

    try {
      await setDoc(doc(db, 'escalas_especiais', state.sector), payload);
      state.editMode = false;
      state.draft = null;
      showFeedback('ok', 'Escala Especial salva e atualizada no documento oficial.');
      render();
    } catch (err) {
      showFeedback('err', `Erro ao salvar: ${err.message}`);
    }
  }

  function renderEditor() {
    if (!state.editMode || !canManageSector() || !state.draft) {
      editorBox.classList.add('hidden');
      return;
    }

    const d = state.draft;
    const hasTwo = DOC_SECTORS[state.sector].hasTwoTables;

    editorBox.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <span class="text-xs font-extrabold uppercase text-amber-300">✏️ Editando Documento Oficial — ${esc(DOC_SECTORS[state.sector].label)}</span>
        <div class="flex flex-wrap items-center gap-2">
          <button id="esp-cancel" type="button" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 font-semibold">Cancelar</button>
          <button id="esp-save" type="button" class="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs text-white font-bold">Salvar Documento</button>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <div>
          <label class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Cabeçalho do Setor</label>
          <input id="esp-sector-title" value="${esc(d.sectorTitle)}" class="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100" />
        </div>
        <div>
          <label class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Título da Escala</label>
          <input id="esp-title" value="${esc(d.title)}" class="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100" />
        </div>
        <div class="md:col-span-2">
          <label class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Descrição (enviada ao RH)</label>
          <textarea id="esp-desc" rows="3" class="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 resize-y">${esc(d.description)}</textarea>
        </div>
      </div>

      <!-- Editor Tabela 1 -->
      <div class="space-y-2">
        <div class="flex items-center justify-between">
          <span class="text-xs font-bold uppercase text-sky-300">${hasTwo ? 'Helpdesk' : 'Equipe Escalada'}</span>
          <button id="esp-add-hd" type="button" class="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-[11px] font-bold text-white">+ Adicionar Linha</button>
        </div>
        <div class="overflow-x-auto rounded-lg border border-slate-800">
          <table class="w-full text-left border-collapse text-xs">
            <thead>
              <tr class="bg-slate-950 text-[10px] uppercase text-slate-400 border-b border-slate-800">
                <th class="p-2">Colaborador</th>
                <th class="p-2 w-28">Entrada</th>
                <th class="p-2 w-36">Intervalo</th>
                <th class="p-2 w-28">Saída</th>
                <th class="p-2 w-8 text-center">✕</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/70">
              ${d.helpdeskRows.map((r, idx) => `
                <tr data-tbl="hd" data-idx="${idx}">
                  <td class="p-1.5"><input data-f="name" value="${esc(r.name)}" class="esp-inp w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100" /></td>
                  <td class="p-1.5"><input data-f="entrada" value="${esc(r.entrada)}" class="esp-inp w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-emerald-300 font-mono" /></td>
                  <td class="p-1.5"><input data-f="intervalo" value="${esc(r.intervalo || '')}" placeholder="Ex.: 11:00–12:00" class="esp-inp w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-200 font-mono" /></td>
                  <td class="p-1.5"><input data-f="saida" value="${esc(r.saida)}" class="esp-inp w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-amber-300 font-mono" /></td>
                  <td class="p-1.5 text-center"><button type="button" data-del-tbl="hd" data-del-idx="${idx}" class="esp-del text-rose-400 hover:text-rose-300 font-bold">✕</button></td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Editor Tabela 2 (Teleoperador) -->
      ${hasTwo ? `
        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold uppercase text-sky-300">Teleoperador</span>
            <button id="esp-add-tp" type="button" class="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-[11px] font-bold text-white">+ Adicionar Linha</button>
          </div>
          <div class="overflow-x-auto rounded-lg border border-slate-800">
            <table class="w-full text-left border-collapse text-xs">
              <thead>
                <tr class="bg-slate-950 text-[10px] uppercase text-slate-400 border-b border-slate-800">
                  <th class="p-2">Colaborador</th>
                  <th class="p-2 w-24">Entrada</th>
                  <th class="p-2 w-24">1° Int.</th>
                  <th class="p-2 w-24">2° Int.</th>
                  <th class="p-2 w-24">3° Int.</th>
                  <th class="p-2 w-24">Saída</th>
                  <th class="p-2 w-8 text-center">✕</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/70">
                ${d.teleRows.map((r, idx) => `
                  <tr data-tbl="tp" data-idx="${idx}">
                    <td class="p-1.5"><input data-f="name" value="${esc(r.name)}" class="esp-inp w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100" /></td>
                    <td class="p-1.5"><input data-f="entrada" value="${esc(r.entrada)}" class="esp-inp w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-emerald-300 font-mono" /></td>
                    <td class="p-1.5"><input data-f="int1" value="${esc(r.int1)}" class="esp-inp w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-200 font-mono" /></td>
                    <td class="p-1.5"><input data-f="int2" value="${esc(r.int2)}" class="esp-inp w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-200 font-mono" /></td>
                    <td class="p-1.5"><input data-f="int3" value="${esc(r.int3)}" class="esp-inp w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-200 font-mono" /></td>
                    <td class="p-1.5"><input data-f="saida" value="${esc(r.saida)}" class="esp-inp w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-amber-300 font-mono" /></td>
                    <td class="p-1.5 text-center"><button type="button" data-del-tbl="tp" data-del-idx="${idx}" class="esp-del text-rose-400 hover:text-rose-300 font-bold">✕</button></td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>` : ''}

      <!-- Assinaturas -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-800">
        <div class="space-y-1.5">
          <label class="block text-[10px] font-bold uppercase text-slate-400">Assinatura Esquerda</label>
          <input id="esp-sig-lt" value="${esc(d.sigLeftTitle)}" placeholder="Ex.: Líder do Setor" class="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-100" />
          <input id="esp-sig-ls" value="${esc(d.sigLeftSub)}" placeholder="Cargo / Setor" class="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-300" />
        </div>
        <div class="space-y-1.5">
          <label class="block text-[10px] font-bold uppercase text-slate-400">Assinatura Direita</label>
          <input id="esp-sig-rt" value="${esc(d.sigRightTitle)}" placeholder="Ex.: Wilkem Duarte" class="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-100" />
          <input id="esp-sig-rs" value="${esc(d.sigRightSub)}" placeholder="Ex.: Supervisor de Atendimento" class="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-300" />
        </div>
      </div>
    `;
    editorBox.classList.remove('hidden');

    editorBox.querySelector('#esp-sector-title')?.addEventListener('input', e => { state.draft.sectorTitle = e.target.value; });
    editorBox.querySelector('#esp-title')?.addEventListener('input', e => { state.draft.title = e.target.value; });
    editorBox.querySelector('#esp-desc')?.addEventListener('input', e => { state.draft.description = e.target.value; });
    editorBox.querySelector('#esp-sig-lt')?.addEventListener('input', e => { state.draft.sigLeftTitle = e.target.value; });
    editorBox.querySelector('#esp-sig-ls')?.addEventListener('input', e => { state.draft.sigLeftSub = e.target.value; });
    editorBox.querySelector('#esp-sig-rt')?.addEventListener('input', e => { state.draft.sigRightTitle = e.target.value; });
    editorBox.querySelector('#esp-sig-rs')?.addEventListener('input', e => { state.draft.sigRightSub = e.target.value; });

    editorBox.querySelectorAll('.esp-inp').forEach(inp => {
      inp.addEventListener('input', e => {
        const tr = e.target.closest('tr');
        const list = tr.dataset.tbl === 'hd' ? state.draft.helpdeskRows : state.draft.teleRows;
        list[Number(tr.dataset.idx)][e.target.dataset.f] = e.target.value;
      });
    });

    editorBox.querySelectorAll('.esp-del').forEach(btn => {
      btn.addEventListener('click', () => {
        const list = btn.dataset.delTbl === 'hd' ? state.draft.helpdeskRows : state.draft.teleRows;
        list.splice(Number(btn.dataset.delIdx), 1);
        renderEditor();
      });
    });

    editorBox.querySelector('#esp-add-hd')?.addEventListener('click', () => {
      state.draft.helpdeskRows.push({ id: makeId('h'), name: '', entrada: '08:00:00', intervalo: '', saida: '14:00:00' });
      renderEditor();
    });
    editorBox.querySelector('#esp-add-tp')?.addEventListener('click', () => {
      state.draft.teleRows.push({ id: makeId('t'), name: '', entrada: '08:00:00', int1: '09:00:00', int2: '11:00:00', int3: '13:00:00', saida: '14:00:00' });
      renderEditor();
    });
    editorBox.querySelector('#esp-cancel')?.addEventListener('click', () => {
      state.editMode = false;
      state.draft = null;
      render();
    });
    editorBox.querySelector('#esp-save')?.addEventListener('click', () => saveSpecialSchedule());
  }

  function render() {
    const canManage = canManageSector();
    const cfg = DOC_SECTORS[state.sector];

    sectorTabsEl.querySelectorAll('.esp-sector-btn').forEach(btn => {
      const act = btn.dataset.sector === state.sector;
      btn.className = act
        ? 'esp-sector-btn px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-600 text-white transition'
        : 'esp-sector-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800 transition';
    });

    if (editBtn) {
      editBtn.classList.toggle('hidden', !canManage);
      editBtn.textContent = state.editMode ? 'Fechar Editor' : 'Editar Escala Especial';
    }

    metaBarEl.innerHTML = `
      <span>Documento oficial com papel timbrado Amazonet (papel-timbrado.png) pronto para envio ao RH.</span>
      <span>${state.data.updatedAt ? `Última atualização por <strong class="text-slate-200">${esc(state.data.updatedBy || 'Liderança')}</strong> em ${esc(fmtDateTimeBR(state.data.updatedAt))}` : 'Modelo padrão carregado'}</span>
    `;

    renderEditor();
    docPreviewEl.innerHTML = buildOfficialDocumentHTML(state.data, cfg.hasTwoTables);
  }

  sectorTabsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.esp-sector-btn');
    if (btn && btn.dataset.sector !== state.sector) {
      state.sector = btn.dataset.sector;
      subscribeSector();
    }
  });

  printBtn.addEventListener('click', () => printOfficialPDF());

  if (editBtn) {
    editBtn.addEventListener('click', () => {
      if (!canManageSector()) return;
      state.editMode = !state.editMode;
      state.draft = state.editMode ? clone(state.data) : null;
      render();
    });
  }

  activeStopper = () => {
    if (typeof unsub === 'function') { unsub(); unsub = null; }
  };

  subscribeSector();
}
