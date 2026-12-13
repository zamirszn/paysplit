-- Report the more specific "one-sided transaction" violation before the
-- balance comparison, so a transaction with a single entry fails with an
-- actionable message. Behaviour is otherwise unchanged.
CREATE OR REPLACE FUNCTION ledger_assert_balanced() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  unbalanced record;
  entry_count integer;
BEGIN
  SELECT count(*) INTO entry_count
  FROM ledger_entries
  WHERE transaction_id = NEW.transaction_id;

  IF entry_count < 2 THEN
    RAISE EXCEPTION 'ledger transaction % must have at least two entries', NEW.transaction_id
      USING ERRCODE = 'check_violation';
  END IF;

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

  RETURN NEW;
END;
$$;
