// Direct messages, group chats and their permissions.
import { randomBytes } from 'node:crypto';
import { q, one } from './db.js';
import * as S from './services.js';
import { push, isOnline } from './live.js';

const text = (value, max) => String(value ?? '').trim().slice(0, max);
const int = (value) => (/^\d{1,9}$/.test(String(value)) ? Number(value) : 0);
const fail = (code, status = 400) => {
  throw new S.AppError(code, status);
};

export const MEMBER_PERMS = ['send', 'invite', 'pin'];
export const ADMIN_PERMS = ['invite', 'pin', 'delete', 'mute', 'remove', 'edit'];
const DEFAULT_PERMS = {
  member: { send: true, invite: false, pin: false },
  admin: { invite: true, pin: true, delete: true, mute: true, remove: true, edit: false },
};
const RANK = { owner: 3, admin: 2, member: 1 };

const cleanPerms = (input = {}) => ({
  member: Object.fromEntries(MEMBER_PERMS.map((p) => [p, !!(input.member?.[p] ?? DEFAULT_PERMS.member[p])])),
  admin: Object.fromEntries(ADMIN_PERMS.map((p) => [p, !!(input.admin?.[p] ?? DEFAULT_PERMS.admin[p])])),
});

/** What a member may do in a room, given their role and the room settings. */
export function abilities(room, member) {
  const perms = cleanPerms(room.perms);
  const owner = member.role === 'owner';
  const dm = room.kind === 'dm';
  const role = member.role === 'admin' ? { send: true, ...perms.admin } : perms.member;
  const can = (p) => !dm && (owner || !!role[p]);
  return {
    send: !member.muted && (dm || owner || member.role === 'admin' || perms.member.send),
    invite: can('invite'), pin: dm || can('pin'), delete: can('delete'), mute: can('mute'), remove: can('remove'), edit: can('edit'),
    manage: !dm && owner,
  };
}

/** Loads a room together with the caller's membership. Outsiders get a 404. */
async function access(user, id) {
  if (!user) fail('login_required', 401);
  const room = await one('SELECT * FROM chat_rooms WHERE id=$1', [int(id)]);
  const member = room && (await one(`SELECT * FROM chat_members WHERE room_id=$1 AND user_id=$2 AND role<>'banned'`, [room.id, user.id]));
  if (!member) fail('not_found', 404);
  return { room, member, can: abilities(room, member) };
}

const memberIds = async (roomId) => (await q(`SELECT user_id FROM chat_members WHERE room_id=$1 AND role<>'banned'`, [roomId])).map((r) => r.user_id);
const changed = async (roomId, extra = []) => push([...(await memberIds(roomId)), ...extra], { type: 'room', room: roomId });

const withAvatar = (r) => ({ ...r, avatar_url: S.avatarUrl({ id: r.user_id, avatar: r.avatar }) });

async function system(roomId, userId, event) {
  await q('INSERT INTO chat_messages (room_id, user_id, body, system) VALUES ($1,$2,$3,true)', [roomId, userId, event]);
  await q('UPDATE chat_rooms SET last_message_at=now() WHERE id=$1', [roomId]);
}

export async function listRooms(user) {
  const rows = await q(
    `SELECT r.id, r.kind, r.name, r.is_public, m.role,
       o.id AS peer_id, o.display_name AS peer_name, o.avatar AS peer_avatar,
       (SELECT count(*) FROM chat_members WHERE room_id=r.id AND role<>'banned')::int AS members,
       (SELECT count(*) FROM chat_messages WHERE room_id=r.id AND id>m.last_read AND NOT system AND NOT deleted AND user_id<>$1)::int AS unread,
       (SELECT CASE WHEN deleted THEN '' ELSE left(body, 80) END FROM chat_messages WHERE room_id=r.id AND NOT system ORDER BY id DESC LIMIT 1) AS last
     FROM chat_members m JOIN chat_rooms r ON r.id=m.room_id
     LEFT JOIN chat_members om ON r.kind='dm' AND om.room_id=r.id AND om.user_id<>$1
     LEFT JOIN users o ON o.id=om.user_id
     WHERE m.user_id=$1 AND m.role<>'banned' ORDER BY r.last_message_at DESC LIMIT 100`,
    [user.id],
  );
  return rows.map((r) => ({
    ...r,
    name: r.kind === 'dm' ? r.peer_name : r.name,
    avatar_url: r.kind === 'dm' && r.peer_id ? S.avatarUrl({ id: r.peer_id, avatar: r.peer_avatar }) : null,
    online: r.kind === 'dm' && isOnline(r.peer_id),
  }));
}

