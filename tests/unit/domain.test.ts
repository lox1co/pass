import { describe, expect, it } from "vitest";
import { Customer } from "@/domain/customer/Customer";
import { CustomerQrToken } from "@/domain/customer/CustomerQrToken";
import { PhoneNumber } from "@/domain/customer/PhoneNumber";
import { ReferralCode } from "@/domain/customer/ReferralCode";
import type { StampAdded } from "@/domain/loyalty/LedgerEvent";
import { StampCard } from "@/domain/loyalty/StampCard";
import { MinimumIntervalCooldown } from "@/domain/loyalty/StampCooldownPolicy";
import { StampCount } from "@/domain/loyalty/StampCount";
import { CalendarMonth } from "@/domain/referral/CalendarMonth";
import { Referral } from "@/domain/referral/Referral";
import { MonthlyStampCapPolicy } from "@/domain/referral/ReferralCapPolicy";
import type { RewardPolicy } from "@/domain/reward/RewardPolicy";
import { RewardPolicyRegistry } from "@/domain/reward/RewardPolicyRegistry";
import { customerId, eventId, referralId, staffId, tenantId } from "@/domain/shared/ids";
import { ok } from "@/domain/shared/Result";
import { TenantSettings } from "@/domain/tenant/TenantSettings";
import { LibPhoneNumberNormalizer } from "@/infrastructure/phone/LibPhoneNumberNormalizer";
import { ScryptPasswordHasher, SecureTokenGenerator } from "@/infrastructure/security/crypto";
import { buildCustomer, NOW, settingsProps } from "../support/builders";
import { errorCode, unwrap } from "../support/unwrap";

const tenant = tenantId("t1");
const count = (n: number) => unwrap(StampCount.create(n));
const context = (id: string) => ({ eventId: eventId(id), staffId: staffId("s1"), now: NOW });
const cardWith = (balance: number) => StampCard.rehydrate(tenant, customerId("c1"), balance);
const registry = RewardPolicyRegistry.standard();
const freeCoffee = unwrap(registry.resolve("free_item", count(10), "Café"));

describe("value objects", () => {
  it.each([-1, 1.5, Number.NaN, Infinity])("StampCount rechaza %s", (value) => {
    expect(errorCode(StampCount.create(value))).toBe("INVALID_VALUE");
  });

  it("ReferralCode normaliza y rechaza caracteres ambiguos", () => {
    expect(unwrap(ReferralCode.create(" abc2345 ")).value).toBe("ABC2345");
    expect(errorCode(ReferralCode.create("ABC1O0I"))).toBe("INVALID_VALUE");
  });

  it("PhoneNumber solo acepta E.164", () => {
    expect(PhoneNumber.create("+51987654321").ok).toBe(true);
    expect(PhoneNumber.create("987654321").ok).toBe(false);
  });

  it("CustomerQrToken lee su propio payload y rechaza otros QR", () => {
    const token = unwrap(CustomerQrToken.create(new SecureTokenGenerator().secret()));
    expect(unwrap(CustomerQrToken.fromPayload(token.payload)).value).toBe(token.value);
    expect(CustomerQrToken.fromPayload("https://example.com").ok).toBe(false);
  });

  it("normaliza teléfonos según el país del negocio", () => {
    const phones = new LibPhoneNumberNormalizer();
    expect(unwrap(phones.normalize("987 654 321", "PE")).value).toBe("+51987654321");
    expect(unwrap(phones.normalize("+34 612 34 56 78", "PE")).value).toBe("+34612345678");
    expect(errorCode(phones.normalize("123", "PE"))).toBe("INVALID_VALUE");
    expect(errorCode(phones.normalize("987654321", "XX"))).toBe("INVALID_VALUE");
  });
});

describe("Customer", () => {
  it("exige aceptar la privacidad", () => {
    const ana = buildCustomer(tenant);
    const { id, name, phone, referralCode, qrToken } = ana;
    const input = { id, tenantId: tenant, name, phone, referralCode, qrToken, now: NOW };
    expect(errorCode(Customer.register({ ...input, privacyAccepted: false }))).toBe("PRIVACY_NOT_ACCEPTED");
  });
});

