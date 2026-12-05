const BASE_PUB = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vR5Ao0V0RvT69fgbL_0GXG8p2hiDJLZVqOEdaeq0kPTAmK-eOXlciKu66Vwir8azGUILYyeXIhAm6TV';

// Cole aqui os links diretos das fotos (nome em minúsculas, sem acento).
// Exemplo: 'evely castro': 'https://i.imgur.com/seu-link.jpg',
const FOTOS_EQUIPE = {
  // 'evely castro': 'https://...',
  // 'antonio freitas': 'https://...',
  // 'matheus jovino': 'https://...',
};

const PANELS = [
  {
    id: 'teleoperadores',
    label: 'Gamificação Teleoperadores',
    gid: '1153310090',
    desc: 'Ranking, pontuação e indicadores IPC da equipe de Teleoperadores.'
  },
  {
    id: 'helpdesk',
    label: 'Gamificação Helpdesk',
    gid: '1676522043',
    desc: 'Ranking, pontuação e indicadores IPC da equipe de Helpdesk.'
  }
];

const esc = (str) => String(str ?? '').replace(/[&<>"']/g, m => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[m]));

const norm = (str) => String(str ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .trim();

function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && next === '\n') i++;
      row.push(field.trim());
      if (row.some(c => c !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field.trim());
    if (row.some(c => c !== '')) rows.push(row);
  }
  return rows;
}

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function parsePercent(val) {
  const clean = String(val || '').replace('%', '').replace(',', '.').trim();
  const num = parseFloat(clean);
  if (Number.isNaN(num)) return null;
  return Math.max(0, Math.min(100, num));
}

function resolvePhoto(fotoCsv, nome) {
  if (/^https?:\/\//i.test(String(fotoCsv || '').trim())) {
    return String(fotoCsv).trim();
  }
  const key = norm(nome);
  if (FOTOS_EQUIPE[key]) return FOTOS_EQUIPE[key];
  return '';
}

function renderAvatar(foto, nome, sizeClass = 'w-10 h-10 text-xs') {
  const initials = esc(getInitials(nome));
  const url = resolvePhoto(foto, nome);
  if (url) {
    return `
      <div class="${sizeClass} rounded-full overflow-hidden bg-slate-800 border border-slate-700 shrink-0 flex items-center justify-center font-bold text-blue-300">
        <img src="${esc(url)}" alt="${esc(nome)}" class="w-full h-full object-cover"
          onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" />
        <span style="display:none" class="w-full h-full items-center justify-center">${initials}</span>
      </div>`;
  }
  return `
    <div class="${sizeClass} rounded-full bg-gradient-to-br from-blue-600/30 to-slate-800 border border-blue-500/30 shrink-0 flex items-center justify-center font-bold text-blue-300">
      ${initials}
    </div>`;
}

const isNameHeader = (h) =>
  h.includes('nome') || h.includes('agente') || h.includes('analista') ||
  h.includes('colaborador') || h.includes('operador') || h.includes('atendente');

function extractRanking(rows) {
  let headerIdx = rows.findIndex(r => {
    const joined = r.map(norm);
    return joined.some(isNameHeader) &&
           joined.some(c => c.includes('ipc') || c.includes('pontua') || c.includes('ponto') || c.includes('posi') || c.includes('lig.') || c.includes('tma') || c.includes('nota') || c.includes('chat'));
  });
  if (headerIdx === -1) {
    headerIdx = rows.findIndex(r => r.map(norm).some(isNameHeader));
  }
  if (headerIdx === -1) return { items: [], ipcCols: [], hasPontos: false, debugRows: rows.slice(0, 15) };

  const headers = rows[headerIdx] || [];
  const normHeaders = headers.map(norm);

  const idxPos = normHeaders.findIndex(h => h.includes('posi') || h === '#' || h === 'rank' || h === 'pos');
  const idxFoto = normHeaders.findIndex(h => h.includes('foto') || h.includes('avatar') || h.includes('img'));
  const idxNome = normHeaders.findIndex(isNameHeader);
  const idxPontos = normHeaders.findIndex(h => h.includes('pontua') || h.includes('ponto') || h === 'pts');
  const idxPct = normHeaders.findIndex(h =>
    !h.includes('progresso') &&
    (h.includes('ipc final') || h.includes('porcent') || h === '%' || h === 'ipc')
  );

  const coreSet = new Set([idxPos, idxFoto, idxNome, idxPontos, idxPct].filter(i => i >= 0));
  const ipcCols = headers
    .map((label, idx) => ({ label: label.trim(), idx, normLabel: norm(label) }))
    .filter(c => c.label !== '' && !coreSet.has(c.idx) && !c.normLabel.includes('progresso'));

  const items = [];
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    const nome = idxNome >= 0 ? (r[idxNome] || '').trim() : '';
    const nomeNorm = norm(nome);
    if (!nome || nomeNorm === 'total' || nomeNorm === 'media' || nomeNorm.startsWith('trilha')) continue;

    items.push({
      pos: idxPos >= 0 && r[idxPos] ? r[idxPos].trim() : String(items.length + 1),
      foto: idxFoto >= 0 ? (r[idxFoto] || '').trim() : '',
      nome,
      pontos: idxPontos >= 0 ? (r[idxPontos] || '').trim() : '',
      pct: idxPct >= 0 ? (r[idxPct] || '').trim() : '',
      ipc: ipcCols.map(c => ({ label: c.label, value: (r[c.idx] || '—').trim() || '—' }))
    });
  }

  return { items, ipcCols, hasPontos: idxPontos >= 0, debugRows: rows.slice(0, 15) };
}

