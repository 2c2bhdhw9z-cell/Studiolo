// Per-user settings: GET /api/settings, PATCH /api/settings { key: value, ... }.
// Unknown keys are kept if they are namespaced like "app.<id>.<name>".
const DEFAULTS = {
  theme: 'auto', // day | lamplight | auto
  accent: 'lapis', // lapis | vermilion | verdigris | ochre | malachite | murex
  wall: 'certosina',
  textScale: 1,
  reduceMotion: false,
  clock24: true,
  weekStart: 1, // 0 = Sunday, 1 = Monday
  pinned: null, // null = shell default
  dnd: false,
};

const CHECKS = {
  theme: (v) => ['day', 'lamplight', 'auto'].includes(v),
  accent: (v) => ['lapis', 'vermilion', 'verdigris', 'ochre', 'malachite', 'murex'].includes(v),
  wall: (v) => typeof v === 'string' && /^[a-z0-9-]{1,32}$/.test(v),
  textScale: (v) => typeof v === 'number' && v >= 0.8 && v <= 1.5,
  reduceMotion: (v) => typeof v === 'boolean',
  clock24: (v) => typeof v === 'boolean',
  weekStart: (v) => v === 0 || v === 1 || v === 6,
  pinned: (v) => v === null || (Array.isArray(v) && v.length <= 40 && v.every((x) => typeof x === 'string')),
  dnd: (v) => typeof v === 'boolean',
};

export default function settingsRoutes(router, s) {
  const { HttpError } = s;
  const docFor = (userId) => s.store.userDoc(userId, 'settings', {});

  s.getSettings = (userId) => ({ ...DEFAULTS, ...docFor(userId).data });

  router.get('/api/settings', (ctx) => ({ settings: s.getSettings(ctx.user.id) }));

  router.patch('/api/settings', async (ctx) => {
    const body = await ctx.body();
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'Send a JSON object.');
    const doc = docFor(ctx.user.id);
    for (const [key, value] of Object.entries(body)) {
      if (CHECKS[key]) {
        if (!CHECKS[key](value)) throw new HttpError(400, `That is not a valid value for ${key}.`);
      } else if (!/^app\.[a-z0-9-]{1,32}\.[A-Za-z0-9_.-]{1,64}$/.test(key)) {
        throw new HttpError(400, `Unknown setting: ${key}.`);
      } else if (JSON.stringify(value ?? null).length > 16 * 1024) {
        throw new HttpError(413, `The value for ${key} is too large.`);
      }
      if (value === null && !CHECKS[key]) delete doc.data[key];
      else doc.data[key] = value;
    }
    doc.save();
    const settings = s.getSettings(ctx.user.id);
    s.events.publish(ctx.user.id, 'settings.changed', { settings, origin: String(ctx.req.headers['x-client-id'] || '') });
    return { settings };
  });
}
