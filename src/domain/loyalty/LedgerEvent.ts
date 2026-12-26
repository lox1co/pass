import type { RewardDescription } from "../reward/RewardPolicy";
import type { CustomerId, EventId, StaffId, TenantId } from "../shared/ids";
import type { StampCount } from "./StampCount";

interface EventBase {
  readonly id: EventId;
  readonly tenantId: TenantId;
  readonly customerId: CustomerId;
  readonly staffId: StaffId;
  readonly occurredAt: Date;
  readonly delta: number;
  readonly balanceAfter: StampCount;
}

export interface StampAdded extends EventBase {
  readonly type: "STAMP_ADDED";
  readonly idempotencyKey: string;
}

export interface RewardRedeemed extends EventBase {
  readonly type: "REWARD_REDEEMED";
  readonly idempotencyKey: string;
  readonly reward: RewardDescription;
}

export interface ReferralBonusGranted extends EventBase {
  readonly type: "REFERRAL_BONUS";
  readonly causedBy: EventId;
}

export interface StampVoided extends EventBase {
  readonly type: "STAMP_VOIDED";
  readonly voids: EventId;
  readonly reason: string;
}

export interface ReferralBonusVoided extends EventBase {
  readonly type: "REFERRAL_BONUS_VOIDED";
  readonly voids: EventId;
  readonly causedBy: EventId;
}

export type LedgerEvent = StampAdded | RewardRedeemed | ReferralBonusGranted | StampVoided | ReferralBonusVoided;
export type LedgerEventType = LedgerEvent["type"];
