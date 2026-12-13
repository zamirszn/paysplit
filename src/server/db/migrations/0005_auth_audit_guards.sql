-- Audit and KYC event history are append-only, like the ledger. Corrections
-- are new records; UPDATE/DELETE are refused even for direct SQL.
CREATE OR REPLACE FUNCTION audit_prevent_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only: % is not allowed', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'check_violation';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER audit_logs_no_update
  BEFORE UPDATE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION audit_prevent_mutation();
--> statement-breakpoint
CREATE TRIGGER audit_logs_no_delete
  BEFORE DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION audit_prevent_mutation();
--> statement-breakpoint
CREATE TRIGGER kyc_events_no_update
  BEFORE UPDATE ON kyc_events
  FOR EACH ROW EXECUTE FUNCTION audit_prevent_mutation();
--> statement-breakpoint
CREATE TRIGGER kyc_events_no_delete
  BEFORE DELETE ON kyc_events
  FOR EACH ROW EXECUTE FUNCTION audit_prevent_mutation();
