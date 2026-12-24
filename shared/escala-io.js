// Importação (XLSX/CSV/TSV/JSON) e exportação CSV para a Escala Mensal

import { norm } from './utils.js';
import { DOW_LETTERS, MONTH_FULL, buildMonthDays, gridUsesExplicitE, gridHasAnyData } from './escala-data.js';

let xlsxPromise = null;

export function ensureXLSX() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  if (xlsxPromise) return xlsxPromise;

  xlsxPromise = new Promise((resolve, reject) => {
    const onFail = (el) => {
      try { el?.remove(); } catch (_) {}
      xlsxPromise = null;
      reject(new Error('Falha ao carregar leitor de Excel (SheetJS).'));
    };
    const onLoad = (el) => {
      if (window.XLSX) resolve(window.XLSX);
      else onFail(el);
    };

    const existing = document.querySelector('script[data-amz-xlsx]');
    if (existing) {
      existing.addEventListener('load', () => onLoad(existing), { once: true });
      existing.addEventListener('error', () => onFail(existing), { once: true });
      return;
    }

    const s = document.createElement('script');
    s.src = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
    s.integrity = 'sha384-EnyY0/GSHQGSxSgMwaIPzSESbqoOLSexfnSMN2AP+39Ckmn92stwABZynq1JyzdT';
    s.crossOrigin = 'anonymous';
    s.referrerPolicy = 'no-referrer';
    s.dataset.amzXlsx = '1';
    s.onload = () => onLoad(s);
    s.onerror = () => onFail(s);
    document.head.appendChild(s);
  });

  return xlsxPromise;
}

export function parseDelimitedText(text) {
  const src = String(text ?? '');
  // Analisa as 5 primeiras linhas não vazias para detectar o delimitador com precisão (mesmo quando a linha 1 é um título)
  const sampleLines = src.split(/\r?\n/).filter(l => l.trim()).slice(0, 5);
  const sample = sampleLines.join('\n');
  const semiCount = (sample.match(/;/g) || []).length;
  const commaCount = (sample.match(/,/g) || []).length;
  const tabCount = (sample.match(/\t/g) || []).length;

  let sep = ',';
  if (tabCount >= semiCount && tabCount >= commaCount && tabCount > 2) sep = '\t';
  else if (semiCount >= commaCount && semiCount > 0) sep = ';';

  const rows = [];
  let row = [], field = '', inQuotes = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i], next = src[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') { field += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else field += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === sep) {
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
  if (field !== '' || row.length) {
    row.push(field.trim());
    if (row.some(c => c !== '')) rows.push(row);
  }
  return rows;
}

export function normalizeScheduleCode(raw) {
  const v = norm(raw).toUpperCase();
  if (!v) return '';
  if (v === 'E' || v === 'ESC' || v === 'ESCALADO') return 'E';
  if (v === 'F' || v === 'FOLGA') return 'F';
  if (v === 'HE' || v.includes('EXTRA')) return 'HE';
  if (v === 'FE' || v.includes('FERIADO')) return 'FE';
  if (v === 'FER' || v === 'FR' || v.includes('FERIA')) return 'FER';
  return '';
}

function extractVacationDays(raw) {
  const v = norm(raw);
  if (!v.includes('feria')) return 0;
  const m = v.match(/(\d{1,2})\s*dia/);
  return m ? parseInt(m[1], 10) : 1;
}

export function fillImportedGridWithE(rawGrid, staffList, monthCfg, baseGrid = null) {
  if (!rawGrid || typeof rawGrid !== 'object' || Array.isArray(rawGrid)) {
    throw new Error('Formato de grade inválido: esperado um objeto JSON com os colaboradores do setor.');
  }

  const validStaffIds = new Set(staffList.map(p => p.id));
  const out = baseGrid && typeof baseGrid === 'object' ? JSON.parse(JSON.stringify(baseGrid)) : {};
  let matchedCount = 0;

  Object.entries(rawGrid).forEach(([staffId, dayMap]) => {
    if (!validStaffIds.has(staffId) || !dayMap || typeof dayMap !== 'object' || Array.isArray(dayMap)) return;
    matchedCount++;
    const existingRow = out[staffId] && typeof out[staffId] === 'object' ? { ...out[staffId] } : {};
    for (let d = 1; d <= monthCfg.daysCount; d++) {
      const dk = String(d).padStart(2, '0');
      const hasKey = Object.prototype.hasOwnProperty.call(dayMap, dk) || Object.prototype.hasOwnProperty.call(dayMap, String(d));
      if (!hasKey && existingRow[dk]) continue;
      const rawVal = dayMap[dk] ?? dayMap[String(d)] ?? '';
      const code = normalizeScheduleCode(rawVal);
      existingRow[dk] = code || 'E';
    }
    out[staffId] = existingRow;
  });

  if (!matchedCount) {
    throw new Error('Nenhum colaborador deste setor foi encontrado no JSON enviado.');
  }
  return out;
}

