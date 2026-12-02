-- Candidate for separate ledger reconciliation, review and approval.
-- Keep historical Development rows and restrict new environments to the IG workflow.
ALTER TABLE identity_credential_administration
  ADD CONSTRAINT identity_credential_administration_consumer_environment_check
  CHECK (
    environment = 'development' OR (
      environment IN ('staging', 'production')
      AND action IN ('resource', 'provision', 'enable', 'disable')
      AND result @> '{"profile":"ig"}'::jsonb
    )
  ),
  DROP CONSTRAINT identity_credential_administration_environment_check;
