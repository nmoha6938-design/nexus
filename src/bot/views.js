import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ContainerBuilder, MessageFlags, SectionBuilder,
  SeparatorBuilder, StringSelectMenuBuilder, TextDisplayBuilder, ThumbnailBuilder,
} from 'discord.js';
import { config } from '../config.js';
import { LANGUAGES } from '../catalog.js';
import { e, eid } from './emojis.js';

const ACCENT = 0x6d5efc;
export const DANGER = 0xef4444;
export const SUCCESS = 0x22c55e;
export const GOLD = 0xf5b301;

/** Stop member-written text from breaking the layout or pinging anyone. */
export const safe = (value, max = 200) =>
  String(value ?? '').slice(0, max).replace(/[\\`*_~|<>\[\]#]/g, '\\$&').replace(/@/g, '@\u200b');

export const site = (path = '') => `${config.publicUrl}${path}`;

export const linkButton = (label, url, emoji) => {
  const button = new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(label).setURL(url);
  if (eid(emoji)) button.setEmoji(eid(emoji));
  return button;
};

export const button = (id, label, emoji, style = ButtonStyle.Secondary) => {
  const b = new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
  if (eid(emoji)) b.setEmoji(eid(emoji));
  return b;
};

/** One line per stat: icon, label, value. */
export const stat = (icon, label, value) => `${e(icon)} ${label}: **${value}**`.trim();

/** A Components V2 card. `sections` are separated by dividers. */
export function card({ color = ACCENT, title, subtitle, thumbnail, sections = [], rows = [] }) {
  const container = new ContainerBuilder().setAccentColor(color);
  const head = new TextDisplayBuilder().setContent(`## ${title}${subtitle ? `\n${subtitle}` : ''}`);
  if (thumbnail) {
    container.addSectionComponents(new SectionBuilder().addTextDisplayComponents(head).setThumbnailAccessory(new ThumbnailBuilder().setURL(thumbnail)));
  } else {
    container.addTextDisplayComponents(head);
  }
  for (const text of sections.filter(Boolean)) {
    container.addSeparatorComponents(new SeparatorBuilder());
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(text.slice(0, 3200)));
  }
  if (rows.length) {
    container.addSeparatorComponents(new SeparatorBuilder());
    for (const row of rows) container.addActionRowComponents(new ActionRowBuilder().addComponents(row));
  }
  return { components: [container], flags: MessageFlags.IsComponentsV2, allowedMentions: { parse: [] } };
}

export const ephemeral = (message) => ({ ...message, flags: message.flags | MessageFlags.Ephemeral });

export const errorCard = (t, code) =>
  card({ color: DANGER, title: `${e('warn')} ${t('error_title')}`, subtitle: t(code) });

export const notice = (title, body, color = SUCCESS, icon = 'check') =>
  card({ color, title: `${e(icon)} ${title}`, subtitle: body });

export const langLabel = (id) => `${e(`l_${id}`)} ${LANGUAGES[id]?.[0] || id}`.trim();

export function snippetList(t, title, items, icon) {
  if (!items.length) return card({ title: `${e(icon)} ${title}`, subtitle: t('no_results') });
  const lines = items.map(
    (s) => `${e(`l_${s.language}`)} **[${safe(s.title, 60)}](${site(`/s/${s.id}`)})**\n-# ${t('by')} ${safe(s.display_name, 30)} · ${e('heart')} ${s.likes} · ${e('eye')} ${s.views} · \`${s.id}\``,
  );
  const menu = new StringSelectMenuBuilder()
    .setCustomId('snippet:pick')
    .setPlaceholder(t('select_snippet'))
    .addOptions(
      items.map((s) => ({
        label: s.title.slice(0, 90),
        value: s.id,
        description: `${LANGUAGES[s.language]?.[0]} · ${s.display_name}`.slice(0, 90),
        ...(eid(`l_${s.language}`) && { emoji: eid(`l_${s.language}`) }),
      })),
    );
  return card({ title: `${e(icon)} ${title}`, sections: [lines.join('\n')], rows: [[menu]] });
}

export function snippetCard(t, s) {
  const limit = 1800;
  // A zero-width space keeps fences inside the code from closing the block.
  const code = s.code.slice(0, limit).replaceAll('```', '`\u200b``');
  const fence = LANGUAGES[s.language]?.[3] || '';
  return card({
    color: s.is_featured ? GOLD : ACCENT,
    title: `${e(`l_${s.language}`)} ${safe(s.title, 100)}`,
    subtitle: `${t('by')} **${safe(s.display_name, 30)}**${s.description ? `\n${safe(s.description, 300)}` : ''}`,
    sections: [
      `\`\`\`${fence}\n${code}\n\`\`\`${s.code.length > limit ? `\n-# ${t('truncated')}` : ''}`,
      `${e('heart')} ${s.likes}   ${e('eye')} ${s.views}   ${e('copy')} ${s.copies}   ${e('message')} ${s.comments}   \`${s.id}\``,
    ],
    rows: [[linkButton(t('open_snippet'), site(`/s/${s.id}`), 'link')]],
  });
}
