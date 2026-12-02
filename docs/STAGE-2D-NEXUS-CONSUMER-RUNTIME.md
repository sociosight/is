# Stage 2D — Nexus human consumer tenant runtime

2026-11-10. Local runtime implementation authorized by the Stage 2D request. **Default disabled. Not ready for Sandcastle activation or production cutover.** [Sandcastle handoff](SANDCASTLE-M11-NEXUS-HANDOFF.md) records the integration profile and remaining acceptance gates.

## Git baseline and ownership

Started with a clean worktree already on `feature/nexus-consumer-runtime`, at Identity checkpoint **`f8941c3feefc36d937e399e2789a6dd3a74aa898`**. That commit remains HEAD, unamended. No other Codex session/agent, branch switch, commit, push, merge or deployment occurred. All changes listed below are Stage 2D changes on top of the checkpoint. Historical migrations 0001–0008 are unchanged. No persistent `is_dev`/Neon migration, client provisioning or environment edit occurred.

The architecture remains one deployable modular monolith: Identity validates people/credentials; Nexus evaluates canonical tenant eligibility; Sandcastle owns active selection, its session and Story/Canon/Scene resource permissions. Authentication, email/domain matching and Nexus/IS administrator status never grant consumer tenant access.

## Runtime implementation

Four Next.js Node route bindings call thin shared HTTP handlers under `/api/nexus/v1`:

- `GET /me/tenants`: scope `nexus:tenants:read`, paginated self discovery, canonical UUID/key/name, role and revisions.
- `GET /tenants/{tenantId}/membership`: scope `nexus:membership:self`, effective self membership only.
- `POST /access-decisions`: scope `nexus:access:evaluate`, strict tenant/application/operation request, uniform 200 denial or audited, context-bound allow.
- `GET /tenants/{tenantId}/applications/{applicationId}/entitlements`: scope `nexus:entitlements:read`, effective calling application only; cross-app/hidden contexts use uniform 404.

`src/lib/nexus-consumer/{service,http,runtime}.ts` implements the independently testable eligibility service, transport and default-off application assembly. SQL is parameterized. There is no alternate credential mechanism, arbitrary user query, operator-route fallback, application directory, global active tenant, service/token exchange, delegation or Billing dependency.

Eligibility requires canonical UUID, active tenant, initialized governance with active administrators, active self membership, active consuming application, enabled entitlement and (for decisions) explicit enabled client/resource/environment operation grant. Endpoint reads use the approved resource-scope ceilings. Unknown/hidden/inactive/uninitialized contexts do not expose diagnostics or revisions. A globally ineligible application/client can be rejected by Identity before Nexus lookup.

Discovery cursors are random, digest-only persisted references, bound to issuer/client/user/application/token/page size and policy revision. Expiry is <=five minutes and token expiry. Every page revalidates eligibility. Policy mutations invalidate cursors; no offset/count leaks. Consumers must inspect all pages before assuming one eligible membership. Membership/tenant revisions are advisory; they never substitute for live authorization.

The service records durable redacted audit before positive response. No tokens/proofs/raw bodies/secret values are logged or persisted by Nexus. A shared database caller budget limits authenticated requests to 120/minute; nonce quotas are still supplied by Identity. Bounded cleanup/retention scheduling and perimeter unauthenticated throttling remain operational release work.

Mutation transport requires JSON, <=16 KiB streaming body and two-second read budget, exact configured HTTPS BFF Origin and no cookie authentication. No browser CORS relaxation. All responses have no-store, nosniff and request ID; nonce responses use the maintained 401 challenge helper. Canonical external HTTPS request origin is pinned; arbitrary forwarded headers do not choose trust policy. Actual HTTPS proxy acceptance remains unproven.

## Identity integration and checkpoint interface changes

The new `src/lib/identity/consumer-integration.ts` composes the checkpoint's real adapter, registry, nonce service, supported OAuth claims extension and after-hook. It validates proofs/credentials, then **rechecks Identity inside the same REPEATABLE READ transaction as Nexus policy and audit**. The transaction captures evaluation time before policy reads, checks token/nonce expiry and enforces <=2s evaluation including a post-commit check. Transport rejects already-expired decision responses. No positive cache or eventual event is used for security.

Two small checkpoint interfaces changed, clearly visible in the Stage 2D diff:

