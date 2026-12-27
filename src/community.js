// Code requests, collections, challenges and server feeds.
import { q, one } from './db.js';
import { LANGUAGES } from './catalog.js';
import * as S from './services.js';

const text = (value, max) => String(value ?? '').trim().slice(0, max);
const int = (value) => (/^\d{1,9}$/.test(String(value)) ? Number(value) : 0);
const author = (r) => ({ ...r, avatar_url: S.avatarUrl({ id: r.author_id, avatar: r.avatar }) });
const found = (row) => {
  if (!row) throw new S.AppError('not_found', 404);
  return row;
};
const limit = async (user, table, column, max) => {
  const { n } = await one(`SELECT count(*)::int AS n FROM ${table} WHERE ${column}=$1 AND created_at > now() - interval '1 hour'`, [user.id]);
  if (n >= max && !S.isStaff(user)) throw new S.AppError('slow_down', 429);
};

/* ---------- code requests ---------- */

const REQUEST = `SELECT r.*, u.display_name, u.avatar,
  (SELECT count(*) FROM request_answers WHERE request_id=r.id)::int AS answers
  FROM code_requests r JOIN users u ON u.id=r.author_id WHERE NOT u.is_banned`;

export async function listRequests(status) {
  const extra = status === 'solved' ? 'AND r.solution_id IS NOT NULL' : status === 'open' ? 'AND r.solution_id IS NULL' : '';
  return (await q(`${REQUEST} ${extra} ORDER BY r.id DESC LIMIT 50`)).map(author);
}

export async function getRequest(id) {
  const request = found(await one(`${REQUEST} AND r.id=$1`, [int(id)]));
  const answers = await q(
    `SELECT a.*, u.display_name, u.avatar, s.title AS snippet_title FROM request_answers a JOIN users u ON u.id=a.author_id
     LEFT JOIN snippets s ON s.id=a.snippet_id AND NOT s.is_hidden WHERE a.request_id=$1 AND NOT u.is_banned ORDER BY a.id`,
    [request.id],
  );
  return { ...author(request), list: answers.map(author) };
}

export async function createRequest(user, body) {
  await S.assertWritable(user, 'publishing');
  await limit(user, 'code_requests', 'author_id', 5);
  const title = text(body.title, 120);
  const details = text(body.body, 1500);
  if (title.length < 3) throw new S.AppError('title_short');
  if (!details) throw new S.AppError('comment_empty');
  if (!LANGUAGES[body.language]) throw new S.AppError('bad_language');
  return one('INSERT INTO code_requests (author_id, title, body, language) VALUES ($1,$2,$3,$4) RETURNING id', [user.id, title, details, body.language]);
}

export async function answerRequest(user, id, body) {
  await S.assertWritable(user, 'comments');
  await limit(user, 'request_answers', 'author_id', 30);
  const request = found(await one('SELECT * FROM code_requests WHERE id=$1', [int(id)]));
  const content = text(body.body, 2000);
  if (!content) throw new S.AppError('comment_empty');
  // Only the answerer's own snippets can be attached.
  const snippet = body.snippet ? await one('SELECT id FROM snippets WHERE id=$1 AND author_id=$2', [body.snippet, user.id]) : null;
  await q('INSERT INTO request_answers (request_id, author_id, body, snippet_id) VALUES ($1,$2,$3,$4)', [request.id, user.id, content, snippet?.id || null]);
  await S.notify(request.author_id, 'answer', user.id, null, request.title, `/r/${request.id}`);
  return { ok: true };
}

export async function solveRequest(user, id, answerId) {
  await S.assertWritable(user);
  const request = found(await one('SELECT * FROM code_requests WHERE id=$1', [int(id)]));
  if (request.author_id !== user.id && !S.isStaff(user)) throw new S.AppError('forbidden', 403);
  const answer = found(await one('SELECT * FROM request_answers WHERE id=$1 AND request_id=$2', [int(answerId), request.id]));
  await q('UPDATE code_requests SET solution_id=$2 WHERE id=$1', [request.id, answer.id]);
  await S.notify(answer.author_id, 'solved', user.id, null, request.title, `/r/${request.id}`);
  return { ok: true };
}

