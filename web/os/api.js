// HTTP + live-event client used by the shell and every app.
//   const { files } = await api.get('/api/fs/list?path=/Documents');
//   await api.post('/api/auth/lock');
//   const off = events.on('fs.changed', (data) => ...);
export class ApiError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// Each tab has its own id; the server echoes it as `origin` on data.changed / settings.changed
// so a tab can skip its own echoes and never disturb what the person is typing.
export const clientId = (globalThis.crypto?.randomUUID?.() || String(Math.random()).slice(2)).slice(0, 12);
export const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

const listeners = new Map(); // type -> Set<fn>
function emitLocal(type, data) {
  for (const fn of listeners.get(type) || []) {
    try {
      fn(data);
    } catch (err) {
      console.error(`[events] ${type} listener failed`, err);
    }
  }
}

async function request(method, url, body, { headers = {}, raw = false, signal } = {}) {
  const h = { 'X-Requested-With': 'studiolo', 'X-Client-Id': clientId, 'X-Time-Zone': timeZone, ...headers };
  let payload = body;
  const isBinary = body instanceof Blob || body instanceof ArrayBuffer || ArrayBuffer.isView(body) || body instanceof FormData;
  if (body !== undefined && !isBinary && typeof body !== 'string') {
    h['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(url, { method, headers: h, body: payload, credentials: 'same-origin', signal });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError(0, 'Cannot reach the Studiolo server. Check that it is running.', 'offline');
  }
  if (res.status === 401 && !url.startsWith('/api/auth/')) emitLocal('signed-out', {});
  if (res.status === 423) emitLocal('locked', {});
  if (raw) {
    if (!res.ok) throw new ApiError(res.status, await res.text().catch(() => res.statusText));
    return res;
  }
  const text = await res.text();
  let data = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }
  if (!res.ok) throw new ApiError(res.status, data.error || res.statusText, data.code);
  return data;
}

export const api = {
  get: (url, opts) => request('GET', url, undefined, opts),
  post: (url, body, opts) => request('POST', url, body ?? {}, opts),
  put: (url, body, opts) => request('PUT', url, body ?? {}, opts),
  patch: (url, body, opts) => request('PATCH', url, body ?? {}, opts),
  del: (url, opts) => request('DELETE', url, undefined, opts),
  request,
};

let source = null;
export const events = {
  on(type, fn) {
    if (!listeners.has(type)) listeners.set(type, new Set());
    listeners.get(type).add(fn);
    if (source && type !== 'signed-out' && type !== 'locked') attach(type);
    return () => listeners.get(type)?.delete(fn);
  },
  emit: emitLocal,
  connect() {
    if (source) return;
    source = new EventSource('/api/events');
    source.addEventListener('signed-out', () => emitLocal('signed-out', {}));
    for (const type of listeners.keys()) attach(type);
    source.onopen = () => emitLocal('connection', { online: true });
    source.onerror = () => emitLocal('connection', { online: false });
  },
  disconnect() {
    source?.close();
    source = null;
    attached.clear();
  },
};

const attached = new Set();
function attach(type) {
  if (!source || attached.has(type)) return;
  attached.add(type);
  source.addEventListener(type, (e) => {
    let data = {};
    try {
      data = JSON.parse(e.data || '{}');
    } catch {
      /* ignore */
    }
    emitLocal(type, data);
  });
}
