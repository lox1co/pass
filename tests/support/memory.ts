import type {
  CustomerInsertFailure,
  CustomerLookupById,
  CustomerLookupByPhone,
  CustomerLookupByQr,
  CustomerLookupByReferralCode,
  CustomerWriter,
} from "@/application/ports/customers";
import type { RecoveryTokenStore, Session, SessionStore, SessionSubject } from "@/application/ports/identity";
import type { LedgerReader, ReferralTotals, ReferralTracker, StampReader, StampWriter } from "@/application/ports/loyalty";
import type { UnitOfWork } from "@/application/ports/services";
import type { Customer } from "@/domain/customer/Customer";
import type { CustomerQrToken } from "@/domain/customer/CustomerQrToken";
import { PhoneAlreadyRegistered } from "@/domain/customer/errors";
import type { PhoneNumber } from "@/domain/customer/PhoneNumber";
import type { ReferralCode } from "@/domain/customer/ReferralCode";
import type { LedgerEvent, ReferralBonusGranted, StampAdded } from "@/domain/loyalty/LedgerEvent";
import { StampCard } from "@/domain/loyalty/StampCard";
import { StampCount } from "@/domain/loyalty/StampCount";
import type { CalendarMonth } from "@/domain/referral/CalendarMonth";
import { Referral, type ReferralState } from "@/domain/referral/Referral";
import type { CustomerId, EventId, TenantId } from "@/domain/shared/ids";
import { err, ok, type Result } from "@/domain/shared/Result";

interface RecoveryRow {
  readonly tenant: TenantId;
  readonly customer: CustomerId;
  readonly hash: string;
  readonly expiresAt: Date;
}

export class MemoryState {
  customers: readonly Customer[] = [];
  balances: ReadonlyMap<string, number> = new Map();
  events: readonly LedgerEvent[] = [];
  referrals: ReadonlyMap<string, ReferralState> = new Map();
  sessions: readonly Session[] = [];
  recovery: readonly RecoveryRow[] = [];
}

const key = (tenant: TenantId, id: string) => `${tenant}/${id}`;

export class MemoryCustomers
  implements CustomerLookupById, CustomerLookupByPhone, CustomerLookupByQr, CustomerLookupByReferralCode, CustomerWriter
{
  constructor(private readonly state: MemoryState) {}

  findById(tenant: TenantId, id: CustomerId) {
    return this.find(tenant, (c) => c.id === id);
  }
  findByPhone(tenant: TenantId, phone: PhoneNumber) {
    return this.find(tenant, (c) => c.phone.equals(phone));
  }
  findByQr(tenant: TenantId, token: CustomerQrToken) {
    return this.find(tenant, (c) => c.qrToken.value === token.value);
  }
  findByReferralCode(tenant: TenantId, code: ReferralCode) {
    return this.find(tenant, (c) => c.referralCode.value === code.value);
  }

  async add(customer: Customer): Promise<Result<void, CustomerInsertFailure>> {
    if (await this.findByPhone(customer.tenantId, customer.phone)) return err(new PhoneAlreadyRegistered());
    const collides =
      (await this.findByReferralCode(customer.tenantId, customer.referralCode)) ??
      (await this.findByQr(customer.tenantId, customer.qrToken));
    if (collides) return err("TOKEN_COLLISION");
    this.state.customers = [...this.state.customers, customer];
    return ok(undefined);
  }

  private async find(tenant: TenantId, matches: (customer: Customer) => boolean): Promise<Customer | null> {
    return this.state.customers.find((c) => c.tenantId === tenant && matches(c)) ?? null;
  }
}

export class MemoryStamps implements StampReader, LedgerReader, StampWriter {
  constructor(private readonly state: MemoryState) {}

  async findCard(tenant: TenantId, customer: CustomerId): Promise<StampCard | null> {
    const balance = this.state.balances.get(key(tenant, customer));
    return balance === undefined ? null : StampCard.rehydrate(tenant, customer, balance);
  }
  lockCard(tenant: TenantId, customer: CustomerId) {
    return this.findCard(tenant, customer);
  }
  async open(card: StampCard): Promise<void> {
    this.setBalance(card);
  }
  async record(card: StampCard, event: LedgerEvent): Promise<void> {
    this.state.events = [...this.state.events, event];
    this.setBalance(card);
  }
  async lastStampAt(tenant: TenantId, customer: CustomerId): Promise<Date | null> {
    const stamp = this.inTenant(tenant).findLast(
      (e) => e.type === "STAMP_ADDED" && e.customerId === customer && !this.voided(tenant, e.id),
    );
    return stamp?.occurredAt ?? null;
  }
  async findByIdempotencyKey(tenant: TenantId, idempotencyKey: string): Promise<LedgerEvent | null> {
    return (
      this.inTenant(tenant).find((e) => "idempotencyKey" in e && e.idempotencyKey === idempotencyKey) ?? null
    );
  }
  async findStamp(tenant: TenantId, id: EventId): Promise<StampAdded | null> {
    const event = this.inTenant(tenant).find((e) => e.id === id);
    return event?.type === "STAMP_ADDED" ? event : null;
  }
  async findReferralBonus(tenant: TenantId, id: EventId): Promise<ReferralBonusGranted | null> {
    const event = this.inTenant(tenant).find((e) => e.id === id);
    return event?.type === "REFERRAL_BONUS" ? event : null;
  }
  async isVoided(tenant: TenantId, id: EventId): Promise<boolean> {
    return this.voided(tenant, id);
  }

