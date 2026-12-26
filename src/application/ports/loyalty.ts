import type { LedgerEvent, LedgerEventType, ReferralBonusGranted, StampAdded } from "@/domain/loyalty/LedgerEvent";
import type { StampCard } from "@/domain/loyalty/StampCard";
import type { StampCount } from "@/domain/loyalty/StampCount";
import type { CalendarMonth } from "@/domain/referral/CalendarMonth";
import type { Referral } from "@/domain/referral/Referral";
import type { CustomerId, EventId, TenantId } from "@/domain/shared/ids";

export interface StampReader {
  findCard(tenantId: TenantId, customerId: CustomerId): Promise<StampCard | null>;
  lastStampAt(tenantId: TenantId, customerId: CustomerId): Promise<Date | null>;
}

export interface LedgerReader {
  findByIdempotencyKey(tenantId: TenantId, key: string): Promise<LedgerEvent | null>;
  findStamp(tenantId: TenantId, id: EventId): Promise<StampAdded | null>;
  findReferralBonus(tenantId: TenantId, id: EventId): Promise<ReferralBonusGranted | null>;
  isVoided(tenantId: TenantId, id: EventId): Promise<boolean>;
}

export interface StampWriter {
  open(card: StampCard): Promise<void>;
  lockCard(tenantId: TenantId, customerId: CustomerId): Promise<StampCard | null>;
  record(card: StampCard, event: LedgerEvent): Promise<void>;
}

export interface ReferralTotals {
  readonly pending: number;
  readonly qualified: number;
}

export interface ReferralReader {
  findByInvitee(tenantId: TenantId, inviteeId: CustomerId): Promise<Referral | null>;
  grantedInMonth(tenantId: TenantId, referrerId: CustomerId, month: CalendarMonth): Promise<StampCount>;
  totals(tenantId: TenantId, referrerId: CustomerId): Promise<ReferralTotals>;
}

export interface ReferralTracker extends ReferralReader {
  add(referral: Referral): Promise<void>;
  save(referral: Referral): Promise<void>;
}

export interface ActivityEntry {
  readonly id: string;
  readonly type: LedgerEventType;
  readonly delta: number;
  readonly occurredAt: Date;
  readonly customerName: string;
  readonly staffName: string;
  readonly detail: string | null;
  readonly voided: boolean;
}

export interface ActivityReader {
  recent(tenantId: TenantId, limit: number): Promise<readonly ActivityEntry[]>;
  forCustomer(tenantId: TenantId, customerId: CustomerId, limit: number): Promise<readonly ActivityEntry[]>;
}
