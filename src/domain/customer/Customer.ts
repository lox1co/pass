import { InvalidValue } from "../shared/DomainError";
import type { CustomerId, TenantId } from "../shared/ids";
import { err, ok, type Result } from "../shared/Result";
import type { CustomerQrToken } from "./CustomerQrToken";
import { PrivacyNotAccepted } from "./errors";
import type { PhoneNumber } from "./PhoneNumber";
import type { ReferralCode } from "./ReferralCode";

export interface CustomerState {
  readonly id: CustomerId;
  readonly tenantId: TenantId;
  readonly name: string;
  readonly phone: PhoneNumber;
  readonly referralCode: ReferralCode;
  readonly qrToken: CustomerQrToken;
  readonly privacyAcceptedAt: Date;
  readonly createdAt: Date;
}

export type NewCustomer = Omit<CustomerState, "privacyAcceptedAt" | "createdAt"> & {
  readonly privacyAccepted: boolean;
  readonly now: Date;
};

export class Customer {
  private constructor(private readonly state: CustomerState) {}

  static register(input: NewCustomer): Result<Customer, InvalidValue | PrivacyNotAccepted> {
    const name = input.name.trim().replace(/\s+/g, " ");
    if (name.length < 2 || name.length > 80) {
      return err(new InvalidValue("name", "El nombre debe tener entre 2 y 80 caracteres."));
    }
    if (!input.privacyAccepted) return err(new PrivacyNotAccepted());
    const { id, tenantId, phone, referralCode, qrToken, now } = input;
    return ok(
      new Customer({ id, tenantId, name, phone, referralCode, qrToken, privacyAcceptedAt: now, createdAt: now }),
    );
  }

  static rehydrate(state: CustomerState): Customer {
    return new Customer(state);
  }

  get id() {
    return this.state.id;
  }
  get tenantId() {
    return this.state.tenantId;
  }
  get name() {
    return this.state.name;
  }
  get phone() {
    return this.state.phone;
  }
  get referralCode() {
    return this.state.referralCode;
  }
  get qrToken() {
    return this.state.qrToken;
  }
  get privacyAcceptedAt() {
    return this.state.privacyAcceptedAt;
  }
  get createdAt() {
    return this.state.createdAt;
  }
}
