import { escapeHtml, icon } from '../icons.js';
import { getLang, t } from '../i18n.js';
import { getNotificationPermission, buildTodayAlarmPlan, formatCountdown, isNativeAndroidApk } from '../notifications.js';

export function renderHabitModal(habit = null, goals = [], allHabits = []) {
  const isEdit = Boolean(habit);
  const h = habit || {
    title: '', category: 'health', frequency: 'daily',
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6], dayOfMonth: 1, timesOfDay: ['08:00'],
    preReminderMin: 10, postFollowupMin: 15, reminderEnabled: true,
    isCritical: false, shareWithMentor: true, anchorHabitId: '', notes: '', goalId: '',
    inventory: { remainingCount: 30, lowStockThreshold: 5, unitLabel: 'tablets' }
  };
  const times = h.timesOfDay?.length ? h.timesOfDay : ['08:00'];
  const inv = h.inventory || { remainingCount: 30, lowStockThreshold: 5, unitLabel: 'tablets' };
  const stackOptions = (allHabits || []).filter((x) => x.id !== h.id);

  return `
    <div class="modal-backdrop" data-close-modal="1">
      <div class="modal" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h2>${escapeHtml(isEdit ? t('modal.edit_habit') : t('modal.add_habit'))}</h2>
          <button class="icon-btn" data-close-modal="1">${icon('x', 20)}</button>
        </div>
        <form id="habit-form" data-habit-id="${escapeHtml(h.id || '')}">
          <div class="field">
            <label>${escapeHtml(t('modal.title'))}</label>
            <div style="display:flex;gap:8px;align-items:center">
              <input id="habit-title-input" name="title" class="input" required maxlength="120" value="${escapeHtml(h.title)}" placeholder="${escapeHtml(t('modal.title_ph'))}" />
              <button type="button" class="btn btn-secondary" id="btn-voice-habit" style="padding:0 12px;flex-shrink:0" title="${escapeHtml(t('voice.speak_habit'))}">
                ${icon('mic', 18)}
              </button>
            </div>
          </div>

          <div class="form-row">
            <div class="field">
              <label>${escapeHtml(t('modal.category'))}</label>
              <select name="category" class="select" id="habit-cat-select">
                ${['general', 'routine', 'medicine', 'health', 'diet'].map((c) => `
                  <option value="${c}" ${h.category === c ? 'selected' : ''}>${escapeHtml(t(`cat.${c}`))}</option>
                `).join('')}
              </select>
            </div>
            <div class="field">
              <label>${escapeHtml(t('modal.frequency'))}</label>
              <select name="frequency" class="select" id="habit-freq-select">
                ${['daily', 'weekly', 'monthly', 'custom'].map((f) => `
                  <option value="${f}" ${h.frequency === f ? 'selected' : ''}>${escapeHtml(t(`freq.${f}`))}</option>
                `).join('')}
              </select>
            </div>
          </div>

          <div id="med-inventory-wrap" style="border:1px solid var(--border);border-radius:14px;padding:12px;margin-bottom:14px;background:var(--bg);${h.category === 'medicine' ? '' : 'display:none'}">
            <strong style="font-size:12.5px;display:block;margin-bottom:8px;color:var(--cat-medicine)">${icon('pill', 13)} Smart Refill Tracking</strong>
            <div class="grid-3" style="gap:8px">
              <div class="field" style="margin:0">
                <label style="font-size:11.5px">${escapeHtml(t('inv.remaining'))}</label>
                <input name="remainingCount" type="number" min="0" max="1000" class="input" style="min-height:38px" value="${inv.remainingCount ?? 30}" />
              </div>
              <div class="field" style="margin:0">
                <label style="font-size:11.5px">${escapeHtml(t('inv.threshold'))}</label>
                <input name="lowStockThreshold" type="number" min="1" max="100" class="input" style="min-height:38px" value="${inv.lowStockThreshold ?? 5}" />
              </div>
              <div class="field" style="margin:0">
                <label style="font-size:11.5px">${escapeHtml(t('inv.unit'))}</label>
                <input name="unitLabel" class="input" style="min-height:38px" value="${escapeHtml(inv.unitLabel || 'tablets')}" />
              </div>
            </div>
          </div>

          <div class="field" id="habit-days-wrap" style="${h.frequency === 'weekly' || h.frequency === 'custom' ? '' : 'display:none'}">
            <label>${escapeHtml(t('modal.days'))}</label>
            <div class="day-picker">
              ${[0,1,2,3,4,5,6].map((d) => `
                <button type="button" class="day-btn ${(h.daysOfWeek || []).includes(d) ? 'active' : ''}" data-day-toggle="${d}">${escapeHtml(t(`day.${d}`))}</button>
              `).join('')}
            </div>
          </div>

          <div class="field" id="habit-dom-wrap" style="${h.frequency === 'monthly' ? '' : 'display:none'}">
            <label>${escapeHtml(t('modal.day_of_month'))}</label>
            <input name="dayOfMonth" type="number" min="1" max="31" class="input" value="${h.dayOfMonth || 1}" />
          </div>

          <div class="field">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <label>${escapeHtml(t('modal.times'))}</label>
              <button type="button" id="btn-add-time" style="color:var(--primary);font-size:12.5px;font-weight:700">${escapeHtml(t('modal.add_time'))}</button>
            </div>
            <div id="times-container" style="display:flex;flex-wrap:wrap;gap:8px">
              ${times.map((tm) => `
                <div style="display:flex;align-items:center;gap:4px">
                  <input type="time" name="timesOfDay" class="input" style="min-height:40px;width:132px" value="${escapeHtml(tm)}" required />
                </div>
              `).join('')}
            </div>
          </div>

          <div class="form-row">
            <div class="field">
              <label>${escapeHtml(t('modal.pre_reminder'))}: <strong id="m-pre-lbl">${h.preReminderMin === 0 ? t('modal.at_time') : t('modal.min_before', { n: h.preReminderMin })}</strong></label>
              <input type="range" name="preReminderMin" min="0" max="15" value="${h.preReminderMin}" id="m-pre-range" style="accent-color:var(--primary)" />
            </div>
            <div class="field">
              <label>${escapeHtml(t('modal.post_followup'))}: <strong id="m-post-lbl">${t('modal.min_after', { n: h.postFollowupMin })}</strong></label>
              <input type="range" name="postFollowupMin" min="10" max="15" value="${h.postFollowupMin}" id="m-post-range" style="accent-color:var(--primary)" />
            </div>
          </div>

          <div class="form-row">
            <div class="field">
              <label>${escapeHtml(t('modal.goal_link'))}</label>
              <select name="goalId" class="select">
                <option value="">${escapeHtml(t('modal.no_goal'))}</option>
                ${goals.map((g) => `<option value="${escapeHtml(g.id)}" ${h.goalId === g.id ? 'selected' : ''}>${escapeHtml(g.title)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label>${icon('link', 12)} ${escapeHtml(t('stack.label'))}</label>
              <select name="anchorHabitId" class="select">
                <option value="">${escapeHtml(t('stack.none'))}</option>
                ${stackOptions.map((o) => `<option value="${escapeHtml(o.id)}" ${h.anchorHabitId === o.id ? 'selected' : ''}>${escapeHtml(o.title)}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="field">
            <label>${icon('lock', 13)} ${escapeHtml(t('modal.notes'))}</label>
            <textarea name="notes" class="textarea" placeholder="${escapeHtml(t('modal.notes_ph'))}">${escapeHtml(h.notes || '')}</textarea>
          </div>

          <label class="checkbox-row">
            <input type="checkbox" name="reminderEnabled" ${h.reminderEnabled !== false ? 'checked' : ''} />
            <span>${escapeHtml(t('modal.reminders_on'))}</span>
          </label>
          <label class="checkbox-row">
            <input type="checkbox" name="isCritical" ${h.isCritical ? 'checked' : ''} />
            <span>${escapeHtml(t('modal.critical'))}</span>
          </label>
          <label class="checkbox-row">
            <input type="checkbox" name="shareWithMentor" ${h.shareWithMentor !== false ? 'checked' : ''} />
            <span>${escapeHtml(t('privacy.share_habit'))}</span>
          </label>

          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" data-close-modal="1">${escapeHtml(t('modal.cancel'))}</button>
            <button type="submit" class="btn btn-primary">${escapeHtml(t('modal.save'))}</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

export function renderGoalModal(habits = []) {
  return `
    <div class="modal-backdrop" data-close-modal="1">
      <div class="modal" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h2>${escapeHtml(t('goals.new'))}</h2>
          <button class="icon-btn" data-close-modal="1">${icon('x', 20)}</button>
        </div>
        <form id="goal-form">
          <div class="field">
            <label>${escapeHtml(t('goals.goal_title'))}</label>
            <input name="title" class="input" required placeholder="${escapeHtml(t('goals.goal_title_ph'))}" />
          </div>
          <div class="form-row">
            <div class="field">
              <label>${escapeHtml(t('modal.category'))}</label>
              <select name="category" class="select">
                ${['health', 'medicine', 'diet', 'routine', 'general'].map((c) => `<option value="${c}">${escapeHtml(t(`cat.${c}`))}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label>${escapeHtml(t('goals.time_elapsed'))}</label>
              <select name="horizon" class="select" id="goal-horizon-select">
                <option value="1m">${escapeHtml(t('goals.horizon_1m'))}</option>
                <option value="3m" selected>${escapeHtml(t('goals.horizon_3m'))}</option>
                <option value="6m">${escapeHtml(t('goals.horizon_6m'))}</option>
                <option value="custom">${escapeHtml(t('goals.horizon_custom'))}</option>
              </select>
            </div>
          </div>
          <div class="form-row">
            <div class="field" id="goal-custom-days" style="display:none">
              <label>${escapeHtml(t('goals.duration_days'))}</label>
              <input name="durationDays" type="number" min="7" max="730" class="input" value="45" />
            </div>
            <div class="field">
              <label>${escapeHtml(t('goals.target_rate'))}</label>
              <input name="targetRate" type="number" min="40" max="100" class="input" value="85" />
            </div>
          </div>
          ${habits.length ? `
            <div class="field">
              <label>${escapeHtml(t('habits.title'))}</label>
              <div style="max-height:150px;overflow-y:auto;border:1px solid var(--border);border-radius:12px;padding:8px 12px">
                ${habits.map((h) => `
                  <label class="checkbox-row">
                    <input type="checkbox" name="habitIds" value="${escapeHtml(h.id)}" />
                    <span>${escapeHtml(h.title)}</span>
                  </label>
                `).join('')}
              </div>
            </div>
          ` : ''}
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" data-close-modal="1">${escapeHtml(t('modal.cancel'))}</button>
            <button type="submit" class="btn btn-primary">${escapeHtml(t('goals.save'))}</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

export function renderOnboardingModal() {
  const lang = getLang();
  return `
    <div class="modal-backdrop">
      <div class="modal" role="dialog" aria-modal="true">
        <div style="text-align:center;margin-bottom:16px">
          <div style="width:54px;height:54px;border-radius:18px;background:var(--primary-soft);color:var(--primary);display:grid;place-items:center;margin:0 auto 12px">
            ${icon('sparkle', 26)}
          </div>
          <h2 style="margin:0;font-size:22px;font-weight:800">${escapeHtml(t('onboard.title'))}</h2>
          <p class="card-sub">${escapeHtml(t('onboard.subtitle'))}</p>
        </div>
        <form id="onboarding-form">
          <div class="field">
            <label>${escapeHtml(t('onboard.language'))}</label>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">
              <button type="button" class="btn ${lang === 'en' ? 'btn-primary' : 'btn-secondary'}" data-lang="en">English</button>
              <button type="button" class="btn ${lang === 'hi' ? 'btn-primary' : 'btn-secondary'}" data-lang="hi">हिन्दी</button>
              <button type="button" class="btn ${lang === 'mr' ? 'btn-primary' : 'btn-secondary'}" data-lang="mr">मराठी</button>
            </div>
          </div>
          <div class="field">
            <label>${escapeHtml(t('onboard.pre_label'))}</label>
            <input name="defaultPreReminderMin" type="range" min="0" max="15" value="10" style="accent-color:var(--primary)" />
          </div>
          <div class="field">
            <label>${escapeHtml(t('onboard.post_label'))}</label>
            <input name="defaultPostFollowupMin" type="range" min="10" max="15" value="15" style="accent-color:var(--primary)" />
          </div>
          <button type="submit" class="btn btn-primary btn-block" style="margin-top:8px">${escapeHtml(t('onboard.finish'))}</button>
        </form>
      </div>
    </div>
  `;
}

export function renderNotificationShade(notifications = [], schedule = []) {
  const perm = getNotificationPermission();
  const isNative = isNativeAndroidApk();
  const canExact = isNative ? (window.NityaNative?.canScheduleExactAlarms ? window.NityaNative.canScheduleExactAlarms() : true) : true;
  // ONLY show currently ringing/delivered alerts — NEVER flood future or past ones!
  const ringing = notifications.filter((n) => n.status === 'delivered');
  const now = Date.now();
  const upcoming = buildTodayAlarmPlan(schedule).filter((p) => p.fireAtMs > now);
  const nextAlarm = upcoming[0] || null;

  return `
    <div class="shade-backdrop" data-close-shade="1">
      <div class="shade-drawer" role="dialog" aria-label="${escapeHtml(t('notif.title'))}">
        <div class="modal-header" style="margin-bottom:10px">
          <div>
            <h2 style="font-size:18px">${escapeHtml(t('notif.title'))}</h2>
            <p class="card-sub">${escapeHtml(t('notif.subtitle'))}</p>
          </div>
          <button class="icon-btn" data-close-shade="1">${icon('x', 20)}</button>
        </div>

        ${isNative ? `
          <div class="alert-box alert-success" style="font-size:12px;margin-bottom:10px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
            <span>✓ Native Android AlarmManager active — rings even when NityaM is closed &amp; offline!</span>
            ${!canExact ? `<button class="btn btn-primary btn-sm" id="btn-open-exact-settings" style="min-height:28px;font-size:11px">Allow Exact Alarms</button>` : ''}
          </div>
        ` : ''}

        ${nextAlarm ? `
          <div class="next-ring-card">
            <div style="width:36px;height:36px;border-radius:12px;background:var(--primary);color:var(--primary-text);display:grid;place-items:center;flex-shrink:0">
              ${icon('clock', 18)}
            </div>
            <div style="min-width:0;flex:1">
              <div class="next-ring-title">${escapeHtml(t('notif.next_ring'))}: ${escapeHtml(nextAlarm.fireTimeLabel)} (${escapeHtml(formatCountdown(nextAlarm.fireAtMs - now))})</div>
              <div class="next-ring-sub">${escapeHtml(nextAlarm.habitTitle)} · ${escapeHtml(t(`notif.stage_${nextAlarm.stage}`))}</div>
            </div>
          </div>
        ` : ''}

        ${perm !== 'granted' ? `
          <div class="alert-box" style="background:var(--info-bg);color:var(--info);display:flex;align-items:center;justify-content:space-between;gap:8px">
            <span style="font-size:12px">${escapeHtml(t('notif.enable_browser'))}</span>
            <button class="btn btn-primary btn-sm" id="shade-enable-push" style="min-height:30px;padding:0 10px;font-size:11.5px">Enable</button>
          </div>
        ` : ''}

        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">
          <button class="btn btn-primary btn-sm" id="btn-test-ring-10s">${icon('clock', 14)} ${escapeHtml(t('notif.test_10s'))}</button>
          <button class="btn btn-secondary btn-sm" data-sim-notif="pre">${icon('bell', 14)} ${escapeHtml(t('notif.test_pre'))}</button>
          <button class="btn btn-secondary btn-sm" data-sim-notif="post">${escapeHtml(t('notif.test_post'))}</button>
        </div>

        <button class="btn btn-secondary btn-sm btn-block" id="btn-export-ics" style="margin-bottom:8px;justify-content:center">
          ${icon('calendar', 15)} ${escapeHtml(t('notif.calendar_export'))}
        </button>
        <p style="font-size:11.5px;color:var(--text-muted);margin:0 0 14px;line-height:1.45">
          ${escapeHtml(t('notif.bg_note'))}
        </p>

        <div style="flex:1">
          ${ringing.length === 0 ? `
            <div class="empty-state" style="padding:20px 12px">
              ${icon('bell', 32)}
              <p style="font-size:13px">${escapeHtml(t('notif.empty'))}</p>
            </div>
          ` : ringing.map((n) => `
            <div class="os-notif stage-${escapeHtml(n.stage)}">
              <div class="os-notif-top">
                <span class="os-notif-app">${icon('bell', 13)} ${escapeHtml(t('app.name'))} · ${escapeHtml(t(`notif.stage_${n.stage}`) || n.stage)}</span>
                <button class="icon-btn" style="width:26px;height:26px" data-speak-text="${escapeHtml(n.body)}" title="Read aloud">${icon('volume', 14)}</button>
              </div>
              <div class="os-notif-title">${escapeHtml(n.title)}</div>
              <div class="os-notif-body">${escapeHtml(n.body)}</div>
              ${(n.stage === 'pre' || n.stage === 'post') ? `
                <div class="os-notif-actions">
                  <button class="os-act-btn done" data-notif-action="done" data-notif-id="${escapeHtml(n.id)}">✓ ${escapeHtml(t('notif.action_done'))}</button>
                  <button class="os-act-btn not_done" data-notif-action="not_done" data-notif-id="${escapeHtml(n.id)}">✕ ${escapeHtml(t('notif.action_not_done'))}</button>
                  <button class="os-act-btn snooze" data-notif-action="snooze" data-notif-id="${escapeHtml(n.id)}">⏱ ${escapeHtml(t('notif.action_snooze'))}</button>
                  <button class="os-act-btn" data-notif-action="skip" data-notif-id="${escapeHtml(n.id)}">${escapeHtml(t('notif.action_skip'))}</button>
                </div>
              ` : ''}
            </div>
          `).join('')}

          ${upcoming.length > 0 ? `
            <div style="margin-top:16px">
              <div style="font-size:12px;font-weight:800;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.04em;margin-bottom:6px">
                ${escapeHtml(t('notif.upcoming_today'))}
              </div>
              <div class="upcoming-list">
                ${upcoming.slice(0, 6).map((u) => `
                  <div class="upcoming-row">
                    <div style="min-width:0">
                      <strong style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(u.habitTitle)}</strong>
                      <span style="color:var(--text-muted);font-size:11.5px">${escapeHtml(t(`notif.stage_${u.stage}`))}</span>
                    </div>
                    <span class="upcoming-time">${escapeHtml(u.fireTimeLabel)}</span>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </div>

        ${ringing.length > 0 ? `
          <button class="btn btn-secondary btn-block btn-sm" id="btn-dismiss-all-notifs" style="margin-top:12px">${escapeHtml(t('notif.mark_read'))}</button>
        ` : ''}
      </div>
    </div>
  `;
}

export function renderReportModal(report) {
  const s = report.summary || {};
  return `
    <div class="modal-backdrop" data-close-modal="1">
      <div class="modal modal-lg" role="dialog" aria-modal="true">
        <div class="modal-header">
          <div>
            <h2>${escapeHtml(report.dependentName)} — ${escapeHtml(t(`mentor.freq_${report.period}`))}</h2>
            <p class="card-sub">${escapeHtml(report.periodStart)} → ${escapeHtml(report.periodEnd)}</p>
          </div>
          <button class="icon-btn" data-close-modal="1">${icon('x', 20)}</button>
        </div>

        <div class="grid-3" style="margin-bottom:16px">
          <div class="stat-card">
            <span class="stat-label">${escapeHtml(t('goals.consistency'))}</span>
            <div class="stat-val" style="color:var(--primary)">${report.completionRate}%</div>
          </div>
          <div class="stat-card">
            <span class="stat-label">${escapeHtml(t('dash.streak'))}</span>
            <div class="stat-val" style="color:#F97316">${report.currentStreak}d</div>
          </div>
          <div class="stat-card">
            <span class="stat-label">${escapeHtml(t('mentor.missed_meds'))}</span>
            <div class="stat-val" style="color:${(s.missedMedicinesCount || 0) > 0 ? 'var(--danger)' : 'var(--success)'}">${s.missedMedicinesCount || 0}</div>
          </div>
        </div>

        ${s.encouragement ? `<div class="alert-box alert-success">${escapeHtml(s.encouragement)}</div>` : ''}

        ${(s.categoryBreakdown || []).length ? `
          <h4 style="margin:14px 0 8px">${escapeHtml(t('insights.category_breakdown'))}</h4>
          ${s.categoryBreakdown.map((c) => `
            <div style="margin-bottom:10px">
              <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700;margin-bottom:4px">
                <span>${escapeHtml(t(`cat.${c.category}`))}</span>
                <span>${c.done}/${c.scheduled} (${c.rate}%)</span>
              </div>
              <div class="progress-track"><div class="progress-fill" style="width:${c.rate}%"></div></div>
            </div>
          `).join('')}
        ` : ''}

        <h4 style="margin:16px 0 8px">${escapeHtml(t('mentor.missed_items'))}</h4>
        ${(s.missedItems || []).length === 0 ? `<p class="card-sub">${escapeHtml(t('insights.no_missed_meds'))}</p>` : `
          <div class="habit-list">
            ${s.missedItems.map((m) => `
              <div class="habit-row" style="padding:10px 14px">
                <div class="habit-body">
                  <strong>${escapeHtml(m.title)}</strong>
                  <div class="habit-meta">${escapeHtml(m.date)} · ${escapeHtml(m.time)} · ${escapeHtml(t(`cat.${m.category}`))}</div>
                </div>
                ${m.isCritical ? `<span class="chip chip-critical">${escapeHtml(t('dash.critical_med'))}</span>` : ''}
              </div>
            `).join('')}
          </div>
        `}

        <div class="modal-footer">
          <button class="btn btn-secondary" id="btn-print-report">${icon('printer', 16)} ${escapeHtml(t('mentor.print_report'))}</button>
          <button class="btn btn-primary" data-close-modal="1">Done</button>
        </div>
      </div>
    </div>
  `;
}

// Quick Reason Tags Modal when marking Not Done
export function renderReasonModal({ habitId, scheduledTime, logDate, notifId = '' }) {
  const reasons = ['too_busy', 'forgot', 'unwell', 'out_of_stock'];
  return `
    <div class="modal-backdrop" data-close-modal="1">
      <div class="modal" style="max-width:400px" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h2>${escapeHtml(t('reason.title'))}</h2>
          <button class="icon-btn" data-close-modal="1">${icon('x', 20)}</button>
        </div>
        <div class="grid-2" style="gap:10px;margin-bottom:14px">
          ${reasons.map((r) => `
            <button class="btn btn-secondary" data-pick-reason="${r}"
              data-habit-id="${escapeHtml(habitId || '')}"
              data-log-time="${escapeHtml(scheduledTime || '08:00')}"
              data-log-date="${escapeHtml(logDate || '')}"
              data-notif-id="${escapeHtml(notifId)}">
              ${escapeHtml(t(`reason.${r}`))}
            </button>
          `).join('')}
        </div>
        <button class="btn btn-danger btn-block" data-pick-reason=""
          data-habit-id="${escapeHtml(habitId || '')}"
          data-log-time="${escapeHtml(scheduledTime || '08:00')}"
          data-log-date="${escapeHtml(logDate || '')}"
          data-notif-id="${escapeHtml(notifId)}">
          ${escapeHtml(t('notif.action_not_done'))} (Skip reason)
        </button>
      </div>
    </div>
  `;
}

// Doctor-Ready 1-Month / 3-Month Adherence PDF Report Modal
export function renderDoctorReportModal(report) {
  return `
    <div class="modal-backdrop" data-close-modal="1">
      <div class="modal modal-lg" role="dialog" aria-modal="true">
        <div class="modal-header">
          <div>
            <h2>${escapeHtml(t('doctor.title'))}</h2>
            <p class="card-sub">${escapeHtml(report.patientName)} (${escapeHtml(report.patientEmail)}) · ${escapeHtml(report.periodStart)} → ${escapeHtml(report.periodEnd)}</p>
          </div>
          <button class="icon-btn" data-close-modal="1">${icon('x', 20)}</button>
        </div>

        <div class="grid-3" style="margin-bottom:16px">
          <div class="stat-card"><span class="stat-label">${escapeHtml(t('goals.consistency'))}</span><div class="stat-val" style="color:var(--primary)">${report.overallRate}%</div></div>
          <div class="stat-card"><span class="stat-label">${escapeHtml(t('dash.streak'))}</span><div class="stat-val" style="color:#F97316">${report.currentStreak}d</div></div>
          <div class="stat-card"><span class="stat-label">${escapeHtml(t('insights.best_streak'))}</span><div class="stat-val">${report.bestStreak}d</div></div>
        </div>

        <h4 style="margin:14px 0 8px">${escapeHtml(t('cat.medicine'))}</h4>
        <div style="overflow-x:auto">
          <table style="width:100%;border-collapse:collapse;font-size:13px">
            <thead>
              <tr style="border-bottom:2px solid var(--border);text-align:left">
                <th style="padding:8px">Medicine</th>
                <th style="padding:8px">Schedule</th>
                <th style="padding:8px">Adherence</th>
                <th style="padding:8px">Stock Left</th>
              </tr>
            </thead>
            <tbody>
              ${(report.medicines || []).map((m) => `
                <tr style="border-bottom:1px solid var(--border)">
                  <td style="padding:8px"><strong>${escapeHtml(m.title)}</strong>${m.isCritical ? ' <span class="chip chip-critical">Critical</span>' : ''}</td>
                  <td style="padding:8px">${escapeHtml((m.timesOfDay || []).join(', '))}</td>
                  <td style="padding:8px"><strong>${m.adherenceRate}%</strong> (${m.doneCount}/${m.loggedCount})</td>
                  <td style="padding:8px">${m.inventory ? `${m.inventory.remainingCount} ${escapeHtml(m.inventory.unitLabel)}` : '—'}</td>
                </tr>
              `).join('') || '<tr><td colspan="4" style="padding:10px;color:var(--text-muted)">No medicines recorded.</td></tr>'}
            </tbody>
          </table>
        </div>

        <h4 style="margin:16px 0 8px">${escapeHtml(t('insights.missed_reasons'))}</h4>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">
          ${(report.missedReasons || []).map((r) => `
            <span class="chip chip-muted">${escapeHtml(t(`reason.${r.reason}`))}: <strong>${r.count} (${r.pct}%)</strong></span>
          `).join('')}
        </div>

        <div class="modal-footer">
          <button class="btn btn-secondary" id="btn-print-report">${icon('printer', 16)} ${escapeHtml(t('mentor.print_report'))}</button>
          <button class="btn btn-primary" data-close-modal="1">Close</button>
        </div>
      </div>
    </div>
  `;
}

// Compact Home-Screen Widget Preview Modal (one-tap remaining habits!)
export function renderWidgetModal(schedule = []) {
  const remaining = schedule.filter((s) => s.status !== 'done' && s.status !== 'skipped');
  return `
    <div class="modal-backdrop" data-close-modal="1">
      <div class="modal" style="max-width:380px;border-radius:28px" role="dialog" aria-modal="true">
        <div class="modal-header" style="margin-bottom:10px">
          <div>
            <h2 style="font-size:17px">${escapeHtml(t('widget.title'))}</h2>
            <p class="card-sub">${escapeHtml(t('widget.sub'))}</p>
          </div>
          <button class="icon-btn" data-close-modal="1">${icon('x', 20)}</button>
        </div>
        <div class="habit-list">
          ${remaining.length === 0 ? `<div class="alert-box alert-success">${escapeHtml(t('dash.all_done_title'))}</div>` : remaining.map((item) => `
            <div class="habit-row" style="padding:10px 12px;border-radius:16px">
              <button class="habit-check" style="width:36px;height:36px;border-radius:11px"
                data-widget-done="${escapeHtml(item.habitId)}"
                data-log-time="${escapeHtml(item.scheduledTime)}"
                data-log-date="${escapeHtml(item.logDate)}">${icon('check', 18)}</button>
              <div class="habit-body">
                <strong style="font-size:13.5px;display:block">${escapeHtml(item.title)}</strong>
                <span style="font-size:11.5px;color:var(--text-muted)">${escapeHtml(item.scheduledTime)} · ${escapeHtml(t(`cat.${item.category}`))}</span>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;
}

// Biometric App Lock Overlay (Fingerprint / Face ID + 6-digit PIN fallback)
export function renderLockOverlay() {
  return `
    <div class="modal-backdrop" style="z-index:200;background:var(--bg)">
      <div class="modal" style="max-width:380px;text-align:center;box-shadow:var(--shadow-lg)">
        <div style="width:62px;height:62px;border-radius:20px;background:var(--primary-soft);color:var(--primary);display:grid;place-items:center;margin:0 auto 14px">
          ${icon('fingerprint', 32)}
        </div>
        <h2 style="margin:0 0 6px;font-size:22px">${escapeHtml(t('bio.locked_title'))}</h2>
        <p class="card-sub" style="margin-bottom:18px">${escapeHtml(t('bio.enable'))}</p>
        <button class="btn btn-primary btn-block" id="btn-bio-unlock" style="margin-bottom:10px">
          ${icon('fingerprint', 18)} ${escapeHtml(t('bio.unlock_btn'))}
        </button>
        <button class="btn btn-secondary btn-block" id="btn-bio-pin-fallback">
          ${icon('lock', 16)} ${escapeHtml(t('bio.pin_fallback'))}
        </button>
      </div>
    </div>
  `;
}

// Install Mobile App / Download Android APK Modal
export function renderApkModal(canInstallPwa = false) {
  const apkUrl = 'https://github.com/anandggawali/nitya-habit-tracker/releases/latest/download/nitya-habit-tracker.apk';
  const releasesUrl = 'https://github.com/anandggawali/nitya-habit-tracker/releases';
  return `
    <div class="modal-backdrop" data-close-modal="1">
      <div class="modal" style="max-width:460px" role="dialog" aria-modal="true">
        <div class="modal-header">
          <div>
            <h2>${escapeHtml(t('apk.title'))}</h2>
            <p class="card-sub">${escapeHtml(t('apk.sub'))}</p>
          </div>
          <button class="icon-btn" data-close-modal="1">${icon('x', 20)}</button>
        </div>

        <div class="card" style="background:var(--primary-soft);border:1px solid rgba(15,118,110,0.2);padding:16px;margin-bottom:12px">
          <strong style="font-size:15px;display:flex;align-items:center;gap:8px;margin-bottom:6px;color:var(--primary)">
            ${icon('download', 18)} ${escapeHtml(t('apk.download_btn'))}
          </strong>
          <p class="card-sub" style="margin:0 0 12px">${escapeHtml(t('apk.download_note'))}</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <a class="btn btn-primary btn-sm" href="${apkUrl}" target="_blank" rel="noopener noreferrer">${icon('download', 15)} ${escapeHtml(t('apk.download_btn'))} (.apk)</a>
            <a class="btn btn-secondary btn-sm" href="${releasesUrl}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('apk.releases_link'))}</a>
          </div>
        </div>

        <div class="card" style="padding:14px 16px;margin-bottom:12px">
          <strong style="font-size:14px;display:block;margin-bottom:4px">${escapeHtml(t('apk.pwa_btn'))}</strong>
          <p class="card-sub" style="margin:0 0 10px">${escapeHtml(t('apk.pwa_note'))}</p>
          <button class="btn btn-secondary btn-sm btn-block" id="btn-trigger-pwa-install" ${canInstallPwa ? '' : 'disabled'}>
            ${icon('sparkle', 15)} ${escapeHtml(canInstallPwa ? t('apk.pwa_btn') : 'Open in Chrome / Edge Menu → Install App')}
          </button>
        </div>

        <div class="alert-box" style="background:var(--info-bg);color:var(--info);margin:0;font-size:12.5px">
          ${escapeHtml(t('apk.ios_note'))}
        </div>
      </div>
    </div>
  `;
}
