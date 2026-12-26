import { randomUUID } from "node:crypto";
import { Customer } from "@/domain/customer/Customer";
import { CustomerQrToken } from "@/domain/customer/CustomerQrToken";
import { PhoneNumber } from "@/domain/customer/PhoneNumber";
import { ReferralCode } from "@/domain/customer/ReferralCode";
import { RewardPolicyRegistry } from "@/domain/reward/RewardPolicyRegistry";
import { customerId, staffId, tenantId, type TenantId } from "@/domain/shared/ids";
import { StaffMember } from "@/domain/staff/StaffMember";
import { Tenant } from "@/domain/tenant/Tenant";
import { TenantSettings, type TenantSettingsProps } from "@/domain/tenant/TenantSettings";
import { TenantSlug } from "@/domain/tenant/TenantSlug";
import { SecureTokenGenerator } from "@/infrastructure/security/crypto";
import { unwrap } from "./unwrap";

const tokens = new SecureTokenGenerator();

export const NOW = new Date("2026-03-15T15:00:00Z");

export const settingsProps = (overrides: Partial<TenantSettingsProps> = {}): TenantSettingsProps => ({
  name: "Café Aurora",
  primaryColor: "#7c3f1d",
  logoUrl: null,
  countryCode: "PE",
  timeZone: "America/Lima",
  privacyContact: "privacidad@aurora.example",
  requiredStamps: 10,
  rewardType: "free_item",
  rewardValue: "Café",
  stampCooldownMinutes: 5,
  referralBonusStamps: 2,
  monthlyReferralStampCap: 6,
  regularMinVisits: 2,
  regularWindowDays: 30,
  customerSessionDays: 180,
  staffSessionHours: 12,
  recoveryLinkMinutes: 10,
  ...overrides,
});

export const buildTenant = (overrides: Partial<TenantSettingsProps> = {}): Tenant =>
  Tenant.create(
    tenantId(randomUUID()),
    unwrap(TenantSlug.create(`cafe-${randomUUID().slice(0, 8)}`)),
    unwrap(TenantSettings.create(settingsProps(overrides), RewardPolicyRegistry.standard())),
    NOW,
  );

let phoneSequence = 0;
export const nextPhone = (): string => `+519${String(10_000_000 + (phoneSequence += 1)).padStart(8, "0")}`;

export const buildCustomer = (
  tenant: TenantId,
  overrides: { phone?: string; referralCode?: string; name?: string } = {},
): Customer =>
  unwrap(
    Customer.register({
      id: customerId(randomUUID()),
      tenantId: tenant,
      name: overrides.name ?? "Ana Torres",
      phone: unwrap(PhoneNumber.create(overrides.phone ?? nextPhone())),
      referralCode: unwrap(ReferralCode.create(overrides.referralCode ?? tokens.referralCode())),
      qrToken: unwrap(CustomerQrToken.create(tokens.secret())),
      privacyAccepted: true,
      now: NOW,
    }),
  );

export const buildStaff = (tenant: TenantId, role: "OWNER" | "STAFF" = "STAFF"): StaffMember => {
  const id = randomUUID();
  return unwrap(
    StaffMember.hire({
      id: staffId(id),
      tenantId: tenant,
      name: "Rosa Caja",
      email: `${id}@aurora.example`,
      passwordHash: "scrypt$x$y",
      role,
      createdAt: NOW,
    }),
  );
};
