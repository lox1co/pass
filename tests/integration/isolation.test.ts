import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { errorCode, unwrap } from "../support/unwrap";
import { createScenario } from "./scenario";

const s = createScenario();
afterAll(() => s.pool.end());
beforeEach(() => s.clock.set("2026-03-15T15:00:00Z"));

describe("aislamiento entre negocios", () => {
  it("permite el mismo teléfono en dos negocios sin mezclar saldos", async () => {
    const [aurora, luna] = [await s.openShop(), await s.openShop()];
    const phone = "+51922222222";
    const inAurora = await s.register(aurora.tenant, { phone });
    const inLuna = await s.register(luna.tenant, { phone });
    unwrap(await s.stamp(aurora.staff, inAurora));
    expect((await s.card(aurora.tenant, inAurora)).balance).toBe(1);
    expect((await s.card(luna.tenant, inLuna)).balance).toBe(0);
  });

  it("impide operar sobre clientes, QR, sellos y códigos de otro negocio", async () => {
    const [aurora, luna] = [await s.openShop({ requiredStamps: 1 }), await s.openShop()];
    const ana = await s.register(aurora.tenant);
    const { eventId } = unwrap(await s.stamp(aurora.staff, ana));
    const { app } = s;
    expect(errorCode(await s.stamp(luna.staff, ana))).toBe("CUSTOMER_NOT_FOUND");
    expect(errorCode(await s.redeem(luna.staff, ana))).toBe("CUSTOMER_NOT_FOUND");
    expect(errorCode(await s.voidStamp(luna.owner, eventId))).toBe("STAMP_NOT_FOUND");
    expect(errorCode(await app.findCustomer.execute(luna.staff, { by: "qr", payload: ana.qr }))).toBe("CUSTOMER_NOT_FOUND");
    expect(errorCode(await app.findCustomer.execute(luna.staff, { by: "phone", phone: ana.phone }))).toBe("CUSTOMER_NOT_FOUND");
    expect(errorCode(await app.issueRecoveryLink.execute(luna.staff, ana.id))).toBe("CUSTOMER_NOT_FOUND");
    expect(errorCode(await app.deactivateStaff.execute(luna.owner, aurora.staff.id))).toBe("STAFF_NOT_FOUND");
    expect(errorCode(await s.tryRegister(luna.tenant, { code: ana.code }))).toBe("REFERRAL_CODE_NOT_FOUND");
    expect(await app.sessions.customerFrom(luna.tenant, ana.token)).toBeNull();
  });

  it("rechaza en la base un evento que mezcle dos negocios", async () => {
    const [aurora, luna] = [await s.openShop(), await s.openShop()];
    const ana = await s.register(aurora.tenant);
    const insert = s.pool.query(
      `INSERT INTO ledger_events (id, tenant_id, customer_id, staff_id, type, delta, balance_after, occurred_at, idempotency_key)
       VALUES ($1, $2, $3, $4, 'STAMP_ADDED', 1, 1, now(), $5)`,
      [randomUUID(), luna.tenant.id, ana.id, luna.staff.id, randomUUID()],
    );
    await expect(insert).rejects.toThrow("foreign key");
  });
});

