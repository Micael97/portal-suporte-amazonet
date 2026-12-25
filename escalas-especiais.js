import {
  doc,
  onSnapshot,
  setDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { esc, fmtDateTimeBR } from './shared/utils.js';
import { logLeaderAction } from './shared/audit-log.js';
import { resolveSpecialScheduleDate, formatISODateBR, formatShortTime } from './shared/escala-slim-ui.js';

const DOC_SECTORS = {
  relacionamento: {
    label: 'Relacionamento ao Cliente',
    hasTwoTables: true,
    defaultData: {
      id: 'esp_1',
      active: false,
      sectorTitle: 'Setor: Relacionamento ao Cliente',
      title: 'ESCALA DE TRABALHO - SÁBADO',
      description:
        'Escala de trabalho para o dia 12/12/2026. Serão escalados os colaboradores abaixo para atender às demandas operacionais do dia, garantindo a continuidade do atendimento aos clientes e o funcionamento dos serviços essenciais. Solicitamos que todos os colaboradores escalados cumpram rigorosamente os horários estabelecidos e comuniquem previamente qualquer impossibilidade de comparecimento.',
      helpdeskRows: [
        { id: 'h1', name: 'Lucas Bentes', entrada: '07:00:00', intervalo: '', saida: '14:00:00', hidden: false },
        { id: 'h2', name: 'Murilo Marinho', entrada: '07:00:00', intervalo: '', saida: '14:00:00', hidden: false },
        { id: 'h3', name: 'Iane Brito', entrada: '09:00:00', intervalo: '', saida: '14:00:00', hidden: false },
        { id: 'h4', name: 'Giovanna Galvão', entrada: '09:00:00', intervalo: '', saida: '14:00:00', hidden: false },
        { id: 'h5', name: 'Domingos Farias', entrada: '09:00:00', intervalo: '', saida: '14:00:00', hidden: false },
        { id: 'h6', name: 'Juan Victor', entrada: '09:00:00', intervalo: '', saida: '14:00:00', hidden: false },
        { id: 'h7', name: 'Jesue Leão', entrada: '09:00:00', intervalo: '', saida: '14:00:00', hidden: false },
        { id: 'h8', name: 'Rodolfo Tavares', entrada: '09:00:00', intervalo: '', saida: '14:00:00', hidden: false }
      ],
      teleRows: [
        { id: 't1', name: 'Antônio Freitas', entrada: '08:00:00', int1: '09:00:00', int2: '11:00:00', int3: '13:00:00', saida: '14:00:00', hidden: false },
        { id: 't2', name: 'Evely Castro', entrada: '08:00:00', int1: '09:00:00', int2: '11:00:00', int3: '13:00:00', saida: '14:00:00', hidden: false },
        { id: 't3', name: 'Matheus Jovino', entrada: '08:00:00', int1: '09:10:00', int2: '11:20:00', int3: '13:10:00', saida: '14:00:00', hidden: false },
        { id: 't4', name: 'Jean Silva', entrada: '08:00:00', int1: '09:20:00', int2: '11:30:00', int3: '13:20:00', saida: '14:00:00', hidden: false },
        { id: 't5', name: 'Victória Nogueira', entrada: '08:00:00', int1: '09:20:00', int2: '11:30:00', int3: '13:20:00', saida: '14:00:00', hidden: false }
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
      id: 'esp_cs_1',
      active: false,
      sectorTitle: 'Setor: Sucesso do Cliente',
      title: 'ESCALA DE TRABALHO - ESPECIAL',
      description:
        'Escala especial de atendimento do setor Sucesso do Cliente. Solicitamos que todos os colaboradores escalados cumpram rigorosamente os horários estabelecidos e comuniquem previamente qualquer impossibilidade de comparecimento.',
      helpdeskRows: [
        { id: 'cs1', name: 'Adria Tamiles Lima Paulo', entrada: '08:00:00', intervalo: '', saida: '14:00:00', hidden: false },
        { id: 'cs2', name: 'Geraldo Figueira dos Santos', entrada: '08:00:00', intervalo: '', saida: '14:00:00', hidden: false },
        { id: 'cs3', name: 'Gisele Paz Alves', entrada: '08:00:00', intervalo: '', saida: '14:00:00', hidden: false },
        { id: 'cs4', name: 'José Neto Lemos Nascimento', entrada: '08:00:00', intervalo: '', saida: '14:00:00', hidden: false },
        { id: 'cs5', name: 'Phelipe Cunha Moreira', entrada: '08:00:00', intervalo: '', saida: '14:00:00', hidden: false },
        { id: 'cs6', name: 'Raíssa Victória Palheta de Freitas', entrada: '08:00:00', intervalo: '', saida: '14:00:00', hidden: false },
        { id: 'cs7', name: 'Rosenilda Vieira Lima', entrada: '08:00:00', intervalo: '', saida: '14:00:00', hidden: false }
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

const TABLE_SCHEMAS = {
  hd: {
    prop: 'helpdeskRows',
    addId: 'esp-add-hd',
    defaultRow: () => ({ id: makeId('h'), name: '', entrada: '08:00:00', intervalo: '', saida: '14:00:00', hidden: false }),
    cols: [
      { field: 'name', label: 'Colaborador', thClass: '', inpClass: 'text-slate-100', strikeHidden: true },
      { field: 'entrada', label: 'Entrada', thClass: 'w-28', inpClass: 'text-emerald-300 font-mono' },
      { field: 'intervalo', label: 'Intervalo', thClass: 'w-36', inpClass: 'text-slate-200 font-mono', placeholder: 'Ex.: 11:00–12:00' },
      { field: 'saida', label: 'Saída', thClass: 'w-28', inpClass: 'text-amber-300 font-mono' }
    ]
  },
  tp: {
    prop: 'teleRows',
    addId: 'esp-add-tp',
    defaultRow: () => ({ id: makeId('t'), name: '', entrada: '08:00:00', int1: '09:00:00', int2: '11:00:00', int3: '13:00:00', saida: '14:00:00', hidden: false }),
    cols: [
      { field: 'name', label: 'Colaborador', thClass: '', inpClass: 'text-slate-100', strikeHidden: true },
      { field: 'entrada', label: 'Entrada', thClass: 'w-24', inpClass: 'text-emerald-300 font-mono' },
      { field: 'int1', label: '1° Int.', thClass: 'w-24', inpClass: 'text-slate-200 font-mono' },
      { field: 'int2', label: '2° Int.', thClass: 'w-24', inpClass: 'text-slate-200 font-mono' },
      { field: 'int3', label: '3° Int.', thClass: 'w-24', inpClass: 'text-slate-200 font-mono' },
      { field: 'saida', label: 'Saída', thClass: 'w-24', inpClass: 'text-amber-300 font-mono' }
    ]
  }
};

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function makeId(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function normalizeScheduleItem(raw, fallbackDef, fallbackId) {
  const d = raw || {};
  return {
    id: String(d.id || fallbackId || makeId('esp')),
    active: d.active !== undefined ? Boolean(d.active) : Boolean(fallbackDef.active),
    eventDate: String(d.eventDate || '').trim(),
    sectorTitle: String(d.sectorTitle ?? fallbackDef.sectorTitle),
    title: String(d.title || fallbackDef.title),
    description: String(d.description ?? fallbackDef.description),
    helpdeskRows: Array.isArray(d.helpdeskRows)
      ? d.helpdeskRows.map(r => ({
          id: r.id || makeId('h'),
          name: String(r.name || ''),
          entrada: String(r.entrada || ''),
          intervalo: String(r.intervalo || ''),
          saida: String(r.saida || ''),
          hidden: Boolean(r.hidden)
        }))
      : clone(fallbackDef.helpdeskRows),
    teleRows: Array.isArray(d.teleRows)
      ? d.teleRows.map(r => ({
          id: r.id || makeId('t'),
          name: String(r.name || ''),
          entrada: String(r.entrada || ''),
          int1: String(r.int1 || ''),
          int2: String(r.int2 || ''),
          int3: String(r.int3 || ''),
          saida: String(r.saida || ''),
          hidden: Boolean(r.hidden)
        }))
      : clone(fallbackDef.teleRows),
    sigLeftTitle: String(d.sigLeftTitle ?? fallbackDef.sigLeftTitle),
    sigLeftSub: String(d.sigLeftSub ?? fallbackDef.sigLeftSub),
    sigRightTitle: String(d.sigRightTitle ?? fallbackDef.sigRightTitle),
    sigRightSub: String(d.sigRightSub ?? fallbackDef.sigRightSub),
    updatedAt: String(d.updatedAt || ''),
    updatedBy: String(d.updatedBy || '')
  };
}

function sanitizeScheduleItem(sourceObj, fallbackUpdatedBy = '') {
  const d = sourceObj || {};
  const rawDate = String(d.eventDate || '').trim();
  return {
    id: String(d.id || makeId('esp')),
    active: Boolean(d.active),
    eventDate: /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : '',
    sectorTitle: String(d.sectorTitle || '').trim(),
    title: String(d.title || '').trim() || 'ESCALA DE TRABALHO - ESPECIAL',
    description: String(d.description || '').trim(),
    helpdeskRows: (d.helpdeskRows || [])
      .map(r => ({
        id: r.id || makeId('h'),
        name: String(r.name || '').trim(),
        entrada: String(r.entrada || '').trim(),
        intervalo: String(r.intervalo || '').trim(),
        saida: String(r.saida || '').trim(),
        hidden: Boolean(r.hidden)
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
        saida: String(r.saida || '').trim(),
        hidden: Boolean(r.hidden)
      }))
      .filter(r => r.name),
    sigLeftTitle: String(d.sigLeftTitle || '').trim(),
    sigLeftSub: String(d.sigLeftSub || '').trim(),
    sigRightTitle: String(d.sigRightTitle || '').trim(),
    sigRightSub: String(d.sigRightSub || '').trim(),
    updatedAt: String(d.updatedAt || ''),
    updatedBy: String(d.updatedBy || fallbackUpdatedBy)
  };
}

function getTopHeaderHTML() {
  return `
    <div style="position:relative;width:100%;height:88px;background:#ffffff;overflow:visible;">
      <div style="width:100%;height:42px;background:#0b1564;"></div>
      <div style="width:100%;height:9px;background:#e51c23;"></div>
      <div style="position:absolute;left:42px;top:9px;width:74px;height:74px;border-radius:9999px;background:#0b1564;display:flex;align-items:center;justify-content:center;">
        <svg width="74" height="74" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
          <circle cx="50" cy="50" r="49" fill="#0b1564" />
          <path d="M50 18 L31 66 L38.5 63 L50 32.5 L56.5 49.5 L63 49.5 Z" fill="#ffffff" />
          <path d="M23 68 C37 54, 56 50, 76 52 C58 53, 41 58, 28 70 Z" fill="#ffffff" />
          <path d="M24 71 C38 58, 57 54, 76 55 C59 56, 43 61, 30 73 Z" fill="#e51c23" />
          <path d="M58 56 L64.5 56 L70 71 L63.5 71 Z" fill="#e51c23" />
        </svg>
      </div>
    </div>
  `;
}

function getFooterLogoSVG() {
  return `
    <div style="display:flex;align-items:center;gap:8px;">
      <svg width="30" height="30" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
        <path d="M50 14 L27 72 L36 68 L50 31 L58 51 L65.5 51 Z" fill="#ffffff" />
        <path d="M18 74 C35 58, 57 53, 81 55 C60 57, 40 62, 24 77 Z" fill="#ffffff" />
        <path d="M19 78 C36 62, 58 58, 81 59 C61 60, 42 66, 26 80 Z" fill="#e51c23" />
        <path d="M59.5 60 L67 60 L73.5 77 L66 77 Z" fill="#e51c23" />
      </svg>
      <div style="line-height:1;">
        <div style="color:#ffffff;font-weight:900;font-size:19px;letter-spacing:0.5px;font-family:Arial,sans-serif;">Amazonet</div>
        <div style="color:#cbd5e1;font-size:7px;letter-spacing:2.2px;font-weight:700;margin-top:2px;">INTERNET SEM BUROCRACIA</div>
      </div>
    </div>
  `;
}

function buildOfficialDocumentHTML(data, hasTwoTables, { interactive = false } = {}) {
  const hdRows = (Array.isArray(data.helpdeskRows) ? data.helpdeskRows : []).filter(r => !r.hidden);
  const tpRows = (Array.isArray(data.teleRows) ? data.teleRows : []).filter(r => !r.hidden);
  const mainTableTitle = hasTwoTables ? 'Helpdesk' : 'Equipe Escalada';
  const renderNameCell = (name, tblKey, idx) => interactive
    ? `<button type="button" class="esp-agent-btn" data-esp-tbl="${tblKey}" data-esp-idx="${idx}" style="background:none;border:0;padding:0;margin:0;font:inherit;color:#0b1564;text-align:left;cursor:pointer;text-decoration:underline;text-decoration-style:dotted;text-underline-offset:2px;" title="Clique para ver o horário do dia especial">${esc(name)}</button>`
    : esc(name);

  return `
    <div class="amz-sheet" style="width:794px;min-height:1123px;margin:0 auto;background:#ffffff;color:#0f172a;font-family:Arial,Helvetica,sans-serif;box-shadow:0 20px 45px rgba(0,0,0,0.45);border-radius:4px;overflow:hidden;box-sizing:border-box;display:flex;flex-direction:column;">
      ${getTopHeaderHTML()}

      <div style="padding:8px 46px 24px 46px;flex:1;display:flex;flex-direction:column;">
        <div style="text-align:center;margin-bottom:14px;">
          <div style="font-size:14.5px;font-weight:800;color:#0b1564;letter-spacing:0.3px;">${esc(data.sectorTitle)}</div>
          <h1 style="font-size:19px;font-weight:900;color:#0f172a;margin:5px 0 0 0;text-transform:uppercase;letter-spacing:0.5px;">
            ${esc(data.title)}
          </h1>
        </div>

        ${data.description ? `
          <div style="font-size:11.5px;line-height:1.48;color:#1e293b;text-align:justify;margin-bottom:18px;padding:10px 13px;background:#f8fafc;border-left:4px solid #0b1564;border-radius:3px;">
            <strong style="color:#0b1564;">Descrição:</strong> ${esc(data.description)}
          </div>` : ''}

        <div style="margin-bottom:20px;">
          <div style="font-size:13px;font-weight:800;color:#0b1564;text-transform:uppercase;margin-bottom:5px;border-bottom:2px solid #e51c23;padding-bottom:2px;display:inline-block;">
            ${esc(mainTableTitle)}
          </div>
          <table style="width:100%;border-collapse:collapse;font-size:11.5px;margin-top:3px;background:#ffffff;">
            <thead>
              <tr style="background:#0b1564;color:#ffffff;">
                <th style="border:1px solid #0b1564;padding:6px 8px;text-align:left;">Colaborador</th>
                <th style="border:1px solid #0b1564;padding:6px 8px;text-align:center;width:105px;">Entrada</th>
                <th style="border:1px solid #0b1564;padding:6px 8px;text-align:center;width:145px;">Intervalo</th>
                <th style="border:1px solid #0b1564;padding:6px 8px;text-align:center;width:105px;">Saída</th>
              </tr>
            </thead>
            <tbody>
              ${hdRows.length ? hdRows.map((r, i) => `
                <tr style="background:${i % 2 === 0 ? '#ffffff' : '#f1f5f9'};">
                  <td style="border:1px solid #cbd5e1;padding:5.5px 8px;font-weight:600;color:#0f172a;">${renderNameCell(r.name, 'helpdesk', i)}</td>
                  <td style="border:1px solid #cbd5e1;padding:5.5px 8px;text-align:center;font-family:monospace;font-weight:700;color:#0b1564;">${esc(r.entrada)}</td>
                  <td style="border:1px solid #cbd5e1;padding:5.5px 8px;text-align:center;font-family:monospace;color:#334155;">${esc(r.intervalo || '—')}</td>
                  <td style="border:1px solid #cbd5e1;padding:5.5px 8px;text-align:center;font-family:monospace;font-weight:700;color:#0b1564;">${esc(r.saida)}</td>
                </tr>`).join('') : `
                <tr><td colspan="4" style="border:1px solid #cbd5e1;padding:10px;text-align:center;color:#64748b;">Nenhum colaborador escalado.</td></tr>`}
            </tbody>
          </table>
        </div>

        ${hasTwoTables ? `
          <div style="margin-bottom:22px;">
            <div style="font-size:13px;font-weight:800;color:#0b1564;text-transform:uppercase;margin-bottom:5px;border-bottom:2px solid #e51c23;padding-bottom:2px;display:inline-block;">
              Teleoperador
            </div>
            <table style="width:100%;border-collapse:collapse;font-size:11px;margin-top:3px;background:#ffffff;">
              <thead>
                <tr style="background:#0b1564;color:#ffffff;">
                  <th style="border:1px solid #0b1564;padding:6px 6px;text-align:left;">Colaborador</th>
                  <th style="border:1px solid #0b1564;padding:6px 5px;text-align:center;">Entrada</th>
                  <th style="border:1px solid #0b1564;padding:6px 5px;text-align:center;">1° Intervalo</th>
                  <th style="border:1px solid #0b1564;padding:6px 5px;text-align:center;">2° Intervalo</th>
                  <th style="border:1px solid #0b1564;padding:6px 5px;text-align:center;">3° Intervalo</th>
                  <th style="border:1px solid #0b1564;padding:6px 5px;text-align:center;">Saída</th>
                </tr>
              </thead>
              <tbody>
                ${tpRows.length ? tpRows.map((r, i) => `
                  <tr style="background:${i % 2 === 0 ? '#ffffff' : '#f1f5f9'};">
                    <td style="border:1px solid #cbd5e1;padding:5.5px 6px;font-weight:600;color:#0f172a;">${renderNameCell(r.name, 'tele', i)}</td>
                    <td style="border:1px solid #cbd5e1;padding:5.5px 5px;text-align:center;font-family:monospace;font-weight:700;color:#0b1564;">${esc(r.entrada)}</td>
                    <td style="border:1px solid #cbd5e1;padding:5.5px 5px;text-align:center;font-family:monospace;color:#334155;">${esc(r.int1)}</td>
                    <td style="border:1px solid #cbd5e1;padding:5.5px 5px;text-align:center;font-family:monospace;color:#334155;">${esc(r.int2)}</td>
                    <td style="border:1px solid #cbd5e1;padding:5.5px 5px;text-align:center;font-family:monospace;color:#334155;">${esc(r.int3)}</td>
                    <td style="border:1px solid #cbd5e1;padding:5.5px 5px;text-align:center;font-family:monospace;font-weight:700;color:#0b1564;">${esc(r.saida)}</td>
                  </tr>`).join('') : `
                  <tr><td colspan="6" style="border:1px solid #cbd5e1;padding:10px;text-align:center;color:#64748b;">Nenhum teleoperador escalado.</td></tr>`}
              </tbody>
            </table>
          </div>` : ''}

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:48px;margin-top:auto;padding-top:32px;text-align:center;">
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

      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;padding:8px 36px;background:#ffffff;font-size:11px;font-weight:700;color:#0b1564;">
        <div>CNPJ: 17.854.435/0002-87</div>
        <div style="display:flex;flex-wrap:wrap;gap:14px;font-weight:600;">
          <span>@amazonet_telecom</span>
          <span>f/AmazonetStm</span>
          <span>www.amazonett.com.br</span>
        </div>
      </div>

      <div style="background:#0b1564;border-top:7px solid #e51c23;padding:13px 36px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;">
        ${getFooterLogoSVG()}
        <div style="color:#ffffff;font-size:11px;line-height:1.4;text-align:right;">
          <div style="font-weight:700;">Avenida Mendonça Furtado, 1782,</div>
          <div style="color:#e2e8f0;">Bairro Santa Clara • Santarém - PA</div>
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
  userUid = '',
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
  const actor = { uid: userUid, name: myName, email: userEmail, role: normalizedRole };

  const initialSector = normalizedSector === 'sucesso_cliente' ? 'sucesso_cliente' : 'relacionamento';
  let unsub = null;
  let dragState = null;

  const state = {
    sector: initialSector,
    schedules: [clone(DOC_SECTORS[initialSector].defaultData)],
    selectedScheduleId: DOC_SECTORS[initialSector].defaultData.id,
    editMode: false,
    saving: false,
    draft: null
  };

  function canManageSector(sectorKey = state.sector) {
    if (!isLeader) return false;
    if (isCreator || isSupervisor) return true;
    if (sectorKey === 'sucesso_cliente') return normalizedSector === 'sucesso_cliente';
    return normalizedSector !== 'sucesso_cliente';
  }

  function getVisibleSchedules() {
    if (isLeader) return state.schedules;
    return state.schedules.filter(s => Boolean(s.active));
  }

  function getSelectedSchedule() {
    const list = getVisibleSchedules();
    if (!list.length) return null;
    const found = list.find(s => s.id === state.selectedScheduleId);
    if (found) return found;
    state.selectedScheduleId = list[0].id;
    return list[0];
  }

  container.innerHTML = `
    <div class="space-y-4 w-full max-w-full">
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div id="esp-sector-tabs" class="flex flex-wrap items-center gap-1.5">
            ${Object.entries(DOC_SECTORS).map(([key, cfg]) => `
              <button type="button" data-sector="${key}" class="esp-sector-btn px-3 py-1.5 rounded-lg text-xs font-bold transition">
                ${esc(cfg.label)}
              </button>
            `).join('')}
          </div>

          <div class="flex flex-wrap items-center gap-2">
            ${isLeader ? `
              <button id="esp-toggle-vis-btn" type="button"
                class="hidden px-3.5 py-1.5 rounded-lg text-xs font-bold text-white transition">
                Ocultar Escala
              </button>
            ` : ''}
            <button id="esp-print-btn" type="button"
              class="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white transition">
              🖨️ Imprimir / Salvar PDF (RH)
            </button>
            ${isLeader ? `
              <button id="esp-edit-btn" type="button"
                class="hidden px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white transition">
                Editar Escala Especial
              </button>
              <button id="esp-del-sched-btn" type="button"
                class="hidden px-3 py-1.5 rounded-lg bg-rose-900/70 hover:bg-rose-700 border border-rose-700/70 text-xs font-bold text-rose-200 hover:text-white transition"
                title="Excluir esta escala especial">
                🗑️ Excluir
              </button>
            ` : ''}
          </div>
        </div>

        <div id="esp-schedules-bar" class="flex flex-wrap items-center gap-2 pt-2.5 border-t border-slate-800/80"></div>
        <div id="esp-meta-bar" class="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400"></div>
        <div id="esp-feedback" class="hidden rounded-lg px-3 py-2 text-xs border"></div>
      </div>

      <div id="esp-editor-box" class="hidden rounded-xl border border-amber-500/40 bg-slate-900 p-4 space-y-4"></div>
      <div id="esp-doc-preview" class="w-full overflow-x-auto pb-2"></div>

      <div id="esp-agent-modal" class="hidden fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
        <div class="w-full max-w-lg rounded-2xl border border-amber-500/50 bg-slate-900 shadow-2xl overflow-hidden">
          <div class="flex items-center justify-between gap-2 px-4 py-3 border-b border-amber-500/25 bg-slate-950/90">
            <h3 id="esp-agent-modal-title" class="text-sm font-extrabold text-amber-200 truncate">★ Horário do Dia Especial</h3>
            <button id="esp-agent-modal-close" type="button"
              class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 transition">
              Fechar
            </button>
          </div>
          <div id="esp-agent-modal-body" class="p-4 space-y-3 text-xs text-slate-200"></div>
        </div>
      </div>
    </div>
  `;

  const sectorTabsEl = container.querySelector('#esp-sector-tabs');
  const schedulesBarEl = container.querySelector('#esp-schedules-bar');
  const toggleVisBtn = container.querySelector('#esp-toggle-vis-btn');
  const printBtn = container.querySelector('#esp-print-btn');
  const editBtn = container.querySelector('#esp-edit-btn');
  const delSchedBtn = container.querySelector('#esp-del-sched-btn');
  const metaBarEl = container.querySelector('#esp-meta-bar');
  const feedbackEl = container.querySelector('#esp-feedback');
  const editorBox = container.querySelector('#esp-editor-box');
  const docPreviewEl = container.querySelector('#esp-doc-preview');
  const agentModalEl = container.querySelector('#esp-agent-modal');
  const agentModalTitleEl = container.querySelector('#esp-agent-modal-title');
  const agentModalBodyEl = container.querySelector('#esp-agent-modal-body');
  const agentModalCloseBtn = container.querySelector('#esp-agent-modal-close');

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

  async function persistSchedules(nextSchedules) {
    const cleanList = nextSchedules.map(s => sanitizeScheduleItem(s, myName));
    const anyActive = cleanList.some(s => s.active);
    const nowISO = new Date().toISOString();
    const payload = {
      sector: state.sector,
      active: anyActive,
      schedules: cleanList,
      updatedAt: nowISO,
      updatedBy: myName
    };
    await setDoc(doc(db, 'escalas_especiais', state.sector), payload);
  }

  async function createNewSchedule() {
    if (!db || !canManageSector() || state.saving) return;
    if (state.editMode && !window.confirm('Você tem o editor aberto. Deseja descartar alterações não salvas e criar uma nova escala especial?')) {
      return;
    }

    const def = DOC_SECTORS[state.sector].defaultData;
    const base = getSelectedSchedule() || def;
    const nowISO = new Date().toISOString();
    const newId = makeId('esp');

    const newItem = {
      id: newId,
      active: false,
      sectorTitle: base.sectorTitle || def.sectorTitle,
      title: `ESCALA DE TRABALHO - NOVA (${state.schedules.length + 1})`,
      description: '',
      helpdeskRows: clone(base.helpdeskRows || def.helpdeskRows).map(r => ({ ...r, id: makeId('h') })),
      teleRows: clone(base.teleRows || def.teleRows).map(r => ({ ...r, id: makeId('t') })),
      sigLeftTitle: base.sigLeftTitle || def.sigLeftTitle,
      sigLeftSub: base.sigLeftSub || def.sigLeftSub,
      sigRightTitle: base.sigRightTitle || def.sigRightTitle,
      sigRightSub: base.sigRightSub || def.sigRightSub,
      updatedAt: nowISO,
      updatedBy: myName
    };

    const nextList = [...state.schedules, newItem];
    state.saving = true;
    render();
    try {
      await persistSchedules(nextList);
      state.schedules = nextList;
      state.selectedScheduleId = newId;
      state.editMode = true;
      state.draft = clone(newItem);
      logLeaderAction({
        db,
        module: 'escalas_especiais',
        action: 'create',
        summary: `Criou nova Escala Especial "${newItem.title}"`,
        target: DOC_SECTORS[state.sector].label,
        details: 'Criada inicialmente oculta para agentes.',
        actor
      });
      showFeedback('ok', 'Nova Escala Especial criada (oculta para agentes). Ajuste o título, horários e clique em "Salvar Documento".');
    } catch (err) {
      showFeedback('err', `Erro ao criar nova escala: ${err.message}`);
    } finally {
      state.saving = false;
      render();
    }
  }

  async function deleteSelectedSchedule() {
    if (!db || !canManageSector() || state.saving) return;
    if (state.schedules.length <= 1) {
      showFeedback('warn', 'Mantenha ao menos uma escala no setor. Para trocar os dados dela, clique em "Editar Escala Especial".');
      return;
    }
    const cur = getSelectedSchedule();
    if (!cur) return;
    if (!window.confirm(`Excluir permanentemente a escala "${cur.title}"?`)) return;

    const nextList = state.schedules.filter(s => s.id !== cur.id);
    state.saving = true;
    render();
    try {
      await persistSchedules(nextList);
      state.schedules = nextList;
      state.selectedScheduleId = nextList[0].id;
      state.editMode = false;
      state.draft = null;
      logLeaderAction({
        db,
        module: 'escalas_especiais',
        action: 'delete',
        summary: `Excluiu Escala Especial "${cur.title}"`,
        target: DOC_SECTORS[state.sector].label,
        actor
      });
      showFeedback('warn', `Escala "${cur.title}" excluída.`);
    } catch (err) {
      showFeedback('err', `Erro ao excluir escala: ${err.message}`);
    } finally {
      state.saving = false;
      render();
    }
  }

  async function toggleAgentVisibility() {
    if (!db || !canManageSector() || state.saving) return;
    const cur = getSelectedSchedule();
    if (!cur) return;

    const nextActive = !cur.active;
    const nowISO = new Date().toISOString();
    const nextList = state.schedules.map(s =>
      s.id === cur.id
        ? { ...s, active: nextActive, updatedAt: nowISO, updatedBy: myName }
        : s
    );

    state.saving = true;
    render();
    try {
      await persistSchedules(nextList);
      state.schedules = nextList;
      if (state.draft && state.draft.id === cur.id) state.draft.active = nextActive;
      logLeaderAction({
        db,
        module: 'escalas_especiais',
        action: 'visibility',
        summary: nextActive
          ? `Liberou Escala Especial "${cur.title}" para agentes`
          : `Ocultou Escala Especial "${cur.title}" para agentes`,
        target: DOC_SECTORS[state.sector].label,
        actor
      });
      showFeedback(
        nextActive ? 'ok' : 'warn',
        nextActive
          ? `Escala "${cur.title}" liberada para visualização dos agentes.`
          : `Escala "${cur.title}" ocultada para os agentes (apenas a liderança visualiza e imprime).`
      );
    } catch (err) {
      showFeedback('err', `Erro ao alterar visibilidade: ${err.message}`);
    } finally {
      state.saving = false;
      render();
    }
  }

  async function saveSpecialSchedule() {
    if (!db || !canManageSector() || !state.draft || state.saving) return;

    const rawHdCount = (state.draft.helpdeskRows || []).length;
    const rawTpCount = (state.draft.teleRows || []).length;
    const remoteCurrent = state.schedules.find(s => s.id === state.draft.id);
    const nowISO = new Date().toISOString();
    const updatedItem = sanitizeScheduleItem({
      ...state.draft,
      // Preserva visibilidade mais recente do servidor caso outro líder a tenha alterado durante a edição
      active: remoteCurrent ? Boolean(remoteCurrent.active) : Boolean(state.draft.active),
      updatedAt: nowISO,
      updatedBy: myName
    }, myName);

    const droppedRows = (rawHdCount - updatedItem.helpdeskRows.length) + (rawTpCount - updatedItem.teleRows.length);

    const exists = state.schedules.some(s => s.id === updatedItem.id);
    const nextList = exists
      ? state.schedules.map(s => (s.id === updatedItem.id ? updatedItem : s))
      : [...state.schedules, updatedItem];

    state.saving = true;
    render();
    try {
      await persistSchedules(nextList);
      state.schedules = nextList;
      state.selectedScheduleId = updatedItem.id;
      state.editMode = false;
      state.draft = null;
      const dropNote = droppedRows > 0
        ? ` (${droppedRows} linha(s) sem nome foram descartadas.)`
        : '';
      logLeaderAction({
        db,
        module: 'escalas_especiais',
        action: 'update',
        summary: `Salvou Escala Especial "${updatedItem.title}"`,
        target: DOC_SECTORS[state.sector].label,
        details: `${updatedItem.helpdeskRows.length} linha(s) Helpdesk${DOC_SECTORS[state.sector].hasTwoTables ? ` • ${updatedItem.teleRows.length} linha(s) Teleoperadores` : ''}${updatedItem.active ? ' • Visível para agentes' : ' • Oculta para agentes'}`,
        actor
      });
      showFeedback('ok', `Escala "${updatedItem.title}" salva e atualizada no documento oficial.${dropNote}`);
    } catch (err) {
      showFeedback('err', `Erro ao salvar: ${err.message}`);
    } finally {
      state.saving = false;
      render();
    }
  }

  function printOfficialPDF() {
    const cur = getSelectedSchedule();
    if (!cur) return;
    if (!isLeader && !cur.active) return;
    if (state.editMode) {
      showFeedback('warn', 'Atenção: o PDF utiliza a última versão salva. Clique em "Salvar Documento" se quiser incluir alterações feitas no editor.');
    }
    const cfg = DOC_SECTORS[state.sector];
    const htmlDoc = buildOfficialDocumentHTML(cur, cfg.hasTwoTables);
    const win = window.open('', '_blank', 'width=860,height=1100');
    if (!win) {
      showFeedback('warn', 'Pop-up bloqueado pelo navegador. Libere pop-ups para gerar o PDF.');
      return;
    }
    try { win.opener = null; } catch (_) {}
    win.document.write(`
      <!DOCTYPE html>
      <html lang="pt-BR">
      <head>
        <meta charset="UTF-8" />
        <title>${esc(cur.title || 'Escala Especial - Amazonet')}</title>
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
    setTimeout(() => {
      try {
        if (!win.closed) win.print();
      } catch {}
    }, 350);
  }

  function subscribeSector() {
    if (typeof unsub === 'function') { unsub(); unsub = null; }
    state.editMode = false;
    state.draft = null;
    feedbackEl.classList.add('hidden');

    const def = clone(DOC_SECTORS[state.sector].defaultData);
    state.schedules = [def];
    state.selectedScheduleId = def.id;
    render();

    if (!db) return;
    unsub = onSnapshot(doc(db, 'escalas_especiais', state.sector), (snap) => {
      if (snap.exists()) {
        const d = snap.data() || {};
        if (Array.isArray(d.schedules) && d.schedules.length) {
          state.schedules = d.schedules.map((item, idx) =>
            normalizeScheduleItem(item, def, item?.id || `esp_${idx + 1}`)
          );
        } else {
          state.schedules = [normalizeScheduleItem(d, def, def.id)];
        }
      } else {
        state.schedules = [clone(def)];
      }

      if (!state.schedules.some(s => s.id === state.selectedScheduleId)) {
        state.selectedScheduleId = state.schedules[0]?.id || def.id;
        state.editMode = false;
        state.draft = null;
      }

      if (!state.editMode) {
        render();
      } else {
        const remoteCur = state.schedules.find(s => s.id === state.draft?.id);
        if (remoteCur && state.draft) state.draft.active = Boolean(remoteCur.active);
        render({ skipEditor: true });
      }
    }, (err) => {
      showFeedback('warn', `Aviso Firestore: ${err.message}`);
    });
  }

  function renderSchedulesBar() {
    const canManage = canManageSector();
    const visibleList = getVisibleSchedules();
    const selected = getSelectedSchedule();

    if (!isLeader && visibleList.length <= 1) {
      schedulesBarEl.classList.add('hidden');
      return;
    }

    schedulesBarEl.classList.remove('hidden');
    schedulesBarEl.innerHTML = `
      <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">Escalas:</span>
      ${visibleList.map(s => {
        const act = selected && s.id === selected.id;
        const badge = isLeader
          ? (s.active
            ? '<span class="ml-1.5 text-[10px] text-emerald-300" title="Visível para agentes">👁️</span>'
            : '<span class="ml-1.5 text-[10px] text-amber-300" title="Oculta para agentes">🙈</span>')
          : '';
        return `
          <button type="button" data-sched-id="${esc(s.id)}"
            class="esp-sched-pill px-3 py-1.5 rounded-lg text-xs font-bold border transition flex items-center ${
              act
                ? 'bg-sky-600/25 border-sky-400/70 text-white'
                : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
            }">
            <span class="max-w-[240px] truncate">${esc(s.title)}</span>${badge}
          </button>`;
      }).join('')}
      ${canManage ? `
        <button id="esp-new-sched-btn" type="button" ${state.saving ? 'disabled' : ''}
          class="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white transition disabled:opacity-50">
          + Nova Escala Especial
        </button>` : ''}
    `;
  }

  function renderOrderCell(tblKey, idx, total) {
    return `
      <td class="p-1.5 text-center whitespace-nowrap">
        <div class="inline-flex items-center gap-1">
          <span class="esp-drag-handle cursor-grab active:cursor-grabbing px-1.5 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 select-none text-[11px]"
            title="Clique e arraste para mudar a posição">⋮⋮</span>
          <div class="flex flex-col gap-0.5">
            <button type="button" data-move-tbl="${tblKey}" data-move-idx="${idx}" data-move-dir="-1" ${idx === 0 ? 'disabled' : ''}
              class="esp-move-btn px-1 py-0.5 leading-none rounded bg-slate-900 hover:bg-slate-700 text-[8px] text-slate-300 disabled:opacity-25 disabled:cursor-not-allowed"
              title="Mover para cima">▲</button>
            <button type="button" data-move-tbl="${tblKey}" data-move-idx="${idx}" data-move-dir="1" ${idx === total - 1 ? 'disabled' : ''}
              class="esp-move-btn px-1 py-0.5 leading-none rounded bg-slate-900 hover:bg-slate-700 text-[8px] text-slate-300 disabled:opacity-25 disabled:cursor-not-allowed"
              title="Mover para baixo">▼</button>
          </div>
        </div>
      </td>
    `;
  }

  function renderTableEditorSection(tblKey, title, rows) {
    const schema = TABLE_SCHEMAS[tblKey];
    const visibleCount = rows.filter(r => !r.hidden).length;
    const hiddenCount = rows.length - visibleCount;

    return `
      <div class="space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="text-xs font-bold uppercase text-sky-300">${esc(title)}</span>
            <span class="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] text-slate-300">
              <strong class="text-emerald-300">${visibleCount}</strong> na escala • <strong class="text-amber-300">${hiddenCount}</strong> oculto(s)
            </span>
          </div>
          <button id="${schema.addId}" type="button" data-add-tbl="${tblKey}" class="esp-add-row px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-[11px] font-bold text-white">+ Adicionar Linha</button>
        </div>
        <div class="overflow-x-auto rounded-lg border border-slate-800">
          <table class="w-full text-left border-collapse text-xs">
            <thead>
              <tr class="bg-slate-950 text-[10px] uppercase text-slate-400 border-b border-slate-800">
                <th class="p-2 w-16 text-center">Ordem</th>
                ${schema.cols.map(c => `<th class="p-2 ${c.thClass}">${esc(c.label)}</th>`).join('')}
                <th class="p-2 w-28 text-center">Na Escala</th>
                <th class="p-2 w-8 text-center">✕</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/70">
              ${rows.map((r, idx) => {
                const isHidden = Boolean(r.hidden);
                return `
                  <tr data-tbl="${tblKey}" data-idx="${idx}" draggable="false" class="${isHidden ? 'bg-slate-950/75 opacity-55' : ''} transition">
                    ${renderOrderCell(tblKey, idx, rows.length)}
                    ${schema.cols.map(c => {
                      const cls = c.strikeHidden && isHidden ? 'text-slate-400 line-through' : c.inpClass;
                      const ph = c.placeholder ? ` placeholder="${esc(c.placeholder)}"` : '';
                      return `<td class="p-1.5"><input data-f="${c.field}" value="${esc(r[c.field] || '')}"${ph} class="esp-inp w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 ${cls}" /></td>`;
                    }).join('')}
                    <td class="p-1.5 text-center">
                      <button type="button" data-tog-tbl="${tblKey}" data-tog-idx="${idx}"
                        title="${isHidden ? 'Mostrar este agente na escala e no PDF' : 'Ocultar este agente da escala e do PDF'}"
                        class="esp-toggle-row px-2.5 py-1 rounded-lg text-[10px] font-bold border transition whitespace-nowrap ${
                          isHidden
                            ? 'bg-sky-600/25 hover:bg-sky-600 border-sky-500/50 text-sky-200 hover:text-white'
                            : 'bg-amber-600/20 hover:bg-amber-600 border-amber-500/45 text-amber-200 hover:text-white'
                        }">
                        ${isHidden ? '👁️ Mostrar' : '🙈 Ocultar'}
                      </button>
                    </td>
                    <td class="p-1.5 text-center"><button type="button" data-del-tbl="${tblKey}" data-del-idx="${idx}" class="esp-del text-rose-400 hover:text-rose-300 font-bold" title="Excluir linha">✕</button></td>
                  </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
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
        <div>
          <span class="text-xs font-extrabold uppercase text-amber-300">✏️ Editando Documento Oficial — ${esc(DOC_SECTORS[state.sector].label)}</span>
          <p class="text-[11px] text-slate-400">Arraste pela alça <strong>⋮⋮</strong> (ou use <strong>▲ / ▼</strong>) para mudar a ordem dos agentes e <strong>Ocultar / Mostrar</strong> para definir quem aparece na folha.</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button id="esp-cancel" type="button" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 font-semibold">Cancelar</button>
          <button id="esp-save" type="button" ${state.saving ? 'disabled' : ''} class="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs text-white font-bold disabled:opacity-50">
            ${state.saving ? 'Salvando...' : 'Salvar Documento'}
          </button>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div>
          <label class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Cabeçalho do Setor</label>
          <input data-draft-field="sectorTitle" value="${esc(d.sectorTitle)}" class="esp-meta-inp w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100" />
        </div>
        <div>
          <label class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Título da Escala</label>
          <input data-draft-field="title" value="${esc(d.title)}" class="esp-meta-inp w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100" />
        </div>
        <div>
          <label class="block text-[10px] font-bold uppercase text-amber-300 mb-1">★ Data na Escala Mensal</label>
          <input type="date" data-draft-field="eventDate" value="${esc(d.eventDate || resolveSpecialScheduleDate(d))}"
            title="Vincula esta Escala Especial automaticamente à data correspondente na aba Escalas da Equipe"
            class="esp-meta-inp w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-amber-500/50 text-amber-100" />
        </div>
        <div class="md:col-span-3">
          <label class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Descrição (enviada ao RH)</label>
          <textarea data-draft-field="description" rows="3" class="esp-meta-inp w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 resize-y">${esc(d.description)}</textarea>
        </div>
      </div>

      ${renderTableEditorSection('hd', hasTwo ? 'Helpdesk' : 'Equipe Escalada', d.helpdeskRows)}
      ${hasTwo ? renderTableEditorSection('tp', 'Teleoperador', d.teleRows) : ''}

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-800">
        <div class="space-y-1.5">
          <label class="block text-[10px] font-bold uppercase text-slate-400">Assinatura Esquerda</label>
          <input data-draft-field="sigLeftTitle" value="${esc(d.sigLeftTitle)}" placeholder="Ex.: Líder do Setor" class="esp-meta-inp w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-100" />
          <input data-draft-field="sigLeftSub" value="${esc(d.sigLeftSub)}" placeholder="Cargo / Setor" class="esp-meta-inp w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-300" />
        </div>
        <div class="space-y-1.5">
          <label class="block text-[10px] font-bold uppercase text-slate-400">Assinatura Direita</label>
          <input data-draft-field="sigRightTitle" value="${esc(d.sigRightTitle)}" placeholder="Ex.: Wilkem Duarte" class="esp-meta-inp w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-100" />
          <input data-draft-field="sigRightSub" value="${esc(d.sigRightSub)}" placeholder="Ex.: Supervisor de Atendimento" class="esp-meta-inp w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-300" />
        </div>
      </div>
    `;
    editorBox.classList.remove('hidden');
  }

  function render({ skipEditor = false } = {}) {
    const canManage = canManageSector();
    const cfg = DOC_SECTORS[state.sector];
    const cur = getSelectedSchedule();
    const isVisibleToAgents = Boolean(cur?.active);

    sectorTabsEl.querySelectorAll('.esp-sector-btn').forEach(btn => {
      const act = btn.dataset.sector === state.sector;
      btn.className = act
        ? 'esp-sector-btn px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-600 text-white transition'
        : 'esp-sector-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800 transition';
    });

    renderSchedulesBar();

    if (toggleVisBtn) {
      const shouldHide = !canManage || !cur;
      toggleVisBtn.disabled = state.saving;
      if (isVisibleToAgents) {
        toggleVisBtn.textContent = state.saving ? 'Atualizando...' : '🙈 Ocultar Escala';
        toggleVisBtn.className = `${shouldHide ? 'hidden ' : ''}px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-bold text-white transition disabled:opacity-50`;
      } else {
        toggleVisBtn.textContent = state.saving ? 'Atualizando...' : '👁️ Mostrar Escala';
        toggleVisBtn.className = `${shouldHide ? 'hidden ' : ''}px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white transition disabled:opacity-50`;
      }
    }

    if (editBtn) {
      editBtn.classList.toggle('hidden', !canManage || !cur);
      editBtn.textContent = state.editMode ? 'Fechar Editor' : 'Editar Escala Especial';
    }

    if (delSchedBtn) {
      delSchedBtn.classList.toggle('hidden', !canManage || state.schedules.length <= 1);
      delSchedBtn.disabled = state.saving;
    }

    if (printBtn) {
      printBtn.classList.toggle('hidden', !cur || (!isLeader && !isVisibleToAgents));
    }

    const linkedIsoDate = cur ? resolveSpecialScheduleDate(cur) : '';
    const linkedDateBadge = linkedIsoDate
      ? `<span class="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 font-bold">★ Integrada em ${esc(formatISODateBR(linkedIsoDate))} na Escala Mensal</span>`
      : '';

    if (isLeader && cur) {
      const visBadge = isVisibleToAgents
        ? '<span class="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-bold">👁️ Visível para agentes</span>'
        : '<span class="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-300 font-bold">🙈 Oculta para agentes (somente liderança)</span>';

      metaBarEl.innerHTML = `
        <div class="flex flex-wrap items-center gap-2">
          ${visBadge}
          ${linkedDateBadge}
          <span>Clique no nome do colaborador para ver o horário do dia especial.</span>
        </div>
        <span>${cur.updatedAt ? `Última atualização por <strong class="text-slate-200">${esc(cur.updatedBy || 'Liderança')}</strong> em ${esc(fmtDateTimeBR(cur.updatedAt) || '—')}` : 'Modelo padrão carregado'}</span>
      `;
    } else if (cur) {
      metaBarEl.innerHTML = `<div class="flex flex-wrap items-center gap-2"><span>Escala Especial — <strong>${esc(cfg.label)}</strong></span>${linkedDateBadge}<span class="text-slate-300">• Clique no seu nome para ver seu horário do dia especial.</span></div><span>${cur.updatedAt ? `Atualizada em ${esc(fmtDateTimeBR(cur.updatedAt) || '—')}` : ''}</span>`;
    } else {
      metaBarEl.innerHTML = `<span>Escala Especial — <strong>${esc(cfg.label)}</strong></span><span>Aguardando liberação da liderança</span>`;
    }

    if (!skipEditor) renderEditor();

    if (!cur || (!isLeader && !isVisibleToAgents)) {
      docPreviewEl.innerHTML = `
        <div class="rounded-xl border border-slate-800 bg-slate-900/80 p-10 text-center space-y-2 max-w-xl mx-auto my-6">
          <div class="text-2xl">🔒</div>
          <h3 class="text-sm font-extrabold text-white">Nenhuma Escala Especial disponível no momento</h3>
          <p class="text-xs text-slate-400">
            A Escala Especial do setor <strong>${esc(cfg.label)}</strong> está oculta ou em preparação pela liderança. Assim que for liberada, aparecerá automaticamente aqui.
          </p>
        </div>
      `;
      return;
    }

    docPreviewEl.innerHTML = buildOfficialDocumentHTML(cur, cfg.hasTwoTables, { interactive: true });
  }

  // Event delegation na barra de escalas
  schedulesBarEl.addEventListener('click', (e) => {
    if (e.target.closest('#esp-new-sched-btn')) {
      createNewSchedule();
      return;
    }
    const pill = e.target.closest('.esp-sched-pill');
    if (!pill) return;
    const nextId = pill.dataset.schedId;
    if (!nextId || nextId === state.selectedScheduleId) return;
    if (state.editMode && !window.confirm('Deseja trocar de escala? Alterações não salvas no editor serão descartadas.')) {
      return;
    }
    state.selectedScheduleId = nextId;
    state.editMode = false;
    state.draft = null;
    feedbackEl.classList.add('hidden');
    render();
  });

  // Event delegation no editor (inputs, botões e drag & drop)
  function syncEditorField(e) {
    if (!state.draft) return;
    const metaField = e.target.dataset?.draftField;
    if (metaField) {
      state.draft[metaField] = e.target.value;
      return;
    }
    if (e.target.classList.contains('esp-inp')) {
      const tr = e.target.closest('tr[data-tbl]');
      if (!tr) return;
      const schema = TABLE_SCHEMAS[tr.dataset.tbl];
      const list = schema ? state.draft[schema.prop] : null;
      const row = list?.[Number(tr.dataset.idx)];
      if (row) row[e.target.dataset.f] = e.target.value;
    }
  }
  editorBox.addEventListener('input', syncEditorField);
  editorBox.addEventListener('change', syncEditorField);

  editorBox.addEventListener('click', (e) => {
    if (!state.draft) return;

    if (e.target.closest('#esp-cancel')) {
      state.editMode = false;
      state.draft = null;
      render();
      return;
    }
    if (e.target.closest('#esp-save')) {
      saveSpecialSchedule();
      return;
    }

    const addBtn = e.target.closest('.esp-add-row');
    if (addBtn) {
      const schema = TABLE_SCHEMAS[addBtn.dataset.addTbl];
      if (schema) {
        state.draft[schema.prop].push(schema.defaultRow());
        renderEditor();
      }
      return;
    }

    const moveBtn = e.target.closest('.esp-move-btn');
    if (moveBtn) {
      const schema = TABLE_SCHEMAS[moveBtn.dataset.moveTbl];
      const list = schema ? state.draft[schema.prop] : null;
      if (!list) return;
      const idx = Number(moveBtn.dataset.moveIdx);
      const target = idx + Number(moveBtn.dataset.moveDir);
      if (target < 0 || target >= list.length) return;
      const [moved] = list.splice(idx, 1);
      list.splice(target, 0, moved);
      renderEditor();
      return;
    }

    const togBtn = e.target.closest('.esp-toggle-row');
    if (togBtn) {
      const schema = TABLE_SCHEMAS[togBtn.dataset.togTbl];
      const row = schema ? state.draft[schema.prop]?.[Number(togBtn.dataset.togIdx)] : null;
      if (row) {
        row.hidden = !row.hidden;
        renderEditor();
      }
      return;
    }

    const delBtn = e.target.closest('.esp-del');
    if (delBtn) {
      const schema = TABLE_SCHEMAS[delBtn.dataset.delTbl];
      const list = schema ? state.draft[schema.prop] : null;
      if (list) {
        list.splice(Number(delBtn.dataset.delIdx), 1);
        renderEditor();
      }
    }
  });

  const clearDraggableRows = () => {
    editorBox.querySelectorAll('tr[data-tbl][draggable="true"]').forEach(row => {
      row.setAttribute('draggable', 'false');
    });
  };

  editorBox.addEventListener('mousedown', (e) => {
    const handle = e.target.closest('.esp-drag-handle');
    if (!handle) return;
    const tr = handle.closest('tr[data-tbl]');
    if (tr) tr.setAttribute('draggable', 'true');
  });

  window.addEventListener('mouseup', clearDraggableRows);

  editorBox.addEventListener('dragstart', (e) => {
    const tr = e.target.closest('tr[data-tbl]');
    if (!tr || tr.getAttribute('draggable') !== 'true') {
      e.preventDefault();
      return;
    }
    dragState = { tbl: tr.dataset.tbl, fromIdx: Number(tr.dataset.idx) };
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', `${dragState.tbl}:${dragState.fromIdx}`);
    tr.classList.add('opacity-40');
  });

  editorBox.addEventListener('dragend', (e) => {
    const tr = e.target.closest('tr[data-tbl]');
    if (tr) {
      tr.setAttribute('draggable', 'false');
      tr.classList.remove('opacity-40');
    }
    dragState = null;
    editorBox.querySelectorAll('tr[data-tbl]').forEach(row => {
      row.classList.remove('ring-2', 'ring-sky-400', 'bg-sky-950/40');
    });
  });

  editorBox.addEventListener('dragover', (e) => {
    const tr = e.target.closest('tr[data-tbl]');
    if (!tr || !dragState || dragState.tbl !== tr.dataset.tbl) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    tr.classList.add('ring-2', 'ring-sky-400', 'bg-sky-950/40');
  });

  editorBox.addEventListener('dragleave', (e) => {
    const tr = e.target.closest('tr[data-tbl]');
    if (!tr) return;
    if (e.relatedTarget && tr.contains(e.relatedTarget)) return;
    tr.classList.remove('ring-2', 'ring-sky-400', 'bg-sky-950/40');
  });

  editorBox.addEventListener('drop', (e) => {
    const tr = e.target.closest('tr[data-tbl]');
    if (!tr) return;
    e.preventDefault();
    tr.classList.remove('ring-2', 'ring-sky-400', 'bg-sky-950/40');
    if (!dragState || dragState.tbl !== tr.dataset.tbl) return;
    const toIdx = Number(tr.dataset.idx);
    const fromIdx = dragState.fromIdx;
    const schema = TABLE_SCHEMAS[dragState.tbl];
    dragState = null;
    if (!schema || Number.isNaN(fromIdx) || Number.isNaN(toIdx) || fromIdx === toIdx) return;
    const list = state.draft?.[schema.prop];
    if (!list) return;
    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    renderEditor();
  });

  sectorTabsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.esp-sector-btn');
    if (btn && btn.dataset.sector !== state.sector) {
      if (state.editMode && !window.confirm('Deseja trocar de setor? Alterações não salvas no editor serão descartadas.')) {
        return;
      }
      state.sector = btn.dataset.sector;
      subscribeSector();
    }
  });

  toggleVisBtn?.addEventListener('click', () => toggleAgentVisibility());
  delSchedBtn?.addEventListener('click', () => deleteSelectedSchedule());
  printBtn.addEventListener('click', () => printOfficialPDF());

  editBtn?.addEventListener('click', () => {
    if (!canManageSector()) return;
    const cur = getSelectedSchedule();
    if (!cur) return;
    state.editMode = !state.editMode;
    state.draft = state.editMode ? clone(cur) : null;
    render();
  });

  function closeAgentSpecialModal() {
    agentModalEl?.classList.add('hidden');
  }

  function openAgentSpecialModal(tblKey, visibleIdx) {
    const cur = getSelectedSchedule();
    if (!cur || (!isLeader && !cur.active)) return;
    const cfg = DOC_SECTORS[state.sector];
    const isTele = tblKey === 'tele';
    const rawRows = isTele ? cur.teleRows : cur.helpdeskRows;
    const visibleRows = (Array.isArray(rawRows) ? rawRows : []).filter(r => !r.hidden);
    const row = visibleRows[visibleIdx];
    if (!row) return;

    const linkedIso = resolveSpecialScheduleDate(cur);
    const dateBR = linkedIso ? formatISODateBR(linkedIso) : '';
    const roleLabel = isTele ? 'Teleoperador' : (cfg.hasTwoTables ? 'Helpdesk' : cfg.label);

    agentModalTitleEl.textContent = `★ ${row.name}`;
    agentModalBodyEl.innerHTML = `
      <div class="rounded-xl border border-amber-500/45 bg-slate-950/85 p-3.5 space-y-3" style="background-image: linear-gradient(180deg, rgba(245,158,11,0.11) 0%, rgba(15,23,42,0) 60%);">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-1.5 min-w-0">
            <span class="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[10px] font-extrabold uppercase">
              ★ Escala Especial${dateBR ? ` • ${esc(dateBR)}` : ''}
            </span>
            <span class="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-200 text-[10px] font-bold">
              ${esc(roleLabel)}
            </span>
          </div>
          <span class="px-2 py-0.5 rounded bg-amber-500/25 border border-amber-400/50 text-amber-200 text-[10px] font-extrabold">HE</span>
        </div>

        <div>
          <p class="text-[11px] font-bold text-slate-400 uppercase tracking-wide">${esc(cur.title)}</p>
          <p class="text-base font-extrabold text-white mt-0.5">${esc(row.name)}</p>
        </div>

        <div class="grid ${isTele ? 'grid-cols-2 sm:grid-cols-5' : 'grid-cols-3'} gap-2">
          <div class="rounded-lg border border-emerald-500/35 bg-emerald-950/30 px-2.5 py-2.5 text-center">
            <p class="text-[9px] uppercase font-bold text-emerald-300/80">Entrada</p>
            <p class="text-base font-mono font-extrabold text-emerald-300 tabular-nums mt-0.5">${esc(formatShortTime(row.entrada))}</p>
          </div>
          ${isTele ? `
            <div class="rounded-lg border border-sky-500/30 bg-sky-950/25 px-2.5 py-2.5 text-center">
              <p class="text-[9px] uppercase font-bold text-sky-300/80">1º Intervalo</p>
              <p class="text-base font-mono font-bold text-sky-200 tabular-nums mt-0.5">${esc(formatShortTime(row.int1))}</p>
            </div>
            <div class="rounded-lg border border-sky-500/30 bg-sky-950/25 px-2.5 py-2.5 text-center">
              <p class="text-[9px] uppercase font-bold text-sky-300/80">2º Intervalo</p>
              <p class="text-base font-mono font-bold text-sky-200 tabular-nums mt-0.5">${esc(formatShortTime(row.int2))}</p>
            </div>
            <div class="rounded-lg border border-sky-500/30 bg-sky-950/25 px-2.5 py-2.5 text-center">
              <p class="text-[9px] uppercase font-bold text-sky-300/80">3º Intervalo</p>
              <p class="text-base font-mono font-bold text-sky-200 tabular-nums mt-0.5">${esc(formatShortTime(row.int3))}</p>
            </div>
          ` : `
            <div class="rounded-lg border border-sky-500/30 bg-sky-950/25 px-2.5 py-2.5 text-center">
              <p class="text-[9px] uppercase font-bold text-sky-300/80">Intervalo</p>
              <p class="text-base font-mono font-bold text-sky-200 tabular-nums mt-0.5">${esc(formatShortTime(row.intervalo))}</p>
            </div>
          `}
          <div class="rounded-lg border border-amber-500/40 bg-amber-950/30 px-2.5 py-2.5 text-center">
            <p class="text-[9px] uppercase font-bold text-amber-300/80">Saída</p>
            <p class="text-base font-mono font-extrabold text-amber-300 tabular-nums mt-0.5">${esc(formatShortTime(row.saida))}</p>
          </div>
        </div>

        ${cur.description ? `
          <div class="rounded-lg border border-slate-800 bg-slate-900/80 p-2.5 text-[11px] text-slate-300 leading-relaxed">
            <strong class="text-amber-300">Aviso:</strong> ${esc(cur.description)}
          </div>` : ''}
      </div>
    `;
    agentModalEl.classList.remove('hidden');
  }

  docPreviewEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.esp-agent-btn');
    if (!btn) return;
    openAgentSpecialModal(btn.dataset.espTbl, Number(btn.dataset.espIdx));
  });

  agentModalCloseBtn?.addEventListener('click', closeAgentSpecialModal);
  agentModalEl?.addEventListener('click', (e) => {
    if (e.target === agentModalEl) closeAgentSpecialModal();
  });

  const handleEscKey = (e) => {
    if (e.key === 'Escape' && agentModalEl && !agentModalEl.classList.contains('hidden')) {
      closeAgentSpecialModal();
    }
  };
  window.addEventListener('keydown', handleEscKey);

  activeStopper = () => {
    if (typeof unsub === 'function') { unsub(); unsub = null; }
    window.removeEventListener('mouseup', clearDraggableRows);
    window.removeEventListener('keydown', handleEscKey);
  };

  subscribeSector();
}