function selectBestMonthSegment(headerRow, dowRow, titleRow, monthCfg) {
  const cells = [];
  (headerRow || []).forEach((cell, cIdx) => {
    const m = String(cell ?? '').trim().match(/^0?([1-9]|[12]\d|3[01])$/);
    if (m) cells.push({ cIdx, dayNum: parseInt(m[1], 10) });
  });
  if (cells.length < 5) return null;

  const segments = [];
  let cur = [];
  cells.forEach(item => {
    if (cur.length && item.dayNum <= cur[cur.length - 1].dayNum) {
      segments.push(cur);
      cur = [];
    }
    cur.push(item);
  });
  if (cur.length) segments.push(cur);

  const targetMonthName = norm(MONTH_FULL[monthCfg.month] || '');
  let bestSeg = null;
  let bestScore = -Infinity;

  segments.forEach(seg => {
    const validSeg = seg.filter(item => item.dayNum >= 1 && item.dayNum <= monthCfg.daysCount);
    if (validSeg.length < 5) return;

    let dowMatches = 0;
    let dowTotal = 0;
    validSeg.forEach(({ cIdx, dayNum }) => {
      const lbl = dowRow && cIdx < dowRow.length ? norm(dowRow[cIdx]).toUpperCase() : '';
      if (['D', 'S', 'T', 'Q'].includes(lbl)) {
        dowTotal++;
        const expected = DOW_LETTERS[new Date(monthCfg.year, monthCfg.month, dayNum).getDay()];
        if (lbl === expected) dowMatches++;
      }
    });

    let score = validSeg.length * 2;
    if (dowTotal > 0) {
      if (dowMatches === dowTotal) score += 100 + dowMatches * 5;
      else score -= (dowTotal - dowMatches) * 30;
    } else if (titleRow && targetMonthName) {
      const minCol = validSeg[0].cIdx;
      const maxCol = validSeg[validSeg.length - 1].cIdx;
      const hasTitleMatch = titleRow.some((txt, idx) =>
        idx >= Math.max(0, minCol - 2) && idx <= maxCol && norm(txt).includes(targetMonthName)
      );
      if (hasTitleMatch) score += 50;
    }

    if (score > bestScore) {
      bestScore = score;
      bestSeg = validSeg;
    }
  });

  if (!bestSeg || bestScore < 0) return null;

  const dayColMap = {};
  bestSeg.forEach(({ cIdx, dayNum }) => {
    dayColMap[dayNum] = cIdx;
  });
  return dayColMap;
}

function findMatchingStaffInRow(rowNormCells, staffList) {
  const candidateCells = rowNormCells.filter(c => c && c.length >= 4 && !/^\d+$/.test(c));
  if (!candidateCells.length) return null;

  for (const person of staffList) {
    const exactTargets = [norm(person.name), ...(person.aliases || []).map(norm)].filter(Boolean);
    if (candidateCells.some(c => exactTargets.includes(c))) {
      return person;
    }
  }

  for (const cell of candidateCells) {
    const cellTokens = cell.split(' ').filter(t => t.length >= 3);
    if (!cellTokens.length) continue;

    const matches = staffList.filter(person => {
      const nameTokens = norm(person.name).split(' ').filter(Boolean);
      return cellTokens.every(ct => nameTokens.includes(ct));
    });

    if (matches.length === 1) {
      return matches[0];
    }
  }

  return null;
}

