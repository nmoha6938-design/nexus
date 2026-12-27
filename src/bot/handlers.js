import {
  ButtonStyle, LabelBuilder, ModalBuilder, PermissionFlagsBits, StringSelectMenuBuilder, TextInputBuilder, TextInputStyle, time,
} from 'discord.js';
import { config } from '../config.js';
import { BADGES, DEV_ROLES, LANGUAGES, LEVELS, STATUSES } from '../catalog.js';
import { BADGE_ICONS } from '../icons.js';
import * as S from '../services.js';
import * as C from '../community.js';
import * as T from '../tickets.js';
import { translator } from './strings.js';
import { e } from './emojis.js';
import {
  GOLD, button, card, ephemeral, errorCard, linkButton, notice, safe, site, snippetCard, snippetList, stat,
} from './views.js';

const pick = (pair, lang) => pair[lang === 'en' ? 1 : 0];

/** Every interaction is already authenticated by Discord, so it can create the account. */
const account = (user) =>
  S.upsertUser({ id: user.id, username: user.username, global_name: user.globalName, avatar: user.avatar });

const badgeLine = (badges, lang) =>
  badges.map((b) => `${e(b.custom ? 'sparkles' : `b_${b.id}`)} ${safe(lang === 'en' ? b.name_en : b.name_ar, 30)}`).join('  ·  ');

/* ---------- member commands ---------- */

async function botInfo(i, t) {
  const stats = await S.siteStats();
  const { client } = i;
  const since = Math.floor((Date.now() - client.uptime) / 1000);
  return card({
    title: `${e('logo')} ${safe(client.user.username)}`,
    subtitle: t('about'),
    thumbnail: client.user.displayAvatarURL({ size: 256 }),
    sections: [
      [
        stat('users', t('members'), stats.users), stat('code', t('snippets'), stats.snippets),
        stat('eye', t('views'), stats.views), stat('copy', t('copies'), stats.copies),
      ].join('\n'),
      [
        stat('server', t('servers'), client.guilds.cache.size),
        stat('bolt', t('ping'), `${Math.max(0, Math.round(client.ws.ping))} ms`),
        stat('clock', t('uptime'), time(since, 'R')),
      ].join('\n'),
    ],
    rows: [[
      linkButton(t('open_site'), site('/'), 'globe'),
      linkButton(t('invite'), `https://discord.com/oauth2/authorize?client_id=${config.clientId}&scope=bot+applications.commands&permissions=274877925376`, 'plus'),
    ]],
  });
}

async function userInfo(i, t, lang) {
  const user = i.options.getUser('user') || i.user;
  const member = i.options.getUser('user') ? i.options.getMember('user') : i.member;
  const record = await S.getUser(user.id);
  const lines = [
    stat('user', t('id'), `\`${user.id}\``),
    stat('info', t('type'), user.bot ? t('bot') : t('human')),
    stat('clock', t('account_created'), time(Math.floor(user.createdTimestamp / 1000), 'D')),
  ];
  if (member?.joinedTimestamp) {
    lines.push(stat('server', t('joined_server'), time(Math.floor(member.joinedTimestamp / 1000), 'D')));
    const roles = member.roles.cache.filter((r) => r.id !== i.guildId).sort((a, b) => b.position - a.position);
    if (roles.size) lines.push(stat('shield', t('roles'), roles.first(8).map((r) => `<@&${r.id}>`).join(' ')));
  }
  let nexus = `${e('info')} ${t('no_account')}`;
  if (record) {
    const stats = await S.userStats(record.id);
    nexus = [
      stat('logo', t('member_no'), record.number),
      stat('code', t('snippets'), stats.snippets),
      badgeLine(await S.userBadges(record, stats), lang),
    ].filter(Boolean).join('\n');
  }
  return card({
    title: safe(user.globalName || user.username),
    subtitle: `@${safe(user.username)}`,
    thumbnail: user.displayAvatarURL({ size: 256 }),
    sections: [lines.join('\n'), nexus],
    rows: record ? [[linkButton(t('open_profile'), site(`/u/${user.id}`), 'user')]] : [],
  });
}

