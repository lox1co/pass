import { z } from "zod";
import { DomainError, type ErrorKind, InvalidValue } from "@/domain/shared/DomainError";

const STATUS: Readonly<Record<ErrorKind, number>> = {
  validation: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  rate_limited: 429,
};

export interface ErrorBody {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly details: Readonly<Record<string, string | number>>;
  };
}

const NO_STORE = { "Cache-Control": "no-store" };

export const jsonOk = (body: unknown, status = 200): Response => Response.json(body, { status, headers: NO_STORE });

const respond = (status: number, code: string, message: string, details: ErrorBody["error"]["details"] = {}) =>
  Response.json({ error: { code, message, details } } satisfies ErrorBody, { status, headers: NO_STORE });

const fromZod = (error: z.ZodError): InvalidValue => {
  const [issue] = error.issues;
  return new InvalidValue(issue?.path.join(".") ?? "", issue?.message ?? "Los datos no son válidos.");
};

export const toErrorResponse = (error: unknown): Response => {
  const known = error instanceof z.ZodError ? fromZod(error) : error;
  if (known instanceof DomainError) {
    return respond(STATUS[known.kind], known.code, known.message, known.details);
  }
  console.error("Error no controlado:", known);
  return respond(500, "INTERNAL_ERROR", "Algo falló de nuestro lado. Vuelve a intentarlo.");
};