1. `GrantEvidence.authorizationCodeDigest` is populated only from native successfully validated authorization-code input in `provider-issuance.ts`.
2. `RegistryOptions.validateIssuance(tx, issuance, grant)` runs **inside** `registerIssuance` after its authority lock and live binding checks. The consumer composition uses it to enforce grant provenance/generations and `private_key_jwt`; the existing 2C.2 tests retain their original profile when the callback is absent.

These changes are necessary because checking code generations before a separate issuance transaction would permit a disable/re-enable race. No weakening or acceptance bypass is added; migration 0008 is untouched.

`src/lib/auth.ts` adds opt-in assembly only. With the Identity gate absent, current Google/OIDC configuration is unchanged. With explicit valid HTTPS configuration, the provider receives the consumer extension and before/after hooks, approved scopes and per-client resource enforcement; resources are not auto-seeded. JWKS/replay dependencies use the same pinned provider. The default application instance grants **no internal lifecycle administration authority** (`authorize` denies); privileged provisioning/maintenance must use separately reviewed internal authorization, not a new public route.

### Remaining-blocker decisions

| Prior blocker | Initial human runtime treatment |
| --- | --- |
| Administration integration | Mandatory. Gated before-hook denies native update/delete/key or secret rotation for bound consumer clients; resource mutation paths are denied. Missing client identity on those mutation paths also denies. This prevents an untracked native disable→enable/rotation bypass. Emergency disable uses Identity generations through reviewed internal governance; no native mutation/recovery UI is exposed here. Direct privileged DB/config changes remain a trusted operations boundary requiring invalidation and explicit approval |
| Outstanding authorization codes | Mandatory and implemented for the gated resource profile. Before native authorization, capture client generation; after provider creates a code, use supported provider hashing/verification APIs to store only its digest, verified client/session/user, generations and expiry in 0010. Registration compares those generations and atomically binds the code to the exact token identifier/digest while holding its issuance lock. Every resource validation rechecks that binding and private-key client method, so pre-profile positive registry rows cannot become accepted credentials. Registered code provenance is retained through at least token expiry+30 days; cleanup must respect `registered_until`, not just the original code expiry. Unknown/pre-integration codes cannot register. A code outstanding across invalidation/re-enable returns no usable token; protocol test verifies 503 and old-token denial, followed by successful fresh authorization |
| Current user security | Mandatory existing checks are enforced: exact verified subject/user/session, individual revocation, user/session/client/sender/signing-key generations and live binding. No global suspension/block feature currently exists; `suspendUser` remains unsupported and admission removal remains login-only. A global block/login-suspension product requires separate authorization; this runtime does not claim to implement it |
| HTTPS/browser acceptance | Mandatory **before live activation/cutover**, not established by HTTP-shaped tests. Persistent TLS/OAuth/browser/proxy acceptance and separate activation approval remain blockers |

The initial application assembly is public-subject only unless an authenticated pairwise introspection dependency is explicitly supplied to the composition. Missing pairwise support fails issuance; there is no email/subject fallback. Existing foundation tests continue proving pairwise persistence/resolution separately. Client registration/provisioning is not performed by application startup.

The native integration is deliberately restrictive for dedicated consumer clients. A supported governance/provisioning/recovery workflow, pairwise observer if needed, code-consent resume through actual browser flows, key operational policy and load/timeout/cleanup review are release gates. This does not claim every administrative action is usable in production today.

## Consistency, selection and revocation

One bounded snapshot contains uncached Identity state, tenant/governance, self membership, app, entitlement, operation grant and revisions, plus audit. `validUntil <= min(evaluatedAt+5s, credential expiry, nonce expiry)`. Membership or entitlement changes committed before a new snapshot deny. Tests pause an older snapshot, commit revocation through another connection, and verify the older allow stays bounded while new decisions deny. Earlier in-flight work cannot be retroactively undone; Sandcastle owns deadlines, idempotency and compensation.

Sandcastle owns active selection: zero eligible tenants -> no selection; one -> optional auto-selection; multiple -> user choice. Store selection in tamper-resistant server-controlled consumer session state and revalidate before protected tenant operations and queue execution/side effects. A 12-hour application session is not 12-hour tenant authorization. No IS preference or tenant-ID rewrite was added.

## Migration review

Local history ends at candidate Identity 0008; new additive candidates are:

