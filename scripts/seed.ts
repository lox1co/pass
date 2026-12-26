import { randomUUID } from "node:crypto";
import type { StaffActor } from "@/application/auth/StaffActor";
import type { Clock } from "@/application/ports/services";
import { customerId } from "@/domain/shared/ids";
import type { Result } from "@/domain/shared/Result";
import type { Tenant } from "@/domain/tenant/Tenant";
import type { TenantSettingsProps } from "@/domain/tenant/TenantSettings";
import { type Container, createContainer } from "@/infrastructure/composition/container";
import { readConfig } from "@/infrastructure/composition/env";
import { connect } from "@/infrastructure/db/client";

const PASSWORD = "demo-aurora-2026";
const DAY_MS = 86_400_000;
const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]", "db"];

class DemoClock implements Clock {
  private offsetMs = 0;

  now(): Date {
    return new Date(Date.now() - this.offsetMs);
  }

  daysAgo(days: number): void {
    this.offsetMs = days * DAY_MS;
  }
}

const unwrap = <T, E>(result: Result<T, E>): T => {
  if (!result.ok) throw result.error;
  return result.value;
};

const AURORA: TenantSettingsProps = {
  name: "Café Aurora",
  primaryColor: "#c8452d",
  logoUrl: null,
  countryCode: "PE",
  timeZone: "America/Lima",
  privacyContact: "privacidad@cafeaurora.example",
  requiredStamps: 10,
  rewardType: "free_item",
  rewardValue: "Café",
  stampCooldownMinutes: 5,
  referralBonusStamps: 2,
  monthlyReferralStampCap: 6,
  regularMinVisits: 2,
  regularWindowDays: 30,
  customerSessionDays: 180,
  staffSessionHours: 12,
  recoveryLinkMinutes: 10,
};

const LUNA: TenantSettingsProps = {
  ...AURORA,
  name: "Panadería Luna",
  primaryColor: "#f2c14e",
  privacyContact: "privacidad@panaderialuna.example",
  requiredStamps: 6,
  rewardType: "percentage_discount",
  rewardValue: "20",
};

class DemoSeeder {
  constructor(
    private readonly app: Container,
    private readonly clock: DemoClock,
  ) {}

  async run(): Promise<void> {
    const aurora = await this.openShop("cafe-aurora", AURORA, "aurora");
    if (aurora) await this.fillAurora(aurora.tenant, aurora.owner);
    const luna = await this.openShop("panaderia-luna", LUNA, "luna");
    if (luna) {
      this.clock.daysAgo(20);
      await this.register(luna.tenant, "Ana Torres", "987654321");
    }
  }

  private async openShop(slug: string, settings: TenantSettingsProps, domain: string) {
    if ((await this.app.findTenant.execute(slug)).ok) {
      console.log(`${slug}: ya existe, sin cambios.`);
      return null;
    }
    this.clock.daysAgo(60);
    const email = `duena@${domain}.example`;
    const owner = { name: "Elena Vargas", email, password: PASSWORD };
    const tenant = unwrap(await this.app.createTenant.execute({ slug, settings, owner }));
    const actor = await this.login(tenant, email);
    const cashier = { name: "Rosa Quispe", email: `caja@${domain}.example`, password: PASSWORD };
    unwrap(await this.app.createStaff.execute(actor, cashier));
    console.log(`${slug}: creado.`);
    return { tenant, owner: actor };
  }

  private async login(tenant: Tenant, email: string): Promise<StaffActor> {
    const input = { tenant, email, password: PASSWORD, clientIp: "seed" };
    const { sessionToken } = unwrap(await this.app.authenticateStaff.execute(input));
    const actor = await this.app.sessions.staffFrom(tenant, sessionToken);
    await this.app.sessions.close(tenant, sessionToken);
    if (!actor) throw new Error("No se pudo iniciar la sesión del seed.");
    return actor;
  }

  private async register(tenant: Tenant, name: string, phone: string, referralCode: string | null = null) {
    const { sessionToken } = unwrap(
      await this.app.registerCustomer.execute({
        tenant,
        name,
        phone,
        referralCode,
        privacyAccepted: true,
        clientIp: "seed",
      }),
    );
    const id = await this.app.sessions.customerFrom(tenant, sessionToken);
    await this.app.sessions.close(tenant, sessionToken);
    if (!id) throw new Error("No se pudo registrar al cliente del seed.");
    const card = unwrap(await this.app.getCustomerCard.execute(tenant, id));
    return { id, code: card.referral.code };
  }

  private async stampOn(actor: StaffActor, id: string, days: readonly number[]): Promise<void> {
    for (const day of days) {
      this.clock.daysAgo(day);
      unwrap(await this.app.addStamp.execute(actor, customerId(id), randomUUID()));
    }
  }

  private async fillAurora(tenant: Tenant, actor: StaffActor): Promise<void> {
    this.clock.daysAgo(45);
    const ana = await this.register(tenant, "Ana Torres", "987654321");
    const bruno = await this.register(tenant, "Bruno Díaz", "987654322");
    this.clock.daysAgo(40);
    const carla = await this.register(tenant, "Carla Ríos", "987654323");

    await this.stampOn(actor, ana.id, [44, 39, 33, 27, 22, 16, 11, 6, 2]);
    await this.stampOn(actor, bruno.id, [43, 40, 36, 32, 29, 25, 21, 18, 14, 9, 5, 1]);
    await this.stampOn(actor, carla.id, [38, 24, 10]);

    this.clock.daysAgo(0.1);
    const guests = [
      await this.register(tenant, "Diego Salas", "987654324", carla.code),
      await this.register(tenant, "Fiorella Paz", "987654325", carla.code),
    ];
    await this.register(tenant, "Gino Ramos", "987654326", carla.code);
    for (const guest of guests) await this.stampOn(actor, guest.id, [0.05]);
    this.clock.daysAgo(0.02);
    await this.register(tenant, "Hugo Nuevo", "987654327");
  }
}

const config = readConfig();
if (process.env.NODE_ENV === "production" || !LOCAL_HOSTS.includes(new URL(config.database.url).hostname)) {
  console.error("El seed usa contraseñas públicas: solo se ejecuta en una base local y fuera de producción.");
  process.exit(1);
}
const { db, pool } = connect(config.database);
try {
  const clock = new DemoClock();
  await new DemoSeeder(createContainer(db, clock), clock).run();
  console.log(`Acceso: duena@aurora.example o caja@aurora.example, contraseña ${PASSWORD}`);
  console.log(`Portal: ${config.appUrl}/t/cafe-aurora`);
} finally {
  await pool.end();
}
