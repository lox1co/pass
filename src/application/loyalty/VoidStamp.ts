import { StampNotFound } from "@/domain/loyalty/errors";
import type { DomainError } from "@/domain/shared/DomainError";
import { eventId, type EventId } from "@/domain/shared/ids";
import { err, ok, type Result } from "@/domain/shared/Result";
import { actorTenantId, requireOwner, type StaffActor } from "../auth/StaffActor";
import type { Clock, IdGenerator, UnitOfWork } from "../ports/services";
import type { BonusReversal, BonusScope, ReferralBonusService } from "./ReferralBonusService";

export interface VoidOutcome {
  readonly balance: number;
  readonly referralBonus: BonusReversal;
}

export class VoidStamp {
  constructor(
    private readonly uow: UnitOfWork<BonusScope>,
    private readonly bonuses: ReferralBonusService,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(actor: StaffActor, stampId: EventId, reason: string): Promise<Result<VoidOutcome, DomainError>> {
    const allowed = requireOwner(actor);
    if (!allowed.ok) return allowed;
    const tenantId = actorTenantId(actor);

    return this.uow.run<VoidOutcome, DomainError>(async (scope) => {
      const stamp = await scope.cards.findStamp(tenantId, stampId);
      if (!stamp) return err(new StampNotFound());
      const card = await scope.cards.lockCard(tenantId, stamp.customerId);
      if (!card) return err(new StampNotFound());

      const ctx = { staffId: actor.id, now: this.clock.now() };
      const voided = card.voidStamp(stamp, {
        ...ctx,
        eventId: eventId(this.ids.next()),
        reason,
        alreadyVoided: await scope.cards.isVoided(tenantId, stampId),
      });
      if (!voided.ok) return voided;
      await scope.cards.record(card, voided.value);

      const reversal = await this.bonuses.revertFor(stamp, ctx, scope);
      if (!reversal.ok) return reversal;
      return ok({ balance: card.balance.value, referralBonus: reversal.value });
    });
  }
}
