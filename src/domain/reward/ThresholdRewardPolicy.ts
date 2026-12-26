import type { StampCount } from "../loyalty/StampCount";
import type { RewardDescription, RewardPolicy } from "./RewardPolicy";

export abstract class ThresholdRewardPolicy implements RewardPolicy {
  abstract readonly type: string;

  protected constructor(readonly requiredStamps: StampCount) {}

  canRedeem(balance: StampCount): boolean {
    return balance.covers(this.requiredStamps);
  }

  abstract describe(): RewardDescription;
}