function renderPodium(items, hasPontos) {
  const top3 = items.slice(0, 3);
  if (!top3.length) return '';

  const styles = [
    { badge: '1º Lugar', ring: 'border-amber-400/60 bg-amber-500/10', text: 'text-amber-300', order: 'md:order-2 md:-mt-2' },
    { badge: '2º Lugar', ring: 'border-slate-400/50 bg-slate-500/10', text: 'text-slate-200', order: 'md:order-1' },
    { badge: '3º Lugar', ring: 'border-orange-500/50 bg-orange-500/10', text: 'text-orange-300', order: 'md:order-3' }
  ];

  return `
    <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
      ${top3.map((item, i) => {
        const st = styles[i];
        const pctNum = parsePercent(item.pct);
        const subText = hasPontos && item.pontos
          ? `Pontuação: <strong class="text-white">${esc(item.pontos)}</strong>`
          : `IPC Final: <strong class="text-white">${esc(item.pct || '—')}</strong>`;
        return `
          <div class="rounded-xl border ${st.ring} p-4 flex flex-col justify-between gap-3 ${st.order}">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] font-bold uppercase tracking-wider ${st.text}">${st.badge}</span>
              ${item.pct ? `<span class="text-xs font-bold px-2 py-0.5 rounded bg-slate-900/80 ${st.text}">${esc(item.pct)}</span>` : ''}
            </div>
            <div class="flex items-center gap-3">
              ${renderAvatar(item.foto, item.nome, 'w-12 h-12 text-sm')}
              <div class="min-w-0">
                <p class="font-bold text-white text-sm truncate">${esc(item.nome)}</p>
                <p class="text-xs text-slate-400">${subText}</p>
              </div>
            </div>
            ${pctNum !== null ? `
              <div class="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div class="h-full bg-blue-500 rounded-full" style="width:${pctNum}%"></div>
              </div>` : ''}
          </div>`;
      }).join('')}
    </div>`;
}

