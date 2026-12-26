import { cookies } from "next/headers";
import type { Tenant } from "@/domain/tenant/Tenant";
import { getRuntime } from "@/infrastructure/composition/runtime";

export type SessionKind = "customer" | "staff";

const PREFIX: Readonly<Record<SessionKind, string>> = { customer: "pass_c", staff: "pass_s" };
const YEAR_SECONDS = 365 * 86_400;

const cookieName = (kind: SessionKind, tenant: Tenant) => `${PREFIX[kind]}_${tenant.slug.value}`;

export const readSessionToken = async (kind: SessionKind, tenant: Tenant): Promise<string | undefined> =>
  (await cookies()).get(cookieName(kind, tenant))?.value;

export const writeSessionToken = async (kind: SessionKind, tenant: Tenant, token: string): Promise<void> => {
  const maxAge = kind === "staff" ? tenant.settings.props.staffSessionHours * 3600 : YEAR_SECONDS;
  (await cookies()).set(cookieName(kind, tenant), token, {
    httpOnly: true,
    sameSite: "lax",
    secure: getRuntime().config.appUrl.startsWith("https://"),
    path: "/",
    maxAge,
  });
};

export const clearSessionToken = async (kind: SessionKind, tenant: Tenant): Promise<void> => {
  (await cookies()).delete(cookieName(kind, tenant));
};
