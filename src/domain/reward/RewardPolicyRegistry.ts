import type { StampCount } from "../loyalty/StampCount";
import { InvalidValue } from "../shared/DomainError";
import { err, type Result } from "../shared/Result";
import { FreeItemReward } from "./FreeItemReward";
import { PercentageDiscountReward } from "./PercentageDiscountReward";
import type { RewardPolicy } from "./RewardPolicy";

export type RewardPolicyFactory = (requiredStamps: StampCount, value: string) => Result<RewardPolicy, InvalidValue>;

export class RewardPolicyRegistry {
  private readonly factories: ReadonlyMap<string, RewardPolicyFactory>;

  constructor(factories: Readonly<Record<string, RewardPolicyFactory>>) {
    this.factories = new Map(Object.entries(factories));
  }

  static standard(): RewardPolicyRegistry {
    return new RewardPolicyRegistry({
      [FreeItemReward.TYPE]: FreeItemReward.create,
      [PercentageDiscountReward.TYPE]: PercentageDiscountReward.create,
    });
  }

  resolve(type: string, requiredStamps: StampCount, value: string): Result<RewardPolicy, InvalidValue> {
    const factory = this.factories.get(type);
    if (!factory) return err(new InvalidValue("rewardType", `Tipo de recompensa desconocido: ${type}.`));
    return factory(requiredStamps, value);
  }
}
