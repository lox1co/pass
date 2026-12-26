import type { StampCount } from "../loyalty/StampCount";
import { InvalidValue } from "../shared/DomainError";
import { err, ok, type Result } from "../shared/Result";
import type { RewardDescription } from "./RewardPolicy";
import { ThresholdRewardPolicy } from "./ThresholdRewardPolicy";

export class FreeItemReward extends ThresholdRewardPolicy {
  static readonly TYPE = "free_item";
  readonly type = FreeItemReward.TYPE;

  private constructor(
    requiredStamps: StampCount,
    private readonly item: string,
  ) {
    super(requiredStamps);
  }

  static create(requiredStamps: StampCount, value: string): Result<FreeItemReward, InvalidValue> {
    const item = value.trim();
    if (item.length === 0 || item.length > 80) {
      return err(new InvalidValue("rewardValue", "Escribe el producto de regalo (máximo 80 caracteres)."));
    }
    return ok(new FreeItemReward(requiredStamps, item));
  }

  describe(): RewardDescription {
    return { type: this.type, value: this.item, label: `${this.item} gratis` };
  }
}
