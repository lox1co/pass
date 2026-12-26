import type { LedgerEvent } from "@/domain/loyalty/LedgerEvent";
import { StampCount } from "@/domain/loyalty/StampCount";
import { customerId, eventId, staffId, tenantId } from "@/domain/shared/ids";
import type { ledgerEvents } from "../schema";

type Row = typeof ledgerEvents.$inferSelect;

const required = <T>(value: T | null, column: string): T => {
  if (value === null) throw new Error(`Historial inconsistente: falta ${column}.`);
  return value;
};

export const toEvent = (row: Row): LedgerEvent => {
  const base = {
    id: eventId(row.id),
    tenantId: tenantId(row.tenantId),
    customerId: customerId(row.customerId),
    staffId: staffId(row.staffId),
    occurredAt: row.occurredAt,
    delta: row.delta,
    balanceAfter: StampCount.rehydrate(row.balanceAfter),
  };
  switch (row.type) {
    case "STAMP_ADDED":
      return { ...base, type: row.type, idempotencyKey: required(row.idempotencyKey, "idempotency_key") };
    case "REWARD_REDEEMED":
      return {
        ...base,
        type: row.type,
        idempotencyKey: required(row.idempotencyKey, "idempotency_key"),
        reward: required(row.reward, "reward"),
      };
    case "REFERRAL_BONUS":
      return { ...base, type: row.type, causedBy: eventId(required(row.causedByEventId, "caused_by_event_id")) };
    case "STAMP_VOIDED":
      return {
        ...base,
        type: row.type,
        voids: eventId(required(row.voidsEventId, "voids_event_id")),
        reason: required(row.reason, "reason"),
      };
    case "REFERRAL_BONUS_VOIDED":
      return {
        ...base,
        type: row.type,
        voids: eventId(required(row.voidsEventId, "voids_event_id")),
        causedBy: eventId(required(row.causedByEventId, "caused_by_event_id")),
      };
  }
};

export const toRow = (event: LedgerEvent): typeof ledgerEvents.$inferInsert => ({
  id: event.id,
  tenantId: event.tenantId,
  customerId: event.customerId,
  staffId: event.staffId,
  type: event.type,
  delta: event.delta,
  balanceAfter: event.balanceAfter.value,
  occurredAt: event.occurredAt,
  idempotencyKey: "idempotencyKey" in event ? event.idempotencyKey : null,
  causedByEventId: "causedBy" in event ? event.causedBy : null,
  voidsEventId: "voids" in event ? event.voids : null,
  reason: "reason" in event ? event.reason : null,
  reward: "reward" in event ? event.reward : null,
});
