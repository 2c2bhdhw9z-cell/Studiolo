// Accounts and sessions. Passwords are hashed with scrypt; session tokens are random
// and only their SHA-256 hash is stored, so data/sessions.json cannot be replayed.
import crypto from 'node:crypto';
import { HttpError } from './http.js';

const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
export const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,23}$/;

export function createAuth(store, bus) {
  const users = store.doc('users.json', { byId: {} });
  const sessions = store.doc('sessions.json', { byId: {} });

  function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
    const key = crypto.scryptSync(String(password), salt, 64).toString('hex');
    return `scrypt:${salt}:${key}`;
  }

  function verifyPassword(password, stored) {
    const [, salt, key] = String(stored || '').split(':');
    if (!salt || !key) return false;
    const got = crypto.scryptSync(String(password), salt, 64);
    const want = Buffer.from(key, 'hex');
    return got.length === want.length && crypto.timingSafeEqual(got, want);
  }

  const tokenId = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

  function getUser(id) {
    return users.data.byId[id] || null;
  }

  function findByUsername(username) {
    const u = String(username || '').trim().toLowerCase();
    return Object.values(users.data.byId).find((x) => x.username === u) || null;
  }

  function publicUser(u) {
    if (!u) return null;
    return { id: u.id, username: u.username, displayName: u.displayName, avatar: u.avatar || null, createdAt: u.createdAt };
  }

  function createUser({ username, password, displayName }, { skipPasswordRules = false } = {}) {
    const name = String(username || '').trim().toLowerCase();
    if (!USERNAME_RE.test(name)) {
      throw new HttpError(400, 'Usernames are 3 to 24 characters: letters, numbers, dot, dash or underscore.', 'bad_username');
    }
    if (!skipPasswordRules && String(password || '').length < 6) {
      throw new HttpError(400, 'Passwords need at least 6 characters.', 'weak_password');
    }
    if (findByUsername(name)) throw new HttpError(409, 'That username is taken.', 'username_taken');
    const id = `u_${crypto.randomBytes(6).toString('hex')}`;
    const user = {
      id,
      username: name,
      displayName: String(displayName || '').trim().slice(0, 40) || name,
      avatar: null,
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    };
    users.data.byId[id] = user;
    users.save();
    bus.emit('user:created', user);
    return user;
  }

  function createSession(userId, userAgent = '') {
    const token = crypto.randomBytes(32).toString('base64url');
    const id = tokenId(token);
    sessions.data.byId[id] = {
      id,
      userId,
      createdAt: Date.now(),
      lastSeen: Date.now(),
      locked: false,
      userAgent: String(userAgent).slice(0, 200),
    };
    sessions.save();
    return { token, session: sessions.data.byId[id] };
  }

  function getSession(token) {
    if (!token) return null;
    const s = sessions.data.byId[tokenId(token)];
    if (!s) return null;
    if (Date.now() - s.lastSeen > SESSION_MS || !getUser(s.userId)) {
      delete sessions.data.byId[s.id];
      sessions.save();
      return null;
    }
    if (Date.now() - s.lastSeen > 60_000) {
      s.lastSeen = Date.now();
      sessions.save();
    }
    return s;
  }

  function destroySession(id) {
    delete sessions.data.byId[id];
    sessions.save();
  }

  function sessionsOf(userId) {
    return Object.values(sessions.data.byId).filter((s) => s.userId === userId);
  }

  return {
    users,
    sessions,
    hashPassword,
    verifyPassword,
    getUser,
    findByUsername,
    publicUser,
    createUser,
    createSession,
    getSession,
    destroySession,
    sessionsOf,
  };
}
