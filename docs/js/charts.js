import { escapeHtml } from './icons.js';
import { t } from './i18n.js';

// Circular progress ring for Today's Hero Card
export function renderProgressRing(percent, size = 108, stroke = 10, color = '#CCFBF1', track = 'rgba(255,255,255,0.22)') {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, percent || 0));
  const offset = c - (clamped / 100) * c;
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="transform: rotate(-90deg)">
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${track}" stroke-width="${stroke}" />
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}"
        stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"
        style="transition: stroke-dashoffset 0.6s ease" />
    </svg>
  `;
}

// Responsive SVG Completion Trend Bar Chart
export function renderBarChart(series) {
  if (!series || series.length === 0) return '';
  const H = 190;
  const padB = 26;
  const padT = 16;
  const W = Math.max(320, series.length * (series.length <= 10 ? 48 : 22));
  const plotH = H - padB - padT;
  const barW = series.length <= 10 ? 28 : 12;
  const gap = (W - 24) / series.length;

  const bars = series.map((pt, idx) => {
    const x = 12 + idx * gap + (gap - barW) / 2;
    const h = Math.max(4, Math.round((pt.rate / 100) * plotH));
    const y = padT + plotH - h;
    const label = pt.date.slice(5); // MM-DD
    const showLbl = series.length <= 10 || idx === 0 || idx === series.length - 1 || idx % 5 === 0;
    const color = pt.rate >= 80 ? 'var(--primary)' : pt.rate >= 50 ? 'var(--accent-mint)' : 'var(--border-strong)';
    return `
      <g>
        <title>${escapeHtml(pt.date)}: ${pt.done}/${pt.scheduled} (${pt.rate}%)</title>
        <rect x="${x.toFixed(1)}" y="${padT}" width="${barW}" height="${plotH}" rx="${Math.min(6, barW / 2)}" fill="var(--bg-subtle)" />
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW}" height="${h}" rx="${Math.min(6, barW / 2)}" fill="${color}" />
        ${showLbl ? `<text x="${(x + barW / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="10.5" fill="var(--text-muted)">${escapeHtml(label)}</text>` : ''}
      </g>
    `;
  }).join('');

  return `
    <div style="overflow-x:auto">
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;min-width:${series.length > 14 ? '520px' : '100%'};height:${H}px;display:block">
        <line x1="8" y1="${padT}" x2="${W - 8}" y2="${padT}" stroke="var(--border)" stroke-dasharray="3 4"/>
        <line x1="8" y1="${padT + plotH / 2}" x2="${W - 8}" y2="${padT + plotH / 2}" stroke="var(--border)" stroke-dasharray="3 4"/>
        ${bars}
      </svg>
    </div>
  `;
}

// 12-week Consistency Heatmap
export function renderHeatmap(series) {
  if (!series || series.length === 0) return '';
  const cells = series.map((d) => {
    let lvl = 0;
    if (d.scheduled > 0) {
      if (d.rate >= 90) lvl = 4;
      else if (d.rate >= 70) lvl = 3;
      else if (d.rate >= 40) lvl = 2;
      else if (d.done > 0) lvl = 1;
    }
    return `<div class="heat-cell ${lvl ? 'heat-lvl-' + lvl : ''}" title="${escapeHtml(d.date)}: ${d.done}/${d.scheduled} (${d.rate}%)"></div>`;
  }).join('');

  return `
    <div class="heatmap-wrap">
      <div class="heatmap-grid">${cells}</div>
    </div>
    <div style="display:flex;align-items:center;justify-content:flex-end;gap:6px;margin-top:8px;font-size:11.5px;color:var(--text-muted)">
      <span>${escapeHtml(t('insights.heatmap_less'))}</span>
      <span class="heat-cell"></span>
      <span class="heat-cell heat-lvl-1"></span>
      <span class="heat-cell heat-lvl-2"></span>
      <span class="heat-cell heat-lvl-3"></span>
      <span class="heat-cell heat-lvl-4"></span>
      <span>${escapeHtml(t('insights.heatmap_more'))}</span>
    </div>
  `;
}

// Category balance progress bars
export function renderCategoryBars(categories) {
  const colors = {
    general: 'var(--cat-general)',
    routine: 'var(--cat-routine)',
    medicine: 'var(--cat-medicine)',
    health: 'var(--cat-health)',
    diet: 'var(--cat-diet)'
  };
  return categories.filter((c) => c.scheduled > 0).map((c) => `
    <div style="margin-bottom:13px">
      <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700;margin-bottom:5px">
        <span>${escapeHtml(t(`cat.${c.category}`))}</span>
        <span style="color:var(--text-muted)">${c.done}/${c.scheduled} · <strong style="color:var(--text)">${c.rate}%</strong></span>
      </div>
      <div class="progress-track">
        <div class="progress-fill" style="width:${c.rate}%;background:${colors[c.category] || 'var(--primary)'}"></div>
      </div>
    </div>
  `).join('') || `<p class="card-sub">—</p>`;
}
