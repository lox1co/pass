import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { errorCode, unwrap } from "../support/unwrap";
import { createScenario } from "./scenario";

const s = createScenario();
afterAll(() => s.pool.end());
beforeEach(() => s.clock.set("2026-03-15T15:00:00Z"));

describe("marcado de sellos", () => {
  it("suma un sello, exige la espera y luego permite otro", async () => {
    const { tenant, staff } = await s.openShop();
    const ana = await s.register(tenant);
    expect(unwrap(await s.stamp(staff, ana)).balance).toBe(1);
    expect(errorCode(await s.stamp(staff, ana))).toBe("STAMP_COOLDOWN_ACTIVE");
    s.clock.advanceMinutes(5);
    expect(unwrap(await s.stamp(staff, ana)).balance).toBe(2);
  });

  it("devuelve el resultado original al repetir la clave de idempotencia", async () => {
    const { tenant, staff } = await s.openShop();
    const [ana, luis] = [await s.register(tenant), await s.register(tenant)];
    const key = randomUUID();
    const first = unwrap(await s.stamp(staff, ana, key));
    const repeated = unwrap(await s.stamp(staff, ana, key));
    expect(repeated.eventId).toBe(first.eventId);
    expect((await s.ledger(ana)).length).toBe(1);
    expect(errorCode(await s.stamp(staff, luis, key))).toBe("IDEMPOTENCY_KEY_REUSED");
  });

  it("solo acepta uno de varios sellos simultáneos", async () => {
    const { tenant, staff } = await s.openShop();
    const ana = await s.register(tenant);
    const results = await Promise.all(Array.from({ length: 8 }, () => s.stamp(staff, ana)));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect((await s.card(tenant, ana)).balance).toBe(1);
  });

  it("no pierde sellos simultáneos cuando no hay espera", async () => {
    const { tenant, staff } = await s.openShop({ stampCooldownMinutes: 0 });
    const ana = await s.register(tenant);
    await Promise.all(Array.from({ length: 8 }, () => s.stamp(staff, ana)));
    expect((await s.card(tenant, ana)).balance).toBe(8);
    expect((await s.ledger(ana)).map((e) => e.balance_after)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

describe("canje", () => {
  it("rechaza antes del umbral, canjea al alcanzarlo y conserva los sobrantes", async () => {
    const { tenant, staff } = await s.openShop({ requiredStamps: 3, stampCooldownMinutes: 0 });
    const ana = await s.register(tenant);
    await s.stampTimes(staff, ana, 2);
    expect(errorCode(await s.redeem(staff, ana))).toBe("INSUFFICIENT_STAMPS");
    await s.stampTimes(staff, ana, 3);
    expect(unwrap(await s.redeem(staff, ana))).toMatchObject({ balance: 2, rewardLabel: "Café gratis" });
  });

  it("audita quién canjeó y qué premio entregó aunque cambie la regla", async () => {
    const shop = await s.openShop({ requiredStamps: 1, rewardType: "percentage_discount", rewardValue: "20" });
    const ana = await s.register(shop.tenant);
    await s.stampTimes(shop.staff, ana, 1);
    unwrap(await s.redeem(shop.staff, ana));
    const props = { ...shop.tenant.settings.props, rewardType: "free_item", rewardValue: "Torta" };
    unwrap(await s.app.updateTenantSettings.execute(shop.owner, props));
    const { rows } = await s.pool.query("SELECT staff_id, reward, delta FROM ledger_events WHERE type = 'REWARD_REDEEMED' AND customer_id = $1", [ana.id]);
    expect(rows).toEqual([
      {
        staff_id: shop.staff.id,
        delta: -1,
        reward: { type: "percentage_discount", value: "20", label: "20% de descuento" },
      },
    ]);
  });

  it("entrega un único premio ante canjes simultáneos", async () => {
    const { tenant, staff } = await s.openShop({ requiredStamps: 3, stampCooldownMinutes: 0 });
    const ana = await s.register(tenant);
    await s.stampTimes(staff, ana, 4);
    const results = await Promise.all(Array.from({ length: 6 }, () => s.redeem(staff, ana)));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect((await s.card(tenant, ana)).balance).toBe(1);
  });
});

describe("anulación", () => {
  it("solo la hace el dueño, una vez, y permite volver a sellar de inmediato", async () => {
    const { tenant, staff, owner } = await s.openShop();
    const ana = await s.register(tenant);
    const { eventId } = unwrap(await s.stamp(staff, ana));
    expect(errorCode(await s.voidStamp(staff, eventId))).toBe("NOT_AUTHORIZED");
    expect(unwrap(await s.voidStamp(owner, eventId))).toEqual({ balance: 0, referralBonus: "none" });
    expect(errorCode(await s.voidStamp(owner, eventId))).toBe("STAMP_ALREADY_VOIDED");
    expect(unwrap(await s.stamp(staff, ana)).balance).toBe(1);
  });

  it("impide anular un sello ya gastado", async () => {
    const { tenant, staff, owner } = await s.openShop({ requiredStamps: 1 });
    const ana = await s.register(tenant);
    const { eventId } = unwrap(await s.stamp(staff, ana));
    unwrap(await s.redeem(staff, ana));
    expect(errorCode(await s.voidStamp(owner, eventId))).toBe("STAMP_ALREADY_SPENT");
  });

  it("revierte el bono, libera el cupo y lo vuelve a otorgar con el siguiente sello", async () => {
    const { tenant, staff, owner } = await s.openShop();
    const ana = await s.register(tenant);
    const luis = await s.register(tenant, { code: ana.code });
    const { eventId, referralBonus } = unwrap(await s.stamp(staff, luis));
    expect(referralBonus).toBe(2);
    expect(unwrap(await s.voidStamp(owner, eventId)).referralBonus).toBe("reverted");
    expect(await s.card(tenant, ana)).toMatchObject({ balance: 0, referral: { grantedThisMonth: 0, pending: 1 } });
    expect(unwrap(await s.stamp(staff, luis)).referralBonus).toBe(2);
    expect((await s.card(tenant, ana)).balance).toBe(2);
  });

  it("anula el sello pero conserva el bono si quien invitó ya lo gastó", async () => {
    const { tenant, staff, owner } = await s.openShop({ requiredStamps: 2 });
    const ana = await s.register(tenant);
    const luis = await s.register(tenant, { code: ana.code });
    const { eventId } = unwrap(await s.stamp(staff, luis));
    unwrap(await s.redeem(staff, ana));
    expect(unwrap(await s.voidStamp(owner, eventId))).toEqual({ balance: 0, referralBonus: "kept_already_spent" });
    expect(await s.card(tenant, ana)).toMatchObject({ balance: 0, referral: { grantedThisMonth: 2, qualified: 1 } });
    expect(unwrap(await s.stamp(staff, luis)).referralBonus).toBeNull();
  });

  it("no mezcla anulaciones simultáneas", async () => {
    const { tenant, staff, owner } = await s.openShop();
    const ana = await s.register(tenant);
    const { eventId } = unwrap(await s.stamp(staff, ana));
    const results = await Promise.all(Array.from({ length: 5 }, () => s.voidStamp(owner, eventId)));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
  });
});

describe("integridad del historial", () => {
  it("rechaza modificar, borrar o vaciar eventos", async () => {
    const { tenant, staff } = await s.openShop();
    const ana = await s.register(tenant);
    unwrap(await s.stamp(staff, ana));
    await expect(s.pool.query("UPDATE ledger_events SET delta = 5")).rejects.toThrow("inmutable");
    await expect(s.pool.query("DELETE FROM ledger_events")).rejects.toThrow("inmutable");
    const { rows } = await s.pool.query<{ definition: string }>(
      "SELECT pg_get_triggerdef(oid) AS definition FROM pg_trigger WHERE tgname = 'ledger_events_immutable'",
    );
    expect(rows[0]?.definition).toContain("TRUNCATE");
  });

  it("mantiene cada saldo igual a la suma de su historial", async () => {
    const { rows } = await s.pool.query(`
      SELECT c.customer_id FROM stamp_cards c
      LEFT JOIN ledger_events e ON e.tenant_id = c.tenant_id AND e.customer_id = c.customer_id
      GROUP BY c.tenant_id, c.customer_id, c.balance HAVING c.balance <> COALESCE(sum(e.delta), 0)`);
    expect(rows).toEqual([]);
  });
});
