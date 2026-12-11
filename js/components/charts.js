/**
 * PEYVAND Lightweight RTL/LTR & Light/Dark Interactive SVG Charting Component
 * Includes animated donut rendering, hover tooltips, dynamic center readout,
 * and horizontal bar charts with zero external CDN dependencies.
 */

import { escapeHtml } from '../utils/helpers.js';
import { I18n } from '../core/i18n.js';

export function renderHorizontalBarChart(container, items, { valueSuffix = '', maxVal = null } = {}) {
  if (!container) return;
  if (!items || items.length === 0) {
    container.innerHTML = `<div class="text-center text-muted text-sm" style="padding:1rem;">${escapeHtml(
      I18n.pick('داده‌ای برای ترسیم نمودار وجود ندارد.', 'No data available to plot.')
    )}</div>`;
    return;
  }

  const max = maxVal || Math.max(...items.map((i) => Number(i.value) || 0), 1);
  container.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:0.78rem;">
      ${items
        .map((item) => {
          const val = Number(item.value) || 0;
          const pct = Math.min(100, Math.round((val / max) * 100));
          const color = item.color || 'var(--pv-primary)';
          return `
            <div>
              <div class="d-flex justify-between align-center mb-1 text-sm">
                <span style="font-weight:600;color:var(--pv-text);">${escapeHtml(item.label)}</span>
                <span style="font-weight:700;color:${color};">${escapeHtml(String(val))}${escapeHtml(valueSuffix)}</span>
              </div>
              <div class="pv-progress" style="height:10px;">
                <div class="pv-progress-fill" style="width:${pct}%;background:${color};"></div>
              </div>
              ${item.sublabel ? `<div class="text-xs text-muted mt-1">${escapeHtml(item.sublabel)}</div>` : ''}
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

export function renderDonutChart(container, segments, centerLabel = '') {
  if (!container) return;
  const total = segments.reduce((sum, s) => sum + (Number(s.value) || 0), 0);
  if (total === 0) {
    container.innerHTML = `<div class="text-center text-muted text-sm" style="padding:1rem;">${escapeHtml(
      I18n.pick('داده‌ای برای نمایش نمودار دایره‌ای موجود نیست.', 'No data available for chart.')
    )}</div>`;
    return;
  }

  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const pctSign = I18n.pick('٪', '%');
  const defaultCenterText = centerLabel || I18n.pick('مجموع', 'Total');

  const circles = segments
    .map((seg, idx) => {
      const val = Number(seg.value) || 0;
      const frac = val / total;
      const pct = Math.round(frac * 100);
      const dash = frac * circumference;
      const circle = `
        <circle
          class="pv-donut-seg"
          data-seg-idx="${idx}"
          data-seg-label="${escapeHtml(seg.label)}"
          data-seg-val="${val}"
          data-seg-pct="${pct}"
          cx="78" cy="78" r="${radius}"
          fill="transparent"
          stroke="${seg.color}"
          stroke-width="20"
          stroke-dasharray="${dash} ${circumference - dash}"
          stroke-dashoffset="${-offset}"
          style="animation-delay:${idx * 0.08}s;"
        >
          <title>${escapeHtml(seg.label)}: ${val} (${pct}${pctSign})</title>
        </circle>
      `;
      offset += dash;
      return circle;
    })
    .join('');

  const legend = segments
    .map((seg, idx) => {
      const pct = Math.round(((Number(seg.value) || 0) / total) * 100);
      return `
        <div class="d-flex align-center justify-between gap-2 text-sm pv-donut-legend-row" data-seg-idx="${idx}" style="padding:0.32rem 0.45rem;border-radius:var(--pv-radius-sm);cursor:pointer;transition:background 0.15s ease;">
          <span class="d-flex align-center gap-2">
            <span style="width:12px;height:12px;border-radius:3px;background:${seg.color};display:inline-block;flex-shrink:0;"></span>
            <span>${escapeHtml(seg.label)}</span>
          </span>
          <strong>${seg.value} <span class="text-xs text-muted">(${pct}${pctSign})</span></strong>
        </div>
      `;
    })
    .join('');

  container.innerHTML = `
    <div class="d-flex flex-wrap align-center gap-4" style="justify-content:center;position:relative;">
      <div style="position:relative;width:156px;height:156px;flex-shrink:0;">
        <svg width="156" height="156" viewBox="0 0 156 156" role="img" aria-label="${escapeHtml(
          I18n.pick('نمودار توزیع آماری', 'Statistical distribution chart')
        )}">
          <g transform="rotate(-90 78 78)">
            <circle cx="78" cy="78" r="${radius}" fill="transparent" stroke="var(--pv-border)" stroke-width="20"></circle>
            ${circles}
          </g>
          <text class="pv-donut-center-val" x="78" y="75" text-anchor="middle" font-size="22" font-weight="800" fill="var(--pv-heading-color)">${total}</text>
          <text class="pv-donut-center-lbl" x="78" y="95" text-anchor="middle" font-size="11" fill="var(--pv-text-muted)">${escapeHtml(defaultCenterText)}</text>
        </svg>
        <div class="pv-chart-tooltip" style="top:-10px;left:50%;transform:translateX(-50%);"></div>
      </div>
      <div style="min-width:190px;flex:1;">${legend}</div>
    </div>
  `;

  const tooltip = container.querySelector('.pv-chart-tooltip');
  const centerVal = container.querySelector('.pv-donut-center-val');
  const centerLbl = container.querySelector('.pv-donut-center-lbl');

  const highlightSeg = (idx) => {
    const seg = segments[idx];
    if (!seg) return;
    const pct = Math.round(((Number(seg.value) || 0) / total) * 100);
    if (centerVal) centerVal.textContent = `${pct}${pctSign}`;
    if (centerLbl) centerLbl.textContent = seg.label;
    if (tooltip) {
      tooltip.textContent = `${seg.label}: ${seg.value} (${pct}${pctSign})`;
      tooltip.classList.add('visible');
    }
  };

  const resetSeg = () => {
    if (centerVal) centerVal.textContent = String(total);
    if (centerLbl) centerLbl.textContent = defaultCenterText;
    if (tooltip) tooltip.classList.remove('visible');
  };

  container.querySelectorAll('.pv-donut-seg, .pv-donut-legend-row').forEach((el) => {
    const idx = Number(el.dataset.segIdx);
    el.addEventListener('mouseenter', () => highlightSeg(idx));
    el.addEventListener('mouseleave', resetSeg);
  });
}
