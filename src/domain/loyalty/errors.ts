import { DomainError } from "../shared/DomainError";

export class StampCooldownActive extends DomainError {
  readonly code = "STAMP_COOLDOWN_ACTIVE";
  readonly kind = "conflict";

  constructor(readonly retryAfterSeconds: number) {
    super(`Este cliente recibió un sello hace poco. Espera ${Math.ceil(retryAfterSeconds / 60)} min.`);
  }

  override get details() {
    return { retryAfterSeconds: this.retryAfterSeconds };
  }
}

export class InsufficientStamps extends DomainError {
  readonly code = "INSUFFICIENT_STAMPS";
  readonly kind = "conflict";

  constructor(readonly missing: number) {
    super(`Faltan ${missing} sellos para canjear el premio.`);
  }

  override get details() {
    return { missing: this.missing };
  }
}

export class StampAlreadySpent extends DomainError {
  readonly code = "STAMP_ALREADY_SPENT";
  readonly kind = "conflict";

  constructor() {
    super("No se puede anular: el cliente ya gastó ese sello.");
  }
}

export class StampAlreadyVoided extends DomainError {
  readonly code = "STAMP_ALREADY_VOIDED";
  readonly kind = "conflict";

  constructor() {
    super("Ese sello ya estaba anulado.");
  }
}

export class StampNotFound extends DomainError {
  readonly code = "STAMP_NOT_FOUND";
  readonly kind = "not_found";

  constructor() {
    super("No encontramos ese sello.");
  }
}

export class IdempotencyKeyReused extends DomainError {
  readonly code = "IDEMPOTENCY_KEY_REUSED";
  readonly kind = "conflict";

  constructor() {
    super("La clave de la operación ya se usó para otra acción.");
  }
}
