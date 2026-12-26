import type { StampCount } from "../loyalty/StampCount";
import { InvalidValue } from "../shared/DomainError";
import { err, ok, type Result } from "../shared/Result";
import type { RewardDescription } from "./RewardPolicy";
import { ThresholdRewardPolicy } from "./ThresholdRewardPolicy";

export class PercentageDiscountReward extends ThresholdRewardPolicy {
  static readonly TYPE = "percentage_discount";
  readonly type = PercentageDiscountReward.TYPE;

  private constructor(
    requiredStamps: StampCount,
    private readonly percentage: number,
  ) {
    super(requiredStamps);
  }

  static create(requiredStamps: StampCount, value: string): Result<PercentageDiscountReward, InvalidValue> {
    const percentage = /^\d{1,3}$/.test(value.trim()) ? Number(value) : 0;
    if (percentage < 1 || percentage > 100) {
      return err(new InvalidValue("rewardValue", "El descuento debe ser un entero entre 1 y 100."));
    }
    return ok(new PercentageDiscountReward(requiredStamps, percentage));
  }

  describe(): RewardDescription {
    return { type: this.type, value: String(this.percentage), label: `${this.percentage}% de descuento` };
  }
}
