import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import type { UnitOfWork } from "@/application/ports/services";
import type { Customer } from "@/domain/customer/Customer";
import { InvalidValue } from "@/domain/shared/DomainError";
import { StampCard } from "@/domain/loyalty/StampCard";
import { MinimumIntervalCooldown } from "@/domain/loyalty/StampCooldownPolicy";
import { StampCount } from "@/domain/loyalty/StampCount";
import { CalendarMonth } from "@/domain/referral/CalendarMonth";
import { Referral } from "@/domain/referral/Referral";
import { eventId, referralId, type StaffId, type TenantId } from "@/domain/shared/ids";
import { err, ok } from "@/domain/shared/Result";
import { buildCustomer, NOW } from "../support/builders";
import type { MemoryRepositories } from "../support/memory";
import { unwrap } from "../support/unwrap";

type Contracts = { [K in keyof MemoryRepositories]: Pick<MemoryRepositories[K], keyof MemoryRepositories[K]> };

export interface ContractWorld {
  readonly repos: Contracts;
  readonly uow: UnitOfWork<Contracts>;
  readonly tenant: TenantId;
  readonly otherTenant: TenantId;
  readonly staff: StaffId;
}

const MARCH = CalendarMonth.fromKey("2026-03");

export const describeRepositoryContracts = (name: string, createWorld: () => Promise<ContractWorld>) => {
  describe(`contratos de repositorio: ${name}`, () => {
    let world: ContractWorld;
    beforeEach(async () => {
      world = await createWorld();
    });

    const enroll = async (tenant = world.tenant): Promise<Customer> => {
      const customer = buildCustomer(tenant);
      unwrap(await world.repos.customers.add(customer));
      await world.repos.cards.open(StampCard.open(tenant, customer.id));
      return customer;
    };

    const stamp = async (customer: Customer, at = NOW) => {
      const card = await world.repos.cards.lockCard(world.tenant, customer.id);
      if (!card) throw new Error("sin tarjeta");
      const event = unwrap(
        card.addPurchaseStamp(
          {
            eventId: eventId(randomUUID()),
            staffId: world.staff,
            now: at,
            idempotencyKey: randomUUID(),
            lastStampAt: null,
          },
          new MinimumIntervalCooldown(0),
        ),
      );
      await world.repos.cards.record(card, event);
      return { card, event };
    };

    it("encuentra al cliente por cada clave y devuelve null si no existe", async () => {
      const { customers } = world.repos;
      const ana = await enroll();
      expect((await customers.findById(world.tenant, ana.id))?.name).toBe(ana.name);
      expect((await customers.findByPhone(world.tenant, ana.phone))?.id).toBe(ana.id);
      expect((await customers.findByQr(world.tenant, ana.qrToken))?.id).toBe(ana.id);
      expect((await customers.findByReferralCode(world.tenant, ana.referralCode))?.id).toBe(ana.id);
      expect(await customers.findById(world.tenant, buildCustomer(world.tenant).id)).toBeNull();
    });

    it("no expone clientes, tarjetas ni eventos a otro negocio", async () => {
      const ana = await enroll();
      const { event } = await stamp(ana);
      const { customers, cards } = world.repos;
      expect(await customers.findById(world.otherTenant, ana.id)).toBeNull();
      expect(await customers.findByPhone(world.otherTenant, ana.phone)).toBeNull();
      expect(await customers.findByQr(world.otherTenant, ana.qrToken)).toBeNull();
      expect(await customers.findByReferralCode(world.otherTenant, ana.referralCode)).toBeNull();
      expect(await cards.lockCard(world.otherTenant, ana.id)).toBeNull();
      expect(await cards.findStamp(world.otherTenant, event.id)).toBeNull();
      expect(await cards.findByIdempotencyKey(world.otherTenant, event.idempotencyKey)).toBeNull();
    });

    it("rechaza teléfono y código duplicados solo dentro del mismo negocio", async () => {
      const ana = await enroll();
      const samePhone = await world.repos.customers.add(buildCustomer(world.tenant, { phone: ana.phone.value }));
      expect(samePhone).toMatchObject({ ok: false, error: { code: "PHONE_ALREADY_REGISTERED" } });
      const code = ana.referralCode.value;
      const sameCode = await world.repos.customers.add(buildCustomer(world.tenant, { referralCode: code }));
      expect(sameCode).toEqual({ ok: false, error: "TOKEN_COLLISION" });
      const elsewhere = buildCustomer(world.otherTenant, { phone: ana.phone.value, referralCode: code });
      expect((await world.repos.customers.add(elsewhere)).ok).toBe(true);
    });

    it("guarda eventos y saldo, e ignora sellos anulados al buscar el último", async () => {
      const { cards } = world.repos;
      const ana = await enroll();
      const first = await stamp(ana);
      const second = await stamp(ana, new Date(NOW.getTime() + 60_000));
      expect((await cards.findCard(world.tenant, ana.id))?.balance.value).toBe(2);
      expect(await cards.findByIdempotencyKey(world.tenant, first.event.idempotencyKey)).toEqual(first.event);

      const voided = second.card.voidStamp(second.event, {
        eventId: eventId(randomUUID()),
        staffId: world.staff,
        now: NOW,
        reason: "Cliente equivocado",
        alreadyVoided: false,
      });
      await cards.record(second.card, unwrap(voided));
      expect(await cards.isVoided(world.tenant, second.event.id)).toBe(true);
      expect(await cards.isVoided(world.tenant, first.event.id)).toBe(false);
      expect(await cards.lastStampAt(world.tenant, ana.id)).toEqual(NOW);
    });

    it("suma los bonos por mes y los libera al revertir", async () => {
      const { referrals, cards } = world.repos;
      const ana = await enroll();
      const luis = await enroll();
      const referral = unwrap(Referral.create(referralId(randomUUID()), ana, luis, NOW));
      await referrals.add(referral);
      expect(await referrals.totals(world.tenant, ana.id)).toEqual({ pending: 1, qualified: 0 });

      const { event } = await stamp(luis);
      const card = await cards.lockCard(world.tenant, ana.id);
      if (!card) throw new Error("sin tarjeta");
      const granted = StampCount.rehydrate(2);
      const context = { eventId: eventId(randomUUID()), staffId: world.staff, now: NOW, causedBy: event.id };
      const bonus = unwrap(card.addReferralBonus(granted, context));
      await cards.record(card, bonus);
      unwrap(referral.qualify({ granted, month: MARCH, byStamp: event.id, bonusEvent: bonus.id }));
      await referrals.save(referral);

      expect(await cards.findReferralBonus(world.tenant, bonus.id)).toEqual(bonus);
      expect((await referrals.grantedInMonth(world.tenant, ana.id, MARCH)).value).toBe(2);
      expect((await referrals.grantedInMonth(world.tenant, ana.id, CalendarMonth.fromKey("2026-04"))).value).toBe(0);
      expect((await referrals.grantedInMonth(world.otherTenant, ana.id, MARCH)).value).toBe(0);
      expect(await referrals.totals(world.tenant, ana.id)).toEqual({ pending: 0, qualified: 1 });

      unwrap(referral.revert());
      await referrals.save(referral);
      expect((await referrals.findByInvitee(world.tenant, luis.id))?.isPending).toBe(true);
      expect((await referrals.grantedInMonth(world.tenant, ana.id, MARCH)).value).toBe(0);
    });

    it("limita las sesiones a su negocio, su caducidad y su titular", async () => {
      const { sessions } = world.repos;
      const ana = await enroll();
      const tokenHash = randomUUID();
      const subject = { kind: "customer", id: ana.id } as const;
      const expiresAt = new Date(NOW.getTime() + 60_000);
      await sessions.open({ tokenHash, tenantId: world.tenant, subject, ttlSeconds: 60, expiresAt });
      expect((await sessions.findActive(world.tenant, tokenHash, NOW))?.subject).toEqual(subject);
      expect(await sessions.findActive(world.otherTenant, tokenHash, NOW)).toBeNull();
      expect(await sessions.findActive(world.tenant, tokenHash, expiresAt)).toBeNull();
      await sessions.closeAll(world.tenant, subject);
      expect(await sessions.findActive(world.tenant, tokenHash, NOW)).toBeNull();
    });

    it("consume cada enlace de recuperación una sola vez y sustituye el anterior", async () => {
      const { recovery } = world.repos;
      const ana = await enroll();
      const [oldHash, newHash] = [randomUUID(), randomUUID()];
      const expiresAt = new Date(NOW.getTime() + 60_000);
      await recovery.replace(world.tenant, ana.id, oldHash, expiresAt);
      await recovery.replace(world.tenant, ana.id, newHash, expiresAt);
      expect(await recovery.consume(world.tenant, oldHash, NOW)).toBeNull();
      expect(await recovery.consume(world.otherTenant, newHash, NOW)).toBeNull();
      expect(await recovery.consume(world.tenant, newHash, expiresAt)).toBeNull();
      await recovery.replace(world.tenant, ana.id, newHash, expiresAt);
      expect(await recovery.consume(world.tenant, newHash, NOW)).toBe(ana.id);
      expect(await recovery.consume(world.tenant, newHash, NOW)).toBeNull();
    });

    it("revierte la unidad de trabajo ante un error de negocio o una excepción", async () => {
      const ana = buildCustomer(world.tenant);
      const rejected = await world.uow.run(async (scope) => {
        unwrap(await scope.customers.add(ana));
        return err(new InvalidValue("x", "rechazado"));
      });
      expect(rejected).toMatchObject({ ok: false, error: { field: "x" } });
      const crashed = world.uow.run(async (scope) => {
        unwrap(await scope.customers.add(ana));
        throw new Error("fallo técnico");
      });
      await expect(crashed).rejects.toThrow("fallo técnico");
      expect(await world.repos.customers.findById(world.tenant, ana.id)).toBeNull();
      unwrap(await world.uow.run(async (scope) => ok(await scope.customers.add(ana))));
      expect(await world.repos.customers.findById(world.tenant, ana.id)).not.toBeNull();
    });
  });
};
