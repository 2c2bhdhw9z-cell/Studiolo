// JSON-file persistence with atomic writes (write temp file, then rename).
// Each document is cached in memory; call doc.save() after mutating doc.data.
// Everything a user owns lives under data/users/<userId>/ so users never share storage.
import fs from 'node:fs';
import path from 'node:path';

class JsonDoc {
  constructor(file, fallback) {
    this.file = file;
    this.timer = null;
    try {
      this.data = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (err) {
      if (err.code !== 'ENOENT') console.error(`[store] could not read ${file}: ${err.message}`);
      this.data = typeof fallback === 'function' ? fallback() : structuredClone(fallback ?? {});
    }
  }

  save() {
    if (this.timer) return;
    this.timer = setTimeout(() => this.flush(), 20);
  }

  flush() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data));
    fs.renameSync(tmp, this.file);
  }
}

export function createStore(dataDir) {
  const docs = new Map();
  fs.mkdirSync(dataDir, { recursive: true });
  return {
    dataDir,
    /** Shared document, e.g. store.doc('users.json', { byId: {} }) */
    doc(relPath, fallback = {}) {
      const file = path.join(dataDir, relPath);
      let d = docs.get(file);
      if (!d) {
        d = new JsonDoc(file, fallback);
        docs.set(file, d);
      }
      return d;
    },
    /** Per-user document: data/users/<userId>/<name>.json */
    userDoc(userId, name, fallback = {}) {
      if (!/^[A-Za-z0-9_-]+$/.test(userId)) throw new Error('bad user id');
      return this.doc(path.join('users', userId, `${name}.json`), fallback);
    },
    /** Per-user directory (created on demand): data/users/<userId>/<parts...> */
    userDir(userId, ...parts) {
      if (!/^[A-Za-z0-9_-]+$/.test(userId)) throw new Error('bad user id');
      const dir = path.join(dataDir, 'users', userId, ...parts);
      fs.mkdirSync(dir, { recursive: true });
      return dir;
    },
    flushAll() {
      for (const d of docs.values()) if (d.timer) d.flush();
    },
  };
}
