import { api } from './api.js';
import { getLang, loadLanguage, t } from './i18n.js';
import { escapeHtml, icon } from './icons.js';
import { applyTheme, state } from './store.js';
import { launchConfetti } from './confetti.js';
import {
  downloadAlarmCalendar,
  drainNativePendingActions,
  isNativeAndroidApk,
  registerServiceWorker,
  requestBrowserNotifications,
  scheduleNativeTestAlarm,
  showOsNotification,
  startExactTimeAlarmLoop,
  syncNativeAlarms,
  unlockAudio
} from './notifications.js';
import { renderAuthView } from './views/auth.js';
import { renderDashboardView } from './views/dashboard.js';
import { renderHabitsView } from './views/habits.js';
import { renderGoalsView } from './views/goals.js';
import { renderInsightsView } from './views/insights.js';
import { renderMentorView } from './views/mentor.js';
import { renderSettingsView } from './views/settings.js';
import {
  renderApkModal,
  renderDoctorReportModal,
  renderGoalModal,
  renderHabitModal,
  renderLockOverlay,
  renderNotificationShade,
  renderOnboardingModal,
  renderReasonModal,
  renderReportModal,
  renderWidgetModal
} from './views/modals.js';
import {
  enrollBiometricLock,
  flushOfflineQueue,
  getQueuedCount,
  isInQuietHours,
  queueOfflineMutation,
  speakReminder,
  startVoiceInput,
  verifyBiometricUnlock
} from './features.js';

const appEl = document.getElementById('app');
const modalRoot = document.getElementById('modal-root');
const shadeRoot = document.getElementById('shade-root');
const toastRoot = document.getElementById('toast-root');

let authMode = 'login';
let authFeedback = {};
let deferredInstallPrompt = null;

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
});

function openApkModal() {
  modalRoot.innerHTML = renderApkModal(Boolean(deferredInstallPrompt));
  modalRoot.querySelectorAll('[data-close-modal]').forEach((el) =>
    el.addEventListener('click', (e) => {
      if (e.target === el || el.tagName === 'BUTTON') closeModal();
    })
  );
  document.getElementById('btn-trigger-pwa-install')?.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    try { await deferredInstallPrompt.userChoice; } catch {}
    deferredInstallPrompt = null;
    closeModal();
  });
}

function showToast(msg, iconName = 'check') {
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `${icon(iconName, 16)} <span>${escapeHtml(msg)}</span>`;
  toastRoot.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s ease';
    setTimeout(() => el.remove(), 260);
  }, 2900);
}

function unreadNotifCount() {
  return (state.notifications || []).filter((n) => n.status === 'delivered').length;
}

function closeModal() {
  modalRoot.innerHTML = '';
}

function closeShade() {
  state.shadeOpen = false;
  shadeRoot.innerHTML = '';
}

function openShade() {
  state.shadeOpen = true;
  shadeRoot.innerHTML = renderNotificationShade(state.notifications, state.dashboard?.schedule || []);
  bindShadeEvents();
}

async function refreshDashboard() {
  // Drain any Done / Not Done actions tapped directly in the native Android shade while app was closed!
  const pendingNative = drainNativePendingActions();
  for (const act of pendingNative) {
    try {
      await api('/api/logs', { method: 'POST', body: act });
    } catch {}
  }
  const data = await api('/api/dashboard');
  state.user = data.user;
  state.dashboard = data;
  state.habits = data.habits || [];
  state.goals = data.goals || [];
  state.analytics = data.analytics;
  state.notifications = data.notifications || [];
  // Keep native Android AlarmManager synced with latest habit schedules!
  syncNativeAlarms(state.habits);
}

async function loadRouteData(route) {
  if (!state.user) return;
  if (route === 'dashboard') {
    await refreshDashboard();
  } else if (route === 'habits') {
    const [h, tpl, g] = await Promise.all([
      api('/api/habits'),
      state.templates.length ? Promise.resolve({ templates: state.templates }) : api('/api/templates'),
      api('/api/goals')
    ]);
    state.habits = h.habits || [];
    state.templates = tpl.templates || [];
    state.goals = g.goals || [];
  } else if (route === 'goals') {
    const [g, h] = await Promise.all([api('/api/goals'), api('/api/habits')]);
    state.goals = g.goals || [];
    state.habits = h.habits || [];
  } else if (route === 'insights') {
    const a = await api(`/api/analytics?days=${state.analyticsRange}`);
    state.analytics = a.analytics;
  } else if (route === 'mentor') {
    state.mentors = await api('/api/mentors');
  } else if (route === 'settings') {
    const s = await api('/api/settings');
    state.user = s.user;
    state.sessions = s.sessions || [];
  }
}

