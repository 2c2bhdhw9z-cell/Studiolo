// Tiny router. Every file in server/routes/*.js exports `default (router, services)`.
// A handler receives `ctx` and either returns a value (sent as JSON, status 200)
// or writes to ctx.res itself. Throw HttpError for clean error responses.
//
// Route options:
//   auth: true (default)   -> 401 unless signed in
//   allowLocked: false     -> 423 while the session's screen is locked (set true for unlock, events, logout)

export class Router {
  constructor() {
    this.routes = [];
  }

  add(method, pattern, handler, options = {}) {
    const keys = [];
    const source = pattern
      .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\/:([A-Za-z_][A-Za-z0-9_]*)(\*)?/g, (_, key, star) => {
        keys.push(key);
        return star ? '(?:/(.*))?' : '/([^/]+)';
      });
    this.routes.push({
      method,
      pattern,
      re: new RegExp(`^${source}/?$`),
      keys,
      handler,
      options: { auth: true, allowLocked: false, ...options },
    });
  }

  get(p, h, o) { this.add('GET', p, h, o); }
  post(p, h, o) { this.add('POST', p, h, o); }
  put(p, h, o) { this.add('PUT', p, h, o); }
  patch(p, h, o) { this.add('PATCH', p, h, o); }
  delete(p, h, o) { this.add('DELETE', p, h, o); }

  match(method, pathname) {
    let otherMethod = false;
    for (const r of this.routes) {
      const m = r.re.exec(pathname);
      if (!m) continue;
      if (r.method !== method && !(method === 'HEAD' && r.method === 'GET')) {
        otherMethod = true;
        continue;
      }
      const params = {};
      r.keys.forEach((k, i) => {
        const raw = m[i + 1];
        params[k] = raw === undefined ? '' : safeDecode(raw);
      });
      return { route: r, params };
    }
    return otherMethod ? { methodNotAllowed: true } : null;
  }
}

function safeDecode(s) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}
