CREATE TYPE "public"."ledger_account_type" AS ENUM('PROVIDER_FLOAT', 'USER_SALARY', 'USER_WALLET', 'PAYOUT_IN_FLIGHT', 'FEES_REVENUE', 'PROVIDER_FEES');--> statement-breakpoint
CREATE TYPE "public"."ledger_entry_direction" AS ENUM('D', 'C');--> statement-breakpoint
CREATE TYPE "public"."ledger_transaction_kind" AS ENUM('SALARY_IN', 'WALLET_ALLOCATION', 'WALLET_TO_SALARY', 'TRANSFER_HOLD', 'TRANSFER_SETTLE', 'TRANSFER_REVERSE', 'FEE', 'ADJUSTMENT');--> statement-breakpoint
CREATE TYPE "public"."ledger_transaction_status" AS ENUM('posted');--> statement-breakpoint
CREATE TABLE "ledger_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type" "ledger_account_type" NOT NULL,
	"owner_user_id" uuid,
	"wallet_id" uuid,
	"currency" char(3) DEFAULT 'NGN' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ledger_accounts_owner_shape" CHECK ((
        ("ledger_accounts"."type" = 'USER_SALARY' AND "ledger_accounts"."owner_user_id" IS NOT NULL AND "ledger_accounts"."wallet_id" IS NULL)
        OR ("ledger_accounts"."type" = 'USER_WALLET' AND "ledger_accounts"."wallet_id" IS NOT NULL AND "ledger_accounts"."owner_user_id" IS NULL)
        OR ("ledger_accounts"."type" IN ('PROVIDER_FLOAT', 'PAYOUT_IN_FLIGHT', 'FEES_REVENUE', 'PROVIDER_FEES')
            AND "ledger_accounts"."owner_user_id" IS NULL AND "ledger_accounts"."wallet_id" IS NULL)
      ))
);
--> statement-breakpoint
CREATE TABLE "ledger_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transaction_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"direction" "ledger_entry_direction" NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" char(3) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ledger_entries_amount_positive" CHECK ("ledger_entries"."amount_minor" > 0)
);
--> statement-breakpoint
CREATE TABLE "ledger_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" text NOT NULL,
	"kind" "ledger_transaction_kind" NOT NULL,
	"status" "ledger_transaction_status" DEFAULT 'posted' NOT NULL,
	"idempotency_key" text NOT NULL,
	"execution_id" uuid,
	"transfer_id" uuid,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ledger_transactions_reference_unique" UNIQUE("reference"),
	CONSTRAINT "ledger_transactions_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_transaction_id_ledger_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."ledger_transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_account_id_ledger_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."ledger_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ledger_accounts_one_salary_per_user" ON "ledger_accounts" USING btree ("owner_user_id") WHERE "ledger_accounts"."type" = 'USER_SALARY';--> statement-breakpoint
CREATE UNIQUE INDEX "ledger_accounts_one_per_wallet" ON "ledger_accounts" USING btree ("wallet_id") WHERE "ledger_accounts"."type" = 'USER_WALLET';--> statement-breakpoint
CREATE UNIQUE INDEX "ledger_accounts_one_system_account" ON "ledger_accounts" USING btree ("type","currency") WHERE "ledger_accounts"."owner_user_id" IS NULL AND "ledger_accounts"."wallet_id" IS NULL;--> statement-breakpoint
CREATE INDEX "ledger_accounts_owner_idx" ON "ledger_accounts" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "ledger_accounts_wallet_idx" ON "ledger_accounts" USING btree ("wallet_id");--> statement-breakpoint
CREATE INDEX "ledger_entries_account_created_idx" ON "ledger_entries" USING btree ("account_id","created_at");--> statement-breakpoint
CREATE INDEX "ledger_entries_transaction_idx" ON "ledger_entries" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "ledger_transactions_created_idx" ON "ledger_transactions" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "ledger_transactions_execution_idx" ON "ledger_transactions" USING btree ("execution_id");--> statement-breakpoint
CREATE INDEX "ledger_transactions_transfer_idx" ON "ledger_transactions" USING btree ("transfer_id");