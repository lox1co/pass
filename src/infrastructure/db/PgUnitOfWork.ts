import type { UnitOfWork } from "@/application/ports/services";
import type { RewardPolicyRegistry } from "@/domain/reward/RewardPolicyRegistry";
import type { Result } from "@/domain/shared/Result";
import type { Database } from "./client";
import { PgCustomerRepository } from "./repositories/PgCustomerRepository";
import { PgReferralRepository } from "./repositories/PgReferralRepository";
import { PgRecoveryTokenStore, PgSessionStore } from "./repositories/PgSessionStore";
import { PgStaffRepository } from "./repositories/PgStaffRepository";
import { PgStampRepository } from "./repositories/PgStampRepository";
import { PgTenantRepository } from "./repositories/PgTenantRepository";

export const createRepositories = (db: Database, rewards: RewardPolicyRegistry) => ({
  tenants: new PgTenantRepository(db, rewards),
  customers: new PgCustomerRepository(db),
  cards: new PgStampRepository(db),
  referrals: new PgReferralRepository(db),
  staff: new PgStaffRepository(db),
  sessions: new PgSessionStore(db),
  recovery: new PgRecoveryTokenStore(db),
});

export type Repositories = ReturnType<typeof createRepositories>;

class Rollback<E> extends Error {
  constructor(readonly result: Result<never, E>) {
    super("Transacción revertida por una regla de negocio.");
  }
}

export class PgUnitOfWork implements UnitOfWork<Repositories> {
  constructor(
    private readonly db: Database,
    private readonly rewards: RewardPolicyRegistry,
  ) {}

  async run<T, E>(work: (scope: Repositories) => Promise<Result<T, E>>): Promise<Result<T, E>> {
    let rollback: Rollback<E> | null = null;
    try {
      return await this.db.transaction(async (tx) => {
        const result = await work(createRepositories(tx, this.rewards));
        if (result.ok) return result;
        rollback = new Rollback(result);
        throw rollback;
      });
    } catch (error) {
      if (rollback !== null && error === rollback) return (rollback as Rollback<E>).result;
      throw error;
    }
  }
}
