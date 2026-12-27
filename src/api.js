import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { q, one } from './db.js';
import { config } from './config.js';
import { LANGUAGES, DEV_ROLES, STATUSES, LEVELS, BADGES } from './catalog.js';
import { BADGE_ICONS } from './icons.js';
import * as S from './services.js';
import * as C from './community.js';
import * as Chat from './chat.js';
import * as T from './tickets.js';
import { stream } from './live.js';

const api = express.Router();

api.use(rateLimit({ windowMs: 60_000, limit: 600, message: { error: 'slow_down' } }));
api.use(express.json({ limit: '300kb' }));
// A custom header can't be sent cross-site without a CORS preflight, which we never allow.
api.use((req, res, next) => {
  if (req.method !== 'GET' && req.get('x-nexus') !== '1') return res.status(403).json({ error: 'forbidden' });
  res.set('Cache-Control', 'no-store');
  req.body ||= {};
  next();
});

const auth = (req, res, next) => (req.user ? next() : res.status(401).json({ error: 'login_required' }));
const send = (fn) => async (req, res) => res.json(await fn(req));

api.get('/me', send(async (req) => {
  if (!req.user) return { user: null };
  const unread = await one('SELECT count(*)::int AS n FROM notifications WHERE user_id=$1 AND NOT is_read', [req.user.id]);
  return { user: S.publicUser(req.user), unread: unread.n, chats: await Chat.unreadCount(req.user), staff: S.isStaff(req.user) };
}));

api.get('/meta', send(async () => ({
  languages: Object.fromEntries(Object.entries(LANGUAGES).map(([id, [label, , hljs]]) => [id, { label: `${label}\u200e`, hljs }])),
  roles: DEV_ROLES,
  statuses: STATUSES,
  levels: LEVELS,
  badgeIcons: BADGE_ICONS,
  settings: await S.getSettings(),
  stats: await S.siteStats(),
  invite: config.clientId
    ? `https://discord.com/oauth2/authorize?client_id=${config.clientId}&scope=bot+applications.commands&permissions=274877925376`
    : null,
})));

api.post('/logout', (req, res) => req.session.destroy(() => res.clearCookie('nexus.sid').json({ ok: true })));
api.put('/me/lang', auth, send(async (req) => {
  await S.setUserLang(req.user.id, req.body.lang);
  return { ok: true };
}));
api.put('/me/profile', auth, send(async (req) => {
  await S.assertWritable(req.user);
  return S.publicUser(await S.updateProfile(req.user, req.body));
}));

api.get('/me/dashboard', auth, send(async (req) => {
  const stats = await S.userStats(req.user.id);
  const badges = await S.userBadges(req.user, stats);
  const top = await q(
    `SELECT s.id, s.title, s.language, s.views, s.copies, s.visibility, s.is_hidden, s.created_at,
      (SELECT count(*) FROM likes WHERE snippet_id=s.id)::int AS likes,
      (SELECT count(*) FROM comments WHERE snippet_id=s.id)::int AS comments
     FROM snippets s WHERE author_id=$1 ORDER BY created_at DESC LIMIT 100`,
    [req.user.id],
  );
  return { stats, level: S.level(stats), badges, snippets: top };
}));

api.get('/notifications', auth, send(async (req) => {
  const rows = await q(
    `SELECT n.*, u.display_name AS actor, s.title FROM notifications n
     LEFT JOIN users u ON u.id=n.actor_id LEFT JOIN snippets s ON s.id=n.snippet_id
     WHERE n.user_id=$1 ORDER BY n.id DESC LIMIT 50`,
    [req.user.id],
  );
  await q('UPDATE notifications SET is_read=true WHERE user_id=$1', [req.user.id]);
  return rows;
}));