- **0009 Nexus:** explicit disabled-by-default operation grants; monotonic tenant/application/entitlement/membership and coarse consumer-grant revisions/tombstones; global policy revision for cursor invalidation; server-side cursors; redacted audit; persistent caller rate budgets. Triggers cover existing authorized writers and direct SQL row changes without replacing 0007's last-admin functions. Consumer membership revision is separate from Stage 1's optimistic write version. Trigger-owned epoch rows reject reset/delete/truncate; delete/recreate cannot reset revision. No automatic memberships, entitlements or operation grants.
- **0010 Identity:** generation-bound authorization-code sidecar only, referencing the existing authority. No provider-owned tables or 0008 checksums are modified. Default provider storage is explicitly hashed, and the integration uses the supported provider hashing API rather than reimplementing it.

Apply only after separate exact target/branch/ledger/checksum/grant/backup/restore review. Do not assume 0008 exists in `is_dev`, fill 0005, edit history or use an unverified default test URL. Fresh and populated disposable migration fixtures exercise the entire sequence. Both existing PostgreSQL fixtures were adjusted only to apply migrations in numeric order as new successors appear; all prior acceptance assertions remain.

Runtime roles must lack ownership/DDL/TRUNCATE/sidecar-reset privileges; SQL owners can disable triggers and remain trusted operators. New state and audits need explicit retention/cleanup schedules before sustained production traffic. Operation grants/provisioning must be separately authorized and auditable; no policy management endpoint is introduced here.

## Gates and live status

`NEXUS_CONSUMER_API_ENABLED` defaults false. Both `NEXUS_MEMBERSHIPS_ENABLED=true` and a valid opt-in Identity integration are prerequisites; enabling the API alone returns 503. Identity assembly requires `IDENTITY_NEXUS_CREDENTIALS_ENABLED=true`, canonical HTTPS `BETTER_AUTH_URL`, exact same-origin `/api/nexus/v1` `NEXUS_CONSUMER_RESOURCE`, and environment `development|staging|production`. POST additionally requires an exact configured HTTPS origin in `NEXUS_CONSUMER_TRUSTED_ORIGINS`. No flags or environment files were changed. Missing schema/binding/grant/keys/readiness fails closed.

Read-only native development readiness returned **200**, and the consumer probe returned **404** for `/api/nexus/v1/me/tenants`, confirming gate-off behavior. No protected live token flow, Google browser login, consumer callback or Sandcastle execution was tested. The current HTTP development topology is not suitable for enabled resource acceptance and was not silently changed.

## Validation

Node v24.22.0 / npm 11.19.1. Tests never read `DATABASE_URL`; their temporary PostgreSQL clusters and loopback HTTP server contain synthetic data only. The HTTP test server constructs the fixed trusted external HTTPS URL internally; this is real TCP handler/protocol/database integration, **not real TLS or a deployed Next.js browser round trip**. The four Next route modules are thin bindings to those tested production handler factories.

| Check | Result |
| --- | --- |
| `npm run test:consumer:pg` | PASS: 34 tests including foundation parent/cases and 14 Stage 2D cases; real provider/private-key issuance, HTTP transport, cross-user isolation, hidden contexts, pagination, signature/type/audience/registry denial, DPoP/replay, code generations, audit failure, independent-connection revocation snapshots, expiry and outages |
| `npm run test:identity:compat` | PASS: 31 pinned-provider tests |
| `npm run test:memberships:pg` | PASS: 26 tests, including READ COMMITTED/REPEATABLE READ last-admin races, authorization/CSRF, audit and migration compatibility |
| Route generation / typecheck / standard tests / build | PASS: Next route generation; TypeScript; `npm test` (8 file-level sandbox results), equivalent outside-sandbox runner (63 tests); production build outside sandbox |
| OpenAPI | PASS with existing pinned Swagger Parser 12.1.0; four human paths marked implemented/default-disabled; other paths deferred; narrowed request profile and tenant key recorded |

Sandbox PostgreSQL runs failed and were rerun outside sandbox. Baseline/build validation uses a fresh `/tmp/is-stage2d-validation-*` source copy without private environment files and synthetic settings with an unreachable loopback database. No live workspace `.next` replacement. A sandbox build compiled then reproduced the known TypeScript subprocess-output failure; its outside-sandbox rerun passed with expected synthetic unreachable-database warnings. No deployment or cross-application acceptance is inferred.

## Commit/release recommendation and rollback

Keep every change in this report as a separate Stage 2D commit on the feature branch; do not amend checkpoint `f8941c3`. The exact commit manifest is recorded below. After review of code, migrations, tests and the explicit release limitations, pushing the feature branch for review is reasonable; it is **not** a recommendation to deploy, migrate persistent databases or enable Sandcastle enforcement. No push was performed.