export async function unreadCount(user) {
  const row = await one(
    `SELECT count(*)::int AS n FROM chat_members m JOIN chat_messages c ON c.room_id=m.room_id AND c.id>m.last_read
     WHERE m.user_id=$1 AND m.role<>'banned' AND NOT c.system AND NOT c.deleted AND c.user_id<>$1`,
    [user.id],
  );
  return row.n;
}

export const publicGroups = (user) =>
  q(
    `SELECT r.id, r.name, r.description, (SELECT count(*) FROM chat_members WHERE room_id=r.id AND role<>'banned')::int AS members
     FROM chat_rooms r WHERE r.kind='group' AND r.is_public
       AND NOT EXISTS (SELECT 1 FROM chat_members WHERE room_id=r.id AND user_id=$1)
     ORDER BY members DESC, r.last_message_at DESC LIMIT 30`,
    [user.id],
  );

export async function createGroup(user, body) {
  await S.assertWritable(user);
  const name = text(body.name, 50);
  if (name.length < 2) fail('title_short');
  const owned = await one(`SELECT count(*)::int AS n FROM chat_rooms WHERE owner_id=$1 AND kind='group'`, [user.id]);
  if (owned.n >= 20 && !S.isStaff(user)) fail('group_limit');
  const room = await one(
    `INSERT INTO chat_rooms (kind, name, description, owner_id, is_public, perms, invite_code) VALUES ('group',$1,$2,$3,$4,$5,$6) RETURNING id`,
    [name, text(body.description, 200), user.id, body.visibility === 'public', JSON.stringify(cleanPerms()), randomBytes(9).toString('base64url')],
  );
  await q(`INSERT INTO chat_members (room_id, user_id, role) VALUES ($1,$2,'owner')`, [room.id, user.id]);
  await system(room.id, user.id, 'created');
  return room;
}

export async function directRoom(user, otherId) {
  await S.assertWritable(user);
  const other = await S.getUser(String(otherId));
  if (!other) fail('user_unknown', 404);
  if (other.id === user.id) fail('bad_request');
  const key = [user.id, other.id].sort().join(':');
  const room = await one(
    `INSERT INTO chat_rooms (kind, dm_key) VALUES ('dm',$1) ON CONFLICT (dm_key) DO UPDATE SET dm_key=$1 RETURNING id`,
    [key],
  );
  await q(`INSERT INTO chat_members (room_id, user_id) VALUES ($1,$2), ($1,$3) ON CONFLICT DO NOTHING`, [room.id, user.id, other.id]);
  return room;
}

export async function getRoom(user, id) {
  const { room, member, can } = await access(user, id);
  const members = (
    await q(
      `SELECT m.user_id, m.role, m.muted, u.display_name, u.username, u.avatar FROM chat_members m JOIN users u ON u.id=m.user_id
       WHERE m.room_id=$1 AND (m.role<>'banned' OR $2) ORDER BY array_position(ARRAY['owner','admin','member','banned'], m.role), u.display_name`,
      [room.id, can.remove],
    )
  ).map((m) => ({ ...withAvatar(m), online: isOnline(m.user_id) }));
  const pinned = room.pinned_id
    ? await one(
        `SELECT c.id, c.body, u.display_name FROM chat_messages c JOIN users u ON u.id=c.user_id WHERE c.id=$1 AND NOT c.deleted`,
        [room.pinned_id],
      )
    : null;
  const peer = room.kind === 'dm' ? members.find((m) => m.user_id !== user.id) : null;
  return {
    id: room.id,
    kind: room.kind,
    name: peer ? peer.display_name : room.name,
    peer: peer?.user_id || null,
    description: room.description,
    is_public: room.is_public,
    perms: cleanPerms(room.perms),
    invite_code: can.invite ? room.invite_code : null,
    role: member.role,
    can,
    members,
    pinned,
  };
}

const MESSAGE = `SELECT c.id, c.room_id, c.user_id, c.body, c.system, c.deleted, c.created_at, c.reply_to,
  u.display_name, u.avatar, u.is_verified, left(p.body, 80) AS reply_body, p.deleted AS reply_deleted, pu.display_name AS reply_name
  FROM chat_messages c JOIN users u ON u.id=c.user_id
  LEFT JOIN chat_messages p ON p.id=c.reply_to LEFT JOIN users pu ON pu.id=p.user_id`;
const shape = (r) => ({ ...withAvatar(r), body: r.deleted ? '' : r.body, reply_body: r.reply_deleted ? '' : r.reply_body });

export async function messages(user, id, before) {
  const { room } = await access(user, id);
  const rows = await q(`${MESSAGE} WHERE c.room_id=$1 AND ($2=0 OR c.id<$2) ORDER BY c.id DESC LIMIT 50`, [room.id, int(before)]);
  if (rows.length && !int(before)) {
    await q('UPDATE chat_members SET last_read=GREATEST(last_read,$3) WHERE room_id=$1 AND user_id=$2', [room.id, user.id, rows[0].id]);
  }
  return { items: rows.reverse().map(shape), more: rows.length === 50 };
}

