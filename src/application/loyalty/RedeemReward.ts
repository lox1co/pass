import { CustomerNotFound } from "@/domain/customer/errors";
import { IdempotencyKeyReused } from "@/domain/loyalty/errors";
import type { LedgerEvent } from "@/domain/loyalty/LedgerEvent";
import type { DomainError } from "@/domain/shared/DomainError";
import { type CustomerId, eventId } from "@/domain/shared/ids";
import { err, ok, type Result } from "@/domain/shared/Result";
import { actorTenantId, type StaffActor } from "../auth/StaffActor";
import type { LedgerReader, StampWriter } from "../ports/loyalty";
import type { Clock, IdGenerator, UnitOfWork } from "../ports/services";

export interface RedeemScope {
  readonly cards: LedgerReader & StampWriter;
}

export interface RedeemOutcome {
  readonly eventId: string;
  readonly balance: number;
  readonly rewardLabel: string;
}

export class RedeemReward {
  constructor(
    private readonly uow: UnitOfWork<RedeemScope>,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  execute(actor: StaffActor, customerId: CustomerId, idempotencyKey: string) {
    const tenantId = actorTenantId(actor);
    return this.uow.run<RedeemOutcome, DomainError>(async (scope) => {
      const card = await scope.cards.lockCard(tenantId, customerId);
      if (!card) return err(new CustomerNotFound());

      const previous = await scope.cards.findByIdempotencyKey(tenantId, idempotencyKey);
      if (previous) return this.outcome(previous, customerId);

      const redeemed = card.redeem(actor.tenant.settings.reward, {
        eventId: eventId(this.ids.next()),
        staffId: actor.id,
        now: this.clock.now(),
        idempotencyKey,
      });
      if (!redeemed.ok) return redeemed;
      await scope.cards.record(card, redeemed.value);
      return this.outcome(redeemed.value, customerId);
    });
  }

  private outcome(event: LedgerEvent, customerId: CustomerId): Result<RedeemOutcome, IdempotencyKeyReused> {
    if (event.type !== "REWARD_REDEEMED" || event.customerId !== customerId) return err(new IdempotencyKeyReused());
    return ok({ eventId: event.id, balance: event.balanceAfter.value, rewardLabel: event.reward.label });
  }
}