Before activation: reconcile actual target state and immutable migration history, rehearse additive migration/backup/old-code compatibility and runtime grants; provision dedicated HTTPS/private-key client/resource/binding/operation grants with audit/read-back under separate authorization; exercise browser login/consent/resume and HTTPS proxy/challenges, actual Node routes and Sandcastle execution deadlines; review incident invalidation/recovery and current-security semantics; then separately approve activation for narrow cohorts.

Rollback disables consumer/Identity gates or returns deny-safe unavailable, preserves existing Google/OIDC settings and all additive audit/cursors/generations/mappings/revocation/epoch state, and restores compatible application code. No down migration, ledger edit, token resurrection or permissive legacy fallback. Once consumers enforce central decisions, freeze affected operations during incompatible rollback rather than bypass committed revocations.


## Exact Stage 2D commit manifest

Commit these files together on `feature/nexus-consumer-runtime`, preserving checkpoint `f8941c3`:

```text
db/migrations/0009_nexus_consumer_runtime.sql
db/migrations/0010_identity_consumer_code_barrier.sql
docs/NEXUS-CONSUMER-API-CONTRACT.md
docs/NEXUS-CONSUMER-IMPLEMENTATION-PLAN.md
docs/NEXUS-CONSUMER-SECURITY.md
docs/SANDCASTLE-M11-NEXUS-HANDOFF.md
docs/STAGE-2D-NEXUS-CONSUMER-RUNTIME.md
docs/openapi/nexus-consumer-v1.openapi.json
package.json
src/app/api/nexus/v1/access-decisions/route.ts
src/app/api/nexus/v1/me/tenants/route.ts
src/app/api/nexus/v1/tenants/[tenantId]/applications/[applicationId]/entitlements/route.ts
src/app/api/nexus/v1/tenants/[tenantId]/membership/route.ts
src/lib/auth.ts
src/lib/identity/consumer-integration.ts
src/lib/identity/credential-registry.ts
src/lib/identity/provider-issuance.ts
src/lib/nexus-consumer/http.ts
src/lib/nexus-consumer/runtime.ts
src/lib/nexus-consumer/service.ts
tests/integration/nexus-memberships.test.mjs
tests/protocol/identity-lifecycle.test.mjs
tests/protocol/nexus-consumer-runtime.mjs
```

No commit or push was created. Do not stage private environment files, generated `.next`/TypeScript output or any consumer repository. `git diff --check` passed; the working tree contains only the listed Stage 2D changes.

## IS-CONSUMER-PROD#0001A production readiness

The production alias `sandcastle-auth.vercel.app` resolves to ready Vercel deployment `dpl_3RgHdthksf8R2XK3DDaQVqkGeGDV`, SHA `6dafe41dddb7c23acc18dd7fca4380966b35c67c`. The read-only inventory candidate `acab661ac8da5e1372f823263a15808165b427fe` is the ready Preview on `feature/is-oauth-admin-0001` and is the base for this checkpoint. Review the inventory with credentials disabled before releasing it. This Preview status establishes deployment availability. Authenticated role-matrix and Consumer protocol acceptance remain separate.

OIDC login keeps its existing clients, provider, callbacks and sessions. The human Nexus Consumer client has its own purpose, exact resource and credential policy. IS-mediated admission and domain-bound admission have independent contracts and release gates. The initial Consumer activation does not require either admission gate. Service clients and delegation require separate contract approval.

### Production settings after approval

| Setting | Planned value |
| --- | --- |
| `BETTER_AUTH_URL` | Preserve the existing canonical value. Verify discovery at `https://sandcastle-auth.vercel.app/api/auth/.well-known/openid-configuration` or the provider's advertised discovery URL before adopting the resource below. |
| `NEXUS_CONSUMER_ENVIRONMENT` | `production` |
| `NEXUS_CONSUMER_RESOURCE` | `https://sandcastle-auth.vercel.app/api/nexus/v1`, conditional on that origin matching the canonical Identity origin |
| `IDENTITY_NEXUS_CREDENTIALS_ENABLED` | `true` after provider/schema and existing OIDC regression acceptance |
| `NEXUS_MEMBERSHIPS_ENABLED` | `true` after schema and target tenant governance verification |
| `NEXUS_CONSUMER_API_ENABLED` | `true` in the approved pilot deployment after initial disabled-client reconciliation |
| `NEXUS_CONSUMER_TRUSTED_ORIGINS` | Exact owner-approved Production BFF HTTPS origin for POST. Approval pending. |
| `NEXUS_OAUTH_ADMIN_ENABLED` | `false` throughout |
| `NEXUS_CONSUMER_DIRECT_HTTPS_ORIGIN` | Unset for the Vercel pilot |