api.get('/snippets', send((req) => S.listSnippets(req.query, req.user)));
api.post('/snippets', auth, send((req) => S.createSnippet(req.user, req.body)));
api.get('/snippets/:id', send(async (req) => {
  const snippet = await S.getSnippet(req.params.id, req.user);
  req.session.seen ||= [];
  if (!req.session.seen.includes(snippet.id) && snippet.author_id !== req.user?.id) {
    req.session.seen = [...req.session.seen.slice(-200), snippet.id];
    await q('UPDATE snippets SET views=views+1 WHERE id=$1', [snippet.id]);
    snippet.views += 1;
  }
  return snippet;
}));
api.put('/snippets/:id', auth, send((req) => S.updateSnippet(req.user, req.params.id, req.body)));
api.delete('/snippets/:id', auth, send((req) => S.deleteSnippet(req.user, req.params.id)));
api.post('/snippets/:id/like', auth, send((req) => S.toggleMark('likes', req.user, req.params.id)));
api.post('/snippets/:id/save', auth, send((req) => S.toggleMark('saves', req.user, req.params.id)));
api.post('/snippets/:id/report', auth, send((req) => S.reportSnippet(req.user, req.params.id, req.body.reason)));
api.post('/snippets/:id/copy', send(async (req) => {
  await q('UPDATE snippets SET copies=copies+1 WHERE id=$1', [req.params.id]);
  return { ok: true };
}));
api.get('/snippets/:id/comments', send((req) => S.listComments(req.params.id, req.user)));
api.post('/snippets/:id/comments', auth, send((req) => S.addComment(req.user, req.params.id, req.body.body)));
api.delete('/comments/:id', auth, send((req) => S.deleteComment(req.user, parseInt(req.params.id, 10) || 0)));

api.get('/users/:id', send((req) => S.profile(req.params.id, req.user)));
api.post('/users/:id/follow', auth, send((req) => S.toggleFollow(req.user, req.params.id)));
api.get('/leaderboard', send(() => S.leaderboard(30)));
api.get('/badges', send(async () => [
  ...BADGES.map(({ id, icon, color, ar, en }) => ({ id, icon, color, name_ar: ar[0], desc_ar: ar[1], name_en: en[0], desc_en: en[1] })),
  ...(await S.listBadges()),
]));

api.get('/snippets/:id/similar', send((req) => C.similar(req.params.id, req.user)));
api.get('/random', send((req) => C.randomSnippet(req.query.lang)));

api.get('/requests', send((req) => C.listRequests(req.query.status)));
api.post('/requests', auth, send((req) => C.createRequest(req.user, req.body)));
api.get('/requests/:id', send((req) => C.getRequest(req.params.id)));
api.delete('/requests/:id', auth, send((req) => C.deleteRequest(req.user, req.params.id)));
api.post('/requests/:id/answers', auth, send((req) => C.answerRequest(req.user, req.params.id, req.body)));
api.post('/requests/:id/solve', auth, send((req) => C.solveRequest(req.user, req.params.id, req.body.answer)));

api.get('/users/:id/collections', send((req) => C.listCollections(req.params.id)));
api.post('/collections', auth, send((req) => C.createCollection(req.user, req.body)));
api.get('/collections/:id', send((req) => C.getCollection(req.params.id, req.user)));
api.delete('/collections/:id', auth, send((req) => C.deleteCollection(req.user, req.params.id)));
api.post('/collections/:id/items', auth, send((req) => C.setCollectionItem(req.user, req.params.id, String(req.body.snippet), req.body.add !== false)));

api.get('/challenges', send(() => C.listChallenges()));
api.post('/challenges', auth, send((req) => C.createChallenge(req.user, req.body)));
api.get('/challenges/:id', send((req) => C.getChallenge(req.params.id)));
api.delete('/challenges/:id', auth, send((req) => C.deleteChallenge(req.user, req.params.id)));
api.post('/challenges/:id/enter', auth, send((req) => C.enterChallenge(req.user, req.params.id, String(req.body.snippet))));

api.get('/stream', auth, stream);
api.get('/people', auth, send((req) => Chat.findUsers(req.user, req.query.q)));

