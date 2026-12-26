import { Pool } from "pg";
import { readConfig } from "@/infrastructure/composition/env";
import { poolConfig } from "@/infrastructure/db/client";
import { runMigrations } from "@/infrastructure/db/migrate";

const pool = new Pool(poolConfig(readConfig().database));
try {
  await runMigrations(pool);
  console.log("Migraciones aplicadas.");
} finally {
  await pool.end();
}