async function profile(i, t, lang, me) {
  const user = i.options.getUser('user') || i.user;
  const record = user.id === me.id ? me : await S.getUser(user.id);
  if (!record) throw new S.AppError('user_unknown');
  const stats = await S.userStats(record.id);
  const badges = await S.userBadges(record, stats);
  const tags = [
    record.status && pick(STATUSES[record.status], lang),
    ...record.roles.map((r) => pick(DEV_ROLES[r], lang)),
  ].filter(Boolean);
  const skills = record.skills.map((s) => `${e(`l_${s.lang}`)} ${LANGUAGES[s.lang][0]} · ${pick(LEVELS[s.level], lang)}`);
  return card({
    color: parseInt(record.accent.slice(1), 16),
    title: `${safe(record.display_name)} ${record.is_verified ? e('b_verified') : ''}`,
    subtitle: `@${safe(record.username)}\n${record.bio ? safe(record.bio, 300) : t('no_bio')}${tags.length ? `\n-# ${tags.join(' · ')}` : ''}`,
    thumbnail: S.avatarUrl(record),
    sections: [
      [
        stat('code', t('snippets'), stats.snippets), stat('heart', t('likes'), stats.likes),
        stat('eye', t('views'), stats.views), stat('users', t('followers'), stats.followers),
        record.experience ? stat('clock', t('experience'), record.experience) : null,
      ].filter(Boolean).join('\n'),
      skills.length ? `### ${t('skills')}\n${skills.join('\n')}` : null,
      `### ${t('badges')}\n${badges.length ? badgeLine(badges, lang) : t('no_badges')}`,
    ],
    rows: [[linkButton(t('open_profile'), site(`/u/${record.id}`), 'link')]],
  });
}

async function badgesCommand(i, t, lang) {
  const automatic = BADGES.map((b) => `${e(`b_${b.id}`)} **${pick([b.ar[0], b.en[0]], lang)}** — ${pick([b.ar[1], b.en[1]], lang)}`);
  const custom = (await S.listBadges()).map(
    (b) => `${e('sparkles')} **${safe(lang === 'en' ? b.name_en : b.name_ar)}** — ${safe(lang === 'en' ? b.desc_en : b.desc_ar)}`,
  );
  return card({ title: `${e('trophy')} ${t('badges')}`, sections: [automatic.join('\n'), custom.slice(0, 15).join('\n')] });
}