async function navigate(route) {
  state.route = route;
  try {
    await loadRouteData(route);
  } catch (err) {
    if (err.status === 401) {
      state.user = null;
      render();
      return;
    }
    showToast(err.message, 'x');
  }
  render();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function renderShell(mainHtml) {
  const lang = getLang();
  const count = unreadNotifCount();
  const initials = (state.user?.name || 'N').split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  const navItems = [
    { id: 'dashboard', icon: 'home', label: t('nav.dashboard') },
    { id: 'habits', icon: 'checkSquare', label: t('nav.habits') },
    { id: 'goals', icon: 'target', label: t('nav.goals') },
    { id: 'insights', icon: 'chart', label: t('nav.insights') },
    { id: 'mentor', icon: 'users', label: t('nav.mentor') },
    { id: 'settings', icon: 'settings', label: t('nav.settings') }
  ];

  const pageTitle = navItems.find((n) => n.id === state.route)?.label || t('app.name');

  return `
    <div class="shell">
      <aside class="sidebar">
        <div class="brand">
          <div class="brand-mark">${icon('heart', 20)}</div>
          <div>
            <div class="brand-title">${escapeHtml(t('app.name'))}</div>
            <div class="brand-sub">${escapeHtml(t('app.tagline'))}</div>
          </div>
        </div>
        <nav class="nav-list">
          ${navItems.map((n) => `
            <button class="nav-item ${state.route === n.id ? 'active' : ''}" data-nav="${n.id}">
              ${icon(n.icon, 19)}
              <span>${escapeHtml(n.label)}</span>
              ${n.id === 'mentor' && state.dashboard?.pendingMentorInvites > 0 ? `<span class="nav-badge">${state.dashboard.pendingMentorInvites}</span>` : ''}
            </button>
          `).join('')}
        </nav>
        <div class="sidebar-footer">
          <div class="sidebar-controls">
            <div class="lang-pills">
              <button class="lang-pill ${lang === 'en' ? 'active' : ''}" data-lang="en">EN</button>
              <button class="lang-pill ${lang === 'hi' ? 'active' : ''}" data-lang="hi">हिं</button>
              <button class="lang-pill ${lang === 'mr' ? 'active' : ''}" data-lang="mr">मरा</button>
            </div>
            <button class="icon-btn" data-toggle-theme="1" title="Toggle Theme">
              ${icon(state.theme === 'dark' ? 'sun' : 'moon', 18)}
            </button>
          </div>
          <div class="user-mini">
            <div class="avatar">${escapeHtml(initials)}</div>
            <div class="user-mini-meta">
              <div class="user-mini-name">${escapeHtml(state.user.name)}</div>
              <div class="user-mini-email">${escapeHtml(state.user.email)}</div>
            </div>
            <button class="icon-btn" data-logout="1" title="${escapeHtml(t('nav.sign_out'))}" aria-label="${escapeHtml(t('nav.sign_out'))}">${icon('logout', 17)}</button>
          </div>
        </div>
      </aside>

      <div class="main-wrap">
        <header class="topbar">
          <div class="topbar-mobile-brand">
            <div class="brand-mark" style="width:32px;height:32px;border-radius:10px">${icon('heart', 16)}</div>
            <span>${escapeHtml(t('app.name'))}</span>
          </div>
          <div class="topbar-title-block">
            <h1>${escapeHtml(pageTitle)}</h1>
          </div>
          <div class="topbar-actions">
            <div class="lang-pills" style="display:flex">
              <button class="lang-pill ${lang === 'en' ? 'active' : ''}" data-lang="en">EN</button>
              <button class="lang-pill ${lang === 'hi' ? 'active' : ''}" data-lang="hi">हिं</button>
              <button class="lang-pill ${lang === 'mr' ? 'active' : ''}" data-lang="mr">मरा</button>
            </div>
            <button class="icon-btn" data-toggle-theme="1" title="Toggle Theme">
              ${icon(state.theme === 'dark' ? 'sun' : 'moon', 19)}
            </button>
            <button class="icon-btn" data-open-shade="1" title="${escapeHtml(t('nav.notifications'))}">
              ${icon('bell', 20)}
              ${count > 0 ? `<span class="dot-badge">${count}</span>` : ''}
            </button>
            <button class="icon-btn" data-logout="1" title="${escapeHtml(t('nav.sign_out'))}" aria-label="${escapeHtml(t('nav.sign_out'))}">
              ${icon('logout', 19)}
            </button>
          </div>
        </header>

        <main class="content">
          ${mainHtml}
        </main>
      </div>

      <button class="fab" data-open-add="1" aria-label="${escapeHtml(t('nav.quick_add'))}">
        ${icon('plus', 22)}
        <span class="fab-label">${escapeHtml(t('nav.quick_add'))}</span>
      </button>

      <nav class="bottom-nav">
        ${[navItems[0], navItems[1], navItems[3], navItems[4], navItems[5]].map((n) => `
          <button class="bottom-nav-btn ${state.route === n.id ? 'active' : ''}" data-nav="${n.id}">
            ${icon(n.icon, 20)}
            <span>${escapeHtml(n.label.split(' ')[0])}</span>
          </button>
        `).join('')}
      </nav>
    </div>
  `;
}

function render() {
  if (!state.user) {
    appEl.innerHTML = renderAuthView(authMode, authFeedback);
    bindAuthEvents();
    return;
  }

  let body = '';
  if (state.route === 'dashboard' && state.dashboard) {
    body = renderDashboardView(state.dashboard);
  } else if (state.route === 'habits') {
    body = renderHabitsView(state.habits, state.templates, {
      filter: state.habitFilter,
      search: state.habitSearch,
      showPaused: state.showPaused
    });
  } else if (state.route === 'goals') {
    body = renderGoalsView(state.goals);
  } else if (state.route === 'insights' && state.analytics) {
    body = renderInsightsView(state.analytics, state.analyticsRange);
  } else if (state.route === 'mentor' && state.mentors) {
    body = renderMentorView(state.mentors, state.user);
  } else if (state.route === 'settings') {
    body = renderSettingsView(state.user, state.sessions, state.theme);
  }

  appEl.innerHTML = renderShell(body);
  bindGlobalEvents();

  if (state.shadeOpen) {
    shadeRoot.innerHTML = renderNotificationShade(state.notifications, state.dashboard?.schedule || []);
    bindShadeEvents();
  }

  if (!state.user.onboardingDone && !modalRoot.innerHTML) {
    modalRoot.innerHTML = renderOnboardingModal();
    bindOnboardingEvents();
  }
}

async function switchLanguage(lang) {
  await loadLanguage(lang);
  if (state.user) {
    try {
      const res = await api('/api/settings', { method: 'PATCH', body: { language: lang } });
      state.user = res.user;
    } catch {}
  }
  render();
  if (modalRoot.querySelector('#onboarding-form')) {
    modalRoot.innerHTML = renderOnboardingModal();
    bindOnboardingEvents();
  }
}

function wirePinInputs() {
  const group = appEl.querySelector('[data-pin-group]');
  if (!group) return;
  const prefix = group.dataset.pinGroup;
  const digits = Array.from(group.querySelectorAll('.pin-digit'));
  const hidden = document.getElementById(`${prefix}-hidden`);
  const sync = () => {
    if (hidden) hidden.value = digits.map((d) => d.value.replace(/\D/g, '')).join('');
  };
  digits.forEach((inp, idx) => {
    inp.addEventListener('input', () => {
      inp.value = inp.value.replace(/\D/g, '').slice(0, 1);
      sync();
      if (inp.value && idx < digits.length - 1) digits[idx + 1].focus();
    });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace' && !inp.value && idx > 0) {
        digits[idx - 1].focus();
        digits[idx - 1].value = '';
        sync();
      }
    });
    inp.addEventListener('paste', (e) => {
      const txt = (e.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, 6);
      if (txt.length) {
        e.preventDefault();
        txt.split('').forEach((ch, i) => { if (digits[i]) digits[i].value = ch; });
        sync();
        digits[Math.min(txt.length, 5)].focus();
      }
    });
  });

  const toggleBtn = document.getElementById('btn-toggle-pin');
  toggleBtn?.addEventListener('click', () => {
    const showing = digits[0]?.type === 'text';
    digits.forEach((d) => { d.type = showing ? 'password' : 'text'; });
    toggleBtn.textContent = showing ? t('auth.pin_show') : t('auth.pin_hide');
  });
}