export async function deleteRequest(user, id) {
  const request = found(await one('SELECT * FROM code_requests WHERE id=$1', [int(id)]));
  if (request.author_id !== user.id && !S.isStaff(user)) throw new S.AppError('forbidden', 403);
  await q('DELETE FROM code_requests WHERE id=$1', [request.id]);
  if (request.author_id !== user.id) await S.audit(user, 'request:delete', request.title);
  return { ok: true };
}

/* ---------- collections ---------- */

export const listCollections = (ownerId) =>
  q(
    `SELECT c.*, (SELECT count(*) FROM collection_items i JOIN snippets s ON s.id=i.snippet_id
       WHERE i.collection_id=c.id AND s.visibility='public' AND NOT s.is_hidden)::int AS size
     FROM collections c WHERE c.owner_id=$1 ORDER BY c.id DESC`,
    [String(ownerId)],
  );

export async function getCollection(id, viewer) {
  const collection = found(
    await one('SELECT c.*, u.display_name AS owner_name FROM collections c JOIN users u ON u.id=c.owner_id WHERE c.id=$1 AND NOT u.is_banned', [int(id)]),
  );
  const items = await S.listSnippets({ collection: collection.id, limit: 30 }, viewer);
  return { ...collection, items: items.items };
}

export async function createCollection(user, body) {
  await S.assertWritable(user);
  await limit(user, 'collections', 'owner_id', 10);
  const name = text(body.name, 60);
  if (name.length < 2) throw new S.AppError('title_short');
  return one('INSERT INTO collections (owner_id, name, description) VALUES ($1,$2,$3) RETURNING id', [user.id, name, text(body.description, 200)]);
}

const ownCollection = async (user, id) => {
  const collection = found(await one('SELECT * FROM collections WHERE id=$1', [int(id)]));
  if (collection.owner_id !== user.id && !S.isStaff(user)) throw new S.AppError('forbidden', 403);
  return collection;
};

