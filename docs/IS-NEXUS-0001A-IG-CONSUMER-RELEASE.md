# IS-NEXUS#0001A IG Consumer and Prime release

## Verified baseline

Vercel project `prj_iXPcH9z9z3Yxn0hermBhXpQ9pm3P` maps `auth.castleworld.app` to READY Production deployment `dpl_7BVxHk5mU5KBwaMWDEz7qPCNSGnJ`. Its source is `sociosight/is` `master` at `6dafe41dddb7c23acc18dd7fca4380966b35c67c`. Vercel reports Node `26.x`. Repository validation uses Node `24.22.0`. Public discovery and JWKS availability remain pending. Network resolution failed on the CLI runner and Vercel's fetch tool required approval unavailable in the session.

The existing four Consumer v1 routes, Identity issuance and credential registry, Nexus application registry, tenant membership and entitlement services, `IS-ADMISSION-1`, and `IS-DOMAIN#0001` are in the deployed source. `IS-ADMISSION-2` runtime source is in the deployed ancestry. Mediated admission has its own gate and an unnumbered schema proposal. The existing Consumer v1 choice flow uses the four v1 routes and its own schema through `0010`. The IG provisioning workflow also uses the existing administration journal and purpose-specific linkage from `0011` and `0012`.

The dedicated branch `feature/is-consumer-prod-0001a` was at `f7e774a` at inspection and moved to `85ae3af` when the existing operator documentation was committed during the task. `is` is configured for `https://github.com/sociosight/is.git`. The feature branch also contains the prior OAuth inventory work and Next.js 16.4.6 upgrade. These require inclusion in the release-source review when comparing the feature branch with deployed `master`.

## Release record

| Item | Current evidence or required value |
| --- | --- |
| Production Neon project and branch | Unverified. The connected Neon account does not list Sociosight. |
| Database and role | Saved Production configuration lists `neondb`, `neondb_owner` and pooled endpoint `ep-lingering-waterfall-bbwv4e2l-pooler.c-15.us-east-1.aws.neon.tech`. Verify current deployment binding and direct endpoint in Vercel and Neon before querying. |
| Production ledger | Owner reports twelve application migrations through `0013`. Actual names, checksums, grants, and Better Auth provider schema remain unverified. The repository has twelve immutable files with the historical `0005` gap. |
| Canonical IG application UUID | Pending read-only registry inspection and owner approval. Application key is `ig`. |
| Canonical Prime tenant UUID | Pending read-only registry inspection and owner approval. Coordinate the exact existing or newly approved tenant key and UUID with IG. |
| Owner identity and membership | Pending approval and verified stable IS subject. Isolate the production owner identity from Development fixtures. |
| Consumer environment | Select the real IG registration environment with IG. The single runtime profile authorizes only matching environment bindings. Use `production` for an approved Production IG registration. |
| Consumer callback and BFF Origin | Pending IG approval and evidence. Record the full HTTPS callback and exact scheme/host/port Origin separately. |
| Issuer and resource | `https://auth.castleworld.app/api/auth` and `https://auth.castleworld.app/api/nexus/v1` |
| Operation | `ig:tenant.access` in the prepared IG workflow. Adapter use and owner approval are pending. |
| Human scope ceiling | `nexus:tenants:read`, `nexus:membership:self`, `nexus:entitlements:read`, `nexus:access:evaluate` |
| OAuth profile | Dedicated human BFF web client, Authorization Code only, PKCE S256, `private_key_jwt`, DPoP, explicit consent, one exact resource and a 300-second resource token ceiling. |
| Public JWKS, client and epoch | Pending approved public ES256/P-256 keys with stable `kid`, native disabled registration, thumbprint read-back, Identity binding and disabled client generation. IG retains the private keys. |

The supplied `sociosight/ig` commit `07695c05ea7a8766089f798b9048952a41b6f28a` is unavailable in the local checkout and returned GitHub 422 for both connected accounts. The managed session required approval for both Codex task creation and GitHub issue creation and could not request it. The [local IG handoff task](IG-NEXUS-0001-IS-HANDOFF-TASK.md) records the required adapter, test and registration inputs.

## Read-only target reconciliation