function bindAuthEvents() {
  wirePinInputs();
  appEl.querySelectorAll('[data-open-apk]').forEach((btn) =>
    btn.addEventListener('click', () => openApkModal())
  );
  appEl.querySelectorAll('[data-lang]').forEach((btn) =>
    btn.addEventListener('click', () => switchLanguage(btn.dataset.lang))
  );
  appEl.querySelectorAll('[data-auth-mode]').forEach((btn) =>
    btn.addEventListener('click', () => {
      authMode = btn.dataset.authMode;
      authFeedback = {};
      render();
    })
  );
  appEl.querySelectorAll('[data-demo-login]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      unlockAudio();
      const isMentor = btn.dataset.demoLogin === 'mentor';
      try {
        const res = await api('/api/auth/login', {
          method: 'POST',
          body: {
            email: isMentor ? 'meera@nitya.app' : 'aarav@nitya.app',
            pin: isMentor ? '654321' : '123456'
          }
        });
        state.user = res.user;
        await loadLanguage(res.user.language);
        applyTheme(res.user.theme || state.theme);
        state.route = isMentor ? 'mentor' : 'dashboard';
        await loadRouteData(state.route);
        if (isMentor) await refreshDashboard().catch(() => {});
        render();
      } catch (err) {
        authFeedback = { error: err.message };
        render();
      }
    })
  );

  const form = document.getElementById('auth-form');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      unlockAudio();
      const mode = form.dataset.mode;
      const fd = new FormData(form);
      authFeedback = {};
      try {
        if (mode === 'login') {
          const pin = String(fd.get('pin') || '').trim();
          if (!/^\d{6}$/.test(pin)) throw new Error('PIN must be exactly 6 digits');
          const res = await api('/api/auth/login', {
            method: 'POST',
            body: { email: fd.get('email'), pin }
          });
          state.user = res.user;
          await loadLanguage(res.user.language);
          applyTheme(res.user.theme || state.theme);
          state.route = 'dashboard';
          await loadRouteData('dashboard');
          render();
        } else if (mode === 'register') {
          const pin = String(fd.get('pin') || '').trim();
          if (!/^\d{6}$/.test(pin)) throw new Error('PIN must be exactly 6 digits');
          const res = await api('/api/auth/register', {
            method: 'POST',
            body: {
              name: fd.get('name'),
              email: fd.get('email'),
              pin,
              role: fd.get('role'),
              language: getLang()
            }
          });
          state.user = res.user;
          state.route = 'dashboard';
          await loadRouteData('dashboard');
          render();
        } else if (mode === 'forgot') {
          const res = await api('/api/auth/forgot-password', {
            method: 'POST',
            body: { email: fd.get('email') }
          });
          authFeedback = { success: res.message, demoToken: res.demoResetToken };
          if (res.demoResetToken) authMode = 'reset';
          render();
        } else if (mode === 'reset') {
          const newPin = String(fd.get('newPin') || '').trim();
          if (!/^\d{6}$/.test(newPin)) throw new Error('New PIN must be exactly 6 digits');
          const res = await api('/api/auth/reset-password', {
            method: 'POST',
            body: { token: fd.get('token'), newPin }
          });
          authMode = 'login';
          authFeedback = { success: res.message };
          render();
        }
      } catch (err) {
        authFeedback = { error: err.message };
        render();
      }
    });
  }
}

function bindOnboardingEvents() {
  modalRoot.querySelectorAll('[data-lang]').forEach((btn) =>
    btn.addEventListener('click', () => switchLanguage(btn.dataset.lang))
  );
  const form = document.getElementById('onboarding-form');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const res = await api('/api/settings', {
        method: 'PATCH',
        body: {
          onboardingDone: true,
          defaultPreReminderMin: Number(fd.get('defaultPreReminderMin')),
          defaultPostFollowupMin: Number(fd.get('defaultPostFollowupMin'))
        }
      });
      state.user = res.user;
      closeModal();
      await loadRouteData(state.route);
      render();
      launchConfetti(1800);
    });
  }
}

