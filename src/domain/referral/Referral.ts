import type { Customer } from "../customer/Customer";
import type { StampCount } from "../loyalty/StampCount";
import { DomainError } from "../shared/DomainError";
import type { CustomerId, EventId, ReferralId, TenantId } from "../shared/ids";
import { err, ok, type Result } from "../shared/Result";
import type { CalendarMonth } from "./CalendarMonth";

export class SelfReferral extends DomainError {
  readonly code = "SELF_REFERRAL";
  readonly kind = "conflict";

  constructor() {
    super("No puedes usar tu propio código de invitación.");
  }
}

export class CrossTenantReferral extends DomainError {
  readonly code = "CROSS_TENANT_REFERRAL";
  readonly kind = "conflict";

  constructor() {
    super("El código de invitación pertenece a otro negocio.");
  }
}

export class ReferralStateConflict extends DomainError {
  readonly code = "REFERRAL_STATE_CONFLICT";
  readonly kind = "conflict";

  constructor() {
    super("El referido no está en el estado esperado.");
  }
}

export interface Qualification {
  readonly granted: StampCount;
  readonly month: CalendarMonth;
  readonly byStamp: EventId;
  readonly bonusEvent: EventId | null;
}

export interface ReferralState {
  readonly id: ReferralId;
  readonly tenantId: TenantId;
  readonly referrerId: CustomerId;
  readonly inviteeId: CustomerId;
  readonly createdAt: Date;
  readonly qualification: Qualification | null;
}

export class Referral {
  private constructor(private state: ReferralState) {}

  static create(
    id: ReferralId,
    referrer: Customer,
    invitee: Customer,
    now: Date,
  ): Result<Referral, SelfReferral | CrossTenantReferral> {
    if (referrer.tenantId !== invitee.tenantId) return err(new CrossTenantReferral());
    if (referrer.id === invitee.id || referrer.phone.equals(invitee.phone)) return err(new SelfReferral());
    return ok(
      new Referral({
        id,
        tenantId: referrer.tenantId,
        referrerId: referrer.id,
        inviteeId: invitee.id,
        createdAt: now,
        qualification: null,
      }),
    );
  }

  static rehydrate(state: ReferralState): Referral {
    return new Referral(state);
  }

  get snapshot(): ReferralState {
    return this.state;
  }

  get isPending(): boolean {
    return this.state.qualification === null;
  }

  wasQualifiedBy(stamp: EventId): boolean {
    return this.state.qualification?.byStamp === stamp;
  }

  qualify(qualification: Qualification): Result<void, ReferralStateConflict> {
    if (!this.isPending) return err(new ReferralStateConflict());
    this.state = { ...this.state, qualification };
    return ok(undefined);
  }

  revert(): Result<void, ReferralStateConflict> {
    if (this.isPending) return err(new ReferralStateConflict());
    this.state = { ...this.state, qualification: null };
    return ok(undefined);
  }
}
