import type { StampCount } from "../loyalty/StampCount";

export interface ReferralCapPolicy {
  grantable(requested: StampCount, alreadyGranted: StampCount): StampCount;
}

export class MonthlyStampCapPolicy implements ReferralCapPolicy {
  constructor(private readonly cap: StampCount) {}

  grantable(requested: StampCount, alreadyGranted: StampCount): StampCount {
    return requested.min(this.cap.minusOrZero(alreadyGranted));
  }
}
