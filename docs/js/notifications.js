import { t } from './i18n.js';

let swRegistration = null;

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
  if (!('Notification' in window)) return 'unsupported';
  const perm = await Notification.requestPermission();
  return perm;
}

// Show native OS notification with interactive Done / Not Done / Snooze action buttons
export async function showOsNotification(notif) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return false;
  try {
    const reg = swRegistration || (await navigator.serviceWorker?.ready);
    if (reg && reg.showNotification) {
      await reg.showNotification(notif.title || t('app.name'), {
        body: notif.body,
        tag: notif.id,
        renotify: true,
        requireInteraction: notif.stage === 'post',
        data: { notifId: notif.id, habitId: notif.habit_id, stage: notif.stage },
        actions: [
          { action: 'done', title: `✓ ${t('notif.action_done')}` },
          { action: 'not_done', title: `✕ ${t('notif.action_not_done')}` },
          { action: 'snooze', title: `⏱ ${t('notif.action_snooze')}` }
        ]
      });
      return true;
    }
    new Notification(notif.title || t('app.name'), { body: notif.body });
    return true;
  } catch {
    return false;
  }
}
