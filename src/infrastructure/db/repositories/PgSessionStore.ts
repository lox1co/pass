import { and, eq, gt, lt } from "drizzle-orm";
import type { RecoveryTokenStore, Session, SessionStore, SessionSubject } from "@/application/ports/identity";
import { customerId, type CustomerId, staffId, type TenantId } from "@/domain/shared/ids";
import type { Database } from "../client";
import { recoveryTokens, sessions } from "../schema";

const toSubject = (row: typeof sessions.$inferSelect): SessionSubject => {
  if (row.customerId !== null) return { kind: "customer", id: customerId(row.customerId) };
  if (row.staffId !== null) return { kind: "staff", id: staffId(row.staffId) };
  throw new Error("Sesión sin titular.");
};

export class PgSessionStore implements SessionStore {
  constructor(private readonly db: Database) {}

  async open({ subject, ...session }: Session): Promise<void> {
    await this.db.insert(sessions).values({
      ...session,
      customerId: subject.kind === "customer" ? subject.id : null,
      staffId: subject.kind === "staff" ? subject.id : null,
    });
    await this.db.delete(sessions).where(
      and(
        eq(sessions.tenantId, session.tenantId),
        lt(sessions.expiresAt, new Date(session.expiresAt.getTime() - session.ttlSeconds * 1000)),
      ),
    );
  }

  async findActive(tenant: TenantId, tokenHash: string, now: Date): Promise<Session | null> {
    const [row] = await this.db
      .select()
      .from(sessions)
      .where(and(this.key(tenant, tokenHash), gt(sessions.expiresAt, now)));
    if (!row) return null;
    const { ttlSeconds, expiresAt } = row;
    return { tokenHash, tenantId: tenant, subject: toSubject(row), ttlSeconds, expiresAt };
  }

  async extend(tenant: TenantId, tokenHash: string, expiresAt: Date): Promise<void> {
    await this.db.update(sessions).set({ expiresAt }).where(this.key(tenant, tokenHash));
  }

  async close(tenant: TenantId, tokenHash: string): Promise<void> {
    await this.db.delete(sessions).where(this.key(tenant, tokenHash));
  }

  async closeAll(tenant: TenantId, subject: SessionSubject): Promise<void> {
    const owner = subject.kind === "customer" ? eq(sessions.customerId, subject.id) : eq(sessions.staffId, subject.id);
    await this.db.delete(sessions).where(and(eq(sessions.tenantId, tenant), owner));
  }

  private key(tenant: TenantId, tokenHash: string) {
    return and(eq(sessions.tenantId, tenant), eq(sessions.tokenHash, tokenHash));
  }
}

export class PgRecoveryTokenStore implements RecoveryTokenStore {
  constructor(private readonly db: Database) {}

  async replace(tenant: TenantId, customer: CustomerId, tokenHash: string, expiresAt: Date): Promise<void> {
    await this.db
      .insert(recoveryTokens)
      .values({ tenantId: tenant, customerId: customer, tokenHash, expiresAt })
      .onConflictDoUpdate({
        target: [recoveryTokens.tenantId, recoveryTokens.customerId],
        set: { tokenHash, expiresAt },
      });
  }

  async consume(tenant: TenantId, tokenHash: string, now: Date): Promise<CustomerId | null> {
    const [row] = await this.db
      .delete(recoveryTokens)
      .where(
        and(
          eq(recoveryTokens.tenantId, tenant),
          eq(recoveryTokens.tokenHash, tokenHash),
          gt(recoveryTokens.expiresAt, now),
        ),
      )
      .returning({ customerId: recoveryTokens.customerId });
    return row ? customerId(row.customerId) : null;
  }
}
