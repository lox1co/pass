import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import type { Pool } from "pg";

export const runMigrations = (pool: Pool): Promise<void> =>
  migrate(drizzle(pool), { migrationsFolder: fileURLToPath(new URL("./migrations", import.meta.url)) });
