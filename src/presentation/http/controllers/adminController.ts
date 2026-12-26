import { eventId, staffId } from "@/domain/shared/ids";
import { getRuntime } from "@/infrastructure/composition/runtime";
import { jsonOk } from "../errors";
import { expectOk, tenantRoute } from "../route";
import { dashboardDaysSchema, settingsSchema, staffIdSchema, staffSchema, voidSchema } from "../schemas";
import { requireStaff } from "../session";

export const getDashboard = tenantRoute(async ({ tenant, request }) => {
  const actor = await requireStaff(tenant);
  const days = dashboardDaysSchema.parse(new URL(request.url).searchParams.get("days") ?? "30");
  return jsonOk(expectOk(await getRuntime().container.getDashboard.execute(actor, days)));
});

export const voidStamp = tenantRoute(async ({ tenant, body }) => {
  const actor = await requireStaff(tenant);
  const { stampId, reason } = await body(voidSchema);
  return jsonOk(expectOk(await getRuntime().container.voidStamp.execute(actor, eventId(stampId), reason)), 201);
});

export const updateSettings = tenantRoute(async ({ tenant, body }) => {
  const actor = await requireStaff(tenant);
  const props = await body(settingsSchema);
  return jsonOk(expectOk(await getRuntime().container.updateTenantSettings.execute(actor, props)));
});

export const createStaff = tenantRoute(async ({ tenant, body }) => {
  const actor = await requireStaff(tenant);
  const input = await body(staffSchema);
  return jsonOk(expectOk(await getRuntime().container.createStaff.execute(actor, input)), 201);
});

export const deactivateStaff = tenantRoute<{ slug: string; id: string }>(async ({ tenant, params }) => {
  const actor = await requireStaff(tenant);
  const id = staffId(staffIdSchema.parse(params.id));
  return jsonOk(expectOk(await getRuntime().container.deactivateStaff.execute(actor, id)));
});
