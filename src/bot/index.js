import { ActivityType, Client, Events, GatewayIntentBits } from 'discord.js';
import { config } from '../config.js';
import { commands } from './commands.js';
import { handleInteraction } from './handlers.js';
import { syncEmojis } from './emojis.js';
import { events, getSnippet } from '../services.js';
import { feedsFor } from '../community.js';
import { snippetCard } from './views.js';
import { translator } from './strings.js';

let client = null;

export const botStatus = () => (client?.isReady() ? 'online' : config.botEnabled ? 'connecting' : 'disabled');

async function postToFeeds(id) {
  if (!client?.isReady()) return;
  const snippet = await getSnippet(id, null);
  for (const feed of await feedsFor(snippet.language)) {
    try {
      const channel = await client.channels.fetch(feed.channel_id);
      const t = translator(feed.lang);
      const message = snippetCard(t, snippet);
      await channel.send(message);
    } catch (err) {
      console.error(`Feed ${feed.guild_id}:`, err.message);
    }
  }
}

export async function startBot() {
  if (!config.botEnabled) return console.log('Bot disabled (set BOT_ENABLED=true to run it).');
  if (!config.token) return console.log('Bot not started: DISCORD_TOKEN is missing.');
  client = new Client({ intents: [GatewayIntentBits.Guilds] });
  client.once(Events.ClientReady, async (ready) => {
    console.log(`Bot online as ${ready.user.tag}`);
    ready.user.setActivity('Nexus Code Library', { type: ActivityType.Watching });
    try {
      // A bulk overwrite: whatever commands the application had before are removed.
      const registered = await ready.application.commands.set(commands);
      console.log(`Registered ${registered.size} commands: ${registered.map((c) => c.name).join(', ')}`);
      // Guild-scoped leftovers would otherwise keep showing next to the new ones.
      for (const guild of ready.guilds.cache.values()) await guild.commands.set([]).catch(() => {});
      await syncEmojis(ready);
    } catch (err) {
      console.error('Bot setup:', err.message);
    }
  });
  client.on(Events.InteractionCreate, (i) => handleInteraction(i).catch((err) => console.error('Interaction:', err.message)));
  client.on(Events.Error, (err) => console.error('Discord:', err.message));
  events.on('published', (id) => postToFeeds(id).catch((err) => console.error('Feed:', err.message)));
  await client.login(config.token);
}
