import type { TenantId } from "@/domain/shared/ids";

export interface MetricsPeriod {
  readonly days: number;
  readonly timeZone: string;
  readonly now: Date;
}

export interface DailyVisits {
  readonly date: string;
  readonly visits: number;
}

export interface PeriodTotals {
  readonly visits: number;
  readonly redemptions: number;
  readonly bonusStamps: number;
  readonly newCustomers: number;
  readonly referredCustomers: number;
  readonly validatedReferrals: number;
  readonly totalCustomers: number;
}

export interface MetricsReader {
  dailyVisits(tenantId: TenantId, period: MetricsPeriod): Promise<readonly DailyVisits[]>;
  totals(tenantId: TenantId, period: MetricsPeriod): Promise<PeriodTotals>;
  regularCustomers(tenantId: TenantId, minVisits: number, since: Date): Promise<number>;
}