function renderDesktopTable(items, ipcCols, hasPontos) {
  return `
    <div class="hidden md:block rounded-xl border border-slate-800 bg-slate-900/70 overflow-x-auto">
      <table class="w-full text-left border-collapse">
        <thead>
          <tr class="border-b border-slate-800 bg-slate-900 text-[11px] uppercase tracking-wider text-slate-400">
            <th class="py-3 px-3 text-center w-16">Pos.</th>
            <th class="py-3 px-3">Colaborador</th>
            ${hasPontos ? `<th class="py-3 px-3 text-right">Pontuação</th>` : ''}
            <th class="py-3 px-3 text-right whitespace-nowrap">IPC Final</th>
            ${ipcCols.map(c => `<th class="py-3 px-3 text-center whitespace-nowrap">${esc(c.label)}</th>`).join('')}
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-800/70 text-xs">
          ${items.map((item, idx) => {
            const pctNum = parsePercent(item.pct);
            const pctColor = pctNum === null ? 'text-slate-300' : pctNum >= 70 ? 'text-emerald-400' : pctNum >= 50 ? 'text-amber-300' : 'text-rose-400';
            return `
              <tr class="hover:bg-slate-800/40 transition">
                <td class="py-2.5 px-3 text-center font-bold whitespace-nowrap ${idx < 3 ? 'text-amber-300' : 'text-slate-400'}">${esc(item.pos)}</td>
                <td class="py-2.5 px-3">
                  <div class="flex items-center gap-2.5">
                    ${renderAvatar(item.foto, item.nome, 'w-8 h-8 text-[11px]')}
                    <span class="font-semibold text-slate-100 whitespace-nowrap">${esc(item.nome)}</span>
                  </div>
                </td>
                ${hasPontos ? `<td class="py-2.5 px-3 text-right font-bold text-white whitespace-nowrap">${esc(item.pontos || '—')}</td>` : ''}
                <td class="py-2.5 px-3 text-right font-bold ${pctColor} whitespace-nowrap">${esc(item.pct || '—')}</td>
                ${item.ipc.map(m => `<td class="py-2.5 px-3 text-center text-slate-300 whitespace-nowrap">${esc(m.value)}</td>`).join('')}
              </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;
}

function renderMobileCards(items, hasPontos) {
  return `
    <div class="md:hidden space-y-3">
      ${items.map((item, idx) => {
        const pctNum = parsePercent(item.pct);
        const pctColor = pctNum === null ? 'text-slate-300' : pctNum >= 70 ? 'text-emerald-400' : pctNum >= 50 ? 'text-amber-300' : 'text-rose-400';
        return `
          <div class="rounded-xl border border-slate-800 bg-slate-900 p-3.5 space-y-3">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2.5 min-w-0">
                <span class="text-xs font-extrabold shrink-0 ${idx < 3 ? 'text-amber-300' : 'text-slate-400'}">${esc(item.pos)}</span>
                ${renderAvatar(item.foto, item.nome, 'w-9 h-9 text-xs')}
                <div class="min-w-0">
                  <p class="text-sm font-bold text-white truncate">${esc(item.nome)}</p>
                  ${hasPontos && item.pontos ? `<p class="text-[11px] text-slate-400">Pts: <strong class="text-slate-200">${esc(item.pontos)}</strong></p>` : ''}
                </div>
              </div>
              ${item.pct ? `<span class="text-sm font-extrabold ${pctColor} shrink-0">${esc(item.pct)}</span>` : ''}
            </div>
            ${pctNum !== null ? `
              <div class="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div class="h-full bg-blue-500 rounded-full" style="width:${pctNum}%"></div>
              </div>` : ''}
            ${item.ipc.length ? `
              <div class="grid grid-cols-2 gap-2 pt-1 border-t border-slate-800">
                ${item.ipc.map(m => `
                  <div class="bg-slate-950/70 rounded-lg px-2.5 py-1.5">
                    <p class="text-[10px] text-slate-500 uppercase truncate">${esc(m.label)}</p>
                    <p class="text-xs font-semibold text-slate-200">${esc(m.value)}</p>
                  </div>`).join('')}
              </div>` : ''}
          </div>`;
      }).join('')}
    </div>`;
}