function bindHabitModal(habit = null) {
  modalRoot.innerHTML = renderHabitModal(habit, state.goals, state.habits);
  modalRoot.querySelectorAll('[data-close-modal]').forEach((el) =>
    el.addEventListener('click', (e) => {
      if (e.target === el || el.tagName === 'BUTTON') closeModal();
    })
  );

  // Voice-to-Log microphone button
  const voiceBtn = document.getElementById('btn-voice-habit');
  const titleInp = document.getElementById('habit-title-input');
  voiceBtn?.addEventListener('click', () => {
    voiceBtn.style.background = 'var(--danger-bg)';
    voiceBtn.style.color = 'var(--danger)';
    showToast(t('voice.listening'), 'mic');
    startVoiceInput(
      (spoken) => { if (titleInp) titleInp.value = spoken; },
      (err) => showToast(String(err), 'x'),
      () => { voiceBtn.style.background = ''; voiceBtn.style.color = ''; }
    );
  });

  // Show/hide Medicine Inventory fields when category changes
  const catSel = document.getElementById('habit-cat-select');
  const invWrap = document.getElementById('med-inventory-wrap');
  catSel?.addEventListener('change', () => {
    if (invWrap) invWrap.style.display = catSel.value === 'medicine' ? '' : 'none';
  });

  const freqSel = document.getElementById('habit-freq-select');
  const daysWrap = document.getElementById('habit-days-wrap');
  const domWrap = document.getElementById('habit-dom-wrap');
  freqSel?.addEventListener('change', () => {
    daysWrap.style.display = freqSel.value === 'weekly' || freqSel.value === 'custom' ? '' : 'none';
    domWrap.style.display = freqSel.value === 'monthly' ? '' : 'none';
  });

  modalRoot.querySelectorAll('[data-day-toggle]').forEach((btn) =>
    btn.addEventListener('click', () => btn.classList.toggle('active'))
  );

  document.getElementById('btn-add-time')?.addEventListener('click', () => {
    const c = document.getElementById('times-container');
    if (c && c.children.length < 4) {
      const wrap = document.createElement('div');
      wrap.innerHTML = '<input type="time" name="timesOfDay" class="input" style="min-height:40px;width:132px" value="18:00" required />';
      c.appendChild(wrap);
    }
  });

  const preR = document.getElementById('m-pre-range');
  const preL = document.getElementById('m-pre-lbl');
  preR?.addEventListener('input', () => {
    const n = Number(preR.value);
    preL.textContent = n === 0 ? t('modal.at_time') : t('modal.min_before', { n });
  });
  const postR = document.getElementById('m-post-range');
  const postL = document.getElementById('m-post-lbl');
  postR?.addEventListener('input', () => {
    postL.textContent = t('modal.min_after', { n: Number(postR.value) });
  });

  document.getElementById('habit-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const habitId = form.dataset.habitId;
    const fd = new FormData(form);
    const daysOfWeek = Array.from(modalRoot.querySelectorAll('[data-day-toggle].active')).map((b) => Number(b.dataset.dayToggle));
    const timesOfDay = fd.getAll('timesOfDay').filter(Boolean);
    const payload = {
      title: fd.get('title'),
      category: fd.get('category'),
      frequency: fd.get('frequency'),
      daysOfWeek: daysOfWeek.length ? daysOfWeek : [0, 1, 2, 3, 4, 5, 6],
      dayOfMonth: Number(fd.get('dayOfMonth') || 1),
      timesOfDay,
      preReminderMin: Number(fd.get('preReminderMin')),
      postFollowupMin: Number(fd.get('postFollowupMin')),
      goalId: fd.get('goalId') || null,
      anchorHabitId: fd.get('anchorHabitId') || null,
      notes: fd.get('notes'),
      reminderEnabled: Boolean(fd.get('reminderEnabled')),
      isCritical: Boolean(fd.get('isCritical')),
      shareWithMentor: Boolean(fd.get('shareWithMentor')),
      ...(fd.get('category') === 'medicine' ? {
        remainingCount: Number(fd.get('remainingCount') ?? 30),
        lowStockThreshold: Number(fd.get('lowStockThreshold') ?? 5),
        unitLabel: fd.get('unitLabel') || 'tablets'
      } : {})
    };
    try {
      if (habitId) {
        await api(`/api/habits/${encodeURIComponent(habitId)}`, { method: 'PATCH', body: payload });
      } else {
        await api('/api/habits', { method: 'POST', body: payload });
      }
      closeModal();
      showToast(t('settings.saved'));
      await loadRouteData(state.route);
      syncNativeAlarms(state.habits);
      render();
    } catch (err) {
      showToast(err.message, 'x');
    }
  });
}

function bindGoalModal() {
  modalRoot.innerHTML = renderGoalModal(state.habits);
  modalRoot.querySelectorAll('[data-close-modal]').forEach((el) =>
    el.addEventListener('click', (e) => {
      if (e.target === el || el.tagName === 'BUTTON') closeModal();
    })
  );
  const hSel = document.getElementById('goal-horizon-select');
  const cWrap = document.getElementById('goal-custom-days');
  hSel?.addEventListener('change', () => {
    cWrap.style.display = hSel.value === 'custom' ? '' : 'none';
  });
  document.getElementById('goal-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('/api/goals', {
        method: 'POST',
        body: {
          title: fd.get('title'),
          category: fd.get('category'),
          horizon: fd.get('horizon'),
          durationDays: Number(fd.get('durationDays') || 45),
          targetRate: Number(fd.get('targetRate') || 85),
          habitIds: fd.getAll('habitIds')
        }
      });
      closeModal();
      showToast(t('settings.saved'));
      await loadRouteData(state.route);
      syncNativeAlarms(state.habits);
      render();
    } catch (err) {
      showToast(err.message, 'x');
    }
  });
}

async function handleNotifAction(notifId, action) {
  try {
    const res = await api(`/api/notifications/${encodeURIComponent(notifId)}/action`, {
      method: 'POST',
      body: { action }
    });
    const label = action === 'done' ? t('notif.action_done')
      : action === 'not_done' ? t('notif.action_not_done')
      : action === 'snooze' ? t('notif.action_snooze')
      : t('notif.action_skip');
    showToast(t('notif.logged_toast', { status: label }), action === 'done' ? 'check' : 'clock');
    if (res.analytics?.newlyUnlocked?.length || action === 'done') {
      if (res.analytics?.newlyUnlocked?.length) {
        launchConfetti();
        showToast(`${t(`badge.${res.analytics.newlyUnlocked[0]}`)} ${t('insights.unlocked')}!`, 'trophy');
      }
    }
    await refreshDashboard();
    if (state.route !== 'dashboard') await loadRouteData(state.route);
    render();
  } catch (err) {
    showToast(err.message, 'x');
  }
}