1. Have the database owner match the Vercel Production binding to the exact Sociosight Neon project, branch, compute, direct TLS endpoint, database and role. Use a read-only security-reviewed connection with verified hostname and CA. Keep connection parameters private. Use the independent Sociosight production database only.
2. In a read-only repeatable snapshot with short statement and lock timeouts, confirm `current_database()`, `current_user`, PostgreSQL version and TLS. Compare `SELECT name, sha256 FROM is_schema_migrations ORDER BY name` against `sha256sum db/migrations/*.sql` from both deployed and approved release source. Confirm twelve matches through `0013` and review any drift before any write.
3. Check table existence, columns, relevant indexes, foreign keys, validated constraints, triggers and actual role privileges. Verify Better Auth's `user`, `account`, `session`, `verification`, `jwks`, `oauthClient`, `oauthResource`, `oauthClientResource`, `oauthConsent`, token and replay storage against the pinned provider. Verify `nexus_applications`, `nexus_tenants`, `nexus_tenant_membership_governance`, `nexus_tenant_memberships`, `nexus_entitlements`, `nexus_application_oauth_clients`, and registry and membership audits. Verify `identity_credential_authorities`, `identity_credential_bindings`, `identity_subject_mappings`, `identity_access_issuances`, `identity_credential_epochs`, `identity_credential_administration`, `identity_credential_events`, `identity_consumer_codes`, `identity_dpop_nonces`, `nexus_consumer_operations`, `nexus_consumer_epochs`, `nexus_consumer_revision`, and `nexus_consumer_audit`.
4. Resolve `app_key='ig'`. Check the approved Prime tenant key, existing UUIDs, ownership, last-admin governance, status, registered app links, and explicit IG entitlement. Check whether a matching OAuth registration already exists. Record names, stable IDs, enabled status, public key thumbprints and audit references only. Protect user data, raw JWKS registration bodies and provider credentials from logs. End the snapshot with `ROLLBACK`.

## Controlled deployment and activation

1. Obtain the IG handoff and approve the exact values in the release record. Reconcile the disabled-client provisioning design with the observed ledger. The `0011` journal currently restricts writes to `development`. The [unapplied schema proposal](../db/proposals/ig-consumer-administration-environments.sql) admits only the four IG workflow actions in additional environments. Assign a migration number after reconciliation and review, rehearse on a restored disposable copy, and obtain explicit migration approval before application. The four existing Consumer routes are independent of this proposed journal change and of the `IS-ADMISSION-2` schema.
2. Verify the preview database is isolated. Use a verified non-production identity and the approved preview callback, Origin, keys and environment. Run the native test matrix below and exercise the actual authorization, consent, PKCE, DPoP decision, denial, revocation and recovery flows. Confirm ordinary Google and existing Sandcastle login and authorization. Verify the intended Vercel Node version and capture Preview deployment, issuer and JWKS evidence.
3. Approve and record a point-in-time backup and test its restore in isolation. Confirm provider and runtime privileges against the reviewed target. Review the exact release SHA and its diff from Production before approving deployment or feature settings.
4. Reconcile existing IG application and Prime records with the owners. If records are absent and their creation is approved, use the Nexus operator services for registry, membership bootstrap and entitlement writes. Record the IDs and audit references. Prime must be active and platform-managed with at least one verified, active owner/admin. Authorize the exact approved stable IS subject and only the explicit IG entitlement. Preserve existing IDs and links, avoid duplicate records, and coordinate the verified canonical Prime UUID with IG before its fixture reconciliation.
5. With separate provisioning approval, set the one-action `NEXUS_IG_CONSUMER_APPROVAL` manifest for the exact reviewed IG tuple and operator. The server requires its verified session, current Nexus operator authority and exact IS Origin. If the canonical native resource is absent, prepare it first with a separately approved `resource` action. Read back the exact resource policy and approved scopes. Provision with a `provision` action and a distinct request UUID. Allow the default deny to stand while reviewing the native client, link, callback, public key `kid` and RFC 7638 thumbprints, code/PKCE/DPoP/consent flags, purpose, scope, operation, binding, epoch and journal receipt. Confirm issuance denial while disabled.
6. With independent activation approval, set an `enable` manifest with the recorded client ID and its own request UUID. The pinned provider requires the native client owner for read-back and update, so the approval should authorize that verified operator to execute it. Reconcile the linked app, exact grants, native disabled row and previous audited provisioning before enablement. Verify fresh authorization and all live acceptance cases. Remove the single-action approval setting after the window. Retain only the approved runtime settings and audit/epoch history.

The controlled endpoint is `POST /api/nexus/registry/applications/oauth/consumer/ig`. Each action manifest contains `action`, `requestId` (UUID v4), `actorId` (verified IS user ID), `applicationId`, `issuer`, `resource`, `environment`, `callback` and public `jwks`. The `enable` and `disable` actions also require the exact `clientId`. The operator request body has `requestId` and an audit `reason`. Only an identical actor/request/payload retry receives the saved outcome. A changed request or incomplete journal requires reconciliation. Legacy `NEXUS_OAUTH_ADMIN_ENABLED` remains disabled in Production.

