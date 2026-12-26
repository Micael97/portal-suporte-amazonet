import {
  doc,
  onSnapshot,
  setDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { esc, fmtDateTimeBR } from './shared/utils.js';
import { logLeaderAction } from './shared/audit-log.js';
import {
  resolveSpecialScheduleDate,
  formatISODateBR,
  formatShortTime,
  getTodayLocalISO,
  isPastSpecialSchedule,
  getEyeOffIconSvg
} from './shared/escala-slim-ui.js';

const HISTORY_TAB_KEY = 'historico';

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

const AMAZONET_MARK_DATA_URI = 'data:image/png;base64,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';

function getTopHeaderHTML() {
  return `
    <div style="position:relative;width:100%;height:88px;background:#ffffff;overflow:visible;">
      <div style="width:100%;height:42px;background:#0b1564;"></div>
      <div style="width:100%;height:9px;background:#e51c23;"></div>
      <div style="position:absolute;left:42px;top:9px;width:74px;height:74px;border-radius:9999px;background:#0b1564;display:flex;align-items:center;justify-content:center;overflow:hidden;box-sizing:border-box;">
        <img src="${AMAZONET_MARK_DATA_URI}" alt="Amazonet" style="width:54px;height:auto;display:block;transform:translateY(-1px);" />
      </div>
    </div>
  `;
}

function getFooterLogoSVG() {
  return `
    <div style="display:flex;align-items:center;gap:9px;">
      <img src="${AMAZONET_MARK_DATA_URI}" alt="Amazonet" style="width:34px;height:auto;display:block;" />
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
  userEmail = '',
  initialDocs = null
}) {
  if (!container) return;
  stopEscalasEspeciais();

  const normalizedRole = String(userRole || '').trim().toLowerCase();
  const normalizedSector = String(userSector || '').trim().toLowerCase();
  const isSupervisor = normalizedRole === 'supervisor';
  const myName = String(userName || userEmail || 'Líder').trim();
  const actor = { uid: userUid, name: myName, email: userEmail, role: normalizedRole };

  const sectorKeys = Object.keys(DOC_SECTORS);
  const initialSector = normalizedSector === 'sucesso_cliente' ? 'sucesso_cliente' : 'relacionamento';
  let unsubs = [];
  let dragState = null;

  function buildInitialSectorList(secKey) {
    const def = DOC_SECTORS[secKey].defaultData;
    const raw = initialDocs?.[secKey];
    if (Array.isArray(raw)) {
      return raw.map((item, idx) => normalizeScheduleItem(item, def, item?.id || `${secKey}_${idx + 1}`));
    }
    return [clone(def)];
  }

  const state = {
    activeTab: initialSector,
    historySectorFilter: 'all',
    schedulesBySector: {
      relacionamento: buildInitialSectorList('relacionamento'),
      sucesso_cliente: buildInitialSectorList('sucesso_cliente')
    },
    selectedScheduleKey: '',
    editMode: false,
    saving: false,
    draft: null,
    draftSector: null
  };

  function isHistoryTab() {
    return state.activeTab === HISTORY_TAB_KEY;
  }

  function makeScheduleKey(sectorKey, schedId) {
    return `${sectorKey}::${schedId}`;
  }

  function canManageSector(sectorKey = state.activeTab) {
    if (!isLeader) return false;
    if (!DOC_SECTORS[sectorKey]) return false;
    if (isCreator || isSupervisor) return true;
    if (sectorKey === 'sucesso_cliente') return normalizedSector === 'sucesso_cliente';
    return normalizedSector !== 'sucesso_cliente';
  }

  function canCreateAnySchedule() {
    return sectorKeys.some(k => canManageSector(k));
  }

  function getTargetCreateSector() {
    if (!isHistoryTab() && canManageSector(state.activeTab)) return state.activeTab;
    if (isHistoryTab() && state.historySectorFilter !== 'all' && canManageSector(state.historySectorFilter)) {
      return state.historySectorFilter;
    }
    return canManageSector('sucesso_cliente') && !canManageSector('relacionamento')
      ? 'sucesso_cliente'
      : 'relacionamento';
  }

  function getSectorSchedules(sectorKey) {
    return Array.isArray(state.schedulesBySector[sectorKey]) ? state.schedulesBySector[sectorKey] : [];
  }

  function getUpcomingEntries(sectorKey, todayISO = getTodayLocalISO()) {
    const list = getSectorSchedules(sectorKey)
      .filter(s => isLeader || Boolean(s.active))
      .filter(s => !isPastSpecialSchedule(s, todayISO));
    return list
      .map(schedule => ({
        sectorKey,
        schedule,
        key: makeScheduleKey(sectorKey, schedule.id),
        dateISO: resolveSpecialScheduleDate(schedule)
      }))
      .sort((a, b) => {
        if (a.dateISO && b.dateISO) return a.dateISO.localeCompare(b.dateISO);
        if (a.dateISO) return -1;
        if (b.dateISO) return 1;
        return 0;
      });
  }

  function getHistoryEntries(sectorFilter = 'all', todayISO = getTodayLocalISO()) {
    const keys = sectorFilter === 'all' ? sectorKeys : (DOC_SECTORS[sectorFilter] ? [sectorFilter] : sectorKeys);
    const out = [];
    keys.forEach(secKey => {
      getSectorSchedules(secKey)
        .filter(s => isLeader || Boolean(s.active))
        .filter(s => isPastSpecialSchedule(s, todayISO))
        .forEach(schedule => {
          out.push({
            sectorKey: secKey,
            schedule,
            key: makeScheduleKey(secKey, schedule.id),
            dateISO: resolveSpecialScheduleDate(schedule)
          });
        });
    });
    return out.sort((a, b) => {
      const byDate = b.dateISO.localeCompare(a.dateISO);
      if (byDate !== 0) return byDate;
      const byUpd = String(b.schedule.updatedAt || '').localeCompare(String(a.schedule.updatedAt || ''));
      if (byUpd !== 0) return byUpd;
      return String(a.schedule.title || '').localeCompare(String(b.schedule.title || ''));
    });
  }

  function getVisibleEntries(todayISO = getTodayLocalISO()) {
    if (isHistoryTab()) return getHistoryEntries(state.historySectorFilter, todayISO);
    return getUpcomingEntries(state.activeTab, todayISO);
  }

  function getSelectedEntry(todayISO = getTodayLocalISO()) {
    const list = getVisibleEntries(todayISO);
    if (!list.length) return null;
    const found = list.find(entry => entry.key === state.selectedScheduleKey);
    if (found) return found;
    state.selectedScheduleKey = list[0].key;
    return list[0];
  }

  container.innerHTML = `
    <div class="space-y-4 w-full max-w-full">
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div id="esp-sector-tabs" class="flex flex-wrap items-center gap-1.5">
            ${Object.entries(DOC_SECTORS).map(([key, cfg]) => `
              <button type="button" data-sector="${key}" class="esp-sector-btn px-3 py-1.5 rounded-lg text-xs font-bold transition inline-flex items-center gap-1.5">
                <span>${esc(cfg.label)}</span>
                <span data-tab-count="${key}" class="hidden px-1.5 py-0.2 rounded-full text-[10px] font-extrabold bg-slate-950/60 border border-slate-700/80"></span>
              </button>
            `).join('')}
            <button type="button" data-sector="${HISTORY_TAB_KEY}" class="esp-sector-btn px-3 py-1.5 rounded-lg text-xs font-bold transition inline-flex items-center gap-1.5"
              title="Consultar todas as escalas especiais que já passaram">
              <span>Histórico de Escalas</span>
              <span data-tab-count="${HISTORY_TAB_KEY}" class="hidden px-1.5 py-0.2 rounded-full text-[10px] font-extrabold bg-slate-950/60 border border-slate-700/80"></span>
            </button>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            ${isLeader ? `
              <button id="esp-toggle-vis-btn" type="button"
                class="hidden px-3.5 py-1.5 rounded-lg text-xs font-bold text-white transition inline-flex items-center gap-1.5">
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

        <div id="esp-schedules-bar" class="pt-2.5 border-t border-slate-800/80 w-full space-y-2"></div>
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

  async function persistSchedules(nextSchedules, targetSectorKey) {
    const cleanList = nextSchedules.map(s => sanitizeScheduleItem(s, myName));
    const anyActive = cleanList.some(s => s.active);
    const nowISO = new Date().toISOString();
    const payload = {
      sector: targetSectorKey,
      active: anyActive,
      schedules: cleanList,
      updatedAt: nowISO,
      updatedBy: myName
    };
    await setDoc(doc(db, 'escalas_especiais', targetSectorKey), payload);
  }

  async function createNewSchedule() {
    const targetSector = getTargetCreateSector();
    if (!db || !canManageSector(targetSector) || state.saving) return;
    if (state.editMode && !window.confirm('Você tem o editor aberto. Deseja descartar alterações não salvas e criar uma nova escala especial?')) {
      return;
    }

    const sectorList = getSectorSchedules(targetSector);
    const def = DOC_SECTORS[targetSector].defaultData;
    const selectedEntry = getSelectedEntry();
    const base = (selectedEntry && selectedEntry.sectorKey === targetSector ? selectedEntry.schedule : null)
      || sectorList[sectorList.length - 1]
      || def;
    const nowISO = new Date().toISOString();
    const newId = makeId('esp');

    const newItem = {
      id: newId,
      active: false,
      eventDate: '',
      sectorTitle: base.sectorTitle || def.sectorTitle,
      title: `ESCALA DE TRABALHO - NOVA (${sectorList.length + 1})`,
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

    const nextList = [...sectorList, newItem];
    state.saving = true;
    render();
    try {
      await persistSchedules(nextList, targetSector);
      state.schedulesBySector[targetSector] = nextList;
      state.activeTab = targetSector;
      state.selectedScheduleKey = makeScheduleKey(targetSector, newId);
      state.editMode = true;
      state.draft = clone(newItem);
      state.draftSector = targetSector;
      logLeaderAction({
        db,
        module: 'escalas_especiais',
        action: 'create',
        summary: `Criou nova Escala Especial "${newItem.title}"`,
        target: DOC_SECTORS[targetSector].label,
        details: 'Criada inicialmente oculta para agentes.',
        actor
      });
      showFeedback('ok', 'Nova Escala Especial criada (oculta para agentes). Defina a data, título, horários e clique em "Salvar Documento".');
    } catch (err) {
      showFeedback('err', `Erro ao criar nova escala: ${err.message}`);
    } finally {
      state.saving = false;
      render();
    }
  }

  async function deleteSelectedSchedule() {
    const entry = getSelectedEntry();
    if (!entry) return;
    const targetSector = entry.sectorKey;
    const cur = entry.schedule;
    if (!db || !canManageSector(targetSector) || state.saving) return;
    const sectorList = getSectorSchedules(targetSector);
    if (sectorList.length <= 1) {
      showFeedback('warn', 'Mantenha ao menos uma escala no setor. Para trocar os dados dela, clique em "Editar Escala Especial".');
      return;
    }
    if (!window.confirm(`Excluir permanentemente a escala "${cur.title}"?`)) return;

    const nextList = sectorList.filter(s => s.id !== cur.id);
    state.saving = true;
    render();
    try {
      await persistSchedules(nextList, targetSector);
      state.schedulesBySector[targetSector] = nextList;
      state.selectedScheduleKey = '';
      state.editMode = false;
      state.draft = null;
      state.draftSector = null;
      logLeaderAction({
        db,
        module: 'escalas_especiais',
        action: 'delete',
        summary: `Excluiu Escala Especial "${cur.title}"`,
        target: DOC_SECTORS[targetSector].label,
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
    const entry = getSelectedEntry();
    if (!entry) return;
    const targetSector = entry.sectorKey;
    const cur = entry.schedule;
    if (!db || !canManageSector(targetSector) || state.saving) return;

    const nextActive = !cur.active;
    const nowISO = new Date().toISOString();
    const sectorList = getSectorSchedules(targetSector);
    const nextList = sectorList.map(s =>
      s.id === cur.id
        ? { ...s, active: nextActive, updatedAt: nowISO, updatedBy: myName }
        : s
    );

    state.saving = true;
    render();
    try {
      await persistSchedules(nextList, targetSector);
      state.schedulesBySector[targetSector] = nextList;
      if (state.draft && state.draft.id === cur.id && state.draftSector === targetSector) {
        state.draft.active = nextActive;
      }
      logLeaderAction({
        db,
        module: 'escalas_especiais',
        action: 'visibility',
        summary: nextActive
          ? `Liberou Escala Especial "${cur.title}" para agentes`
          : `Ocultou Escala Especial "${cur.title}" para agentes`,
        target: DOC_SECTORS[targetSector].label,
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
    const targetSector = state.draftSector || getSelectedEntry()?.sectorKey || (!isHistoryTab() ? state.activeTab : null);
    if (!db || !targetSector || !canManageSector(targetSector) || !state.draft || state.saving) return;

    const sectorList = getSectorSchedules(targetSector);
    const rawHdCount = (state.draft.helpdeskRows || []).length;
    const rawTpCount = (state.draft.teleRows || []).length;
    const remoteCurrent = sectorList.find(s => s.id === state.draft.id);
    const nowISO = new Date().toISOString();
    const updatedItem = sanitizeScheduleItem({
      ...state.draft,
      // Preserva visibilidade mais recente do servidor caso outro líder a tenha alterado durante a edição
      active: remoteCurrent ? Boolean(remoteCurrent.active) : Boolean(state.draft.active),
      updatedAt: nowISO,
      updatedBy: myName
    }, myName);

    const droppedRows = (rawHdCount - updatedItem.helpdeskRows.length) + (rawTpCount - updatedItem.teleRows.length);

    const exists = sectorList.some(s => s.id === updatedItem.id);
    const nextList = exists
      ? sectorList.map(s => (s.id === updatedItem.id ? updatedItem : s))
      : [...sectorList, updatedItem];

    state.saving = true;
    render();
    try {
      await persistSchedules(nextList, targetSector);
      state.schedulesBySector[targetSector] = nextList;
      const movedToHistory = isPastSpecialSchedule(updatedItem);
      state.activeTab = movedToHistory ? HISTORY_TAB_KEY : targetSector;
      state.selectedScheduleKey = makeScheduleKey(targetSector, updatedItem.id);
      state.editMode = false;
      state.draft = null;
      state.draftSector = null;
      const dropNote = droppedRows > 0
        ? ` (${droppedRows} linha(s) sem nome foram descartadas.)`
        : '';
      const tabNote = movedToHistory
        ? ' Como a data já passou, ela ficou disponível em "Histórico de Escalas".'
        : '';
      logLeaderAction({
        db,
        module: 'escalas_especiais',
        action: 'update',
        summary: `Salvou Escala Especial "${updatedItem.title}"`,
        target: DOC_SECTORS[targetSector].label,
        details: `${updatedItem.helpdeskRows.length} linha(s) Helpdesk${DOC_SECTORS[targetSector].hasTwoTables ? ` • ${updatedItem.teleRows.length} linha(s) Teleoperadores` : ''}${updatedItem.active ? ' • Visível para agentes' : ' • Oculta para agentes'}`,
        actor
      });
      showFeedback('ok', `Escala "${updatedItem.title}" salva e atualizada no documento oficial.${dropNote}${tabNote}`);
    } catch (err) {
      showFeedback('err', `Erro ao salvar: ${err.message}`);
    } finally {
      state.saving = false;
      render();
    }
  }

  function printOfficialPDF() {
    const entry = getSelectedEntry();
    if (!entry) return;
    const cur = entry.schedule;
    if (!isLeader && !cur.active) return;
    if (state.editMode) {
      showFeedback('warn', 'Atenção: o PDF utiliza a última versão salva. Clique em "Salvar Documento" se quiser incluir alterações feitas no editor.');
    }
    const cfg = DOC_SECTORS[entry.sectorKey];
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

  function subscribeAllSectors() {
    unsubs.forEach(fn => { try { fn(); } catch {} });
    unsubs = [];
    render();

    if (!db) return;
    sectorKeys.forEach(secKey => {
      const def = clone(DOC_SECTORS[secKey].defaultData);
      const u = onSnapshot(doc(db, 'escalas_especiais', secKey), (snap) => {
        if (snap.exists()) {
          const d = snap.data() || {};
          if (Array.isArray(d.schedules) && d.schedules.length) {
            state.schedulesBySector[secKey] = d.schedules.map((item, idx) =>
              normalizeScheduleItem(item, def, item?.id || `esp_${idx + 1}`)
            );
          } else {
            state.schedulesBySector[secKey] = [normalizeScheduleItem(d, def, def.id)];
          }
        } else {
          state.schedulesBySector[secKey] = [clone(def)];
        }

        if (state.editMode && state.draftSector === secKey && state.draft) {
          const remoteCur = state.schedulesBySector[secKey].find(s => s.id === state.draft.id);
          if (!remoteCur) {
            state.editMode = false;
            state.draft = null;
            state.draftSector = null;
            render();
          } else {
            state.draft.active = Boolean(remoteCur.active);
            render({ skipEditor: true });
          }
          return;
        }

        render({ skipEditor: state.editMode });
      }, (err) => {
        showFeedback('warn', `Aviso Firestore (${DOC_SECTORS[secKey].label}): ${err.message}`);
      });
      unsubs.push(u);
    });
  }

  function renderSchedulesBar(todayISO = getTodayLocalISO()) {
    const historyMode = isHistoryTab();
    const canShowCreateBtn = historyMode ? canCreateAnySchedule() : canManageSector(state.activeTab);
    const visibleEntries = getVisibleEntries(todayISO);
    const selectedEntry = getSelectedEntry(todayISO);

    if (!canShowCreateBtn && !historyMode && visibleEntries.length <= 1) {
      schedulesBarEl.classList.add('hidden');
      return;
    }

    const createBtnHtml = canShowCreateBtn ? `
      <button id="esp-new-sched-btn" type="button" ${state.saving ? 'disabled' : ''}
        class="shrink-0 self-start sm:self-center px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white transition whitespace-nowrap disabled:opacity-50"
        title="Criar uma nova Escala Especial">
        + Nova Escala Especial
      </button>` : '';

    schedulesBarEl.classList.remove('hidden');

    if (historyMode) {
      const histFilterHtml = `
        <div class="inline-flex flex-wrap items-center gap-1 max-w-full">
          ${[
            { key: 'all', label: 'Todos' },
            { key: 'relacionamento', label: 'Relacionamento' },
            { key: 'sucesso_cliente', label: 'Sucesso do Cliente' }
          ].map(opt => {
            const act = state.historySectorFilter === opt.key;
            return `
              <button type="button" data-hist-sec="${opt.key}"
                class="esp-hist-sec-btn whitespace-nowrap px-2 py-1 rounded-md text-[10px] font-bold border transition ${
                  act
                    ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }">
                ${esc(opt.label)}
              </button>`;
          }).join('')}
        </div>
      `;

      const listBodyHtml = visibleEntries.length
        ? visibleEntries.map(entry => {
            const s = entry.schedule;
            const act = selectedEntry && entry.key === selectedEntry.key;
            const dateBR = entry.dateISO ? formatISODateBR(entry.dateISO) : '—';
            const isCS = entry.sectorKey === 'sucesso_cliente';
            const sectorBadge = `
              <span class="shrink-0 px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase ${
                isCS
                  ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300'
                  : 'bg-sky-500/15 border border-sky-500/40 text-sky-300'
              }">
                <span class="hidden sm:inline">${isCS ? 'Sucesso do Cliente' : 'Relacionamento'}</span>
                <span class="sm:hidden">${isCS ? 'CS' : 'REL'}</span>
              </span>`;
            const visIcon = isLeader
              ? (s.active
                ? '<span class="shrink-0 text-[11px] text-emerald-300" title="Visível para agentes">👁️</span>'
                : `<span class="shrink-0 inline-flex items-center text-amber-300" title="Oculta para agentes">${getEyeOffIconSvg('w-3.5 h-3.5')}</span>`)
              : '';
            return `
              <button type="button" data-sched-key="${esc(entry.key)}"
                class="esp-sched-pill w-full text-left px-3 py-2 flex items-center gap-2.5 sm:gap-3 transition border-l-2 ${
                  act
                    ? 'bg-amber-500/15 border-amber-400 text-white'
                    : 'bg-transparent border-transparent text-slate-300 hover:bg-slate-900/90 hover:text-white'
                }">
                <span class="shrink-0 w-[86px] sm:w-[96px] font-mono text-[11px] font-extrabold tabular-nums ${act ? 'text-amber-300' : 'text-amber-400/90'}">${esc(dateBR)}</span>
                <span class="min-w-0 flex-1 truncate text-xs font-bold">${esc(s.title)}</span>
                <span class="shrink-0 inline-flex items-center gap-1.5">${sectorBadge}${visIcon}</span>
              </button>`;
          }).join('')
        : '<p class="px-3 py-4 text-xs text-slate-500 italic text-center">Nenhuma escala anterior registrada no histórico.</p>';

      schedulesBarEl.innerHTML = `
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 w-full">
          <div class="flex flex-wrap items-center gap-2 min-w-0 flex-1">
            <span class="text-[10px] font-bold uppercase tracking-wider text-amber-300/90 shrink-0">Escalas (Histórico):</span>
            ${histFilterHtml}
          </div>
          ${createBtnHtml}
        </div>
        <div id="esp-history-list" class="rounded-lg border border-slate-800 bg-slate-950/75 overflow-hidden">
          <div class="flex items-center gap-2.5 sm:gap-3 px-3 py-1.5 bg-slate-900/95 border-b border-slate-800 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
            <span class="shrink-0 w-[86px] sm:w-[96px] text-amber-300">Data ↓</span>
            <span class="min-w-0 flex-1">Título</span>
            <span class="shrink-0 text-right">Setor</span>
          </div>
          <div class="max-h-56 overflow-y-auto divide-y divide-slate-800/80">
            ${listBodyHtml}
          </div>
        </div>
      `;
      return;
    }

    const pillsHtml = visibleEntries.length
      ? visibleEntries.map(entry => {
          const s = entry.schedule;
          const act = selectedEntry && entry.key === selectedEntry.key;
          const dateTag = entry.dateISO
            ? `<span class="mr-1.5 shrink-0 px-1.5 py-0.2 rounded bg-slate-900/90 border border-slate-700/80 text-[10px] font-mono text-sky-300">${esc(formatISODateBR(entry.dateISO))}</span>`
            : '';
          const badge = isLeader
            ? (s.active
              ? '<span class="ml-1.5 shrink-0 text-[10px] text-emerald-300" title="Visível para agentes">👁️</span>'
              : `<span class="ml-1.5 shrink-0 inline-flex items-center text-amber-300" title="Oculta para agentes">${getEyeOffIconSvg('w-3.5 h-3.5')}</span>`)
            : '';
          return `
            <button type="button" data-sched-key="${esc(entry.key)}"
              class="esp-sched-pill max-w-full min-w-0 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold border transition flex items-center ${
                act
                  ? 'bg-sky-600/25 border-sky-400/70 text-white'
                  : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
              }">
              ${dateTag}<span class="min-w-0 flex-1 truncate sm:max-w-[230px]">${esc(s.title)}</span>${badge}
            </button>`;
        }).join('')
      : '<span class="text-xs text-slate-500 italic">Nenhuma escala a cumprir neste setor.</span>';

    schedulesBarEl.innerHTML = `
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 w-full">
        <div class="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0 flex-1 w-full">
          <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1 shrink-0">Escalas:</span>
          ${pillsHtml}
        </div>
        ${createBtnHtml}
      </div>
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
                        class="esp-toggle-row inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold border transition whitespace-nowrap ${
                          isHidden
                            ? 'bg-sky-600/25 hover:bg-sky-600 border-sky-500/50 text-sky-200 hover:text-white'
                            : 'bg-amber-600/20 hover:bg-amber-600 border-amber-500/45 text-amber-200 hover:text-white'
                        }">
                        ${isHidden ? '👁️ Mostrar' : `${getEyeOffIconSvg('w-3 h-3')}<span>Ocultar</span>`}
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
    const editSector = state.draftSector || getSelectedEntry()?.sectorKey;
    if (!state.editMode || !editSector || !canManageSector(editSector) || !state.draft) {
      editorBox.classList.add('hidden');
      return;
    }

    const d = state.draft;
    const hasTwo = DOC_SECTORS[editSector].hasTwoTables;

    editorBox.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <span class="text-xs font-extrabold uppercase text-amber-300">✏️ Editando Documento Oficial — ${esc(DOC_SECTORS[editSector].label)}</span>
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
    const todayISO = getTodayLocalISO();
    const historyMode = isHistoryTab();
    const selectedEntry = getSelectedEntry(todayISO);
    const cur = selectedEntry?.schedule || null;
    const curSectorKey = selectedEntry?.sectorKey || (!historyMode ? state.activeTab : null);
    const cfg = curSectorKey ? DOC_SECTORS[curSectorKey] : null;
    const canManageSelected = Boolean(curSectorKey && canManageSector(curSectorKey));
    const isVisibleToAgents = Boolean(cur?.active);

    const tabCounts = {
      relacionamento: getUpcomingEntries('relacionamento', todayISO).length,
      sucesso_cliente: getUpcomingEntries('sucesso_cliente', todayISO).length,
      [HISTORY_TAB_KEY]: getHistoryEntries('all', todayISO).length
    };

    sectorTabsEl.querySelectorAll('.esp-sector-btn').forEach(btn => {
      const tabKey = btn.dataset.sector;
      const act = tabKey === state.activeTab;
      const isHistBtn = tabKey === HISTORY_TAB_KEY;
      if (act) {
        btn.className = isHistBtn
          ? 'esp-sector-btn px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-600 text-white border border-amber-400/50 transition inline-flex items-center gap-1.5'
          : 'esp-sector-btn px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-600 text-white transition inline-flex items-center gap-1.5';
      } else {
        btn.className = isHistBtn
          ? 'esp-sector-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-950/35 text-amber-200 border border-amber-500/35 hover:bg-amber-900/40 transition inline-flex items-center gap-1.5'
          : 'esp-sector-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800 transition inline-flex items-center gap-1.5';
      }
      const cntEl = btn.querySelector(`[data-tab-count="${tabKey}"]`);
      if (cntEl) {
        const cnt = tabCounts[tabKey] || 0;
        cntEl.textContent = String(cnt);
        cntEl.classList.toggle('hidden', cnt === 0);
      }
    });

    renderSchedulesBar(todayISO);

    if (toggleVisBtn) {
      const shouldHide = !canManageSelected || !cur;
      toggleVisBtn.disabled = state.saving;
      if (isVisibleToAgents) {
        toggleVisBtn.innerHTML = state.saving
          ? 'Atualizando...'
          : `${getEyeOffIconSvg('w-3.5 h-3.5')}<span>Ocultar Escala</span>`;
        toggleVisBtn.className = `${shouldHide ? 'hidden ' : 'inline-flex items-center gap-1.5 '}px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-bold text-white transition disabled:opacity-50`;
      } else {
        toggleVisBtn.innerHTML = state.saving
          ? 'Atualizando...'
          : '<span>👁️</span><span>Mostrar Escala</span>';
        toggleVisBtn.className = `${shouldHide ? 'hidden ' : 'inline-flex items-center gap-1.5 '}px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white transition disabled:opacity-50`;
      }
    }

    if (editBtn) {
      editBtn.classList.toggle('hidden', !canManageSelected || !cur);
      editBtn.textContent = state.editMode ? 'Fechar Editor' : 'Editar Escala Especial';
    }

    if (delSchedBtn) {
      const totalInSector = curSectorKey ? getSectorSchedules(curSectorKey).length : 0;
      delSchedBtn.classList.toggle('hidden', !canManageSelected || !cur || totalInSector <= 1);
      delSchedBtn.disabled = state.saving;
    }

    if (printBtn) {
      printBtn.classList.toggle('hidden', !cur || (!isLeader && !isVisibleToAgents));
    }

    const linkedIsoDate = cur ? resolveSpecialScheduleDate(cur) : '';
    const linkedDateBadge = linkedIsoDate
      ? (historyMode
        ? `<span class="px-2 py-0.5 rounded bg-slate-800 border border-amber-500/45 text-amber-200 font-bold">Histórico • Realizada em ${esc(formatISODateBR(linkedIsoDate))}</span>`
        : `<span class="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 font-bold">★ Integrada em ${esc(formatISODateBR(linkedIsoDate))} na Escala Mensal</span>`)
      : '';
    const historySectorBadge = historyMode && cfg
      ? `<span class="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-200 font-bold">${esc(cfg.label)}</span>`
      : '';

    if (isLeader && cur) {
      const visBadge = isVisibleToAgents
        ? '<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-bold">👁️ Visível para agentes</span>'
        : `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-300 font-bold">${getEyeOffIconSvg('w-3.5 h-3.5')}<span>Oculta para agentes (somente liderança)</span></span>`;

      metaBarEl.innerHTML = `
        <div class="flex flex-wrap items-center gap-2">
          ${historySectorBadge}
          ${visBadge}
          ${linkedDateBadge}
          <span>Clique no nome do colaborador para ver o horário do dia especial.</span>
        </div>
        <span>${cur.updatedAt ? `Última atualização por <strong class="text-slate-200">${esc(cur.updatedBy || 'Liderança')}</strong> em ${esc(fmtDateTimeBR(cur.updatedAt) || '—')}` : 'Modelo padrão carregado'}</span>
      `;
    } else if (cur && cfg) {
      metaBarEl.innerHTML = `<div class="flex flex-wrap items-center gap-2"><span>${historyMode ? 'Histórico de Escalas' : 'Escala Especial'} — <strong>${esc(cfg.label)}</strong></span>${linkedDateBadge}<span class="text-slate-300">• Clique no seu nome para ver seu horário do dia especial.</span></div><span>${cur.updatedAt ? `Atualizada em ${esc(fmtDateTimeBR(cur.updatedAt) || '—')}` : ''}</span>`;
    } else if (historyMode) {
      metaBarEl.innerHTML = '<span><strong>Histórico de Escalas</strong> — Consulta de escalas especiais anteriores</span><span>Nenhuma escala encerrada</span>';
    } else {
      const activeCfg = DOC_SECTORS[state.activeTab];
      metaBarEl.innerHTML = `<span>Escala Especial — <strong>${esc(activeCfg?.label || '')}</strong></span><span>Somente escalas a cumprir são exibidas aqui</span>`;
    }

    if (!skipEditor) renderEditor();

    if (!cur || !cfg || (!isLeader && !isVisibleToAgents)) {
      if (historyMode) {
        docPreviewEl.innerHTML = `
          <div class="rounded-xl border border-slate-800 bg-slate-900/80 p-10 text-center space-y-2 max-w-xl mx-auto my-6">
            <div class="text-2xl">🗂️</div>
            <h3 class="text-sm font-extrabold text-white">Nenhuma escala no Histórico</h3>
            <p class="text-xs text-slate-400">
              Assim que a data de uma Escala Especial passar, ela será movida automaticamente para esta aba para consulta posterior.
            </p>
          </div>
        `;
        return;
      }

      const activeCfg = DOC_SECTORS[state.activeTab];
      const sectorHistoryCount = getHistoryEntries(state.activeTab, todayISO).length;
      docPreviewEl.innerHTML = `
        <div class="rounded-xl border border-slate-800 bg-slate-900/80 p-10 text-center space-y-3 max-w-xl mx-auto my-6">
          <div class="text-2xl">📅</div>
          <h3 class="text-sm font-extrabold text-white">Nenhuma Escala Especial a cumprir no momento</h3>
          <p class="text-xs text-slate-400">
            ${sectorHistoryCount > 0
              ? `As escalas especiais anteriores de <strong>${esc(activeCfg?.label || '')}</strong> foram movidas automaticamente para o <strong>Histórico de Escalas</strong>.`
              : `A Escala Especial do setor <strong>${esc(activeCfg?.label || '')}</strong> ainda não foi agendada ou está em preparação pela liderança.`}
          </p>
          ${sectorHistoryCount > 0 ? `
            <div class="pt-1">
              <button id="esp-go-history-btn" type="button"
                class="px-3.5 py-1.5 rounded-lg bg-amber-600/25 hover:bg-amber-600/40 border border-amber-400/50 text-xs font-bold text-amber-200 transition">
                Ver Histórico de Escalas (${sectorHistoryCount})
              </button>
            </div>` : ''}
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
    const histSecBtn = e.target.closest('.esp-hist-sec-btn');
    if (histSecBtn) {
      const nextFilter = histSecBtn.dataset.histSec || 'all';
      if (nextFilter === state.historySectorFilter) return;
      if (state.editMode && !window.confirm('Deseja trocar o filtro do histórico? Alterações não salvas no editor serão descartadas.')) {
        return;
      }
      state.historySectorFilter = nextFilter;
      state.selectedScheduleKey = '';
      state.editMode = false;
      state.draft = null;
      state.draftSector = null;
      render();
      return;
    }
    const pill = e.target.closest('.esp-sched-pill');
    if (!pill) return;
    const nextKey = pill.dataset.schedKey;
    if (!nextKey || nextKey === state.selectedScheduleKey) return;
    if (state.editMode && !window.confirm('Deseja trocar de escala? Alterações não salvas no editor serão descartadas.')) {
      return;
    }
    state.selectedScheduleKey = nextKey;
    state.editMode = false;
    state.draft = null;
    state.draftSector = null;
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
      state.draftSector = null;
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
    if (btn && btn.dataset.sector !== state.activeTab) {
      if (state.editMode && !window.confirm('Deseja trocar de aba? Alterações não salvas no editor serão descartadas.')) {
        return;
      }
      state.activeTab = btn.dataset.sector;
      state.selectedScheduleKey = '';
      state.editMode = false;
      state.draft = null;
      state.draftSector = null;
      feedbackEl.classList.add('hidden');
      render();
    }
  });

  toggleVisBtn?.addEventListener('click', () => toggleAgentVisibility());
  delSchedBtn?.addEventListener('click', () => deleteSelectedSchedule());
  printBtn.addEventListener('click', () => printOfficialPDF());

  editBtn?.addEventListener('click', () => {
    const entry = getSelectedEntry();
    if (!entry || !canManageSector(entry.sectorKey)) return;
    state.editMode = !state.editMode;
    state.draft = state.editMode ? clone(entry.schedule) : null;
    state.draftSector = state.editMode ? entry.sectorKey : null;
    render();
  });

  function closeAgentSpecialModal() {
    agentModalEl?.classList.add('hidden');
  }

  function openAgentSpecialModal(tblKey, visibleIdx) {
    const entry = getSelectedEntry();
    if (!entry) return;
    const cur = entry.schedule;
    if (!cur || (!isLeader && !cur.active)) return;
    const cfg = DOC_SECTORS[entry.sectorKey];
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
          <span class="px-2 py-0.5 rounded bg-amber-500/25 border border-amber-400/50 text-amber-200 text-[10px] font-extrabold">Escalado</span>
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
    if (e.target.closest('#esp-go-history-btn')) {
      const prevTab = state.activeTab;
      state.activeTab = HISTORY_TAB_KEY;
      state.historySectorFilter = DOC_SECTORS[prevTab] ? prevTab : 'all';
      state.selectedScheduleKey = '';
      state.editMode = false;
      state.draft = null;
      state.draftSector = null;
      render();
      return;
    }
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
    unsubs.forEach(fn => { try { fn(); } catch {} });
    unsubs = [];
    window.removeEventListener('mouseup', clearDraggableRows);
    window.removeEventListener('keydown', handleEscKey);
  };

  subscribeAllSectors();
}
