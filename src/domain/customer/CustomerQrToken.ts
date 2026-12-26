import { InvalidValue } from "../shared/DomainError";
import { err, ok, type Result } from "../shared/Result";

export class CustomerQrToken {
  private static readonly PREFIX = "pass:v1:";

  private constructor(readonly value: string) {}

  static create(value: string): Result<CustomerQrToken, InvalidValue> {
    if (!/^[A-Za-z0-9_-]{22,64}$/.test(value)) return err(new InvalidValue("qr", "El QR no es de una tarjeta válida."));
    return ok(new CustomerQrToken(value));
  }

  static fromPayload(payload: string): Result<CustomerQrToken, InvalidValue> {
    const text = payload.trim();
    return CustomerQrToken.create(text.startsWith(this.PREFIX) ? text.slice(this.PREFIX.length) : text);
  }

  static rehydrate(value: string): CustomerQrToken {
    return new CustomerQrToken(value);
  }

  get payload(): string {
    return `${CustomerQrToken.PREFIX}${this.value}`;
  }
}
