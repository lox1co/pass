import type { LedgerEventType } from "@/domain/loyalty/LedgerEvent";

export const EVENT_LABELS: Readonly<Record<LedgerEventType, string>> = {
  STAMP_ADDED: "Sello por visita",
  REWARD_REDEEMED: "Premio canjeado",
  REFERRAL_BONUS: "Bono por recomendar",
  STAMP_VOIDED: "Sello anulado",
  REFERRAL_BONUS_VOIDED: "Bono anulado",
};

export const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

export const signed = (delta: number): string => (delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`);

export const formatMoment = (iso: string, timeZone: string): string =>
  new Intl.DateTimeFormat("es", { timeZone, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(
    new Date(iso),
  );

export const formatDay = (date: string): string =>
  new Intl.DateTimeFormat("es", { timeZone: "UTC", day: "numeric", month: "short" }).format(new Date(`${date}T00:00:00Z`));
