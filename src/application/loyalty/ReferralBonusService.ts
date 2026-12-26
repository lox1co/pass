import type { StampAdded } from "@/domain/loyalty/LedgerEvent";
import { CalendarMonth } from "@/domain/referral/CalendarMonth";
import type { DomainError } from "@/domain/shared/DomainError";
import { eventId } from "@/domain/shared/ids";
import { ok, type Result } from "@/domain/shared/Result";
import type { Tenant } from "@/domain/tenant/Tenant";
import type { EventContext } from "@/domain/loyalty/StampCard";
import type { LedgerReader, ReferralTracker, StampWriter } from "../ports/loyalty";
import type { IdGenerator } from "../ports/services";

export interface BonusScope {
  readonly cards: LedgerReader & StampWriter;
  readonly referrals: ReferralTracker;
}

export type BonusReversal = "none" | "reverted" | "kept_already_spent";

export class ReferralBonusService {
  constructor(private readonly ids: IdGenerator) {}

  async grantFor(stamp: StampAdded, tenant: Tenant, scope: BonusScope): Promise<Result<number | null, DomainError>> {
    const referral = await scope.referrals.findByInvitee(tenant.id, stamp.customerId);
    if (!referral?.isPending) return ok(null);

    const { referrerId } = referral.snapshot;
    const card = await scope.cards.lockCard(tenant.id, referrerId);
    if (!card) throw new Error("El cliente que invitó no tiene tarjeta.");

    const { settings } = tenant;
    const month = CalendarMonth.of(stamp.occurredAt, settings.props.timeZone);
    const used = await scope.referrals.grantedInMonth(tenant.id, referrerId, month);
    const granted = settings.referralCap.grantable(settings.referralBonus, used);

    let bonusEvent = null;
    if (!granted.isZero) {
      const bonus = card.addReferralBonus(granted, { ...this.context(stamp), causedBy: stamp.id });
      if (!bonus.ok) return bonus;
      await scope.cards.record(card, bonus.value);
      bonusEvent = bonus.value.id;
    }
    const qualified = referral.qualify({ granted, month, byStamp: stamp.id, bonusEvent });
    if (!qualified.ok) return qualified;
    await scope.referrals.save(referral);
    return ok(granted.value);
  }

  async revertFor(
    stamp: StampAdded,
    ctx: Pick<EventContext, "staffId" | "now">,
    scope: BonusScope,
  ): Promise<Result<BonusReversal, DomainError>> {
    const referral = await scope.referrals.findByInvitee(stamp.tenantId, stamp.customerId);
    if (!referral?.wasQualifiedBy(stamp.id)) return ok("none");

    const { referrerId, qualification } = referral.snapshot;
    if (qualification?.bonusEvent) {
      const card = await scope.cards.lockCard(stamp.tenantId, referrerId);
      const bonus = await scope.cards.findReferralBonus(stamp.tenantId, qualification.bonusEvent);
      if (!card || !bonus) throw new Error("El bono del referido no existe en el historial.");
      const reversal = card.voidReferralBonus(bonus, {
        ...ctx,
        eventId: eventId(this.ids.next()),
        causedBy: stamp.id,
      });
      if (!reversal.ok) {
        return reversal.error.code === "STAMP_ALREADY_SPENT" ? ok("kept_already_spent") : reversal;
      }
      await scope.cards.record(card, reversal.value);
    }
    const reverted = referral.revert();
    if (!reverted.ok) return reverted;
    await scope.referrals.save(referral);
    return ok("reverted");
  }

  private context(stamp: StampAdded): EventContext {
    return { eventId: eventId(this.ids.next()), staffId: stamp.staffId, now: stamp.occurredAt };
  }
}