Vercel metadata lists `BETTER_AUTH_URL` and `DATABASE_URL` in Production. It lists none of the Consumer configuration or feature-gate names above. These are current project metadata observations. They do not establish the immutable deployment's effective settings.

### Read-only production database verification

1. The database owner confirms the exact Vercel-to-Neon project ID, branch ID, endpoint and database in the respective dashboards. The connector's Neon project list and Vercel's variable names do not establish this mapping. The prior `neondb`, `neondb_owner`, PostgreSQL 18.7 and through-0007 evidence is historical.
2. On the Debian host, use the already verified direct TLS connection for that exact target and an approved read-only role. Keep connection settings private. Confirm the endpoint-to-branch mapping independently. In the verified session run the bounded metadata queries below. If an object is missing, record it and stop. Compare the complete ledger to release-source hashes using `sha256sum db/migrations/*.sql` locally.
3. Verify provider tables and columns from the pinned Better Auth schema separately, including native OAuth resource and client/resource associations and the provider's key, session and replay storage. Check runtime grants and ownership. The Consumer path requires the membership foundation in 0007, Identity lifecycle 0008, Nexus runtime 0009, the provider code barrier 0010, administration journal 0011 and explicit client purposes 0012. Migration 0013 belongs to domain bindings and needs its own reconciliation for a release that uses that feature. Preserve the immutable migration sequence and the 0005 gap. Use the [production database runbook](OPERATIONS-PRODUCTION-DB-MIGRATION.md) for separately approved schema work.

```sql
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '5s';
SET LOCAL lock_timeout = '2s';
SET LOCAL idle_in_transaction_session_timeout = '10s';
SELECT current_database(), current_user, current_setting('server_version'),
       current_setting('transaction_read_only');
SELECT to_regclass('is_schema_migrations'),
       to_regclass('nexus_application_oauth_clients'),
       to_regclass('identity_credential_bindings'),
       to_regclass('identity_credential_administration'),
       to_regclass('"oauthClient"'),
       to_regclass('"oauthClientResource"'),
       to_regclass('"oauthResource"');
SELECT name, sha256 FROM is_schema_migrations ORDER BY name;
ROLLBACK;
```

### Controlled provisioning and activation sequence

1. Obtain contract and owner approval for one server-owned production registration profile. Record the exact application UUID, HTTPS callback, issuer, single resource, public ES256 JWKS and custodian, scope ceiling, operation allowlist, test identity and approved test tenant entitlements. The production callback and public-key handoff are pending. Existing OIDC registrations and Development fixtures supply neither.
2. Review a production-only, one-profile provisioning workflow before implementing it. It must require independently authorized operators with a current verified session, exact request Origin and an auditable request ID. The server must bind the approved tuple before provider mutation, serialize duplicate requests and verify exact native-provider state. Reuse supported provider APIs and the atomic disabled provisioning bridge. The first committed native state and Identity epoch must deny issuance. Record the exact binding and journal and reconcile incomplete attempts before retries. The current Development endpoint remains ineligible for this step.
3. Rehearse the workflow and rollback on isolated PostgreSQL with the pinned provider. Pass native protocol, authorization, tenant isolation, revocation, build and gate-off Preview checks. Reconcile the exact production ledger and provider schema in read-only mode before requesting separate write approval.
4. With separate approval, deploy/configure the approved pilot profile while its registration remains disabled. Verify issuer discovery and existing OIDC login. Provision exactly one disabled client through the reviewed workflow and read back callback, audience, provider client status, deny epoch, audit receipt and lack of unintended grants. Verify issuance fails while disabled.
5. With independent enablement approval, enable only the recorded client and approved pilot access. Verify private-key JWT, PKCE, explicit consent, DPoP, single-audience issuance, stable subject mapping, same-tenant decisions and cross-tenant denial. Keep general administration disabled. End the pilot by denying the client epoch, disabling the native client and revoking affected credentials through the separately approved revocation path. Verify subsequent issuance and access denial and preserve audit records. Roll back the application and gates if required while retaining revocation state and records.

The production registration and activation sequence is design-only pending contract review and target evidence. This checkpoint includes fail-closed configuration regression coverage and no production provisioning capability.

## IS-CONSUMER-PROD#0001C Production IS with a Development consumer