export function mapRowsToSchedule(rows, staffList, monthCfg, baseGrid = null) {
  const headerMaps = new Map();

  for (let i = 0; i < rows.length; i++) {
    const dowRow = i + 1 < rows.length ? rows[i + 1] : null;
    const titleRow = i > 0 ? rows[i - 1] : null;
    const dayColMap = selectBestMonthSegment(rows[i], dowRow, titleRow, monthCfg);
    if (dayColMap) {
      headerMaps.set(i, dayColMap);
    }
  }

  if (!headerMaps.size) {
    throw new Error(
      `Não encontrei no arquivo colunas compatíveis com o calendário de ${MONTH_FULL[monthCfg.month]} de ${monthCfg.year}.`
    );
  }

  // Preserva colaboradores não presentes na planilha e dias fora do recorte em importações parciais
  const mergedGrid = baseGrid && typeof baseGrid === 'object' ? JSON.parse(JSON.stringify(baseGrid)) : {};
  const matchedIds = new Set();
  let activeDayMap = null;
  let minDaySeen = Infinity;
  let maxDaySeen = 0;

  for (let i = 0; i < rows.length; i++) {
    if (headerMaps.has(i)) {
      activeDayMap = headerMaps.get(i);
      continue;
    }
    if (!activeDayMap) continue;

    const r = rows[i];
    const rowNormCells = r.map(norm);
    const person = findMatchingStaffInRow(rowNormCells, staffList);
    if (!person) continue;

    matchedIds.add(person.id);
    if (!mergedGrid[person.id]) mergedGrid[person.id] = {};

    const sortedDays = Object.entries(activeDayMap)
      .map(([d, cIdx]) => [parseInt(d, 10), cIdx])
      .filter(([d]) => d >= 1 && d <= monthCfg.daysCount)
      .sort((a, b) => a[0] - b[0]);

    if (sortedDays.length) {
      minDaySeen = Math.min(minDaySeen, sortedDays[0][0]);
      maxDaySeen = Math.max(maxDaySeen, sortedDays[sortedDays.length - 1][0]);
    }

    let vacRemain = 0;
    sortedDays.forEach(([dayNum, colIdx]) => {
      const rawVal = colIdx < r.length ? r[colIdx] : '';
      const code = normalizeScheduleCode(rawVal);
      const dk = String(dayNum).padStart(2, '0');

      if (code === 'FER') {
        mergedGrid[person.id][dk] = 'FER';
        const vDays = extractVacationDays(rawVal);
        if (vDays > 1) vacRemain = vDays - 1;
      } else if (code) {
        mergedGrid[person.id][dk] = code;
        vacRemain = 0;
      } else if (vacRemain > 0) {
        if (!String(rawVal ?? '').trim()) {
          mergedGrid[person.id][dk] = 'FER';
          vacRemain--;
        } else {
          mergedGrid[person.id][dk] = 'E';
          vacRemain = 0;
        }
      } else {
        mergedGrid[person.id][dk] = 'E';
      }
    });
  }

  if (!matchedIds.size) {
    throw new Error('Nenhum colaborador deste setor foi identificado no arquivo enviado.');
  }

  const dayRangeLabel = minDaySeen <= maxDaySeen
    ? `dias ${String(minDaySeen).padStart(2, '0')} a ${String(maxDaySeen).padStart(2, '0')}`
    : '';

  return { grid: mergedGrid, matchedStaff: matchedIds.size, dayRangeLabel };
}

function csvCell(val) {
  const s = String(val ?? '');
  if (/[;"\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function buildScheduleCSV(sectorCfg, monthCfg, grid) {
  const days = buildMonthDays(monthCfg);
  const hasExplicitE = gridUsesExplicitE(grid);
  const useImplicitE = !hasExplicitE && gridHasAnyData(grid);

  const header1 = [];
  const header2 = [];
  if (sectorCfg.hasTeam) { header1.push('Equipe'); header2.push(''); }
  header1.push('Turno', 'Colaborador', ...days.map(d => d.key));
  header2.push('', `${MONTH_FULL[monthCfg.month]} ${monthCfg.year}`, ...days.map(d => d.dow));

  const lines = [
    header1.map(csvCell).join(';'),
    header2.map(csvCell).join(';')
  ];

  sectorCfg.staff.forEach(person => {
    const pSched = grid[person.id] || {};
    const row = [];
    if (sectorCfg.hasTeam) row.push(person.team || '');
    row.push(person.turno || '', person.name || '');

    days.forEach(d => {
      const raw = pSched[d.key] || '';
      const exportVal = (!raw && useImplicitE) ? 'E' : raw;
      row.push(exportVal);
    });

    lines.push(row.map(csvCell).join(';'));
  });

  return '\uFEFF' + lines.join('\r\n');
}
