import { z } from "zod";

const text = (max: number) => z.string("Este campo es obligatorio.").max(max, `Máximo ${max} caracteres.`);
const id = z.uuid("El identificador no es válido.");
const integer = z.int("Escribe un número entero.");
const idempotencyKey = z.string().regex(/^[A-Za-z0-9-]{16,64}$/, "La clave de la operación no es válida.");

export const registrationSchema = z.strictObject({
  name: text(200),
  phone: text(40),
  referralCode: text(20).nullable(),
  privacyAccepted: z.boolean(),
});

export const recoverySchema = z.strictObject({ token: text(100) });

export const loginSchema = z.strictObject({ email: text(200), password: text(128) });

export const lookupSchema = z.discriminatedUnion("by", [
  z.strictObject({ by: z.literal("phone"), phone: text(40) }),
  z.strictObject({ by: z.literal("qr"), payload: text(200) }),
]);

export const loyaltyActionSchema = z.strictObject({ customerId: id, idempotencyKey });

export const recoveryLinkSchema = z.strictObject({ customerId: id });

export const voidSchema = z.strictObject({ stampId: id, reason: text(200) });

export const staffSchema = z.strictObject({ name: text(80), email: text(200), password: text(128) });

export const staffIdSchema = id;

export const dashboardDaysSchema = z
  .enum(["7", "30", "90"], "El periodo debe ser 7, 30 o 90 días.")
  .transform((value) => Number(value) as 7 | 30 | 90);

export const settingsSchema = z.strictObject({
  name: text(80),
  primaryColor: text(7),
  logoUrl: text(500).nullable(),
  countryCode: text(2),
  timeZone: text(60),
  privacyContact: text(200),
  requiredStamps: integer,
  rewardType: text(40),
  rewardValue: text(80),
  stampCooldownMinutes: integer,
  referralBonusStamps: integer,
  monthlyReferralStampCap: integer,
  regularMinVisits: integer,
  regularWindowDays: integer,
  customerSessionDays: integer,
  staffSessionHours: integer,
  recoveryLinkMinutes: integer,
});
