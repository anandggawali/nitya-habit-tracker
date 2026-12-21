// Lightweight API client using HttpOnly cookie sessions on Node server,
// or automatic local demo-backend when hosted statically on GitHub Pages.
export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function isStaticMode() {
  return Boolean(
    window.NITYA_STATIC_DEMO ||
    window.location.hostname.endsWith('.github.io') ||
    window.location.protocol === 'file:'
  );
}

let staticBackendPromise = null;
async function callStatic(path, options) {
  if (!staticBackendPromise) {
    staticBackendPromise = import('./demo-backend.js');
  }
  const mod = await staticBackendPromise;
  return mod.handleStaticApi(path, options);
}

export async function api(path, options = {}) {
  if (isStaticMode()) {
    return callStatic(path, options);
  }
  const opts = {
    method: options.method || 'GET',
    credentials: 'include',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {})
    }
  };
  if (options.body !== undefined) {
    opts.body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
  }
  const res = await fetch(path, opts);
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();
  if (!res.ok) {
    throw new ApiError(data?.error || 'Request failed', res.status, data?.code || 'ERROR');
  }
  return data;
}
