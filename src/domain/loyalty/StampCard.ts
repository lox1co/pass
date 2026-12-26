import type { RewardPolicy } from "../reward/RewardPolicy";
import { InvalidValue } from "../shared/DomainError";
import type { CustomerId, EventId, StaffId, TenantId } from "../shared/ids";
import { err, ok, type Result } from "../shared/Result";
import { InsufficientStamps, StampAlreadySpent, StampAlreadyVoided, StampCooldownActive, StampNotFound } from "./errors";
import type {
  ReferralBonusGranted,
  ReferralBonusVoided,
  RewardRedeemed,
  StampAdded,
  StampVoided,
} from "./LedgerEvent";
import type { StampCooldownPolicy } from "./StampCooldownPolicy";
import { StampCount } from "./StampCount";

export interface EventContext {
  readonly eventId: EventId;
  readonly staffId: StaffId;
  readonly now: Date;
}

export interface KeyedContext extends EventContext {
  readonly idempotencyKey: string;
}

export interface StampContext extends KeyedContext {
  readonly lastStampAt: Date | null;
}

export interface VoidContext extends EventContext {
  readonly reason: string;
  readonly alreadyVoided: boolean;
}

export class StampCard {
  private constructor(
    readonly tenantId: TenantId,
    readonly customerId: CustomerId,
    private stamps: StampCount,
  ) {}

  static open(tenantId: TenantId, customerId: CustomerId): StampCard {
    return new StampCard(tenantId, customerId, StampCount.ZERO);
  }

  static rehydrate(tenantId: TenantId, customerId: CustomerId, balance: number): StampCard {
    return new StampCard(tenantId, customerId, StampCount.rehydrate(balance));
  }

  get balance(): StampCount {
    return this.stamps;
  }

  addPurchaseStamp(ctx: StampContext, cooldown: StampCooldownPolicy): Result<StampAdded, StampCooldownActive> {
    const remaining = cooldown.remainingSeconds(ctx.lastStampAt, ctx.now);
    if (remaining > 0) return err(new StampCooldownActive(remaining));
    return ok({ ...this.credit(StampCount.ONE, ctx), type: "STAMP_ADDED", idempotencyKey: ctx.idempotencyKey });
  }

  addReferralBonus(
    bonus: StampCount,
    ctx: EventContext & { readonly causedBy: EventId },
  ): Result<ReferralBonusGranted, InvalidValue> {
    if (bonus.isZero) return err(new InvalidValue("bonus", "El bono debe tener al menos un sello."));
    return ok({ ...this.credit(bonus, ctx), type: "REFERRAL_BONUS", causedBy: ctx.causedBy });
  }

  redeem(policy: RewardPolicy, ctx: KeyedContext): Result<RewardRedeemed, InsufficientStamps> {
    if (!policy.canRedeem(this.stamps)) {
      return err(new InsufficientStamps(policy.requiredStamps.minusOrZero(this.stamps).value));
    }
    return ok({
      ...this.debit(policy.requiredStamps, ctx),
      type: "REWARD_REDEEMED",
      idempotencyKey: ctx.idempotencyKey,
      reward: policy.describe(),
    });
  }

  voidStamp(
    stamp: StampAdded,
    ctx: VoidContext,
  ): Result<StampVoided, StampAlreadySpent | StampAlreadyVoided | StampNotFound | InvalidValue> {
    if (!this.owns(stamp)) return err(new StampNotFound());
    if (ctx.alreadyVoided) return err(new StampAlreadyVoided());
    const reason = ctx.reason.trim();
    if (reason.length < 3 || reason.length > 200) {
      return err(new InvalidValue("reason", "Indica un motivo de entre 3 y 200 caracteres."));
    }
    if (!this.stamps.covers(StampCount.ONE)) return err(new StampAlreadySpent());
    return ok({ ...this.debit(StampCount.ONE, ctx), type: "STAMP_VOIDED", voids: stamp.id, reason });
  }

  voidReferralBonus(
    bonus: ReferralBonusGranted,
    ctx: EventContext & { readonly causedBy: EventId },
  ): Result<ReferralBonusVoided, StampAlreadySpent | StampNotFound> {
    if (!this.owns(bonus)) return err(new StampNotFound());
    const amount = StampCount.rehydrate(bonus.delta);
    if (!this.stamps.covers(amount)) return err(new StampAlreadySpent());
    return ok({
      ...this.debit(amount, ctx),
      type: "REFERRAL_BONUS_VOIDED",
      voids: bonus.id,
      causedBy: ctx.causedBy,
    });
  }

  private owns(event: { readonly tenantId: TenantId; readonly customerId: CustomerId }): boolean {
    return event.tenantId === this.tenantId && event.customerId === this.customerId;
  }

  private credit(amount: StampCount, ctx: EventContext) {
    this.stamps = this.stamps.plus(amount);
    return this.eventBase(amount.value, ctx);
  }

  private debit(amount: StampCount, ctx: EventContext) {
    this.stamps = this.stamps.minusOrZero(amount);
    return this.eventBase(-amount.value, ctx);
  }

  private eventBase(delta: number, ctx: EventContext) {
    return {
      id: ctx.eventId,
      tenantId: this.tenantId,
      customerId: this.customerId,
      staffId: ctx.staffId,
      occurredAt: ctx.now,
      delta,
      balanceAfter: this.stamps,
    };
  }
}
