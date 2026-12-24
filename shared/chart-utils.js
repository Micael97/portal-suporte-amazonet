// Loader singleton do Chart.js e plugins compartilhados de rótulos

import { fmtHMS } from './utils.js';

let chartJsPromise = null;

export function ensureChartJS() {
  if (window.Chart) return Promise.resolve(window.Chart);
  if (chartJsPromise) return chartJsPromise;

  chartJsPromise = new Promise((resolve, reject) => {
    const onFail = (el) => {
      try { el?.remove(); } catch (_) {}
      chartJsPromise = null;
      reject(new Error('Falha ao carregar Chart.js.'));
    };
    const onLoad = (el) => {
      if (window.Chart) resolve(window.Chart);
      else onFail(el);
    };

    const existing = document.querySelector('script[data-amz-chartjs]');
    if (existing) {
      existing.addEventListener('load', () => onLoad(existing), { once: true });
      existing.addEventListener('error', () => onFail(existing), { once: true });
      return;
    }

    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.4/dist/chart.umd.min.js';
    s.integrity = 'sha384-NrKB+u6Ts6AtkIhwPixiKTzgSKNblyhlk0Sohlgar9UHUBzai/sgnNNWWd291xqt';
    s.crossOrigin = 'anonymous';
    s.referrerPolicy = 'no-referrer';
    s.dataset.amzChartjs = '1';
    s.onload = () => onLoad(s);
    s.onerror = () => onFail(s);
    document.head.appendChild(s);
  });

  return chartJsPromise;
}

function drawRoundedBg(ctx, x, y, w, h, r, fillStyle) {
  ctx.fillStyle = fillStyle;
  if (typeof ctx.roundRect === 'function') {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  } else {
    ctx.fillRect(x, y, w, h);
  }
}

