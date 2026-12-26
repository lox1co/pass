import { InvalidValue } from "../shared/DomainError";
import { err, ok, type Result } from "../shared/Result";

export class TenantSlug {
  private constructor(readonly value: string) {}

  static create(value: string): Result<TenantSlug, InvalidValue> {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(value) || value.length < 3 || value.length > 50) {
      return err(new InvalidValue("slug", "Usa de 3 a 50 minúsculas, números y guiones."));
    }
    return ok(new TenantSlug(value));
  }

  static rehydrate(value: string): TenantSlug {
    return new TenantSlug(value);
  }
}
