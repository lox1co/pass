import type { DomainError } from "@/domain/shared/DomainError";
import { ok, type Result } from "@/domain/shared/Result";
import { actorTenantId, requireOwner, type StaffActor } from "../auth/StaffActor";
import type { ActivityEntry, ActivityReader } from "../ports/loyalty";
import type { DailyVisits, MetricsReader, PeriodTotals } from "../ports/metrics";
import type { Clock } from "../ports/services";

export interface DashboardView {
  readonly days: number;
  readonly daily: readonly DailyVisits[];
  readonly totals: PeriodTotals;
  readonly regulars: { readonly count: number; readonly minVisits: number; readonly windowDays: number };
  readonly activity: readonly (Omit<ActivityEntry, "occurredAt"> & { readonly occurredAt: string })[];
}

export class GetDashboard {
  constructor(
    private readonly metrics: MetricsReader,
    private readonly activity: ActivityReader,
    private readonly clock: Clock,
  ) {}

  async execute(actor: StaffActor, days: 7 | 30 | 90): Promise<Result<DashboardView, DomainError>> {
    const allowed = requireOwner(actor);
    if (!allowed.ok) return allowed;
    const tenantId = actorTenantId(actor);
    const { timeZone, regularMinVisits: minVisits, regularWindowDays: windowDays } = actor.tenant.settings.props;
    const now = this.clock.now();
    const period = { days, timeZone, now };
    const since = new Date(now.getTime() - windowDays * 86_400_000);
    const [daily, totals, count, entries] = await Promise.all([
      this.metrics.dailyVisits(tenantId, period),
      this.metrics.totals(tenantId, period),
      this.metrics.regularCustomers(tenantId, minVisits, since),
      this.activity.recent(tenantId, 40),
    ]);
    const activity = entries.map((entry) => ({ ...entry, occurredAt: entry.occurredAt.toISOString() }));
    return ok({ days, daily, totals, regulars: { count, minVisits, windowDays }, activity });
  }
}
