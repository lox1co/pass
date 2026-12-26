import type { ErrorBody } from "@/presentation/http/errors";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly field: string | null,
    readonly definitive: boolean,
  ) {
    super(message);
  }
}

const isErrorBody = (body: unknown): body is ErrorBody =>
  typeof body === "object" && body !== null && "error" in body && typeof body.error === "object";

export class ApiClient {
  constructor(private readonly slug: string) {}

  get<T>(path: string): Promise<T> {
    return this.send<T>("GET", path);
  }

  send<T>(method: "GET" | "POST" | "PUT" | "DELETE", path: string, body?: unknown): Promise<T> {
    return this.request<T>(`/api/t/${this.slug}/${path}`, {
      method,
      ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
    });
  }

  private async request<T>(url: string, init: RequestInit): Promise<T> {
    let response: Response;
    let payload: unknown;
    try {
      response = await fetch(url, init);
      payload = await response.json();
    } catch {
      throw new ApiError("Sin conexión. Revisa tu internet y vuelve a intentarlo.", "NETWORK", null, false);
    }
    if (response.ok) return payload as T;
    if (!isErrorBody(payload)) throw new ApiError("Respuesta inesperada del servidor.", "UNKNOWN", null, false);
    const { code, message, details } = payload.error;
    const field = typeof details["field"] === "string" ? details["field"] : null;
    throw new ApiError(message, code, field, response.status < 500);
  }
}

export const newOperationKey = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
