import { emojiSet } from '../icons.js';

const emojis = new Map();

/** Upload any missing custom emoji to the application, then remember their IDs. */
export async function syncEmojis(client) {
  const manager = client.application.emojis;
  const existing = await manager.fetch();
  for (const e of existing.values()) emojis.set(e.name, e);
  let added = 0;
  for (const { name, render } of emojiSet()) {
    if (emojis.has(name)) continue;
    try {
      const created = await manager.create({ name, attachment: await render() });
      emojis.set(name, created);
      added++;
    } catch (err) {
      console.error(`Emoji ${name}:`, err.message);
    }
  }
  console.log(`Emojis ready: ${[...emojis.keys()].filter((n) => n.startsWith('nx_')).length} (${added} uploaded)`);
}

/** Markup for inline use; empty string until uploaded. */
export const e = (key) => {
  const emoji = emojis.get(`nx_${key}`);
  return emoji ? `<:${emoji.name}:${emoji.id}>` : '';
};

/** Object form for buttons and select options. */
export const eid = (key) => {
  const emoji = emojis.get(`nx_${key}`);
  return emoji ? { id: emoji.id, name: emoji.name } : undefined;
};
