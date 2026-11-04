import { defineConfig } from 'drizzle-kit';
import { resolveAppDbPath } from './src/lib/db/paths';
import { readChatStoreDir } from './src/lib/server/local-config';

const storeDir = readChatStoreDir();

export default defineConfig({
  schema: './src/lib/db/schema.ts',
  out: './drizzle',
  dialect: 'sqlite',
  dbCredentials: {
    url: resolveAppDbPath(storeDir),
  },
});
