-- Database-enforced ledger invariants. Application code cannot be trusted
-- with money alone: the database refuses unbalanced, one-sided, mutated or
-- cross-currency ledgers even if a bug or a manual query bypasses the service.

-- 1. Append-only: ledger rows may never be updated or deleted. Corrections are
--    new reversing transactions (see docs/01-ARCHITECTURE.md).
CREATE OR REPLACE FUNCTION ledger_prevent_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'ledger is append-only: % is not allowed on %', TG_OP, TG_TABLE_NAME
    USING ERRCODE = 'check_violation';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER ledger_transactions_no_update
  BEFORE UPDATE ON ledger_transactions
  FOR EACH ROW EXECUTE FUNCTION ledger_prevent_mutation();
--> statement-breakpoint
CREATE TRIGGER ledger_transactions_no_delete
  BEFORE DELETE ON ledger_transactions
  FOR EACH ROW EXECUTE FUNCTION ledger_prevent_mutation();
--> statement-breakpoint
CREATE TRIGGER ledger_entries_no_update
  BEFORE UPDATE ON ledger_entries
  FOR EACH ROW EXECUTE FUNCTION ledger_prevent_mutation();
--> statement-breakpoint
CREATE TRIGGER ledger_entries_no_delete
  BEFORE DELETE ON ledger_entries
  FOR EACH ROW EXECUTE FUNCTION ledger_prevent_mutation();
--> statement-breakpoint

-- 2. An entry's currency must equal its account's currency. This stops a
--    well-formed-looking NGN/USD mix inside one account.
CREATE OR REPLACE FUNCTION ledger_entry_check_currency() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  account_currency char(3);
BEGIN
  SELECT currency INTO account_currency
  FROM ledger_accounts
  WHERE id = NEW.account_id;

  IF account_currency IS NULL THEN
    RAISE EXCEPTION 'ledger account % does not exist', NEW.account_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  IF account_currency <> NEW.currency THEN
    RAISE EXCEPTION 'entry currency % does not match account currency %',
      NEW.currency, account_currency
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER ledger_entries_check_currency
  BEFORE INSERT ON ledger_entries
  FOR EACH ROW EXECUTE FUNCTION ledger_entry_check_currency();
--> statement-breakpoint

-- 3. Every transaction must be balanced per currency (debits == credits) and
--    contain at least two entries. Deferred so a multi-line posting can insert
--    its lines one at a time inside the same transaction; checked at COMMIT.
CREATE OR REPLACE FUNCTION ledger_assert_balanced() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  unbalanced record;
  entry_count integer;
BEGIN
  SELECT
    currency,
    SUM(CASE WHEN direction = 'D' THEN amount_minor ELSE 0 END) AS debits,
    SUM(CASE WHEN direction = 'C' THEN amount_minor ELSE 0 END) AS credits
  INTO unbalanced
  FROM ledger_entries
  WHERE transaction_id = NEW.transaction_id
  GROUP BY currency
  HAVING SUM(CASE WHEN direction = 'D' THEN amount_minor ELSE 0 END)
      <> SUM(CASE WHEN direction = 'C' THEN amount_minor ELSE 0 END)
  LIMIT 1;

  IF FOUND THEN
    RAISE EXCEPTION 'ledger transaction % is unbalanced for %: debits % <> credits %',
      NEW.transaction_id, unbalanced.currency, unbalanced.debits, unbalanced.credits
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT count(*) INTO entry_count
  FROM ledger_entries
  WHERE transaction_id = NEW.transaction_id;

  IF entry_count < 2 THEN
    RAISE EXCEPTION 'ledger transaction % must have at least two entries', NEW.transaction_id
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER ledger_entries_assert_balanced
  AFTER INSERT OR UPDATE OR DELETE ON ledger_entries
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION ledger_assert_balanced();
--> statement-breakpoint

-- 4. Derived balances. No mutable balance column exists anywhere; every
--    balance is the sum of immutable entries. `balance_minor` is expressed on
--    the account's normal side: assets/expenses (debit-normal) positive when
--    debited, liabilities/revenue (credit-normal) positive when credited.
CREATE OR REPLACE VIEW account_balances AS
SELECT
  a.id AS account_id,
  a.type,
  a.currency,
  COALESCE(SUM(CASE WHEN e.direction = 'D' THEN e.amount_minor ELSE -e.amount_minor END), 0)::bigint
    AS net_debit_minor,
  CASE
    WHEN a.type IN ('PROVIDER_FLOAT', 'PROVIDER_FEES')
      THEN COALESCE(SUM(CASE WHEN e.direction = 'D' THEN e.amount_minor ELSE -e.amount_minor END), 0)::bigint
    ELSE COALESCE(SUM(CASE WHEN e.direction = 'C' THEN e.amount_minor ELSE -e.amount_minor END), 0)::bigint
  END AS balance_minor
FROM ledger_accounts a
LEFT JOIN ledger_entries e ON e.account_id = a.id
GROUP BY a.id, a.type, a.currency;