  private voided(tenant: TenantId, id: EventId): boolean {
    return this.inTenant(tenant).some((e) => "voids" in e && e.voids === id);
  }
  private inTenant(tenant: TenantId): readonly LedgerEvent[] {
    return this.state.events.filter((e) => e.tenantId === tenant);
  }
  private setBalance(card: StampCard): void {
    this.state.balances = new Map(this.state.balances).set(key(card.tenantId, card.customerId), card.balance.value);
  }
}

export class MemoryReferrals implements ReferralTracker {
  constructor(private readonly state: MemoryState) {}

  async add(referral: Referral): Promise<void> {
    const { tenantId, inviteeId } = referral.snapshot;
    this.state.referrals = new Map(this.state.referrals).set(key(tenantId, inviteeId), referral.snapshot);
  }
  save(referral: Referral): Promise<void> {
    return this.add(referral);
  }
  async findByInvitee(tenant: TenantId, invitee: CustomerId): Promise<Referral | null> {
    const state = this.state.referrals.get(key(tenant, invitee));
    return state ? Referral.rehydrate(state) : null;
  }
  async grantedInMonth(tenant: TenantId, referrer: CustomerId, month: CalendarMonth): Promise<StampCount> {
    return this.by(tenant, referrer)
      .filter((r) => r.qualification?.month.equals(month))
      .reduce((total, r) => total.plus(r.qualification?.granted ?? StampCount.ZERO), StampCount.ZERO);
  }
  async totals(tenant: TenantId, referrer: CustomerId): Promise<ReferralTotals> {
    const all = this.by(tenant, referrer);
    const qualified = all.filter((r) => r.qualification !== null).length;
    return { pending: all.length - qualified, qualified };
  }

  private by(tenant: TenantId, referrer: CustomerId): ReferralState[] {
    return [...this.state.referrals.values()].filter((r) => r.tenantId === tenant && r.referrerId === referrer);
  }
}

export class MemorySessions implements SessionStore {
  constructor(private readonly state: MemoryState) {}

  async open(session: Session): Promise<void> {
    this.state.sessions = [...this.state.sessions, session];
  }
  async findActive(tenant: TenantId, hash: string, now: Date): Promise<Session | null> {
    return (
      this.state.sessions.find((s) => s.tenantId === tenant && s.tokenHash === hash && s.expiresAt > now) ?? null
    );
  }
  async extend(tenant: TenantId, hash: string, expiresAt: Date): Promise<void> {
    this.state.sessions = this.state.sessions.map((s) =>
      s.tenantId === tenant && s.tokenHash === hash ? { ...s, expiresAt } : s,
    );
  }
  async close(tenant: TenantId, hash: string): Promise<void> {
    this.state.sessions = this.state.sessions.filter((s) => s.tenantId !== tenant || s.tokenHash !== hash);
  }
  async closeAll(tenant: TenantId, subject: SessionSubject): Promise<void> {
    this.state.sessions = this.state.sessions.filter(
      (s) => s.tenantId !== tenant || s.subject.kind !== subject.kind || s.subject.id !== subject.id,
    );
  }
}

export class MemoryRecovery implements RecoveryTokenStore {
  constructor(private readonly state: MemoryState) {}

  async replace(tenant: TenantId, customer: CustomerId, hash: string, expiresAt: Date): Promise<void> {
    const others = this.state.recovery.filter((r) => r.tenant !== tenant || r.customer !== customer);
    this.state.recovery = [...others, { tenant, customer, hash, expiresAt }];
  }
  async consume(tenant: TenantId, hash: string, now: Date): Promise<CustomerId | null> {
    const row = this.state.recovery.find((r) => r.tenant === tenant && r.hash === hash && r.expiresAt > now);
    this.state.recovery = this.state.recovery.filter((r) => r !== row);
    return row?.customer ?? null;
  }
}

export const memoryRepositories = (state: MemoryState) => ({
  customers: new MemoryCustomers(state),
  cards: new MemoryStamps(state),
  referrals: new MemoryReferrals(state),
  sessions: new MemorySessions(state),
  recovery: new MemoryRecovery(state),
});

export type MemoryRepositories = ReturnType<typeof memoryRepositories>;

export class MemoryUnitOfWork implements UnitOfWork<MemoryRepositories> {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly state: MemoryState) {}

  run<T, E>(work: (scope: MemoryRepositories) => Promise<Result<T, E>>): Promise<Result<T, E>> {
    const next = this.queue.then(() => this.attempt(work));
    this.queue = next.catch(() => undefined);
    return next;
  }

  private async attempt<T, E>(work: (scope: MemoryRepositories) => Promise<Result<T, E>>): Promise<Result<T, E>> {
    const backup = { ...this.state };
    try {
      const result = await work(memoryRepositories(this.state));
      if (!result.ok) Object.assign(this.state, backup);
      return result;
    } catch (error) {
      Object.assign(this.state, backup);
      throw error;
    }
  }
}
