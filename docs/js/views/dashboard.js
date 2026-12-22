import { categoryIcon, escapeHtml, icon } from '../icons.js';
import { t } from '../i18n.js';
import { renderProgressRing } from '../charts.js';
import { formatCountdown, getNextScheduledAlarm } from '../notifications.js';

function greetingKey() {
  const hr = new Date().getHours();
  if (hr < 12) return 'app.greeting.morning';
  if (hr < 17) return 'app.greeting.afternoon';
  return 'app.greeting.evening';
}

export function renderDashboardView(data) {
  const { user, schedule, analytics, goals, notifications, pendingMentorInvites } = data;
  const firstName = (user.name || '').split(' ')[0];
  const todayStats = analytics.today || { scheduled: 0, done: 0, rate: 0 };
  const coaching = analytics.coaching || { tone: 'calm', key: 'coach.steady_progress', tipKey: 'coach.tip_hydrate' };
  const coachIcon = coaching.tone === 'celebrate' ? 'trophy'
    : coaching.tone === 'gentle_care' ? 'pill'
    : coaching.tone === 'momentum' ? 'flame'
    : 'sparkle';

  const deliveredNotifs = (notifications || []).filter((n) => n.status === 'delivered');
  const nextAlarm = getNextScheduledAlarm(schedule);
  const lowStockMeds = analytics.lowStockMeds || [];
  const freezeActive = user.streakFreezeUntil && user.streakFreezeUntil >= data.date;

  const scheduleHtml = schedule.length === 0 ? `
    <div class="empty-state">
      ${icon('calendar', 40)}
      <p style="font-weight:700;margin:4px 0">${escapeHtml(t('dash.no_habits'))}</p>
      <button class="btn btn-primary btn-sm" data-open-add="1" style="margin-top:8px">${icon('plus', 16)} ${escapeHtml(t('dash.add_first'))}</button>
    </div>
  ` : `
    <div class="habit-list">
      ${schedule.map((item) => {
        const isDone = item.status === 'done';
        const checkClass = item.status === 'done' ? 'done'
          : item.status === 'not_done' ? 'not_done'
          : item.status === 'skipped' || item.status === 'snoozed' ? 'skipped' : '';
        const checkIcon = item.status === 'not_done' ? 'x' : item.status === 'skipped' || item.status === 'snoozed' ? 'clock' : 'check';
        const inv = item.inventory;
        return `
          <div class="habit-row ${isDone ? 'is-done' : ''}">
            <button class="habit-check ${checkClass}" data-log-habit="${escapeHtml(item.habitId)}"
              data-log-time="${escapeHtml(item.scheduledTime)}"
              data-log-date="${escapeHtml(item.logDate)}"
              data-log-status="${isDone ? 'not_done' : 'done'}"
              aria-label="${escapeHtml(item.title)}">
              ${icon(checkIcon, 22)}
            </button>
            <div class="habit-body">
              <div class="habit-title-line">
                <span class="habit-title">${escapeHtml(item.title)}</span>
                <span class="chip chip-${escapeHtml(item.category)}">${icon(categoryIcon(item.category), 12)} ${escapeHtml(t(`cat.${item.category}`))}</span>
                ${item.isCritical ? `<span class="chip chip-critical">${escapeHtml(t('dash.critical_med'))}</span>` : ''}
                ${item.shareWithMentor === false ? `<span class="chip chip-muted">${icon('eyeOff', 11)} ${escapeHtml(t('privacy.private_badge'))}</span>` : ''}
                ${inv ? `<span class="chip ${inv.lowStock ? 'chip-warning' : 'chip-muted'}">${escapeHtml(t('inv.left', { n: inv.remainingCount, unit: inv.unitLabel }))}</span>` : ''}
              </div>
              <div class="habit-meta">
                <span>${icon('clock', 13)} ${escapeHtml(item.scheduledTime)}</span>
                ${item.anchorHabitTitle ? `<span>${icon('link', 12)} ${escapeHtml(t('stack.after', { title: item.anchorHabitTitle }))}</span>` : ''}
                ${item.reminderEnabled ? `<span>${icon('bell', 13)} -${item.preReminderMin}m / +${item.postFollowupMin}m</span>` : ''}
                ${item.source === 'notification' ? `<span class="chip chip-success" style="font-size:10.5px">${escapeHtml(t('nav.notifications'))}</span>` : ''}
              </div>
            </div>
            <div class="habit-actions" style="flex-wrap:wrap">
              ${!isDone && item.status !== 'not_done' ? `
                <button class="btn btn-secondary btn-sm" data-open-reason="${escapeHtml(item.habitId)}"
                  data-log-time="${escapeHtml(item.scheduledTime)}" data-log-date="${escapeHtml(item.logDate)}"
                  title="${escapeHtml(t('notif.action_not_done'))}">${icon('x', 13)}</button>
                <button class="btn btn-secondary btn-sm" data-log-habit="${escapeHtml(item.habitId)}"
                  data-log-time="${escapeHtml(item.scheduledTime)}" data-log-date="${escapeHtml(item.logDate)}"
                  data-log-status="skipped" title="${escapeHtml(t('notif.action_skip'))}">${escapeHtml(t('notif.action_skip'))}</button>
              ` : ''}
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;

  return `
    <div class="hero-card">
      <div>
        <div class="hero-eyebrow">${escapeHtml(t(greetingKey()))}, ${escapeHtml(firstName)}</div>
        <h2 class="hero-title">${todayStats.scheduled > 0 && todayStats.done === todayStats.scheduled ? escapeHtml(t('dash.all_done_title')) : escapeHtml(t('dash.today_progress'))}</h2>
        <p class="hero-sub">${todayStats.scheduled > 0 && todayStats.done === todayStats.scheduled
          ? escapeHtml(t('dash.all_done_sub'))
          : escapeHtml(t('dash.of_done', { done: todayStats.done, total: todayStats.scheduled }))}</p>
        <div class="hero-actions">
          <button class="hero-btn" data-open-shade="1">${icon('bell', 15)} ${escapeHtml(t('dash.simulate_notif'))}</button>
          <button class="hero-btn" data-open-widget="1">${icon('clipboard', 15)} ${escapeHtml(t('widget.title'))}</button>
          <button class="hero-btn" data-open-add="1">${icon('plus', 15)} ${escapeHtml(t('nav.quick_add'))}</button>
          <button class="hero-btn" data-open-apk="1">${icon('download', 15)} ${escapeHtml(t('apk.btn'))}</button>
          ${pendingMentorInvites > 0 ? `<button class="hero-btn" data-nav="mentor">${icon('users', 15)} ${pendingMentorInvites}</button>` : ''}
        </div>
      </div>
      <div class="hero-ring-wrap">
        ${renderProgressRing(todayStats.rate)}
        <div class="hero-ring-center">
          <span class="hero-ring-pct">${todayStats.rate}%</span>
          <span class="hero-ring-lbl">${todayStats.done}/${todayStats.scheduled}</span>
        </div>
      </div>
    </div>

    ${freezeActive ? `
      <div class="alert-box" style="background:var(--info-bg);color:var(--info);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
        <span style="display:inline-flex;align-items:center;gap:8px">${icon('snowflake', 17)} ${escapeHtml(t('freeze.active', { date: user.streakFreezeUntil }))}</span>
        <button class="btn btn-secondary btn-sm" id="btn-clear-freeze">${escapeHtml(t('freeze.clear'))}</button>
      </div>
    ` : ''}

    ${lowStockMeds.length > 0 ? `
      <div class="alert-box" style="background:var(--warning-bg);color:var(--warning);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
        <span style="display:inline-flex;align-items:center;gap:8px">
          ${icon('pill', 17)}
          <strong>${escapeHtml(t('inv.low_badge'))}</strong>
          ${escapeHtml(lowStockMeds[0].habit_title)} — ${escapeHtml(t('inv.left', { n: lowStockMeds[0].remaining_count, unit: lowStockMeds[0].unit_label }))}
        </span>
        <button class="btn btn-primary btn-sm" data-refill-habit="${escapeHtml(lowStockMeds[0].habit_id)}">${escapeHtml(t('inv.refill_btn'))}</button>
      </div>
    ` : ''}

    <div class="grid-4" style="margin-bottom:18px">
      <div class="stat-card">
        <span class="stat-label" style="color:#F97316">${icon('flame', 15)} ${escapeHtml(t('dash.streak'))}</span>
        <div class="stat-val">${analytics.currentStreak}<span class="stat-unit">${escapeHtml(t('dash.days'))}</span></div>
      </div>
      <div class="stat-card">
        <span class="stat-label" style="color:var(--primary)">${icon('chart', 15)} ${escapeHtml(t('dash.weekly_rate'))}</span>
        <div class="stat-val">${analytics.weeklyRate}%</div>
      </div>
      <div class="stat-card">
        <span class="stat-label" style="color:var(--cat-health)">${icon('checkSquare', 15)} ${escapeHtml(t('dash.active_habits'))}</span>
        <div class="stat-val">${analytics.activeHabitsCount}</div>
      </div>
      <div class="stat-card">
        <span class="stat-label" style="color:var(--cat-routine)">${icon('trophy', 15)} ${escapeHtml(t('insights.total_done'))}</span>
        <div class="stat-val">${analytics.totalDone}</div>
      </div>
    </div>

    <div class="coach-card ${escapeHtml(coaching.tone)}">
      <div class="coach-icon">${icon(coachIcon, 20)}</div>
      <div style="flex:1">
        <p class="coach-msg">${escapeHtml(t(coaching.key))}</p>
        <p class="coach-tip">${escapeHtml(t(coaching.tipKey))}</p>
      </div>
      ${!freezeActive ? `<button class="btn btn-secondary btn-sm" id="btn-freeze-streak" title="${escapeHtml(t('freeze.sub'))}">${icon('snowflake', 14)} ${escapeHtml(t('freeze.activate'))}</button>` : ''}
    </div>

    <div class="grid-dash">
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${icon('calendar', 18)} ${escapeHtml(t('dash.today_schedule'))}</h3>
            <p class="card-sub">${escapeHtml(data.date)}</p>
          </div>
          <button class="btn btn-secondary btn-sm" data-nav="habits">${escapeHtml(t('dash.view_all'))}</button>
        </div>
        ${scheduleHtml}
      </div>

      <div style="display:flex;flex-direction:column;gap:18px">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">${icon('bell', 18)} ${escapeHtml(t('dash.pending_checkins'))}</h3>
              <p class="card-sub">${escapeHtml(t('dash.dual_stage_sub'))}</p>
            </div>
          </div>
          ${nextAlarm && deliveredNotifs.length === 0 ? `
            <div class="next-ring-card">
              <div style="width:34px;height:34px;border-radius:11px;background:var(--primary);color:var(--primary-text);display:grid;place-items:center;flex-shrink:0">${icon('clock', 17)}</div>
              <div style="min-width:0">
                <div class="next-ring-title">${escapeHtml(t('notif.next_ring'))}: ${escapeHtml(nextAlarm.fireTimeLabel)} (${escapeHtml(formatCountdown(nextAlarm.fireAtMs - Date.now()))})</div>
                <div class="next-ring-sub">${escapeHtml(nextAlarm.habitTitle)} · ${escapeHtml(t(`notif.stage_${nextAlarm.stage}`))}</div>
              </div>
            </div>
          ` : ''}
          ${deliveredNotifs.slice(0, 2).map((n) => `
            <div class="os-notif stage-${escapeHtml(n.stage)}" style="box-shadow:none;background:var(--bg)">
              <div class="os-notif-top">
                <span class="os-notif-app">${icon('bell', 13)} ${escapeHtml(t(`notif.stage_${n.stage}`))}</span>
                <button class="icon-btn" style="width:26px;height:26px" data-speak-text="${escapeHtml(n.body)}" title="Read aloud">${icon('volume', 14)}</button>
              </div>
              <div class="os-notif-title">${escapeHtml(n.title)}</div>
              <div class="os-notif-body">${escapeHtml(n.body)}</div>
              ${n.habit_id && (n.stage === 'pre' || n.stage === 'post') ? `
                <div class="os-notif-actions">
                  <button class="os-act-btn done" data-notif-action="done" data-notif-id="${escapeHtml(n.id)}">${escapeHtml(t('notif.action_done'))}</button>
                  <button class="os-act-btn not_done" data-notif-action="not_done" data-notif-id="${escapeHtml(n.id)}">${escapeHtml(t('notif.action_not_done'))}</button>
                  <button class="os-act-btn snooze" data-notif-action="snooze" data-notif-id="${escapeHtml(n.id)}">${escapeHtml(t('notif.action_snooze'))}</button>
                </div>
              ` : ''}
            </div>
          `).join('') || `<p class="card-sub" style="margin-bottom:10px">${escapeHtml(t('notif.empty'))}</p>`}
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn btn-primary btn-sm" id="dash-btn-ics">${icon('calendar', 14)} ${escapeHtml(t('notif.calendar_export'))}</button>
            <button class="btn btn-secondary btn-sm" data-open-shade="1">${icon('bell', 14)} ${escapeHtml(t('dash.simulate_notif'))}</button>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">${icon('target', 18)} ${escapeHtml(t('dash.goal_snapshot'))}</h3>
            <button class="btn btn-ghost btn-sm" data-nav="goals">${escapeHtml(t('dash.view_all'))}</button>
          </div>
          ${goals.length === 0 ? `<p class="card-sub">${escapeHtml(t('goals.empty'))}</p>` : goals.map((g) => `
            <div style="margin-bottom:14px">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:5px">
                <strong style="font-size:13.5px">${escapeHtml(g.title)}</strong>
                <span class="chip chip-muted">${escapeHtml(t(`goals.horizon_${g.horizon}`))}</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill" style="width:${g.completionRate}%;background:${escapeHtml(g.color || 'var(--primary)')}"></div>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--text-muted);margin-top:4px">
                <span>${g.completionRate}% ${escapeHtml(t('goals.consistency'))}</span>
                <span>${escapeHtml(t('goals.days_left', { n: g.remainingDays }))}</span>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;
}