async function dashboard(i, t, lang, me) {
  const stats = await S.userStats(me.id);
  const recent = (await S.listSnippets({ author: me.id, limit: 5 }, me)).items;
  const rows = [
    linkButton(t('open_dashboard'), site('/dashboard'), 'chart'),
    button('publish:open', t('publish_cta'), 'plus', ButtonStyle.Primary),
  ];
  // The reply is ephemeral, so only the owner ever sees this button.
  if (S.isOwner(me)) rows.push(button('owner:panel', t('owner_title'), 'crown', ButtonStyle.Success));
  return ephemeral(card({
    title: `${e('chart')} ${t('dashboard_title')}`,
    subtitle: `**${safe(me.display_name)}** · ${t('member_no')} ${me.number}`,
    thumbnail: S.avatarUrl(me),
    sections: [
      [
        stat('code', t('snippets'), stats.snippets), stat('heart', t('likes'), stats.likes), stat('eye', t('views'), stats.views),
        stat('copy', t('copies'), stats.copies), stat('users', t('followers'), stats.followers), stat('message', t('comments'), stats.comments),
      ].join('\n'),
      `### ${t('recent')}\n${recent.length
        ? recent.map((s) => `${e(`l_${s.language}`)} [${safe(s.title, 50)}](${site(`/s/${s.id}`)}) · ${e('eye')} ${s.views} · \`${s.id}\``).join('\n')
        : t('none_yet')}`,
    ],
    rows: [rows],
  }));
}

async function publishModal(i, t, lang, me) {
  await S.assertWritable(me, 'publishing');
  const input = (id, style, max, required = true) =>
    new TextInputBuilder().setCustomId(id).setStyle(style).setMaxLength(max).setRequired(required);
  const label = (text, component) => {
    const l = new LabelBuilder().setLabel(text);
    return component instanceof TextInputBuilder ? l.setTextInputComponent(component) : l.setStringSelectMenuComponent(component);
  };
  const languages = new StringSelectMenuBuilder().setCustomId('language')
    .addOptions(Object.entries(LANGUAGES).slice(0, 25).map(([value, [name]]) => ({ label: name, value })));
  return new ModalBuilder()
    .setCustomId('publish:submit')
    .setTitle(t('modal_publish'))
    .addLabelComponents(
      label(t('f_title'), input('title', TextInputStyle.Short, 120)),
      label(t('f_language'), languages),
      label(t('f_code'), input('code', TextInputStyle.Paragraph, 4000)),
      label(t('f_desc'), input('description', TextInputStyle.Paragraph, 600, false)),
      label(t('f_tags'), input('tags', TextInputStyle.Short, 150, false)),
    );
}

async function publishSubmit(i, t, lang, me) {
  const f = i.fields;
  const { id } = await S.createSnippet(me, {
    title: f.getTextInputValue('title'),
    language: f.getStringSelectValues('language')[0],
    code: f.getTextInputValue('code'),
    description: f.getTextInputValue('description'),
    tags: f.getTextInputValue('tags'),
  });
  return ephemeral(card({
    color: 0x22c55e,
    title: `${e('check')} ${t('published')}`,
    subtitle: `${t('published_body')} \`${id}\``,
    rows: [[linkButton(t('open_snippet'), site(`/s/${id}`), 'link')]],
  }));
}

async function helpCommand(i, t) {
  const rows = [
    ['info', '/bot info', 'help_bot'], ['user', '/user info', 'help_user'], ['star', '/profile', 'help_profile'],
    ['chart', '/dashboard', 'help_dashboard'], ['plus', '/publish', 'help_publish'], ['search', '/search', 'help_search'],
    ['code', '/snippet', 'help_snippet'], ['clock', '/latest', 'help_latest'], ['trophy', '/top', 'help_top'],
    ['sparkles', '/badges', 'help_badges'], ['globe', '/language', 'help_language'],
    ['dice', '/random', 'help_random'], ['level', '/rank', 'help_rank'], ['target', '/challenge', 'help_challenge'],
    ['help', '/request', 'help_request'], ['book', '/requests', 'help_requests'], ['rss', '/feed', 'help_feed'], ['help', '/ticket', 'help_ticket'],
  ];
  if (i.user.id === config.ownerId) rows.push(['crown', '/owner', 'help_owner']);
  return ephemeral(card({
    title: `${e('book')} ${t('help_title')}`,
    sections: [rows.map(([icon, name, key]) => `${e(icon)} \`${name}\`  ${t(key)}`).join('\n')],
    rows: [[linkButton(t('open_site'), site('/'), 'globe')]],
  }));
}

/* ---------- community ---------- */

async function rank(i, t, lang, me) {
  const user = i.options.getUser('user') || i.user;
  const record = user.id === me.id ? me : await S.getUser(user.id);
  if (!record) throw new S.AppError('user_unknown');
  const l = S.level(await S.userStats(record.id));
  const filled = Math.round(((l.xp - l.floor) / (l.next - l.floor)) * 12);
  return card({
    title: `${e('level')} ${safe(record.display_name)}`,
    thumbnail: S.avatarUrl(record),
    sections: [
      [stat('trophy', t('level'), l.level), stat('bolt', t('xp'), l.xp)].join('\n'),
      `\`${'▰'.repeat(filled)}${'▱'.repeat(12 - filled)}\`  ${l.next - l.xp} ${t('to_next')}`,
    ],
  });
}

