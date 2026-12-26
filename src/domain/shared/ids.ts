declare const brand: unique symbol;
type Id<Name extends string> = string & { readonly [brand]: Name };

export type TenantId = Id<"TenantId">;
export type CustomerId = Id<"CustomerId">;
export type StaffId = Id<"StaffId">;
export type EventId = Id<"EventId">;
export type ReferralId = Id<"ReferralId">;

export const tenantId = (value: string) => value as TenantId;
export const customerId = (value: string) => value as CustomerId;
export const staffId = (value: string) => value as StaffId;
export const eventId = (value: string) => value as EventId;
export const referralId = (value: string) => value as ReferralId;
