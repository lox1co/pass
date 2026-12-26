import { DomainError } from "@/domain/shared/DomainError";
import { err, ok, type Result } from "@/domain/shared/Result";
import type { Clock, RateLimiter } from "../ports/services";

export class TooManyAttempts extends DomainError {
  readonly code = "TOO_MANY_ATTEMPTS";
  readonly kind = "rate_limited";

  constructor() {
    super("Demasiados intentos. Espera unos minutos y vuelve a probar.");
  }
}

export interface AttemptRule {
  readonly key: string;
  readonly limit: number;
  readonly windowSeconds: number;
}

export class AttemptLimiter {
  constructor(
    private readonly limiter: RateLimiter,
    private readonly clock: Clock,
  ) {}

  async check(...rules: readonly AttemptRule[]): Promise<Result<void, TooManyAttempts>> {
    for (const rule of rules) {
      const allowed = await this.limiter.tryAcquire(rule.key, rule.limit, rule.windowSeconds, this.clock.now());
      if (!allowed) return err(new TooManyAttempts());
    }
    return ok(undefined);
  }
}
