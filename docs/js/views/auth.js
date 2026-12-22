import { escapeHtml, icon } from '../icons.js';
import { getLang, t } from '../i18n.js';

function renderPinInput(fieldName = 'pin', labelKey = 'auth.password', idPrefix = 'pin') {
  return `
    <div class="field">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <label for="${idPrefix}-0">${escapeHtml(t(labelKey))}</label>
        <button type="button" id="btn-toggle-pin" data-target-prefix="${idPrefix}" style="font-size:12px;font-weight:700;color:var(--text-muted)">
          ${escapeHtml(t('auth.pin_show'))}
        </button>
      </div>
      <div class="pin-boxes" data-pin-group="${idPrefix}">
        ${[0, 1, 2, 3, 4, 5].map((i) => `
          <input id="${idPrefix}-${i}" class="pin-digit" type="password" inputmode="numeric" pattern="[0-9]" maxlength="1"
            autocomplete="${i === 0 ? 'one-time-code' : 'off'}" aria-label="Digit ${i + 1}" required />
        `).join('')}
      </div>
      <input type="hidden" name="${fieldName}" id="${idPrefix}-hidden" />
      <span style="font-size:12px;color:var(--text-muted)">${escapeHtml(t('auth.pin_hint'))}</span>
    </div>
  `;
}

