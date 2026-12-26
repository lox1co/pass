import type { StaffId, TenantId } from "@/domain/shared/ids";
import { err, ok, type Result } from "@/domain/shared/Result";
import { NotAuthorized } from "@/domain/staff/errors";
import type { Role } from "@/domain/staff/StaffMember";
import type { Tenant } from "@/domain/tenant/Tenant";

export interface StaffActor {
  readonly id: StaffId;
  readonly name: string;
  readonly role: Role;
  readonly tenant: Tenant;
}

export const actorTenantId = (actor: StaffActor): TenantId => actor.tenant.id;

export const requireOwner = (actor: StaffActor): Result<void, NotAuthorized> =>
  actor.role === "OWNER" ? ok(undefined) : err(new NotAuthorized());
