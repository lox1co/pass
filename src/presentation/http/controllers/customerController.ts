import { getRuntime } from "@/infrastructure/composition/runtime";
import { readSessionToken, writeSessionToken } from "../cookies";
import { jsonOk } from "../errors";
import { expectOk, tenantRoute } from "../route";
import { recoverySchema, registrationSchema } from "../schemas";
import { requireCustomer } from "../session";

export const registerCustomer = tenantRoute(async ({ tenant, body, clientIp }) => {
  const input = await body(registrationSchema);
  const { registerCustomer: useCase } = getRuntime().container;
  const { sessionToken } = expectOk(await useCase.execute({ ...input, tenant, clientIp }));
  await writeSessionToken("customer", tenant, sessionToken);
  return jsonOk({ registered: true }, 201);
});

export const getCard = tenantRoute(async ({ tenant }) => {
  const id = await requireCustomer(tenant);
  const card = expectOk(await getRuntime().container.getCustomerCard.execute(tenant, id));
  const token = await readSessionToken("customer", tenant);
  if (token) await writeSessionToken("customer", tenant, token);
  return jsonOk(card);
});

export const recoverCard = tenantRoute(async ({ tenant, body, clientIp }) => {
  const { token } = await body(recoverySchema);
  const { consumeRecoveryLink } = getRuntime().container;
  const { sessionToken } = expectOk(await consumeRecoveryLink.execute(tenant, token, clientIp));
  await writeSessionToken("customer", tenant, sessionToken);
  return jsonOk({ recovered: true });
});