async function challengeCard(t) {
  const current = (await C.listChallenges()).find((c) => c.active);
  if (!current) return card({ title: `${e('target')} ${t('challenge')}`, subtitle: t('no_challenge') });
  const { list } = await C.getChallenge(current.id);
  return card({
    color: GOLD,
    title: `${e('target')} ${safe(current.title, 100)}`,
    subtitle: safe(current.description, 900),
    sections: [
      [
        current.language ? stat('code', t('language_word'), LANGUAGES[current.language][0]) : null,
        stat('clock', t('ends'), time(Math.floor(current.ends_at / 1000), 'R')),
        stat('users', t('entries'), list.length),
      ].filter(Boolean).join('\n'),
      list.slice(0, 5).map((x, n) => `**${n + 1}.** [${safe(x.title, 50)}](${site(`/s/${x.snippet_id}`)}) — ${safe(x.display_name, 30)} · ${e('heart')} ${x.likes}`).join('\n'),
    ],
    rows: [[linkButton(t('join_challenge'), site('/challenges'), 'target')]],
  });
}

async function requestsCard(t) {
  const open = (await C.listRequests('open')).slice(0, 8);
  return card({
    title: `${e('help')} ${t('requests')}`,
    subtitle: open.length
      ? open.map((r) => `${e(`l_${r.language}`)} [${safe(r.title, 60)}](${site(`/r/${r.id}`)})\n-# ${safe(r.display_name, 30)} · ${r.answers} ${t('answers')}`).join('\n')
      : t('no_requests'),
    rows: [[linkButton(t('open_site'), site('/requests'), 'link')]],
  });
}

async function feedCommand(i, t, lang) {
  if (!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) throw new S.AppError('feed_admin', 403);
  if (i.options.getSubcommand() === 'off') {
    await C.removeFeed(i.guildId);
    return ephemeral(notice('Nexus', t('feed_off'), undefined, 'rss'));
  }
  const channel = i.options.getChannel('channel');
  const mine = channel.permissionsFor?.(i.client.user);
  if (mine && !mine.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages])) throw new S.AppError('feed_perms', 403);
  await C.setFeed(i.guildId, channel.id, i.options.getString('language'), lang);
  return ephemeral(notice('Nexus', `${t('feed_on')} <#${channel.id}>`, undefined, 'rss'));
}

function requestModal(t) {
  const input = (id, style, max) => new TextInputBuilder().setCustomId(id).setStyle(style).setMaxLength(max).setRequired(true);
  const languages = new StringSelectMenuBuilder().setCustomId('language')
    .addOptions(Object.entries(LANGUAGES).slice(0, 25).map(([value, [name]]) => ({ label: name, value })));
  return new ModalBuilder()
    .setCustomId('request:submit')
    .setTitle(t('modal_request'))
    .addLabelComponents(
      new LabelBuilder().setLabel(t('f_title')).setTextInputComponent(input('title', TextInputStyle.Short, 120)),
      new LabelBuilder().setLabel(t('f_language')).setStringSelectMenuComponent(languages),
      new LabelBuilder().setLabel(t('f_details')).setTextInputComponent(input('body', TextInputStyle.Paragraph, 1500)),
    );
}

async function requestSubmit(i, t, me) {
  const f = i.fields;
  const { id } = await C.createRequest(me, {
    title: f.getTextInputValue('title'),
    language: f.getStringSelectValues('language')[0],
    body: f.getTextInputValue('body'),
  });
  return ephemeral(card({
    color: 0x22c55e,
    title: `${e('check')} ${t('request_sent')}`,
    rows: [[linkButton(t('open_request'), site(`/r/${id}`), 'link')]],
  }));
}

function ticketModal(t) {
  const input = (id, style, max) => new TextInputBuilder().setCustomId(id).setStyle(style).setMaxLength(max).setRequired(true);
  const categories = new StringSelectMenuBuilder().setCustomId('category')
    .addOptions(T.CATEGORIES.map((value) => ({ label: t(`cat_${value}`), value })));
  return new ModalBuilder()
    .setCustomId('ticket:submit')
    .setTitle(t('modal_ticket'))
    .addLabelComponents(
      new LabelBuilder().setLabel(t('f_subject')).setTextInputComponent(input('subject', TextInputStyle.Short, 100)),
      new LabelBuilder().setLabel(t('f_category')).setStringSelectMenuComponent(categories),
      new LabelBuilder().setLabel(t('f_details')).setTextInputComponent(input('body', TextInputStyle.Paragraph, 3000)),
    );
}

