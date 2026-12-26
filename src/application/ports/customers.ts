import type { Customer } from "@/domain/customer/Customer";
import type { CustomerQrToken } from "@/domain/customer/CustomerQrToken";
import type { PhoneAlreadyRegistered } from "@/domain/customer/errors";
import type { PhoneNumber } from "@/domain/customer/PhoneNumber";
import type { ReferralCode } from "@/domain/customer/ReferralCode";
import type { CustomerId, TenantId } from "@/domain/shared/ids";
import type { Result } from "@/domain/shared/Result";

export interface CustomerLookupById {
  findById(tenantId: TenantId, id: CustomerId): Promise<Customer | null>;
}

export interface CustomerLookupByPhone {
  findByPhone(tenantId: TenantId, phone: PhoneNumber): Promise<Customer | null>;
}

export interface CustomerLookupByQr {
  findByQr(tenantId: TenantId, token: CustomerQrToken): Promise<Customer | null>;
}

export interface CustomerLookupByReferralCode {
  findByReferralCode(tenantId: TenantId, code: ReferralCode): Promise<Customer | null>;
}

export type CustomerInsertFailure = PhoneAlreadyRegistered | "TOKEN_COLLISION";

export interface CustomerWriter {
  add(customer: Customer): Promise<Result<void, CustomerInsertFailure>>;
}
