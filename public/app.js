import { t, lang, pick, setLang } from './i18n.js';
import community from './community.js';
import inbox from './inbox.js';

const $ = (selector, root = document) => root.querySelector(selector);
const view = $('#view');
const state = { me: null, staff: false, unread: 0, chats: 0, meta: null };
const PREVIEWABLE = ['html', 'css', 'javascript'];

const theme = () => (localStorage.getItem('theme') === 'light' ? 'light' : 'dark');
const applyTheme = () => (document.documentElement.dataset.theme = theme());
applyTheme();

/* ---------- helpers ---------- */

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const icon = (name, cls = '') => `<svg class="icon ${cls}" aria-hidden="true"><use href="/icons.svg#${esc(name)}"/></svg>`;
const langIcon = (id) => `<img class="lang-icon" src="/lang-icons/${esc(id)}.svg" alt="" loading="lazy">`;
const langName = (id) => state.meta.languages[id]?.label || id;
const num = (n) => new Intl.NumberFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en', { notation: n >= 10000 ? 'compact' : 'standard' }).format(n || 0);
const date = (value) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn-ca-gregory' : 'en-GB', { dateStyle: 'medium' }).format(new Date(value));
const verified = (user) => (user.is_verified ? icon('badge-check', 'verified') : '');

async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: { 'x-nexus': '1', ...(body && { 'content-type': 'application/json' }) },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({ error: 'server' }));
  if (!res.ok) throw new Error(data.error || 'server');
  return data;
}

