import { escapeHtml, icon } from '../icons.js';
import { t } from '../i18n.js';

export function renderMentorView(data, currentUser) {
  const { inviteCode, myMentors = [], myDependents = [], reports = [] } = data;

  return `
    <div class="page-head">
      <div>
        <h2>${escapeHtml(t('mentor.title'))}</h2>
        <p>${escapeHtml(t('mentor.subtitle'))}</p>
      </div>
    </div>

    <div class="card" style="margin-bottom:18px">
      <div class="card-header" style="margin-bottom:10px">
        <div>
          <h3 class="card-title">${icon('shield', 18)} ${escapeHtml(t('mentor.your_code'))}</h3>
          <p class="card-sub">${escapeHtml(t('settings.access_desc'))}</p>
        </div>
      </div>
      <div class="code-box">
        <span class="code-value" id="my-invite-code">${escapeHtml(inviteCode)}</span>
        <button class="btn btn-primary btn-sm" data-copy-code="${escapeHtml(inviteCode)}">${icon('copy', 15)} ${escapeHtml(t('mentor.copy_code'))}</button>
      </div>
    </div>

    <div class="grid-2" style="margin-bottom:18px">
      <!-- Dependent invites mentor by email -->
      <div class="card">
        <h3 class="card-title" style="margin-bottom:14px">${icon('users', 18)} ${escapeHtml(t('mentor.invite_section'))}</h3>
        <form id="mentor-invite-form">
          <div class="field">
            <label>${escapeHtml(t('mentor.mentor_email'))}</label>
            <input name="mentorEmail" type="email" class="input" required placeholder="parent@example.com" />
          </div>
          <div class="form-row">
            <div class="field">
              <label>${escapeHtml(t('mentor.relationship'))}</label>
              <select name="relationship" class="select">
                <option value="parent">${escapeHtml(t('mentor.rel_parent'))}</option>
                <option value="caregiver">${escapeHtml(t('mentor.rel_caregiver'))}</option>
                <option value="mentor">${escapeHtml(t('mentor.rel_mentor'))}</option>
                <option value="doctor">${escapeHtml(t('mentor.rel_doctor'))}</option>
                <option value="family">${escapeHtml(t('mentor.rel_family'))}</option>
              </select>
            </div>
            <div class="field">
              <label>${escapeHtml(t('mentor.report_freq'))}</label>
              <select name="reportFrequency" class="select">
                <option value="daily">${escapeHtml(t('mentor.freq_daily'))}</option>
                <option value="weekly" selected>${escapeHtml(t('mentor.freq_weekly'))}</option>
                <option value="monthly">${escapeHtml(t('mentor.freq_monthly'))}</option>
              </select>
            </div>
          </div>
          <label class="checkbox-row">
            <input type="checkbox" name="shareMedicines" checked />
            <span>${escapeHtml(t('mentor.share_meds'))}</span>
          </label>
          <label class="checkbox-row" style="margin-bottom:10px">
            <input type="checkbox" name="shareNotes" />
            <span>${escapeHtml(t('mentor.share_notes'))}</span>
          </label>
          <button type="submit" class="btn btn-primary btn-block">${escapeHtml(t('mentor.send_invite'))}</button>
        </form>
      </div>

      <!-- Mentor links to dependent via code -->
      <div class="card">
        <h3 class="card-title" style="margin-bottom:14px">${icon('sparkle', 18)} ${escapeHtml(t('mentor.connect_by_code'))}</h3>
        <form id="mentor-code-form">
          <div class="field">
            <label>${escapeHtml(t('mentor.your_code'))}</label>
            <input name="inviteCode" type="text" class="input" required placeholder="${escapeHtml(t('mentor.code_ph'))}" style="text-transform:uppercase;letter-spacing:0.06em;font-weight:700" />
          </div>
          <div class="field">
            <label>${escapeHtml(t('mentor.relationship'))}</label>
            <select name="relationship" class="select">
              <option value="caregiver">${escapeHtml(t('mentor.rel_caregiver'))}</option>
              <option value="parent">${escapeHtml(t('mentor.rel_parent'))}</option>
              <option value="mentor">${escapeHtml(t('mentor.rel_mentor'))}</option>
              <option value="doctor">${escapeHtml(t('mentor.rel_doctor'))}</option>
            </select>
          </div>
          <button type="submit" class="btn btn-secondary btn-block">${escapeHtml(t('mentor.connect_btn'))}</button>
        </form>
        <p class="card-sub" style="margin-top:12px">
          ${icon('lock', 13)} Try sample code <strong>NT-AARV-7K2</strong> when signed in as a mentor account (approval required for privacy).
        </p>
      </div>
    </div>

    <div class="grid-2" style="margin-bottom:18px">
      <div class="card">
        <h3 class="card-title" style="margin-bottom:12px">${escapeHtml(t('mentor.my_mentors'))}</h3>
        ${myMentors.length === 0 ? `<p class="card-sub">${escapeHtml(t('mentor.no_links'))}</p>` : myMentors.map((m) => `
          <div class="habit-row" style="margin-bottom:10px;flex-wrap:wrap">
            <div class="avatar">${escapeHtml((m.mentor_name || m.mentor_email || '?')[0].toUpperCase())}</div>
            <div class="habit-body">
              <div class="habit-title-line">
                <span class="habit-title">${escapeHtml(m.mentor_name || m.mentor_email)}</span>
                <span class="chip ${m.status === 'approved' ? 'chip-success' : m.status === 'pending' ? 'chip-warning' : 'chip-muted'}">${escapeHtml(t(`status.${m.status}`))}</span>
              </div>
              <div class="habit-meta">
                <span>${escapeHtml(t(`mentor.rel_${m.relationship}`))}</span>
                <span>${escapeHtml(t(`mentor.freq_${m.report_frequency}`))}</span>
              </div>
            </div>
            <div class="habit-actions" style="flex-wrap:wrap">
              ${m.status === 'pending' && m.initiated_by === 'mentor' ? `
                <button class="btn btn-primary btn-sm" data-mentor-respond="approve" data-link-id="${escapeHtml(m.id)}">${escapeHtml(t('mentor.approve'))}</button>
                <button class="btn btn-danger btn-sm" data-mentor-respond="decline" data-link-id="${escapeHtml(m.id)}">${escapeHtml(t('mentor.decline'))}</button>
              ` : ''}
              ${m.status === 'approved' ? `
                <button class="btn btn-secondary btn-sm" data-gen-report="${escapeHtml(m.id)}" data-report-period="${escapeHtml(m.report_frequency)}">${escapeHtml(t('mentor.send_report_now'))}</button>
                <button class="btn btn-danger btn-sm" data-mentor-respond="revoke" data-link-id="${escapeHtml(m.id)}">${escapeHtml(t('mentor.revoke'))}</button>
              ` : ''}
            </div>
          </div>
        `).join('')}
      </div>

      <div class="card">
        <h3 class="card-title" style="margin-bottom:12px">${escapeHtml(t('mentor.my_dependents'))}</h3>
        ${myDependents.length === 0 ? `<p class="card-sub">${escapeHtml(t('mentor.no_links'))}</p>` : myDependents.map((d) => `
          <div class="card" style="padding:14px;background:var(--bg);margin-bottom:10px">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
              <div style="display:flex;align-items:center;gap:10px">
                <div class="avatar">${escapeHtml((d.dependent_name || '?')[0].toUpperCase())}</div>
                <div>
                  <strong style="font-size:14.5px">${escapeHtml(d.dependent_name)}</strong>
                  <div style="font-size:12px;color:var(--text-muted)">${escapeHtml(t(`mentor.rel_${d.relationship}`))} · ${escapeHtml(d.dependent_email)}</div>
                </div>
              </div>
              <span class="chip ${d.status === 'approved' ? 'chip-success' : d.status === 'pending' ? 'chip-warning' : 'chip-muted'}">${escapeHtml(t(`status.${d.status}`))}</span>
            </div>
            ${d.stats ? `
              <div class="grid-3" style="margin-top:12px;gap:8px">
                <div style="background:var(--surface);padding:10px;border-radius:12px;text-align:center">
                  <div style="font-size:11px;color:var(--text-muted)">${escapeHtml(t('dash.weekly_rate'))}</div>
                  <strong style="font-size:18px;color:var(--primary)">${d.stats.weeklyRate}%</strong>
                </div>
                <div style="background:var(--surface);padding:10px;border-radius:12px;text-align:center">
                  <div style="font-size:11px;color:var(--text-muted)">${escapeHtml(t('dash.streak'))}</div>
                  <strong style="font-size:18px;color:#F97316">${d.stats.currentStreak}d</strong>
                </div>
                <div style="background:var(--surface);padding:10px;border-radius:12px;text-align:center">
                  <div style="font-size:11px;color:var(--text-muted)">${escapeHtml(t('mentor.missed_meds'))}</div>
                  <strong style="font-size:18px;color:${d.stats.missedMedicinesCount > 0 ? 'var(--danger)' : 'var(--success)'}">${d.stats.missedMedicinesCount}</strong>
                </div>
              </div>
            ` : ''}
            <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
              ${d.status === 'pending' && d.initiated_by === 'dependent' ? `
                <button class="btn btn-primary btn-sm" data-mentor-respond="approve" data-link-id="${escapeHtml(d.id)}">${escapeHtml(t('mentor.approve'))}</button>
                <button class="btn btn-danger btn-sm" data-mentor-respond="decline" data-link-id="${escapeHtml(d.id)}">${escapeHtml(t('mentor.decline'))}</button>
              ` : ''}
              ${d.status === 'approved' ? `
                <div style="width:100%;margin-top:4px;padding-top:10px;border-top:1px solid var(--border)">
                  <div style="font-size:11.5px;font-weight:700;color:var(--text-muted);margin-bottom:6px">${escapeHtml(t('cheer.title'))}</div>
                  <div style="display:flex;gap:6px;flex-wrap:wrap">
                    <button class="btn btn-secondary btn-sm" data-send-cheer="great" data-link-id="${escapeHtml(d.id)}">👏 ${escapeHtml(t('cheer.great'))}</button>
                    <button class="btn btn-secondary btn-sm" data-send-cheer="proud" data-link-id="${escapeHtml(d.id)}">🌟 ${escapeHtml(t('cheer.proud'))}</button>
                    <button class="btn btn-secondary btn-sm" data-send-cheer="med_check" data-link-id="${escapeHtml(d.id)}">💊 ${escapeHtml(t('cheer.med_check'))}</button>
                  </div>
                </div>
                <button class="btn btn-primary btn-sm" data-gen-report="${escapeHtml(d.id)}" data-report-period="daily">Daily</button>
                <button class="btn btn-secondary btn-sm" data-gen-report="${escapeHtml(d.id)}" data-report-period="weekly">Weekly</button>
                <button class="btn btn-secondary btn-sm" data-gen-report="${escapeHtml(d.id)}" data-report-period="monthly">Monthly</button>
                <button class="btn btn-secondary btn-sm" data-open-doctor-report="30" data-doctor-user="${escapeHtml(d.dependent_id)}">${icon('fileText', 13)} ${escapeHtml(t('doctor.1m'))}</button>
                <button class="btn btn-danger btn-sm" data-mentor-respond="revoke" data-link-id="${escapeHtml(d.id)}">${escapeHtml(t('mentor.revoke'))}</button>
              ` : ''}
            </div>
          </div>
        `).join('')}
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h3 class="card-title">${icon('clipboard', 18)} ${escapeHtml(t('mentor.reports_history'))}</h3>
      </div>
      ${reports.length === 0 ? `<p class="card-sub">${escapeHtml(t('mentor.no_reports'))}</p>` : `
        <div class="habit-list">
          ${reports.map((r) => `
            <div class="habit-row" style="flex-wrap:wrap">
              <div style="width:48px;height:48px;border-radius:14px;background:var(--primary-soft);color:var(--primary);display:grid;place-items:center;font-weight:800;font-size:15px">
                ${r.completionRate}%
              </div>
              <div class="habit-body">
                <div class="habit-title-line">
                  <span class="habit-title">${escapeHtml(r.dependentName)}</span>
                  <span class="chip chip-routine">${escapeHtml(t(`mentor.freq_${r.period}`))}</span>
                  <span class="chip chip-muted">${escapeHtml(r.periodStart)} → ${escapeHtml(r.periodEnd)}</span>
                </div>
                <div class="habit-meta">
                  <span>${r.totalDone}/${r.totalScheduled} ${escapeHtml(t('status.done'))}</span>
                  <span>${icon('flame', 13)} ${r.currentStreak}d</span>
                  <span style="color:${(r.summary?.missedMedicinesCount || 0) > 0 ? 'var(--danger)' : 'var(--success)'}">
                    ${escapeHtml(t('mentor.missed_meds'))}: ${r.summary?.missedMedicinesCount || 0}
                  </span>
                </div>
              </div>
              <button class="btn btn-secondary btn-sm" data-view-report="${escapeHtml(r.id)}">${escapeHtml(t('mentor.view_report'))}</button>
            </div>
          `).join('')}
        </div>
      `}
    </div>
  `;
}
