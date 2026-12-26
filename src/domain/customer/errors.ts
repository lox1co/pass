import { DomainError } from "../shared/DomainError";

export class PrivacyNotAccepted extends DomainError {
  readonly code = "PRIVACY_NOT_ACCEPTED";
  readonly kind = "validation";

  constructor() {
    super("Debes aceptar el aviso de privacidad para registrarte.");
  }
}

export class PhoneAlreadyRegistered extends DomainError {
  readonly code = "PHONE_ALREADY_REGISTERED";
  readonly kind = "conflict";

  constructor() {
    super("Ese teléfono ya tiene tarjeta. Pide en caja un QR para abrirla en este dispositivo.");
  }
}

export class ReferralCodeNotFound extends DomainError {
  readonly code = "REFERRAL_CODE_NOT_FOUND";
  readonly kind = "not_found";

  constructor() {
    super("No encontramos ese código de invitación. Corrígelo o déjalo vacío.");
  }
}

export class CustomerNotFound extends DomainError {
  readonly code = "CUSTOMER_NOT_FOUND";
  readonly kind = "not_found";

  constructor() {
    super("No encontramos a ese cliente en este negocio.");
  }
}

export class RecoveryLinkInvalid extends DomainError {
  readonly code = "RECOVERY_LINK_INVALID";
  readonly kind = "conflict";

  constructor() {
    super("El enlace caducó o ya se usó. Pide otro en caja.");
  }
}
