export interface StampCooldownPolicy {
  remainingSeconds(lastStampAt: Date | null, now: Date): number;
}

export class MinimumIntervalCooldown implements StampCooldownPolicy {
  constructor(private readonly minutes: number) {}

  remainingSeconds(lastStampAt: Date | null, now: Date): number {
    if (lastStampAt === null) return 0;
    const availableAt = lastStampAt.getTime() + this.minutes * 60_000;
    return Math.max(0, Math.ceil((availableAt - now.getTime()) / 1000));
  }
}
