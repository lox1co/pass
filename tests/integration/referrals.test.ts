import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { errorCode, unwrap } from "../support/unwrap";
import { createScenario } from "./scenario";

const s = createScenario();
afterAll(() => s.pool.end());
beforeEach(() => s.clock.set("2026-03-15T15:00:00Z"));

const invite = async (shop: Awaited<ReturnType<typeof s.openShop>>, code: string, count: number) => {
  const guests = [];
  for (let i = 0; i < count; i += 1) guests.push(await s.register(shop.tenant, { code }));
  return guests;
};

describe("referidos", () => {
  it("otorga el bono con el primer sello del invitado y solo una vez", async () => {
    const shop = await s.openShop();
    const ana = await s.register(shop.tenant);
    const [luis] = await invite(shop, ana.code, 1);
    if (!luis) throw new Error("sin invitado");
    expect((await s.card(shop.tenant, ana)).referral).toMatchObject({ pending: 1, qualified: 0 });
    expect(unwrap(await s.stamp(shop.staff, luis))).toMatchObject({ balance: 1, referralBonus: 2 });
    s.clock.advanceMinutes(5);
    expect(unwrap(await s.stamp(shop.staff, luis)).referralBonus).toBeNull();
    expect((await s.card(shop.tenant, ana)).balance).toBe(2);
  });

  it("otorga solo lo que cabe en el tope y valida igualmente los siguientes", async () => {
    const shop = await s.openShop({ monthlyReferralStampCap: 3 });
    const ana = await s.register(shop.tenant);
    const bonuses = [];
    for (const guest of await invite(shop, ana.code, 3)) {
      bonuses.push(unwrap(await s.stamp(shop.staff, guest)).referralBonus);
    }
    expect(bonuses).toEqual([2, 1, 0]);
    expect(await s.card(shop.tenant, ana)).toMatchObject({
      balance: 3,
      referral: { grantedThisMonth: 3, qualified: 3, pending: 0 },
    });
  });

  it("reinicia el tope con el mes local del negocio, no con el de UTC", async () => {
    const shop = await s.openShop({ monthlyReferralStampCap: 2 });
    const ana = await s.register(shop.tenant);
    const [first, second, third] = await invite(shop, ana.code, 3);
    if (!first || !second || !third) throw new Error("faltan invitados");
    unwrap(await s.stamp(shop.staff, first));
    s.clock.set("2026-04-01T04:59:00Z");
    expect(unwrap(await s.stamp(shop.staff, second)).referralBonus).toBe(0);
    s.clock.set("2026-04-01T05:00:00Z");
    expect(unwrap(await s.stamp(shop.staff, third)).referralBonus).toBe(2);
  });

  it("respeta el tope con primeros sellos simultáneos", async () => {
    const shop = await s.openShop({ monthlyReferralStampCap: 5 });
    const ana = await s.register(shop.tenant);
    const guests = await invite(shop, ana.code, 8);
    const results = await Promise.all(guests.map((guest) => s.stamp(shop.staff, guest)));
    const granted = results.map((r) => unwrap(r).referralBonus ?? 0);
    expect(granted.reduce((a, b) => a + b, 0)).toBe(5);
    expect((await s.card(shop.tenant, ana)).balance).toBe(5);
  });

  it("no se bloquea con cadenas de invitados sellados a la vez", async () => {
    const shop = await s.openShop({ stampCooldownMinutes: 0 });
    const chain = [await s.register(shop.tenant)];
    for (let i = 0; i < 6; i += 1) chain.push(await s.register(shop.tenant, { code: chain.at(-1)?.code ?? "" }));
    const results = await Promise.all(chain.map((customer) => s.stamp(shop.staff, customer)));
    expect(results.every((r) => r.ok)).toBe(true);
  });

  it("bloquea auto-referidos, teléfonos duplicados en cualquier formato y códigos inexistentes", async () => {
    const { tenant } = await s.openShop();
    const ana = await s.register(tenant, { phone: "+51987654321" });
    expect(errorCode(await s.tryRegister(tenant, { phone: "987 654 321", code: ana.code }))).toBe("SELF_REFERRAL");
    expect(errorCode(await s.tryRegister(tenant, { phone: "987-654-321" }))).toBe("PHONE_ALREADY_REGISTERED");
    expect(errorCode(await s.tryRegister(tenant, { code: "ZZZZZZZ" }))).toBe("REFERRAL_CODE_NOT_FOUND");
  });

  it("crea una sola cuenta ante registros simultáneos del mismo teléfono", async () => {
    const { tenant } = await s.openShop();
    const results = await Promise.all(Array.from({ length: 6 }, () => s.tryRegister(tenant, { phone: "+51911111111" })));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => errorCode(r) === "PHONE_ALREADY_REGISTERED")).toHaveLength(5);
  });
});
