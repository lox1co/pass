import { and, count, eq, sum } from "drizzle-orm";
import type { ReferralTotals, ReferralTracker } from "@/application/ports/loyalty";
import { StampCount } from "@/domain/loyalty/StampCount";
import { CalendarMonth } from "@/domain/referral/CalendarMonth";
import { type Qualification, Referral } from "@/domain/referral/Referral";
import { customerId, type CustomerId, eventId, referralId, tenantId, type TenantId } from "@/domain/shared/ids";
import type { Database } from "../client";
import { referrals } from "../schema";

type Row = typeof referrals.$inferSelect;

const toQualification = (row: Row): Qualification | null => {
  if (row.qualifiedMonth === null || row.grantedStamps === null || row.qualifiedByEventId === null) return null;
  return {
    month: CalendarMonth.fromKey(row.qualifiedMonth),
    granted: StampCount.rehydrate(row.grantedStamps),
    byStamp: eventId(row.qualifiedByEventId),
    bonusEvent: row.bonusEventId === null ? null : eventId(row.bonusEventId),
  };
};

const qualificationColumns = (qualification: Qualification | null) => ({
  qualifiedMonth: qualification?.month.key ?? null,
  grantedStamps: qualification?.granted.value ?? null,
  qualifiedByEventId: qualification?.byStamp ?? null,
  bonusEventId: qualification?.bonusEvent ?? null,
});

export class PgReferralRepository implements ReferralTracker {
  constructor(private readonly db: Database) {}

  async add(referral: Referral): Promise<void> {
    const { qualification, ...state } = referral.snapshot;
    await this.db.insert(referrals).values({ ...state, ...qualificationColumns(qualification) });
  }

  async save(referral: Referral): Promise<void> {
    const { id, tenantId: tenant, qualification } = referral.snapshot;
    await this.db
      .update(referrals)
      .set(qualificationColumns(qualification))
      .where(and(eq(referrals.tenantId, tenant), eq(referrals.id, id)));
  }

  async findByInvitee(tenant: TenantId, invitee: CustomerId): Promise<Referral | null> {
    const [row] = await this.db
      .select()
      .from(referrals)
      .where(and(eq(referrals.tenantId, tenant), eq(referrals.inviteeId, invitee)));
    if (!row) return null;
    return Referral.rehydrate({
      id: referralId(row.id),
      tenantId: tenantId(row.tenantId),
      referrerId: customerId(row.referrerId),
      inviteeId: customerId(row.inviteeId),
      createdAt: row.createdAt,
      qualification: toQualification(row),
    });
  }

  async grantedInMonth(tenant: TenantId, referrer: CustomerId, month: CalendarMonth): Promise<StampCount> {
    const [row] = await this.db
      .select({ total: sum(referrals.grantedStamps).mapWith(Number) })
      .from(referrals)
      .where(
        and(
          eq(referrals.tenantId, tenant),
          eq(referrals.referrerId, referrer),
          eq(referrals.qualifiedMonth, month.key),
        ),
      );
    return StampCount.rehydrate(row?.total ?? 0);
  }

  async totals(tenant: TenantId, referrer: CustomerId): Promise<ReferralTotals> {
    const [row] = await this.db
      .select({ all: count(), qualified: count(referrals.qualifiedMonth) })
      .from(referrals)
      .where(and(eq(referrals.tenantId, tenant), eq(referrals.referrerId, referrer)));
    const { all, qualified } = row ?? { all: 0, qualified: 0 };
    return { pending: all - qualified, qualified };
  }
}
