import { sql } from "drizzle-orm";
import type { RateLimiter } from "@/application/ports/services";
import type { Database } from "../db/client";

const CLEANUP_PROBABILITY = 0.01;

export class PgRateLimiter implements RateLimiter {
  constructor(private readonly db: Database) {}

  async tryAcquire(key: string, limit: number, windowSeconds: number, now: Date): Promise<boolean> {
    const current = now.toISOString();
    const resetAt = new Date(now.getTime() + windowSeconds * 1000).toISOString();
    const { rows } = await this.db.execute<{ count: number }>(sql`
      INSERT INTO rate_limits AS r (key, count, reset_at) VALUES (${key}, 1, ${resetAt}::timestamptz)
      ON CONFLICT (key) DO UPDATE SET
        count = CASE WHEN r.reset_at <= ${current}::timestamptz THEN 1 ELSE r.count + 1 END,
        reset_at = CASE WHEN r.reset_at <= ${current}::timestamptz THEN EXCLUDED.reset_at ELSE r.reset_at END
      RETURNING r.count
    `);
    if (Math.random() < CLEANUP_PROBABILITY) {
      await this.db.execute(sql`DELETE FROM rate_limits WHERE reset_at < ${current}::timestamptz`);
    }
    return (rows[0]?.count ?? limit + 1) <= limit;
  }
}