async function ticketSubmit(i, t, me) {
  const f = i.fields;
  const { id } = await T.create(me, {
    subject: f.getTextInputValue('subject'),
    category: f.getStringSelectValues('category')[0],
    body: f.getTextInputValue('body'),
  });
  return ephemeral(card({
    color: 0x22c55e,
    title: `${e('check')} ${t('ticket_sent')} #${id}`,
    rows: [[linkButton(t('open_site'), site(`/dashboard?tab=tickets&t=${id}`), 'link')]],
  }));
}

/* ---------- owner and staff ---------- */

async function ownerPanel(t, me) {
  const { totals, settings } = await S.overview(me);
  return ephemeral(card({
    color: GOLD,
    title: `${e('crown')} ${t('owner_title')}`,
    subtitle: t('owner_private'),
    sections: [
      [
        stat('users', t('members'), totals.users), stat('plus', t('week_users'), totals.users_week),
        stat('code', t('snippets'), totals.snippets), stat('bolt', t('week_snippets'), totals.snippets_week),
        stat('flag', t('open_reports'), totals.open_reports), stat('ban', t('banned_count'), totals.banned),
        stat('lock', t('hidden_count'), totals.hidden),
      ].join('\n'),
      [
        stat('wrench', t('state_maintenance'), t(settings.maintenance ? 'on' : 'off')),
        stat('book', t('state_publishing'), t(settings.publishing ? 'on' : 'off')),
      ].join('\n'),
    ],
    rows: [
      [
        button('owner:panel', t('refresh'), 'refresh'),
        button('owner:reports', t('reports'), 'flag', ButtonStyle.Primary),
        button('owner:audit', t('audit'), 'clock'),
        linkButton(t('open_site'), site('/owner'), 'link'),
      ],
      [
        button('owner:maintenance', t(settings.maintenance ? 'maintenance_off' : 'maintenance_on'), 'wrench', settings.maintenance ? ButtonStyle.Success : ButtonStyle.Danger),
        button('owner:publishing', t(settings.publishing ? 'publishing_off' : 'publishing_on'), 'book', settings.publishing ? ButtonStyle.Danger : ButtonStyle.Success),
      ],
    ],
  }));
}

async function reportsView(t, me) {
  const reports = (await S.listReports(me)).slice(0, 4);
  if (!reports.length) return ephemeral(notice(t('reports'), t('no_reports')));
  return ephemeral(card({
    color: 0xf97316,
    title: `${e('flag')} ${t('reports')}`,
    sections: reports.map((r, n) =>
      `**${n + 1}. [${safe(r.title, 60)}](${site(`/s/${r.snippet_id}`)})**\n${t('reporter')}: ${safe(r.reporter, 30)}\n${t('reason')}: ${safe(r.reason, 250)}`),
    rows: reports.map((r, n) => [
      button(`report:hide:${r.id}:${r.snippet_id}`, `${n + 1}. ${t('hide')}`, 'lock', ButtonStyle.Danger),
      button(`report:close:${r.id}`, `${n + 1}. ${t('dismiss')}`, 'check'),
    ]),
  }));
}

