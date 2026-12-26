import { Customer } from "@/domain/customer/Customer";
import { CustomerQrToken } from "@/domain/customer/CustomerQrToken";
import { ReferralCodeNotFound } from "@/domain/customer/errors";
import type { PhoneNumber } from "@/domain/customer/PhoneNumber";
import { ReferralCode } from "@/domain/customer/ReferralCode";
import { StampCard } from "@/domain/loyalty/StampCard";
import { Referral } from "@/domain/referral/Referral";
import type { DomainError } from "@/domain/shared/DomainError";
import { customerId, referralId } from "@/domain/shared/ids";
import { err, ok, type Result } from "@/domain/shared/Result";
import type { Tenant } from "@/domain/tenant/Tenant";
import type { AttemptLimiter } from "../auth/AttemptLimiter";
import type { SessionIssuer } from "../auth/SessionService";
import type { CustomerLookupByReferralCode, CustomerWriter } from "../ports/customers";
import type { SessionStore } from "../ports/identity";
import type { ReferralTracker, StampWriter } from "../ports/loyalty";
import type { Clock, IdGenerator, PhoneNormalizer, TokenGenerator, UnitOfWork } from "../ports/services";

export interface RegistrationScope {
  readonly customers: CustomerLookupByReferralCode & CustomerWriter;
  readonly cards: StampWriter;
  readonly referrals: ReferralTracker;
  readonly sessions: SessionStore;
}

export interface RegisterCustomerInput {
  readonly tenant: Tenant;
  readonly name: string;
  readonly phone: string;
  readonly referralCode: string | null;
  readonly privacyAccepted: boolean;
  readonly clientIp: string;
}

const MAX_TOKEN_ATTEMPTS = 5;

export class RegisterCustomer {
  constructor(
    private readonly uow: UnitOfWork<RegistrationScope>,
    private readonly phones: PhoneNormalizer,
    private readonly sessions: SessionIssuer,
    private readonly limiter: AttemptLimiter,
    private readonly ids: IdGenerator,
    private readonly tokens: TokenGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(input: RegisterCustomerInput): Promise<Result<{ sessionToken: string }, DomainError>> {
    const allowed = await this.limiter.check({
      key: `register:${input.tenant.id}:${input.clientIp}`,
      limit: 40,
      windowSeconds: 3600,
    });
    if (!allowed.ok) return allowed;

    const phone = this.phones.normalize(input.phone, input.tenant.settings.props.countryCode);
    if (!phone.ok) return phone;

    return this.uow.run<{ sessionToken: string }, DomainError>(async (scope) => {
      const referrer = await this.findReferrer(scope, input);
      if (!referrer.ok) return referrer;
      const customer = await this.addCustomer(scope, input, phone.value, referrer.value);
      if (!customer.ok) return customer;
      return ok({ sessionToken: await this.sessions.forCustomer(scope.sessions, input.tenant, customer.value.id) });
    });
  }

  private async findReferrer(
    scope: RegistrationScope,
    input: RegisterCustomerInput,
  ): Promise<Result<Customer | null, DomainError>> {
    if (!input.referralCode?.trim()) return ok(null);
    const code = ReferralCode.create(input.referralCode);
    if (!code.ok) return code;
    const referrer = await scope.customers.findByReferralCode(input.tenant.id, code.value);
    return referrer ? ok(referrer) : err(new ReferralCodeNotFound());
  }

  private async addCustomer(
    scope: RegistrationScope,
    input: RegisterCustomerInput,
    phone: PhoneNumber,
    referrer: Customer | null,
  ): Promise<Result<Customer, DomainError>> {
    for (let attempt = 0; attempt < MAX_TOKEN_ATTEMPTS; attempt += 1) {
      const candidate = this.buildCustomer(input, phone);
      if (!candidate.ok) return candidate;
      const customer = candidate.value;
      const referral = referrer
        ? Referral.create(referralId(this.ids.next()), referrer, customer, this.clock.now())
        : null;
      if (referral && !referral.ok) return referral;

      const added = await scope.customers.add(customer);
      if (added.ok) {
        await scope.cards.open(StampCard.open(customer.tenantId, customer.id));
        if (referral) await scope.referrals.add(referral.value);
        return ok(customer);
      }
      if (added.error !== "TOKEN_COLLISION") return err(added.error);
    }
    throw new Error("No se pudo generar un código de invitación único.");
  }

  private buildCustomer(input: RegisterCustomerInput, phone: PhoneNumber): Result<Customer, DomainError> {
    return Customer.register({
      id: customerId(this.ids.next()),
      tenantId: input.tenant.id,
      name: input.name,
      phone,
      referralCode: ReferralCode.rehydrate(this.tokens.referralCode()),
      qrToken: CustomerQrToken.rehydrate(this.tokens.secret()),
      privacyAccepted: input.privacyAccepted,
      now: this.clock.now(),
    });
  }
}
