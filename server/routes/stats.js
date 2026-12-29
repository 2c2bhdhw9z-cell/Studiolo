// System statistics for the Orrery system monitor, and who is online.
//   GET /api/stats          -> real numbers about this server and the signed-in user's storage
//   GET /api/stats/history  -> { intervalSeconds: 10, samples: [...] } for the last 30 minutes
//   GET /api/presence       -> { users: [{ id, displayName }] } of everyone online now
import os from 'node:os';
import fsp from 'node:fs/promises';
import path from 'node:path';

const SAMPLE_MS = 10_000;
const KEEP_SAMPLES = (30 * 60_000) / SAMPLE_MS; // 30 minutes
const STORAGE_CACHE_MS = 10_000;
const MAX_WALK_ENTRIES = 200_000;
const SESSION_MS = 30 * 24 * 60 * 60 * 1000; // same lifetime as server/lib/auth.js

const round1 = (n) => Math.round(n * 10) / 10;
const round2 = (n) => Math.round(n * 100) / 100;

function cpuTimes() {
  let idle = 0;
  let total = 0;
  for (const c of os.cpus()) {
    for (const v of Object.values(c.times)) total += v;
    idle += c.times.idle;
  }
  return { idle, total };
}

/** Bytes, files and folders under dir. Symbolic links are not followed. */
async function walk(dir) {
  let bytes = 0;
  let files = 0;
  let folders = 0;
  let seen = 0;
  const stack = [dir];
  while (stack.length) {
    const d = stack.pop();
    let entries;
    try {
      entries = await fsp.readdir(d, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      if (++seen > MAX_WALK_ENTRIES) return { bytes, files, folders, complete: false };
      const p = path.join(d, e.name);
      if (e.isDirectory()) {
        folders += 1;
        stack.push(p);
      } else if (e.isFile()) {
        try {
          bytes += (await fsp.lstat(p)).size;
          files += 1;
        } catch {
          /* removed while we walked */
        }
      }
    }
  }
  return { bytes, files, folders, complete: true };
}

export default function statsRoutes(router, s) {
  const { auth, events } = s;

  // ---- CPU use between two moments (process: % of one core; system: % of all cores).
  // The sampler and /api/stats keep separate baselines, so polling the monitor never skews the history.
  const cpuMeter = () => {
    let last = { usage: process.cpuUsage(), hr: process.hrtime.bigint(), sys: cpuTimes() };
    let value = { processPercent: 0, systemPercent: 0 };
    return () => {
      const hr = process.hrtime.bigint();
      const elapsedUs = Number(hr - last.hr) / 1000;
      if (elapsedUs < 250_000) return value; // too short a window to mean anything
      const usage = process.cpuUsage(last.usage);
      const sys = cpuTimes();
      const dt = sys.total - last.sys.total;
      value = {
        processPercent: round1(((usage.user + usage.system) / elapsedUs) * 100),
        systemPercent: dt > 0 ? round1((1 - (sys.idle - last.sys.idle) / dt) * 100) : 0,
      };
      last = { usage: process.cpuUsage(), hr, sys };
      return value;
    };
  };
  const sampleCpu = cpuMeter();
  const liveCpu = cpuMeter();

  const activeSessions = () => {
    const now = Date.now();
    return Object.values(auth.sessions.data.byId).filter((x) => now - x.lastSeen <= SESSION_MS && auth.getUser(x.userId)).length;
  };

  // ---- History: a sample every 10 s, the last 30 minutes kept in memory.
  const samples = [];
  function sample() {
    const cpu = sampleCpu();
    const mem = process.memoryUsage();
    const [load1, load5, load15] = os.loadavg();
    samples.push({
      t: Date.now(),
      rss: mem.rss,
      heapUsed: mem.heapUsed,
      systemUsed: os.totalmem() - os.freemem(),
      systemTotal: os.totalmem(),
      load1: round2(load1),
      load5: round2(load5),
      load15: round2(load15),
      cpuProcess: cpu.processPercent,
      cpuSystem: cpu.systemPercent,
      online: events.onlineUserIds().length,
    });
    if (samples.length > KEEP_SAMPLES) samples.splice(0, samples.length - KEEP_SAMPLES);
  }
  // First sample one second after start (a meaningful CPU window), then every 10 s.
  setTimeout(sample, 1000).unref();
  setInterval(sample, SAMPLE_MS).unref();

  // ---- Storage of one user's files (and trash, which also counts toward the quota), cached for 10 s.
  // The folders are only read, never created: the files API seeds a user's starter folders the first
  // time data/users/<id>/files is missing, so creating it here would skip that seeding.
  const storage = new Map(); // userId -> { at, value, pending }
  async function storageOf(userId) {
    const hit = storage.get(userId);
    if (hit?.value && Date.now() - hit.at < STORAGE_CACHE_MS) return hit.value;
    if (hit?.pending) return hit.pending;
    const base = s.store.userDir(userId); // validates the id
    const pending = Promise.all([walk(path.join(base, 'files')), walk(path.join(base, 'trash'))])
      .then(([files, trash]) => {
        const value = { ...files, trashBytes: trash.bytes, totalBytes: files.bytes + trash.bytes, measuredAt: new Date().toISOString() };
        storage.set(userId, { at: Date.now(), value });
        return value;
      })
      .catch((err) => {
        storage.delete(userId);
        throw err;
      });
    storage.set(userId, { ...hit, pending });
    return pending;
  }

  router.get('/api/stats', async (ctx) => {
    const mem = process.memoryUsage();
    const cpus = os.cpus();
    const total = os.totalmem();
    const free = os.freemem();
    const cpuNow = liveCpu();
    return {
      time: new Date().toISOString(),
      server: {
        name: 'Studiolo',
        version: s.version,
        startedAt: new Date(s.startedAt).toISOString(),
        uptimeSeconds: Math.round((Date.now() - s.startedAt) / 1000),
        node: process.version,
        platform: process.platform,
        arch: process.arch,
        osRelease: os.release(),
        osUptimeSeconds: Math.round(os.uptime()),
      },
      cpu: {
        count: cpus.length,
        model: cpus[0]?.model?.trim() || '',
        loadAverage: os.loadavg(),
        processPercent: cpuNow.processPercent,
        systemPercent: cpuNow.systemPercent,
      },
      memory: {
        process: { rss: mem.rss, heapUsed: mem.heapUsed, heapTotal: mem.heapTotal, external: mem.external },
        system: { total, free, used: total - free },
      },
      users: {
        total: Object.keys(auth.users.data.byId).length,
        sessions: activeSessions(),
        online: events.onlineUserIds().length,
      },
      storage: await storageOf(ctx.user.id),
    };
  });

  router.get('/api/stats/history', () => ({ intervalSeconds: SAMPLE_MS / 1000, samples }));

  router.get('/api/presence', () => ({
    users: events
      .onlineUserIds()
      .map((id) => auth.getUser(id))
      .filter(Boolean)
      .map((u) => ({ id: u.id, displayName: u.displayName })),
  }));
}
