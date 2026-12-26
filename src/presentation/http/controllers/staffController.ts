import { customerId } from "@/domain/shared/ids";
import { getRuntime } from "@/infrastructure/composition/runtime";
import { clearSessionToken, readSessionToken, writeSessionToken } from "../cookies";
import { jsonOk } from "../errors";
import { expectOk, tenantRoute } from "../route";
import { loginSchema, lookupSchema, loyaltyActionSchema, recoveryLinkSchema } from "../schemas";
import { requireStaff } from "../session";

export const login = tenantRoute(async ({ tenant, body, clientIp }) => {
  const credentials = await body(loginSchema);
  const { authenticateStaff } = getRuntime().container;
  const { sessionToken, role } = expectOk(await authenticateStaff.execute({ ...credentials, tenant, clientIp }));
  await writeSessionToken("staff", tenant, sessionToken);
  return jsonOk({ role });
});

export const logout = tenantRoute(async ({ tenant }) => {
  await getRuntime().container.sessions.close(tenant, await readSessionToken("staff", tenant));
  await clearSessionToken("staff", tenant);
  return jsonOk({ closed: true });
});

export const lookupCustomer = tenantRoute(async ({ tenant, body }) => {
  const actor = await requireStaff(tenant);
  const query = await body(lookupSchema);
  return jsonOk(expectOk(await getRuntime().container.findCustomer.execute(actor, query)));
});

export const addStamp = tenantRoute(async ({ tenant, body }) => {
  const actor = await requireStaff(tenant);
  const input = await body(loyaltyActionSchema);
  const { addStamp: useCase } = getRuntime().container;
  return jsonOk(expectOk(await useCase.execute(actor, customerId(input.customerId), input.idempotencyKey)), 201);
});

export const redeemReward = tenantRoute(async ({ tenant, body }) => {
  const actor = await requireStaff(tenant);
  const input = await body(loyaltyActionSchema);
  const { redeemReward: useCase } = getRuntime().container;
  return jsonOk(expectOk(await useCase.execute(actor, customerId(input.customerId), input.idempotencyKey)), 201);
});

export const issueRecoveryLink = tenantRoute(async ({ tenant, body }) => {
  const actor = await requireStaff(tenant);
  const input = await body(recoveryLinkSchema);
  const { container, config } = getRuntime();
  const { token, expiresAt } = expectOk(
    await container.issueRecoveryLink.execute(actor, customerId(input.customerId)),
  );
  const url = `${config.appUrl}/t/${tenant.slug.value}/recover/${token}`;
  return jsonOk({ qrSvg: await container.qr.toSvg(url), expiresAt: expiresAt.toISOString() }, 201);
});
