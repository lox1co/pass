import { isSupportedCountry, parsePhoneNumberFromString } from "libphonenumber-js";
import type { PhoneNormalizer } from "@/application/ports/services";
import { PhoneNumber } from "@/domain/customer/PhoneNumber";
import { InvalidValue } from "@/domain/shared/DomainError";
import { err, type Result } from "@/domain/shared/Result";

export class LibPhoneNumberNormalizer implements PhoneNormalizer {
  normalize(raw: string, countryCode: string): Result<PhoneNumber, InvalidValue> {
    const parsed = isSupportedCountry(countryCode) ? parsePhoneNumberFromString(raw, countryCode) : undefined;
    if (!parsed?.isValid()) return err(new InvalidValue("phone", "El teléfono no es válido."));
    return PhoneNumber.create(parsed.number);
  }
}
