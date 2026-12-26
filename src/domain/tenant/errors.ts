import { DomainError } from "../shared/DomainError";

export class TenantNotFound extends DomainError {
  readonly code = "TENANT_NOT_FOUND";
  readonly kind = "not_found";

  constructor() {
    super("No encontramos ese negocio.");
  }
}

export class SlugAlreadyUsed extends DomainError {
  readonly code = "SLUG_ALREADY_USED";
  readonly kind = "conflict";

  constructor() {
    super("Ya existe un negocio con ese identificador.");
  }
}
