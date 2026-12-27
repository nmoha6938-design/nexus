import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import sharp from 'sharp';
import { LANGUAGES, BADGES, UI_EMOJIS } from './catalog.js';

const require = createRequire(import.meta.url);
const root = (pkg) => path.dirname(require.resolve(`${pkg}/package.json`));
const lucideDir = path.join(root('lucide-static'), 'icons');
const deviconDir = path.join(root('devicon'), 'icons');

// Icons the website uses, served as one SVG sprite.
const WEB_ICONS = [
  ...new Set([
    ...Object.values(UI_EMOJIS).map((e) => e[0]),
    ...BADGES.map((b) => b.icon),
    'house', 'compass', 'messages-square', 'message-square', 'link', 'lock', 'flag', 'users', 'check', 'x', 'trash-2', 'plus', 'user-plus', 'shield', 'star', 'folder', 'folder-plus', 'dices', 'sun', 'moon', 'play', 'circle-question-mark', 'rss', 'circle-check-big', 'layout-dashboard', 'bell', 'log-in', 'log-out', 'pencil', 'git-fork', 'download', 'share-2',
    'menu', 'history', 'arrow-left', 'calendar', 'github', 'briefcase', 'user-plus', 'user-check', 'send', 'flame',
    'award', 'gem', 'medal', 'target', 'lightbulb', 'coffee', 'bug', 'cpu', 'database', 'palette', 'gamepad-2', 'bot',
    'smartphone', 'cloud', 'key-round', 'file-code', 'trending-up', 'activity', 'scroll-text', 'sliders-horizontal',
  ]),
].filter((name) => existsSync(path.join(lucideDir, `${name}.svg`)));

export const BADGE_ICONS = [
  'award', 'gem', 'medal', 'target', 'lightbulb', 'coffee', 'bug', 'cpu', 'database', 'palette', 'gamepad-2', 'bot',
  'smartphone', 'cloud', 'key-round', 'flame', 'crown', 'shield', 'star', 'heart', 'rocket', 'trophy', 'sparkles', 'zap',
].filter((name) => WEB_ICONS.includes(name));

const lucideInner = (name) =>
  readFileSync(path.join(lucideDir, `${name}.svg`), 'utf8')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^[\s\S]*?<svg[^>]*>/, '')
    .replace(/<\/svg>\s*$/, '');

export const sprite = `<svg xmlns="http://www.w3.org/2000/svg">${WEB_ICONS.map(
  (name) => `<symbol id="${name}" viewBox="0 0 24 24">${lucideInner(name)}</symbol>`,
).join('')}</svg>`;

export function languageIconPath(id) {
  const folder = LANGUAGES[id]?.[1];
  if (!folder) return null;
  for (const variant of ['original', 'plain', 'original-wordmark', 'plain-wordmark']) {
    const file = path.join(deviconDir, folder, `${folder}-${variant}.svg`);
    if (existsSync(file)) return file;
  }
  return null;
}

const shade = (hex, f) =>
  '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * f).toString(16).padStart(2, '0')).join('');

function tileSvg(icon, color) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="${shade(color, 0.55)}"/></linearGradient></defs>
<rect x="4" y="4" width="120" height="120" rx="34" fill="url(#g)"/>
<g transform="translate(26 26) scale(3.17)" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${lucideInner(icon)}</g></svg>`;
}

const png = (svg) => sharp(Buffer.from(svg)).resize(128, 128).png().toBuffer();

/** Every custom emoji the bot uploads: [{ name, render() -> png Buffer }] */
export function emojiSet() {
  const set = [];
  for (const [key, [icon, color]] of Object.entries(UI_EMOJIS)) {
    set.push({ name: `nx_${key}`, render: () => png(tileSvg(icon, color)) });
  }
  for (const badge of BADGES) {
    set.push({ name: `nx_b_${badge.id}`, render: () => png(tileSvg(badge.icon, badge.color)) });
  }
  for (const id of Object.keys(LANGUAGES)) {
    const file = languageIconPath(id);
    if (!file) continue;
    set.push({
      name: `nx_l_${id}`,
      render: async () => {
        const logo = await sharp(file, { density: 600 })
          .resize(96, 96, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
          .png()
          .toBuffer();
        // Light tile keeps dark logos readable on Discord's dark theme.
        const tile = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><rect x="4" y="4" width="120" height="120" rx="34" fill="#f4f5fb"/></svg>');
        return sharp(tile).composite([{ input: logo, left: 16, top: 16 }]).png().toBuffer();
      },
    });
  }
  return set;
}
