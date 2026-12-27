import { randomBytes } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { q, one, pool } from './db.js';
import { config } from './config.js';
import { LANGUAGES, DEV_ROLES, STATUSES, BADGES } from './catalog.js';
import { BADGE_ICONS } from './icons.js';

/** The bot listens here to post new snippets into server feed channels. */
export const events = new EventEmitter();

/** XP comes from real activity; each level needs more than the one before. */
export function level(stats) {
  const xp = stats.snippets * 20 + stats.likes * 5 + stats.comments * 2 + stats.answers * 10 + stats.solved * 30 + stats.entries * 15;
  const n = Math.floor(Math.sqrt(xp / 50)) + 1;
  return { xp, level: n, floor: (n - 1) ** 2 * 50, next: n ** 2 * 50 };
}

export class AppError extends Error {
  constructor(code, status = 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

export const isOwner = (user) => !!user && user.id === config.ownerId;
export const isStaff = (user) => isOwner(user) || !!user?.is_moderator;

const newId = () => randomBytes(9).toString('base64url').replace(/[-_]/g, 'x').slice(0, 10);
const text = (value, max) => String(value ?? '').trim().slice(0, max);

/* ---------- settings ---------- */

const DEFAULT_SETTINGS = { maintenance: false, publishing: true, comments: true, announcement_ar: '', announcement_en: '' };

export async function getSettings() {
  const rows = await q('SELECT key, value FROM settings');
  return { ...DEFAULT_SETTINGS, ...Object.fromEntries(rows.map((r) => [r.key, r.value])) };
}

export async function setSettings(actor, patch) {
  for (const [key, fallback] of Object.entries(DEFAULT_SETTINGS)) {
    if (!(key in patch)) continue;
    const value = typeof fallback === 'boolean' ? !!patch[key] : text(patch[key], 300);
    await q('INSERT INTO settings VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2', [key, JSON.stringify(value)]);
    await audit(actor, `setting:${key}`, String(value));
  }
  return getSettings();
}

export const audit = (actor, action, target = '') =>
  q('INSERT INTO audit (actor_id, action, target) VALUES ($1,$2,$3)', [actor.id, action, String(target).slice(0, 200)]);

export async function assertWritable(user, feature) {
  if (!user) throw new AppError('login_required', 401);
  if (user.is_banned) throw new AppError('banned', 403);
  if (isStaff(user)) return;
  const settings = await getSettings();
  if (settings.maintenance) throw new AppError('maintenance', 503);
  if (feature && !settings[feature]) throw new AppError(`${feature}_closed`, 403);
}

/* ---------- users ---------- */

export function avatarUrl(user) {
  if (user.avatar) return `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=256`;
  const index = /^\d+$/.test(user.id) ? Number((BigInt(user.id) >> 22n) % 6n) : 0;
  return `https://cdn.discordapp.com/embed/avatars/${index}.png`;
}

export function upsertUser({ id, username, global_name, avatar }) {
  return one(
    `INSERT INTO users (id, username, display_name, avatar) VALUES ($1,$2,$3,$4)
     ON CONFLICT (id) DO UPDATE SET username=$2, display_name=$3, avatar=$4 RETURNING *`,
    [id, username, global_name || username, avatar || null],
  );
}

export const getUser = (id) => one('SELECT * FROM users WHERE id = $1', [id]);

export async function userStats(id) {
  return one(
    `SELECT
      (SELECT count(*) FROM snippets WHERE author_id=$1 AND visibility='public' AND NOT is_hidden)::int AS snippets,
      (SELECT count(*) FROM likes l JOIN snippets s ON s.id=l.snippet_id WHERE s.author_id=$1 AND l.user_id<>$1)::int AS likes,
      (SELECT coalesce(sum(views),0) FROM snippets WHERE author_id=$1)::int AS views,
      (SELECT coalesce(sum(copies),0) FROM snippets WHERE author_id=$1)::int AS copies,
      (SELECT count(*) FROM snippets WHERE author_id=$1 AND is_featured)::int AS featured,
      (SELECT count(DISTINCT language) FROM snippets WHERE author_id=$1)::int AS languages,
      (SELECT count(*) FROM comments WHERE author_id=$1)::int AS comments,
      (SELECT count(*) FROM follows WHERE followee_id=$1)::int AS followers,
      (SELECT count(*) FROM follows WHERE follower_id=$1)::int AS following,
      (SELECT count(*) FROM request_answers a JOIN code_requests r ON r.id=a.request_id WHERE a.author_id=$1 AND r.author_id<>$1)::int AS answers,
      (SELECT count(*) FROM request_answers a JOIN code_requests r ON r.solution_id=a.id WHERE a.author_id=$1 AND r.author_id<>$1)::int AS solved,
      (SELECT count(*) FROM challenge_entries WHERE user_id=$1)::int AS entries,
      (SELECT count(*) FROM collections WHERE owner_id=$1)::int AS collections`,
    [id],
  );
}

export async function userBadges(user, stats) {
  const automatic = BADGES.filter((b) => b.earned(user, stats, config.ownerId)).map(({ id, icon, color, ar, en }) => ({
    id, icon, color, name_ar: ar[0], desc_ar: ar[1], name_en: en[0], desc_en: en[1], custom: false,
  }));
  const custom = await q(
    `SELECT b.id, b.icon, b.color, b.name_ar, b.name_en, b.desc_ar, b.desc_en, true AS custom
     FROM user_badges u JOIN custom_badges b ON b.id=u.badge_id WHERE u.user_id=$1 ORDER BY u.granted_at`,
    [user.id],
  );
  return [...automatic, ...custom];
}

export function publicUser(user) {
  const { ban_reason, ...rest } = user;
  return { ...rest, avatar_url: avatarUrl(user), is_owner: isOwner(user) };
}

export async function profile(id, viewer) {
  const user = await getUser(id);
  if (!user) throw new AppError('not_found', 404);
  const stats = await userStats(id);
  const following = viewer
    ? !!(await one('SELECT 1 FROM follows WHERE follower_id=$1 AND followee_id=$2', [viewer.id, id]))
    : false;
  return { user: publicUser(user), stats, level: level(stats), badges: await userBadges(user, stats), following };
}

const safeUrl = (value) => {
  const url = text(value, 200);
  if (!url) return '';
  if (!/^https?:\/\/[^\s]+$/i.test(url)) throw new AppError('bad_url');
  return url;
};

export async function updateProfile(user, body) {
  const skills = (Array.isArray(body.skills) ? body.skills : [])
    .filter((s) => LANGUAGES[s?.lang])
    .slice(0, 12)
    .map((s) => ({ lang: s.lang, level: Math.min(4, Math.max(1, Number(s.level) || 1)) }));
  const unique = [...new Map(skills.map((s) => [s.lang, s])).values()];
  const roles = (Array.isArray(body.roles) ? body.roles : []).filter((r) => DEV_ROLES[r]).slice(0, 4);
  return one(
    `UPDATE users SET bio=$2, accent=$3, status=$4, roles=$5, skills=$6, experience=$7, website=$8, github=$9
     WHERE id=$1 RETURNING *`,
    [
      user.id,
      text(body.bio, 300),
      /^#[0-9a-f]{6}$/i.test(body.accent) ? body.accent : '#6d5efc',
      STATUSES[body.status] ? body.status : '',
      roles,
      JSON.stringify(unique),
      Math.min(50, Math.max(0, parseInt(body.experience, 10) || 0)),
      safeUrl(body.website),
      text(body.github, 39).replace(/[^a-zA-Z0-9-]/g, ''),
    ],
  );
}

export const setUserLang = (id, lang) => q('UPDATE users SET lang=$2 WHERE id=$1', [id, lang === 'en' ? 'en' : 'ar']);

export async function toggleFollow(user, targetId) {
  await assertWritable(user);
  if (user.id === targetId) throw new AppError('self_follow');
  if (!(await getUser(targetId))) throw new AppError('not_found', 404);
  const removed = await one('DELETE FROM follows WHERE follower_id=$1 AND followee_id=$2 RETURNING 1', [user.id, targetId]);
  if (removed) return { following: false };
  await q('INSERT INTO follows VALUES ($1,$2) ON CONFLICT DO NOTHING', [user.id, targetId]);
  await notify(targetId, 'follow', user.id);
  return { following: true };
}

/* ---------- notifications ---------- */

export async function notify(userId, type, actorId = null, snippetId = null, message = '', link = null) {
  if (userId === actorId) return;
  await q(
    `INSERT INTO notifications (user_id, type, actor_id, snippet_id, message, link)
     SELECT $1,$2,$3,$4,$5,$6 WHERE NOT EXISTS (
       SELECT 1 FROM notifications WHERE user_id=$1 AND type=$2 AND type IN ('like','follow')
       AND actor_id=$3 AND snippet_id IS NOT DISTINCT FROM $4 AND NOT is_read)`,
    [userId, type, actorId, snippetId, message, link],
  );
}

/* ---------- snippets ---------- */

const CARD = `s.id, s.title, s.description, s.language, s.tags, s.visibility, s.is_featured, s.is_hidden, s.views, s.copies,
  s.created_at, s.updated_at, s.author_id, left(s.code, 420) AS preview,
  u.display_name, u.username, u.avatar, u.is_verified,
  (SELECT count(*) FROM likes WHERE snippet_id=s.id)::int AS likes,
  (SELECT count(*) FROM comments WHERE snippet_id=s.id)::int AS comments`;

const withAuthor = (row) => ({ ...row, avatar_url: avatarUrl({ id: row.author_id, avatar: row.avatar }) });

const SORTS = {
  new: 's.created_at DESC',
  top: 'likes DESC, s.views DESC',
  views: 's.views DESC',
  trending: `((SELECT count(*) FROM likes WHERE snippet_id=s.id)*4 + s.copies*2 + s.views)
    / power(extract(epoch FROM now()-s.created_at)/3600 + 6, 0.8) DESC`,
};

export async function listSnippets(filters = {}, viewer) {
  const params = [];
  const p = (value) => `$${params.push(value)}`;
  const where = [];
  const own = viewer && filters.author === viewer.id;

  if (filters.saved && viewer) where.push(`s.id IN (SELECT snippet_id FROM saves WHERE user_id=${p(viewer.id)})`);
  if (filters.following && viewer) where.push(`s.author_id IN (SELECT followee_id FROM follows WHERE follower_id=${p(viewer.id)})`);
  if (!own) where.push(`s.visibility='public' AND NOT s.is_hidden AND NOT u.is_banned`);
  if (filters.author) where.push(`s.author_id=${p(String(filters.author))}`);
  if (filters.featured) where.push('s.is_featured');
  // Server-side only filters: query strings arrive as text and are checked here.
  if (Array.isArray(filters.ids)) where.push(`s.id = ANY(${p(filters.ids.map(String))})`);
  if (/^\d{1,9}$/.test(String(filters.collection ?? ''))) where.push(`s.id IN (SELECT snippet_id FROM collection_items WHERE collection_id=${p(Number(filters.collection))})`);
  if (LANGUAGES[filters.lang]) where.push(`s.language=${p(filters.lang)}`);
  if (filters.tag) where.push(`${p(String(filters.tag).toLowerCase())}=ANY(s.tags)`);
  if (filters.q) {
    const like = p(`%${text(filters.q, 80).replace(/[\\%_]/g, '\\$&')}%`);
    where.push(`(s.title ILIKE ${like} OR s.description ILIKE ${like} OR s.code ILIKE ${like} OR array_to_string(s.tags,' ') ILIKE ${like})`);
  }

  const limit = Math.min(30, Math.max(1, Number(filters.limit) || 12));
  const page = Math.max(1, parseInt(filters.page, 10) || 1);
  const rows = await q(
    `SELECT ${CARD}, count(*) OVER()::int AS total FROM snippets s JOIN users u ON u.id=s.author_id
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY ${SORTS[filters.sort] || SORTS.new} LIMIT ${p(limit)} OFFSET ${p((page - 1) * limit)}`,
    params,
  );
  const total = rows[0]?.total || 0;
  return { items: rows.map(withAuthor), total, page, pages: Math.max(1, Math.ceil(total / limit)) };
}

async function rawSnippet(id, viewer) {
  const row = await one(
    `SELECT ${CARD}, s.code, s.forked_from, u.is_banned AS author_banned FROM snippets s JOIN users u ON u.id=s.author_id WHERE s.id=$1`,
    [id],
  );
  const restricted = row && (row.is_hidden || row.author_banned);
  if (!row || (restricted && row.author_id !== viewer?.id && !isStaff(viewer))) throw new AppError('not_found', 404);
  return row;
}

export async function getSnippet(id, viewer) {
  const row = await rawSnippet(id, viewer);
  const flags = viewer
    ? await one(
        `SELECT EXISTS(SELECT 1 FROM likes WHERE user_id=$1 AND snippet_id=$2) AS liked,
                EXISTS(SELECT 1 FROM saves WHERE user_id=$1 AND snippet_id=$2) AS saved`,
        [viewer.id, id],
      )
    : { liked: false, saved: false };
  const revisions = await q('SELECT id, code, created_at FROM revisions WHERE snippet_id=$1 ORDER BY id DESC LIMIT 10', [id]);
  return { ...withAuthor(row), ...flags, revisions };
}

function cleanSnippet(body) {
  const title = text(body.title, 120);
  const code = String(body.code ?? '').replace(/\r\n/g, '\n');
  if (title.length < 3) throw new AppError('title_short');
  if (!code.trim()) throw new AppError('code_empty');
  if (code.length > 100_000) throw new AppError('code_long');
  if (!LANGUAGES[body.language]) throw new AppError('bad_language');
  const rawTags = Array.isArray(body.tags) ? body.tags : String(body.tags || '').split(/[,،]/);
  const tags = [...new Set(rawTags.map((t) => text(t, 24).toLowerCase()).filter(Boolean))].slice(0, 6);
  const visibility = body.visibility === 'unlisted' ? 'unlisted' : 'public';
  return [title, text(body.description, 600), code, body.language, tags, visibility];
}

export async function createSnippet(user, body) {
  await assertWritable(user, 'publishing');
  const values = cleanSnippet(body);
  const recent = await one(`SELECT count(*)::int AS n FROM snippets WHERE author_id=$1 AND created_at > now() - interval '1 hour'`, [user.id]);
  if (recent.n >= 30 && !isStaff(user)) throw new AppError('slow_down', 429);
  const fork = body.forkedFrom ? await one('SELECT id, author_id FROM snippets WHERE id=$1', [body.forkedFrom]) : null;
  const id = newId();
  await q(
    `INSERT INTO snippets (title, description, code, language, tags, visibility, id, author_id, forked_from)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [...values, id, user.id, fork?.id || null],
  );
  if (fork) await notify(fork.author_id, 'fork', user.id, id);
  if (values[5] === 'public') events.emit('published', id);
  return { id };
}

export async function updateSnippet(user, id, body) {
  await assertWritable(user);
  const current = await rawSnippet(id, user);
  if (current.author_id !== user.id && !isOwner(user)) throw new AppError('forbidden', 403);
  const values = cleanSnippet(body);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (values[2] !== current.code) await client.query('INSERT INTO revisions (snippet_id, code) VALUES ($1,$2)', [id, current.code]);
    await client.query(
      `UPDATE snippets SET title=$1, description=$2, code=$3, language=$4, tags=$5, visibility=$6, updated_at=now() WHERE id=$7`,
      [...values, id],
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  return { id };
}

export async function deleteSnippet(user, id) {
  if (!user) throw new AppError('login_required', 401);
  const current = await rawSnippet(id, user);
  if (current.author_id !== user.id && !isStaff(user)) throw new AppError('forbidden', 403);
  await q('DELETE FROM snippets WHERE id=$1', [id]);
  if (current.author_id !== user.id) {
    await audit(user, 'snippet:delete', `${id} ${current.title}`);
    await notify(current.author_id, 'removed', null, null, current.title);
  }
  return { ok: true };
}

export async function toggleMark(table, user, id) {
  if (table !== 'likes' && table !== 'saves') throw new AppError('bad_request');
  await assertWritable(user);
  const snippet = await rawSnippet(id, user);
  const removed = await one(`DELETE FROM ${table} WHERE user_id=$1 AND snippet_id=$2 RETURNING 1`, [user.id, id]);
  if (!removed) {
    await q(`INSERT INTO ${table} VALUES ($1,$2) ON CONFLICT DO NOTHING`, [user.id, id]);
    if (table === 'likes') await notify(snippet.author_id, 'like', user.id, id);
  }
  const { n } = await one(`SELECT count(*)::int AS n FROM ${table} WHERE snippet_id=$1`, [id]);
  return { active: !removed, count: n };
}

export const listComments = async (id, viewer) => {
  await rawSnippet(id, viewer);
  const rows = await q(
    `SELECT c.id, c.body, c.created_at, c.author_id, u.display_name, u.avatar, u.is_verified
     FROM comments c JOIN users u ON u.id=c.author_id WHERE c.snippet_id=$1 AND NOT u.is_banned ORDER BY c.id LIMIT 200`,
    [id],
  );
  return rows.map(withAuthor);
};

export async function addComment(user, id, body) {
  await assertWritable(user, 'comments');
  const snippet = await rawSnippet(id, user);
  const content = text(body, 1000);
  if (!content) throw new AppError('comment_empty');
  await q('INSERT INTO comments (snippet_id, author_id, body) VALUES ($1,$2,$3)', [id, user.id, content]);
  await notify(snippet.author_id, 'comment', user.id, id);
  return { ok: true };
}

export async function deleteComment(user, commentId) {
  if (!user) throw new AppError('login_required', 401);
  const comment = await one('SELECT author_id FROM comments WHERE id=$1', [commentId]);
  if (!comment) throw new AppError('not_found', 404);
  if (comment.author_id !== user.id && !isStaff(user)) throw new AppError('forbidden', 403);
  await q('DELETE FROM comments WHERE id=$1', [commentId]);
  return { ok: true };
}

export async function reportSnippet(user, id, reason) {
  await assertWritable(user);
  await rawSnippet(id, user);
  const why = text(reason, 500);
  if (why.length < 3) throw new AppError('reason_short');
  const dup = await one(`SELECT 1 FROM reports WHERE snippet_id=$1 AND reporter_id=$2 AND status='open'`, [id, user.id]);
  if (!dup) {
    await q('INSERT INTO reports (snippet_id, reporter_id, reason) VALUES ($1,$2,$3)', [id, user.id, why]);
    await notify(config.ownerId, 'report', user.id, id).catch(() => {}); // owner may not have signed in yet
  }
  return { ok: true };
}

export async function leaderboard(limit = 20) {
  const rows = await q(
    `SELECT u.id, u.display_name, u.username, u.avatar, u.is_verified,
       count(s.id)::int AS snippets,
       coalesce(sum(s.views),0)::int AS views,
       (SELECT count(*) FROM likes l JOIN snippets x ON x.id=l.snippet_id WHERE x.author_id=u.id AND l.user_id<>u.id)::int AS likes
     FROM users u JOIN snippets s ON s.author_id=u.id AND s.visibility='public' AND NOT s.is_hidden
     WHERE NOT u.is_banned GROUP BY u.id`,
  );
  return rows
    .map((r) => ({ ...r, avatar_url: avatarUrl(r), score: r.snippets * 10 + r.likes * 5 + Math.floor(r.views / 20) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export const siteStats = () =>
  one(`SELECT
    (SELECT count(*) FROM users)::int AS users,
    (SELECT count(*) FROM snippets WHERE visibility='public' AND NOT is_hidden)::int AS snippets,
    (SELECT coalesce(sum(views),0) FROM snippets)::int AS views,
    (SELECT coalesce(sum(copies),0) FROM snippets)::int AS copies`);

/* ---------- administration ---------- */

const requireOwner = (actor) => {
  if (!isOwner(actor)) throw new AppError('forbidden', 403);
};
const requireStaff = (actor) => {
  if (!isStaff(actor)) throw new AppError('forbidden', 403);
};

export async function overview(actor) {
  requireStaff(actor);
  const totals = await one(`SELECT
    (SELECT count(*) FROM users)::int AS users,
    (SELECT count(*) FROM users WHERE created_at > now() - interval '7 days')::int AS users_week,
    (SELECT count(*) FROM users WHERE is_banned)::int AS banned,
    (SELECT count(*) FROM snippets)::int AS snippets,
    (SELECT count(*) FROM snippets WHERE created_at > now() - interval '7 days')::int AS snippets_week,
    (SELECT count(*) FROM snippets WHERE is_hidden)::int AS hidden,
    (SELECT count(*) FROM comments)::int AS comments,
    (SELECT count(*) FROM reports WHERE status='open')::int AS open_reports`);
  const daily = await q(
    `SELECT to_char(d, 'MM-DD') AS day, (SELECT count(*) FROM snippets WHERE created_at::date = d::date)::int AS n
     FROM generate_series(now() - interval '13 days', now(), interval '1 day') d`,
  );
  return { totals, daily, settings: await getSettings() };
}

export async function adminUsers(actor, search = '') {
  requireStaff(actor);
  const like = `%${text(search, 60).replace(/[\\%_]/g, '\\$&')}%`;
  const rows = await q(
    `SELECT u.*, (SELECT count(*) FROM snippets WHERE author_id=u.id)::int AS snippets,
       ARRAY(SELECT badge_id FROM user_badges WHERE user_id=u.id) AS badge_ids
     FROM users u WHERE u.username ILIKE $1 OR u.display_name ILIKE $1 OR u.id ILIKE $1 ORDER BY u.created_at DESC LIMIT 50`,
    [like],
  );
  return rows.map((u) => ({ ...u, avatar_url: avatarUrl(u), is_owner: isOwner(u) }));
}

async function target(id) {
  const user = await getUser(id);
  if (!user) throw new AppError('user_unknown', 404);
  return user;
}

export async function setUserFlag(actor, id, flag, value, reason = '') {
  if (flag === 'is_banned') requireStaff(actor);
  else requireOwner(actor);
  if (!['is_banned', 'is_verified', 'is_moderator'].includes(flag)) throw new AppError('bad_request');
  const user = await target(id);
  if (flag === 'is_banned' && (isOwner(user) || (user.is_moderator && !isOwner(actor)))) throw new AppError('protected_user', 403);
  await q(`UPDATE users SET ${flag}=$2 WHERE id=$1`, [id, !!value]);
  if (flag === 'is_banned') await q('UPDATE users SET ban_reason=$2 WHERE id=$1', [id, value ? text(reason, 200) : '']);
  if (flag === 'is_verified' && value) await notify(id, 'verified');
  await audit(actor, `user:${flag}=${!!value}`, `${user.username} (${id})`);
  return { ok: true };
}

export const listBadges = () => q('SELECT * FROM custom_badges ORDER BY created_at');

export async function createBadge(actor, body) {
  requireOwner(actor);
  const nameAr = text(body.name_ar, 30);
  const nameEn = text(body.name_en, 30);
  if (!nameAr || !nameEn) throw new AppError('badge_name');
  if (!BADGE_ICONS.includes(body.icon) || !/^#[0-9a-f]{6}$/i.test(body.color)) throw new AppError('bad_request');
  const id = newId();
  await q(
    'INSERT INTO custom_badges (id, name_ar, name_en, desc_ar, desc_en, icon, color) VALUES ($1,$2,$3,$4,$5,$6,$7)',
    [id, nameAr, nameEn, text(body.desc_ar, 100), text(body.desc_en, 100), body.icon, body.color],
  );
  await audit(actor, 'badge:create', nameEn);
  return { id };
}

export async function deleteBadge(actor, id) {
  requireOwner(actor);
  await q('DELETE FROM custom_badges WHERE id=$1', [id]);
  await audit(actor, 'badge:delete', id);
  return { ok: true };
}

export async function setBadge(actor, userId, badgeId, grant) {
  requireOwner(actor);
  const user = await target(userId);
  const badge = await one('SELECT * FROM custom_badges WHERE id=$1', [badgeId]);
  if (!badge) throw new AppError('not_found', 404);
  if (grant) {
    const added = await one('INSERT INTO user_badges (user_id, badge_id) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING 1', [userId, badgeId]);
    if (added) await notify(userId, 'badge', null, null, user.lang === 'en' ? badge.name_en : badge.name_ar);
  } else {
    await q('DELETE FROM user_badges WHERE user_id=$1 AND badge_id=$2', [userId, badgeId]);
  }
  await audit(actor, grant ? 'badge:grant' : 'badge:revoke', `${badge.name_en} → ${user.username}`);
  return { ok: true, badge };
}

export async function moderateSnippet(actor, id, flag, value) {
  if (flag === 'is_featured') requireOwner(actor);
  else requireStaff(actor);
  if (!['is_featured', 'is_hidden'].includes(flag)) throw new AppError('bad_request');
  const snippet = await one(`UPDATE snippets SET ${flag}=$2 WHERE id=$1 RETURNING author_id, title`, [id, !!value]);
  if (!snippet) throw new AppError('not_found', 404);
  if (value) await notify(snippet.author_id, flag === 'is_featured' ? 'featured' : 'hidden', null, id);
  await audit(actor, `snippet:${flag}=${!!value}`, `${id} ${snippet.title}`);
  return { ok: true };
}

export async function listReports(actor) {
  requireStaff(actor);
  return q(
    `SELECT r.id, r.reason, r.created_at, r.snippet_id, s.title, s.is_hidden, u.display_name AS reporter
     FROM reports r JOIN snippets s ON s.id=r.snippet_id JOIN users u ON u.id=r.reporter_id
     WHERE r.status='open' ORDER BY r.id LIMIT 50`,
  );
}

export async function closeReport(actor, id) {
  requireStaff(actor);
  await q(`UPDATE reports SET status='closed' WHERE id=$1`, [id]);
  await audit(actor, 'report:close', id);
  return { ok: true };
}

export async function broadcast(actor, message) {
  requireOwner(actor);
  const content = text(message, 300);
  if (!content) throw new AppError('message_empty');
  const rows = await q(
    `INSERT INTO notifications (user_id, type, message) SELECT id, 'broadcast', $1 FROM users WHERE NOT is_banned RETURNING 1`,
    [content],
  );
  await audit(actor, 'broadcast', content);
  return { sent: rows.length };
}

export async function auditLog(actor) {
  requireOwner(actor);
  return q(`SELECT a.*, u.display_name AS actor FROM audit a LEFT JOIN users u ON u.id=a.actor_id ORDER BY a.id DESC LIMIT 100`);
}

export async function exportData(actor) {
  requireOwner(actor);
  await audit(actor, 'export');
  return {
    exported_at: new Date().toISOString(),
    users: await q('SELECT * FROM users'),
    snippets: await q('SELECT * FROM snippets'),
    comments: await q('SELECT * FROM comments'),
    badges: await listBadges(),
    user_badges: await q('SELECT * FROM user_badges'),
  };
}