This profile is distinct from a future Sandcastle Production registration. IS is the production-hosted issuer and resource server. The approved Sandcastle BFF and its client registration stay in `development`. The future `studio.castleworld.app` deployment is outside this release.

### Registration evidence and release prerequisite

The historical LAN Development receipt proves only the registration at the local issuer. Verify the production-hosted record by resolving the exact canonical Sandcastle application UUID and joining its purpose-specific `development` association to the native client, native resource link, Identity binding and operation grant. Use the already approved read-only Debian target verification and ledger procedure above. In the same read-only snapshot, confirm:

- Native client ID and status, exact registered HTTPS callback, public ES256 key IDs and approved public JWKS fingerprint, Authorization Code, required PKCE, `private_key_jwt`, DPoP and explicit consent.
- Exactly one enabled binding for the approved issuer, audience, client, application and Development environment. Verify the matching native resource and the four human scopes listed in the [Sandcastle handoff](SANDCASTLE-M11-NEXUS-HANDOFF.md), plus the enabled `sandcastle:tenant.access` operation. Verify client generation state and application status.
- Existing active pilot membership and application-entitlement records against the approved test identities and tenants. Record stable identifiers through the approved private channel. Exclude credentials, raw key documents, sessions and tokens from the release record.

A missing, differently bound or ambiguous registration stops this release. A disabled client requires separate action-specific approval before enablement. A registration bound to the LAN issuer or audience is ineligible for the Vercel issuer. Reuse only the already verified Vercel-hosted registration and its existing Development credentials.

### Compatibility proposal

The current runtime constructs one Consumer profile. `NEXUS_CONSUMER_ENVIRONMENT` selects the registered client environment used at consent, issuance, resource authorization and eligibility checks. It is independent of the Vercel host environment. Setting it to `production` would deny a correctly registered Development client. Setting it to `development` scopes the deployment to the entire matching Development registration class. The current runtime has no single-client pilot selector.

Review a default-deny selector for the exact server-approved client ID and canonical application UUID under the existing fixed issuer, resource and Development environment. Apply it before consent and code authorization, at token issuance and redemption, and in the resource/eligibility and operation checks. Match against the live Identity binding, purpose-specific Nexus association and native provider state within the same authorization snapshot. A request's client or environment fields cannot establish an approved registration. Unset, ambiguous or mismatched pilot policy must deny. Preserve the existing code and token generation checks and protected provider mutation behavior. Do not add a broader environment allowlist or production administration endpoint. If more environments are later needed, each requires a reviewed registration profile.

After an approved release checkpoint, retain the canonical IS issuer and set `NEXUS_CONSUMER_RESOURCE=https://sandcastle-auth.vercel.app/api/nexus/v1` only after exact discovery and database binding verification. Use `NEXUS_CONSUMER_ENVIRONMENT=development` and the reviewed pilot selector. Configure `NEXUS_CONSUMER_TRUSTED_ORIGINS` with the exact verified Development BFF HTTPS Origin. The callback is the native registration's exact HTTPS URI. Leave `NEXUS_CONSUMER_DIRECT_HTTPS_ORIGIN` unset on Vercel and keep `NEXUS_OAUTH_ADMIN_ENABLED=false`. Separately approve `IDENTITY_NEXUS_CREDENTIALS_ENABLED=true`, `NEXUS_MEMBERSHIPS_ENABLED=true` and `NEXUS_CONSUMER_API_ENABLED=true` after the canary build, schema reconciliation, role-matrix checks and rollback rehearsal. Require default-off acceptance before activation. No membership, entitlement or credential changes are implicit in configuration approval.

### Live pilot acceptance

Use the existing Development BFF and the approved pilot identities. Verify existing IS OIDC login before and after activation. Use the dedicated Consumer client to exercise consent and Authorization Code + PKCE, then confirm DPoP-bound issuance for the exact Vercel issuer and resource. Verify tenant discovery, self-membership, entitlement reads and access decisions with authorized tenants. Check cross-tenant denial in both directions, proof replay, wrong audience, wrong client and expired credentials. Rehearse membership and entitlement revocation in disposable PostgreSQL and verify previously issued credentials fail with the new live state. Any live revocation exercise must use separately approved pilot fixtures and a reviewed restoration plan. Check dependency outage and conflicting registrations in isolation. Close the window with OIDC availability and Consumer deny/rollback evidence.

The database target, registration, BFF Origin and callback are unverified, and authenticated live acceptance has not run. This checkpoint is a contract proposal and adds no runtime capability.
