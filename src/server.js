import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { previewPage, PREVIEWABLE } from './preview.js';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import session from 'express-session';
import pgSession from 'connect-pg-simple';
import { rateLimit } from 'express-rate-limit';
import { config } from './config.js';
import { pool, initDb, q } from './db.js';
import { getUser, upsertUser, getSnippet } from './services.js';
import { sprite, languageIconPath } from './icons.js';
import { LANGUAGES } from './catalog.js';
import api from './api.js';
import { startBot, botStatus } from './bot/index.js';

const require = createRequire(import.meta.url);
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkgDir = (name) => path.join(root, 'node_modules', name);

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        'img-src': ["'self'", 'data:', 'https://cdn.discordapp.com'],
        'style-src': ["'self'", "'unsafe-inline'"],
        'frame-ancestors': ["'self'", 'https://railway.com'],
      },
    },
    frameguard: false, // frame-ancestors above covers this and allows the dashboard preview
    crossOriginEmbedderPolicy: false,
  }),
);

app.get('/healthz', async (req, res) => {
  try {
    await q('SELECT 1');
    res.json({ ok: true, bot: botStatus() });
  } catch {
    res.status(503).json({ ok: false });
  }
});

/* static assets */
const cache = { maxAge: '1d' };
app.get('/icons.svg', (req, res) => res.type('image/svg+xml').set('Cache-Control', 'public, max-age=3600').send(sprite));
app.get('/lang-icons/:id.svg', (req, res) => {
  const file = Object.hasOwn(LANGUAGES, req.params.id) && languageIconPath(req.params.id);
  if (!file) return res.sendStatus(404);
  res.sendFile(file, cache);
});
app.use('/vendor/hljs', express.static(pkgDir('@highlightjs/cdn-assets'), cache));
app.use('/vendor/arabic', express.static(pkgDir('@fontsource/ibm-plex-sans-arabic'), cache));
app.use('/vendor/mono', express.static(pkgDir('@fontsource/jetbrains-mono'), cache));
app.use(express.static(path.join(root, 'public'), { index: false }));

/* sessions */
const PgStore = pgSession(session);
app.use(
  session({
    store: new PgStore({ pool, createTableIfMissing: true }),
    name: 'nexus.sid',
    secret: config.sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.publicUrl.startsWith('https') ? 'auto' : false,
      maxAge: 30 * 24 * 3600 * 1000,
    },
  }),
);

app.use(async (req, res, next) => {
  if (req.session.userId) req.user = await getUser(req.session.userId);
  next();
});

/* Discord OAuth2 */
const authLimit = rateLimit({ windowMs: 60_000, limit: 20 });

app.get('/auth/discord', authLimit, (req, res) => {
  if (!config.clientId || !config.clientSecret) return res.redirect('/?error=oauth_missing');
  req.session.oauthState = randomBytes(16).toString('hex');
  req.session.returnTo = /^\/(?!\/)[\w\-/]*$/.test(req.query.next || '') ? req.query.next : '/';
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: 'code',
    scope: 'identify',
    state: req.session.oauthState,
  });
  res.redirect(`https://discord.com/oauth2/authorize?${params}`);
});

app.get('/auth/callback', authLimit, async (req, res) => {
  const { code, state } = req.query;
  if (!code || !state || state !== req.session.oauthState) return res.redirect('/?error=oauth_failed');
  try {
    const token = await fetch('https://discord.com/api/v10/oauth2/token', {
      method: 'POST',
      body: new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        grant_type: 'authorization_code',
        code: String(code),
        redirect_uri: config.redirectUri,
      }),
    }).then((r) => r.json());
    if (!token.access_token) throw new Error(`token exchange failed: ${token.error || 'unknown'}`);
    const me = await fetch('https://discord.com/api/v10/users/@me', {
      headers: { Authorization: `Bearer ${token.access_token}` },
    }).then((r) => r.json());
    if (!me.id) throw new Error('could not read the Discord user');
    const user = await upsertUser(me);
    const returnTo = req.session.returnTo || '/';
    req.session.regenerate((err) => {
      if (err) return res.redirect('/?error=oauth_failed');
      req.session.userId = user.id;
      req.session.save(() => res.redirect(returnTo));
    });
  } catch (err) {
    console.error('OAuth:', err.message);
    res.redirect('/?error=oauth_failed');
  }
});

app.get('/raw/:id', async (req, res) => {
  const snippet = await getSnippet(req.params.id, req.user);
  if (req.query.download) res.attachment(`${snippet.id}.${LANGUAGES[snippet.language][3]}`);
  res.type('text/plain; charset=utf-8').send(snippet.code);
});

// Runs member code in an opaque origin: the sandbox directive cuts it off from cookies and the API.
app.get('/preview/:id', async (req, res) => {
  const snippet = await getSnippet(req.params.id, req.user);
  if (!PREVIEWABLE.includes(snippet.language)) return res.sendStatus(404);
  res.set(
    'Content-Security-Policy',
    "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline' https:; style-src 'unsafe-inline' https:; img-src https: data:; font-src https: data:; frame-ancestors 'self' https://railway.com",
  );
  res.type('html').send(previewPage(snippet));
});

app.use('/api', api);

const indexHtml = readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
const attr = (value) => String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Link previews: Discord reads these tags when a snippet link is pasted.
app.get('/s/:id', async (req, res, next) => {
  const snippet = await getSnippet(req.params.id, null).catch(() => null);
  if (!snippet) return next();
  const meta = {
    'og:site_name': 'Nexus',
    'og:title': `${snippet.title} · ${LANGUAGES[snippet.language][0]}`,
    'og:description': snippet.description || `${snippet.display_name} — Nexus`,
    'og:url': `${config.publicUrl}/s/${snippet.id}`,
    'og:image': `${config.publicUrl}/nexus-icon.png`,
    'theme-color': '#6d5efc',
  };
  const tags = Object.entries(meta).map(([k, v]) => `<meta ${k.startsWith('og:') ? 'property' : 'name'}="${k}" content="${attr(v)}">`).join('');
  res.type('html').send(indexHtml.replace('</head>', () => `${tags}</head>`));
});

app.get('/{*path}', (req, res) => res.sendFile(path.join(root, 'public', 'index.html')));

app.use((err, req, res, next) => {
  const status = err.status || err.statusCode || 500;
  if (status >= 500 && !err.code) console.error(err);
  res.status(status).json({ error: err.code && status < 600 && /^[a-z_]+$/.test(err.code) ? err.code : status < 500 ? 'bad_request' : 'server' });
});

await initDb();
app.listen(config.port, '0.0.0.0', () => console.log(`Nexus web on ${config.port} (${config.publicUrl})`));
startBot().catch((err) => console.error('Bot failed to start:', err.message));