async function ownerCommand(i, t, lang, me) {
  if (!S.isOwner(me)) throw new S.AppError('forbidden', 403);
  const sub = i.options.getSubcommand();
  if (sub === 'panel') return ownerPanel(t, me);

  const user = i.options.getUser('user');
  const value = i.options.getBoolean('value') ?? true;
  const done = (title, body) => ephemeral(notice(title, body));
  if (user && !user.bot) await account(user); // lets the owner act on members who have not signed in

  const flags = {
    ban: ['is_banned', true, 'user_banned'],
    unban: ['is_banned', false, 'user_unbanned'],
    verify: ['is_verified', value, value ? 'user_verified' : 'user_unverified'],
    moderator: ['is_moderator', value, value ? 'mod_added' : 'mod_removed'],
  };
  if (flags[sub]) {
    const [flag, state, key] = flags[sub];
    await S.setUserFlag(me, user.id, flag, state, i.options.getString('reason') || '');
    return done(t('done'), `${t(key)}: **${safe(user.username)}**`);
  }

  const id = i.options.getString('id');
  if (sub === 'feature' || sub === 'hide') {
    await S.moderateSnippet(me, id, sub === 'feature' ? 'is_featured' : 'is_hidden', value);
    const key = sub === 'feature' ? (value ? 'featured' : 'unfeatured') : value ? 'hidden' : 'unhidden';
    return done(t('done'), `${t(key)}: \`${safe(id, 20)}\``);
  }
  if (sub === 'delete') {
    await S.deleteSnippet(me, id);
    return done(t('done'), `${t('deleted')}: \`${safe(id, 20)}\``);
  }
  if (sub === 'challenge') {
    const title = i.options.getString('title');
    await C.createChallenge(me, {
      title,
      description: i.options.getString('description'),
      days: i.options.getInteger('days'),
      language: i.options.getString('language'),
    });
    return done(t('challenge_started'), safe(title));
  }
  if (sub === 'announce') {
    const { sent } = await S.broadcast(me, i.options.getString('message'));
    return done(t('done'), `${t('announced')} ${sent}`);
  }
  if (sub === 'badge-create') {
    await S.createBadge(me, {
      name_ar: i.options.getString('name_ar'),
      name_en: i.options.getString('name_en'),
      icon: i.options.getString('icon'),
      color: i.options.getString('color') || '#6d5efc',
    });
    return done(t('badge_created'), safe(lang === 'en' ? i.options.getString('name_en') : i.options.getString('name_ar')));
  }
  const { badge } = await S.setBadge(me, user.id, i.options.getString('badge'), sub === 'badge-give');
  return done(t(sub === 'badge-give' ? 'badge_granted' : 'badge_revoked'), `**${safe(lang === 'en' ? badge.name_en : badge.name_ar)}** · ${safe(user.username)}`);
}

async function ownerButton(i, t, me) {
  const [scope, action, reportId, snippetId] = i.customId.split(':');
  if (scope === 'report') {
    if (!S.isStaff(me)) throw new S.AppError('forbidden', 403);
    if (action === 'hide') await S.moderateSnippet(me, snippetId, 'is_hidden', true);
    await S.closeReport(me, Number(reportId));
    return reportsView(t, me);
  }
  if (!S.isOwner(me)) throw new S.AppError('forbidden', 403);
  if (action === 'reports') return reportsView(t, me);
  if (action === 'audit') {
    const log = (await S.auditLog(me)).slice(0, 15);
    return ephemeral(card({
      color: GOLD,
      title: `${e('clock')} ${t('audit')}`,
      sections: [log.length
        ? log.map((a) => `${time(Math.floor(a.created_at / 1000), 'R')} · \`${a.action}\` · ${safe(a.target, 80)}`).join('\n')
        : t('no_audit')],
    }));
  }
  if (action === 'maintenance' || action === 'publishing') {
    const settings = await S.getSettings();
    await S.setSettings(me, { [action]: !settings[action] });
  }
  return ownerPanel(t, me);
}

/* ---------- router ---------- */

