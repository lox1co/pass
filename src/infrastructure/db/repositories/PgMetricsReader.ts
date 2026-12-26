import { sql } from "drizzle-orm";
import type { DailyVisits, MetricsPeriod, MetricsReader, PeriodTotals } from "@/application/ports/metrics";
import type { TenantId } from "@/domain/shared/ids";
import type { Database } from "../client";

const NOT_VOIDED = sql`NOT EXISTS (
  SELECT 1 FROM ledger_events v WHERE v.tenant_id = e.tenant_id AND v.voids_event_id = e.id
)`;

const firstLocalDay = ({ now, timeZone, days }: MetricsPeriod) =>
  sql`((${now.toISOString()}::timestamptz AT TIME ZONE ${timeZone})::date - ${days - 1}::int)`;

const periodStart = (period: MetricsPeriod) =>
  sql`(${firstLocalDay(period)}::timestamp AT TIME ZONE ${period.timeZone})`;

export class PgMetricsReader implements MetricsReader {
  constructor(private readonly db: Database) {}

  async dailyVisits(tenant: TenantId, period: MetricsPeriod): Promise<readonly DailyVisits[]> {
    const { rows } = await this.db.execute<{ date: string; visits: number }>(sql`
      WITH visits AS (
        SELECT (e.occurred_at AT TIME ZONE ${period.timeZone})::date AS day, count(*)::int AS total
        FROM ledger_events e
        WHERE e.tenant_id = ${tenant} AND e.type = 'STAMP_ADDED'
          AND e.occurred_at >= ${periodStart(period)} AND ${NOT_VOIDED}
        GROUP BY 1
      )
      SELECT to_char(${firstLocalDay(period)} + n, 'YYYY-MM-DD') AS date, COALESCE(visits.total, 0) AS visits
      FROM generate_series(0, ${period.days - 1}::int) AS n
      LEFT JOIN visits ON visits.day = ${firstLocalDay(period)} + n
      ORDER BY n
    `);
    return rows.map(({ date, visits }) => ({ date, visits }));
  }

  async totals(tenant: TenantId, period: MetricsPeriod): Promise<PeriodTotals> {
    const start = periodStart(period);
    const { rows } = await this.db.execute<Record<keyof PeriodTotals, number>>(sql`
      WITH events AS (
        SELECT e.type, e.delta FROM ledger_events e
        WHERE e.tenant_id = ${tenant} AND e.occurred_at >= ${start} AND ${NOT_VOIDED}
      ), people AS (
        SELECT c.created_at >= ${start} AS is_new, r.id IS NOT NULL AS is_referred
        FROM customers c LEFT JOIN referrals r ON r.tenant_id = c.tenant_id AND r.invitee_id = c.id
        WHERE c.tenant_id = ${tenant}
      )
      SELECT
        (SELECT count(*) FROM events WHERE type = 'STAMP_ADDED')::int AS "visits",
        (SELECT count(*) FROM events WHERE type = 'REWARD_REDEEMED')::int AS "redemptions",
        (SELECT COALESCE(sum(delta), 0) FROM events WHERE type = 'REFERRAL_BONUS')::int AS "bonusStamps",
        (SELECT count(*) FROM people WHERE is_new)::int AS "newCustomers",
        (SELECT count(*) FROM people WHERE is_new AND is_referred)::int AS "referredCustomers",
        (SELECT count(*) FROM referrals r
          JOIN ledger_events q ON q.tenant_id = r.tenant_id AND q.id = r.qualified_by_event_id
          WHERE r.tenant_id = ${tenant} AND q.occurred_at >= ${start})::int AS "validatedReferrals",
        (SELECT count(*) FROM people)::int AS "totalCustomers"
    `);
    const [row] = rows;
    if (!row) throw new Error("La consulta de métricas no devolvió resultados.");
    return row;
  }

  async regularCustomers(tenant: TenantId, minVisits: number, since: Date): Promise<number> {
    const { rows } = await this.db.execute<{ total: number }>(sql`
      SELECT count(*)::int AS total FROM (
        SELECT e.customer_id FROM ledger_events e
        WHERE e.tenant_id = ${tenant} AND e.type = 'STAMP_ADDED'
          AND e.occurred_at >= ${since.toISOString()}::timestamptz AND ${NOT_VOIDED}
        GROUP BY e.customer_id HAVING count(*) >= ${minVisits}
      ) regulars
    `);
    return rows[0]?.total ?? 0;
  }
}
