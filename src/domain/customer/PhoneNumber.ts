import { InvalidValue } from "../shared/DomainError";
import { err, ok, type Result } from "../shared/Result";

export class PhoneNumber {
  private constructor(readonly value: string) {}

  static create(e164: string): Result<PhoneNumber, InvalidValue> {
    if (!/^\+[1-9]\d{7,14}$/.test(e164)) return err(new InvalidValue("phone", "El teléfono no es válido."));
    return ok(new PhoneNumber(e164));
  }

  static rehydrate(e164: string): PhoneNumber {
    return new PhoneNumber(e164);
  }

  equals(other: PhoneNumber): boolean {
    return this.value === other.value;
  }

  get masked(): string {
    return `••• ${this.value.slice(-3)}`;
  }
}
