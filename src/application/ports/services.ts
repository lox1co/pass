import type { PhoneNumber } from "@/domain/customer/PhoneNumber";
import type { InvalidValue } from "@/domain/shared/DomainError";
import type { Result } from "@/domain/shared/Result";

export interface Clock {
  now(): Date;
}

export interface IdGenerator {
  next(): string;
}

export interface TokenGenerator {
  secret(): string;
  referralCode(): string;
  hash(secret: string): string;
}

export interface PasswordHasher {
  hash(password: string): Promise<string>;
  verify(password: string, hash: string): Promise<boolean>;
}

export interface PhoneNormalizer {
  normalize(raw: string, countryCode: string): Result<PhoneNumber, InvalidValue>;
}

export interface QrRenderer {
  toSvg(payload: string): Promise<string>;
}

export interface RateLimiter {
  tryAcquire(key: string, limit: number, windowSeconds: number, now: Date): Promise<boolean>;
}

export interface UnitOfWork<Scope> {
  run<T, E>(work: (scope: Scope) => Promise<Result<T, E>>): Promise<Result<T, E>>;
}
