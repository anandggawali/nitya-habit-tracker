import { api } from './api.js';
import { getLang } from './i18n.js';

const QUEUE_KEY = 'nitya_sync_queue_v1';

// ---------------- OFFLINE-FIRST SYNC QUEUE ----------------
export function getSyncQueue() {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]');
  } catch {
    return [];
  }
}

export function getQueuedCount() {
  return getSyncQueue().length;
}

export function queueOfflineMutation(path, options = {}) {
  const q = getSyncQueue();
  q.push({ id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, path, options, ts: Date.now() });
  try { localStorage.setItem(QUEUE_KEY, JSON.stringify(q)); } catch {}
}

export async function flushOfflineQueue() {
  if (!navigator.onLine) return 0;
  const q = getSyncQueue();
  if (!q.length) return 0;
  const remaining = [];
  let synced = 0;
  for (const item of q) {
    try {
      await api(item.path, item.options);
      synced++;
    } catch (err) {
      if (err.status && err.status < 500) continue; // drop invalid 4xx
      remaining.push(item);
    }
  }
  try { localStorage.setItem(QUEUE_KEY, JSON.stringify(remaining)); } catch {}
  return synced;
}

// ---------------- QUIET HOURS & BYPASS ----------------
export function isInQuietHours(user, date = new Date()) {
  if (!user || !user.quietHoursEnabled) return false;
  const [sh, sm] = String(user.quietStart || '22:30').split(':').map(Number);
  const [eh, em] = String(user.quietEnd || '06:30').split(':').map(Number);
  const cur = date.getHours() * 60 + date.getMinutes();
  const start = sh * 60 + sm;
  const end = eh * 60 + em;
  if (start <= end) return cur >= start && cur < end;
  return cur >= start || cur < end; // overnight window e.g. 22:30 -> 06:30
}

// ---------------- VOICE-TO-LOG & READ-ALOUD ----------------
function speechLocale() {
  const l = getLang();
  return l === 'hi' ? 'hi-IN' : l === 'mr' ? 'mr-IN' : 'en-IN';
}

export function isVoiceSupported() {
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function startVoiceInput(onText, onError, onEnd) {
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Rec) {
    onError?.('Voice input is not supported in this browser.');
    return null;
  }
  try {
    const rec = new Rec();
    rec.lang = speechLocale();
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      const text = e.results?.[0]?.[0]?.transcript || '';
      if (text) onText?.(text.trim());
    };
    rec.onerror = (e) => onError?.(e.error || 'Voice error');
    rec.onend = () => onEnd?.();
    rec.start();
    return rec;
  } catch (err) {
    onError?.(err.message);
    return null;
  }
}

export function speakReminder(text) {
  if (!('speechSynthesis' in window) || !text) return false;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(String(text));
    utter.lang = speechLocale();
    utter.rate = 0.96;
    utter.pitch = 1.0;
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    return false;
  }
}

// ---------------- BIOMETRIC APP LOCK (WebAuthn Platform Authenticator) ----------------
export function isBiometricSupported() {
  return Boolean(window.PublicKeyCredential && navigator.credentials?.create);
}

function bufToB64(buf) {
  return btoa(String.fromCharCode(...new Uint8Array(buf)));
}

function b64ToBuf(b64) {
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr.buffer;
}

export async function enrollBiometricLock(user) {
  if (!isBiometricSupported()) {
    return { supported: false, credId: 'pin-fallback' };
  }
  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const userIdBytes = new TextEncoder().encode(user.id || 'nitya-user');
    const cred = await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { name: 'NityaM Habit Tracker' },
        user: { id: userIdBytes, name: user.email || 'user@nitya.app', displayName: user.name || 'NityaM User' },
        pubKeyCredParams: [{ alg: -7, type: 'public-key' }, { alg: -257, type: 'public-key' }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'preferred' },
        timeout: 45000
      }
    });
    return { supported: true, credId: bufToB64(cred.rawId) };
  } catch {
    return { supported: false, credId: 'pin-fallback' };
  }
}

export async function verifyBiometricUnlock(credId) {
  if (!isBiometricSupported() || !credId || credId === 'pin-fallback') return false;
  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        allowCredentials: [{ id: b64ToBuf(credId), type: 'public-key' }],
        userVerification: 'preferred',
        timeout: 45000
      }
    });
    return Boolean(assertion);
  } catch {
    return false;
  }
}
