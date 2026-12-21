// Centralized reactive state store
export const state = {
  user: null,
  route: 'dashboard',
  theme: localStorage.getItem('nitya_theme') || 'light',
  dashboard: null,
  habits: [],
  goals: [],
  analytics: null,
  analyticsRange: 30,
  templates: [],
  notifications: [],
  mentors: null,
  sessions: [],
  shadeOpen: false,
  loading: true,
  habitFilter: 'all',
  habitSearch: '',
  showPaused: false
};

export function applyTheme(theme) {
  const resolved = theme === 'system'
    ? (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    : (theme === 'dark' ? 'dark' : 'light');
  state.theme = resolved;
  document.documentElement.setAttribute('data-theme', resolved);
  localStorage.setItem('nitya_theme', resolved);
}
