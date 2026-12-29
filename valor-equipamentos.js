export const TABLES = {
  santarem: {
    label: 'Santarém',
    updatedAt: '27/10/2022',
    regionNote: 'Valores de equipamentos referente a Santarém',
    fees: [
      { title: 'OS Faturada (Fora do Suporte)', value: 'R$ 50,00', notes: 'Sujeito a cobrança de material caso necessário.' },
      { title: 'Taxa de Mudança de Endereço', value: 'Confirmar', notes: 'Empresa fornece 100m de fibra. Sujeito a cobrança de excedente acima de 100m.' },
      { title: 'Taxa de Mudança de Cômodo', value: 'R$ 50,00', notes: 'Utilizado mesmo cabeamento da instalação. Caso necessário, é cobrado excedente de cabo.' },
      { title: 'Taxa de Excedente de Cabo', value: 'R$ 1,00 / m', notes: 'Cobrado R$ 1,00 por metro do cabo excedente.' }
    ],
    items: [
      { name: 'ONT GPON WIFI ZTE AC 1200 F670L', type: 'UN', cat: 'onu', buy: 'R$ 230,00', price: 'R$ 310,50', img: 'zte-f670l.png' },
      { name: 'ONU Huawei EG8145V5 v2', type: 'UN', cat: 'onu', buy: 'R$ 86,13', price: 'R$ 377,32', img: 'huawei-eg8145v5.png' },
      { name: 'ONT GPON WIFI ZTE F660 V7.1', type: 'UN', cat: 'onu', buy: 'R$ 140,00', price: 'R$ 189,00', img: 'zte-f660.png' },
      { name: 'ROTEADOR KLR 301 KEO', type: 'UN', cat: 'roteador', buy: 'R$ 55,00', price: 'R$ 74,25', img: 'klr-301-keo.png' },
      { name: 'ROTEADOR WIRELESS W5-1200G', type: 'UN', cat: 'roteador', buy: 'R$ 175,00', price: 'R$ 236,25', img: 'intelbras-w5-1200g.png' },
      { name: 'ROTEADOR MULTILASER RE160', type: 'UN', cat: 'roteador', buy: 'R$ 65,00', price: 'R$ 87,75', img: 'multilaser-re160.png' },
      { name: 'ONU GPON BRIDGE IGE MULTILASER', type: 'UN', cat: 'onu', buy: 'R$ 115,00', price: 'R$ 155,25', img: 'onu-bridge-multilaser.png' },
      { name: 'ROTEADOR PRO AC 1200 ZTE', type: 'UN', cat: 'roteador', buy: 'R$ 125,00', price: 'R$ 168,75', img: 'zte-pro-ac1200.png' },
      { name: 'ONU GPON BRIDGE ZTE', type: 'UN', cat: 'onu', buy: 'R$ 110,00', price: 'R$ 148,50', img: 'onu-bridge-zte.png' },
      { name: 'ONU - 110 PON 1 PORTA', type: 'UN', cat: 'onu', buy: 'R$ 165,15', price: 'R$ 255,00', img: 'onu-110-pon.png' },
      { name: 'ROTEADOR INTELBRAS RF301K', type: 'UN', cat: 'roteador', buy: 'R$ 60,50', price: 'R$ 81,68', img: 'intelbras-rf301k.png' },
      { name: 'ONU GEPON EB 01 V2 CIANET', type: 'UN', cat: 'onu', buy: 'R$ 90,00', price: 'R$ 121,50', img: 'cianet-eb01.png' },
      { name: 'CABO FIBRA ÓPTICA DROP 01FO BOBINA 2000m', type: 'M', cat: 'acessorio', buy: 'R$ 0,40', price: 'R$ 0,54', img: 'cabo-drop.png' },
      { name: 'ONU GPON ONT 100', type: 'UN', cat: 'onu', buy: 'R$ 85,00', price: 'R$ 114,75', img: 'onu-ont-100.png' },
      { name: 'ROTEADOR MAXPRINT 300 2A', type: 'UN', cat: 'roteador', buy: 'R$ 55,00', price: 'R$ 74,25', img: 'maxprint-300-2a.png' },
      { name: 'ROTEADOR WRN 240 Slim', type: 'UN', cat: 'roteador', buy: 'R$ 55,00', price: 'R$ 74,25', img: 'intelbras-wrn240.png' },
      { name: 'ONU GPON HIBRIDA 110B', type: 'UN', cat: 'onu', buy: 'R$ 95,00', price: 'R$ 128,25', img: 'intelbras-110b.png' },
      { name: 'RÁDIO WOM 5A MIMO', type: 'UN', cat: 'radio', buy: 'R$ 390,00', price: 'R$ 526,50', img: 'wom-5a-mimo.png' },
      { name: 'ROTEADOR WI-FI 6 DUAL AX 1500 RX 1500', type: 'UN', cat: 'roteador', buy: 'R$ 175,00', price: 'R$ 236,25', img: 'roteador-ax1500.png' },
      { name: 'ONU ZTE GPON WIFI6 AX3000-F6600', type: 'UN', cat: 'onu', buy: 'R$ 300,00', price: 'R$ 400,00', img: 'zte-f6600.png' },
      { name: 'ROTEADOR INTELBRAS W5-1200F', type: 'UN', cat: 'roteador', buy: 'R$ 125,76', price: 'R$ 170,00', img: 'intelbras-w5-1200f.png' }
    ]
  },

  manaus: {
    label: 'Manaus',
    updatedAt: '27/10/2022',
    regionNote: 'Valores de equipamentos referente a Manaus',
    fees: [
      { title: 'OS Faturada (Fora do Suporte)', value: 'R$ 50,00', notes: 'Sujeito a cobrança de material caso necessário.' },
      { title: 'Taxa de Mudança de Endereço', value: 'R$ 50,00', notes: 'Empresa fornece 100m de fibra. Sujeito a cobrança de excedente acima de 100m.' },
      { title: 'Taxa de Mudança de Cômodo', value: 'R$ 50,00', notes: 'Utilizado mesmo cabeamento da instalação. Caso necessário, é cobrado excedente de cabo.' },
      { title: 'Taxa de Excedente de Cabo', value: 'R$ 1,00 / m', notes: 'Cobrado R$ 1,00 por metro do cabo excedente.' }
    ],
    items: [
      { name: 'ROTEADOR WIRELESS 300MBPS IWR 3000N', type: 'UN', cat: 'roteador', price: 'R$ 80,00', img: 'intelbras-iwr3000n.png' },
      { name: 'ROTEADOR KLR 301 KEO', type: 'UN', cat: 'roteador', price: 'R$ 75,00', img: 'klr-301-keo.png' },
      { name: 'ROTEADOR INTELBRAS ACTION RF 1200', type: 'UN', cat: 'roteador', price: 'R$ 156,00', img: 'intelbras-rf1200.png' },
      { name: 'ROTEADOR INTELBRAS ACTION RG 1200', type: 'UN', cat: 'roteador', price: 'R$ 160,00', img: 'intelbras-rg1200.png' },
      { name: 'ROTEADOR AC 1200 RE018', type: 'UN', cat: 'roteador', price: 'R$ 115,00', img: 'multilaser-re018.png' },
      { name: 'ROTEADOR GRATEK GWR 1200', type: 'UN', cat: 'roteador', price: 'R$ 189,00', img: 'gratek-gwr1200.png' },
      { name: 'ROTEADOR INTELBRAS RF301K - KLR 300N', type: 'UN', cat: 'roteador', price: 'R$ 75,00', img: 'intelbras-rf301k.png' },
      { name: 'ROTEADOR INTELBRAS W5-1200F', type: 'UN', cat: 'roteador', price: 'R$ 170,00', img: 'intelbras-w5-1200f.png' },
      { name: 'ONU GPON WIFI ZTE F660', type: 'UN', cat: 'onu', price: 'R$ 258,00', img: 'zte-f660.png' },
      { name: 'ONT GPON WIFI ZTE AC 1200 F670L', type: 'UN', cat: 'onu', price: 'R$ 310,50', img: 'zte-f670l.png' },
      { name: 'ONU GPON BRIDGE IGE RE088 MULTILASER', type: 'UN', cat: 'onu', price: 'R$ 130,00', img: 'onu-bridge-multilaser.png' },
      { name: 'ONU GPON BRIDGE ZTE', type: 'UN', cat: 'onu', price: 'R$ 160,00', img: 'onu-bridge-zte.png' },
      { name: 'ONU GPON HÍBRIDA 110B INTELBRAS', type: 'UN', cat: 'onu', price: 'R$ 120,00', img: 'intelbras-110b.png' },
      { name: 'ONU GPON EB 01 V2 CIANET', type: 'UN', cat: 'onu', price: 'R$ 85,00', img: 'cianet-eb01.png' },
      { name: 'FONTE', type: 'UN', cat: 'acessorio', price: 'R$ 30,00', img: 'fonte.png' },
      { name: 'DROP POR METRO', type: 'UN', cat: 'acessorio', price: 'R$ 0,50', img: 'cabo-drop.png' },
      { name: 'RÁDIO WOM 5A MIMO', type: 'UN', cat: 'radio', price: 'R$ 200,00', img: 'wom-5a-mimo.png' },
      { name: 'RECUPE ROTEADOR MULTILASER RE172', type: 'UN', cat: 'roteador', price: 'R$ 100,00', img: 'multilaser-re172.png' },
      { name: 'ROTEADOR PRO AC 1200 ZTE', type: 'UN', cat: 'roteador', price: 'R$ 125,00', img: 'zte-pro-ac1200.png' },
      { name: 'ROTEADOR INTELBRAS ACTION GF 1200', type: 'UN', cat: 'roteador', price: 'R$ 197,00', img: 'intelbras-gf1200.png' },
      { name: 'ONU ZTE ZXHN F601', type: 'UN', cat: 'onu', price: 'R$ 160,00', img: 'zte-f601.png' },
      { name: 'ONU 110 PON 1 PORTA', type: 'UN', cat: 'onu', price: 'R$ 80,00', img: 'onu-110-pon.png' },
      { name: 'ROTEADOR MULTILASER RE160', type: 'UN', cat: 'roteador', price: 'R$ 35,00', img: 'multilaser-re160.png' },
      { name: 'ROTEADOR AC 1200 MESH ZTE', type: 'UN', cat: 'roteador', price: 'R$ 255,00', img: 'zte-mesh-ac1200.png' },
      { name: 'RECUPE ROTEADOR INTELBRAS IWR 1000N', type: 'UN', cat: 'roteador', price: 'R$ 40,00', img: 'intelbras-iwr1000n.png' },
      { name: 'ROTEADOR MAXPRINT MUR 150', type: 'UN', cat: 'roteador', price: 'R$ 35,00', img: 'maxprint-mur150.png' },
      { name: 'GPON ONT WIFI SM164242-GHDUHR-T21SUMEC', type: 'UN', cat: 'onu', price: 'R$ 310,00', img: 'sumec-t21.png' },
      { name: 'ONU ZTE GPON WIFI6 AX3000-F6600', type: 'UN', cat: 'onu', price: 'R$ 400,00', img: 'zte-f6600.png' },
      { name: 'ROTEADOR WI-FI 6 DUAL AX 1500 RX 1500', type: 'UN', cat: 'roteador', price: 'R$ 236,25', img: 'roteador-ax1500.png' },
      { name: 'ONU ONT HW NETWORK', type: 'UN', cat: 'onu', price: 'R$ 377,32', img: 'huawei-eg8145v5.png' }
    ]
  },

  pj: {
    label: 'Cliente PJ',
    updatedAt: '21/06/2023',
    regionNote: 'Valores de equipamentos PJ referente a Santarém',
    fees: [
      { title: 'OS Faturada (Fora do Suporte)', value: 'R$ 50,00', notes: 'Sujeito a cobrança de material caso necessário.' },
      { title: 'Taxa de Mudança de Endereço (PJ)', value: 'R$ 100,00', notes: 'Empresa fornece 100m de fibra. Sujeito a cobrança de excedente acima de 100m.' },
      { title: 'Taxa de Mudança de Cômodo', value: 'R$ 50,00', notes: 'Utilizado mesmo cabeamento da instalação. Caso necessário, é cobrado excedente de cabo.' },
      { title: 'Taxa de Excedente de Cabo', value: 'R$ 1,00 / m', notes: 'Cobrado R$ 1,00 por metro do cabo excedente.' }
    ],
    items: [
      { name: 'CORDÃO MONOFIB CONECT LC-UPC/SC-APC 2,5M', type: 'UN', cat: 'acessorio', price: 'R$ 22,00', img: 'cordao-monofib.png' },
      { name: 'GBIC SFP B3424L R20D 1.25G BIDI SFP Tx1310nm/Rx1490nm 20km SMF LC DDM', type: 'UN', cat: 'pj', price: 'R$ 198,95', img: 'gbic-b3424l.png' },
      { name: 'GBIC SFP-B4324L-R20D 1.25G BIDI SFP Tx1490nm/Rx1310nm 20km SMF LC DDM', type: 'UN', cat: 'pj', price: 'R$ 198,95', img: 'gbic-b4324l.png' },
      { name: 'SWITCH DM2100-EDD - EDD 8 em 1', type: 'UN', cat: 'pj', price: 'R$ 799,21', img: 'switch-dm2100.png' }
    ]
  }
};