export async function setCollectionItem(user, id, snippetId, add) {
  await S.assertWritable(user);
  const collection = await ownCollection(user, id);
  if (add) {
    await S.getSnippet(snippetId, user);
    await q('INSERT INTO collection_items (collection_id, snippet_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [collection.id, snippetId]);
  } else {
    await q('DELETE FROM collection_items WHERE collection_id=$1 AND snippet_id=$2', [collection.id, snippetId]);
  }
  return { ok: true };
}

export async function deleteCollection(user, id) {
  const collection = await ownCollection(user, id);
  await q('DELETE FROM collections WHERE id=$1', [collection.id]);
  return { ok: true };
}

/* ---------- challenges ---------- */

export async function listChallenges() {
  return q(
    `SELECT c.*, c.ends_at > now() AS active, (SELECT count(*) FROM challenge_entries WHERE challenge_id=c.id)::int AS entries
     FROM challenges c ORDER BY (c.ends_at > now()) DESC, c.id DESC LIMIT 20`,
  );
}

export async function getChallenge(id) {
  const challenge = found(await one('SELECT *, ends_at > now() AS active FROM challenges WHERE id=$1', [int(id)]));
  const entries = await q(
    `SELECT e.user_id AS author_id, u.display_name, u.avatar, s.id AS snippet_id, s.title, s.language,
       (SELECT count(*) FROM likes WHERE snippet_id=s.id AND user_id<>e.user_id)::int AS likes
     FROM challenge_entries e JOIN snippets s ON s.id=e.snippet_id JOIN users u ON u.id=e.user_id
     WHERE e.challenge_id=$1 AND NOT s.is_hidden AND s.visibility='public' AND NOT u.is_banned
     ORDER BY likes DESC, s.created_at`,
    [challenge.id],
  );
  return { ...challenge, list: entries.map(author) };
}

export async function createChallenge(actor, body) {
  if (!S.isOwner(actor)) throw new S.AppError('forbidden', 403);
  const title = text(body.title, 100);
  const description = text(body.description, 1000);
  if (title.length < 3 || !description) throw new S.AppError('title_short');
  const days = Math.min(60, Math.max(1, parseInt(body.days, 10) || 7));
  const language = LANGUAGES[body.language] ? body.language : null;
  const row = await one(
    `INSERT INTO challenges (title, description, language, ends_at) VALUES ($1,$2,$3, now() + make_interval(days => $4)) RETURNING id`,
    [title, description, language, days],
  );
  await q(`INSERT INTO notifications (user_id, type, message, link) SELECT id, 'challenge', $1, $2 FROM users WHERE NOT is_banned`, [title, '/challenges']);
  await S.audit(actor, 'challenge:create', title);
  return row;
}

export async function enterChallenge(user, id, snippetId) {
  await S.assertWritable(user);
  const challenge = found(await one('SELECT *, ends_at > now() AS active FROM challenges WHERE id=$1', [int(id)]));
  if (!challenge.active) throw new S.AppError('challenge_over');
  const snippet = await one(`SELECT * FROM snippets WHERE id=$1 AND author_id=$2 AND visibility='public' AND NOT is_hidden`, [snippetId, user.id]);
  if (!snippet) throw new S.AppError('entry_invalid');
  if (challenge.language && snippet.language !== challenge.language) throw new S.AppError('entry_language');
  await q(
    'INSERT INTO challenge_entries VALUES ($1,$2,$3) ON CONFLICT (challenge_id, user_id) DO UPDATE SET snippet_id=$3',
    [challenge.id, user.id, snippet.id],
  );
  return { ok: true };
}

export async function deleteChallenge(actor, id) {
  if (!S.isOwner(actor)) throw new S.AppError('forbidden', 403);
  await q('DELETE FROM challenges WHERE id=$1', [int(id)]);
  await S.audit(actor, 'challenge:delete', id);
  return { ok: true };
}

/* ---------- discovery and server feeds ---------- */

export async function similar(id, viewer) {
  const base = await S.getSnippet(id, viewer);
  const rows = await q(
    `SELECT s.id FROM snippets s JOIN users u ON u.id=s.author_id
     WHERE s.id<>$1 AND s.visibility='public' AND NOT s.is_hidden AND NOT u.is_banned AND (s.language=$2 OR s.tags && $3)
     ORDER BY cardinality(ARRAY(SELECT unnest(s.tags) INTERSECT SELECT unnest($3::text[]))) DESC, s.views DESC LIMIT 3`,
    [base.id, base.language, base.tags],
  );
  return rows.length ? (await S.listSnippets({ ids: rows.map((r) => r.id) })).items : [];
}

export async function randomSnippet(language) {
  const row = await one(
    `SELECT s.id FROM snippets s JOIN users u ON u.id=s.author_id
     WHERE s.visibility='public' AND NOT s.is_hidden AND NOT u.is_banned AND ($1::text IS NULL OR s.language=$1) ORDER BY random() LIMIT 1`,
    [LANGUAGES[language] ? language : null],
  );
  return found(row);
}

export const setFeed = (guildId, channelId, language, lang) =>
  q(
    `INSERT INTO feeds VALUES ($1,$2,$3,$4) ON CONFLICT (guild_id) DO UPDATE SET channel_id=$2, language=$3, lang=$4`,
    [guildId, channelId, language, lang],
  );
export const removeFeed = (guildId) => q('DELETE FROM feeds WHERE guild_id=$1', [guildId]);
export const feedsFor = (language) => q('SELECT * FROM feeds WHERE language IS NULL OR language=$1', [language]);
