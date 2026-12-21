import { api } from './api.js';

let currentLang = localStorage.getItem('nitya_lang') || 'en';
let messages = {};
const cache = new Map();

export function getLang() {
  return currentLang;
}

export async function loadLanguage(lang) {
  const normalized = ['en', 'hi', 'mr'].includes(lang) ? lang : 'en';
  currentLang = normalized;
  localStorage.setItem('nitya_lang', normalized);
  document.documentElement.lang = normalized;

  if (cache.has(normalized)) {
    messages = cache.get(normalized);
    return messages;
  }
  try {
    const res = await api(`/api/i18n?lang=${normalized}`);
    messages = res.messages || {};
    cache.set(normalized, messages);
  } catch {
    messages = cache.get('en') || {};
  }
  return messages;
}

export function t(key, params = {}) {
  let str = messages[key] ?? key;
  for (const [k, v] of Object.entries(params)) {
    str = str.replaceAll(`{${k}}`, String(v));
  }
  return str;
}

export function langLabel(code) {
  return code === 'hi' ? 'हिन्दी' : code === 'mr' ? 'मराठी' : 'English';
}
