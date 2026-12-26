import { sql } from "drizzle-orm";
import {
  bigserial,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

const instant = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

export const tenants = pgTable(
  "tenants",
  {
    id: uuid("id").primaryKey(),
    slug: text("slug").notNull().unique("tenants_slug_key"),
    name: text("name").notNull(),
    primaryColor: text("primary_color").notNull(),
    logoUrl: text("logo_url"),
    countryCode: text("country_code").notNull(),
    timeZone: text("time_zone").notNull(),
    privacyContact: text("privacy_contact").notNull(),
    requiredStamps: integer("required_stamps").notNull(),
    rewardType: text("reward_type").notNull(),
    rewardValue: text("reward_value").notNull(),
    stampCooldownMinutes: integer("stamp_cooldown_minutes").notNull(),
    referralBonusStamps: integer("referral_bonus_stamps").notNull(),
    monthlyReferralStampCap: integer("monthly_referral_stamp_cap").notNull(),
    regularMinVisits: integer("regular_min_visits").notNull(),
    regularWindowDays: integer("regular_window_days").notNull(),
    customerSessionDays: integer("customer_session_days").notNull(),
    staffSessionHours: integer("staff_session_hours").notNull(),
    recoveryLinkMinutes: integer("recovery_link_minutes").notNull(),
    createdAt: instant("created_at").notNull(),
  },
  (t) => [
    check("tenants_required_stamps_check", sql`${t.requiredStamps} BETWEEN 1 AND 50`),
    check("tenants_cooldown_check", sql`${t.stampCooldownMinutes} BETWEEN 0 AND 1440`),
    check("tenants_bonus_check", sql`${t.referralBonusStamps} BETWEEN 0 AND 20`),
    check("tenants_cap_check", sql`${t.monthlyReferralStampCap} BETWEEN 0 AND 200`),
    check("tenants_regular_visits_check", sql`${t.regularMinVisits} BETWEEN 2 AND 60`),
    check("tenants_regular_window_check", sql`${t.regularWindowDays} BETWEEN 1 AND 365`),
    check("tenants_customer_session_check", sql`${t.customerSessionDays} BETWEEN 1 AND 365`),
    check("tenants_staff_session_check", sql`${t.staffSessionHours} BETWEEN 1 AND 720`),
    check("tenants_recovery_check", sql`${t.recoveryLinkMinutes} BETWEEN 5 AND 60`),
  ],
);

const tenantRef = () =>
  uuid("tenant_id")
    .notNull()
    .references(() => tenants.id);

export const customers = pgTable(
  "customers",
  {
    id: uuid("id").primaryKey(),
    tenantId: tenantRef(),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    referralCode: text("referral_code").notNull(),
    qrToken: text("qr_token").notNull(),
    privacyAcceptedAt: instant("privacy_accepted_at").notNull(),
    createdAt: instant("created_at").notNull(),
  },
  (t) => [
    unique("customers_tenant_id_key").on(t.tenantId, t.id),
    unique("customers_tenant_phone_key").on(t.tenantId, t.phone),
    unique("customers_tenant_referral_code_key").on(t.tenantId, t.referralCode),
    unique("customers_tenant_qr_key").on(t.tenantId, t.qrToken),
    index("customers_tenant_created_idx").on(t.tenantId, t.createdAt),
  ],
);

export const staffMembers = pgTable(
  "staff_members",
  {
    id: uuid("id").primaryKey(),
    tenantId: tenantRef(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: text("role", { enum: ["OWNER", "STAFF"] }).notNull(),
    active: boolean("active").notNull(),
    createdAt: instant("created_at").notNull(),
  },
  (t) => [
    unique("staff_tenant_id_key").on(t.tenantId, t.id),
    unique("staff_tenant_email_key").on(t.tenantId, t.email),
    check("staff_role_check", sql`${t.role} IN ('OWNER', 'STAFF')`),
  ],
);

export const stampCards = pgTable(
  "stamp_cards",
  {
    tenantId: tenantRef(),
    customerId: uuid("customer_id").notNull(),
    balance: integer("balance").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.tenantId, t.customerId] }),
    foreignKey({ columns: [t.tenantId, t.customerId], foreignColumns: [customers.tenantId, customers.id] }),
    check("stamp_cards_balance_check", sql`${t.balance} >= 0`),
  ],
);

