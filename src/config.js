const env = process.env;

const publicUrl = (
  env.PUBLIC_URL ||
  (env.RAILWAY_PUBLIC_DOMAIN ? `https://${env.RAILWAY_PUBLIC_DOMAIN}` : `http://localhost:${env.PORT || 8080}`)
).replace(/\/$/, '');

export const config = {
  port: Number(env.PORT) || 8080,
  publicUrl,
  ownerId: env.OWNER_ID || '1511502940911833239',
  clientId: env.DISCORD_CLIENT_ID || '',
  clientSecret: env.DISCORD_CLIENT_SECRET || '',
  token: env.DISCORD_TOKEN || '',
  // Off unless set: starting the bot replaces the application's slash commands.
  botEnabled: env.BOT_ENABLED === 'true',
  databaseUrl: env.DATABASE_URL || '',
  sessionSecret: env.SESSION_SECRET || '',
};

config.redirectUri = `${publicUrl}/auth/discord/callback`;

for (const [name, value] of [['DATABASE_URL', config.databaseUrl], ['SESSION_SECRET', config.sessionSecret]]) {
  if (!value) throw new Error(`Missing environment variable ${name}`);
}