export function renderAuthView(mode = 'login', feedback = {}) {
  const lang = getLang();
  const isLogin = mode === 'login';
  const isRegister = mode === 'register';
  const isForgot = mode === 'forgot';
  const isReset = mode === 'reset';

  const heading = isLogin ? t('auth.welcome')
    : isRegister ? t('auth.create_account')
    : isForgot ? t('auth.forgot_title')
    : t('auth.reset_title');

  const sub = isLogin ? t('auth.welcome_sub')
    : isRegister ? t('auth.create_sub')
    : isForgot ? t('auth.forgot_sub')
    : '';

  return `
    <div class="auth-page">
      <div class="auth-hero">
        <div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px">
            <div style="display:flex;align-items:center;gap:10px;font-weight:800;font-size:21px">
              <div style="width:42px;height:42px;border-radius:14px;background:rgba(255,255,255,0.2);display:grid;place-items:center">
                ${icon('heart', 22)}
              </div>
              <span>${escapeHtml(t('app.name'))}</span>
            </div>
            <div class="lang-pills" style="background:rgba(255,255,255,0.16);border-color:rgba(255,255,255,0.24)">
              <button class="lang-pill ${lang === 'en' ? 'active' : ''}" data-lang="en" style="${lang !== 'en' ? 'color:#fff' : ''}">EN</button>
              <button class="lang-pill ${lang === 'hi' ? 'active' : ''}" data-lang="hi" style="${lang !== 'hi' ? 'color:#fff' : ''}">हिं</button>
              <button class="lang-pill ${lang === 'mr' ? 'active' : ''}" data-lang="mr" style="${lang !== 'mr' ? 'color:#fff' : ''}">मरा</button>
            </div>
          </div>
          <h1>${escapeHtml(t('app.tagline'))}</h1>
          <p>${escapeHtml(t('auth.welcome_sub'))}</p>
          <div class="auth-features">
            <div class="auth-feat">${icon('lock', 20)} <span>6-Digit PIN · Fast &amp; Secure Access</span></div>
            <div class="auth-feat">${icon('bell', 20)} <span>${escapeHtml(t('notif.title'))}</span></div>
            <div class="auth-feat">${icon('pill', 20)} <span>${escapeHtml(t('cat.medicine'))} · ${escapeHtml(t('cat.health'))} · ${escapeHtml(t('cat.diet'))}</span></div>
            <div class="auth-feat">${icon('globe', 20)} <span>English · हिन्दी · मराठी</span></div>
          </div>
        </div>
        <div style="font-size:12.5px;opacity:0.82;display:flex;align-items:center;gap:8px;margin-top:24px">
          ${icon('shield', 16)} ${escapeHtml(t('auth.security_badge'))}
        </div>
      </div>

      <div class="auth-form-side">
        <div class="auth-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
            <h2 style="margin:0;font-size:23px;font-weight:800;letter-spacing:-0.02em">${escapeHtml(heading)}</h2>
          </div>
          ${sub ? `<p class="card-sub" style="margin-bottom:18px">${escapeHtml(sub)}</p>` : ''}

          ${feedback.error ? `<div class="alert-box alert-error">${escapeHtml(feedback.error)}</div>` : ''}
          ${feedback.success ? `<div class="alert-box alert-success">${escapeHtml(feedback.success)}</div>` : ''}
          ${feedback.demoToken ? `
            <div class="alert-box" style="background:var(--info-bg);color:var(--info);word-break:break-all">
              <strong>Demo Reset Token:</strong> ${escapeHtml(feedback.demoToken)}
            </div>` : ''}

          <form id="auth-form" data-mode="${mode}">
            ${isRegister ? `
              <div class="field">
                <label for="auth-name">${escapeHtml(t('auth.name'))}</label>
                <input id="auth-name" name="name" type="text" class="input" required placeholder="Priya Patil" autocomplete="name" />
              </div>
            ` : ''}

            ${!isReset ? `
              <div class="field">
                <label for="auth-email">${escapeHtml(t('auth.email'))}</label>
                <input id="auth-email" name="email" type="email" class="input" required placeholder="you@example.com" autocomplete="email" />
              </div>
            ` : ''}

            ${isReset ? `
              <div class="field">
                <label for="auth-token">${escapeHtml(t('auth.reset_token'))}</label>
                <input id="auth-token" name="token" type="text" class="input" required value="${escapeHtml(feedback.demoToken || '')}" />
              </div>
              ${renderPinInput('newPin', 'auth.new_password', 'reset-pin')}
            ` : ''}

            ${isLogin || isRegister ? `
              ${renderPinInput('pin', 'auth.password', 'auth-pin')}
              ${isLogin ? `
                <div style="text-align:right;margin:-6px 0 12px">
                  <button type="button" data-auth-mode="forgot" style="font-size:12.5px;font-weight:700;color:var(--primary)">${escapeHtml(t('auth.forgot_link'))}</button>
                </div>
              ` : ''}
            ` : ''}

            ${isRegister ? `
              <div class="field">
                <label for="auth-role">${escapeHtml(t('auth.role'))}</label>
                <select id="auth-role" name="role" class="select">
                  <option value="user">${escapeHtml(t('auth.role_user'))}</option>
                  <option value="mentor">${escapeHtml(t('auth.role_mentor'))}</option>
                  <option value="both">${escapeHtml(t('auth.role_both'))}</option>
                </select>
              </div>
            ` : ''}

            <button type="submit" class="btn btn-primary btn-block" style="margin-top:6px">
              ${escapeHtml(isLogin ? t('auth.login_btn') : isRegister ? t('auth.register_btn') : isForgot ? t('auth.forgot_btn') : t('auth.reset_btn'))}
            </button>
          </form>

          <div style="text-align:center;margin-top:16px;font-size:13.5px;color:var(--text-muted)">
            ${isLogin ? `
              ${escapeHtml(t('auth.no_account'))}
              <button type="button" data-auth-mode="register" style="color:var(--primary);font-weight:700">${escapeHtml(t('auth.register_btn'))}</button>
            ` : isRegister ? `
              ${escapeHtml(t('auth.have_account'))}
              <button type="button" data-auth-mode="login" style="color:var(--primary);font-weight:700">${escapeHtml(t('auth.login_btn'))}</button>
            ` : `
              <button type="button" data-auth-mode="login" style="color:var(--primary);font-weight:700">${escapeHtml(t('auth.back_login'))}</button>
              ${isForgot ? ` · <button type="button" data-auth-mode="reset" style="color:var(--primary);font-weight:700">${escapeHtml(t('auth.reset_title'))}</button>` : ''}
            `}
          </div>

          ${isLogin ? `
            <div class="divider"></div>
            <div style="font-size:12px;font-weight:700;color:var(--text-muted);text-align:center">${escapeHtml(t('auth.demo_title'))}</div>
            <div class="demo-pills" style="grid-template-columns:1fr">
              <button type="button" class="btn btn-secondary btn-sm" data-demo-login="user">${icon('heart', 14)} ${escapeHtml(t('auth.demo_user'))}</button>
              <button type="button" class="btn btn-secondary btn-sm" data-demo-login="mentor">${icon('users', 14)} ${escapeHtml(t('auth.demo_mentor'))}</button>
              <button type="button" class="btn btn-primary btn-sm" data-open-apk="1">${icon('download', 14)} ${escapeHtml(t('apk.btn'))}</button>
            </div>
          ` : ''}
        </div>
      </div>
    </div>
  `;
}
