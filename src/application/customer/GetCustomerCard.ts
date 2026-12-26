import { CustomerNotFound } from "@/domain/customer/errors";
import type { LedgerEventType } from "@/domain/loyalty/LedgerEvent";
import { CalendarMonth } from "@/domain/referral/CalendarMonth";
import type { CustomerId } from "@/domain/shared/ids";
import { err, ok, type Result } from "@/domain/shared/Result";
import type { Tenant } from "@/domain/tenant/Tenant";
import type { CustomerLookupById } from "../ports/customers";
import type { ActivityReader, ReferralReader, StampReader } from "../ports/loyalty";
import type { Clock, QrRenderer } from "../ports/services";

export interface CustomerCardView {
  readonly name: string;
  readonly balance: number;
  readonly requiredStamps: number;
  readonly rewardLabel: string;
  readonly canRedeem: boolean;
  readonly qrSvg: string;
  readonly qrPayload: string;
  readonly referral: {
    readonly code: string;
    readonly bonusStamps: number;
    readonly monthlyCap: number;
    readonly grantedThisMonth: number;
    readonly pending: number;
    readonly qualified: number;
  };
  readonly activity: readonly { id: string; type: LedgerEventType; delta: number; occurredAt: string }[];
}

export class GetCustomerCard {
  constructor(
    private readonly customers: CustomerLookupById,
    private readonly stamps: StampReader,
    private readonly referrals: ReferralReader,
    private readonly activity: ActivityReader,
    private readonly qr: QrRenderer,
    private readonly clock: Clock,
  ) {}

  async execute(tenant: Tenant, id: CustomerId): Promise<Result<CustomerCardView, CustomerNotFound>> {
    const month = CalendarMonth.of(this.clock.now(), tenant.settings.props.timeZone);
    const [customer, card, granted, totals, entries] = await Promise.all([
      this.customers.findById(tenant.id, id),
      this.stamps.findCard(tenant.id, id),
      this.referrals.grantedInMonth(tenant.id, id, month),
      this.referrals.totals(tenant.id, id),
      this.activity.forCustomer(tenant.id, id, 8),
    ]);
    if (!customer || !card) return err(new CustomerNotFound());
    const { reward, props } = tenant.settings;
    return ok({
      name: customer.name,
      balance: card.balance.value,
      requiredStamps: reward.requiredStamps.value,
      rewardLabel: reward.describe().label,
      canRedeem: reward.canRedeem(card.balance),
      qrSvg: await this.qr.toSvg(customer.qrToken.payload),
      qrPayload: customer.qrToken.payload,
      referral: {
        code: customer.referralCode.value,
        bonusStamps: props.referralBonusStamps,
        monthlyCap: props.monthlyReferralStampCap,
        grantedThisMonth: granted.value,
        ...totals,
      },
      activity: entries.map(({ id: eventId, type, delta, occurredAt }) => ({
        id: eventId,
        type,
        delta,
        occurredAt: occurredAt.toISOString(),
      })),
    });
  }
}