const CAT_LABELS = {
  todas: 'Todas as categorias',
  roteador: 'Roteadores',
  onu: 'ONU / ONT',
  radio: 'Rádio',
  acessorio: 'Cabos e Fontes',
  pj: 'Corporativo (PJ)'
};

import {
  doc,
  onSnapshot,
  setDoc
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { esc, norm, showPortalToast } from './shared/utils.js';
import { logLeaderAction } from './shared/audit-log.js';

const VE_DOC_COLLECTION = 'pops';
const VE_DOC_ID = 'valor_equipamentos';

// Mapeia imagens de equipamentos para as fotos existentes em img/roteadores/ (evita requisições 404)
const EXISTING_PHOTOS = {
  'huawei-eg8145v5.png': './img/roteadores/dev-01.png',
  'sumec-t21.png': './img/roteadores/dev-02.png',
  'zte-f670l.png': './img/roteadores/dev-03.png',
  'zte-f660.png': './img/roteadores/dev-04.png',
  'onu-bridge-zte.png': './img/roteadores/dev-06.png',
  'zte-f601.png': './img/roteadores/dev-06.png',
  'intelbras-110b.png': './img/roteadores/dev-07.png',
  'intelbras-rf301k.png': './img/roteadores/dev-08.png',
  'zte-mesh-ac1200.png': './img/roteadores/dev-09.png',
  'intelbras-gf1200.png': './img/roteadores/dev-10.png',
  'klr-301-keo.png': './img/roteadores/dev-11.png',
  'zte-pro-ac1200.png': './img/roteadores/dev-12.png',
  'roteador-ax1500.png': './img/roteadores/dev-13.png',
  'intelbras-w5-1200f.png': './img/roteadores/dev-14.png',
  'intelbras-rf1200.png': './img/roteadores/dev-15.png',
  'intelbras-rg1200.png': './img/roteadores/dev-16.png',
  'onu-bridge-multilaser.png': './img/roteadores/dev-17.png',
  'zte-f6600.png': './img/roteadores/dev-20.png',
  'cianet-eb01.png': './img/roteadores/dev-21.png',
  'intelbras-w5-1200g.png': './img/roteadores/dev-23.png'
};

function cloneTables(src) {
  const out = {};
  Object.keys(TABLES).forEach(k => {
    const base = TABLES[k];
    const incoming = src && src[k] ? src[k] : base;
    out[k] = {
      label: String(incoming.label || base.label),
      updatedAt: String(incoming.updatedAt || base.updatedAt),
      regionNote: String(incoming.regionNote || base.regionNote),
      fees: Array.isArray(incoming.fees) ? incoming.fees.map(f => ({
        title: String(f?.title || '').trim(),
        value: String(f?.value || '').trim(),
        notes: String(f?.notes || '').trim()
      })).filter(f => f.title) : base.fees.map(f => ({ ...f })),
      items: Array.isArray(incoming.items) ? incoming.items.map(it => ({
        name: String(it?.name || '').trim(),
        type: String(it?.type || 'UN').trim() || 'UN',
        cat: String(it?.cat || 'roteador').trim() || 'roteador',
        buy: String(it?.buy || '').trim(),
        price: String(it?.price || '').trim(),
        img: String(it?.img || '').trim()
      })).filter(it => it.name) : base.items.map(it => ({ ...it }))
    };
  });
  return out;
}

function resolvePhotoUrl(rawImg) {
  const s = String(rawImg || '').trim();
  if (!s) return '';
  if (EXISTING_PHOTOS[s]) return EXISTING_PHOTOS[s];
  if (/^https:\/\//i.test(s)) {
    const m = s.match(/drive\.google\.com\/file\/d\/([^/]+)/i) || s.match(/[?&]id=([^&]+)/i);
    if (m && s.includes('drive.google.com')) return `https://drive.google.com/thumbnail?id=${m[1]}&sz=w600`;
    return s;
  }
  return '';
}

function todayBR() {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

let activeStopper = null;

export function stopValorEquipamentos() {
  if (typeof activeStopper === 'function') {
    activeStopper();
    activeStopper = null;
  }
}

function getFallbackSVG(cat) {
  if (cat === 'roteador') {
    return `<svg class="w-7 h-7 text-sky-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="14" width="20" height="6" rx="2"/><path d="M6 14V7"/><path d="M18 14V7"/><circle cx="6" cy="17" r="1"/><circle cx="10" cy="17" r="1"/></svg>`;
  }
  if (cat === 'onu') {
    return `<svg class="w-7 h-7 text-emerald-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="11" width="18" height="8" rx="2"/><path d="M7 11V5"/><path d="M17 11V5"/><path d="M7 15h.01M11 15h.01M15 15h.01"/></svg>`;
  }
  if (cat === 'radio') {
    return `<svg class="w-7 h-7 text-amber-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/><path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/><path d="M19.1 4.9C23 8.8 23 15.2 19.1 19.1"/></svg>`;
  }
  if (cat === 'pj') {
    return `<svg class="w-7 h-7 text-purple-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h2M10 10h2M14 10h2M6 14h12"/></svg>`;
  }
  return `<svg class="w-7 h-7 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 2v6"/><path d="M9 8h6v5a3 3 0 0 1-6 0V8z"/><path d="M12 16v6"/></svg>`;
}

export function initValorEquipamentos({ db = null, container, isLeader = false, userUid = '', userName = '', userEmail = '', userRole = '' }) {
  stopValorEquipamentos();
  if (!container) return;

  const actor = { uid: userUid, name: userName || userEmail || 'Liderança', email: userEmail, role: userRole };
  const state = {
    tab: 'santarem',
    search: '',
    cat: 'todas',
    tables: cloneTables(TABLES),
    pendingDelFeeIdx: -1,
    pendingDelItemIdx: -1,
    busy: false
  };
  let disposed = false;
  let unsub = null;

  container.innerHTML = `
    <div class="space-y-4 w-full max-w-full">
      <!-- Cabeçalho -->
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
        <div class="flex flex-wrap items-end justify-between gap-3 border-b border-slate-800">
          <div class="pb-2.5">
            <h2 class="text-base sm:text-lg font-extrabold text-white">Valor dos Equipamentos e Taxas</h2>
            <p id="ve-subtitle" class="text-[11px] text-slate-400"></p>
          </div>
          <div id="ve-tabs" class="flex items-center gap-1 overflow-x-auto overflow-y-hidden whitespace-nowrap amz-no-scrollbar max-w-full">
            ${Object.entries(TABLES).map(([key, cfg]) => `
              <button type="button" data-ve-tab="${key}" class="ve-tab-btn px-3 py-2 text-xs transition shrink-0">
                ${esc(cfg.label)}
              </button>
            `).join('')}
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2 text-xs">
          <input id="ve-search" type="text" placeholder="Buscar modelo ou equipamento..."
            class="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500" />
          <select id="ve-cat" class="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200">
            ${Object.entries(CAT_LABELS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}
          </select>
          ${isLeader ? `
            <button id="ve-add-fee-btn" type="button" class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-sky-200 transition">
              + Nova Taxa
            </button>
            <button id="ve-add-item-btn" type="button" class="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white transition">
              + Novo Equipamento
            </button>
          ` : ''}
        </div>
      </div>

      <!-- Cards de Taxas de Serviço -->
      <div id="ve-fees" class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3"></div>

      <!-- Tabela de Equipamentos -->
      <div class="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden shadow-xl">
        <div class="px-4 py-2.5 bg-slate-800/80 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span id="ve-count" class="font-bold text-slate-200">0 equipamentos</span>
          <span class="text-[11px] text-slate-400">Taxa de quebra ou perda de equipamento</span>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs">
            <thead>
              <tr class="bg-slate-950/70 text-[10px] uppercase text-slate-400 border-b border-slate-800">
                <th class="py-2.5 px-3 w-20 text-center">Foto</th>
                <th class="py-2.5 px-3">Equipamento</th>
                <th class="py-2.5 px-3 w-16 text-center">Tipo</th>
                ${isLeader ? '<th class="py-2.5 px-3 w-32 text-right">Valor Compra</th>' : ''}
                <th class="py-2.5 px-3 w-36 text-right">Valor Cobrança</th>
                ${isLeader ? '<th class="py-2.5 px-3 w-32 text-right">Ações</th>' : ''}
              </tr>
            </thead>
            <tbody id="ve-tbody" class="divide-y divide-slate-800/70"></tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- Modal de Zoom da Foto -->
    <div id="ve-img-modal" class="hidden fixed inset-0 bg-slate-950/85 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div class="bg-slate-900 border border-slate-700 rounded-xl max-w-md w-full overflow-hidden shadow-2xl">
        <div class="px-4 py-2.5 bg-slate-800 border-b border-slate-700 flex items-center justify-between">
          <span id="ve-modal-title" class="text-xs font-bold text-white truncate"></span>
          <button id="ve-modal-close" type="button" title="Fechar (ESC)" class="text-slate-400 hover:text-white font-bold">✕</button>
        </div>
        <div class="p-4 bg-white flex items-center justify-center">
          <img id="ve-modal-img" alt="" class="max-h-72 object-contain" />
        </div>
      </div>
    </div>

    ${isLeader ? `
      <!-- Modal Adicionar / Editar Taxa -->
      <div id="ve-fee-modal" class="hidden fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4">
        <div class="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden">
          <div class="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-950/60">
            <h4 id="ve-fee-modal-title" class="text-sm font-extrabold text-white">Nova Taxa</h4>
            <button id="ve-fee-modal-close" type="button" class="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold">✕</button>
          </div>
          <form id="ve-fee-form" class="p-4 space-y-3 text-xs">
            <input type="hidden" id="ve-fee-idx" value="" />
            <div>
              <label for="ve-fee-title" class="block text-[11px] font-bold uppercase text-slate-300 mb-1">Nome da Taxa *</label>
              <input id="ve-fee-title" type="text" required placeholder="Ex.: Taxa de Mudança de Endereço"
                class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-500" />
            </div>
            <div>
              <label for="ve-fee-value" class="block text-[11px] font-bold uppercase text-slate-300 mb-1">Valor *</label>
              <input id="ve-fee-value" type="text" required placeholder="Ex.: R$ 50,00 ou Confirmar"
                class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-emerald-300 font-mono focus:outline-none focus:border-sky-500" />
            </div>
            <div>
              <label for="ve-fee-notes" class="block text-[11px] font-bold uppercase text-slate-300 mb-1">Observações / Regra</label>
              <textarea id="ve-fee-notes" rows="3" placeholder="Ex.: Empresa fornece 100m de fibra..."
                class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-500"></textarea>
            </div>
            <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button id="ve-fee-cancel" type="button" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold">Cancelar</button>
              <button id="ve-fee-save" type="submit" class="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold">Salvar</button>
            </div>
          </form>
        </div>
      </div>

      <!-- Modal Adicionar / Editar Equipamento -->
      <div id="ve-item-modal" class="hidden fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4">
        <div class="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden">
          <div class="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-950/60">
            <h4 id="ve-item-modal-title" class="text-sm font-extrabold text-white">Novo Equipamento</h4>
            <button id="ve-item-modal-close" type="button" class="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold">✕</button>
          </div>
          <form id="ve-item-form" class="p-4 space-y-3 text-xs">
            <input type="hidden" id="ve-item-idx" value="" />
            <div>
              <label for="ve-item-name" class="block text-[11px] font-bold uppercase text-slate-300 mb-1">Nome / Modelo do Equipamento *</label>
              <input id="ve-item-name" type="text" required placeholder="Ex.: ONU ZTE GPON WIFI6 AX3000-F6600"
                class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-500" />
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label for="ve-item-cat" class="block text-[11px] font-bold uppercase text-slate-300 mb-1">Categoria *</label>
                <select id="ve-item-cat" class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-500">
                  <option value="roteador">Roteadores</option>
                  <option value="onu">ONU / ONT</option>
                  <option value="radio">Rádio</option>
                  <option value="acessorio">Cabos e Fontes</option>
                  <option value="pj">Corporativo (PJ)</option>
                </select>
              </div>
              <div>
                <label for="ve-item-type" class="block text-[11px] font-bold uppercase text-slate-300 mb-1">Unidade</label>
                <input id="ve-item-type" type="text" value="UN" placeholder="UN ou M"
                  class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-500" />
              </div>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label for="ve-item-buy" class="block text-[11px] font-bold uppercase text-slate-300 mb-1">Valor Compra (opcional)</label>
                <input id="ve-item-buy" type="text" placeholder="Ex.: R$ 175,00"
                  class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 font-mono focus:outline-none focus:border-sky-500" />
              </div>
              <div>
                <label for="ve-item-price" class="block text-[11px] font-bold uppercase text-slate-300 mb-1">Valor Cobrança *</label>
                <input id="ve-item-price" type="text" required placeholder="Ex.: R$ 236,25"
                  class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-emerald-300 font-mono focus:outline-none focus:border-sky-500" />
              </div>
            </div>
            <div>
              <label for="ve-item-img" class="block text-[11px] font-bold uppercase text-slate-300 mb-1">Foto (URL HTTPS ou arquivo do catálogo — opcional)</label>
              <input id="ve-item-img" type="text" list="ve-img-catalog" placeholder="https://... ou zte-f6600.png"
                class="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 focus:outline-none focus:border-sky-500" />
              <datalist id="ve-img-catalog">
                ${Object.keys(EXISTING_PHOTOS).map(k => `<option value="${esc(k)}"></option>`).join('')}
              </datalist>
            </div>
            <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button id="ve-item-cancel" type="button" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold">Cancelar</button>
              <button id="ve-item-save" type="submit" class="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold">Salvar</button>
            </div>
          </form>
        </div>
      </div>
    ` : ''}
  `;

  const subtitleEl = container.querySelector('#ve-subtitle');
  const tabsEl = container.querySelector('#ve-tabs');
  const searchEl = container.querySelector('#ve-search');
  const catEl = container.querySelector('#ve-cat');
  const feesEl = container.querySelector('#ve-fees');
  const countEl = container.querySelector('#ve-count');
  const tbodyEl = container.querySelector('#ve-tbody');
  const modalEl = container.querySelector('#ve-img-modal');
  const modalTitleEl = container.querySelector('#ve-modal-title');
  const modalImgEl = container.querySelector('#ve-modal-img');
  const feeModalEl = container.querySelector('#ve-fee-modal');
  const feeModalTitleEl = container.querySelector('#ve-fee-modal-title');
  const feeFormEl = container.querySelector('#ve-fee-form');
  const feeIdxEl = container.querySelector('#ve-fee-idx');
  const feeTitleEl = container.querySelector('#ve-fee-title');
  const feeValueEl = container.querySelector('#ve-fee-value');
  const feeNotesEl = container.querySelector('#ve-fee-notes');
  const feeSaveBtn = container.querySelector('#ve-fee-save');
  const itemModalEl = container.querySelector('#ve-item-modal');
  const itemModalTitleEl = container.querySelector('#ve-item-modal-title');
  const itemFormEl = container.querySelector('#ve-item-form');
  const itemIdxEl = container.querySelector('#ve-item-idx');
  const itemNameEl = container.querySelector('#ve-item-name');
  const itemCatEl = container.querySelector('#ve-item-cat');
  const itemTypeEl = container.querySelector('#ve-item-type');
  const itemBuyEl = container.querySelector('#ve-item-buy');
  const itemPriceEl = container.querySelector('#ve-item-price');
  const itemImgEl = container.querySelector('#ve-item-img');
  const itemSaveBtn = container.querySelector('#ve-item-save');

  const closeModal = () => {
    modalEl.classList.add('hidden');
    modalImgEl.removeAttribute('src');
  };

  async function persistTables(nextTables, auditSummary, action = 'update') {
    const clean = cloneTables(nextTables);
    Object.keys(clean).forEach(k => { TABLES[k] = clean[k]; });
    state.tables = clean;
    if (!db) {
      render();
      return;
    }
    await setDoc(doc(db, VE_DOC_COLLECTION, VE_DOC_ID), {
      tables: clean,
      updatedAt: new Date().toISOString(),
      updatedBy: actor.name,
      updatedByEmail: actor.email
    });
    logLeaderAction({
      db,
      module: 'valor_equipamentos',
      action,
      summary: auditSummary,
      target: clean[state.tab]?.label || state.tab,
      actor
    });
  }

  function render() {
    const cfg = state.tables[state.tab];
    subtitleEl.textContent = `${cfg.regionNote} • Atualizado em ${cfg.updatedAt}`;

    tabsEl.querySelectorAll('.ve-tab-btn').forEach(btn => {
      const act = btn.dataset.veTab === state.tab;
      btn.className = act
        ? 've-tab-btn px-3 py-2 text-xs transition border-b-2 border-sky-400 text-white font-semibold shrink-0'
        : 've-tab-btn px-3 py-2 text-xs transition border-b-2 border-transparent text-slate-400 hover:text-slate-200 font-medium shrink-0';
    });

    feesEl.innerHTML = cfg.fees.map((f, idx) => {
      const confirming = state.pendingDelFeeIdx === idx;
      return `
        <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5 flex flex-col justify-between gap-2">
          <div class="space-y-1">
            <div class="text-[11px] font-bold text-sky-300 uppercase">${esc(f.title)}</div>
            <div class="text-lg font-extrabold ${f.value === 'Confirmar' ? 'text-amber-300' : 'text-emerald-300'}">${esc(f.value)}</div>
            <p class="text-[11px] text-slate-400 leading-snug">${esc(f.notes)}</p>
          </div>
          ${isLeader ? `
            <div class="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-800/80">
              ${confirming ? `
                <span class="text-[10px] text-rose-300 font-bold">Excluir?</span>
                <button type="button" data-ve-fee-confirm-del="${idx}" class="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-[10px] font-bold text-white">Sim</button>
                <button type="button" data-ve-fee-cancel-del="1" class="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-slate-300">Não</button>
              ` : `
                <button type="button" data-ve-fee-edit="${idx}" class="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] font-semibold text-slate-200 transition">Editar</button>
                <button type="button" data-ve-fee-ask-del="${idx}" class="px-2 py-0.5 rounded bg-rose-950/60 hover:bg-rose-900/70 border border-rose-800/60 text-[10px] font-semibold text-rose-200 transition">Excluir</button>
              `}
            </div>
          ` : ''}
        </div>
      `;
    }).join('');

    const qTokens = norm(state.search).split(/\s+/).filter(Boolean);
    const indexedItems = cfg.items.map((it, idx) => ({ it, idx }));
    const filtered = indexedItems.filter(({ it }) => {
      if (state.cat !== 'todas' && it.cat !== state.cat) return false;
      if (!qTokens.length) return true;
      const hay = norm(`${it.name} ${it.price} ${it.buy || ''} ${CAT_LABELS[it.cat] || ''}`);
      return qTokens.every(tok => hay.includes(tok));
    });

    countEl.textContent = `${filtered.length} equipamento(s)`;

    tbodyEl.innerHTML = filtered.length ? filtered.map(({ it, idx }) => {
      const imgPath = resolvePhotoUrl(it.img);
      const thumbHtml = imgPath
        ? `<img src="${esc(imgPath)}" alt="${esc(it.name)}" data-zoom-title="${esc(it.name)}" loading="lazy"
             class="ve-photo w-full h-full object-contain bg-white p-0.5 cursor-zoom-in" />`
        : `<div class="w-full h-full flex items-center justify-center">${getFallbackSVG(it.cat)}</div>`;
      const confirming = state.pendingDelItemIdx === idx;

      return `
        <tr class="hover:bg-slate-800/40 transition">
          <td class="py-2 px-3 text-center">
            <div class="ve-thumb w-14 h-12 mx-auto rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center overflow-hidden relative">
              ${thumbHtml}
            </div>
          </td>
          <td class="py-2.5 px-3">
            <div class="font-semibold text-slate-100">${esc(it.name)}</div>
            <div class="text-[10px] text-slate-400">${esc(CAT_LABELS[it.cat] || '')}</div>
          </td>
          <td class="py-2.5 px-3 text-center">
            <span class="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-300">${esc(it.type)}</span>
          </td>
          ${isLeader ? `<td class="py-2.5 px-3 text-right font-mono text-slate-400">${esc(it.buy || '—')}</td>` : ''}
          <td class="py-2.5 px-3 text-right font-mono font-extrabold text-emerald-300 text-sm">${esc(it.price)}</td>
          ${isLeader ? `
            <td class="py-2.5 px-3 text-right whitespace-nowrap">
              ${confirming ? `
                <div class="inline-flex items-center gap-1">
                  <span class="text-[10px] text-rose-300 font-bold">Excluir?</span>
                  <button type="button" data-ve-item-confirm-del="${idx}" class="px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-[10px] font-bold text-white">Sim</button>
                  <button type="button" data-ve-item-cancel-del="1" class="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-slate-300">Não</button>
                </div>
              ` : `
                <div class="inline-flex items-center gap-1.5">
                  <button type="button" data-ve-item-edit="${idx}" class="px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-slate-200 transition">Editar</button>
                  <button type="button" data-ve-item-ask-del="${idx}" class="px-2 py-1 rounded-md bg-rose-950/60 hover:bg-rose-900/70 border border-rose-800/60 text-[11px] font-semibold text-rose-200 transition">Excluir</button>
                </div>
              `}
            </td>
          ` : ''}
        </tr>`;
    }).join('') : `
      <tr><td colspan="${isLeader ? 6 : 4}" class="py-6 text-center text-slate-500">Nenhum equipamento encontrado para este filtro.</td></tr>
    `;
  }

  tabsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.ve-tab-btn');
    if (btn && btn.dataset.veTab !== state.tab) {
      state.tab = btn.dataset.veTab;
      state.pendingDelFeeIdx = -1;
      state.pendingDelItemIdx = -1;
      render();
    }
  });

  searchEl.addEventListener('input', (e) => { state.search = e.target.value; render(); });
  catEl.addEventListener('change', (e) => { state.cat = e.target.value; render(); });

  tbodyEl.addEventListener('click', async (e) => {
    const img = e.target.closest('.ve-photo');
    if (img) {
      modalTitleEl.textContent = img.dataset.zoomTitle || '';
      modalImgEl.src = img.src;
      modalEl.classList.remove('hidden');
      return;
    }
    if (!isLeader) return;

    const editBtn = e.target.closest('[data-ve-item-edit]');
    if (editBtn) {
      const idx = Number(editBtn.dataset.veItemEdit);
      const it = state.tables[state.tab]?.items?.[idx];
      if (!it || !itemModalEl) return;
      itemModalTitleEl.textContent = `Editar Equipamento (${state.tables[state.tab].label})`;
      itemIdxEl.value = String(idx);
      itemNameEl.value = it.name;
      itemCatEl.value = it.cat || 'roteador';
      itemTypeEl.value = it.type || 'UN';
      itemBuyEl.value = it.buy || '';
      itemPriceEl.value = it.price || '';
      itemImgEl.value = it.img || '';
      itemModalEl.classList.remove('hidden');
      itemNameEl.focus();
      return;
    }
    const askDelBtn = e.target.closest('[data-ve-item-ask-del]');
    if (askDelBtn) {
      state.pendingDelItemIdx = Number(askDelBtn.dataset.veItemAskDel);
      render();
      return;
    }
    if (e.target.closest('[data-ve-item-cancel-del]')) {
      state.pendingDelItemIdx = -1;
      render();
      return;
    }
    const confirmDelBtn = e.target.closest('[data-ve-item-confirm-del]');
    if (confirmDelBtn && !state.busy) {
      const idx = Number(confirmDelBtn.dataset.veItemConfirmDel);
      const next = cloneTables(state.tables);
      const removed = next[state.tab].items[idx];
      next[state.tab].items.splice(idx, 1);
      next[state.tab].updatedAt = todayBR();
      state.busy = true;
      try {
        await persistTables(next, `Excluiu equipamento "${removed?.name || ''}" (${next[state.tab].label})`, 'delete_item');
        if (disposed) return;
        state.pendingDelItemIdx = -1;
        render();
        showPortalToast('Equipamento excluído.', 'info');
      } catch (err) {
        if (!disposed) showPortalToast(`Erro ao excluir: ${err.message}`, 'error');
      } finally {
        state.busy = false;
      }
    }
  });

  if (isLeader) {
    const openNewFee = () => {
      feeModalTitleEl.textContent = `Nova Taxa (${state.tables[state.tab].label})`;
      feeIdxEl.value = '';
      feeTitleEl.value = '';
      feeValueEl.value = '';
      feeNotesEl.value = '';
      feeModalEl.classList.remove('hidden');
      feeTitleEl.focus();
    };
    const openNewItem = () => {
      itemModalTitleEl.textContent = `Novo Equipamento (${state.tables[state.tab].label})`;
      itemIdxEl.value = '';
      itemNameEl.value = '';
      itemCatEl.value = state.tab === 'pj' ? 'pj' : 'roteador';
      itemTypeEl.value = 'UN';
      itemBuyEl.value = '';
      itemPriceEl.value = '';
      itemImgEl.value = '';
      itemModalEl.classList.remove('hidden');
      itemNameEl.focus();
    };

    container.querySelector('#ve-add-fee-btn')?.addEventListener('click', openNewFee);
    container.querySelector('#ve-add-item-btn')?.addEventListener('click', openNewItem);
    container.querySelector('#ve-fee-modal-close')?.addEventListener('click', () => feeModalEl.classList.add('hidden'));
    container.querySelector('#ve-fee-cancel')?.addEventListener('click', () => feeModalEl.classList.add('hidden'));
    feeModalEl?.addEventListener('click', (e) => { if (e.target === feeModalEl) feeModalEl.classList.add('hidden'); });
    container.querySelector('#ve-item-modal-close')?.addEventListener('click', () => itemModalEl.classList.add('hidden'));
    container.querySelector('#ve-item-cancel')?.addEventListener('click', () => itemModalEl.classList.add('hidden'));
    itemModalEl?.addEventListener('click', (e) => { if (e.target === itemModalEl) itemModalEl.classList.add('hidden'); });

    feesEl.addEventListener('click', async (e) => {
      const editBtn = e.target.closest('[data-ve-fee-edit]');
      if (editBtn) {
        const idx = Number(editBtn.dataset.veFeeEdit);
        const f = state.tables[state.tab]?.fees?.[idx];
        if (!f) return;
        feeModalTitleEl.textContent = `Editar Taxa (${state.tables[state.tab].label})`;
        feeIdxEl.value = String(idx);
        feeTitleEl.value = f.title;
        feeValueEl.value = f.value;
        feeNotesEl.value = f.notes;
        feeModalEl.classList.remove('hidden');
        feeTitleEl.focus();
        return;
      }
      const askDelBtn = e.target.closest('[data-ve-fee-ask-del]');
      if (askDelBtn) {
        state.pendingDelFeeIdx = Number(askDelBtn.dataset.veFeeAskDel);
        render();
        return;
      }
      if (e.target.closest('[data-ve-fee-cancel-del]')) {
        state.pendingDelFeeIdx = -1;
        render();
        return;
      }
      const confirmDelBtn = e.target.closest('[data-ve-fee-confirm-del]');
      if (confirmDelBtn && !state.busy) {
        const idx = Number(confirmDelBtn.dataset.veFeeConfirmDel);
        const next = cloneTables(state.tables);
        const removed = next[state.tab].fees[idx];
        next[state.tab].fees.splice(idx, 1);
        next[state.tab].updatedAt = todayBR();
        state.busy = true;
        try {
          await persistTables(next, `Excluiu taxa "${removed?.title || ''}" (${next[state.tab].label})`, 'delete_fee');
          if (disposed) return;
          state.pendingDelFeeIdx = -1;
          render();
          showPortalToast('Taxa excluída.', 'info');
        } catch (err) {
          if (!disposed) showPortalToast(`Erro ao excluir taxa: ${err.message}`, 'error');
        } finally {
          state.busy = false;
        }
      }
    });

    feeFormEl?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (state.busy) return;
      const title = feeTitleEl.value.trim();
      const value = feeValueEl.value.trim();
      const notes = feeNotesEl.value.trim();
      if (!title || !value) return;

      const idxStr = feeIdxEl.value.trim();
      const isEdit = idxStr !== '';
      const next = cloneTables(state.tables);
      if (isEdit) next[state.tab].fees[Number(idxStr)] = { title, value, notes };
      else next[state.tab].fees.push({ title, value, notes });
      next[state.tab].updatedAt = todayBR();

      state.busy = true;
      feeSaveBtn.disabled = true;
      feeSaveBtn.textContent = 'Salvando...';
      try {
        await persistTables(next, `${isEdit ? 'Editou' : 'Adicionou'} taxa "${title}" (${next[state.tab].label})`, isEdit ? 'edit_fee' : 'add_fee');
        if (disposed) return;
        feeModalEl.classList.add('hidden');
        render();
        showPortalToast(isEdit ? 'Taxa atualizada!' : 'Taxa adicionada!', 'success');
      } catch (err) {
        if (!disposed) showPortalToast(`Erro ao salvar taxa: ${err.message}`, 'error');
      } finally {
        state.busy = false;
        if (!disposed) {
          feeSaveBtn.disabled = false;
          feeSaveBtn.textContent = 'Salvar';
        }
      }
    });

    itemFormEl?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (state.busy) return;
      const name = itemNameEl.value.trim();
      const price = itemPriceEl.value.trim();
      if (!name || !price) return;
      const entry = {
        name,
        cat: itemCatEl.value || 'roteador',
        type: itemTypeEl.value.trim() || 'UN',
        buy: itemBuyEl.value.trim(),
        price,
        img: itemImgEl.value.trim()
      };
      const idxStr = itemIdxEl.value.trim();
      const isEdit = idxStr !== '';
      const next = cloneTables(state.tables);
      if (isEdit) next[state.tab].items[Number(idxStr)] = entry;
      else next[state.tab].items.push(entry);
      next[state.tab].updatedAt = todayBR();

      state.busy = true;
      itemSaveBtn.disabled = true;
      itemSaveBtn.textContent = 'Salvando...';
      try {
        await persistTables(next, `${isEdit ? 'Editou' : 'Adicionou'} equipamento "${name}" (${next[state.tab].label})`, isEdit ? 'edit_item' : 'add_item');
        if (disposed) return;
        itemModalEl.classList.add('hidden');
        render();
        showPortalToast(isEdit ? 'Equipamento atualizado!' : 'Equipamento adicionado!', 'success');
      } catch (err) {
        if (!disposed) showPortalToast(`Erro ao salvar equipamento: ${err.message}`, 'error');
      } finally {
        state.busy = false;
        if (!disposed) {
          itemSaveBtn.disabled = false;
          itemSaveBtn.textContent = 'Salvar';
        }
      }
    });
  }

  container.querySelector('#ve-modal-close')?.addEventListener('click', closeModal);
  modalEl.addEventListener('click', (e) => { if (e.target === modalEl) closeModal(); });

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      if (!modalEl.classList.contains('hidden')) closeModal();
      if (feeModalEl && !feeModalEl.classList.contains('hidden')) feeModalEl.classList.add('hidden');
      if (itemModalEl && !itemModalEl.classList.contains('hidden')) itemModalEl.classList.add('hidden');
    }
  };
  document.addEventListener('keydown', onKeyDown);

  if (db) {
    unsub = onSnapshot(doc(db, VE_DOC_COLLECTION, VE_DOC_ID), (snap) => {
      if (disposed) return;
      if (snap.exists() && snap.data()?.tables) {
        const synced = cloneTables(snap.data().tables);
        Object.keys(synced).forEach(k => { TABLES[k] = synced[k]; });
        state.tables = synced;
        render();
      }
    }, (err) => {
      console.warn('[ValorEquipamentos] Aviso Firestore:', err?.message || err);
    });
  }

  activeStopper = () => {
    disposed = true;
    document.removeEventListener('keydown', onKeyDown);
    if (typeof unsub === 'function') { unsub(); unsub = null; }
  };

  render();
}
