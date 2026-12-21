import { escapeHtml, icon } from '../icons.js';
import { t } from '../i18n.js';
import { renderBarChart, renderCategoryBars, renderHeatmap } from '../charts.js';

export function renderInsightsView(analytics, rangeDays = 30) {
  const coaching = analytics.coaching || { tone: 'calm', key: 'coach.steady_progress', tipKey: 'coach.tip_hydrate' };

  return `
    <div class="page-head">
      <div>
        <h2>${escapeHtml(t('insights.title'))}</h2>
        <p>${escapeHtml(t('insights.subtitle'))}</p>
      </div>
      <div class="lang-pills">
        <button class="lang-pill ${rangeDays === 7 ? 'active' : ''}" data-range-days="7">${escapeHtml(t('insights.range_7'))}</button>
        <button class="lang-pill ${rangeDays === 30 ? 'active' : ''}" data-range-days="30">${escapeHtml(t('insights.range_30'))}</button>
      </div>
    </div>

    <div class="grid-4" style="margin-bottom:18px">
      <div class="stat-card">
        <span class="stat-label" style="color:var(--primary)">${icon('chart', 15)} ${escapeHtml(rangeDays === 7 ? t('insights.range_7') : t('insights.range_30'))}</span>
        <div class="stat-val">${analytics.completionRate}%</div>
      </div>
      <div class="stat-card">
        <span class="stat-label" style="color:#F97316">${icon('flame', 15)} ${escapeHtml(t('dash.streak'))}</span>
        <div class="stat-val">${analytics.currentStreak}<span class="stat-unit">${escapeHtml(t('dash.days'))}</span></div>
      </div>
      <div class="stat-card">
        <span class="stat-label" style="color:#EAB308">${icon('crown', 15)} ${escapeHtml(t('insights.best_streak'))}</span>
        <div class="stat-val">${analytics.bestStreak}<span class="stat-unit">${escapeHtml(t('dash.days'))}</span></div>
      </div>
      <div class="stat-card">
        <span class="stat-label" style="color:var(--cat-health)">${icon('sun', 15)} ${escapeHtml(t('insights.perfect_days'))}</span>
        <div class="stat-val">${analytics.perfectDays}</div>
      </div>
    </div>

    <div class="coach-card ${escapeHtml(coaching.tone)}">
      <div class="coach-icon">${icon('sparkle', 20)}</div>
      <div>
        <p class="coach-msg">${escapeHtml(t(coaching.key))}</p>
        <p class="coach-tip">${escapeHtml(t(coaching.tipKey))}</p>
      </div>
    </div>

    <div class="grid-dash" style="margin-bottom:18px">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">${icon('chart', 18)} ${escapeHtml(t('insights.completion_trend'))}</h3>
          <span class="chip chip-muted">${analytics.windowDone}/${analytics.windowScheduled}</span>
        </div>
        ${renderBarChart(analytics.chartSeries)}
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">${icon('target', 18)} ${escapeHtml(t('insights.category_breakdown'))}</h3>
        </div>
        ${renderCategoryBars(analytics.categories)}
      </div>
    </div>

    <div class="card" style="margin-bottom:18px">
      <div class="card-header">
        <h3 class="card-title">${icon('calendar', 18)} ${escapeHtml(t('insights.heatmap_title'))}</h3>
      </div>
      ${renderHeatmap(analytics.heatmap)}
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">${icon('trophy', 18)} ${escapeHtml(t('insights.achievements'))}</h3>
          <span class="chip chip-success">${analytics.achievements.filter((a) => a.unlocked).length}/${analytics.achievements.length}</span>
        </div>
        <div class="grid-2" style="gap:10px">
          ${analytics.achievements.map((b) => `
            <div class="badge-card ${b.unlocked ? '' : 'locked'}">
              <div class="badge-icon" style="background:${escapeHtml(b.color)}20;color:${escapeHtml(b.color)}">
                ${icon(b.icon, 22)}
              </div>
              <div>
                <div class="badge-name">${escapeHtml(t(`badge.${b.key}`))}</div>
                <div class="badge-desc">${escapeHtml(b.unlocked ? t(`badge.${b.key}_desc`) : t('insights.locked'))}</div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">${icon('pill', 18)} ${escapeHtml(t('insights.missed_meds'))}</h3>
        </div>
        ${analytics.missedMedicines.length === 0 ? `
          <div class="alert-box alert-success" style="margin:0">${icon('check', 16)} ${escapeHtml(t('insights.no_missed_meds'))}</div>
        ` : `
          <div class="habit-list">
            ${analytics.missedMedicines.slice(0, 8).map((m) => `
              <div class="habit-row" style="padding:10px 14px">
                <div style="color:var(--cat-medicine)">${icon('pill', 18)}</div>
                <div class="habit-body">
                  <div class="habit-title" style="font-size:14px">${escapeHtml(m.title)}</div>
                  <div class="habit-meta">${escapeHtml(m.date)} · ${escapeHtml(m.time)}</div>
                </div>
                <span class="chip chip-warning">${escapeHtml(t('status.not_done'))}</span>
              </div>
            `).join('')}
          </div>
        `}
      </div>
    </div>
  `;
}
