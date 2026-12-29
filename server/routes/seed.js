// Seeds every new account with sample content that apps ship in their own folder:
//   web/apps/<id>/seed/files/<Folder>/<file>    copied into the user's files (never overwriting)
//   web/apps/<id>/seed/data/<collection>.json   array of items inserted into /api/data/<id>/<collection>
// String values like "@today+1d 09:30" or "@now+2h" become ISO times at seeding (server's local time zone).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const REL_RE = /^@(today|now)((?:[+-]\d+[dhm])*)(?: (\d{1,2}):(\d{2}))?$/;

function resolveRelative(value, base) {
  const m = REL_RE.exec(value);
  if (!m) return value;
  const d = new Date(base);
  if (m[1] === 'today') d.setHours(0, 0, 0, 0);
  for (const [, sign, n, unit] of m[2].matchAll(/([+-])(\d+)([dhm])/g)) {
    const k = (sign === '-' ? -1 : 1) * Number(n);
    if (unit === 'd') d.setDate(d.getDate() + k);
    if (unit === 'h') d.setHours(d.getHours() + k);
    if (unit === 'm') d.setMinutes(d.getMinutes() + k);
  }
  if (m[3] !== undefined) d.setHours(Number(m[3]), Number(m[4]), 0, 0);
  return d.toISOString();
}

function deepResolve(v, base) {
  if (typeof v === 'string') return resolveRelative(v, base);
  if (Array.isArray(v)) return v.map((x) => deepResolve(x, base));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deepResolve(x, base)]));
  return v;
}

function copyMissing(src, dest) {
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const from = path.join(src, entry.name);
    const to = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      fs.mkdirSync(to, { recursive: true });
      copyMissing(from, to);
    } else if (entry.isFile() && !fs.existsSync(to)) {
      fs.copyFileSync(from, to);
    }
  }
}

export default function seedRoutes(router, s) {
  const appsDir = path.join(s.root, 'web', 'apps');

  s.bus.on('user:created', (user) => {
    let apps = [];
    try {
      apps = fs.readdirSync(appsDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
    } catch {
      return;
    }
    const base = Date.now();
    for (const app of apps) {
      const seedDir = path.join(appsDir, app, 'seed');
      if (!fs.existsSync(seedDir)) continue;
      try {
        const filesDir = path.join(seedDir, 'files');
        if (fs.existsSync(filesDir)) copyMissing(filesDir, s.store.userDir(user.id, 'files'));
        const dataDir = path.join(seedDir, 'data');
        if (fs.existsSync(dataDir) && /^[a-z0-9][a-z0-9-]{0,31}$/.test(app)) {
          const doc = s.store.userDoc(user.id, `data-${app}`, {});
          for (const file of fs.readdirSync(dataDir).filter((f) => f.endsWith('.json'))) {
            const collection = file.slice(0, -5);
            const items = JSON.parse(fs.readFileSync(path.join(dataDir, file), 'utf8'));
            if (!Array.isArray(items)) continue;
            doc.data[collection] = doc.data[collection] || {};
            const now = new Date().toISOString();
            for (const raw of items) {
              const item = deepResolve(raw, base);
              const id = String(item.id || crypto.randomBytes(8).toString('hex'));
              doc.data[collection][id] = { ...item, id, createdAt: now, updatedAt: now, rev: 1 };
            }
          }
          doc.save();
        }
      } catch (err) {
        console.warn(`[seed] ${app}: ${err.message}`);
      }
    }
  });
}
