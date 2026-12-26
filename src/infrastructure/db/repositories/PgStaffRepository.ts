import { and, asc, eq, type SQL } from "drizzle-orm";
import type { StaffReader, StaffWriter } from "@/application/ports/identity";
import { staffId, type StaffId, tenantId, type TenantId } from "@/domain/shared/ids";
import { err, ok, type Result } from "@/domain/shared/Result";
import { EmailAlreadyUsed } from "@/domain/staff/errors";
import { StaffMember } from "@/domain/staff/StaffMember";
import type { Database } from "../client";
import { staffMembers } from "../schema";

export class PgStaffRepository implements StaffReader, StaffWriter {
  constructor(private readonly db: Database) {}

  async findStaffById(tenant: TenantId, id: StaffId): Promise<StaffMember | null> {
    return (await this.find(tenant, eq(staffMembers.id, id)))[0] ?? null;
  }

  async findStaffByEmail(tenant: TenantId, email: string): Promise<StaffMember | null> {
    return (await this.find(tenant, eq(staffMembers.email, email)))[0] ?? null;
  }

  listStaff(tenant: TenantId): Promise<readonly StaffMember[]> {
    return this.find(tenant);
  }

  async add(member: StaffMember): Promise<Result<void, EmailAlreadyUsed>> {
    const inserted = await this.db
      .insert(staffMembers)
      .values(member.snapshot)
      .onConflictDoNothing({ target: [staffMembers.tenantId, staffMembers.email] })
      .returning({ id: staffMembers.id });
    return inserted.length > 0 ? ok(undefined) : err(new EmailAlreadyUsed());
  }

  async save(member: StaffMember): Promise<void> {
    const { id, tenantId: tenant, name, passwordHash, active } = member.snapshot;
    await this.db
      .update(staffMembers)
      .set({ name, passwordHash, active })
      .where(and(eq(staffMembers.tenantId, tenant), eq(staffMembers.id, id)));
  }

  private async find(tenant: TenantId, condition?: SQL): Promise<StaffMember[]> {
    const rows = await this.db
      .select()
      .from(staffMembers)
      .where(and(eq(staffMembers.tenantId, tenant), condition))
      .orderBy(asc(staffMembers.createdAt), asc(staffMembers.email));
    return rows.map((row) =>
      StaffMember.rehydrate({ ...row, id: staffId(row.id), tenantId: tenantId(row.tenantId) }),
    );
  }
}