export async function sendMessage(user, id, body) {
  await S.assertWritable(user, 'comments');
  const { room, can } = await access(user, id);
  if (!can.send) fail('cannot_send', 403);
  const content = text(body.body, 4000);
  if (!content) fail('message_empty');
  const recent = await one(`SELECT count(*)::int AS n FROM chat_messages WHERE user_id=$1 AND created_at > now() - interval '10 seconds'`, [user.id]);
  if (recent.n >= 10) fail('slow_down', 429);
  const reply = int(body.reply) ? await one('SELECT id FROM chat_messages WHERE id=$1 AND room_id=$2', [int(body.reply), room.id]) : null;
  const row = await one('INSERT INTO chat_messages (room_id, user_id, body, reply_to) VALUES ($1,$2,$3,$4) RETURNING id', [room.id, user.id, content, reply?.id || null]);
  await q('UPDATE chat_rooms SET last_message_at=now() WHERE id=$1', [room.id]);
  await q('UPDATE chat_members SET last_read=$3 WHERE room_id=$1 AND user_id=$2', [room.id, user.id, row.id]);
  push(await memberIds(room.id), { type: 'message', room: room.id, from: user.id });
  return { id: row.id };
}

export async function typing(user, id) {
  const { room, can } = await access(user, id);
  if (can.send) push((await memberIds(room.id)).filter((u) => u !== user.id), { type: 'typing', room: room.id, name: user.display_name });
  return { ok: true };
}

export async function deleteMessage(user, id, messageId) {
  await S.assertWritable(user);
  const { room, member, can } = await access(user, id);
  const message = await one('SELECT * FROM chat_messages WHERE id=$1 AND room_id=$2 AND NOT system', [int(messageId), room.id]);
  if (!message) fail('not_found', 404);
  if (message.user_id !== user.id) {
    const author = await one('SELECT role FROM chat_members WHERE room_id=$1 AND user_id=$2', [room.id, message.user_id]);
    if (!can.delete || (RANK[author?.role] || 0) >= RANK[member.role]) fail('forbidden', 403);
  }
  await q('UPDATE chat_messages SET deleted=true WHERE id=$1', [message.id]);
  await changed(room.id);
  return { ok: true };
}

export async function pin(user, id, messageId) {
  await S.assertWritable(user);
  const { room, can } = await access(user, id);
  if (!can.pin) fail('forbidden', 403);
  const message = int(messageId) ? await one('SELECT id FROM chat_messages WHERE id=$1 AND room_id=$2 AND NOT system AND NOT deleted', [int(messageId), room.id]) : null;
  await q('UPDATE chat_rooms SET pinned_id=$2 WHERE id=$1', [room.id, message?.id || null]);
  await changed(room.id);
  return { ok: true };
}

async function addToRoom(roomId, userId) {
  const count = await one(`SELECT count(*)::int AS n FROM chat_members WHERE room_id=$1 AND role<>'banned'`, [roomId]);
  if (count.n >= 200) fail('group_full');
  const last = await one('SELECT COALESCE(max(id),0)::int AS id FROM chat_messages WHERE room_id=$1', [roomId]);
  const added = await one('INSERT INTO chat_members (room_id, user_id, last_read) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING 1', [roomId, userId, last.id]);
  if (added) await system(roomId, userId, 'joined');
  return !!added;
}

export async function addMember(user, id, targetId) {
  await S.assertWritable(user);
  const { room, can } = await access(user, id);
  if (!can.invite) fail('forbidden', 403);
  const target = await S.getUser(String(targetId));
  if (!target) fail('user_unknown', 404);
  const existing = await one('SELECT role FROM chat_members WHERE room_id=$1 AND user_id=$2', [room.id, target.id]);
  if (existing?.role === 'banned') fail('group_banned', 403);
  if (await addToRoom(room.id, target.id)) {
    await S.notify(target.id, 'group_added', user.id, null, room.name, `/dashboard?tab=chat&c=${room.id}`);
    await changed(room.id);
  }
  return { ok: true };
}

export async function join(user, { room: id, code }) {
  await S.assertWritable(user);
  const room = code
    ? await one(`SELECT * FROM chat_rooms WHERE invite_code=$1 AND kind='group'`, [String(code)])
    : await one(`SELECT * FROM chat_rooms WHERE id=$1 AND kind='group' AND is_public`, [int(id)]);
  if (!room) fail('invite_invalid', 404);
  const existing = await one('SELECT role FROM chat_members WHERE room_id=$1 AND user_id=$2', [room.id, user.id]);
  if (existing?.role === 'banned') fail('group_banned', 403);
  if (await addToRoom(room.id, user.id)) await changed(room.id);
  return { id: room.id };
}

