import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),

  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal', 'silent']).default('info'),

  DISCORD_TOKEN: z.string().trim().min(1),

  DISCORD_CLIENT_ID: z.string().regex(/^\d{17,20}$/),

  DISCORD_GUILD_ID: z.string().regex(/^\d{17,20}$/),

  DATABASE_PATH: z.string().trim().min(1).default('./data/aoi.sqlite'),
  DATABASE_BACKUP_PATH: z.string().trim().min(1).default('./backups'),

  DATABASE_BACKUP_RETENTION: z.coerce.number().int().min(1).max(365).default(7),
  DISCORD_RULES_CHANNEL_ID: z.string().regex(/^\d{17,20}$/),

  DISCORD_ANNOUNCEMENT_CHANNEL_ID: z.string().regex(/^\d{17,20}$/),

  DISCORD_SERVER_MAPS_CHANNEL_ID: z.string().regex(/^\d{17,20}$/),

  DISCORD_SELECT_ROLE_CHANNEL_ID: z.string().regex(/^\d{17,20}$/),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  console.error('Invalid environment configuration:');

  for (const issue of result.error.issues) {
    console.error(`- ${issue.path.join('.')}: ${issue.message}`);
  }

  process.exit(1);
}

export const env = Object.freeze(result.data);

export type Env = z.infer<typeof envSchema>;
