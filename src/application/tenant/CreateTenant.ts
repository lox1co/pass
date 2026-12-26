import type { RewardPolicyRegistry } from "@/domain/reward/RewardPolicyRegistry";
import type { DomainError } from "@/domain/shared/DomainError";
import { staffId, tenantId } from "@/domain/shared/ids";
import { ok, type Result } from "@/domain/shared/Result";
import { StaffMember } from "@/domain/staff/StaffMember";
import { Tenant } from "@/domain/tenant/Tenant";
import { TenantSettings, type TenantSettingsProps } from "@/domain/tenant/TenantSettings";
import { TenantSlug } from "@/domain/tenant/TenantSlug";
import type { StaffWriter, TenantWriter } from "../ports/identity";
import type { Clock, IdGenerator, PasswordHasher, UnitOfWork } from "../ports/services";

export interface CreateTenantScope {
  readonly tenants: TenantWriter;
  readonly staff: StaffWriter;
}

export interface CreateTenantInput {
  readonly slug: string;
  readonly settings: TenantSettingsProps;
  readonly owner: { readonly name: string; readonly email: string; readonly password: string };
}

export class CreateTenant {
  constructor(
    private readonly uow: UnitOfWork<CreateTenantScope>,
    private readonly rewards: RewardPolicyRegistry,
    private readonly passwords: PasswordHasher,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(input: CreateTenantInput): Promise<Result<Tenant, DomainError>> {
    const slug = TenantSlug.create(input.slug);
    if (!slug.ok) return slug;
    const settings = TenantSettings.create(input.settings, this.rewards);
    if (!settings.ok) return settings;
    const password = StaffMember.validatePassword(input.owner.password);
    if (!password.ok) return password;

    const now = this.clock.now();
    const tenant = Tenant.create(tenantId(this.ids.next()), slug.value, settings.value, now);
    const owner = StaffMember.hire({
      id: staffId(this.ids.next()),
      tenantId: tenant.id,
      name: input.owner.name,
      email: input.owner.email,
      passwordHash: await this.passwords.hash(password.value),
      role: "OWNER",
      createdAt: now,
    });
    if (!owner.ok) return owner;

    return this.uow.run<Tenant, DomainError>(async (scope) => {
      const added = await scope.tenants.add(tenant);
      if (!added.ok) return added;
      const hired = await scope.staff.add(owner.value);
      return hired.ok ? ok(tenant) : hired;
    });
  }
}