export function initGamificacao(container) {
  if (!container) return;

  let activeId = PANELS[0].id;

  container.innerHTML = `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div id="gamif-tabs" class="flex flex-wrap items-center gap-2"></div>
        <div class="flex items-center gap-2">
          <button id="gamif-refresh" type="button"
            class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
            Atualizar
          </button>
          <a id="gamif-open-external" href="#" target="_blank" rel="noopener noreferrer"
            class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition">
            Planilha Original ↗
          </a>
        </div>
      </div>

      <p id="gamif-desc" class="text-xs text-slate-400"></p>
      <div id="gamif-body" class="space-y-4"></div>
    </div>
  `;

  const tabsEl = container.querySelector('#gamif-tabs');
  const descEl = container.querySelector('#gamif-desc');
  const bodyEl = container.querySelector('#gamif-body');
  const extLinkEl = container.querySelector('#gamif-open-external');
  const refreshBtn = container.querySelector('#gamif-refresh');

  async function loadPanel(id) {
    const panel = PANELS.find(p => p.id === id) || PANELS[0];
    activeId = panel.id;

    tabsEl.innerHTML = PANELS.map(p => `
      <button data-panel="${esc(p.id)}" class="gamif-tab-btn px-4 py-2 rounded-lg text-xs transition ${
        p.id === activeId
          ? 'font-bold bg-blue-600 text-white'
          : 'font-semibold bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
      }">
        ${esc(p.label)}
      </button>
    `).join('');

    descEl.textContent = panel.desc;
    extLinkEl.href = `${BASE_PUB}/pubhtml?gid=${panel.gid}&single=true`;
    bodyEl.innerHTML = `<div class="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-xs text-slate-400">Carregando dados de ${esc(panel.label)}...</div>`;

    try {
      const csvUrl = `${BASE_PUB}/pub?gid=${panel.gid}&single=true&output=csv&_=${Date.now()}`;
      const res = await fetch(csvUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();

      if (/^\s*<!doctype|^\s*<html/i.test(text)) {
        bodyEl.innerHTML = `
          <div class="rounded-xl border border-rose-800 bg-rose-950/40 p-5 text-xs text-rose-200 space-y-1">
            <p class="font-bold">O Google Sheets retornou HTML em vez de CSV.</p>
            <p class="text-rose-300/80">No Google Sheets, abra <strong>Arquivo → Compartilhar → Publicar na Web</strong> e confirme se a planilha está publicada.</p>
          </div>`;
        return;
      }

      const rows = parseCSV(text);
      const { items, ipcCols, hasPontos, debugRows } = extractRanking(rows);

      if (!items.length) {
        const preview = (debugRows || [])
          .map((r, i) => `Linha ${i + 1}: ${r.filter(Boolean).join(' | ')}`)
          .join('\n');
        bodyEl.innerHTML = `
          <div class="rounded-xl border border-amber-800/60 bg-amber-950/30 p-5 text-xs text-amber-200 space-y-2">
            <p class="font-bold">Cabeçalho não reconhecido automaticamente nesta aba.</p>
            <pre class="bg-slate-950/80 border border-slate-800 rounded-lg p-3 text-[11px] text-slate-300 overflow-x-auto whitespace-pre-wrap">${esc(preview || '(resposta vazia)')}</pre>
          </div>`;
        return;
      }

      bodyEl.innerHTML = `
        ${renderPodium(items, hasPontos)}
        ${renderDesktopTable(items, ipcCols, hasPontos)}
        ${renderMobileCards(items, hasPontos)}
      `;
    } catch (err) {
      console.error('Erro ao carregar gamificação:', err);
      bodyEl.innerHTML = `
        <div class="rounded-xl border border-rose-800 bg-rose-950/40 p-5 text-xs text-rose-200 space-y-1">
          <p class="font-bold">Não foi possível carregar os dados da planilha (${esc(err.message)}).</p>
          <p class="text-rose-300/80">Confirme se a planilha está publicada na Web ou use o botão <strong>Planilha Original ↗</strong> acima.</p>
        </div>`;
    }
  }

  tabsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.gamif-tab-btn');
    if (btn && btn.dataset.panel !== activeId) loadPanel(btn.dataset.panel);
  });

  refreshBtn.addEventListener('click', () => loadPanel(activeId));

  loadPanel(activeId);
}