async function simulateDualStageNotification(stage) {
  try {
    const res = await api('/api/notifications/simulate', { method: 'POST', body: { stage } });
    const notif = res.notification;
    state.notifications = [notif, ...(state.notifications || [])];
    // Fire real OS notification with interactive Done/Not Done/Snooze buttons if granted
    await showOsNotification(notif);
    openShade();
    showToast(stage === 'pre' ? t('notif.stage_pre') : t('notif.stage_post'), 'bell');
  } catch (err) {
    showToast(err.message, 'x');
  }
}

function bindShadeEvents() {
  shadeRoot.querySelectorAll('[data-close-shade]').forEach((el) =>
    el.addEventListener('click', (e) => {
      if (e.target === el || el.tagName === 'BUTTON') closeShade();
    })
  );
  shadeRoot.querySelectorAll('[data-notif-action]').forEach((btn) =>
    btn.addEventListener('click', () => handleNotifAction(btn.dataset.notifId, btn.dataset.notifAction))
  );
  shadeRoot.querySelectorAll('[data-sim-notif]').forEach((btn) =>
    btn.addEventListener('click', () => simulateDualStageNotification(btn.dataset.simNotif))
  );
  document.getElementById('btn-test-ring-10s')?.addEventListener('click', async () => {
    unlockAudio();
    const sampleHabit = (state.habits || []).find((h) => h.isCritical) || (state.habits || [])[0] || null;
    if (isNativeAndroidApk() && scheduleNativeTestAlarm(10, sampleHabit)) {
      showToast('Scheduled in Android AlarmManager — close/minimize NityaM! It will ring in 10s.', 'bell');
      return;
    }
    if (Notification?.permission === 'default') {
      await requestBrowserNotifications().catch(() => {});
    }
    showToast(t('notif.test_10s_toast'), 'clock');
    setTimeout(() => {
      simulateDualStageNotification('pre');
    }, 10_000);
  });
  document.getElementById('btn-open-exact-settings')?.addEventListener('click', () => {
    try { window.NityaNative?.openExactAlarmSettings(); } catch {}
  });
  shadeRoot.querySelectorAll('[data-speak-text]').forEach((btn) =>
    btn.addEventListener('click', () => speakReminder(btn.dataset.speakText))
  );
  document.getElementById('btn-export-ics')?.addEventListener('click', () => {
    downloadAlarmCalendar(state.habits || []);
    showToast(t('notif.calendar_done'), 'calendar');
  });
  document.getElementById('shade-enable-push')?.addEventListener('click', async () => {
    const p = await requestBrowserNotifications();
    showToast(p === 'granted' ? t('notif.enabled') : 'Permission declined', 'bell');
    openShade();
  });
  document.getElementById('btn-dismiss-all-notifs')?.addEventListener('click', async () => {
    await api('/api/notifications/dismiss-all', { method: 'POST' });
    await refreshDashboard();
    render();
  });
}

function openReasonPicker({ habitId, scheduledTime, logDate, notifId = '' }) {
  modalRoot.innerHTML = renderReasonModal({ habitId, scheduledTime, logDate, notifId });
  modalRoot.querySelectorAll('[data-close-modal]').forEach((el) =>
    el.addEventListener('click', (e) => {
      if (e.target === el || el.tagName === 'BUTTON') closeModal();
    })
  );
  modalRoot.querySelectorAll('[data-pick-reason]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      const reason = btn.dataset.pickReason || '';
      const payload = {
        habitId: btn.dataset.habitId,
        scheduledTime: btn.dataset.logTime,
        logDate: btn.dataset.logDate,
        status: 'not_done',
        missReason: reason,
        source: btn.dataset.notifId ? 'notification' : 'app'
      };
      closeModal();
      try {
        if (!navigator.onLine) {
          queueOfflineMutation('/api/logs', { method: 'POST', body: payload });
          showToast(t('offline.badge', { n: getQueuedCount() }), 'wifiOff');
        } else {
          await api('/api/logs', { method: 'POST', body: payload });
        }
        await refreshDashboard();
        render();
      } catch (err) {
        showToast(err.message, 'x');
      }
    })
  );
}

function showAppLock() {
  modalRoot.innerHTML = renderLockOverlay();
  document.getElementById('btn-bio-unlock')?.addEventListener('click', async () => {
    const ok = await verifyBiometricUnlock(state.user?.biometricCredId);
    if (ok) {
      closeModal();
      showToast('Unlocked!', 'check');
    } else {
      showToast('Use 6-digit PIN fallback to unlock', 'lock');
    }
  });
  document.getElementById('btn-bio-pin-fallback')?.addEventListener('click', async () => {
    const entered = prompt('Enter your 6-digit PIN to unlock NityaM:');
    if (entered && /^\d{6}$/.test(entered.trim())) {
      try {
        await api('/api/auth/login', { method: 'POST', body: { email: state.user.email, pin: entered.trim() } });
        closeModal();
        showToast('Unlocked!', 'check');
      } catch (err) {
        showToast(err.message, 'x');
      }
    }
  });
}