const slash = {
  bot: botInfo,
  user: userInfo,
  profile,
  badges: badgesCommand,
  dashboard,
  help: helpCommand,
  search: async (i, t) => snippetList(t, t('results'), (await S.listSnippets({ q: i.options.getString('query'), lang: i.options.getString('language'), limit: 8 })).items, 'search'),
  snippet: async (i, t, lang, me) => snippetCard(t, await S.getSnippet(i.options.getString('id').trim(), me)),
  latest: async (i, t) => snippetList(t, t('latest'), (await S.listSnippets({ limit: 8 })).items, 'clock'),
  top: async (i, t) => {
    const rows = await S.leaderboard(10);
    const lines = rows.map((r, n) => `**${n + 1}.** ${n === 0 ? e('crown') : n < 3 ? e('trophy') : e('user')} [${safe(r.display_name, 30)}](${site(`/u/${r.id}`)}) — ${r.score} ${t('points')} · ${e('code')} ${r.snippets} · ${e('heart')} ${r.likes}`);
    return card({ color: GOLD, title: `${e('trophy')} ${t('top')}`, subtitle: rows.length ? lines.join('\n') : t('no_results') });
  },
  language: async (i, t, lang, me) => {
    const next = i.options.getString('language');
    await S.setUserLang(me.id, next);
    return ephemeral(notice('Nexus', translator(next)('language_set')));
  },
  owner: ownerCommand,
  random: async (i, t, lang, me) => snippetCard(t, await S.getSnippet((await C.randomSnippet(i.options.getString('language'))).id, me)),
  rank,
  challenge: (i, t) => challengeCard(t),
  requests: (i, t) => requestsCard(t),
  feed: feedCommand,
};

async function autocomplete(i) {
  if (i.user.id !== config.ownerId) return i.respond([]);
  const focused = i.options.getFocused(true);
  const needle = focused.value.toLowerCase();
  const all = focused.name === 'icon'
    ? BADGE_ICONS.map((name) => ({ name, value: name }))
    : (await S.listBadges()).map((b) => ({ name: `${b.name_ar} · ${b.name_en}`, value: b.id }));
  return i.respond(all.filter((c) => c.name.toLowerCase().includes(needle)).slice(0, 25));
}

export async function handleInteraction(i) {
  if (i.isAutocomplete()) return autocomplete(i);
  if (!i.isRepliable()) return;
  let t = translator('ar');
  try {
    const me = await account(i.user);
    t = translator(me.lang);
    const lang = me.lang;

    if (i.isChatInputCommand()) {
      // A modal must be the first response, so it can't be deferred.
      if (i.commandName === 'publish') return await i.showModal(await publishModal(i, t, lang, me));
      if (i.commandName === 'request') {
        await S.assertWritable(me, 'publishing');
        return await i.showModal(requestModal(t));
      }
      if (i.commandName === 'ticket') return await i.showModal(ticketModal(t));
      const settings = await S.getSettings();
      if (settings.maintenance && !S.isStaff(me)) throw new S.AppError('maintenance', 503);
      const privately = ['dashboard', 'help', 'language', 'owner', 'feed'].includes(i.commandName);
      await i.deferReply(privately ? { flags: 'Ephemeral' } : {});
      const reply = await slash[i.commandName](i, t, lang, me);
      return await i.editReply(reply);
    }
    if (i.isButton() && i.customId === 'publish:open') return await i.showModal(await publishModal(i, t, lang, me));
    if (i.isButton()) return await i.reply(await ownerButton(i, t, me));
    if (i.isStringSelectMenu() && i.customId === 'snippet:pick') {
      return await i.reply(ephemeral(snippetCard(t, await S.getSnippet(i.values[0], me))));
    }
    if (i.isModalSubmit() && i.customId === 'ticket:submit') return await i.reply(await ticketSubmit(i, t, me));
    if (i.isModalSubmit() && i.customId === 'request:submit') return await i.reply(await requestSubmit(i, t, me));
    if (i.isModalSubmit() && i.customId === 'publish:submit') return await i.reply(await publishSubmit(i, t, lang, me));
  } catch (err) {
    if (!(err instanceof S.AppError)) console.error('Interaction:', err);
    const message = errorCard(t, err instanceof S.AppError ? err.code : 'server');
    const respond = i.deferred ? i.editReply(message) : i.replied ? i.followUp(ephemeral(message)) : i.reply(ephemeral(message));
    await respond.catch((e2) => console.error('Reply failed:', e2.message));
  }
}
