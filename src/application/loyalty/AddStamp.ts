import { CustomerNotFound } from "@/domain/customer/errors";
import { IdempotencyKeyReused } from "@/domain/loyalty/errors";
import type { LedgerEvent } from "@/domain/loyalty/LedgerEvent";
import type { DomainError } from "@/domain/shared/DomainError";
import { type CustomerId, eventId } from "@/domain/shared/ids";
import { err, ok, type Result } from "@/domain/shared/Result";
import { actorTenantId, type StaffActor } from "../auth/StaffActor";
import type { StampReader } from "../ports/loyalty";
import type { Clock, IdGenerator, UnitOfWork } from "../ports/services";
import type { BonusScope, ReferralBonusService } from "./ReferralBonusService";

export interface AddStampScope extends BonusScope {
  readonly cards: BonusScope["cards"] & StampReader;
}

export interface StampOutcome {
  readonly eventId: string;
  readonly balance: number;
  readonly referralBonus: number | null;
}

export class AddStamp {
  constructor(
    private readonly uow: UnitOfWork<AddStampScope>,
    private readonly bonuses: ReferralBonusService,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  execute(actor: StaffActor, customerId: CustomerId, idempotencyKey: string) {
    const tenantId = actorTenantId(actor);
    return this.uow.run<StampOutcome, DomainError>(async (scope) => {
      const card = await scope.cards.lockCard(tenantId, customerId);
      if (!card) return err(new CustomerNotFound());

      const previous = await scope.cards.findByIdempotencyKey(tenantId, idempotencyKey);
      if (previous) return this.replay(previous, customerId);

      const stamp = card.addPurchaseStamp(
        {
          eventId: eventId(this.ids.next()),
          staffId: actor.id,
          now: this.clock.now(),
          idempotencyKey,
          lastStampAt: await scope.cards.lastStampAt(tenantId, customerId),
        },
        actor.tenant.settings.cooldown,
      );
      if (!stamp.ok) return stamp;
      await scope.cards.record(card, stamp.value);

      const bonus = await this.bonuses.grantFor(stamp.value, actor.tenant, scope);
      if (!bonus.ok) return bonus;
      return ok({ eventId: stamp.value.id, balance: card.balance.value, referralBonus: bonus.value });
    });
  }

  private replay(event: LedgerEvent, customerId: CustomerId): Result<StampOutcome, IdempotencyKeyReused> {
    if (event.type !== "STAMP_ADDED" || event.customerId !== customerId) return err(new IdempotencyKeyReused());
    return ok({ eventId: event.id, balance: event.balanceAfter.value, referralBonus: null });
  }
}