| Runtime setting | Current and proposed Production behavior |
| --- | --- |
| `IDENTITY_NEXUS_CREDENTIALS_ENABLED` | Absent from current metadata. Set `true` in the separately approved provisioning rollout. |
| `NEXUS_CONSUMER_ENVIRONMENT` | Absent. Match the approved IG registration environment exactly. |
| `NEXUS_CONSUMER_RESOURCE` | Absent. Set `https://auth.castleworld.app/api/nexus/v1`. |
| `NEXUS_MEMBERSHIPS_ENABLED` | Absent. Set `true` after ledger and governance checks. |
| `NEXUS_CONSUMER_API_ENABLED` | Absent. Set `true` in the separately approved acceptance window. |
| `NEXUS_CONSUMER_TRUSTED_ORIGINS` | Absent. Set only the approved exact IG BFF HTTPS Origin for this pilot. |
| `NEXUS_CONSUMER_DIRECT_HTTPS_ORIGIN` | Leave unset on Vercel. |
| `NEXUS_IG_CONSUMER_APPROVAL` | Default off. Supply only the outstanding approved action during its release window. |

Vercel metadata inspection returned zero hidden Production entries. The saved local Production `BETTER_AUTH_URL` is `https://auth.castleworld.app`. Confirm the effective configuration of the immutable deployment during acceptance. Development has a separate single-environment profile and Sandcastle BFF Origin. A multi-environment deployment requires a reviewed runtime profile design. Keep each registration's actual environment and all environment-scoped bindings intact.

## Live acceptance and recovery

| Area | Required evidence |
| --- | --- |
| Identity issuance | Canonical HTTPS discovery and JWKS, Google login, preserved ordinary OIDC clients, exact callback, consent, PKCE S256 and private-key client assertion. Disabled-client issuance fails. |
| Protocol rejection | Wrong client, application, issuer, audience or environment. Missing, invalid and replayed DPoP. Expired token. Keep raw credentials and proofs out of evidence. |
| Prime policy | Approved member discovers Prime, reads own membership and IG entitlement, and receives an allowed `ig:tenant.access` decision lasting at most five seconds. Other clients/apps and other tenant memberships receive uniform denial. |
| Revocation and failure | Verify missing/revoked membership, suspended tenant, disabled/revoked entitlement, revoked client generation, rejected stale decisions and Identity/Nexus outage. Test live changes only on approved reversible pilot fixtures. |
| Compatibility | Repeat ordinary Google OIDC and existing Sandcastle checks in the applicable environments. Confirm the IG registration creates no Sandcastle or Axtor tenant entitlement. |

To disable the approved client, approve a new exact `disable` manifest. The service commits a deny generation before the native disable, preventing old credentials from authorizing even if the provider mutation is interrupted or the native owner is unavailable. Verify native disable and deny with old credentials and new authorization attempts. Close the Consumer gates if the client path or dependencies are unavailable. Investigate incomplete reservations before any retry. A later approved re-enable requires fresh authorization and tokens. An application rollback retains all membership, registry, revocation and audit records. Reserve point-in-time restore for approved incident recovery with newer-write reconciliation.

## Native validation commands

Run on `5480-deb13` in a source-only copy of the reviewed tree with the lock-matched dependency tree and no `.env*` files. The PostgreSQL suites each create a disposable synthetic cluster. The current managed session blocks their Unix socket binds.

```bash
export NVM_DIR="$HOME/.nvm"
. "$NVM_DIR/nvm.sh"
nvm use 24
node --version
npm --version
unset DATABASE_URL DATABASE_URL_UNPOOLED POSTGRES_URL POSTGRES_URL_NON_POOLING
export IS_MEMBERSHIP_PG_BIN=/usr/lib/postgresql/17/bin
npx --no-install next typegen
npm run typecheck
npm test
npm run test:identity:compat
npm run test:memberships:pg
npm run test:identity:lifecycle
npm run test:identity:administration
env -i PATH="$PATH" HOME=/tmp NEXT_TELEMETRY_DISABLED=1 \
  BETTER_AUTH_URL=https://is-build.example.test \
  BETTER_AUTH_SECRET=synthetic-local-build-only-0000000000 \
  GOOGLE_CLIENT_ID=synthetic-build-client GOOGLE_CLIENT_SECRET=synthetic-build-secret \
  DATABASE_URL=postgresql://synthetic:synthetic@127.0.0.1:1/synthetic \
  npm run build
```

Record output, exit status and exact source SHA or source manifest for each command. The `test:identity:administration` script includes the four-route Consumer and isolated IG protocol suites. The new IG suite rehearses the journal proposal in its disposable test database. Reconcile all results before the reviewed feature-branch commit and push. Production activation remains separate.

The isolated Node 24.22.0 run passed route generation, standalone typecheck and 103 standard assertions. A disposable PostgreSQL 17.11 single-user rehearsal preserved a Development journal row, accepted a marked Production IG provision row and rejected broad Production actions. The full PostgreSQL membership, provider and Consumer protocol suites remain blocked by the managed Unix socket policy. The unmodified build reached compilation and then Next.js received empty output from its TypeScript CLI subprocess. The full isolated build passed with `experimental.useTypeScriptCli: false` in the temporary copy, using the TypeScript compiler API. The repository build configuration is unmodified. Authenticated Preview and Production acceptance remain pending.
