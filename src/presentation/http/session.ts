import type { StaffActor } from "@/application/auth/StaffActor";
import type { CustomerId } from "@/domain/shared/ids";
import { NotAuthenticated } from "@/domain/staff/errors";
import type { Tenant } from "@/domain/tenant/Tenant";
import { getRuntime } from "@/infrastructure/composition/runtime";
import { readSessionToken } from "./cookies";

export const currentStaff = async (tenant: Tenant): Promise<StaffActor | null> =>
  getRuntime().container.sessions.staffFrom(tenant, await readSessionToken("staff", tenant));

export const currentCustomer = async (tenant: Tenant): Promise<CustomerId | null> =>
  getRuntime().container.sessions.customerFrom(tenant, await readSessionToken("customer", tenant));

export const requireStaff = async (tenant: Tenant): Promise<StaffActor> => {
  const actor = await currentStaff(tenant);
  if (!actor) throw new NotAuthenticated();
  return actor;
};

export const requireCustomer = async (tenant: Tenant): Promise<CustomerId> => {
  const id = await currentCustomer(tenant);
  if (!id) throw new NotAuthenticated();
  return id;
};