export const amzDataLabelsPlugin = {
  id: 'amzDataLabels',
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    const chartType = chart.config.type;
    const isHorizontal = chart.options?.indexAxis === 'y';
    const isStacked = Boolean(chart.options?.scales?.x?.stacked || chart.options?.scales?.y?.stacked);
    const drawnBoxes = [];
    const overlaps = (box) => drawnBoxes.some(
      b => !(box.x2 < b.x1 || box.x1 > b.x2 || box.y2 < b.y1 || box.y1 > b.y2)
    );

    ctx.save();
    ctx.font = '700 10px system-ui, -apple-system, sans-serif';

    // Barras horizontais empilhadas (segmentos internos + soma total à direita)
    if (isHorizontal && isStacked) {
      const dsList = chart.data.datasets || [];
      const rowCount = chart.data.labels?.length || 0;

      for (let i = 0; i < rowCount; i++) {
        let sum = 0;
        let activeSegs = 0;
        let lastEl = null;

        dsList.forEach((ds, dsIdx) => {
          if (ds.hideDataLabel) return;
          const meta = chart.getDatasetMeta(dsIdx);
          if (meta.hidden) return;
          const v = Number(ds.data[i]) || 0;
          if (v > 0) {
            sum += v;
            activeSegs++;
            lastEl = meta.data[i];
          }
        });

        if (activeSegs > 1) {
          dsList.forEach((ds, dsIdx) => {
            if (ds.hideDataLabel) return;
            const meta = chart.getDatasetMeta(dsIdx);
            if (meta.hidden) return;
            const val = Number(ds.data[i]) || 0;
            if (val <= 0) return;
            const el = meta.data[i];
            const segWidth = Math.abs(el.x - el.base);
            const txt = val.toLocaleString('pt-BR');
            const tw = ctx.measureText(txt).width;
            if (segWidth >= tw + 8) {
              ctx.fillStyle = '#0f172a';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(txt, (el.base + el.x) / 2, el.y);
            }
          });
        }

        if (sum > 0 && lastEl) {
          ctx.fillStyle = '#f8fafc';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(sum.toLocaleString('pt-BR'), lastEl.x + 7, lastEl.y);
        }
      }

      ctx.restore();
      return;
    }

    chart.data.datasets.forEach((ds, dsIdx) => {
      if (ds.hideDataLabel) return;
      const meta = chart.getDatasetMeta(dsIdx);
      if (meta.hidden) return;
      const type = meta.type || chartType;
      const total = (type === 'doughnut' || type === 'pie')
        ? ds.data.reduce((a, b) => a + (Number(b) || 0), 0)
        : 0;

      meta.data.forEach((el, i) => {
        const raw = Number(ds.data[i]);
        if (!raw || Number.isNaN(raw)) return;

        let text = '';
        let x = el.x;
        let y = el.y;
        let align = 'center';
        let baseline = 'bottom';
        let color = '#e2e8f0';

        if (type === 'doughnut' || type === 'pie') {
          if (total && (raw / total) < 0.04) return;
          const pos = el.tooltipPosition();
          text = `${raw.toLocaleString('pt-BR')} (${((raw / total) * 100).toFixed(1)}%)`;
          x = pos.x;
          y = pos.y;
          baseline = 'middle';
          color = '#ffffff';
        } else {
          if (ds.valueFormat === 'duration') text = fmtHMS(raw);
          else if (ds.valueFormat === 'percent') text = `${raw.toFixed(1)}%`;
          else if (ds.valueFormat === 'decimal2') text = raw.toFixed(2);
          else text = raw.toLocaleString('pt-BR');

          if (type === 'line') {
            color = ds.borderColor || '#e2e8f0';
            y = ds.labelPosition === 'bottom' ? el.y + 13 : el.y - 8;
            baseline = ds.labelPosition === 'bottom' ? 'top' : 'bottom';
          } else if (isHorizontal) {
            x = el.x + 6;
            align = 'left';
            baseline = 'middle';
          } else {
            y = el.y - 4;
          }
        }

        const padX = (type === 'doughnut' || type === 'pie') ? 8 : 6;
        const w = ctx.measureText(text).width + padX;
        const h = (type === 'doughnut' || type === 'pie') ? 15 : 13;
        const x1 = align === 'left' ? x : x - w / 2;
        const y1 = baseline === 'middle' ? y - h / 2 : (baseline === 'top' ? y : y - h);
        const box = { x1, y1, x2: x1 + w, y2: y1 + h };
        if (overlaps(box)) return;
        drawnBoxes.push(box);

        if (type === 'line' || type === 'doughnut' || type === 'pie') {
          drawRoundedBg(
            ctx,
            x1,
            y1,
            w,
            h,
            3,
            type === 'line' ? 'rgba(15, 23, 42, 0.85)' : 'rgba(15, 23, 42, 0.78)'
          );
        }

        ctx.fillStyle = color;
        ctx.textAlign = align;
        ctx.textBaseline = baseline;
        ctx.fillText(text, x, y);
      });
    });

    ctx.restore();
  }
};

export const ipcBarLabelsPlugin = {
  id: 'ipcBarLabels',
  afterDatasetsDraw(chart) {
    if (!chart.config.options?.plugins?.ipcBarLabels?.enabled) return;
    const { ctx } = chart;
    const isHorizontal = chart.options?.indexAxis === 'y';
    ctx.save();
    ctx.font = '700 11px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#e2e8f0';

    chart.data.datasets.forEach((ds, dsIdx) => {
      const meta = chart.getDatasetMeta(dsIdx);
      if (meta.hidden) return;
      meta.data.forEach((el, i) => {
        const val = Number(ds.data[i]);
        if (Number.isNaN(val)) return;
        const txt = `${val.toFixed(1)}%`;
        if (isHorizontal) {
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(txt, el.x + 6, el.y);
        } else {
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText(txt, el.x, el.y - 4);
        }
      });
    });
    ctx.restore();
  }
};

export function destroyCharts(list) {
  if (!Array.isArray(list)) return;
  list.forEach(c => {
    try { c.destroy(); } catch {}
  });
  list.length = 0;
}
