import { existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { loadEnvFile } from 'node:process';

import { defineConfig } from 'drizzle-kit';

if (existsSync('.env')) {
  loadEnvFile('.env');
}

const databasePath = resolve(process.env.DATABASE_PATH ?? './data/aoi.sqlite');

mkdirSync(dirname(databasePath), {
  recursive: true,
});

export default defineConfig({
  dialect: 'sqlite',

  schema: './src/infrastructure/database/schema/*.schema.ts',

  out: './drizzle',

  dbCredentials: {
    url: databasePath,
  },

  verbose: true,
  strict: true,
});
