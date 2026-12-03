-- Existing registrations retain their origins, ownership, grants, and journal history.
ALTER TABLE nexus_application_oauth_clients
  ADD COLUMN consumer_origin text CHECK (
    consumer_origin IS NULL OR (purpose = 'nexus_consumer' AND consumer_origin ~ '^https://[^/?#]+$')
  );

CREATE TABLE nexus_consumer_application_operations (
  application_id uuid NOT NULL REFERENCES nexus_applications(id) ON DELETE RESTRICT,
  environment text NOT NULL CHECK (environment IN ('development', 'staging', 'production')),
  operation text NOT NULL CHECK (operation ~ '^[a-z][a-z0-9_.:-]{1,119}$'),
  PRIMARY KEY (application_id, environment, operation)
);
INSERT INTO nexus_consumer_application_operations (application_id, environment, operation)
  SELECT DISTINCT b.application_id, b.environment, g.operation
  FROM nexus_consumer_operations g
  JOIN identity_credential_bindings b USING (issuer, client_id, audience, environment)
  WHERE g.enabled AND b.enabled;

-- Preserve the constraint name used by the legacy pilot's readiness check.
-- Keep its validation semantics while adding a distinct, audited generic profile.
ALTER TABLE identity_credential_administration
  DROP CONSTRAINT identity_credential_administration_consumer_environment_check,
  DROP CONSTRAINT identity_credential_administration_action_check,
  ADD CONSTRAINT identity_credential_administration_action_check
    CHECK (action IN ('resource','provision','disable','enable','keys','revoke_token','invalidate','retire','register_operation')),
  ADD CONSTRAINT identity_credential_administration_consumer_environment_check CHECK (
    CASE WHEN result @> '{"profile":"generic"}'::jsonb THEN
      environment IN ('development','staging','production')
    ELSE environment = 'development' OR (
      environment IN ('staging','production') AND action IN ('resource','provision','enable','disable')
      AND result @> '{"profile":"ig"}'::jsonb
    ) END
  );
