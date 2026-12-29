// GET /api/apps lists every app manifest in web/apps/<id>/manifest.json.
import fs from 'node:fs';
import path from 'node:path';

export default function appsRoutes(router, s) {
  const appsDir = path.join(s.root, 'web', 'apps');

  function readManifests() {
    const out = [];
    let dirs = [];
    try {
      dirs = fs.readdirSync(appsDir, { withFileTypes: true }).filter((d) => d.isDirectory());
    } catch {
      return out;
    }
    for (const d of dirs) {
      const file = path.join(appsDir, d.name, 'manifest.json');
      if (!fs.existsSync(file)) continue;
      try {
        const m = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (m.id !== d.name || !m.name || !m.entry) throw new Error('needs id (same as folder), name and entry');
        out.push({ order: 100, category: 'work', fileTypes: [], single: false, ...m });
      } catch (err) {
        console.warn(`[apps] skipping ${d.name}: ${err.message}`);
      }
    }
    return out.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  }

  router.get('/api/apps', () => ({ apps: readManifests() }), { auth: false });
}