describe("StampCard", () => {
  it("bloquea durante la espera y permite justo al cumplirse", () => {
    const cooldown = new MinimumIntervalCooldown(5);
    const at = (ms: number) => ({ ...context("e"), idempotencyKey: "k", lastStampAt: new Date(NOW.getTime() - ms) });
    const early = cardWith(1).addPurchaseStamp(at(299_000), cooldown);
    expect(early).toMatchObject({ ok: false, error: { retryAfterSeconds: 1 } });
    expect(cardWith(1).addPurchaseStamp(at(300_000), cooldown).ok).toBe(true);
  });

  it("conserva los sobrantes al canjear", () => {
    const card = cardWith(12);
    const event = unwrap(card.redeem(freeCoffee, { ...context("e"), idempotencyKey: "k" }));
    expect(event).toMatchObject({ delta: -10, reward: { label: "Café gratis" } });
    expect(card.balance.value).toBe(2);
  });

  it("no cambia el saldo cuando rechaza un canje", () => {
    const card = cardWith(9);
    const result = card.redeem(freeCoffee, { ...context("e"), idempotencyKey: "k" });
    expect(result).toMatchObject({ ok: false, error: { missing: 1 } });
    expect(card.balance.value).toBe(9);
  });

  it("valida la anulación: titular, repetición, motivo y saldo", () => {
    const stamp: StampAdded = {
      ...context("e1"),
      id: eventId("e1"),
      tenantId: tenant,
      customerId: customerId("c1"),
      occurredAt: NOW,
      delta: 1,
      balanceAfter: count(1),
      type: "STAMP_ADDED",
      idempotencyKey: "k",
    };
    const ctx = { ...context("v"), reason: "Cliente equivocado", alreadyVoided: false };
    const foreign = StampCard.rehydrate(tenant, customerId("c2"), 5);
    expect(errorCode(foreign.voidStamp(stamp, ctx))).toBe("STAMP_NOT_FOUND");
    expect(errorCode(cardWith(1).voidStamp(stamp, { ...ctx, alreadyVoided: true }))).toBe("STAMP_ALREADY_VOIDED");
    expect(errorCode(cardWith(1).voidStamp(stamp, { ...ctx, reason: " " }))).toBe("INVALID_VALUE");
    expect(errorCode(cardWith(0).voidStamp(stamp, ctx))).toBe("STAMP_ALREADY_SPENT");
    expect(unwrap(cardWith(1).voidStamp(stamp, ctx))).toMatchObject({ delta: -1, voids: "e1" });
  });
});

describe("recompensas", () => {
  it("valida el porcentaje entre 1 y 100", () => {
    for (const value of ["0", "101", "12.5", "-5", "abc", ""]) {
      expect(errorCode(registry.resolve("percentage_discount", count(5), value))).toBe("INVALID_VALUE");
    }
    const half = unwrap(registry.resolve("percentage_discount", count(5), "50"));
    expect(half.describe().label).toBe("50% de descuento");
  });

  it("admite una recompensa nueva sin modificar la tarjeta", () => {
    const upgrade: RewardPolicy = {
      type: "size_upgrade",
      requiredStamps: count(3),
      canRedeem: (balance) => balance.covers(count(3)),
      describe: () => ({ type: "size_upgrade", value: "XL", label: "Tamaño XL" }),
    };
    const extended = new RewardPolicyRegistry({ size_upgrade: () => ok(upgrade) });
    const policy = unwrap(extended.resolve("size_upgrade", count(3), "XL"));
    const event = unwrap(cardWith(3).redeem(policy, { ...context("e"), idempotencyKey: "k" }));
    expect(event.reward.label).toBe("Tamaño XL");
    expect(errorCode(extended.resolve("free_item", count(3), "x"))).toBe("INVALID_VALUE");
  });
});

describe("referidos", () => {
  it.each([
    { cap: 6, used: 0, bonus: 2, granted: 2 },
    { cap: 6, used: 5, bonus: 2, granted: 1 },
    { cap: 6, used: 6, bonus: 2, granted: 0 },
    { cap: 6, used: 9, bonus: 2, granted: 0 },
    { cap: 0, used: 0, bonus: 2, granted: 0 },
  ])("con tope $cap y $used usados otorga $granted de $bonus", ({ cap, used, bonus, granted }) => {
    expect(new MonthlyStampCapPolicy(count(cap)).grantable(count(bonus), count(used)).value).toBe(granted);
  });

  it("calcula el mes en la zona horaria del negocio", () => {
    const instant = new Date("2026-04-01T04:59:59Z");
    expect(CalendarMonth.of(instant, "America/Lima").key).toBe("2026-03");
    expect(CalendarMonth.of(instant, "UTC").key).toBe("2026-04");
  });

  it("rechaza auto-referidos y referidos entre negocios", () => {
    const ana = buildCustomer(tenant);
    const alias = buildCustomer(tenant, { phone: ana.phone.value });
    const id = referralId("r1");
    expect(errorCode(Referral.create(id, ana, ana, NOW))).toBe("SELF_REFERRAL");
    expect(errorCode(Referral.create(id, ana, alias, NOW))).toBe("SELF_REFERRAL");
    expect(errorCode(Referral.create(id, ana, buildCustomer(tenantId("t2")), NOW))).toBe("CROSS_TENANT_REFERRAL");
  });
});

describe("ajustes del negocio", () => {
  it.each([
    { requiredStamps: 0 },
    { staffSessionHours: 721 },
    { recoveryLinkMinutes: 4 },
    { regularMinVisits: 1 },
    { primaryColor: "red" },
    { logoUrl: "javascript:alert(1)" },
    { timeZone: "Marte/Olimpo" },
    { rewardType: "desconocido" },
  ])("rechaza %o", (override) => {
    expect(errorCode(TenantSettings.create(settingsProps(override), registry))).toBe("INVALID_VALUE");
  });
});

describe("contraseñas", () => {
  it("verifica solo la contraseña correcta y tolera hashes corruptos", async () => {
    const hasher = new ScryptPasswordHasher();
    const hash = await hasher.hash("una-clave-larga");
    expect(await hasher.verify("una-clave-larga", hash)).toBe(true);
    expect(await hasher.verify("otra-clave", hash)).toBe(false);
    expect(await hasher.verify("x", "basura")).toBe(false);
    expect(await hasher.verify("x", ScryptPasswordHasher.DECOY_HASH)).toBe(false);
  });
});
