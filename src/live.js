// Server-sent events: one stream per open tab, addressed by user id.
const clients = new Map();

export const isOnline = (userId) => clients.has(userId);

export function push(userIds, data) {
  const line = `data: ${JSON.stringify(data)}\n\n`;
  for (const id of new Set(userIds)) for (const res of clients.get(id) || []) res.write(line);
}

export function stream(req, res) {
  const id = req.user.id;
  const set = clients.get(id) || new Set();
  // Keep a handful of tabs per person; the oldest gives way.
  if (set.size >= 6) set.values().next().value.end();
  set.add(res);
  clients.set(id, set);
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('retry: 3000\n\n');
  const beat = setInterval(() => res.write(': ping\n\n'), 25_000);
  res.on('close', () => {
    clearInterval(beat);
    set.delete(res);
    if (!set.size) clients.delete(id);
  });
}