function bindGlobalEvents() {
  appEl.querySelectorAll('[data-open-apk]').forEach((btn) =>
    btn.addEventListener('click', () => openApkModal())
  );
  // Read-aloud speaker buttons on dashboard cards
  appEl.querySelectorAll('[data-speak-text]').forEach((btn) =>
    btn.addEventListener('click', () => speakReminder(btn.dataset.speakText))
  );
  // Open Quick Reason Tags modal on Not Done
  appEl.querySelectorAll('[data-open-reason]').forEach((btn) =>
    btn.addEventListener('click', () =>
      openReasonPicker({
        habitId: btn.dataset.openReason,
        scheduledTime: btn.dataset.logTime,
        logDate: btn.dataset.logDate
      })
    )
  );
  // Smart Refill (+30) buttons
  appEl.querySelectorAll('[data-refill-habit]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      await api(`/api/habits/${encodeURIComponent(btn.dataset.refillHabit)}/refill`, { method: 'POST', body: { addCount: 30 } });
      showToast(t('inv.refill_done'), 'pill');
      await loadRouteData(state.route);
      render();
    })
  );
  // Home Screen Widget preview modal
  appEl.querySelectorAll('[data-open-widget]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      if (!state.dashboard) await refreshDashboard().catch(() => {});
      modalRoot.innerHTML = renderWidgetModal(state.dashboard?.schedule || []);
      modalRoot.querySelectorAll('[data-close-modal]').forEach((el) =>
        el.addEventListener('click', (e) => {
          if (e.target === el || el.tagName === 'BUTTON') closeModal();
        })
      );
      modalRoot.querySelectorAll('[data-widget-done]').forEach((wb) =>
        wb.addEventListener('click', async () => {
          await api('/api/logs', {
            method: 'POST',
            body: { habitId: wb.dataset.widgetDone, scheduledTime: wb.dataset.logTime, logDate: wb.dataset.logDate, status: 'done', source: 'widget' }
          });
          await refreshDashboard();
          render();
          modalRoot.innerHTML = renderWidgetModal(state.dashboard?.schedule || []);
        })
      );
    })
  );
  // Doctor-Ready 1-Month / 3-Month PDF Report
  appEl.querySelectorAll('[data-open-doctor-report]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      const days = btn.dataset.openDoctorReport || '30';
      const u = btn.dataset.doctorUser ? `&userId=${encodeURIComponent(btn.dataset.doctorUser)}` : '';
      try {
        const res = await api(`/api/reports/doctor?days=${days}${u}`);
        modalRoot.innerHTML = renderDoctorReportModal(res.report);
        modalRoot.querySelectorAll('[data-close-modal]').forEach((el) =>
          el.addEventListener('click', (e) => {
            if (e.target === el || el.tagName === 'BUTTON') closeModal();
          })
        );
        document.getElementById('btn-print-report')?.addEventListener('click', () => window.print());
      } catch (err) {
        showToast(err.message, 'x');
      }
    })
  );
  // Smart Rescheduling Suggestions
  appEl.querySelectorAll('[data-reschedule-habit]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      const newTime = btn.dataset.newTime;
      await api(`/api/habits/${encodeURIComponent(btn.dataset.rescheduleHabit)}`, { method: 'PATCH', body: { timesOfDay: [newTime] } });
      showToast(t('insights.rescheduled', { time: newTime }), 'clock');
      await loadRouteData(state.route);
      render();
    })
  );
  // Two-Way Encouragement: Mentor Cheers
  appEl.querySelectorAll('[data-send-cheer]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      await api(`/api/mentors/${encodeURIComponent(btn.dataset.linkId)}/cheer`, { method: 'POST', body: { cheerKey: btn.dataset.sendCheer } });
      showToast(t('cheer.sent'), 'heart');
    })
  );
  // Streak Freeze / Sick Day Mode
  appEl.querySelectorAll('#btn-freeze-streak').forEach((btn) =>
    btn.addEventListener('click', async () => {
      const tmr = new Date(); tmr.setDate(tmr.getDate() + 1);
      const res = await api('/api/settings', { method: 'PATCH', body: { streakFreezeUntil: tmr.toISOString().slice(0, 10), streakFreezeReason: 'Sick day / Rest' } });
      state.user = res.user;
      showToast(t('freeze.active', { date: res.user.streakFreezeUntil }), 'snowflake');
      await loadRouteData(state.route);
      render();
    })
  );
  appEl.querySelectorAll('#btn-clear-freeze').forEach((btn) =>
    btn.addEventListener('click', async () => {
      const res = await api('/api/settings', { method: 'PATCH', body: { streakFreezeUntil: null, streakFreezeReason: '' } });
      state.user = res.user;
      await loadRouteData(state.route);
      render();
    })
  );

  appEl.querySelectorAll('[data-nav]').forEach((btn) =>
    btn.addEventListener('click', () => navigate(btn.dataset.nav))
  );
  appEl.querySelectorAll('[data-lang]').forEach((btn) =>
    btn.addEventListener('click', () => switchLanguage(btn.dataset.lang))
  );
  appEl.querySelectorAll('[data-toggle-theme]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      const next = state.theme === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      render();
      api('/api/settings', { method: 'PATCH', body: { theme: next } }).catch(() => {});
    })
  );
  appEl.querySelectorAll('[data-set-theme]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      applyTheme(btn.dataset.setTheme);
      await api('/api/settings', { method: 'PATCH', body: { theme: btn.dataset.setTheme } }).catch(() => {});
      render();
    })
  );
  appEl.querySelectorAll('[data-open-shade]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      try {
        const res = await api('/api/notifications');
        state.notifications = res.notifications || [];
      } catch {}
      openShade();
    })
  );
  appEl.querySelectorAll('[data-open-add]').forEach((btn) =>
    btn.addEventListener('click', () => bindHabitModal(null))
  );
  appEl.querySelectorAll('[data-open-goal]').forEach((btn) =>
    btn.addEventListener('click', () => bindGoalModal())
  );
  document.getElementById('dash-btn-ics')?.addEventListener('click', () => {
    downloadAlarmCalendar(state.habits || []);
    showToast(t('notif.calendar_done'), 'calendar');
  });
  appEl.querySelectorAll('[data-sim-notif]').forEach((btn) =>
    btn.addEventListener('click', () => simulateDualStageNotification(btn.dataset.simNotif))
  );
  appEl.querySelectorAll('[data-notif-action]').forEach((btn) =>
    btn.addEventListener('click', () => handleNotifAction(btn.dataset.notifId, btn.dataset.notifAction))
  );

  // Logout (works from sidebar, top bar on mobile/desktop, and settings)
  appEl.querySelectorAll('[data-logout]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
      state.user = null;
      closeShade();
      closeModal();
      authMode = 'login';
      authFeedback = {};
      render();
    })
  );

  // Dashboard quick-check logging
  appEl.querySelectorAll('[data-log-habit]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      try {
        const res = await api('/api/logs', {
          method: 'POST',
          body: {
            habitId: btn.dataset.logHabit,
            scheduledTime: btn.dataset.logTime,
            logDate: btn.dataset.logDate,
            status: btn.dataset.logStatus,
            source: 'app'
          }
        });
        if (res.perfectToday) {
          launchConfetti();
          showToast(t('dash.all_done_title'), 'trophy');
        } else if (res.newlyUnlocked?.length) {
          launchConfetti();
          showToast(`${t(`badge.${res.newlyUnlocked[0]}`)} ${t('insights.unlocked')}!`, 'trophy');
        } else if (btn.dataset.logStatus === 'done') {
          showToast(t('status.done'), 'check');
        }
        await refreshDashboard();
        render();
      } catch (err) {
        showToast(err.message, 'x');
      }
    })
  );

  // Habits view actions
  appEl.querySelectorAll('[data-habit-filter]').forEach((btn) =>
    btn.addEventListener('click', () => {
      state.habitFilter = btn.dataset.habitFilter;
      render();
    })
  );
  const searchIn = document.getElementById('habit-search-input');
  searchIn?.addEventListener('input', () => {
    state.habitSearch = searchIn.value;
    const pos = searchIn.selectionStart;
    render();
    const newIn = document.getElementById('habit-search-input');
    if (newIn) {
      newIn.focus();
      newIn.setSelectionRange(pos, pos);
    }
  });
  document.getElementById('toggle-show-paused')?.addEventListener('change', (e) => {
    state.showPaused = e.target.checked;
    render();
  });
  appEl.querySelectorAll('[data-edit-habit]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const h = state.habits.find((x) => x.id === btn.dataset.editHabit);
      if (h) bindHabitModal(h);
    })
  );
  appEl.querySelectorAll('[data-toggle-pause]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      await api(`/api/habits/${encodeURIComponent(btn.dataset.togglePause)}`, {
        method: 'PATCH',
        body: { status: btn.dataset.nextStatus }
      });
      await loadRouteData('habits');
      syncNativeAlarms(state.habits);
      render();
    })
  );
  appEl.querySelectorAll('[data-delete-habit]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      if (!confirm(t('habits.confirm_delete'))) return;
      await api(`/api/habits/${encodeURIComponent(btn.dataset.deleteHabit)}`, { method: 'DELETE' });
      await loadRouteData('habits');
      syncNativeAlarms(state.habits);
      render();
    })
  );
  appEl.querySelectorAll('[data-use-template]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      const tp = state.templates.find((x) => x.id === btn.dataset.useTemplate);
      if (!tp) return;
      const lang = getLang();
      await api('/api/habits', {
        method: 'POST',
        body: {
          title: tp.title[lang] || tp.title.en,
          category: tp.category,
          notes: tp.notes[lang] || tp.notes.en,
          frequency: tp.frequency,
          daysOfWeek: tp.daysOfWeek || [0, 1, 2, 3, 4, 5, 6],
          dayOfMonth: tp.dayOfMonth || 1,
          timesOfDay: tp.timesOfDay,
          preReminderMin: tp.preReminderMin,
          postFollowupMin: tp.postFollowupMin,
          isCritical: tp.isCritical,
          color: tp.color,
          icon: tp.icon
        }
      });
      showToast(t('settings.saved'));
      await loadRouteData('habits');
      render();
    })
  );

  // Goals delete
  appEl.querySelectorAll('[data-delete-goal]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      await api(`/api/goals/${encodeURIComponent(btn.dataset.deleteGoal)}`, { method: 'DELETE' });
      await loadRouteData('goals');
      render();
    })
  );

  // Insights range toggle
  appEl.querySelectorAll('[data-range-days]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      state.analyticsRange = Number(btn.dataset.rangeDays);
      await loadRouteData('insights');
      render();
    })
  );

  // Mentor view handlers
  appEl.querySelectorAll('[data-copy-code]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copyCode);
        showToast(t('mentor.copied'));
      } catch {
        showToast(btn.dataset.copyCode);
      }
    })
  );
  document.getElementById('mentor-invite-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('/api/mentors/invite', {
        method: 'POST',
        body: {
          mentorEmail: fd.get('mentorEmail'),
          relationship: fd.get('relationship'),
          reportFrequency: fd.get('reportFrequency'),
          shareMedicines: Boolean(fd.get('shareMedicines')),
          shareNotes: Boolean(fd.get('shareNotes'))
        }
      });
      showToast(t('settings.saved'));
      await loadRouteData('mentor');
      render();
    } catch (err) {
      showToast(err.message, 'x');
    }
  });
  document.getElementById('mentor-code-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('/api/mentors/connect-code', {
        method: 'POST',
        body: { inviteCode: fd.get('inviteCode'), relationship: fd.get('relationship') }
      });
      showToast(t('settings.saved'));
      await loadRouteData('mentor');
      render();
    } catch (err) {
      showToast(err.message, 'x');
    }
  });
  appEl.querySelectorAll('[data-mentor-respond]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      try {
        await api(`/api/mentors/${encodeURIComponent(btn.dataset.linkId)}/respond`, {
          method: 'POST',
          body: { decision: btn.dataset.mentorRespond }
        });
        showToast(t('settings.saved'));
        await loadRouteData('mentor');
        render();
      } catch (err) {
        showToast(err.message, 'x');
      }
    })
  );
  appEl.querySelectorAll('[data-gen-report]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      try {
        await api(`/api/mentors/${encodeURIComponent(btn.dataset.genReport)}/report`, {
          method: 'POST',
          body: { period: btn.dataset.reportPeriod }
        });
        showToast(t('mentor.report_sent'));
        await loadRouteData('mentor');
        render();
      } catch (err) {
        showToast(err.message, 'x');
      }
    })
  );
  appEl.querySelectorAll('[data-view-report]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const r = (state.mentors?.reports || []).find((x) => x.id === btn.dataset.viewReport);
      if (!r) return;
      modalRoot.innerHTML = renderReportModal(r);
      modalRoot.querySelectorAll('[data-close-modal]').forEach((el) =>
        el.addEventListener('click', (e) => {
          if (e.target === el || el.tagName === 'BUTTON') closeModal();
        })
      );
      document.getElementById('btn-print-report')?.addEventListener('click', () => window.print());
    })
  );

  // Settings form
  const preRange = document.getElementById('range-pre-min');
  preRange?.addEventListener('input', () => {
    document.getElementById('lbl-pre-min').textContent = `${preRange.value} min`;
  });
  const postRange = document.getElementById('range-post-min');
  postRange?.addEventListener('input', () => {
    document.getElementById('lbl-post-min').textContent = `${postRange.value} min`;
  });
  document.getElementById('settings-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const res = await api('/api/settings', {
      method: 'PATCH',
      body: {
        name: fd.get('name'),
        defaultPreReminderMin: Number(fd.get('defaultPreReminderMin')),
        defaultPostFollowupMin: Number(fd.get('defaultPostFollowupMin')),
        quietHoursEnabled: Boolean(fd.get('quietHoursEnabled')),
        quietStart: fd.get('quietStart') || '22:30',
        quietEnd: fd.get('quietEnd') || '06:30',
        criticalBypassQuiet: Boolean(fd.get('criticalBypassQuiet')),
        voiceReadAloud: Boolean(fd.get('voiceReadAloud')),
        shareMedicineDetails: Boolean(fd.get('shareMedicineDetails')),
        shareHealthNotes: Boolean(fd.get('shareHealthNotes'))
      }
    });
    state.user = res.user;
    showToast(t('settings.saved'));
    render();
  });
  document.getElementById('btn-toggle-biometric')?.addEventListener('click', async () => {
    if (state.user.biometricEnabled) {
      const res = await api('/api/settings', { method: 'PATCH', body: { biometricEnabled: false, biometricCredId: null } });
      state.user = res.user;
      showToast('Biometric lock disabled', 'lock');
      render();
    } else {
      const enroll = await enrollBiometricLock(state.user);
      const res = await api('/api/settings', { method: 'PATCH', body: { biometricEnabled: true, biometricCredId: enroll.credId } });
      state.user = res.user;
      showToast(enroll.supported ? 'Biometric Lock Enabled!' : 'PIN App Lock Enabled (fallback)', 'fingerprint');
      render();
    }
  });
  document.getElementById('btn-lock-now')?.addEventListener('click', () => showAppLock());
  document.getElementById('btn-export-json')?.addEventListener('click', async () => {
    const data = { exportedAt: new Date().toISOString(), profile: state.user, habits: state.habits, goals: state.goals };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'nitya-data-export.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Exported JSON!', 'download');
  });
  document.getElementById('btn-enable-push')?.addEventListener('click', async () => {
    const p = await requestBrowserNotifications();
    showToast(p === 'granted' ? t('notif.enabled') : 'Notification permission not granted', 'bell');
    render();
  });
  document.getElementById('btn-revoke-sessions')?.addEventListener('click', async () => {
    await api('/api/settings/revoke-sessions', { method: 'POST' });
    showToast(t('settings.saved'));
    await loadRouteData('settings');
    render();
  });
  document.getElementById('btn-delete-account')?.addEventListener('click', async () => {
    if (!confirm('Permanently delete your account and all health/habit data?')) return;
    await api('/api/settings/account', { method: 'DELETE' });
    state.user = null;
    render();
  });
}

