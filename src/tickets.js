// Support tickets between members and the Nexus team.
import { q, one } from './db.js';
import { config } from './config.js';
import * as S from './services.js';
import { push } from './live.js';

export const CATEGORIES = ['support', 'report', 'suggestion', 'other'];
export const PRIORITIES = ['low', 'normal', 'high'];
export const STATUSES = ['open', 'answered', 'closed'];

const text = (value, max) => String(value ?? '').trim().slice(0, max);
const int = (value) => (/^\d{1,9}$/.test(String(value)) ? Number(value) : 0);
const fail = (code, status = 400) => {
  throw new S.AppError(code, status);
};
const withAvatar = (r) => ({ ...r, avatar_url: S.avatarUrl({ id: r.user_id, avatar: r.avatar }) });
const link = (id) => `/dashboard?tab=tickets&t=${id}`;
const staffIds = async () => (await q('SELECT id FROM users WHERE (is_moderator OR id=$1) AND NOT is_banned', [config.ownerId])).map((r) => r.id);

const TICKET = `SELECT t.*, u.display_name, u.avatar, a.display_name AS assignee FROM tickets t
  JOIN users u ON u.id=t.user_id LEFT JOIN users a ON a.id=t.assignee_id`;

/** `all` shows the whole queue and only works for staff. */
export async function list(user, { all, status }) {
  const where = [];
  const params = [];
  if (!(all && S.isStaff(user))) where.push(`t.user_id=$${params.push(user.id)}`);
  if (STATUSES.includes(status)) where.push(`t.status=$${params.push(status)}`);
  const rows = await q(
    `${TICKET} ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY (t.status='closed'), array_position(ARRAY['high','normal','low'], t.priority), t.updated_at DESC LIMIT 100`,
    params,
  );
  return rows.map(withAvatar);
}

async function access(user, id) {
  if (!user) fail('login_required', 401);
  const ticket = await one(`${TICKET} WHERE t.id=$1`, [int(id)]);
  if (!ticket || (ticket.user_id !== user.id && !S.isStaff(user))) fail('not_found', 404);
  return ticket;
}

export async function get(user, id) {
  const ticket = await access(user, id);
  const rows = await q(
    `SELECT m.*, u.display_name, u.avatar, (u.is_moderator OR u.id=$3) AS from_staff FROM ticket_messages m JOIN users u ON u.id=m.user_id
     WHERE m.ticket_id=$1 AND (NOT m.internal OR $2) ORDER BY m.id`,
    [ticket.id, S.isStaff(user), config.ownerId],
  );
  return { ...withAvatar(ticket), messages: rows.map(withAvatar) };
}

export async function create(user, body) {
  // Banned members and maintenance mode can still reach the team: this is how they appeal.
  if (!user) fail('login_required', 401);
  const subject = text(body.subject, 100);
  const details = text(body.body, 3000);
  if (subject.length < 3) fail('title_short');
  if (!details) fail('message_empty');
  const open = await one(`SELECT count(*)::int AS n FROM tickets WHERE user_id=$1 AND status<>'closed'`, [user.id]);
  if (open.n >= 5 && !S.isStaff(user)) fail('ticket_limit');
  const recent = await one(`SELECT count(*)::int AS n FROM tickets WHERE user_id=$1 AND created_at > now() - interval '1 hour'`, [user.id]);
  if (recent.n >= 8 && !S.isStaff(user)) fail('slow_down', 429);
  const category = CATEGORIES.includes(body.category) ? body.category : 'support';
  const { id } = await one('INSERT INTO tickets (user_id, subject, category) VALUES ($1,$2,$3) RETURNING id', [user.id, subject, category]);
  await q('INSERT INTO ticket_messages (ticket_id, user_id, body) VALUES ($1,$2,$3)', [id, user.id, details]);
  const staff = await staffIds();
  for (const s of staff) await S.notify(s, 'ticket', user.id, null, subject, link(id));
  push(staff, { type: 'ticket', ticket: id });
  return { id };
}

export async function reply(user, id, body) {
  const ticket = await access(user, id);
  if (ticket.status === 'closed') fail('ticket_closed');
  const content = text(body.body, 3000);
  if (!content) fail('message_empty');
  const recent = await one(`SELECT count(*)::int AS n FROM ticket_messages WHERE user_id=$1 AND created_at > now() - interval '1 minute'`, [user.id]);
  if (recent.n >= 10) fail('slow_down', 429);
  const staff = S.isStaff(user);
  const internal = staff && !!body.internal;
  await q('INSERT INTO ticket_messages (ticket_id, user_id, body, internal) VALUES ($1,$2,$3,$4)', [ticket.id, user.id, content, internal]);
  const mine = ticket.user_id === user.id;
  if (!internal) await q('UPDATE tickets SET status=$2, updated_at=now() WHERE id=$1', [ticket.id, mine ? 'open' : 'answered']);
  const others = mine ? (ticket.assignee_id ? [ticket.assignee_id] : await staffIds()) : internal ? [] : [ticket.user_id];
  for (const to of others) await S.notify(to, 'ticket_reply', user.id, null, ticket.subject, link(ticket.id));
  push([...(await staffIds()), ...(internal ? [] : [ticket.user_id])], { type: 'ticket', ticket: ticket.id });
  return { ok: true };
}

export async function update(user, id, body) {
  const ticket = await access(user, id);
  const staff = S.isStaff(user);
  let { status, priority, assignee_id: assignee } = ticket;
  // Members may only close or reopen their own ticket.
  if (body.status === 'closed' || body.status === 'open') status = body.status;
  if (staff && PRIORITIES.includes(body.priority)) priority = body.priority;
  if (staff && 'assign' in body) assignee = body.assign ? user.id : null;
  await q('UPDATE tickets SET status=$2, priority=$3, assignee_id=$4, updated_at=now() WHERE id=$1', [ticket.id, status, priority, assignee]);
  if (status === 'closed' && ticket.status !== 'closed') {
    await S.notify(ticket.user_id, 'ticket_closed', user.id, null, ticket.subject, link(ticket.id));
  }
  push([...(await staffIds()), ticket.user_id], { type: 'ticket', ticket: ticket.id });
  return { ok: true };
}
