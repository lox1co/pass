import { InvalidValue } from "../shared/DomainError";
import { err, ok, type Result } from "../shared/Result";

export class ReferralCode {
  static readonly ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  static readonly LENGTH = 7;

  private constructor(readonly value: string) {}

  static create(raw: string): Result<ReferralCode, InvalidValue> {
    const value = raw.trim().toUpperCase();
    const valid = value.length === ReferralCode.LENGTH && [...value].every((c) => ReferralCode.ALPHABET.includes(c));
    if (!valid) return err(new InvalidValue("referralCode", "El código de invitación no es válido."));
    return ok(new ReferralCode(value));
  }

  static rehydrate(value: string): ReferralCode {
    return new ReferralCode(value);
  }
}
