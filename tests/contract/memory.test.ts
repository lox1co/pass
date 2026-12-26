import { randomUUID } from "node:crypto";
import { staffId, tenantId } from "@/domain/shared/ids";
import { memoryRepositories, MemoryState, MemoryUnitOfWork } from "../support/memory";
import { describeRepositoryContracts } from "./repositories.contract";

describeRepositoryContracts("memoria", async () => {
  const state = new MemoryState();
  return {
    repos: memoryRepositories(state),
    uow: new MemoryUnitOfWork(state),
    tenant: tenantId(randomUUID()),
    otherTenant: tenantId(randomUUID()),
    staff: staffId(randomUUID()),
  };
});