api.get('/chats', auth, send(async (req) => ({ rooms: await Chat.listRooms(req.user), groups: await Chat.publicGroups(req.user) })));
api.post('/chats', auth, send((req) => Chat.createGroup(req.user, req.body)));
api.post('/chats/dm', auth, send((req) => Chat.directRoom(req.user, req.body.user)));
api.post('/chats/join', auth, send((req) => Chat.join(req.user, req.body)));
api.get('/chats/:id', auth, send((req) => Chat.getRoom(req.user, req.params.id)));
api.put('/chats/:id', auth, send((req) => Chat.updateGroup(req.user, req.params.id, req.body)));
api.delete('/chats/:id', auth, send((req) => Chat.deleteGroup(req.user, req.params.id)));
api.get('/chats/:id/messages', auth, send((req) => Chat.messages(req.user, req.params.id, req.query.before)));
api.post('/chats/:id/messages', auth, send((req) => Chat.sendMessage(req.user, req.params.id, req.body)));
api.delete('/chats/:id/messages/:message', auth, send((req) => Chat.deleteMessage(req.user, req.params.id, req.params.message)));
api.post('/chats/:id/pin', auth, send((req) => Chat.pin(req.user, req.params.id, req.body.message)));
api.post('/chats/:id/typing', auth, send((req) => Chat.typing(req.user, req.params.id)));
api.post('/chats/:id/invite', auth, send((req) => Chat.resetInvite(req.user, req.params.id)));
api.post('/chats/:id/leave', auth, send((req) => Chat.leave(req.user, req.params.id)));
api.post('/chats/:id/members', auth, send((req) => Chat.addMember(req.user, req.params.id, req.body.user)));
api.post('/chats/:id/members/:user', auth, send((req) => Chat.memberAction(req.user, req.params.id, req.params.user, req.body.action, req.body.value)));

api.get('/tickets', auth, send((req) => T.list(req.user, req.query)));
api.post('/tickets', auth, send((req) => T.create(req.user, req.body)));
api.get('/tickets/:id', auth, send((req) => T.get(req.user, req.params.id)));
api.put('/tickets/:id', auth, send((req) => T.update(req.user, req.params.id, req.body)));
api.post('/tickets/:id/messages', auth, send((req) => T.reply(req.user, req.params.id, req.body)));

/* administration — every service call re-checks the actor's rank */
const admin = express.Router();
admin.use(auth, (req, res, next) => (S.isStaff(req.user) ? next() : res.status(403).json({ error: 'forbidden' })));
admin.get('/overview', send((req) => S.overview(req.user)));
admin.get('/users', send((req) => S.adminUsers(req.user, req.query.q)));
admin.post('/users/:id/flag', send((req) => S.setUserFlag(req.user, req.params.id, req.body.flag, req.body.value, req.body.reason)));
admin.get('/badges', send(() => S.listBadges()));
admin.post('/badges', send((req) => S.createBadge(req.user, req.body)));
admin.delete('/badges/:id', send((req) => S.deleteBadge(req.user, req.params.id)));
admin.post('/users/:id/badge', send((req) => S.setBadge(req.user, req.params.id, req.body.badge, req.body.grant)));
admin.post('/snippets/:id/flag', send((req) => S.moderateSnippet(req.user, req.params.id, req.body.flag, req.body.value)));
admin.get('/reports', send((req) => S.listReports(req.user)));
admin.post('/reports/:id/close', send((req) => S.closeReport(req.user, parseInt(req.params.id, 10) || 0)));
admin.put('/settings', send((req) => {
  if (!S.isOwner(req.user)) throw new S.AppError('forbidden', 403);
  return S.setSettings(req.user, req.body);
}));
admin.post('/broadcast', send((req) => S.broadcast(req.user, req.body.message)));
admin.get('/audit', send((req) => S.auditLog(req.user)));
admin.get('/export', async (req, res) => res.attachment('nexus-export.json').json(await S.exportData(req.user)));
api.use('/admin', admin);

api.use((req, res) => res.status(404).json({ error: 'not_found' }));

export default api;
