import type { RewardPolicyRegistry } from "@/domain/reward/RewardPolicyRegistry";
import type { DomainError } from "@/domain/shared/DomainError";
import { ok, type Result } from "@/domain/shared/Result";
import { TenantSettings, type TenantSettingsProps } from "@/domain/tenant/TenantSettings";
import { requireOwner, type StaffActor } from "../auth/StaffActor";
import type { TenantWriter } from "../ports/identity";

export class UpdateTenantSettings {
  constructor(
    private readonly tenants: TenantWriter,
    private readonly rewards: RewardPolicyRegistry,
  ) {}

  async execute(actor: StaffActor, props: TenantSettingsProps): Promise<Result<TenantSettingsProps, DomainError>> {
    const allowed = requireOwner(actor);
    if (!allowed.ok) return allowed;
    const settings = TenantSettings.create(props, this.rewards);
    if (!settings.ok) return settings;
    actor.tenant.reconfigure(settings.value);
    await this.tenants.save(actor.tenant);
    return ok(settings.value.props);
  }
}
