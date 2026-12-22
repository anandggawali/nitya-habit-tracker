import { t } from './i18n.js';

let swRegistration = null;
let alarmInterval = null;
let audioCtx = null;

const RUNG_KEY = 'nitya_rung_slots_v1';

export function unlockAudio() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  } catch {}
}

// Gentle synthesized dual-tone bell chime (zero external MP3 needed)
export function playRingChime() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    const now = audioCtx.currentTime;
    const playTone = (freq, startOffset, dur) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.18, now + startOffset + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + dur + 0.02);
    };
    playTone(659.25, 0, 0.42);   // E5
    playTone(880.0, 0.22, 0.55); // A5
    playTone(659.25, 0.52, 0.5); // E5
  } catch {}
}

function loadRungSet() {
  try {
    const raw = JSON.parse(localStorage.getItem(RUNG_KEY) || '{}');
    const today = new Date().toISOString().slice(0, 10);
    return raw.date === today ? new Set(raw.keys || []) : new Set();
  } catch {
    return new Set();
  }
}

function saveRungSet(set) {
  try {
    const today = new Date().toISOString().slice(0, 10);
    localStorage.setItem(RUNG_KEY, JSON.stringify({ date: today, keys: Array.from(set) }));
  } catch {}
}

function combineTodayTime(hhmm, offsetMinutes = 0) {
  const [hh, mm] = String(hhmm || '08:00').split(':').map(Number);
  const dt = new Date();
  dt.setHours(hh, mm + offsetMinutes, 0, 0);
  return dt;
}

