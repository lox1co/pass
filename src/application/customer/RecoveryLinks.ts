import { CustomerNotFound, RecoveryLinkInvalid } from "@/domain/customer/errors";
import type { DomainError } from "@/domain/shared/DomainError";
import type { CustomerId } from "@/domain/shared/ids";
import { err, ok, type Result } from "@/domain/shared/Result";
import type { Tenant } from "@/domain/tenant/Tenant";
import type { AttemptLimiter } from "../auth/AttemptLimiter";
import type { SessionIssuer } from "../auth/SessionService";
import { actorTenantId, type StaffActor } from "../auth/StaffActor";
import type { CustomerLookupById } from "../ports/customers";
import type { RecoveryTokenStore, SessionStore } from "../ports/identity";
import type { Clock, TokenGenerator, UnitOfWork } from "../ports/services";

export interface RecoveryLink {
  readonly token: string;
  readonly expiresAt: Date;
}

export class IssueRecoveryLink {
  constructor(
    private readonly customers: CustomerLookupById,
    private readonly recovery: RecoveryTokenStore,
    private readonly tokens: TokenGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(actor: StaffActor, id: CustomerId): Promise<Result<RecoveryLink, CustomerNotFound>> {
    const tenantId = actorTenantId(actor);
    const customer = await this.customers.findById(tenantId, id);
    if (!customer) return err(new CustomerNotFound());
    const token = this.tokens.secret();
    const lifetime = actor.tenant.settings.props.recoveryLinkMinutes * 60_000;
    const expiresAt = new Date(this.clock.now().getTime() + lifetime);
    await this.recovery.replace(tenantId, customer.id, this.tokens.hash(token), expiresAt);
    return ok({ token, expiresAt });
  }
}

export interface RecoveryScope {
  readonly recovery: RecoveryTokenStore;
  readonly sessions: SessionStore;
}

export class ConsumeRecoveryLink {
  constructor(
    private readonly uow: UnitOfWork<RecoveryScope>,
    private readonly sessions: SessionIssuer,
    private readonly limiter: AttemptLimiter,
    private readonly tokens: TokenGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(
    tenant: Tenant,
    token: string,
    clientIp: string,
  ): Promise<Result<{ sessionToken: string }, DomainError>> {
    const allowed = await this.limiter.check({
      key: `recover:${tenant.id}:${clientIp}`,
      limit: 30,
      windowSeconds: 600,
    });
    if (!allowed.ok) return allowed;
    return this.uow.run<{ sessionToken: string }, DomainError>(async (scope) => {
      const id = await scope.recovery.consume(tenant.id, this.tokens.hash(token), this.clock.now());
      if (!id) return err(new RecoveryLinkInvalid());
      await scope.sessions.closeAll(tenant.id, { kind: "customer", id });
      return ok({ sessionToken: await this.sessions.forCustomer(scope.sessions, tenant, id) });
    });
  }
}
