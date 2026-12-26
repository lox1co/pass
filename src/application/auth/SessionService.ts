import type { CustomerId, StaffId } from "@/domain/shared/ids";
import type { Tenant } from "@/domain/tenant/Tenant";
import type { SessionStore, SessionSubject, StaffReader } from "../ports/identity";
import type { Clock, TokenGenerator } from "../ports/services";
import type { StaffActor } from "./StaffActor";

const DAY_SECONDS = 86_400;

export class SessionIssuer {
  constructor(
    private readonly tokens: TokenGenerator,
    private readonly clock: Clock,
  ) {}

  forCustomer(store: SessionStore, tenant: Tenant, id: CustomerId): Promise<string> {
    const ttl = tenant.settings.props.customerSessionDays * DAY_SECONDS;
    return this.issue(store, tenant, { kind: "customer", id }, ttl);
  }

  forStaff(store: SessionStore, tenant: Tenant, id: StaffId): Promise<string> {
    return this.issue(store, tenant, { kind: "staff", id }, tenant.settings.props.staffSessionHours * 3600);
  }

  private async issue(store: SessionStore, tenant: Tenant, subject: SessionSubject, ttlSeconds: number) {
    const token = this.tokens.secret();
    await store.open({
      tokenHash: this.tokens.hash(token),
      tenantId: tenant.id,
      subject,
      ttlSeconds,
      expiresAt: new Date(this.clock.now().getTime() + ttlSeconds * 1000),
    });
    return token;
  }
}

export class SessionService {
  constructor(
    private readonly sessions: SessionStore,
    private readonly staff: StaffReader,
    private readonly tokens: TokenGenerator,
    private readonly clock: Clock,
  ) {}

  async customerFrom(tenant: Tenant, token: string | undefined): Promise<CustomerId | null> {
    const session = await this.find(tenant, token);
    if (session?.subject.kind !== "customer") return null;
    const now = this.clock.now().getTime();
    const remainingSeconds = (session.expiresAt.getTime() - now) / 1000;
    if (session.ttlSeconds - remainingSeconds > Math.min(DAY_SECONDS, session.ttlSeconds / 10)) {
      await this.sessions.extend(tenant.id, session.tokenHash, new Date(now + session.ttlSeconds * 1000));
    }
    return session.subject.id;
  }

  async staffFrom(tenant: Tenant, token: string | undefined): Promise<StaffActor | null> {
    const session = await this.find(tenant, token);
    if (session?.subject.kind !== "staff") return null;
    const member = await this.staff.findStaffById(tenant.id, session.subject.id);
    if (!member?.snapshot.active) return null;
    const { id, name, role } = member.snapshot;
    return { id, name, role, tenant };
  }

  async close(tenant: Tenant, token: string | undefined): Promise<void> {
    if (token) await this.sessions.close(tenant.id, this.tokens.hash(token));
  }

  private find(tenant: Tenant, token: string | undefined) {
    if (!token) return Promise.resolve(null);
    return this.sessions.findActive(tenant.id, this.tokens.hash(token), this.clock.now());
  }
}
