import { eq } from "drizzle-orm";
import type { TenantReader, TenantWriter } from "@/application/ports/identity";
import type { RewardPolicyRegistry } from "@/domain/reward/RewardPolicyRegistry";
import { tenantId } from "@/domain/shared/ids";
import { err, ok, type Result } from "@/domain/shared/Result";
import { SlugAlreadyUsed } from "@/domain/tenant/errors";
import { Tenant } from "@/domain/tenant/Tenant";
import { TenantSettings } from "@/domain/tenant/TenantSettings";
import { TenantSlug } from "@/domain/tenant/TenantSlug";
import type { Database } from "../client";
import { tenants } from "../schema";

export class PgTenantRepository implements TenantReader, TenantWriter {
  constructor(
    private readonly db: Database,
    private readonly rewards: RewardPolicyRegistry,
  ) {}

  async findBySlug(slug: string): Promise<Tenant | null> {
    const [row] = await this.db.select().from(tenants).where(eq(tenants.slug, slug));
    if (!row) return null;
    const { id, slug: storedSlug, createdAt, ...props } = row;
    const settings = TenantSettings.create(props, this.rewards);
    if (!settings.ok) throw settings.error;
    return Tenant.create(tenantId(id), TenantSlug.rehydrate(storedSlug), settings.value, createdAt);
  }

  async add(tenant: Tenant): Promise<Result<void, SlugAlreadyUsed>> {
    const inserted = await this.db
      .insert(tenants)
      .values({ id: tenant.id, slug: tenant.slug.value, createdAt: tenant.createdAt, ...tenant.settings.props })
      .onConflictDoNothing({ target: tenants.slug })
      .returning({ id: tenants.id });
    return inserted.length > 0 ? ok(undefined) : err(new SlugAlreadyUsed());
  }

  async save(tenant: Tenant): Promise<void> {
    await this.db.update(tenants).set(tenant.settings.props).where(eq(tenants.id, tenant.id));
  }
}