export async function leave(user, id) {
  const { room, member } = await access(user, id);
  if (room.kind === 'dm') fail('bad_request');
  if (member.role === 'owner') fail('owner_leave');
  await system(room.id, user.id, 'left');
  await q('DELETE FROM chat_members WHERE room_id=$1 AND user_id=$2', [room.id, user.id]);
  await changed(room.id);
  return { ok: true };
}

/** role, mute, remove, ban, unban, transfer — each limited to people ranked below the actor. */
export async function memberAction(user, id, targetId, action, value) {
  await S.assertWritable(user);
  const { room, member, can } = await access(user, id);
  if (room.kind === 'dm') fail('bad_request');
  const target = await one('SELECT * FROM chat_members WHERE room_id=$1 AND user_id=$2', [room.id, String(targetId)]);
  if (!target) fail('not_found', 404);
  if (target.user_id === user.id || (RANK[target.role] || 0) >= RANK[member.role]) fail('forbidden', 403);
  const need = { role: 'manage', transfer: 'manage', mute: 'mute', remove: 'remove', ban: 'remove', unban: 'remove' }[action];
  if (!need || !can[need]) fail('forbidden', 403);
  if (target.role === 'banned' && action !== 'unban') fail('forbidden', 403);
  const where = [room.id, target.user_id];
  if (action === 'role') {
    await q(`UPDATE chat_members SET role=$3 WHERE room_id=$1 AND user_id=$2`, [...where, value === 'admin' ? 'admin' : 'member']);
  } else if (action === 'mute') {
    await q('UPDATE chat_members SET muted=$3 WHERE room_id=$1 AND user_id=$2', [...where, !!value]);
  } else if (action === 'transfer') {
    await q(`UPDATE chat_members SET role='owner', muted=false WHERE room_id=$1 AND user_id=$2`, where);
    await q(`UPDATE chat_members SET role='admin' WHERE room_id=$1 AND user_id=$2`, [room.id, user.id]);
    await q('UPDATE chat_rooms SET owner_id=$2 WHERE id=$1', where);
  } else if (action === 'ban') {
    await q(`UPDATE chat_members SET role='banned' WHERE room_id=$1 AND user_id=$2`, where);
    await system(room.id, target.user_id, 'removed');
  } else {
    await q('DELETE FROM chat_members WHERE room_id=$1 AND user_id=$2', where);
    if (action === 'remove') await system(room.id, target.user_id, 'removed');
  }
  await changed(room.id, [target.user_id]);
  return { ok: true };
}

export async function updateGroup(user, id, body) {
  await S.assertWritable(user);
  const { room, can } = await access(user, id);
  if (room.kind === 'dm' || !can.edit) fail('forbidden', 403);
  const name = text(body.name, 50);
  if (name.length < 2) fail('title_short');
  await q('UPDATE chat_rooms SET name=$2, description=$3 WHERE id=$1', [room.id, name, text(body.description, 200)]);
  if (can.manage) {
    // Visibility, permissions and the invite link belong to the group owner.
    await q('UPDATE chat_rooms SET is_public=$2, perms=$3 WHERE id=$1', [room.id, body.visibility === 'public', JSON.stringify(cleanPerms(body.perms))]);
  }
  await changed(room.id);
  return { ok: true };
}

export async function resetInvite(user, id) {
  await S.assertWritable(user);
  const { room, can } = await access(user, id);
  if (!can.manage) fail('forbidden', 403);
  await q('UPDATE chat_rooms SET invite_code=$2 WHERE id=$1', [room.id, randomBytes(9).toString('base64url')]);
  return { ok: true };
}

export async function deleteGroup(user, id) {
  await S.assertWritable(user);
  const { room, can } = await access(user, id);
  if (!can.manage) fail('forbidden', 403);
  const ids = await memberIds(room.id);
  await q('DELETE FROM chat_rooms WHERE id=$1', [room.id]);
  push(ids, { type: 'room', room: room.id });
  return { ok: true };
}

export async function findUsers(viewer, query) {
  const term = text(query, 40).replace(/[%_\\]/g, '\\$&');
  if (term.length < 2) return [];
  const rows = await q(
    `SELECT id AS user_id, display_name, username, avatar FROM users
     WHERE id<>$2 AND NOT is_banned AND (display_name ILIKE $1 OR username ILIKE $1 OR id=$3) ORDER BY display_name LIMIT 8`,
    [`%${term}%`, viewer.id, term],
  );
  return rows.map(withAvatar);
}
