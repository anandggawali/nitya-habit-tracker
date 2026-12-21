import { categoryIcon, escapeHtml, icon } from '../icons.js';
import { t } from '../i18n.js';

export function renderGoalsView(goals) {
  return `
    <div class="page-head">
      <div>
        <h2>${escapeHtml(t('goals.title'))}</h2>
        <p>${escapeHtml(t('goals.subtitle'))}</p>
      </div>
      <button class="btn btn-primary" data-open-goal="1">${icon('plus', 18)} ${escapeHtml(t('goals.new'))}</button>
    </div>

    ${goals.length === 0 ? `
      <div class="card empty-state">
        ${icon('target', 42)}
        <p>${escapeHtml(t('goals.empty'))}</p>
        <button class="btn btn-primary btn-sm" data-open-goal="1" style="margin-top:8px">${icon('plus', 16)} ${escapeHtml(t('goals.new'))}</button>
      </div>
    ` : `
      <div class="grid-2">
        ${goals.map((g) => {
          const onTrack = g.completionRate >= g.targetRate - 10;
          return `
            <div class="card">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:10px">
                <div>
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px">
                    <span class="chip chip-${escapeHtml(g.category)}">${icon(categoryIcon(g.category), 12)} ${escapeHtml(t(`cat.${g.category}`))}</span>
                    <span class="chip chip-muted">${escapeHtml(t(`goals.horizon_${g.horizon}`))} (${g.durationDays}d)</span>
                    <span class="chip ${onTrack ? 'chip-success' : 'chip-warning'}">${escapeHtml(onTrack ? t('goals.on_track') : t('goals.keep_going'))}</span>
                  </div>
                  <h3 style="margin:0;font-size:18px;font-weight:800">${escapeHtml(g.title)}</h3>
                  ${g.description ? `<p class="card-sub">${escapeHtml(g.description)}</p>` : ''}
                </div>
                <button class="icon-btn" data-delete-goal="${escapeHtml(g.id)}" title="${escapeHtml(t('habits.delete'))}" style="color:var(--danger)">${icon('trash', 16)}</button>
              </div>

              <div style="margin:14px 0">
                <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700;margin-bottom:5px">
                  <span>${escapeHtml(t('goals.consistency'))} (Target ${g.targetRate}%)</span>
                  <span style="color:${escapeHtml(g.color || 'var(--primary)')}">${g.completionRate}%</span>
                </div>
                <div class="progress-track">
                  <div class="progress-fill" style="width:${g.completionRate}%;background:${escapeHtml(g.color || 'var(--primary)')}"></div>
                </div>
              </div>

              <div style="margin:12px 0">
                <div style="display:flex;justify-content:space-between;font-size:12.5px;color:var(--text-muted);margin-bottom:5px">
                  <span>${escapeHtml(t('goals.time_elapsed'))}: ${escapeHtml(g.startDate)} → ${escapeHtml(g.endDate)}</span>
                  <span>${escapeHtml(t('goals.days_left', { n: g.remainingDays }))}</span>
                </div>
                <div class="progress-track" style="height:6px">
                  <div class="progress-fill" style="width:${g.timeProgress}%;background:var(--text-muted)"></div>
                </div>
              </div>

              <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:14px">
                <span style="font-size:12px;color:var(--text-muted);font-weight:700;width:100%">${escapeHtml(t('goals.linked_habits', { n: g.linkedHabits.length }))}:</span>
                ${g.linkedHabits.map((h) => `<span class="chip chip-${escapeHtml(h.category)}">${escapeHtml(h.title)}</span>`).join('')}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `}
  `;
}
