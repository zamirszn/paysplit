CREATE TYPE "public"."split_execution_status" AS ENUM('PENDING', 'SUCCESSFUL', 'PARTIALLY_COMPLETED', 'FAILED', 'BLOCKED');--> statement-breakpoint
CREATE TYPE "public"."split_item_status" AS ENUM('SUCCESS', 'PENDING', 'FAILED', 'SKIPPED_INSUFFICIENT_FUNDS', 'SKIPPED_ZERO');--> statement-breakpoint
CREATE TYPE "public"."split_trigger" AS ENUM('AUTO', 'MANUAL', 'ADMIN_TEST');--> statement-breakpoint
CREATE TYPE "public"."transfer_attempt_outcome" AS ENUM('SUBMITTED', 'PENDING', 'SUCCEEDED', 'FAILED', 'UNCERTAIN', 'RECONCILED');--> statement-breakpoint
CREATE TYPE "public"."transfer_state" AS ENUM('HELD', 'SUBMITTED', 'PENDING', 'SUCCESS', 'FAILED', 'REVERSED', 'UNCERTAIN');--> statement-breakpoint
CREATE TABLE "split_execution_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"execution_id" uuid NOT NULL,
	"rule_id" uuid NOT NULL,
	"destination_type" text NOT NULL,
	"destination_id" uuid NOT NULL,
	"rule_snapshot" jsonb NOT NULL,
	"destination_snapshot" jsonb NOT NULL,
	"priority" smallint NOT NULL,
	"requested_minor" bigint NOT NULL,
	"allocated_minor" bigint NOT NULL,
	"status" "split_item_status" NOT NULL,
	"skip_reason" text,
	"ledger_tx_id" uuid,
	"transfer_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "split_items_destination_type_check" CHECK ("split_execution_items"."destination_type" IN ('WALLET', 'BENEFICIARY')),
	CONSTRAINT "split_items_requested_non_negative" CHECK ("split_execution_items"."requested_minor" >= 0),
	CONSTRAINT "split_items_allocated_non_negative" CHECK ("split_execution_items"."allocated_minor" >= 0)
);
--> statement-breakpoint
CREATE TABLE "split_executions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" text NOT NULL,
	"user_id" uuid NOT NULL,
	"salary_credit_id" uuid NOT NULL,
	"trigger" "split_trigger" NOT NULL,
	"status" "split_execution_status" DEFAULT 'PENDING' NOT NULL,
	"original_minor" bigint NOT NULL,
	"available_minor" bigint NOT NULL,
	"allocated_minor" bigint NOT NULL,
	"remainder_minor" bigint NOT NULL,
	"error" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "split_executions_reference_unique" UNIQUE("reference"),
	CONSTRAINT "split_executions_salary_credit_id_unique" UNIQUE("salary_credit_id"),
	CONSTRAINT "split_executions_original_non_negative" CHECK ("split_executions"."original_minor" >= 0),
	CONSTRAINT "split_executions_available_non_negative" CHECK ("split_executions"."available_minor" >= 0),
	CONSTRAINT "split_executions_allocated_non_negative" CHECK ("split_executions"."allocated_minor" >= 0),
	CONSTRAINT "split_executions_allocated_within_available" CHECK ("split_executions"."allocated_minor" <= "split_executions"."available_minor"),
	CONSTRAINT "split_executions_remainder_non_negative" CHECK ("split_executions"."remainder_minor" >= 0)
);
--> statement-breakpoint
CREATE TABLE "transfer_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transfer_id" uuid NOT NULL,
	"outcome" "transfer_attempt_outcome" NOT NULL,
	"http_status" integer,
	"error_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transfers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"execution_item_id" uuid NOT NULL,
	"beneficiary_id" uuid NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" char(3) DEFAULT 'NGN' NOT NULL,
	"state" "transfer_state" DEFAULT 'HELD' NOT NULL,
	"provider" text DEFAULT 'hepaid' NOT NULL,
	"provider_reference" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"fee_minor" bigint NOT NULL,
	"last_error" text,
	"hold_tx_id" uuid,
	"final_tx_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transfers_reference_unique" UNIQUE("reference"),
	CONSTRAINT "transfers_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "transfers_execution_item_id_unique" UNIQUE("execution_item_id"),
	CONSTRAINT "transfers_provider_reference_unique" UNIQUE("provider_reference"),
	CONSTRAINT "transfers_amount_positive" CHECK ("transfers"."amount_minor" > 0),
	CONSTRAINT "transfers_attempts_non_negative" CHECK ("transfers"."attempts" >= 0),
	CONSTRAINT "transfers_fee_non_negative" CHECK ("transfers"."fee_minor" >= 0)
);
--> statement-breakpoint
ALTER TABLE "split_execution_items" ADD CONSTRAINT "split_execution_items_execution_id_split_executions_id_fk" FOREIGN KEY ("execution_id") REFERENCES "public"."split_executions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "split_execution_items" ADD CONSTRAINT "split_execution_items_rule_id_split_rules_id_fk" FOREIGN KEY ("rule_id") REFERENCES "public"."split_rules"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "split_execution_items" ADD CONSTRAINT "split_execution_items_ledger_tx_id_ledger_transactions_id_fk" FOREIGN KEY ("ledger_tx_id") REFERENCES "public"."ledger_transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "split_executions" ADD CONSTRAINT "split_executions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "split_executions" ADD CONSTRAINT "split_executions_salary_credit_id_salary_credits_id_fk" FOREIGN KEY ("salary_credit_id") REFERENCES "public"."salary_credits"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_attempts" ADD CONSTRAINT "transfer_attempts_transfer_id_transfers_id_fk" FOREIGN KEY ("transfer_id") REFERENCES "public"."transfers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_execution_item_id_split_execution_items_id_fk" FOREIGN KEY ("execution_item_id") REFERENCES "public"."split_execution_items"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_beneficiary_id_beneficiaries_id_fk" FOREIGN KEY ("beneficiary_id") REFERENCES "public"."beneficiaries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_hold_tx_id_ledger_transactions_id_fk" FOREIGN KEY ("hold_tx_id") REFERENCES "public"."ledger_transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_final_tx_id_ledger_transactions_id_fk" FOREIGN KEY ("final_tx_id") REFERENCES "public"."ledger_transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "split_items_execution_rule_unique" ON "split_execution_items" USING btree ("execution_id","rule_id");--> statement-breakpoint
CREATE INDEX "split_items_execution_idx" ON "split_execution_items" USING btree ("execution_id");--> statement-breakpoint
CREATE INDEX "split_items_transfer_idx" ON "split_execution_items" USING btree ("transfer_id");--> statement-breakpoint
CREATE INDEX "split_executions_user_created_idx" ON "split_executions" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "split_executions_status_idx" ON "split_executions" USING btree ("status");--> statement-breakpoint
CREATE INDEX "transfer_attempts_transfer_idx" ON "transfer_attempts" USING btree ("transfer_id","created_at");--> statement-breakpoint
CREATE INDEX "transfers_state_idx" ON "transfers" USING btree ("state");--> statement-breakpoint
CREATE INDEX "transfers_item_idx" ON "transfers" USING btree ("execution_item_id");