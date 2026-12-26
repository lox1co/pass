import { and, eq, type SQL } from "drizzle-orm";
import type {
  CustomerInsertFailure,
  CustomerLookupById,
  CustomerLookupByPhone,
  CustomerLookupByQr,
  CustomerLookupByReferralCode,
  CustomerWriter,
} from "@/application/ports/customers";
import { Customer } from "@/domain/customer/Customer";
import { CustomerQrToken } from "@/domain/customer/CustomerQrToken";
import { PhoneAlreadyRegistered } from "@/domain/customer/errors";
import { PhoneNumber } from "@/domain/customer/PhoneNumber";
import { ReferralCode } from "@/domain/customer/ReferralCode";
import { customerId, type CustomerId, tenantId, type TenantId } from "@/domain/shared/ids";
import { err, ok, type Result } from "@/domain/shared/Result";
import type { Database } from "../client";
import { customers } from "../schema";

const toCustomer = (row: typeof customers.$inferSelect): Customer =>
  Customer.rehydrate({
    ...row,
    id: customerId(row.id),
    tenantId: tenantId(row.tenantId),
    phone: PhoneNumber.rehydrate(row.phone),
    referralCode: ReferralCode.rehydrate(row.referralCode),
    qrToken: CustomerQrToken.rehydrate(row.qrToken),
  });

export class PgCustomerRepository
  implements
    CustomerLookupById,
    CustomerLookupByPhone,
    CustomerLookupByQr,
    CustomerLookupByReferralCode,
    CustomerWriter
{
  constructor(private readonly db: Database) {}

  findById(tenant: TenantId, id: CustomerId) {
    return this.findOne(tenant, eq(customers.id, id));
  }

  findByPhone(tenant: TenantId, phone: PhoneNumber) {
    return this.findOne(tenant, eq(customers.phone, phone.value));
  }

  findByQr(tenant: TenantId, token: CustomerQrToken) {
    return this.findOne(tenant, eq(customers.qrToken, token.value));
  }

  findByReferralCode(tenant: TenantId, code: ReferralCode) {
    return this.findOne(tenant, eq(customers.referralCode, code.value));
  }

  async add(customer: Customer): Promise<Result<void, CustomerInsertFailure>> {
    const inserted = await this.db
      .insert(customers)
      .values({
        id: customer.id,
        tenantId: customer.tenantId,
        name: customer.name,
        phone: customer.phone.value,
        referralCode: customer.referralCode.value,
        qrToken: customer.qrToken.value,
        privacyAcceptedAt: customer.privacyAcceptedAt,
        createdAt: customer.createdAt,
      })
      .onConflictDoNothing()
      .returning({ id: customers.id });
    if (inserted.length > 0) return ok(undefined);
    const phoneTaken = await this.findByPhone(customer.tenantId, customer.phone);
    return err(phoneTaken ? new PhoneAlreadyRegistered() : "TOKEN_COLLISION");
  }

  private async findOne(tenant: TenantId, condition: SQL): Promise<Customer | null> {
    const [row] = await this.db
      .select()
      .from(customers)
      .where(and(eq(customers.tenantId, tenant), condition))
      .limit(1);
    return row ? toCustomer(row) : null;
  }
}
