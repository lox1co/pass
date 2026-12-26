import type { z } from "zod";
import { DomainError, InvalidValue } from "@/domain/shared/DomainError";
import type { Result } from "@/domain/shared/Result";
import type { Tenant } from "@/domain/tenant/Tenant";
import { getRuntime } from "@/infrastructure/composition/runtime";
import { toErrorResponse } from "./errors";

export interface RouteRequest<Params> {
  readonly tenant: Tenant;
  readonly params: Params;
  readonly request: Request;
  readonly clientIp: string;
  body<Schema extends z.ZodType>(schema: Schema): Promise<z.output<Schema>>;
}

class UntrustedOrigin extends DomainError {
  readonly code = "UNTRUSTED_ORIGIN";
  readonly kind = "forbidden";

  constructor() {
    super("La solicitud no proviene de esta aplicación.");
  }
}

const MAX_BODY_BYTES = 16_384;

const assertSameOrigin = (request: Request): void => {
  if (request.method === "GET") return;
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== host) throw new UntrustedOrigin();
};

const readJson = async (request: Request): Promise<unknown> => {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) throw new InvalidValue("body", "La solicitud es demasiado grande.");
  try {
    return JSON.parse(text);
  } catch {
    throw new InvalidValue("body", "La solicitud no es JSON válido.");
  }
};

export const expectOk = <T, E>(result: Result<T, E>): T => {
  if (!result.ok) throw result.error;
  return result.value;
};

export const tenantRoute =
  <Params extends { slug: string }>(handler: (input: RouteRequest<Params>) => Promise<Response>) =>
  async (request: Request, context: { params: Promise<Params> }): Promise<Response> => {
    try {
      assertSameOrigin(request);
      const params = await context.params;
      const tenant = expectOk(await getRuntime().container.findTenant.execute(params.slug));
      return await handler({
        tenant,
        params,
        request,
        clientIp: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local",
        body: async (schema) => schema.parse(await readJson(request)),
      });
    } catch (error) {
      return toErrorResponse(error);
    }
  };
