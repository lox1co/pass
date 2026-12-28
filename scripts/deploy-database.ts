import { Pool } from "pg";
import { z } from "zod";
import { readConfig } from "@/infrastructure/composition/env";
import { provisionAppRole } from "@/infrastructure/db/appRole";
import { poolConfig } from "@/infrastructure/db/client";
import { runMigrations } from "@/infrastructure/db/migrate";

const password = z.string().min(16, "DB_APP_PASSWORD debe tener al menos 16 caracteres.").parse(process.env["DB_APP_PASSWORD"]);
const pool = new Pool(poolConfig(readConfig().database));
try {
  await runMigrations(pool);
  await provisionAppRole(pool, password);
  console.log("Base de datos lista.");
} finally {
  await pool.end();
}