async function bootstrap() {
  applyTheme(state.theme);
  await loadLanguage(getLang());
  await registerServiceWorker(async (msg) => {
    if (state.user) {
      if (msg && !msg.handledByServer && msg.notifId && msg.action) {
        await handleNotifAction(msg.notifId, msg.action);
        return;
      }
      await refreshDashboard();
      render();
    }
  });

  try {
    const me = await api('/api/auth/me');
    state.user = me.user;
    if (me.user.language !== getLang()) await loadLanguage(me.user.language);
    if (me.user.theme) applyTheme(me.user.theme);
    await loadRouteData('dashboard');
  } catch {
    state.user = null;
  }
  state.loading = false;
  appEl.classList.remove('app-loading');
  render();

  // Offline-first automatic sync listener
  window.addEventListener('online', async () => {
    const n = await flushOfflineQueue();
    if (n > 0) {
      showToast(t('offline.synced', { n }), 'check');
      if (state.user) { await refreshDashboard(); render(); }
    }
  });

  // Start strict exact-time notification alarm loop (respects Quiet Hours + Critical Bypass + Voice Read-Aloud!)
  startExactTimeAlarmLoop(
    () => (state.user ? state.dashboard?.schedule || [] : []),
    async (slot) => {
      const schedItem = (state.dashboard?.schedule || []).find((x) => x.habitId === slot.habitId);
      if (isInQuietHours(state.user) && !(state.user?.criticalBypassQuiet && schedItem?.isCritical)) {
        return; // Muted during Quiet Hours unless Critical bypass is enabled!
      }
      try {
        const res = await api('/api/notifications/simulate', {
          method: 'POST',
          body: { stage: slot.stage, habitId: slot.habitId }
        });
        const notif = res.notification;
        state.notifications = [notif, ...(state.notifications || [])];
        await showOsNotification(notif);
        if (state.user?.voiceReadAloud) speakReminder(notif.body);
        showToast(`${slot.habitTitle} — ${t(`notif.stage_${slot.stage}`)}`, 'bell');
        render();
      } catch {
        const fallback = { id: slot.key, title: slot.title, body: slot.body, stage: slot.stage, habit_id: slot.habitId, scheduled_time: slot.scheduledTime, status: 'delivered' };
        state.notifications = [fallback, ...(state.notifications || [])];
        await showOsNotification(fallback);
        if (state.user?.voiceReadAloud) speakReminder(fallback.body);
        render();
      }
    }
  );
  // Check PWA shortcut query params (?view=widget or ?action=add)
  const sp = new URLSearchParams(window.location.search);
  if (state.user && sp.get('view') === 'widget') {
    modalRoot.innerHTML = renderWidgetModal(state.dashboard?.schedule || []);
  } else if (state.user && sp.get('action') === 'add') {
    bindHabitModal(null);
  }
  // Prompt biometric lock if enabled
  if (state.user?.biometricEnabled) showAppLock();
  // Unlock Web Audio chime cleanly on first user interaction
  document.addEventListener('pointerdown', unlockAudio, { once: true });
}

bootstrap();