export const ledgerEvents = pgTable(
  "ledger_events",
  {
    id: uuid("id").primaryKey(),
    seq: bigserial("seq", { mode: "number" }).notNull(),
    tenantId: tenantRef(),
    customerId: uuid("customer_id").notNull(),
    staffId: uuid("staff_id").notNull(),
    type: text("type", {
      enum: ["STAMP_ADDED", "REWARD_REDEEMED", "REFERRAL_BONUS", "STAMP_VOIDED", "REFERRAL_BONUS_VOIDED"],
    }).notNull(),
    delta: integer("delta").notNull(),
    balanceAfter: integer("balance_after").notNull(),
    occurredAt: instant("occurred_at").notNull(),
    idempotencyKey: text("idempotency_key"),
    causedByEventId: uuid("caused_by_event_id"),
    voidsEventId: uuid("voids_event_id"),
    reason: text("reason"),
    reward: jsonb("reward").$type<{ type: string; value: string; label: string }>(),
  },
  (t) => [
    unique("ledger_tenant_id_key").on(t.tenantId, t.id),
    unique("ledger_tenant_idempotency_key").on(t.tenantId, t.idempotencyKey),
    unique("ledger_tenant_voids_key").on(t.tenantId, t.voidsEventId),
    index("ledger_customer_idx").on(t.tenantId, t.customerId, t.seq),
    index("ledger_period_idx").on(t.tenantId, t.type, t.occurredAt),
    foreignKey({ columns: [t.tenantId, t.customerId], foreignColumns: [customers.tenantId, customers.id] }),
    foreignKey({ columns: [t.tenantId, t.staffId], foreignColumns: [staffMembers.tenantId, staffMembers.id] }),
    foreignKey({ columns: [t.tenantId, t.causedByEventId], foreignColumns: [t.tenantId, t.id] }),
    foreignKey({ columns: [t.tenantId, t.voidsEventId], foreignColumns: [t.tenantId, t.id] }),
    check("ledger_balance_check", sql`${t.balanceAfter} >= 0`),
    check(
      "ledger_shape_check",
      sql`CASE ${t.type}
        WHEN 'STAMP_ADDED' THEN ${t.delta} = 1 AND ${t.idempotencyKey} IS NOT NULL
        WHEN 'REWARD_REDEEMED' THEN ${t.delta} < 0 AND ${t.idempotencyKey} IS NOT NULL AND ${t.reward} IS NOT NULL
        WHEN 'REFERRAL_BONUS' THEN ${t.delta} > 0 AND ${t.causedByEventId} IS NOT NULL
        WHEN 'STAMP_VOIDED' THEN ${t.delta} = -1 AND ${t.voidsEventId} IS NOT NULL AND ${t.reason} IS NOT NULL
        WHEN 'REFERRAL_BONUS_VOIDED' THEN ${t.delta} < 0 AND ${t.voidsEventId} IS NOT NULL
        ELSE FALSE
      END`,
    ),
  ],
);

export const referrals = pgTable(
  "referrals",
  {
    id: uuid("id").primaryKey(),
    tenantId: tenantRef(),
    referrerId: uuid("referrer_id").notNull(),
    inviteeId: uuid("invitee_id").notNull(),
    createdAt: instant("created_at").notNull(),
    qualifiedMonth: text("qualified_month"),
    grantedStamps: integer("granted_stamps"),
    qualifiedByEventId: uuid("qualified_by_event_id"),
    bonusEventId: uuid("bonus_event_id"),
  },
  (t) => [
    unique("referrals_tenant_invitee_key").on(t.tenantId, t.inviteeId),
    index("referrals_referrer_idx").on(t.tenantId, t.referrerId, t.qualifiedMonth),
    foreignKey({ columns: [t.tenantId, t.referrerId], foreignColumns: [customers.tenantId, customers.id] }),
    foreignKey({ columns: [t.tenantId, t.inviteeId], foreignColumns: [customers.tenantId, customers.id] }),
    foreignKey({ columns: [t.tenantId, t.qualifiedByEventId], foreignColumns: [ledgerEvents.tenantId, ledgerEvents.id] }),
    foreignKey({ columns: [t.tenantId, t.bonusEventId], foreignColumns: [ledgerEvents.tenantId, ledgerEvents.id] }),
    check("referrals_self_check", sql`${t.referrerId} <> ${t.inviteeId}`),
    check(
      "referrals_qualification_check",
      sql`num_nonnulls(${t.qualifiedMonth}, ${t.grantedStamps}, ${t.qualifiedByEventId}) IN (0, 3)
        AND COALESCE(${t.grantedStamps}, 0) >= 0
        AND (${t.bonusEventId} IS NOT NULL) = (COALESCE(${t.grantedStamps}, 0) > 0)`,
    ),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    tenantId: tenantRef(),
    customerId: uuid("customer_id"),
    staffId: uuid("staff_id"),
    ttlSeconds: integer("ttl_seconds").notNull(),
    expiresAt: instant("expires_at").notNull(),
  },
  (t) => [
    foreignKey({ columns: [t.tenantId, t.customerId], foreignColumns: [customers.tenantId, customers.id] }),
    foreignKey({ columns: [t.tenantId, t.staffId], foreignColumns: [staffMembers.tenantId, staffMembers.id] }),
    index("sessions_expiry_idx").on(t.expiresAt),
    check("sessions_subject_check", sql`num_nonnulls(${t.customerId}, ${t.staffId}) = 1`),
  ],
);

export const recoveryTokens = pgTable(
  "recovery_tokens",
  {
    tokenHash: text("token_hash").notNull().unique("recovery_token_hash_key"),
    tenantId: tenantRef(),
    customerId: uuid("customer_id").notNull(),
    expiresAt: instant("expires_at").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.tenantId, t.customerId] }),
    foreignKey({ columns: [t.tenantId, t.customerId], foreignColumns: [customers.tenantId, customers.id] }),
  ],
);

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  resetAt: instant("reset_at").notNull(),
});
