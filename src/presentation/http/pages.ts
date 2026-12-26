import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import type { StaffActor } from "@/application/auth/StaffActor";
import type { Tenant } from "@/domain/tenant/Tenant";
import { getRuntime } from "@/infrastructure/composition/runtime";
import { currentStaff } from "./session";

export const loadTenant = cache(async (slug: string): Promise<Tenant> => {
  const tenant = await getRuntime().container.findTenant.execute(slug);
  if (!tenant.ok) notFound();
  return tenant.value;
});

export const loadStaff = async (tenant: Tenant): Promise<StaffActor> => {
  const actor = await currentStaff(tenant);
  if (!actor) redirect(`/t/${tenant.slug.value}/login`);
  return actor;
};

export const loadOwner = async (tenant: Tenant): Promise<StaffActor> => {
  const actor = await loadStaff(tenant);
  if (actor.role !== "OWNER") redirect(`/t/${tenant.slug.value}/staff`);
  return actor;
};
