import { err, ok, type Result } from "@/domain/shared/Result";
import { TenantNotFound } from "@/domain/tenant/errors";
import type { Tenant } from "@/domain/tenant/Tenant";
import type { TenantReader } from "../ports/identity";

export class FindTenant {
  constructor(private readonly tenants: TenantReader) {}

  async execute(slug: string): Promise<Result<Tenant, TenantNotFound>> {
    const tenant = await this.tenants.findBySlug(slug);
    return tenant ? ok(tenant) : err(new TenantNotFound());
  }
}
