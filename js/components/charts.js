/**
 * PEYVAND Lightweight RTL/LTR & Light/Dark SVG Charting Component
 * Zero external CDN dependencies — works reliably online & offline.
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
              <div class="pv-progress" style="height:11px;">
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

  const circles = segments
    .map((seg) => {
      const val = Number(seg.value) || 0;
      const frac = val / total;
      const dash = frac * circumference;
      const circle = `
        <circle
          cx="75" cy="75" r="${radius}"
          fill="transparent"
          stroke="${seg.color}"
          stroke-width="20"
          stroke-dasharray="${dash} ${circumference - dash}"
          stroke-dashoffset="${-offset}"
        >
          <title>${escapeHtml(seg.label)}: ${val} (${Math.round(frac * 100)}%)</title>
        </circle>
      `;
      offset += dash;
      return circle;
    })
    .join('');

  const legend = segments
    .map((seg) => {
      const pct = Math.round(((Number(seg.value) || 0) / total) * 100);
      return `
        <div class="d-flex align-center justify-between gap-2 text-sm" style="padding:0.28rem 0;">
          <span class="d-flex align-center gap-2">
            <span style="width:12px;height:12px;border-radius:3px;background:${seg.color};display:inline-block;flex-shrink:0;"></span>
            <span>${escapeHtml(seg.label)}</span>
          </span>
          <strong>${seg.value} (${pct}${pctSign})</strong>
        </div>
      `;
    })
    .join('');

  container.innerHTML = `
    <div class="d-flex flex-wrap align-center gap-4" style="justify-content:center;">
      <svg width="150" height="150" viewBox="0 0 150 150" role="img" aria-label="${escapeHtml(
        I18n.pick('نمودار توزیع آماری', 'Statistical distribution chart')
      )}">
        <g transform="rotate(-90 75 75)">
          <circle cx="75" cy="75" r="${radius}" fill="transparent" stroke="var(--pv-border)" stroke-width="20"></circle>
          ${circles}
        </g>
        <text x="75" y="72" text-anchor="middle" font-size="20" font-weight="700" fill="var(--pv-heading-color)">${total}</text>
        <text x="75" y="92" text-anchor="middle" font-size="11" fill="var(--pv-text-muted)">${escapeHtml(
          centerLabel || I18n.pick('مجموع', 'Total')
        )}</text>
      </svg>
      <div style="min-width:190px;flex:1;">${legend}</div>
    </div>
  `;
}
