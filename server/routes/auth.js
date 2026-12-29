// Accounts, sessions, the lock screen, and the user directory.
const failures = new Map(); // key -> { count, until }
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 10;

function checkRate(HttpError, key) {
  const f = failures.get(key);
  if (f && f.until > Date.now() && f.count >= MAX_FAILURES) {
    throw new HttpError(429, 'Too many wrong attempts. Wait a few minutes and try again.', 'rate_limited');
  }
}
let lastPrune = 0;
function noteFailure(key) {
  const now = Date.now();
  if (failures.size >= 10_000 && now - lastPrune >= 60_000) {
    lastPrune = now; // at most once a minute, so a full table does not cost a scan per request
    for (const [k, f] of failures) if (f.until <= now) failures.delete(k); // forget windows that are over
  }
  const f = failures.get(key);
  if (!f || f.until <= now) failures.set(key, { count: 1, until: now + WINDOW_MS });
  else f.count += 1;
}
// The same spelling rules as auth.findByUsername, so " Demo " counts against "demo".
const loginKey = (username) => `login:${String(username || '').trim().toLowerCase()}`;

export default function authRoutes(router, s) {
  const { auth, events, HttpError } = s;

  router.get('/api/health', () => ({
    ok: true,
    name: 'Studiolo',
    version: s.version,
    uptimeSeconds: Math.round((Date.now() - s.startedAt) / 1000),
    users: Object.keys(auth.users.data.byId).length,
  }), { auth: false });

  router.get('/api/auth/me', (ctx) => {
    if (!ctx.user) return { user: null };
    return { user: auth.publicUser(ctx.user), locked: !!ctx.session.locked };
  }, { auth: false });

  router.post('/api/auth/register', async (ctx) => {
    const { username, password, displayName } = await ctx.body();
    const user = auth.createUser({ username, password, displayName });
    const { token } = auth.createSession(user.id, ctx.req.headers['user-agent']);
    s.setSessionCookie(ctx.res, token);
    return { user: auth.publicUser(user) };
  }, { auth: false });

  router.post('/api/auth/login', async (ctx) => {
    const { username, password } = await ctx.body();
    const key = loginKey(username);
    checkRate(HttpError, key);
    const user = auth.findByUsername(username);
    if (!user || !auth.verifyPassword(password, user.passwordHash)) {
      noteFailure(key);
      throw new HttpError(401, 'Wrong username or password.', 'bad_credentials');
    }
    failures.delete(key);
    const { token } = auth.createSession(user.id, ctx.req.headers['user-agent']);
    s.setSessionCookie(ctx.res, token);
    return { user: auth.publicUser(user) };
  }, { auth: false });

  router.post('/api/auth/logout', (ctx) => {
    if (ctx.session) {
      auth.destroySession(ctx.session.id);
      events.closeSession(ctx.session.id);
    }
    s.clearSessionCookie(ctx.res);
    return { ok: true };
  }, { auth: false });

  router.post('/api/auth/lock', (ctx) => {
    ctx.session.locked = true;
    auth.sessions.save();
    return { locked: true };
  }, { allowLocked: true });

  router.post('/api/auth/unlock', async (ctx) => {
    const { password } = await ctx.body();
    const key = `unlock:${ctx.user.id}`;
    checkRate(HttpError, key);
    if (!auth.verifyPassword(password, ctx.user.passwordHash)) {
      noteFailure(key);
      throw new HttpError(401, 'Wrong password, try again.', 'bad_password');
    }
    failures.delete(key);
    ctx.session.locked = false;
    auth.sessions.save();
    return { locked: false };
  }, { allowLocked: true });

  router.patch('/api/auth/me', async (ctx) => {
    const { displayName, avatar } = await ctx.body();
    if (displayName !== undefined) {
      const name = String(displayName).trim().slice(0, 40);
      if (!name) throw new HttpError(400, 'Your name cannot be empty.');
      ctx.user.displayName = name;
    }
    if (avatar !== undefined) ctx.user.avatar = avatar === null ? null : String(avatar).slice(0, 64);
    auth.users.save();
    events.publish(ctx.user.id, 'profile.changed', auth.publicUser(ctx.user));
    return { user: auth.publicUser(ctx.user) };
  });

  router.post('/api/auth/password', async (ctx) => {
    const { current, next } = await ctx.body();
    if (!auth.verifyPassword(current, ctx.user.passwordHash)) throw new HttpError(401, 'Your current password is not right.');
    if (String(next || '').length < 6) throw new HttpError(400, 'Passwords need at least 6 characters.');
    ctx.user.passwordHash = auth.hashPassword(next);
    auth.users.save();
    for (const other of auth.sessionsOf(ctx.user.id)) {
      if (other.id !== ctx.session.id) {
        auth.destroySession(other.id);
        events.closeSession(other.id);
      }
    }
    return { ok: true };
  });

  router.get('/api/auth/sessions', (ctx) => ({
    sessions: auth.sessionsOf(ctx.user.id).map((x) => ({
      id: x.id.slice(0, 12),
      current: x.id === ctx.session.id,
      createdAt: x.createdAt,
      lastSeen: x.lastSeen,
      userAgent: x.userAgent,
    })),
  }));

  router.delete('/api/auth/sessions/:id', (ctx) => {
    const target = auth.sessionsOf(ctx.user.id).find((x) => x.id.startsWith(ctx.params.id) && ctx.params.id.length >= 12);
    if (!target) throw new HttpError(404, 'No such session.');
    auth.destroySession(target.id);
    events.closeSession(target.id);
    return { ok: true };
  });

  router.get('/api/users', () => ({
    users: Object.values(auth.users.data.byId).map(auth.publicUser),
  }));

  router.get('/api/events', (ctx) => {
    events.subscribe(ctx.user.id, ctx.session.id, ctx.req, ctx.res);
  }, { allowLocked: true });

  // Seed the demo account on first start so a visitor can look around at once.
  s.bus.once('server:ready', () => {
    if (!auth.findByUsername('demo')) {
      auth.createUser({ username: 'demo', password: 'demo', displayName: 'Demo' }, { skipPasswordRules: true });
    }
  });
}
