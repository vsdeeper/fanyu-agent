import { defineConfig } from 'drizzle-kit';
import { resolveAppDbPath } from './src/lib/db/paths';
import { readDataDir } from './src/lib/server/local-config';

const dataDir = readDataDir();

export default defineConfig({
  schema: './src/lib/db/schema.ts',
  out: './drizzle',
  dialect: 'sqlite',
  dbCredentials: {
    url: resolveAppDbPath(dataDir),
  },
});
