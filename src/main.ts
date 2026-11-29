import { Events } from 'discord.js';

import { env } from './config/env.js';
import { createDiscordClient } from './core/client/discord.client.js';

async function main(): Promise<void> {
  const client = createDiscordClient();

  client.once(Events.ClientReady, (readyClient) => {
    console.log(`Aoi connected as ${readyClient.user.tag}`);
    console.log(`Environment: ${env.NODE_ENV}`);
    console.log(`Connected guilds: ${readyClient.guilds.cache.size}`);
  });

  try {
    await client.login(env.DISCORD_TOKEN);
  } catch (error) {
    client.destroy();
    throw error;
  }
}

main().catch((error: unknown) => {
  console.error(
    'Aoi initialization failed:',
    error instanceof Error ? error.name : 'UnknownError',
  );

  process.exitCode = 1;
});