let toastTimer;
function toast(message, bad = false) {
  const el = $('#toast');
  el.innerHTML = `${icon(bad ? 'triangle-alert' : 'check')}<span>${esc(message)}</span>`;
  el.className = `show ${bad ? 'bad' : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.className = ''), 3200);
}

/** Run an action and surface failures as a translated toast. */
async function attempt(fn) {
  try {
    return await fn();
  } catch (err) {
    toast(t(`e_${err.message}`), true);
  }
}

/** Modal form. Resolves with the form values, or null when cancelled. */
function ask(title, fields = '', confirm = t('confirm'), danger = false) {
  const dialog = $('#dialog');
  dialog.innerHTML = `<form method="dialog"><h3>${esc(title)}</h3>${fields}
    <div class="row end"><button value="cancel" class="btn ghost" formnovalidate>${t('cancel')}</button>
    <button value="ok" class="btn ${danger ? 'danger' : 'primary'}">${esc(confirm)}</button></div></form>`;
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise((resolve) =>
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok' ? Object.fromEntries(new FormData($('form', dialog))) : null), { once: true }),
  );
}

const go = (path) => {
  history.pushState({}, '', path);
  render();
};
const login = () => location.assign(`/auth/discord?next=${encodeURIComponent(location.pathname)}`);

const options = (entries, selected) =>
  entries.map(([value, label]) => `<option value="${esc(value)}" ${String(value) === String(selected) ? 'selected' : ''}>${esc(label)}</option>`).join('');
const languageOptions = (selected) => options(Object.entries(state.meta.languages).map(([id, l]) => [id, l.label]), selected);

const badge = (b) => `<span class="badge" style="--c:${esc(b.color)}" title="${esc(lang === 'en' ? b.desc_en : b.desc_ar)}">
  <i>${icon(b.icon)}</i>${esc(lang === 'en' ? b.name_en : b.name_ar)}</span>`;

const stat = (name, value, label) => `<div class="stat">${icon(name)}<b>${num(value)}</b><span>${esc(label)}</span></div>`;

function card(s) {
  return `<article class="card">
    <header>${langIcon(s.language)}<span>${esc(langName(s.language))}</span>
      ${s.is_featured ? `<em class="chip gold">${icon('star')}${t('is_featured')}</em>` : ''}
      ${s.visibility === 'unlisted' ? `<em class="chip">${t('unlisted')}</em>` : ''}</header>
    <h3><a href="/s/${esc(s.id)}" class="stretch">${esc(s.title)}</a></h3>
    <pre class="preview" dir="ltr"><code class="language-${esc(state.meta.languages[s.language]?.hljs)}">${esc(s.preview.split('\n').slice(0, 7).join('\n'))}</code></pre>
    <footer><a href="/u/${esc(s.author_id)}" class="author"><img src="${esc(s.avatar_url)}" alt=""><bdi>${esc(s.display_name)}</bdi>${verified(s)}</a>
      <span class="counts">${icon('heart')}${num(s.likes)} ${icon('eye')}${num(s.views)} ${icon('message-square')}${num(s.comments)}</span></footer>
  </article>`;
}

const grid = (items) =>
  items.length
    ? `<div class="grid">${items.map(card).join('')}</div>`
    : `<div class="empty">${icon('file-code', 'big')}<p>${t('empty')}</p><a class="btn primary" href="/new">${t('be_first')}</a></div>`;

const heading = (title, iconName, extra = '') => `<div class="heading"><h2>${icon(iconName)}${esc(title)}</h2>${extra}</div>`;
const highlight = (root = view) => root.querySelectorAll('pre code[class^="language-"]').forEach((el) => window.hljs.highlightElement(el));
const needLogin = () => {
  view.innerHTML = `<div class="empty">${icon('lock', 'big')}<p>${t('login_needed')}</p><button class="btn discord" data-action="login">${icon('log-in')}${t('login')}</button></div>`;
};

const more = community({ state, view, $, api, esc, icon, ask, go: (p) => go(p), refresh: () => refresh(), toast, login: () => login(), needLogin, heading, grid, langIcon, langName, verified, date, num, options, languageOptions, highlight });

const talk = inbox({ state, $, api, esc, icon, ask, go: (p) => go(p), refresh: () => refresh(), toast, login: () => login(), needLogin, verified, date, num, options, highlight, attempt });

/* ---------- chrome ---------- */

function chrome() {
  const path = location.pathname;
  const link = (href, name, label) => `<a href="${href}" class="${path === href ? 'active' : ''}">${icon(name)}<span>${label}</span></a>`;
  const me = state.me;
  $('#header').innerHTML = `<div class="bar">
    <a class="brand" href="/"><img src="/logo.svg" alt="">Nexus</a>
    <button class="icon-btn menu-toggle" data-action="menu" aria-label="menu">${icon('menu')}</button>
    <nav>${link('/explore', 'compass', t('explore'))}${link('/requests', 'circle-question-mark', t('requests'))}${link('/challenges', 'target', t('challenges'))}${link('/leaderboard', 'trophy', t('leaderboard'))}${link('/badges', 'award', t('badges'))}
      ${me ? link('/dashboard', 'layout-dashboard', t('dashboard')) : ''}
      ${me && state.staff ? link('/owner', me.is_owner ? 'crown' : 'shield', t(me.is_owner ? 'owner' : 'staff')) : ''}</nav>
    <div class="tools">
      <button class="icon-btn" data-action="theme" aria-label="${t('theme')}" title="${t('theme')}">${icon(theme() === 'light' ? 'moon' : 'sun')}</button>
      <button class="icon-btn text" data-action="lang">${icon('globe')}${lang === 'ar' ? 'EN' : 'عربي'}</button>
      ${me ? `<a class="icon-btn" href="/dashboard?tab=chat" aria-label="${t('chat')}" title="${t('chat')}">${icon('messages-square')}${state.chats ? `<i class="dot">${Math.min(state.chats, 99)}</i>` : ''}</a>
        <a class="btn primary" href="/new">${icon('plus')}<span>${t('publish')}</span></a>
        <a class="icon-btn" href="/notifications" aria-label="${t('notifications')}">${icon('bell')}${state.unread ? `<i class="dot">${Math.min(state.unread, 99)}</i>` : ''}</a>
        <a class="avatar-link" href="/u/${esc(me.id)}" title="${t('profile')}"><img src="${esc(me.avatar_url)}" alt=""></a>`
      : `<button class="btn discord" data-action="login">${icon('log-in')}<span>${t('login')}</span></button>`}
    </div></div>`;
  const settings = state.meta.settings;
  const announcement = settings[`announcement_${lang}`] || '';
  const notes = [
    me?.is_banned && `${t('banned_note')}${me.ban_reason ? `: ${me.ban_reason}` : ''}`,
    settings.maintenance && t('e_maintenance'),
    announcement,
  ].filter(Boolean);
  $('#announcement').innerHTML = notes.map((n) => `<div class="announce">${icon('megaphone')}${esc(n)}</div>`).join('');
  $('#footer').innerHTML = `<span><img src="/logo.svg" alt="">Nexus · ${t('footer')}</span>
    ${state.meta.invite ? `<a href="${esc(state.meta.invite)}" target="_blank" rel="noopener">${icon('bot')}${t('add_bot')}</a>` : ''}`;
}

/* ---------- pages ---------- */

async function home() {
  const [featured, trending, latest] = await Promise.all([
    api('/snippets?featured=1&limit=3'), api('/snippets?sort=trending&limit=6'), api('/snippets?limit=6'),
  ]);
  const s = state.meta.stats;
  view.innerHTML = `
    <section class="hero">
      <img src="/logo.svg" alt="" class="hero-logo">
      <h1>${t('hero_title')}</h1><p>${t('hero_text')}</p>
      <div class="row center"><a class="btn primary lg" href="/explore">${icon('compass')}${t('browse')}</a>
        ${s.snippets ? `<button class="btn lg" data-action="random">${icon('dices')}${t('random')}</button>` : ''}
        ${state.me ? `<a class="btn lg" href="/new">${icon('plus')}${t('publish')}</a>` : `<button class="btn discord lg" data-action="login">${icon('log-in')}${t('login')}</button>`}
        ${state.meta.invite ? `<a class="btn ghost lg" href="${esc(state.meta.invite)}" target="_blank" rel="noopener">${icon('bot')}${t('add_bot')}</a>` : ''}</div>
      <div class="stats">${stat('users', s.users, t('members'))}${stat('code-xml', s.snippets, t('snippets'))}${stat('eye', s.views, t('views'))}${stat('copy', s.copies, t('copies'))}</div>
    </section>
    <section>${heading(t('by_language'), 'file-code')}<div class="langs">${Object.entries(state.meta.languages)
      .map(([id, l]) => `<a href="/explore?lang=${id}">${langIcon(id)}${esc(l.label)}</a>`).join('')}</div></section>
    ${featured.items.length ? `<section>${heading(t('featured'), 'star')}${grid(featured.items)}</section>` : ''}
    ${trending.items.length ? `<section>${heading(t('trending'), 'flame', `<a href="/explore?sort=trending">${t('view_all')}</a>`)}${grid(trending.items)}</section>` : ''}
    <section>${heading(t('latest'), 'clock', `<a href="/explore">${t('view_all')}</a>`)}${grid(latest.items)}</section>`;
  highlight();
}

async function explore() {
  const params = new URLSearchParams(location.search);
  view.innerHTML = `<section>${heading(t('explore'), 'compass', `<button class="btn" data-action="random">${icon('dices')}${t('random')}</button>`)}
    <form class="filters" data-form="filters">
      <label class="search">${icon('search')}<input name="q" value="${esc(params.get('q'))}" placeholder="${t('search_ph')}" maxlength="80"></label>
      <select name="lang"><option value="">${t('all_languages')}</option>${languageOptions(params.get('lang'))}</select>
      <select name="sort">${options(['new', 'trending', 'top', 'views'].map((k) => [k, t(`sort_${k}`)]), params.get('sort') || 'new')}</select>
    </form><div id="results"></div></section>`;
  await results();
}

async function results() {
  const params = new URLSearchParams(location.search);
  const data = await api(`/snippets?${params}`);
  const page = (n, label) => {
    const next = new URLSearchParams(params);
    next.set('page', n);
    return `<a class="btn" href="/explore?${esc(next)}">${label}</a>`;
  };
  const box = $('#results');
  if (!box) return;
  box.innerHTML = `${params.get('tag') ? `<a class="chip on" href="/explore">#${esc(params.get('tag'))} ${icon('x')}</a>` : ''}
    <p class="muted">${num(data.total)} ${t('results')}</p>${grid(data.items)}
    ${data.pages > 1 ? `<div class="row center pager">${data.page > 1 ? page(data.page - 1, t('prev')) : ''}<span>${data.page} / ${data.pages}</span>${data.page < data.pages ? page(data.page + 1, t('next')) : ''}</div>` : ''}`;
  highlight(box);
}

async function snippetPage(id) {
  const [s, comments, related] = await Promise.all([api(`/snippets/${id}`), api(`/snippets/${id}/comments`), api(`/snippets/${id}/similar`)]);
  const lines = s.code.replace(/\n$/, '').split('\n').length;
  const me = state.me;
  const mine = me?.id === s.author_id;
  const hljsName = state.meta.languages[s.language]?.hljs;
  const act = (action, name, label, cls = '', extra = '') => `<button class="btn ${cls}" data-action="${action}" data-id="${esc(s.id)}" ${extra}>${icon(name)}<span>${label}</span></button>`;
  view.innerHTML = `<section class="narrow">
    <div class="snippet-head">
      <div class="row">${langIcon(s.language)}<a href="/explore?lang=${esc(s.language)}">${esc(langName(s.language))}</a>
        ${s.is_featured ? `<em class="chip gold">${icon('star')}${t('is_featured')}</em>` : ''}
        ${s.is_hidden ? `<em class="chip bad">${t('hidden')}</em>` : ''}${s.visibility === 'unlisted' ? `<em class="chip">${t('unlisted')}</em>` : ''}</div>
      <h1>${esc(s.title)}</h1>
      ${s.description ? `<p class="desc">${esc(s.description)}</p>` : ''}
      <div class="row">${s.tags.map((tag) => `<a class="chip" href="/explore?tag=${encodeURIComponent(tag)}">#${esc(tag)}</a>`).join('')}</div>
      <div class="row between"><a class="author" href="/u/${esc(s.author_id)}"><img src="${esc(s.avatar_url)}" alt=""><bdi>${esc(s.display_name)}</bdi>${verified(s)}</a>
        <span class="counts">${icon('calendar')}${date(s.created_at)} ${icon('eye')}${num(s.views)} ${icon('copy')}${num(s.copies)}</span></div>
      ${s.forked_from ? `<p class="muted">${icon('git-fork')} ${t('forked_from')} <a href="/s/${esc(s.forked_from)}">${esc(s.forked_from)}</a></p>` : ''}
    </div>
    <div class="code-box">
      <div class="code-bar"><span dir="ltr">${esc(s.id)}</span><div class="row">
        ${act('copy', 'copy', t('copy'), 'sm')}
        <a class="btn sm" href="/raw/${esc(s.id)}?download=1">${icon('download')}<span>${t('download')}</span></a>
        <a class="btn sm" href="/raw/${esc(s.id)}" target="_blank">${icon('file-code')}<span>${t('raw')}</span></a></div></div>
      <div class="code-scroll" dir="ltr"><pre class="gutter" aria-hidden="true">${Array.from({ length: lines }, (_, i) => i + 1).join('\n')}</pre>
        <pre><code id="code" class="language-${esc(hljsName)}">${esc(s.code)}</code></pre></div>
    </div>
    <div class="row actions">
      ${act('like', 'heart', `${t('like')} · <b>${num(s.likes)}</b>`, s.liked ? 'on' : '')}
      ${act('save', 'bookmark', t('save'), s.saved ? 'on' : '')}
      ${act('collect', 'folder-plus', t('collect'))}
      ${act('share', 'share-2', t('share'))}
      ${PREVIEWABLE.includes(s.language) ? act('preview', 'play', t('preview'), 'primary') : ''}
      <a class="btn" href="/new?fork=${esc(s.id)}">${icon('git-fork')}<span>${t('fork')}</span></a>
      ${mine || me?.is_owner ? `<a class="btn" href="/s/${esc(s.id)}/edit">${icon('pencil')}<span>${t('edit')}</span></a>` : ''}
      ${me?.is_owner ? act('flag', 'star', t(s.is_featured ? 'unfeature' : 'feature'), '', `data-flag="is_featured" data-value="${!s.is_featured}"`) : ''}
      ${state.staff ? act('flag', 'lock', t(s.is_hidden ? 'unhide' : 'hide'), '', `data-flag="is_hidden" data-value="${!s.is_hidden}"`) : ''}
      ${mine || state.staff ? act('delete', 'trash-2', t('delete'), 'danger') : ''}
      ${!mine ? act('report', 'flag', t('report'), 'ghost') : ''}
    </div>
    <div id="preview"></div>
    ${s.revisions.length ? `<details class="history"><summary>${icon('history')}${t('history')} (${s.revisions.length})</summary>${s.revisions
      .map((r) => `<p class="muted">${date(r.created_at)}</p><pre dir="ltr"><code class="language-${esc(hljsName)}">${esc(r.code)}</code></pre>`).join('')}</details>` : ''}
    ${heading(`${t('comments')} (${comments.length})`, 'messages-square')}
    ${me ? `<form class="comment-form" data-form="comment" data-id="${esc(s.id)}"><textarea name="body" maxlength="1000" rows="3" required placeholder="${t('write_comment')}"></textarea><button class="btn primary">${icon('send')}${t('send')}</button></form>`
      : `<p class="muted">${t('login_to_comment')}</p>`}
    ${comments.length ? comments.map((c) => `<div class="comment"><img src="${esc(c.avatar_url)}" alt=""><div>
        <div class="row"><a href="/u/${esc(c.author_id)}"><b><bdi>${esc(c.display_name)}</bdi></b></a>${verified(c)}<span class="muted">${date(c.created_at)}</span>
        ${me && (me.id === c.author_id || state.staff) ? `<button class="icon-btn" data-action="delete-comment" data-id="${c.id}" aria-label="${t('delete')}">${icon('trash-2')}</button>` : ''}</div>
        <p>${esc(c.body)}</p></div></div>`).join('') : `<p class="muted">${t('no_comments')}</p>`}
  </section>
  ${related.length ? `<section class="narrow">${heading(t('similar'), 'sparkles')}${grid(related)}</section>` : ''}`;
  highlight();
  view.dataset.code = s.code;
}

async function editor(id) {
  if (!state.me) return needLogin();
  const fork = new URLSearchParams(location.search).get('fork');
  const source = id || fork;
  const s = source ? await api(`/snippets/${source}`) : { title: '', description: '', code: '', language: 'javascript', tags: [], visibility: 'public' };
  view.innerHTML = `<section class="narrow">${heading(t(id ? 'edit_title' : 'new_title'), id ? 'pencil' : 'plus')}
    <form class="panel form" data-form="snippet" data-id="${esc(id || '')}" data-fork="${esc(fork || '')}">
      <label>${t('f_title')}<input name="title" value="${esc(s.title)}" minlength="3" maxlength="120" required></label>
      <label>${t('f_desc')}<textarea name="description" rows="2" maxlength="600">${esc(s.description)}</textarea></label>
      <div class="cols"><label>${t('f_lang')}<select name="language">${languageOptions(s.language)}</select></label>
        <label>${t('f_vis')}<select name="visibility">${options([['public', t('public')], ['unlisted', t('unlisted')]], s.visibility)}</select></label></div>
      <label>${t('f_tags')}<input name="tags" value="${esc(s.tags.join(', '))}" maxlength="160"></label>
      <label>${t('f_code')}<textarea name="code" class="code" dir="ltr" rows="18" required spellcheck="false" maxlength="100000">${esc(s.code)}</textarea></label>
      <div class="row end"><button class="btn primary lg">${icon('send')}${t(id ? 'save_changes' : 'submit')}</button></div>
    </form></section>`;
}

async function profilePage(id) {
  const [data, list, folders] = await Promise.all([api(`/users/${id}`), api(`/snippets?author=${encodeURIComponent(id)}&limit=30`), api(`/users/${id}/collections`)]);
  const u = data.user;
  const s = data.stats;
  const mine = state.me?.id === u.id;
  view.innerHTML = `<section>
    <div class="profile panel" style="--accent-user:${esc(u.accent)}">
      <div class="banner"></div>
      <div class="profile-body">
        <img class="avatar-xl" src="${esc(u.avatar_url)}" alt="">
        <div class="row between"><div><h1><bdi>${esc(u.display_name)}</bdi> ${verified(u)}</h1><p class="muted" dir="ltr">@${esc(u.username)}</p></div>
          ${mine ? `<div class="row"><a class="btn" href="/settings">${icon('settings')}${t('settings')}</a><button class="btn ghost" data-action="logout">${icon('log-out')}${t('logout')}</button></div>`
            : `<div class="row"><button class="btn" data-action="message" data-id="${esc(u.id)}">${icon('message-square')}${t('send_message')}</button><button class="btn ${data.following ? '' : 'primary'}" data-action="follow" data-id="${esc(u.id)}">${icon(data.following ? 'user-check' : 'user-plus')}${t(data.following ? 'unfollow' : 'follow')}</button></div>`}</div>
        <p class="bio">${esc(u.bio) || `<span class="muted">${t('no_bio')}</span>`}</p>
        <div class="row">
          ${u.status ? `<em class="chip on">${icon('activity')}${esc(pick(state.meta.statuses[u.status]))}</em>` : ''}
          ${u.roles.map((r) => `<em class="chip">${icon('briefcase')}${esc(pick(state.meta.roles[r]))}</em>`).join('')}
          ${u.experience ? `<em class="chip">${icon('clock')}${u.experience} ${t('years')}</em>` : ''}
          ${u.website ? `<a class="chip" href="${esc(u.website)}" target="_blank" rel="noopener nofollow">${icon('link')}<bdi>${esc(u.website.replace(/^https?:\/\//, ''))}</bdi></a>` : ''}
          ${u.github ? `<a class="chip" href="https://github.com/${esc(u.github)}" target="_blank" rel="noopener">${icon('git-fork')}<bdi>${esc(u.github)}</bdi></a>` : ''}
        </div>
        <p class="muted">${t('member_no')} ${u.number} · ${t('joined')} ${date(u.created_at)}</p>
        ${more.levelBar(data.level)}
        <div class="stats">${stat('code-xml', s.snippets, t('snippets'))}${stat('heart', s.likes, t('likes'))}${stat('eye', s.views, t('views'))}${stat('users', s.followers, t('followers'))}${stat('user-check', s.following, t('following'))}</div>
      </div>
    </div>
    <div class="two">
      <div class="panel">${heading(t('badges'), 'award')}<div class="badges">${data.badges.map(badge).join('') || `<p class="muted">${t('no_badges')}</p>`}</div></div>
      <div class="panel">${heading(t('skills'), 'cpu')}${u.skills.map((k) => `<div class="skill">${langIcon(k.lang)}<span>${esc(langName(k.lang))}</span>
        <div class="meter"><i style="width:${k.level * 25}%"></i></div><small>${esc(pick(state.meta.levels[k.level]))}</small></div>`).join('') || `<p class="muted">—</p>`}</div>
    </div>
    ${folders.length ? `<div class="panel">${heading(t('collections'), 'folder')}${more.collectionList(folders)}</div>` : ''}
    ${heading(t('published_code'), 'library')}${grid(list.items)}
  </section>`;
  highlight();
}

const skillRow = (skill = { lang: 'javascript', level: 2 }) => `<div class="skill-row">
  <select class="skill-lang">${languageOptions(skill.lang)}</select>
  <select class="skill-level">${options(Object.entries(state.meta.levels).map(([k, v]) => [k, pick(v)]), skill.level)}</select>
  <button type="button" class="icon-btn" data-action="remove-skill" aria-label="${t('remove')}">${icon('x')}</button></div>`;

function settingsPage() {
  const u = state.me;
  if (!u) return needLogin();
  view.innerHTML = `<section class="narrow">${heading(t('settings'), 'settings')}
    <form class="panel form" data-form="profile">
      <label>${t('f_bio')}<textarea name="bio" rows="3" maxlength="300">${esc(u.bio)}</textarea></label>
      <div class="cols"><label>${t('f_status')}<select name="status"><option value="">${t('none')}</option>${options(Object.entries(state.meta.statuses).map(([k, v]) => [k, pick(v)]), u.status)}</select></label>
        <label>${t('f_exp')}<input type="number" name="experience" min="0" max="50" value="${u.experience}"></label>
        <label>${t('f_accent')}<input type="color" name="accent" value="${esc(u.accent)}"></label></div>
      <fieldset><legend>${t('f_roles')}</legend><div class="checks">${Object.entries(state.meta.roles)
        .map(([k, v]) => `<label><input type="checkbox" name="roles" value="${k}" ${u.roles.includes(k) ? 'checked' : ''}>${esc(pick(v))}</label>`).join('')}</div></fieldset>
      <fieldset><legend>${t('skills')}</legend><div id="skills">${u.skills.map(skillRow).join('')}</div>
        <button type="button" class="btn sm" data-action="add-skill">${icon('plus')}${t('add_language')}</button></fieldset>
      <div class="cols"><label>${t('f_site')}<input name="website" dir="ltr" value="${esc(u.website)}" placeholder="https://"></label>
        <label>${t('f_github')}<input name="github" dir="ltr" value="${esc(u.github)}" maxlength="39"></label></div>
      <div class="row end"><button class="btn primary">${icon('check')}${t('save_changes')}</button></div>
    </form></section>`;
}

async function dashboard() {
  if (!state.me) return needLogin();
  const tab = new URLSearchParams(location.search).get('tab') || 'mine';
  const tabs = [['mine', 'file-code', 'my_snippets'], ['chat', 'messages-square', 'chat'], ['tickets', 'flag', 'tickets'], ['saved', 'bookmark', 'saved'], ['collections', 'folder', 'collections'], ['following', 'users', 'following_feed'], ['badges', 'award', 'my_badges']];
  const nav = `<div class="tabs">${tabs.map(([k, i, label]) => `<a href="/dashboard?tab=${k}" class="${tab === k ? 'active' : ''}">${icon(i)}${t(label)}${k === 'chat' && state.chats ? `<i class="count">${Math.min(state.chats, 99)}</i>` : ''}</a>`).join('')}</div>`;
  const top = heading(t('dashboard'), 'layout-dashboard', `<a class="btn" href="/settings">${icon('settings')}${t('settings')}</a>`);
  if (tab === 'chat' || tab === 'tickets') {
    view.innerHTML = `<section>${top}${nav}<div id="inbox"></div></section>`;
    await (tab === 'chat' ? talk.chatView : talk.ticketsView)($('#inbox'));
    if (tab === 'chat') await badges();
    return;
  }
  const data = await api('/me/dashboard');
  const s = data.stats;
  let body;
  if (tab === 'mine') {
    body = data.snippets.length ? `<div class="table">${data.snippets.map((x) => `<div class="line">${langIcon(x.language)}
      <a href="/s/${esc(x.id)}" class="grow">${esc(x.title)}</a>
      ${x.is_hidden ? `<em class="chip bad">${t('hidden')}</em>` : x.visibility === 'unlisted' ? `<em class="chip">${t('unlisted')}</em>` : ''}
      <span class="counts">${icon('heart')}${num(x.likes)} ${icon('eye')}${num(x.views)} ${icon('copy')}${num(x.copies)} ${icon('message-square')}${num(x.comments)}</span>
      <a class="icon-btn" href="/s/${esc(x.id)}/edit" aria-label="${t('edit')}">${icon('pencil')}</a></div>`).join('')}</div>` : grid([]);
  } else if (tab === 'collections') {
    body = more.collectionList(await api(`/users/${state.me.id}/collections`));
  } else if (tab === 'badges') {
    body = `<div class="badges">${data.badges.map(badge).join('') || `<p class="muted">${t('no_badges')}</p>`}</div>`;
  } else {
    body = grid((await api(`/snippets?${tab}=1&limit=30`)).items);
  }
  view.innerHTML = `<section>${top}${nav}
    ${more.levelBar(data.level)}
    <div class="stats">${stat('code-xml', s.snippets, t('snippets'))}${stat('heart', s.likes, t('likes'))}${stat('eye', s.views, t('views'))}${stat('copy', s.copies, t('copies'))}${stat('users', s.followers, t('followers'))}</div>
    ${body}</section>`;
  highlight();
}

async function leaderboardPage() {
  const rows = await api('/leaderboard');
  view.innerHTML = `<section class="narrow">${heading(t('leaderboard'), 'trophy')}<p class="muted">${t('rank_rule')}</p>
    <div class="table">${rows.map((r, i) => `<a class="line rank-${i + 1}" href="/u/${esc(r.id)}">
      <b class="rank">${i < 3 ? icon(i ? 'medal' : 'crown') : i + 1}</b><img class="avatar" src="${esc(r.avatar_url)}" alt="">
      <span class="grow"><bdi>${esc(r.display_name)}</bdi> ${verified(r)}</span>
      <span class="counts">${icon('code-xml')}${num(r.snippets)} ${icon('heart')}${num(r.likes)}</span><b>${num(r.score)} ${t('score')}</b></a>`).join('') || `<p class="muted">${t('empty')}</p>`}</div></section>`;
}

async function badgesPage() {
  const list = await api('/badges');
  view.innerHTML = `<section>${heading(t('badges'), 'award')}<p class="muted">${t('badges_intro')}</p>
    <div class="badge-grid">${list.map((b) => `<div class="panel badge-card" style="--c:${esc(b.color)}"><i>${icon(b.icon)}</i>
      <b>${esc(lang === 'en' ? b.name_en : b.name_ar)}</b><span class="muted">${esc(lang === 'en' ? b.desc_en : b.desc_ar)}</span></div>`).join('')}</div></section>`;
}

async function notificationsPage() {
  if (!state.me) return needLogin();
  const rows = await api('/notifications');
  state.unread = 0;
  chrome();
  const icons = { like: 'heart', comment: 'message-square', follow: 'user-plus', fork: 'git-fork', report: 'flag', badge: 'award', featured: 'star', hidden: 'lock', removed: 'trash-2', verified: 'badge-check', broadcast: 'megaphone', answer: 'messages-square', solved: 'circle-check-big', challenge: 'target', group_added: 'users', ticket: 'flag', ticket_reply: 'messages-square', ticket_closed: 'check' };
  view.innerHTML = `<section class="narrow">${heading(t('notifications'), 'bell')}<div class="table">${rows.map((n) => {
    const href = n.link ? n.link : n.snippet_id ? `/s/${n.snippet_id}` : n.type === 'follow' ? `/u/${n.actor_id}` : null;
    const inner = `${icon(icons[n.type] || 'bell')}<span class="grow">${n.actor ? `<b>${esc(n.actor)}</b> ` : ''}${t(`n_${n.type}`)}
      ${n.title ? ` · ${esc(n.title)}` : ''}${n.message ? ` · ${esc(n.message)}` : ''}</span><small class="muted">${date(n.created_at)}</small>`;
    const cls = `line ${n.is_read ? '' : 'unread'}`;
    return href ? `<a class="${cls}" href="${esc(href)}">${inner}</a>` : `<div class="${cls}">${inner}</div>`;
  }).join('') || `<p class="muted">${t('no_notifications')}</p>`}</div></section>`;
}

/* ---------- owner / staff ---------- */

async function ownerPage() {
  if (!state.me) return needLogin();
  if (!state.staff) return notFound();
  const owner = state.me.is_owner;
  const params = new URLSearchParams(location.search);
  const tab = params.get('tab') || 'overview';
  const tabs = [['overview', 'chart-column'], ['users', 'users'], ['reports', 'flag'], ...(owner ? [['badges', 'award'], ['control', 'sliders-horizontal'], ['audit', 'scroll-text']] : [])];
  let body = '';

  if (tab === 'overview') {
    const { totals: x, daily } = await api('/admin/overview');
    const max = Math.max(1, ...daily.map((d) => d.n));
    body = `<div class="stats">${stat('users', x.users, t('members'))}${stat('user-plus', x.users_week, `${t('members')} ${t('week')}`)}${stat('code-xml', x.snippets, t('snippets'))}
      ${stat('trending-up', x.snippets_week, `${t('snippets')} ${t('week')}`)}${stat('messages-square', x.comments, t('comments'))}${stat('flag', x.open_reports, t('open_reports'))}
      ${stat('ban', x.banned, t('banned'))}${stat('lock', x.hidden, t('hidden'))}</div>
      <div class="panel">${heading(t('daily'), 'chart-column')}<div class="chart" dir="ltr">${daily.map((d) => `<div><b>${d.n || ''}</b><i style="height:${(d.n / max) * 100}%"></i><small>${d.day}</small></div>`).join('')}</div></div>`;
  } else if (tab === 'users') {
    const users = await api(`/admin/users?q=${encodeURIComponent(params.get('q') || '')}`);
    body = `<form class="filters" data-form="user-search"><label class="search">${icon('search')}<input name="q" value="${esc(params.get('q'))}" placeholder="${t('users')}"></label></form>
      <div class="table">${users.map((u) => {
        const act = (flag, value, label, cls = '') => `<button class="btn sm ${cls}" data-action="user-flag" data-id="${esc(u.id)}" data-flag="${flag}" data-value="${value}">${t(label)}</button>`;
        return `<div class="line wrap"><img class="avatar" src="${esc(u.avatar_url)}" alt=""><a class="grow" href="/u/${esc(u.id)}"><b><bdi>${esc(u.display_name)}</bdi></b> ${verified(u)}<br><small class="muted" dir="ltr">${esc(u.id)}</small></a>
          ${u.is_owner ? `<em class="chip gold">${icon('crown')}${t('owner')}</em>` : ''}${u.is_banned ? `<em class="chip bad">${t('banned')}</em>` : ''}
          <span class="counts">${icon('code-xml')}${u.snippets}</span>
          ${!u.is_owner ? act('is_banned', !u.is_banned, u.is_banned ? 'unban' : 'ban', u.is_banned ? '' : 'danger') : ''}
          ${owner ? `${act('is_verified', !u.is_verified, u.is_verified ? 'unverify' : 'verify')}
            ${!u.is_owner ? act('is_moderator', !u.is_moderator, u.is_moderator ? 'remove_mod' : 'make_mod') : ''}
            <button class="btn sm" data-action="user-badge" data-id="${esc(u.id)}" data-owned="${esc(u.badge_ids.join(','))}">${icon('award')}${t('grant_badge')}</button>` : ''}</div>`;
      }).join('')}</div>`;
  } else if (tab === 'reports') {
    const reports = await api('/admin/reports');
    body = `<div class="table">${reports.map((r) => `<div class="line wrap">${icon('flag')}<div class="grow"><a href="/s/${esc(r.snippet_id)}"><b>${esc(r.title)}</b></a><br><span class="muted">${esc(r.reporter)}: ${esc(r.reason)}</span></div>
      ${r.is_hidden ? `<em class="chip bad">${t('hidden')}</em>` : `<button class="btn sm danger" data-action="report-hide" data-id="${r.id}" data-snippet="${esc(r.snippet_id)}">${t('hide')}</button>`}
      <button class="btn sm" data-action="report-close" data-id="${r.id}">${t('dismiss')}</button></div>`).join('') || `<p class="muted">${t('no_reports')}</p>`}</div>`;
  } else if (tab === 'badges' && owner) {
    const [list, icons] = [await api('/admin/badges'), state.meta.badgeIcons];
    body = `<form class="panel form" data-form="badge">${heading(t('create_badge'), 'plus')}
      <div class="cols"><label>${t('name_ar')}<input name="name_ar" maxlength="30" required></label><label>${t('name_en')}<input name="name_en" maxlength="30" dir="ltr" required></label></div>
      <div class="cols"><label>${t('desc_ar')}<input name="desc_ar" maxlength="100"></label><label>${t('desc_en')}<input name="desc_en" maxlength="100" dir="ltr"></label></div>
      <fieldset><legend>${t('icon')}</legend><div class="icon-pick">${icons.map((n, i) => `<label title="${n}"><input type="radio" name="icon" value="${n}" ${i ? '' : 'checked'}>${icon(n)}</label>`).join('')}</div></fieldset>
      <div class="cols"><label>${t('color')}<input type="color" name="color" value="#6d5efc"></label><div class="row end"><button class="btn primary">${icon('plus')}${t('create_badge')}</button></div></div></form>
      <div class="table">${list.map((b) => `<div class="line">${badge(b)}<span class="grow"></span><button class="icon-btn" data-action="badge-delete" data-id="${esc(b.id)}" aria-label="${t('delete')}">${icon('trash-2')}</button></div>`).join('')}</div>`;
  } else if (tab === 'control' && owner) {
    const { settings } = await api('/admin/overview');
    const toggle = (name, label) => `<label class="switch"><input type="checkbox" name="${name}" ${settings[name] ? 'checked' : ''}><span></span>${t(label)}</label>`;
    body = `<form class="panel form" data-form="controls">${toggle('maintenance', 'maintenance')}${toggle('publishing', 'publishing')}${toggle('comments', 'comments_on')}
      <label>${t('announce_ar')}<input name="announcement_ar" maxlength="300" value="${esc(settings.announcement_ar)}"></label>
      <label>${t('announce_en')}<input name="announcement_en" maxlength="300" dir="ltr" value="${esc(settings.announcement_en)}"></label>
      <div class="row end"><button class="btn primary">${icon('check')}${t('save_changes')}</button></div></form>
      <form class="panel form" data-form="broadcast"><label>${t('broadcast')}<textarea name="message" maxlength="300" rows="2" required></textarea></label>
      <div class="row between"><a class="btn" href="/api/admin/export" download>${icon('download')}${t('export')}</a><button class="btn primary">${icon('megaphone')}${t('send')}</button></div></form>`;
  } else if (tab === 'audit' && owner) {
    const log = await api('/admin/audit');
    body = `<div class="table">${log.map((a) => `<div class="line wrap"><small class="muted">${date(a.created_at)}</small><b>${esc(a.actor)}</b><code dir="ltr">${esc(a.action)}</code><span class="grow muted">${esc(a.target)}</span></div>`).join('') || '<p class="muted">—</p>'}</div>`;
  } else return notFound();

  view.innerHTML = `<section>${heading(t(owner ? 'owner' : 'staff'), owner ? 'crown' : 'shield')}
    <div class="tabs">${tabs.map(([k, i]) => `<a href="/owner?tab=${k}" class="${tab === k ? 'active' : ''}">${icon(i)}${t(k === 'badges' ? 'custom_badges' : k)}</a>`).join('')}</div>${body}</section>`;
}

function notFound() {
  view.innerHTML = `<div class="empty">${icon('compass', 'big')}<p>${t('not_found_page')}</p><a class="btn" href="/">${t('home')}</a></div>`;
}

const routes = [
  [/^\/$/, home], [/^\/explore$/, explore], [/^\/new$/, () => editor()], [/^\/s\/([\w-]+)\/edit$/, editor], [/^\/s\/([\w-]+)$/, snippetPage],
  [/^\/u\/(\d+)$/, profilePage], [/^\/settings$/, settingsPage], [/^\/dashboard$/, dashboard], [/^\/leaderboard$/, leaderboardPage],
  [/^\/badges$/, badgesPage], [/^\/notifications$/, notificationsPage], [/^\/owner$/, ownerPage], ...more.routes, ...talk.routes,
];

async function render({ keepScroll = false } = {}) {
  chrome();
  if (!keepScroll) window.scrollTo(0, 0);
  const route = routes.find(([re]) => re.test(location.pathname));
  if (!route) return notFound();
  try {
    await route[1](...location.pathname.match(route[0]).slice(1));
  } catch (err) {
    view.innerHTML = `<div class="empty">${icon('triangle-alert', 'big')}<p>${esc(t(`e_${err.message}`))}</p><a class="btn" href="/">${t('home')}</a></div>`;
  }
}
const refresh = () => render({ keepScroll: true });

/* ---------- events ---------- */

const actions = {
  ...more.actions,
  ...talk.actions,
  login,
  theme() {
    localStorage.setItem('theme', theme() === 'light' ? 'dark' : 'light');
    applyTheme();
    chrome();
  },
  preview(el) {
    const box = $('#preview');
    if (box.firstChild) return (box.innerHTML = '');
    box.innerHTML = `<div class="preview-box">${heading(t('preview'), 'play')}<iframe src="/preview/${encodeURIComponent(el.dataset.id)}" sandbox="allow-scripts" title="${t('preview')}"></iframe></div>`;
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  },
  menu: () => $('#header .bar').classList.toggle('open'),
  async lang() {
    setLang(lang === 'ar' ? 'en' : 'ar');
    if (state.me) await attempt(() => api('/me/lang', { method: 'PUT', body: { lang } }));
    render();
  },
  async logout() {
    await api('/logout', { method: 'POST' });
    location.assign('/');
  },
  async copy(el) {
    await navigator.clipboard.writeText(view.dataset.code);
    toast(t('copied'));
    await api(`/snippets/${el.dataset.id}/copy`, { method: 'POST' });
  },
  async share() {
    await navigator.clipboard.writeText(location.href);
    toast(t('link_copied'));
  },
  async like(el) {
    if (!state.me) return login();
    const r = await api(`/snippets/${el.dataset.id}/like`, { method: 'POST' });
    el.classList.toggle('on', r.active);
    $('b', el).textContent = num(r.count);
  },
  async save(el) {
    if (!state.me) return login();
    const r = await api(`/snippets/${el.dataset.id}/save`, { method: 'POST' });
    el.classList.toggle('on', r.active);
  },
  async follow(el) {
    if (!state.me) return login();
    await api(`/users/${el.dataset.id}/follow`, { method: 'POST' });
    await refresh();
  },
  async report(el) {
    if (!state.me) return login();
    const form = await ask(t('report'), `<label>${t('report_reason')}<textarea name="reason" rows="3" minlength="3" maxlength="500" required></textarea></label>`, t('send'));
    if (!form) return;
    await api(`/snippets/${el.dataset.id}/report`, { method: 'POST', body: form });
    toast(t('report_sent'));
  },
  async delete(el) {
    if (!(await ask(t('delete'), `<p>${t('confirm_delete')}</p>`, t('delete'), true))) return;
    await api(`/snippets/${el.dataset.id}`, { method: 'DELETE' });
    toast(t('done'));
    go('/dashboard');
  },
  async 'delete-comment'(el) {
    if (!(await ask(t('delete'), `<p>${t('confirm_delete')}</p>`, t('delete'), true))) return;
    await api(`/comments/${el.dataset.id}`, { method: 'DELETE' });
    await refresh();
  },
  async flag(el) {
    await api(`/admin/snippets/${el.dataset.id}/flag`, { method: 'POST', body: { flag: el.dataset.flag, value: el.dataset.value === 'true' } });
    toast(t('done'));
    await refresh();
  },
  'add-skill': () => $('#skills').insertAdjacentHTML('beforeend', skillRow()),
  'remove-skill': (el) => el.parentElement.remove(),
  async 'user-flag'(el) {
    const { id, flag } = el.dataset;
    const value = el.dataset.value === 'true';
    let reason = '';
    if (flag === 'is_banned' && value) {
      const form = await ask(t('ban'), `<label>${t('ban_reason')}<input name="reason" maxlength="200"></label>`, t('ban'), true);
      if (!form) return;
      reason = form.reason;
    }
    await api(`/admin/users/${id}/flag`, { method: 'POST', body: { flag, value, reason } });
    toast(t('done'));
    await refresh();
  },
  async 'user-badge'(el) {
    const list = await api('/admin/badges');
    if (!list.length) return go('/owner?tab=badges');
    const owned = el.dataset.owned.split(',');
    const form = await ask(t('grant_badge'), `<select name="badge">${options(list.map((b) => [b.id, `${owned.includes(b.id) ? '− ' : '+ '}${lang === 'en' ? b.name_en : b.name_ar}`]))}</select>`);
    if (!form) return;
    await api(`/admin/users/${el.dataset.id}/badge`, { method: 'POST', body: { badge: form.badge, grant: !owned.includes(form.badge) } });
    toast(t('done'));
    await refresh();
  },
  async 'badge-delete'(el) {
    if (!(await ask(t('delete'), `<p>${t('confirm_delete')}</p>`, t('delete'), true))) return;
    await api(`/admin/badges/${el.dataset.id}`, { method: 'DELETE' });
    await refresh();
  },
  async 'report-hide'(el) {
    await api(`/admin/snippets/${el.dataset.snippet}/flag`, { method: 'POST', body: { flag: 'is_hidden', value: true } });
    await api(`/admin/reports/${el.dataset.id}/close`, { method: 'POST' });
    await refresh();
  },
  async 'report-close'(el) {
    await api(`/admin/reports/${el.dataset.id}/close`, { method: 'POST' });
    await refresh();
  },
};

const reloadMeta = async () => (state.meta = await api('/meta'));

const forms = {
  ...more.forms,
  ...talk.forms,
  filters: (form) => applyFilters(form),
  'user-search': (form) => go(`/owner?tab=users&q=${encodeURIComponent(form.q.value)}`),
  async comment(form) {
    await api(`/snippets/${form.dataset.id}/comments`, { method: 'POST', body: { body: form.body.value } });
    await refresh();
  },
  async snippet(form) {
    const body = Object.fromEntries(new FormData(form));
    if (form.dataset.fork) body.forkedFrom = form.dataset.fork;
    const id = form.dataset.id;
    const result = await api(id ? `/snippets/${id}` : '/snippets', { method: id ? 'PUT' : 'POST', body });
    await reloadMeta();
    toast(t('done'));
    go(`/s/${result.id}`);
  },
  async profile(form) {
    const data = new FormData(form);
    const body = {
      ...Object.fromEntries(data),
      roles: data.getAll('roles'),
      skills: [...form.querySelectorAll('.skill-row')].map((row) => ({ lang: $('.skill-lang', row).value, level: $('.skill-level', row).value })),
    };
    state.me = await api('/me/profile', { method: 'PUT', body });
    toast(t('profile_saved'));
    go(`/u/${state.me.id}`);
  },
  async badge(form) {
    await api('/admin/badges', { method: 'POST', body: Object.fromEntries(new FormData(form)) });
    toast(t('done'));
    await refresh();
  },
  async controls(form) {
    const body = {
      maintenance: form.maintenance.checked, publishing: form.publishing.checked, comments: form.comments.checked,
      announcement_ar: form.announcement_ar.value, announcement_en: form.announcement_en.value,
    };
    await api('/admin/settings', { method: 'PUT', body });
    await reloadMeta();
    toast(t('done'));
    await refresh();
  },
  async broadcast(form) {
    const { sent } = await api('/admin/broadcast', { method: 'POST', body: { message: form.message.value } });
    form.reset();
    toast(`${t('sent_to')} ${sent}`);
  },
};

function applyFilters(form) {
  const params = new URLSearchParams([...new FormData(form)].filter(([k, v]) => v && !(k === 'sort' && v === 'new')));
  history.replaceState({}, '', `/explore${params.size ? `?${params}` : ''}`);
  return results();
}

document.addEventListener('click', (event) => {
  const actionEl = event.target.closest('[data-action]');
  if (actionEl) return void attempt(() => actions[actionEl.dataset.action](actionEl));
  const link = event.target.closest('a[href]');
  if (!link || link.target || link.hasAttribute('download') || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const url = new URL(link.href);
  if (url.origin !== location.origin || /^\/(auth|raw|api)\//.test(url.pathname)) return;
  event.preventDefault();
  go(url.pathname + url.search);
});

document.addEventListener('submit', (event) => {
  const handler = forms[event.target.dataset.form];
  if (!handler) return;
  event.preventDefault();
  attempt(() => handler(event.target));
});

let searchTimer;
document.addEventListener('input', (event) => {
  const form = event.target.closest('[data-form="filters"]');
  if (!form) return;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => attempt(() => applyFilters(form)), 300);
});

// "/" jumps to search from anywhere.
document.addEventListener('keydown', (event) => {
  if (event.key !== '/' || event.ctrlKey || event.metaKey || event.target.closest('input, textarea, select, dialog')) return;
  event.preventDefault();
  if (location.pathname !== '/explore') {
    history.pushState({}, '', '/explore');
    render().then(() => $('.filters input')?.focus());
  } else $('.filters input')?.focus();
});

// Tab indents inside the code editor.
document.addEventListener('keydown', (event) => {
  const el = event.target;
  if (event.key !== 'Tab' || event.shiftKey || !el.matches('textarea.code')) return;
  event.preventDefault();
  el.setRangeText('  ', el.selectionStart, el.selectionEnd, 'end');
});

window.addEventListener('popstate', () => render());

async function badges() {
  const me = await api('/me');
  if (!me.user) return;
  Object.assign(state, { unread: me.unread, chats: me.chats });
  chrome();
  const tab = $('.tabs a[href="/dashboard?tab=chat"]');
  tab?.querySelector('.count')?.remove();
  if (state.chats) tab?.insertAdjacentHTML('beforeend', `<i class="count">${Math.min(state.chats, 99)}</i>`);
}

function listen() {
  let queue = Promise.resolve();
  new EventSource('/api/stream').onmessage = (message) => {
    const event = JSON.parse(message.data);
    // One at a time, so a burst of messages cannot redraw out of order.
    queue = queue.then(async () => {
      await talk.onEvent(event);
      if (event.type !== 'typing') await badges();
    }).catch(() => {});
  };
}

async function start() {
  const [me] = await Promise.all([api('/me'), reloadMeta()]);
  Object.assign(state, { me: me.user, unread: me.unread || 0, chats: me.chats || 0, staff: !!me.staff });
  const params = new URLSearchParams(location.search);
  const error = params.get('error');
  if (error) history.replaceState({}, '', location.pathname);
  await render();
  if (state.me) listen();
  if (error) toast(t(`e_${error}`), true);
}
start();