describe("sesiones, roles y recuperación", () => {
  it("reserva al dueño el panel, los ajustes y el personal", async () => {
    const { staff, tenant } = await s.openShop();
    const { app } = s;
    expect(errorCode(await app.getDashboard.execute(staff, 30))).toBe("NOT_AUTHORIZED");
    expect(errorCode(await app.updateTenantSettings.execute(staff, tenant.settings.props))).toBe("NOT_AUTHORIZED");
    expect(errorCode(await app.listStaff.execute(staff))).toBe("NOT_AUTHORIZED");
    expect(errorCode(await app.deactivateStaff.execute(staff, staff.id))).toBe("NOT_AUTHORIZED");
  });

  it("corta el acceso del cajero desactivado y protege al dueño", async () => {
    const { tenant, owner, staff } = await s.openShop();
    const credentials = { tenant, email: "caja@shop.example", password: "clave-de-prueba-1", clientIp: "1.1.1.1" };
    const { sessionToken } = unwrap(await s.app.authenticateStaff.execute(credentials));
    unwrap(await s.app.deactivateStaff.execute(owner, staff.id));
    expect(await s.app.sessions.staffFrom(tenant, sessionToken)).toBeNull();
    expect(errorCode(await s.app.authenticateStaff.execute(credentials))).toBe("INVALID_CREDENTIALS");
    expect(errorCode(await s.app.deactivateStaff.execute(owner, owner.id))).toBe("CANNOT_DEACTIVATE_OWNER");
  });

  it("limita los intentos de contraseña", async () => {
    const { tenant } = await s.openShop();
    const input = { tenant, email: "duena@shop.example", password: "incorrecta", clientIp: "2.2.2.2" };
    for (let i = 0; i < 10; i += 1) {
      expect(errorCode(await s.app.authenticateStaff.execute(input))).toBe("INVALID_CREDENTIALS");
    }
    expect(errorCode(await s.app.authenticateStaff.execute(input))).toBe("TOO_MANY_ATTEMPTS");
  });

  it("respeta las duraciones configuradas y renueva la sesión del cliente con el uso", async () => {
    const { tenant, owner } = await s.openShop({ customerSessionDays: 10, staffSessionHours: 2 });
    const ana = await s.register(tenant);
    const { sessionToken } = unwrap(
      await s.app.authenticateStaff.execute({ tenant, email: "duena@shop.example", password: "clave-de-prueba-1", clientIp: "3" }),
    );
    expect(owner.role).toBe("OWNER");
    s.clock.advanceMinutes(121);
    expect(await s.app.sessions.staffFrom(tenant, sessionToken)).toBeNull();
    s.clock.advanceMinutes(8 * 1440);
    expect(await s.app.sessions.customerFrom(tenant, ana.token)).toBe(ana.id);
    s.clock.advanceMinutes(8 * 1440);
    expect(await s.app.sessions.customerFrom(tenant, ana.token)).toBe(ana.id);
    s.clock.advanceMinutes(11 * 1440);
    expect(await s.app.sessions.customerFrom(tenant, ana.token)).toBeNull();
  });

  it("abre la tarjeta una sola vez por enlace y cierra la sesión anterior", async () => {
    const { tenant, staff } = await s.openShop();
    const ana = await s.register(tenant);
    const { token } = unwrap(await s.app.issueRecoveryLink.execute(staff, ana.id));
    const attempts = await Promise.all([1, 2, 3].map(() => s.app.consumeRecoveryLink.execute(tenant, token, "4")));
    const winners = attempts.filter((r) => r.ok);
    expect(winners).toHaveLength(1);
    expect(await s.app.sessions.customerFrom(tenant, ana.token)).toBeNull();
    const [winner] = winners;
    expect(winner?.ok && (await s.app.sessions.customerFrom(tenant, winner.value.sessionToken))).toBe(ana.id);

    const second = unwrap(await s.app.issueRecoveryLink.execute(staff, ana.id));
    s.clock.advanceMinutes(10);
    expect(errorCode(await s.app.consumeRecoveryLink.execute(tenant, second.token, "4"))).toBe("RECOVERY_LINK_INVALID");
  });
});

describe("métricas", () => {
  it("cuenta visitas por día local, clientes fijos y recomendados sin los sellos anulados", async () => {
    const { tenant, staff, owner } = await s.openShop({ regularMinVisits: 2, regularWindowDays: 7 });
    const ana = await s.register(tenant);
    const luis = await s.register(tenant, { code: ana.code });
    s.clock.set("2026-03-14T04:30:00Z");
    unwrap(await s.stamp(staff, ana));
    s.clock.set("2026-03-15T15:00:00Z");
    unwrap(await s.stamp(staff, ana));
    unwrap(await s.stamp(staff, luis));
    s.clock.advanceMinutes(6);
    const mistake = unwrap(await s.stamp(staff, luis));
    unwrap(await s.voidStamp(owner, mistake.eventId));

    const view = unwrap(await s.app.getDashboard.execute(owner, 7));
    expect(view.daily).toHaveLength(7);
    expect(view.daily.filter((d) => d.visits > 0)).toEqual([
      { date: "2026-03-13", visits: 1 },
      { date: "2026-03-15", visits: 2 },
    ]);
    expect(view.totals).toEqual({
      visits: 3,
      redemptions: 0,
      bonusStamps: 2,
      newCustomers: 2,
      referredCustomers: 1,
      validatedReferrals: 1,
      totalCustomers: 2,
    });
    expect(view.regulars.count).toBe(1);
    expect(view.activity.find((a) => a.id === mistake.eventId)?.voided).toBe(true);
  });
});
