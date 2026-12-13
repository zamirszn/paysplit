CREATE TYPE "public"."beneficiary_category" AS ENUM('FAMILY', 'PERSONAL', 'RENT', 'UTILITIES', 'EDUCATION', 'BILLS', 'OTHER');--> statement-breakpoint
CREATE TYPE "public"."split_destination_type" AS ENUM('WALLET', 'BENEFICIARY');--> statement-breakpoint
CREATE TYPE "public"."split_method" AS ENUM('FIXED', 'PERCENT');--> statement-breakpoint
CREATE TYPE "public"."split_rule_status" AS ENUM('draft', 'active', 'paused');--> statement-breakpoint
CREATE TYPE "public"."wallet_category" AS ENUM('SAVINGS', 'EMERGENCY', 'RENT', 'BILLS', 'EDUCATION', 'TRAVEL', 'INVESTMENT', 'OTHER');--> statement-breakpoint
CREATE TABLE "beneficiaries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"category" "beneficiary_category" NOT NULL,
	"bank_code" text NOT NULL,
	"bank_name" text NOT NULL,
	"account_number_enc" text NOT NULL,
	"account_last4" char(4) NOT NULL,
	"account_name" text NOT NULL,
	"narration" text,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "split_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"destination_type" "split_destination_type" NOT NULL,
	"wallet_id" uuid,
	"beneficiary_id" uuid,
	"method" "split_method" NOT NULL,
	"fixed_minor" bigint,
	"percent_bps" smallint,
	"priority" smallint NOT NULL,
	"status" "split_rule_status" DEFAULT 'draft' NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "split_rules_destination_shape" CHECK ((
        ("split_rules"."destination_type" = 'WALLET' AND "split_rules"."wallet_id" IS NOT NULL AND "split_rules"."beneficiary_id" IS NULL)
        OR ("split_rules"."destination_type" = 'BENEFICIARY' AND "split_rules"."beneficiary_id" IS NOT NULL AND "split_rules"."wallet_id" IS NULL)
      )),
	CONSTRAINT "split_rules_value_shape" CHECK ((
        ("split_rules"."method" = 'FIXED' AND "split_rules"."fixed_minor" IS NOT NULL AND "split_rules"."fixed_minor" > 0 AND "split_rules"."percent_bps" IS NULL)
        OR ("split_rules"."method" = 'PERCENT' AND "split_rules"."percent_bps" IS NOT NULL AND "split_rules"."percent_bps" BETWEEN 1 AND 10000 AND "split_rules"."fixed_minor" IS NULL)
      )),
	CONSTRAINT "split_rules_priority_check" CHECK ("split_rules"."priority" BETWEEN 1 AND 10)
);
--> statement-breakpoint
CREATE TABLE "wallets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"category" "wallet_category" NOT NULL,
	"target_minor" bigint,
	"description" text,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wallets_target_positive" CHECK ("wallets"."target_minor" IS NULL OR "wallets"."target_minor" > 0)
);
--> statement-breakpoint
ALTER TABLE "beneficiaries" ADD CONSTRAINT "beneficiaries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "split_rules" ADD CONSTRAINT "split_rules_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "split_rules" ADD CONSTRAINT "split_rules_wallet_id_wallets_id_fk" FOREIGN KEY ("wallet_id") REFERENCES "public"."wallets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "split_rules" ADD CONSTRAINT "split_rules_beneficiary_id_beneficiaries_id_fk" FOREIGN KEY ("beneficiary_id") REFERENCES "public"."beneficiaries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "beneficiaries_user_idx" ON "beneficiaries" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "beneficiaries_user_archived_idx" ON "beneficiaries" USING btree ("user_id","archived_at");--> statement-breakpoint
CREATE UNIQUE INDEX "split_rules_one_per_wallet" ON "split_rules" USING btree ("wallet_id") WHERE "split_rules"."wallet_id" IS NOT NULL AND "split_rules"."deleted_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "split_rules_one_per_beneficiary" ON "split_rules" USING btree ("beneficiary_id") WHERE "split_rules"."beneficiary_id" IS NOT NULL AND "split_rules"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "split_rules_user_status_idx" ON "split_rules" USING btree ("user_id","status");--> statement-breakpoint
CREATE INDEX "split_rules_user_priority_idx" ON "split_rules" USING btree ("user_id","priority");--> statement-breakpoint
CREATE INDEX "wallets_user_idx" ON "wallets" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "wallets_user_archived_idx" ON "wallets" USING btree ("user_id","archived_at");