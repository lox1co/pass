import type { Customer } from "@/domain/customer/Customer";
import { CustomerQrToken } from "@/domain/customer/CustomerQrToken";
import { CustomerNotFound } from "@/domain/customer/errors";
import type { DomainError } from "@/domain/shared/DomainError";
import { err, ok, type Result } from "@/domain/shared/Result";
import { actorTenantId, type StaffActor } from "../auth/StaffActor";
import type { CustomerLookupByPhone, CustomerLookupByQr } from "../ports/customers";
import type { ReferralReader, StampReader } from "../ports/loyalty";
import type { PhoneNormalizer } from "../ports/services";

export type CustomerQuery =
  | { readonly by: "phone"; readonly phone: string }
  | { readonly by: "qr"; readonly payload: string };

export interface StaffCustomerView {
  readonly id: string;
  readonly name: string;
  readonly phone: string;
  readonly balance: number;
  readonly requiredStamps: number;
  readonly rewardLabel: string;
  readonly canRedeem: boolean;
  readonly lastStampAt: string | null;
  readonly awaitingFirstStampReferral: boolean;
}

export class FindCustomer {
  constructor(
    private readonly byPhone: CustomerLookupByPhone,
    private readonly byQr: CustomerLookupByQr,
    private readonly stamps: StampReader,
    private readonly referrals: ReferralReader,
    private readonly phones: PhoneNormalizer,
  ) {}

  async execute(actor: StaffActor, query: CustomerQuery): Promise<Result<StaffCustomerView, DomainError>> {
    const found = await this.lookup(actor, query);
    if (!found.ok) return found;
    const customer = found.value;
    const tenantId = actorTenantId(actor);
    const [card, lastStampAt, referral] = await Promise.all([
      this.stamps.findCard(tenantId, customer.id),
      this.stamps.lastStampAt(tenantId, customer.id),
      this.referrals.findByInvitee(tenantId, customer.id),
    ]);
    if (!card) return err(new CustomerNotFound());
    const { reward } = actor.tenant.settings;
    return ok({
      id: customer.id,
      name: customer.name,
      phone: customer.phone.value,
      balance: card.balance.value,
      requiredStamps: reward.requiredStamps.value,
      rewardLabel: reward.describe().label,
      canRedeem: reward.canRedeem(card.balance),
      lastStampAt: lastStampAt?.toISOString() ?? null,
      awaitingFirstStampReferral: referral?.isPending ?? false,
    });
  }

  private async lookup(actor: StaffActor, query: CustomerQuery): Promise<Result<Customer, DomainError>> {
    const customer = query.by === "phone" ? await this.phone(actor, query.phone) : await this.qr(actor, query.payload);
    if (!customer.ok) return customer;
    return customer.value ? ok(customer.value) : err(new CustomerNotFound());
  }

  private async phone(actor: StaffActor, raw: string): Promise<Result<Customer | null, DomainError>> {
    const phone = this.phones.normalize(raw, actor.tenant.settings.props.countryCode);
    return phone.ok ? ok(await this.byPhone.findByPhone(actorTenantId(actor), phone.value)) : phone;
  }

  private async qr(actor: StaffActor, payload: string): Promise<Result<Customer | null, DomainError>> {
    const token = CustomerQrToken.fromPayload(payload);
    return token.ok ? ok(await this.byQr.findByQr(actorTenantId(actor), token.value)) : token;
  }
}
