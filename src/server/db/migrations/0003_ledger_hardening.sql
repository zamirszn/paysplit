-- Phase 1 audit hardening.
--
-- The service balances and locks, but the database must also refuse states
-- that no honest posting can produce: a header with no lines, a negative
-- derived balance, or mutated account reference data. These checks are
-- deliberate last lines of defence for direct SQL and future service bugs.
--
-- Note on currency: the service writes exactly one currency per transaction.
-- The balance trigger below enforces per-currency balance (the stronger
-- property the ledger actually needs); it is not a single-currency assertion.

-- 1. Remove the unreachable DELETE branch from the balance trigger: on DELETE,
--    NEW is unassigned and the function would raise 55000. Deletes are already
--    blocked by ledger_entries_no_delete.
DROP TRIGGER IF EXISTS ledger_entries_assert_balanced ON ledger_entries;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER ledger_entries_assert_balanced
  AFTER INSERT OR UPDATE ON ledger_entries
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION ledger_assert_balanced();
--> statement-breakpoint

-- 2. A transaction header must have at least two entries by commit. Without
--    this, a "posted" header with no lines can be inserted directly.
CREATE OR REPLACE FUNCTION ledger_assert_transaction_complete() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  entry_count integer;
BEGIN
  SELECT count(*) INTO entry_count
  FROM ledger_entries
  WHERE transaction_id = NEW.id;

  IF entry_count < 2 THEN
    RAISE EXCEPTION 'ledger transaction % must have at least two entries', NEW.id
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER ledger_transactions_complete
  AFTER INSERT OR UPDATE ON ledger_transactions
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION ledger_assert_transaction_complete();
--> statement-breakpoint

-- 3. No account may have a negative balance on its normal side. User
--    liabilities cannot go below zero, provider float cannot pay out more than
--    it holds, and clearing/revenue/expense accounts cannot be overdrawn.
--    postWithinTransaction() locks every touched account (uuid order) before
--    writing, so concurrent application postings are serialized and this
--    deferred check is race-safe. It also catches sequential direct-SQL
--    overdrafts.
CREATE OR REPLACE FUNCTION ledger_assert_non_negative() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  violated record;
BEGIN
  SELECT b.account_id, b.type, b.balance_minor
  INTO violated
  FROM account_balances b
  WHERE b.account_id IN (
      SELECT account_id FROM ledger_entries WHERE transaction_id = NEW.transaction_id
    )
    AND b.balance_minor < 0
  ORDER BY b.account_id
  LIMIT 1;

  IF FOUND THEN
    RAISE EXCEPTION 'ledger account % (%) would go negative: %',
      violated.account_id, violated.type, violated.balance_minor
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER ledger_entries_non_negative
  AFTER INSERT ON ledger_entries
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION ledger_assert_non_negative();
--> statement-breakpoint

-- 4. Ledger accounts are immutable reference data. Changing an account's
--    currency after entries exist would relabel historical money; changing its
--    owner would move money between users. Accounts are never deleted (unused
--    ones are harmless); TRUNCATE is reserved for test/migration tooling.
CREATE OR REPLACE FUNCTION ledger_prevent_account_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'ledger accounts cannot be deleted' USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.type IS DISTINCT FROM OLD.type
     OR NEW.currency IS DISTINCT FROM OLD.currency
     OR NEW.owner_user_id IS DISTINCT FROM OLD.owner_user_id
     OR NEW.wallet_id IS DISTINCT FROM OLD.wallet_id THEN
    RAISE EXCEPTION 'ledger account reference fields are immutable' USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER ledger_accounts_no_update
  BEFORE UPDATE ON ledger_accounts
  FOR EACH ROW EXECUTE FUNCTION ledger_prevent_account_mutation();
--> statement-breakpoint
CREATE TRIGGER ledger_accounts_no_delete
  BEFORE DELETE ON ledger_accounts
  FOR EACH ROW EXECUTE FUNCTION ledger_prevent_account_mutation();
