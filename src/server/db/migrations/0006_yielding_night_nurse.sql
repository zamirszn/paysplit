CREATE TYPE "public"."salary_credit_source" AS ENUM('provider', 'admin_test');--> statement-breakpoint
CREATE TYPE "public"."virtual_account_status" AS ENUM('pending', 'active', 'failed');--> statement-breakpoint
CREATE TABLE "provider_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider" text NOT NULL,
	"provider_event_id" text NOT NULL,
	"event_type" text NOT NULL,
	"raw_body" text NOT NULL,
	"signature_valid" boolean DEFAULT false NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	"processing_error" text
);
--> statement-breakpoint
CREATE TABLE "salary_credits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"virtual_account_id" uuid NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" char(3) DEFAULT 'NGN' NOT NULL,
	"provider" text DEFAULT 'hepaid' NOT NULL,
	"provider_reference" text NOT NULL,
	"provider_event_id" text,
	"cycle_key" text NOT NULL,
	"source" "salary_credit_source" DEFAULT 'provider' NOT NULL,
	"paid_at" timestamp with time zone,
	"confirmed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ledger_tx_id" uuid,
	"admin_run_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "salary_credits_provider_reference_unique" UNIQUE("provider_reference"),
	CONSTRAINT "salary_credits_amount_positive" CHECK ("salary_credits"."amount_minor" > 0)
);
--> statement-breakpoint
CREATE TABLE "virtual_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"provider" text DEFAULT 'hepaid' NOT NULL,
	"reference" text NOT NULL,
	"provider_ref" text NOT NULL,
	"currency" char(3) DEFAULT 'NGN' NOT NULL,
	"bank_code" text,
	"bank_name" text,
	"account_number" text,
	"account_name" text,
	"status" "virtual_account_status" DEFAULT 'pending' NOT NULL,
	"failure_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "virtual_accounts_user_id_unique" UNIQUE("user_id"),
	CONSTRAINT "virtual_accounts_reference_unique" UNIQUE("reference"),
	CONSTRAINT "virtual_accounts_provider_ref_unique" UNIQUE("provider_ref"),
	CONSTRAINT "virtual_accounts_active_has_details" CHECK ("virtual_accounts"."status" <> 'active' OR (
        "virtual_accounts"."bank_code" IS NOT NULL AND "virtual_accounts"."bank_name" IS NOT NULL
        AND "virtual_accounts"."account_number" IS NOT NULL AND "virtual_accounts"."account_name" IS NOT NULL
      ))
);
--> statement-breakpoint
ALTER TABLE "salary_credits" ADD CONSTRAINT "salary_credits_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salary_credits" ADD CONSTRAINT "salary_credits_virtual_account_id_virtual_accounts_id_fk" FOREIGN KEY ("virtual_account_id") REFERENCES "public"."virtual_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salary_credits" ADD CONSTRAINT "salary_credits_ledger_tx_id_ledger_transactions_id_fk" FOREIGN KEY ("ledger_tx_id") REFERENCES "public"."ledger_transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "virtual_accounts" ADD CONSTRAINT "virtual_accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "provider_events_provider_event_unique" ON "provider_events" USING btree ("provider","provider_event_id");--> statement-breakpoint
CREATE INDEX "provider_events_processed_idx" ON "provider_events" USING btree ("processed_at");--> statement-breakpoint
CREATE INDEX "salary_credits_user_created_idx" ON "salary_credits" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "salary_credits_ledger_tx_idx" ON "salary_credits" USING btree ("ledger_tx_id");--> statement-breakpoint
CREATE INDEX "virtual_accounts_status_idx" ON "virtual_accounts" USING btree ("status");