import { and, desc, eq, notExists, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type {
  ActivityEntry,
  ActivityReader,
  LedgerReader,
  StampReader,
  StampWriter,
} from "@/application/ports/loyalty";
import type { LedgerEvent, ReferralBonusGranted, StampAdded } from "@/domain/loyalty/LedgerEvent";
import { StampCard } from "@/domain/loyalty/StampCard";
import type { CustomerId, EventId, TenantId } from "@/domain/shared/ids";
import type { Database } from "../client";
import { customers, ledgerEvents, staffMembers, stampCards } from "../schema";
import { toEvent, toRow } from "./ledgerMapper";

const voids = alias(ledgerEvents, "voids");

export class PgStampRepository implements StampReader, LedgerReader, StampWriter, ActivityReader {
  constructor(private readonly db: Database) {}

  async findCard(tenant: TenantId, customer: CustomerId): Promise<StampCard | null> {
    const [row] = await this.db.select().from(stampCards).where(this.cardKey(tenant, customer));
    return row ? StampCard.rehydrate(tenant, customer, row.balance) : null;
  }

  async lockCard(tenant: TenantId, customer: CustomerId): Promise<StampCard | null> {
    const [row] = await this.db.select().from(stampCards).where(this.cardKey(tenant, customer)).for("update");
    return row ? StampCard.rehydrate(tenant, customer, row.balance) : null;
  }

  async open(card: StampCard): Promise<void> {
    await this.db
      .insert(stampCards)
      .values({ tenantId: card.tenantId, customerId: card.customerId, balance: card.balance.value });
  }

  async record(card: StampCard, event: LedgerEvent): Promise<void> {
    await this.db.insert(ledgerEvents).values(toRow(event));
    await this.db
      .update(stampCards)
      .set({ balance: card.balance.value })
      .where(this.cardKey(card.tenantId, card.customerId));
  }

  async lastStampAt(tenant: TenantId, customer: CustomerId): Promise<Date | null> {
    const [row] = await this.db
      .select({ occurredAt: ledgerEvents.occurredAt })
      .from(ledgerEvents)
      .where(
        and(
          eq(ledgerEvents.tenantId, tenant),
          eq(ledgerEvents.customerId, customer),
          eq(ledgerEvents.type, "STAMP_ADDED"),
          notExists(this.voidsOfEvent()),
        ),
      )
      .orderBy(desc(ledgerEvents.seq))
      .limit(1);
    return row?.occurredAt ?? null;
  }

  findByIdempotencyKey(tenant: TenantId, key: string): Promise<LedgerEvent | null> {
    return this.findEvent(tenant, eq(ledgerEvents.idempotencyKey, key));
  }

  async findStamp(tenant: TenantId, id: EventId): Promise<StampAdded | null> {
    const event = await this.findEvent(tenant, eq(ledgerEvents.id, id));
    return event?.type === "STAMP_ADDED" ? event : null;
  }

  async findReferralBonus(tenant: TenantId, id: EventId): Promise<ReferralBonusGranted | null> {
    const event = await this.findEvent(tenant, eq(ledgerEvents.id, id));
    return event?.type === "REFERRAL_BONUS" ? event : null;
  }

  async isVoided(tenant: TenantId, id: EventId): Promise<boolean> {
    return (await this.findEvent(tenant, eq(ledgerEvents.voidsEventId, id))) !== null;
  }

  recent(tenant: TenantId, limit: number): Promise<readonly ActivityEntry[]> {
    return this.activity(eq(ledgerEvents.tenantId, tenant), limit);
  }

  forCustomer(tenant: TenantId, customer: CustomerId, limit: number): Promise<readonly ActivityEntry[]> {
    return this.activity(and(eq(ledgerEvents.tenantId, tenant), eq(ledgerEvents.customerId, customer)), limit);
  }

  private async activity(condition: SQL | undefined, limit: number): Promise<readonly ActivityEntry[]> {
    const rows = await this.db
      .select({
        event: ledgerEvents,
        customerName: customers.name,
        staffName: staffMembers.name,
        voidId: voids.id,
      })
      .from(ledgerEvents)
      .innerJoin(
        customers,
        and(eq(customers.tenantId, ledgerEvents.tenantId), eq(customers.id, ledgerEvents.customerId)),
      )
      .innerJoin(
        staffMembers,
        and(eq(staffMembers.tenantId, ledgerEvents.tenantId), eq(staffMembers.id, ledgerEvents.staffId)),
      )
      .leftJoin(voids, and(eq(voids.tenantId, ledgerEvents.tenantId), eq(voids.voidsEventId, ledgerEvents.id)))
      .where(condition)
      .orderBy(desc(ledgerEvents.seq))
      .limit(limit);
    return rows.map(({ event, customerName, staffName, voidId }) => ({
      id: event.id,
      type: event.type,
      delta: event.delta,
      occurredAt: event.occurredAt,
      customerName,
      staffName,
      detail: event.reward?.label ?? event.reason,
      voided: voidId !== null,
    }));
  }

  private async findEvent(tenant: TenantId, condition: SQL): Promise<LedgerEvent | null> {
    const [row] = await this.db
      .select()
      .from(ledgerEvents)
      .where(and(eq(ledgerEvents.tenantId, tenant), condition))
      .limit(1);
    return row ? toEvent(row) : null;
  }

  private voidsOfEvent() {
    return this.db
      .select({ id: voids.id })
      .from(voids)
      .where(and(eq(voids.tenantId, ledgerEvents.tenantId), eq(voids.voidsEventId, ledgerEvents.id)));
  }

  private cardKey(tenant: TenantId, customer: CustomerId) {
    return and(eq(stampCards.tenantId, tenant), eq(stampCards.customerId, customer));
  }
}
