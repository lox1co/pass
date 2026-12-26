import { Pool } from "pg";
import { runMigrations } from "../../src/infrastructure/db/migrate";
import { testDatabaseUrl } from "./database";

export default async function setup() {
  const pool = new Pool({ connectionString: process.env["TEST_MIGRATION_URL"] ?? testDatabaseUrl(), max: 1 });
  try {
    if (!process.env["TEST_SKIP_RESET"]) {
      await pool.query("DROP SCHEMA IF EXISTS public CASCADE; DROP SCHEMA IF EXISTS drizzle CASCADE; CREATE SCHEMA public");
      await runMigrations(pool);
    }
  } finally {
    await pool.end();
  }
}
