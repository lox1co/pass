import type { StampCount } from "../loyalty/StampCount";

export interface RewardDescription {
  readonly type: string;
  readonly value: string;
  readonly label: string;
}

export interface RewardPolicy {
  readonly type: string;
  readonly requiredStamps: StampCount;
  canRedeem(balance: StampCount): boolean;
  describe(): RewardDescription;
}
