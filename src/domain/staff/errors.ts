import { DomainError } from "../shared/DomainError";

export class CannotDeactivateOwner extends DomainError {
  readonly code = "CANNOT_DEACTIVATE_OWNER";
  readonly kind = "conflict";

  constructor() {
    super("La cuenta del dueño no se puede desactivar.");
  }
}

export class EmailAlreadyUsed extends DomainError {
  readonly code = "EMAIL_ALREADY_USED";
  readonly kind = "conflict";

  constructor() {
    super("Ya existe una cuenta con ese email en este negocio.");
  }
}

export class StaffNotFound extends DomainError {
  readonly code = "STAFF_NOT_FOUND";
  readonly kind = "not_found";

  constructor() {
    super("No encontramos esa cuenta.");
  }
}

export class InvalidCredentials extends DomainError {
  readonly code = "INVALID_CREDENTIALS";
  readonly kind = "unauthorized";

  constructor() {
    super("Email o contraseña incorrectos.");
  }
}

export class NotAuthenticated extends DomainError {
  readonly code = "NOT_AUTHENTICATED";
  readonly kind = "unauthorized";

  constructor() {
    super("Inicia sesión para continuar.");
  }
}

export class NotAuthorized extends DomainError {
  readonly code = "NOT_AUTHORIZED";
  readonly kind = "forbidden";

  constructor() {
    super("Tu cuenta no tiene permiso para esta acción.");
  }
}
