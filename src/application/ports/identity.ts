import type { EmailAlreadyUsed } from "@/domain/staff/errors";
import type { StaffMember } from "@/domain/staff/StaffMember";
import type { SlugAlreadyUsed } from "@/domain/tenant/errors";
import type { Tenant } from "@/domain/tenant/Tenant";
import type { CustomerId, StaffId, TenantId } from "@/domain/shared/ids";
import type { Result } from "@/domain/shared/Result";

export interface TenantReader {
  findBySlug(slug: string): Promise<Tenant | null>;
}

export interface TenantWriter {
  add(tenant: Tenant): Promise<Result<void, SlugAlreadyUsed>>;
  save(tenant: Tenant): Promise<void>;
}

export interface StaffReader {
  findStaffById(tenantId: TenantId, id: StaffId): Promise<StaffMember | null>;
  findStaffByEmail(tenantId: TenantId, email: string): Promise<StaffMember | null>;
  listStaff(tenantId: TenantId): Promise<readonly StaffMember[]>;
}

export interface StaffWriter {
  add(member: StaffMember): Promise<Result<void, EmailAlreadyUsed>>;
  save(member: StaffMember): Promise<void>;
}

export type SessionSubject =
  | { readonly kind: "customer"; readonly id: CustomerId }
  | { readonly kind: "staff"; readonly id: StaffId };

export interface Session {
  readonly tokenHash: string;
  readonly tenantId: TenantId;
  readonly subject: SessionSubject;
  readonly ttlSeconds: number;
  readonly expiresAt: Date;
}

export interface SessionStore {
  open(session: Session): Promise<void>;
  findActive(tenantId: TenantId, tokenHash: string, now: Date): Promise<Session | null>;
  extend(tenantId: TenantId, tokenHash: string, expiresAt: Date): Promise<void>;
  close(tenantId: TenantId, tokenHash: string): Promise<void>;
  closeAll(tenantId: TenantId, subject: SessionSubject): Promise<void>;
}

export interface RecoveryTokenStore {
  replace(tenantId: TenantId, customerId: CustomerId, tokenHash: string, expiresAt: Date): Promise<void>;
  consume(tenantId: TenantId, tokenHash: string, now: Date): Promise<CustomerId | null>;
}
