import { afterAll } from "vitest";
import { RewardPolicyRegistry } from "@/domain/reward/RewardPolicyRegistry";
import { createRepositories, PgUnitOfWork } from "@/infrastructure/db/PgUnitOfWork";
import { openTestDatabase } from "../integration/database";
import { buildStaff, buildTenant } from "../support/builders";
import { unwrap } from "../support/unwrap";
import { describeRepositoryContracts } from "./repositories.contract";

const { db, pool } = openTestDatabase();
afterAll(() => pool.end());

describeRepositoryContracts("Postgres", async () => {
  const rewards = RewardPolicyRegistry.standard();
  const repos = createRepositories(db, rewards);
  const [tenant, other] = [buildTenant(), buildTenant()];
  unwrap(await repos.tenants.add(tenant));
  unwrap(await repos.tenants.add(other));
  const staff = buildStaff(tenant.id);
  unwrap(await repos.staff.add(staff));
  return {
    repos,
    uow: new PgUnitOfWork(db, rewards),
    tenant: tenant.id,
    otherTenant: other.id,
    staff: staff.snapshot.id,
  };
});
