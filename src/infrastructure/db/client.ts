import { drizzle, type NodePgQueryResultHKT } from "drizzle-orm/node-postgres";
import type { PgDatabase } from "drizzle-orm/pg-core";
import { Pool, type PoolConfig } from "pg";
import * as schema from "./schema";

export type Database = PgDatabase<NodePgQueryResultHKT, typeof schema>;

export interface DatabaseOptions {
  readonly url: string;
  readonly maxConnections: number;
  readonly caCertificateBase64: string | null;
}

export const poolConfig = ({ url, maxConnections, caCertificateBase64 }: DatabaseOptions): PoolConfig => ({
  connectionString: url,
  max: maxConnections,
  idleTimeoutMillis: 10_000,
  connectionTimeoutMillis: 10_000,
  ...(caCertificateBase64
    ? {
        ssl: {
          ca: Buffer.from(caCertificateBase64, "base64").toString("utf8"),
          host: new URL(url).hostname,
          rejectUnauthorized: true,
        },
      }
    : {}),
});

export const connect = (options: DatabaseOptions): { db: Database; pool: Pool } => {
  const pool = new Pool(poolConfig(options));
  pool.on("error", (error) => {
    console.error("Conexión inactiva de Postgres interrumpida:", error.message);
  });
  return { db: drizzle(pool, { schema }), pool };
};
