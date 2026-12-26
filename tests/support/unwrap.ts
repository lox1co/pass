import type { DomainError } from "@/domain/shared/DomainError";
import type { Result } from "@/domain/shared/Result";

export const unwrap = <T, E>(result: Result<T, E>): T => {
  if (!result.ok) throw result.error;
  return result.value;
};

export const errorCode = (result: Result<unknown, DomainError>): string | null => (result.ok ? null : result.error.code);
