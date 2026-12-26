export type ErrorKind = "validation" | "conflict" | "not_found" | "forbidden" | "unauthorized" | "rate_limited";

export abstract class DomainError extends Error {
  abstract readonly code: string;
  abstract readonly kind: ErrorKind;

  get details(): Readonly<Record<string, string | number>> {
    return {};
  }
}

export class InvalidValue extends DomainError {
  readonly code = "INVALID_VALUE";
  readonly kind = "validation";

  constructor(
    readonly field: string,
    message: string,
  ) {
    super(message);
  }

  override get details() {
    return { field: this.field };
  }
}
