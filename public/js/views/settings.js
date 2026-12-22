import { escapeHtml, icon } from '../icons.js';
import { getLang, t } from '../i18n.js';
import { getNotificationPermission } from '../notifications.js';

export function renderSettingsView(user, sessions = [], currentTheme = 'light') {
  const lang = getLang();
  const perm = getNotificationPermission();
  const today = new Date().toISOString().slice(0, 10);
  const freezeActive = user.streakFreezeUntil && user.streakFreezeUntil >= today;

  return `
    <div class="page-head">
      <div>
        <h2>${escapeHtml(t('settings.title'))}</h2>
        <p>${escapeHtml(user.email)}</p>
      </div>
      <button type="button" class="btn btn-secondary" data-logout="1">
        ${icon('logout', 16)} ${escapeHtml(t('nav.sign_out'))}
      </button>
    </div>

    <div class="grid-2">
      <div style="display:flex;flex-direction:column;gap:18px">
        <div class="card">
          <h3 class="card-title" style="margin-bottom:14px">${icon('globe', 18)} ${escapeHtml(t('settings.language'))}</h3>
          <p class="card-sub" style="margin-bottom:12px">${escapeHtml(t('settings.language_desc'))}</p>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">
            <button class="btn ${lang === 'en' ? 'btn-primary' : 'btn-secondary'}" data-lang="en">English</button>
            <button class="btn ${lang === 'hi' ? 'btn-primary' : 'btn-secondary'}" data-lang="hi">हिन्दी</button>
            <button class="btn ${lang === 'mr' ? 'btn-primary' : 'btn-secondary'}" data-lang="mr">मराठी</button>
          </div>
        </div>

        <div class="card">
          <h3 class="card-title" style="margin-bottom:14px">${icon('sun', 18)} ${escapeHtml(t('settings.appearance'))}</h3>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <button class="btn ${currentTheme === 'light' ? 'btn-primary' : 'btn-secondary'}" data-set-theme="light">${icon('sun', 16)} ${escapeHtml(t('settings.theme_light'))}</button>
            <button class="btn ${currentTheme === 'dark' ? 'btn-primary' : 'btn-secondary'}" data-set-theme="dark">${icon('moon', 16)} ${escapeHtml(t('settings.theme_dark'))}</button>
          </div>
        </div>

        <div class="card">
          <h3 class="card-title" style="margin-bottom:14px">${icon('bell', 18)} ${escapeHtml(t('settings.reminders'))}</h3>
          <form id="settings-form">
            <div class="field">
              <label>${escapeHtml(t('settings.name'))}</label>
              <input name="name" class="input" value="${escapeHtml(user.name)}" required />
            </div>
            <div class="field">
              <label>${escapeHtml(t('settings.pre_min'))}: <strong id="lbl-pre-min">${user.defaultPreReminderMin} min</strong></label>
              <input name="defaultPreReminderMin" type="range" min="0" max="15" value="${user.defaultPreReminderMin}" style="width:100%;accent-color:var(--primary)" id="range-pre-min" />
            </div>
            <div class="field">
              <label>${escapeHtml(t('settings.post_min'))}: <strong id="lbl-post-min">${user.defaultPostFollowupMin} min</strong></label>
              <input name="defaultPostFollowupMin" type="range" min="10" max="15" value="${user.defaultPostFollowupMin}" style="width:100%;accent-color:var(--primary)" id="range-post-min" />
            </div>

            <div class="divider"></div>
            <strong style="font-size:13.5px;display:block;margin-bottom:6px">${icon('moon', 14)} ${escapeHtml(t('quiet.title'))}</strong>
            <label class="checkbox-row">
              <input type="checkbox" name="quietHoursEnabled" ${user.quietHoursEnabled !== false ? 'checked' : ''} />
              <span>${escapeHtml(t('quiet.enable'))}</span>
            </label>
            <div class="form-row">
              <div class="field">
                <label>${escapeHtml(t('quiet.start'))}</label>
                <input type="time" name="quietStart" class="input" value="${escapeHtml(user.quietStart || '22:30')}" />
              </div>
              <div class="field">
                <label>${escapeHtml(t('quiet.end'))}</label>
                <input type="time" name="quietEnd" class="input" value="${escapeHtml(user.quietEnd || '06:30')}" />
              </div>
            </div>
            <label class="checkbox-row">
              <input type="checkbox" name="criticalBypassQuiet" ${user.criticalBypassQuiet !== false ? 'checked' : ''} />
              <span>${escapeHtml(t('quiet.bypass'))}</span>
            </label>
            <label class="checkbox-row">
              <input type="checkbox" name="voiceReadAloud" ${user.voiceReadAloud ? 'checked' : ''} />
              <span>${icon('volume', 14)} ${escapeHtml(t('voice.read_aloud'))}</span>
            </label>

            <div class="divider"></div>
            <label class="checkbox-row">
              <input type="checkbox" name="shareMedicineDetails" ${user.shareMedicineDetails ? 'checked' : ''} />
              <span>${escapeHtml(t('settings.consent_meds'))}</span>
            </label>
            <label class="checkbox-row" style="margin-bottom:12px">
              <input type="checkbox" name="shareHealthNotes" ${user.shareHealthNotes ? 'checked' : ''} />
              <span>${escapeHtml(t('settings.consent_notes'))}</span>
            </label>
            <button type="submit" class="btn btn-primary btn-block">${escapeHtml(t('settings.save_profile'))}</button>
          </form>
          <div class="divider"></div>
          <button class="btn btn-secondary btn-block" id="btn-enable-push" ${perm === 'granted' ? 'disabled' : ''}>
            ${icon('bell', 16)} ${escapeHtml(perm === 'granted' ? t('notif.enabled') : t('notif.enable_browser'))}
          </button>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:18px">
        <div class="card" style="border-left:4px solid var(--primary)">
          <h3 class="card-title" style="margin-bottom:8px">${icon('download', 18)} ${escapeHtml(t('apk.title'))}</h3>
          <p class="card-sub" style="margin-bottom:12px">${escapeHtml(t('apk.sub'))}</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <a class="btn btn-primary btn-sm" href="https://github.com/anandggawali/nitya-habit-tracker/releases/latest/download/nitya-habit-tracker.apk" target="_blank" rel="noopener noreferrer">${icon('download', 15)} ${escapeHtml(t('apk.download_btn'))}</a>
            <button class="btn btn-secondary btn-sm" data-open-apk="1">${escapeHtml(t('apk.pwa_btn'))}</button>
          </div>
        </div>

        <div class="card">
          <h3 class="card-title" style="margin-bottom:10px">${icon('fingerprint', 18)} ${escapeHtml(t('bio.title'))}</h3>
          <p class="card-sub" style="margin-bottom:12px">${escapeHtml(t('bio.enable'))}</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn ${user.biometricEnabled ? 'btn-danger' : 'btn-primary'} btn-sm" id="btn-toggle-biometric">
              ${icon('fingerprint', 15)} ${escapeHtml(user.biometricEnabled ? 'Disable Biometric Lock' : 'Enable Biometric Lock')}
            </button>
            ${user.biometricEnabled ? `<button class="btn btn-secondary btn-sm" id="btn-lock-now">${icon('lock', 14)} Lock Now</button>` : ''}
          </div>
        </div>

        <div class="card">
          <h3 class="card-title" style="margin-bottom:8px">${icon('snowflake', 18)} ${escapeHtml(t('freeze.title'))}</h3>
          <p class="card-sub" style="margin-bottom:12px">${escapeHtml(t('freeze.sub'))}</p>
          ${freezeActive ? `
            <div class="alert-box" style="background:var(--info-bg);color:var(--info)">${escapeHtml(t('freeze.active', { date: user.streakFreezeUntil }))}</div>
            <button class="btn btn-secondary btn-sm" id="btn-clear-freeze">${escapeHtml(t('freeze.clear'))}</button>
          ` : `
            <button class="btn btn-secondary btn-sm" id="btn-freeze-streak">${icon('snowflake', 14)} ${escapeHtml(t('freeze.activate'))}</button>
          `}
        </div>

        <div class="card">
          <h3 class="card-title" style="margin-bottom:10px">${icon('shield', 18)} ${escapeHtml(t('settings.privacy_title'))}</h3>
          <div class="alert-box alert-success" style="display:flex;align-items:center;gap:8px">
            ${icon('lock', 17)} <span>${escapeHtml(t('settings.enc_status'))}</span>
          </div>
          <p style="font-size:13.5px;color:var(--text-secondary);margin:0 0 10px">${escapeHtml(t('settings.enc_desc'))}</p>
          <p style="font-size:13.5px;color:var(--text-secondary);margin:0 0 14px">${escapeHtml(t('settings.access_desc'))}</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap">
            <button class="btn btn-secondary btn-sm" id="btn-export-json">${icon('download', 15)} ${escapeHtml(t('settings.export'))}</button>
            <button class="btn btn-secondary btn-sm" data-open-doctor-report="30">${icon('fileText', 15)} ${escapeHtml(t('doctor.1m'))}</button>
            <button class="btn btn-danger btn-sm" id="btn-delete-account">${icon('trash', 15)} ${escapeHtml(t('settings.delete_account'))}</button>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">${icon('lock', 18)} ${escapeHtml(t('settings.sessions'))}</h3>
            ${sessions.length > 1 ? `<button class="btn btn-secondary btn-sm" id="btn-revoke-sessions">${escapeHtml(t('settings.revoke_others'))}</button>` : ''}
          </div>
          <div class="habit-list">
            ${sessions.map((s) => `
              <div class="habit-row" style="padding:10px 14px">
                <div class="habit-body">
                  <div class="habit-title-line">
                    <span class="habit-title" style="font-size:13.5px">${escapeHtml(s.device_label)}</span>
                    ${s.current ? `<span class="chip chip-success">${escapeHtml(t('settings.session_current'))}</span>` : ''}
                  </div>
                  <div class="habit-meta">${escapeHtml((s.last_seen_at || '').replace('T', ' ').slice(0, 16))}</div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    </div>
  `;
}
