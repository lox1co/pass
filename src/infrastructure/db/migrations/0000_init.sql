CREATE TABLE "customers" (
	"id" uuid PRIMARY KEY NOT NULL,
	"tenant_id" uuid NOT NULL,
	"name" text NOT NULL,
	"phone" text NOT NULL,
	"referral_code" text NOT NULL,
	"qr_token" text NOT NULL,
	"privacy_accepted_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "customers_tenant_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "customers_tenant_phone_key" UNIQUE("tenant_id","phone"),
	CONSTRAINT "customers_tenant_referral_code_key" UNIQUE("tenant_id","referral_code"),
	CONSTRAINT "customers_tenant_qr_key" UNIQUE("tenant_id","qr_token")
);
--> statement-breakpoint
CREATE TABLE "ledger_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"seq" bigserial NOT NULL,
	"tenant_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"staff_id" uuid NOT NULL,
	"type" text NOT NULL,
	"delta" integer NOT NULL,
	"balance_after" integer NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"idempotency_key" text,
	"caused_by_event_id" uuid,
	"voids_event_id" uuid,
	"reason" text,
	"reward" jsonb,
	CONSTRAINT "ledger_tenant_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "ledger_tenant_idempotency_key" UNIQUE("tenant_id","idempotency_key"),
	CONSTRAINT "ledger_tenant_voids_key" UNIQUE("tenant_id","voids_event_id"),
	CONSTRAINT "ledger_balance_check" CHECK ("ledger_events"."balance_after" >= 0),
	CONSTRAINT "ledger_shape_check" CHECK (CASE "ledger_events"."type"
        WHEN 'STAMP_ADDED' THEN "ledger_events"."delta" = 1 AND "ledger_events"."idempotency_key" IS NOT NULL
        WHEN 'REWARD_REDEEMED' THEN "ledger_events"."delta" < 0 AND "ledger_events"."idempotency_key" IS NOT NULL AND "ledger_events"."reward" IS NOT NULL
        WHEN 'REFERRAL_BONUS' THEN "ledger_events"."delta" > 0 AND "ledger_events"."caused_by_event_id" IS NOT NULL
        WHEN 'STAMP_VOIDED' THEN "ledger_events"."delta" = -1 AND "ledger_events"."voids_event_id" IS NOT NULL AND "ledger_events"."reason" IS NOT NULL
        WHEN 'REFERRAL_BONUS_VOIDED' THEN "ledger_events"."delta" < 0 AND "ledger_events"."voids_event_id" IS NOT NULL
        ELSE FALSE
      END)
);
--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"key" text PRIMARY KEY NOT NULL,
	"count" integer NOT NULL,
	"reset_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recovery_tokens" (
	"token_hash" text NOT NULL,
	"tenant_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "recovery_tokens_tenant_id_customer_id_pk" PRIMARY KEY("tenant_id","customer_id"),
	CONSTRAINT "recovery_token_hash_key" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "referrals" (
	"id" uuid PRIMARY KEY NOT NULL,
	"tenant_id" uuid NOT NULL,
	"referrer_id" uuid NOT NULL,
	"invitee_id" uuid NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"qualified_month" text,
	"granted_stamps" integer,
	"qualified_by_event_id" uuid,
	"bonus_event_id" uuid,
	CONSTRAINT "referrals_tenant_invitee_key" UNIQUE("tenant_id","invitee_id"),
	CONSTRAINT "referrals_self_check" CHECK ("referrals"."referrer_id" <> "referrals"."invitee_id"),
	CONSTRAINT "referrals_qualification_check" CHECK (num_nonnulls("referrals"."qualified_month", "referrals"."granted_stamps", "referrals"."qualified_by_event_id") IN (0, 3)
        AND COALESCE("referrals"."granted_stamps", 0) >= 0
        AND ("referrals"."bonus_event_id" IS NOT NULL) = (COALESCE("referrals"."granted_stamps", 0) > 0))
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"tenant_id" uuid NOT NULL,
	"customer_id" uuid,
	"staff_id" uuid,
	"ttl_seconds" integer NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "sessions_subject_check" CHECK (num_nonnulls("sessions"."customer_id", "sessions"."staff_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "staff_members" (
	"id" uuid PRIMARY KEY NOT NULL,
	"tenant_id" uuid NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"role" text NOT NULL,
	"active" boolean NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "staff_tenant_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "staff_tenant_email_key" UNIQUE("tenant_id","email"),
	CONSTRAINT "staff_role_check" CHECK ("staff_members"."role" IN ('OWNER', 'STAFF'))
);
--> statement-breakpoint
CREATE TABLE "stamp_cards" (
	"tenant_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"balance" integer NOT NULL,
	CONSTRAINT "stamp_cards_tenant_id_customer_id_pk" PRIMARY KEY("tenant_id","customer_id"),
	CONSTRAINT "stamp_cards_balance_check" CHECK ("stamp_cards"."balance" >= 0)
);
--> statement-breakpoint
CREATE TABLE "tenants" (
	"id" uuid PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"primary_color" text NOT NULL,
	"logo_url" text,
	"country_code" text NOT NULL,
	"time_zone" text NOT NULL,
	"privacy_contact" text NOT NULL,
	"required_stamps" integer NOT NULL,
	"reward_type" text NOT NULL,
	"reward_value" text NOT NULL,
	"stamp_cooldown_minutes" integer NOT NULL,
	"referral_bonus_stamps" integer NOT NULL,
	"monthly_referral_stamp_cap" integer NOT NULL,
	"regular_min_visits" integer NOT NULL,
	"regular_window_days" integer NOT NULL,
	"customer_session_days" integer NOT NULL,
	"staff_session_hours" integer NOT NULL,
	"recovery_link_minutes" integer NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "tenants_slug_key" UNIQUE("slug"),
	CONSTRAINT "tenants_required_stamps_check" CHECK ("tenants"."required_stamps" BETWEEN 1 AND 50),
	CONSTRAINT "tenants_cooldown_check" CHECK ("tenants"."stamp_cooldown_minutes" BETWEEN 0 AND 1440),
	CONSTRAINT "tenants_bonus_check" CHECK ("tenants"."referral_bonus_stamps" BETWEEN 0 AND 20),
	CONSTRAINT "tenants_cap_check" CHECK ("tenants"."monthly_referral_stamp_cap" BETWEEN 0 AND 200),
	CONSTRAINT "tenants_regular_visits_check" CHECK ("tenants"."regular_min_visits" BETWEEN 2 AND 60),
	CONSTRAINT "tenants_regular_window_check" CHECK ("tenants"."regular_window_days" BETWEEN 1 AND 365),
	CONSTRAINT "tenants_customer_session_check" CHECK ("tenants"."customer_session_days" BETWEEN 1 AND 365),
	CONSTRAINT "tenants_staff_session_check" CHECK ("tenants"."staff_session_hours" BETWEEN 1 AND 720),
	CONSTRAINT "tenants_recovery_check" CHECK ("tenants"."recovery_link_minutes" BETWEEN 5 AND 60)
);
--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_events" ADD CONSTRAINT "ledger_events_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_events" ADD CONSTRAINT "ledger_events_tenant_id_customer_id_customers_tenant_id_id_fk" FOREIGN KEY ("tenant_id","customer_id") REFERENCES "public"."customers"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_events" ADD CONSTRAINT "ledger_events_tenant_id_staff_id_staff_members_tenant_id_id_fk" FOREIGN KEY ("tenant_id","staff_id") REFERENCES "public"."staff_members"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_events" ADD CONSTRAINT "ledger_events_tenant_id_caused_by_event_id_ledger_events_tenant_id_id_fk" FOREIGN KEY ("tenant_id","caused_by_event_id") REFERENCES "public"."ledger_events"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_events" ADD CONSTRAINT "ledger_events_tenant_id_voids_event_id_ledger_events_tenant_id_id_fk" FOREIGN KEY ("tenant_id","voids_event_id") REFERENCES "public"."ledger_events"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recovery_tokens" ADD CONSTRAINT "recovery_tokens_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recovery_tokens" ADD CONSTRAINT "recovery_tokens_tenant_id_customer_id_customers_tenant_id_id_fk" FOREIGN KEY ("tenant_id","customer_id") REFERENCES "public"."customers"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_tenant_id_referrer_id_customers_tenant_id_id_fk" FOREIGN KEY ("tenant_id","referrer_id") REFERENCES "public"."customers"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_tenant_id_invitee_id_customers_tenant_id_id_fk" FOREIGN KEY ("tenant_id","invitee_id") REFERENCES "public"."customers"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_tenant_id_qualified_by_event_id_ledger_events_tenant_id_id_fk" FOREIGN KEY ("tenant_id","qualified_by_event_id") REFERENCES "public"."ledger_events"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_tenant_id_bonus_event_id_ledger_events_tenant_id_id_fk" FOREIGN KEY ("tenant_id","bonus_event_id") REFERENCES "public"."ledger_events"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_tenant_id_customer_id_customers_tenant_id_id_fk" FOREIGN KEY ("tenant_id","customer_id") REFERENCES "public"."customers"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_tenant_id_staff_id_staff_members_tenant_id_id_fk" FOREIGN KEY ("tenant_id","staff_id") REFERENCES "public"."staff_members"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_members" ADD CONSTRAINT "staff_members_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stamp_cards" ADD CONSTRAINT "stamp_cards_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stamp_cards" ADD CONSTRAINT "stamp_cards_tenant_id_customer_id_customers_tenant_id_id_fk" FOREIGN KEY ("tenant_id","customer_id") REFERENCES "public"."customers"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "customers_tenant_created_idx" ON "customers" USING btree ("tenant_id","created_at");--> statement-breakpoint
CREATE INDEX "ledger_customer_idx" ON "ledger_events" USING btree ("tenant_id","customer_id","seq");--> statement-breakpoint
CREATE INDEX "ledger_period_idx" ON "ledger_events" USING btree ("tenant_id","type","occurred_at");--> statement-breakpoint
CREATE INDEX "referrals_referrer_idx" ON "referrals" USING btree ("tenant_id","referrer_id","qualified_month");--> statement-breakpoint
CREATE INDEX "sessions_expiry_idx" ON "sessions" USING btree ("expires_at");