export function formatTimeHHMM(date) {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function buildTodayAlarmPlan(schedule = []) {
  const plan = [];
  for (const item of schedule) {
    if (!item.reminderEnabled) continue;
    if (item.status === 'done' || item.status === 'skipped') continue;
    const preMin = Math.max(0, Math.min(15, Number(item.preReminderMin ?? 10)));
    const postMin = Math.max(10, Math.min(15, Number(item.postFollowupMin ?? 15)));

    const preAt = combineTodayTime(item.scheduledTime, -preMin);
    const postAt = combineTodayTime(item.scheduledTime, postMin);

    if (item.status === 'pending') {
      plan.push({
        key: `${item.logDate}|${item.habitId}|${item.scheduledTime}|pre`,
        habitId: item.habitId,
        stage: 'pre',
        title: item.category === 'medicine' ? 'Upcoming Medicine' : 'Upcoming Habit',
        body: `${item.title} — ${preMin === 0 ? 'scheduled now' : `in ${preMin} min`} (${item.scheduledTime})`,
        habitTitle: item.title,
        scheduledTime: item.scheduledTime,
        logDate: item.logDate,
        fireAtMs: preAt.getTime(),
        fireTimeLabel: formatTimeHHMM(preAt)
      });
    }
    plan.push({
      key: `${item.logDate}|${item.habitId}|${item.scheduledTime}|post`,
      habitId: item.habitId,
      stage: 'post',
      title: item.category === 'medicine' ? 'Medicine Check-In' : 'Did you complete this?',
      body: `Have you completed "${item.title}" scheduled at ${item.scheduledTime}?`,
      habitTitle: item.title,
      scheduledTime: item.scheduledTime,
      logDate: item.logDate,
      fireAtMs: postAt.getTime(),
      fireTimeLabel: formatTimeHHMM(postAt)
    });
  }
  return plan.sort((a, b) => a.fireAtMs - b.fireAtMs);
}

export function getNextScheduledAlarm(schedule = []) {
  const now = Date.now();
  const future = buildTodayAlarmPlan(schedule).filter((p) => p.fireAtMs > now);
  return future[0] || null;
}

export function formatCountdown(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

// Strict exact-time client alarm loop: checks every 10s, rings ONLY within 90s of scheduled slot
export function startExactTimeAlarmLoop(getSchedule, onAlarmDue) {
  if (alarmInterval) clearInterval(alarmInterval);
  const check = () => {
    const schedule = getSchedule?.();
    if (!schedule || !schedule.length) return;
    const now = Date.now();
    const rung = loadRungSet();
    const plan = buildTodayAlarmPlan(schedule);

    for (const slot of plan) {
      if (rung.has(slot.key)) continue;
      const delta = now - slot.fireAtMs;
      // ONLY ring if we are right at the scheduled time (0 to 90s window) — NEVER flood all alerts!
      if (delta >= 0 && delta <= 90_000) {
        rung.add(slot.key);
        saveRungSet(rung);
        playRingChime();
        if (navigator.vibrate) {
          try { navigator.vibrate([250, 120, 250]); } catch {}
        }
        onAlarmDue?.(slot);
      }
    }
  };
  check();
  alarmInterval = setInterval(check, 10_000);
}

// Generate an .ics calendar file with native phone alarms (rings even when browser/app is completely closed & offline!)
export function downloadAlarmCalendar(habits = []) {
  const pad = (n) => String(n).padStart(2, '0');
  const now = new Date();
  const ymd = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const stamp = `${ymd}T${pad(now.getHours())}${pad(now.getMinutes())}00Z`;
  const dayCodes = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//NityaM Habit Tracker//Exact Phone Alarms//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:NityaM Habit & Medicine Alarms'
  ];

  for (const h of habits) {
    if (h.status === 'paused' || h.reminderEnabled === false) continue;
    const preMin = Math.max(0, Math.min(15, Number(h.preReminderMin ?? 10)));
    const postMin = Math.max(10, Math.min(15, Number(h.postFollowupMin ?? 15)));
    const times = h.timesOfDay?.length ? h.timesOfDay : ['08:00'];

    let rrule = 'FREQ=DAILY';
    if (h.frequency === 'weekly' || h.frequency === 'custom') {
      const days = (h.daysOfWeek || [0, 1, 2, 3, 4, 5, 6]).map((d) => dayCodes[d]).join(',');
      rrule = `FREQ=WEEKLY;BYDAY=${days}`;
    } else if (h.frequency === 'monthly') {
      rrule = `FREQ=MONTHLY;BYMONTHDAY=${Math.max(1, Math.min(31, Number(h.dayOfMonth || 1)))}`;
    }

    for (const tm of times) {
      const [hh, mm] = tm.split(':').map(Number);
      const dtStart = `${ymd}T${pad(hh)}${pad(mm)}00`;
      const endMin = mm + 15;
      const endH = hh + Math.floor(endMin / 60);
      const dtEnd = `${ymd}T${pad(endH % 24)}${pad(endMin % 60)}00`;
      const safeTitle = String(h.title || 'Habit').replace(/[,;\\]/g, ' ');
      const safeDesc = String(h.notes || 'NityaM scheduled reminder').replace(/\r?\n/g, ' ').replace(/[,;\\]/g, ' ');

      lines.push(
        'BEGIN:VEVENT',
        `UID:${h.id}-${pad(hh)}${pad(mm)}@nitya.app`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${dtStart}`,
        `DTEND:${dtEnd}`,
        `RRULE:${rrule}`,
        `SUMMARY:${h.category === 'medicine' ? '[Medicine] ' : ''}${safeTitle}`,
        `DESCRIPTION:${safeDesc}`,
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:Upcoming: ${safeTitle}`,
        `TRIGGER:-PT${preMin}M`,
        'END:VALARM',
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:Check-In: Did you complete ${safeTitle}?`,
        `TRIGGER:PT${postMin}M`,
        'END:VALARM',
        'END:VEVENT'
      );
    }
  }
  lines.push('END:VCALENDAR');

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'nitya-phone-alarms.ics';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function registerServiceWorker(onNotifActioned) {
  if (!('serviceWorker' in navigator)) return null;
  try {
    swRegistration = await navigator.serviceWorker.register('./sw.js', { scope: './' });
    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data?.type === 'NITYA_NOTIF_ACTIONED' && typeof onNotifActioned === 'function') {
        onNotifActioned(event.data);
      }
    });
    return swRegistration;
  } catch {
    return null;
  }
}

export function getNotificationPermission() {
  if (!('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export async function requestBrowserNotifications() {
  unlockAudio();
  if (!('Notification' in window)) return 'unsupported';
  return Notification.requestPermission();
}

export function isNativeAndroidApk() {
  try {
    return Boolean(window.NityaNative && window.NityaNative.isNativeApk && window.NityaNative.isNativeApk());
  } catch {
    return false;
  }
}

// Sync every active habit's Pre-Task & Post-Task alarms straight into native Android AlarmManager
// so notifications ring at the exact minute EVEN WHEN NityaM IS COMPLETELY CLOSED OR OFFLINE!
export function syncNativeAlarms(habits = []) {
  if (!isNativeAndroidApk()) return false;
  try {
    const alarms = [];
    for (const h of habits) {
      if (h.status === 'paused' || h.reminderEnabled === false) continue;
      const preMin = Math.max(0, Math.min(15, Number(h.preReminderMin ?? 10)));
      const postMin = Math.max(10, Math.min(15, Number(h.postFollowupMin ?? 15)));
      const times = h.timesOfDay?.length ? h.timesOfDay : ['08:00'];
      for (const tm of times) {
        const [hour, minute] = String(tm).split(':').map(Number);
        alarms.push({
          id: `${h.id}_${tm}_pre`,
          habitId: h.id,
          stage: 'pre',
          title: h.category === 'medicine' ? 'Upcoming Medicine' : 'Upcoming Habit',
          body: `${h.title} — ${preMin === 0 ? 'scheduled now' : `in ${preMin} min`} (${tm})`,
          scheduledTime: tm,
          hour,
          minute,
          offsetMin: -preMin,
          frequency: h.frequency || 'daily',
          daysOfWeek: h.daysOfWeek || [0, 1, 2, 3, 4, 5, 6],
          dayOfMonth: Number(h.dayOfMonth || 1),
          isCritical: Boolean(h.isCritical)
        });
        alarms.push({
          id: `${h.id}_${tm}_post`,
          habitId: h.id,
          stage: 'post',
          title: h.category === 'medicine' ? 'Medicine Check-In' : 'Did you complete this?',
          body: `Have you completed "${h.title}" scheduled at ${tm}?`,
          scheduledTime: tm,
          hour,
          minute,
          offsetMin: postMin,
          frequency: h.frequency || 'daily',
          daysOfWeek: h.daysOfWeek || [0, 1, 2, 3, 4, 5, 6],
          dayOfMonth: Number(h.dayOfMonth || 1),
          isCritical: Boolean(h.isCritical)
        });
      }
    }
    window.NityaNative.syncAlarms(JSON.stringify(alarms));
    return true;
  } catch {
    return false;
  }
}

export function drainNativePendingActions() {
  if (!isNativeAndroidApk()) return [];
  try {
    const raw = window.NityaNative.popPendingActions();
    const list = JSON.parse(raw || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function scheduleNativeTestAlarm(delaySeconds = 10, habit = null) {
  if (!isNativeAndroidApk()) return false;
  try {
    const title = habit ? `Test: ${habit.category === 'medicine' ? 'Medicine Alert' : 'Habit Reminder'}` : 'NityaM Native Alarm Test';
    const body = habit ? `${habit.title} — background alarm works even when NityaM is closed!` : 'Background alarm works even when NityaM is completely closed!';
    window.NityaNative.scheduleTestAlarm(delaySeconds, title, body, habit?.id || '');
    return true;
  } catch {
    return false;
  }
}

// Show native OS / mobile notification with interactive Done / Not Done / Snooze action buttons
export async function showOsNotification(notif) {
  playRingChime();
  if (navigator.vibrate) {
    try { navigator.vibrate([250, 120, 250]); } catch {}
  }
  if (!('Notification' in window) || Notification.permission !== 'granted') return false;
  try {
    const reg = swRegistration || (await navigator.serviceWorker?.ready);
    if (reg && reg.showNotification) {
      await reg.showNotification(notif.title || t('app.name'), {
        body: notif.body,
        tag: notif.id,
        renotify: true,
        requireInteraction: true,
        vibrate: [250, 120, 250],
        data: { notifId: notif.id, habitId: notif.habit_id, stage: notif.stage },
        actions: [
          { action: 'done', title: `✓ ${t('notif.action_done')}` },
          { action: 'not_done', title: `✕ ${t('notif.action_not_done')}` },
          { action: 'snooze', title: `⏱ ${t('notif.action_snooze')}` }
        ]
      });
      return true;
    }
    new Notification(notif.title || t('app.name'), { body: notif.body, vibrate: [250, 120, 250] });
    return true;
  } catch {
    return false;
  }
}
