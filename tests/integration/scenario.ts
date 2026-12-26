import { randomUUID } from "node:crypto";
import type { StaffActor } from "@/application/auth/StaffActor";
import { type CustomerId, eventId } from "@/domain/shared/ids";
import type { Tenant } from "@/domain/tenant/Tenant";
import type { TenantSettingsProps } from "@/domain/tenant/TenantSettings";
import { createContainer } from "@/infrastructure/composition/container";
import { nextPhone, settingsProps } from "../support/builders";
import { FixedClock } from "../support/FixedClock";
import { unwrap } from "../support/unwrap";
import { openTestDatabase } from "./database";

const PASSWORD = "clave-de-prueba-1";

export interface TestCustomer {
  readonly id: CustomerId;
  readonly phone: string;
  readonly token: string;
  readonly code: string;
  readonly qr: string;
}

export const createScenario = () => {
  const { db, pool } = openTestDatabase();
  const clock = new FixedClock();
  const app = createContainer(db, clock);

  const login = async (tenant: Tenant, email: string): Promise<StaffActor> => {
    const input = { tenant, email, password: PASSWORD, clientIp: randomUUID() };
    const { sessionToken } = unwrap(await app.authenticateStaff.execute(input));
    const actor = await app.sessions.staffFrom(tenant, sessionToken);
    if (!actor) throw new Error("La sesión de personal no es válida.");
    return actor;
  };

  const openShop = async (overrides: Partial<TenantSettingsProps> = {}) => {
    const slug = `shop-${randomUUID().slice(0, 12)}`;
    const email = "duena@shop.example";
    const owner = { name: "Elena Dueña", email, password: PASSWORD };
    const tenant = unwrap(await app.createTenant.execute({ slug, settings: settingsProps(overrides), owner }));
    const ownerActor = await login(tenant, email);
    const staffEmail = "caja@shop.example";
    unwrap(await app.createStaff.execute(ownerActor, { name: "Rosa Caja", email: staffEmail, password: PASSWORD }));
    return { tenant, owner: ownerActor, staff: await login(tenant, staffEmail) };
  };

  const tryRegister = (tenant: Tenant, options: { phone?: string; code?: string; name?: string } = {}) =>
    app.registerCustomer.execute({
      tenant,
      name: options.name ?? "Cliente Prueba",
      phone: options.phone ?? nextPhone(),
      referralCode: options.code ?? null,
      privacyAccepted: true,
      clientIp: randomUUID(),
    });

  const register = async (tenant: Tenant, options: { phone?: string; code?: string } = {}): Promise<TestCustomer> => {
    const phone = options.phone ?? nextPhone();
    const { sessionToken } = unwrap(await tryRegister(tenant, { ...options, phone }));
    const id = await app.sessions.customerFrom(tenant, sessionToken);
    if (!id) throw new Error("La sesión de cliente no es válida.");
    const card = unwrap(await app.getCustomerCard.execute(tenant, id));
    return { id, phone, token: sessionToken, code: card.referral.code, qr: card.qrPayload };
  };

  const stamp = (actor: StaffActor, customer: TestCustomer, key: string = randomUUID()) =>
    app.addStamp.execute(actor, customer.id, key);

  const stampTimes = async (actor: StaffActor, customer: TestCustomer, times: number) => {
    for (let i = 0; i < times; i += 1) {
      unwrap(await stamp(actor, customer));
      clock.advanceMinutes(actor.tenant.settings.props.stampCooldownMinutes);
    }
  };

  const redeem = (actor: StaffActor, customer: TestCustomer, key: string = randomUUID()) =>
    app.redeemReward.execute(actor, customer.id, key);

  const voidStamp = (actor: StaffActor, id: string, reason = "Cliente equivocado") =>
    app.voidStamp.execute(actor, eventId(id), reason);

  const card = async (tenant: Tenant, customer: TestCustomer) =>
    unwrap(await app.getCustomerCard.execute(tenant, customer.id));

  const ledger = async (customer: TestCustomer) => {
    const { rows } = await pool.query<{ type: string; delta: number; balance_after: number }>(
      "SELECT type, delta, balance_after FROM ledger_events WHERE customer_id = $1 ORDER BY seq",
      [customer.id],
    );
    return rows;
  };

  return { app, clock, db, pool, openShop, login, tryRegister, register, stamp, stampTimes, redeem, voidStamp, card, ledger };
};
