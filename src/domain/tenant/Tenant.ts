import type { TenantId } from "../shared/ids";
import type { TenantSettings } from "./TenantSettings";
import type { TenantSlug } from "./TenantSlug";

export class Tenant {
  private constructor(
    readonly id: TenantId,
    readonly slug: TenantSlug,
    private current: TenantSettings,
    readonly createdAt: Date,
  ) {}

  static create(id: TenantId, slug: TenantSlug, settings: TenantSettings, createdAt: Date): Tenant {
    return new Tenant(id, slug, settings, createdAt);
  }

  get settings(): TenantSettings {
    return this.current;
  }

  reconfigure(settings: TenantSettings): void {
    this.current = settings;
  }
}
