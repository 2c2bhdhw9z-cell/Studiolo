// Server-sent events: one channel per user, reaching every open tab of that user.
//   events.publish(userId, 'fs.changed', { path })
//   events.publish(userId, 'notification', {...}, { exceptSession: ctx.session.id })
//   events.broadcast('presence', {...})        -> every signed-in user
export function createEvents() {
  const clients = new Map(); // userId -> Set<{ res, sessionId }>

  function write(client, payload) {
    try {
      client.res.write(payload);
    } catch {
      /* socket already gone */
    }
  }

  function publish(userId, type, data = {}, { exceptSession } = {}) {
    const set = clients.get(userId);
    if (!set) return;
    const payload = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const c of set) {
      if (exceptSession && c.sessionId === exceptSession) continue;
      write(c, payload);
    }
  }

  function broadcast(type, data = {}) {
    for (const userId of clients.keys()) publish(userId, type, data);
  }

  function subscribe(userId, sessionId, req, res) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write('retry: 2000\nevent: hello\ndata: {}\n\n');
    const client = { res, sessionId };
    if (!clients.has(userId)) clients.set(userId, new Set());
    clients.get(userId).add(client);
    const ping = setInterval(() => write(client, ': ping\n\n'), 20000);
    req.on('close', () => {
      clearInterval(ping);
      const set = clients.get(userId);
      if (!set) return;
      set.delete(client);
      if (!set.size) clients.delete(userId);
    });
  }

  /** End every stream of one session (used on sign-out). */
  function closeSession(sessionId) {
    for (const set of clients.values()) {
      for (const c of set) {
        if (c.sessionId === sessionId) {
          write(c, 'event: signed-out\ndata: {}\n\n');
          c.res.end();
          set.delete(c);
        }
      }
    }
  }

  function onlineUserIds() {
    return [...clients.keys()];
  }

  return { publish, broadcast, subscribe, closeSession, onlineUserIds };
}
