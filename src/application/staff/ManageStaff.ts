import type { DomainError } from "@/domain/shared/DomainError";
import { type StaffId, staffId } from "@/domain/shared/ids";
import { err, ok, type Result } from "@/domain/shared/Result";
import { StaffNotFound } from "@/domain/staff/errors";
import { type Role, StaffMember } from "@/domain/staff/StaffMember";
import { actorTenantId, requireOwner, type StaffActor } from "../auth/StaffActor";
import type { SessionStore, StaffReader, StaffWriter } from "../ports/identity";
import type { Clock, IdGenerator, PasswordHasher } from "../ports/services";

export interface StaffView {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly role: Role;
  readonly active: boolean;
}

const toView = (member: StaffMember): StaffView => {
  const { id, name, email, role, active } = member.snapshot;
  return { id, name, email, role, active };
};

export class ListStaff {
  constructor(private readonly staff: StaffReader) {}

  async execute(actor: StaffActor): Promise<Result<readonly StaffView[], DomainError>> {
    const allowed = requireOwner(actor);
    if (!allowed.ok) return allowed;
    return ok((await this.staff.listStaff(actorTenantId(actor))).map(toView));
  }
}

export class CreateStaff {
  constructor(
    private readonly staff: StaffWriter,
    private readonly passwords: PasswordHasher,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(
    actor: StaffActor,
    input: { readonly name: string; readonly email: string; readonly password: string },
  ): Promise<Result<StaffView, DomainError>> {
    const allowed = requireOwner(actor);
    if (!allowed.ok) return allowed;
    const password = StaffMember.validatePassword(input.password);
    if (!password.ok) return password;
    const member = StaffMember.hire({
      id: staffId(this.ids.next()),
      tenantId: actorTenantId(actor),
      name: input.name,
      email: input.email,
      passwordHash: await this.passwords.hash(password.value),
      role: "STAFF",
      createdAt: this.clock.now(),
    });
    if (!member.ok) return member;
    const added = await this.staff.add(member.value);
    return added.ok ? ok(toView(member.value)) : added;
  }
}

export class DeactivateStaff {
  constructor(
    private readonly reader: StaffReader,
    private readonly writer: StaffWriter,
    private readonly sessions: SessionStore,
  ) {}

  async execute(actor: StaffActor, id: StaffId): Promise<Result<StaffView, DomainError>> {
    const allowed = requireOwner(actor);
    if (!allowed.ok) return allowed;
    const tenantId = actorTenantId(actor);
    const member = await this.reader.findStaffById(tenantId, id);
    if (!member) return err(new StaffNotFound());
    const deactivated = member.deactivate();
    if (!deactivated.ok) return deactivated;
    await this.writer.save(member);
    await this.sessions.closeAll(tenantId, { kind: "staff", id });
    return ok(toView(member));
  }
}
