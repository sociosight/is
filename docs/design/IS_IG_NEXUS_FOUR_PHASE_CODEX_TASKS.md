# IS / IG — Four-phase Nexus Codex tasks

**Agreed:** 2026-12-07  
**Status:** Task definitions ready; this document does not claim implementation or hosted acceptance.  
**Repositories:** `sociosight/is` and `sociosight/ig`. Each implementation task changes only its own repository.  
**Architecture authority:** [IS–Nexus–Application Authorization Boundaries](IS_NEXUS_APPLICATION_AUTHORIZATION_BOUNDARIES.md).

## Outcome

**One normal sign-in, zero manual Nexus renewals during a valid authorization lifetime.**

The user-facing **Renew** button must be removed in Phase 1. Ordinary users must not manage Consumer credentials or encounter five-minute renewal interruptions. Keep short-lived access tokens at a maximum of 300 seconds; applications obtain replacements automatically. Actual human-session termination can require normal sign-in, and revoked access must be denied.

Phase 2 removes the separate initial Nexus authorization step for operator-approved first-party Consumers. Phase 3 consolidates admission evidence. Phase 4 removes the obsolete cross-service application-operation dependency.

## Task index and sequence

| Phase | IS task | IG task | Joint acceptance |
| --- | --- | --- | --- |
| 1 — Automatic continuation | [IS-NEXUS-TCA-P1](#is-nexus-tca-p1) | [IG-NEXUS-TCA-P1](#ig-nexus-tca-p1) | IG works across repeated token expirations; Renew button removed. |
| 2 — Transparent initial authorization | [IS-NEXUS-TCA-P2](#is-nexus-tca-p2) | [IG-NEXUS-TCA-P2](#ig-nexus-tca-p2) | Approved first-party registration reaches an authorized workspace after normal IS sign-in, without an extra Nexus action. |
| 3 — Unified admission | [IS-NEXUS-TCA-P3](#is-nexus-tca-p3) | [IG-NEXUS-TCA-P3](#ig-nexus-tca-p3) | One admission evaluation replaces IG's redundant membership-plus-decision pair; consistency and denials preserved. |
| 4 — Remove application-operation grants | [IS-NEXUS-TCA-P4](#is-nexus-tca-p4) | [IG-NEXUS-TCA-P4](#ig-nexus-tca-p4) | New path has no `ig:tenant.access` dependency; affected Consumers migrated and redundant machinery retired safely. |

Phase 1 IS corresponds to the previously drafted IS-NEXUS-TCA#0001A / Phase A. Phase 1 IG continues IG-NEXUS#0003 and its #0003A audit; it does not renumber or replace their history.

Execute one selected task at a time. Within each phase, IS publishes the exact implemented contract and test evidence before IG implements against it. IG may prepare an adapter and tests after the contract is fixed; fixtures alone never establish interoperability. Complete joint acceptance before starting the next phase. Phase 4 has three checkpoints within the same phase: **IS replacement available → IG migrated and accepted → IS legacy retirement**.

## Shared instructions — include with every task

### Preparation and ownership

- Read current repository `AGENTS.md`, `docs/ROADMAP.md`, this document and the architecture authority above. Respect current user authorization and distinguish historical status notes from current assignments.
- Work in a dedicated branch from the verified integration baseline. Preserve uncommitted work, accepted tags, IDs, records and historical migrations; no resets, force pushes or unrelated refactors.
- IS owns authentication and credentials; Nexus owns canonical tenancy, membership and application admission; IG owns application sessions, resources, action permissions and worker execution. Keep IS generic across applications and environments.
- On IS, use the supported Node runtime from `AGENTS.md` and the pinned provider source/lockfile. Current reviewed package declaration pins Better Auth packages to 1.7.10; verify the executing checkout rather than assuming that remains true. Use native Debian Codex CLI for provider/PostgreSQL work as the roadmap directs.
- On IG, verify the active review/integration branch. The reviewed remote `main` is not the latest Nexus reference; do not assume it is the task baseline. Preserve the accepted reference and the #0003/#0003A review patch.
- Read both complete IG-NEXUS#0003 and #0003A handoffs and record exact paths/commit or working-tree provenance. They were not present in the remote IG refs inspected for this packet; the supplied audit and cross-project handoff are requirements, not substitutes for unseen implementation details. Locate the documents in the active IG checkout. If missing, identify the specific gap before changing dependent behavior; continue independently supported inspection.
- IS reference files include `docs/NEXUS-CONSUMER-API-CONTRACT.md`, `docs/STAGE-2C1-CREDENTIAL-LIFECYCLE.md`, `docs/STAGE-2C2-IDENTITY-LIFECYCLE.md`, `docs/STAGE-2D-NEXUS-CONSUMER-RUNTIME.md`, `docs/NEXUS-CONSUMER-ADMINISTRATION.md`, `src/lib/identity/`, and `src/lib/nexus-consumer/`. Historical draft statements must be reconciled against current code.
- IG reference files include `docs/ROADMAP.md`, `docs/nexus-consumer-integration-release.md`, `docs/tenant-settings.md`, `docs/service-access.md`, `docs/async-continuations.md` and the active audit/handoffs.

### Scope and security boundaries

- The four relevant Nexus API scopes are `nexus:access:evaluate`, `nexus:entitlements:read`, `nexus:membership:self` and `nexus:tenants:read`. They authorize Nexus API access and do not prove tenant membership or IG resource permission.
- The IG audit identifies `ig:tenant.access` as an **operation identifier** evaluated against the exact Consumer registration. It is separate from those OAuth scopes. Preserve its v1 enforcement through Phases 1–3; remove the dependency through Phase 4's migration.
- “Operation-grant retirement” never means deleting OAuth authorization-code/refresh grant types, approved API scopes, application trust, tenant entitlement, or IG-local permissions.
- Preserve verified human identity and session binding, PKCE, existing `private_key_jwt`, DPoP/nonce/replay checks, issuer/audience/environment binding, canonical tenant isolation, active membership, entitlement, revocation, audit and fail-closed behavior.
- Credential continuation does not authorize a resource action. Retain current admission freshness and resource/worker checks; a five-minute token is not a five-minute cached admission decision.
- Keep human OIDC login and Consumer OAuth registrations separate. Do not add per-user/per-tenant clients, JWKS, application-specific IS endpoints, alternative identity stores or custom crypto.
- Preserve the deployed contract until the replacement passes its stated checks. Do not introduce permissive fallbacks, extend token/decision validity for convenience, or rename a retired permission registry.
- IG worker changes must use the existing queue abstraction for local Redis/RQ and production Vercel Queue. Do not require Redis in production. Reauthorize consequential side effects and prevent duplicate provider submissions or charges during retry/recovery.

### Delivery, testing and release

- Each task delivers a reviewable implementation, exact contract or Consumer adoption evidence, focused positive/negative regressions and required repository checks. Do not stop after a plan when the selected task authorizes implementation and prerequisites are available.
- Use real isolated PostgreSQL/provider integration tests for transaction, rotation and concurrency guarantees. Never use a production/default database URL for tests. Historical migrations are immutable; author additive migrations only when needed.
- In every handoff record contract version, source SHA, exact requests/responses/errors, lifetime and retry limits, binding rules, registration/schema changes (or “none”), test evidence, deployment order and rollback.
- Update the owning repository's roadmap and affected API/OpenAPI/runbook documentation in the same change. Keep one canonical contract in IS; IG links to its exact version.
- Preparation and local validation do not authorize Production deployment, live client changes, secret rotation or applying migrations to shared/live deployment databases. Apply and rehearse required migrations in isolated disposable test databases under the task's local validation scope. Follow existing release authorization; prepare concrete release steps and report only the particular remaining gate. Avoid new blanket approval rituals.
- Run hosted checks in an already authorized isolated target when available. If access prevents a check, report the exact blocker and leave hosted acceptance pending; do not equate mocks with live integration or repeated environment failures with a product defect.
- Record status independently: `IMPLEMENTED`, `LOCAL_TESTED`, `PROVIDER_INTEGRATION_TESTED`, `HOSTED_TESTED`, `IG_ACCEPTED`, and `PRODUCTION_RELEASED`. Use PASS/FAIL/PENDING/BLOCKED/NOT_APPLICABLE with evidence. Task completion is not automatically phase completion or Production release.
- Stop after the selected task's deliverables. A later task starts when dispatched with its prerequisites satisfied.

## IS-NEXUS-TCA-P1

**Title:** Secure automatic Consumer credential continuation  
**Repository:** `sociosight/is`  
**Priority:** P0; first implementation task  
**Dependency:** Existing v1 reference and full IG #0003/#0003A review.

### Implement

1. Inspect the pinned Better Auth OAuth provider, configuration, issuance hooks and existing Identity credential registry. Determine which standard refresh-token capabilities are usable, configuration-only, or incomplete. Verify actual provider behavior for refresh issuance, rotation, reuse detection, DPoP, client authentication and session coupling. Prefer standard OAuth refresh credentials and existing persistence. Record verified gaps before introducing an extension or proposing a dependency change.
2. Define and implement a generic continuation contract bound to the original verified human authorization/session, exact Consumer registration, application/environment, resource/audience and sender key. Preserve `private_key_jwt`, DPoP nonce/replay validation and all current resource authorization.
3. Keep access tokens at **no more than 300 seconds**. Define explicit absolute and inactivity bounds for continuation, how they relate to the authoritative IS session, and how reauthentication creates a new authorization. Rotation cannot repeatedly move the absolute deadline or silently keep the human session alive. Do not enable indefinite offline access. Align continuation bounds with the valid human authorization, or provide supported transparent continuation/reauthorization under existing consent: routine credential-family expiry must not become a new manual interruption while that authorization remains valid. Do not relabel refresh-family expiry as human-session expiry or shorten the human session to make the acceptance test pass; report any actual provider limitation.
4. Implement safe credential custody, rotation, replay detection and revocation through supported provider interfaces and module-owned services. Define the transaction boundary between native provider state and the Identity registry; do not claim atomicity across systems without proving it. Unknown/partial issuance must not create unregistered usable credentials.
5. Specify concurrency across multiple Consumer instances and foreground/worker requests. Establish whether there is one rotation winner, how other callers observe it, and how stale writes are fenced. A process-local mutex is insufficient.
6. Define lost-response and ambiguous-rotation handling, including retry classification, key/authorization binding, bounded recovery and terminal outcomes. Do not accept reused credentials merely through a broad grace period. If evidence cannot safely distinguish a retry from theft, fail closed with a documented recovery path.
7. Define effects and enforcement latency for IS logout/session expiry, Consumer-local logout, consent withdrawal, client disablement, key/credential revocation and absolute expiry. Publish what IG must invoke or invalidate on local logout. Prevent renewal/logout races and subsequent reactivation from resurrecting revoked families.
8. Define bounded worker continuation under the same human authorization. A worker credential cannot outlive the permitted authorization or substitute for current tenant/resource checks. Do not turn this task into a general machine-token, token-exchange or delegation platform.
9. Preserve authorization-code-only registrations and tokens. Renewal capability is explicit; an upgrade alone must not confer it on existing credentials.

### Publish for IG

Publish the exact endpoint/grant parameters, authentication and DPoP requirements, response fields, expiry semantics, storage obligations, rotation/concurrency rules, error and retry mapping, logout/revocation action, migration/bootstrap requirements for existing nonrenewable authorizations, and worker constraints. Identify any necessary one-time migration reauthorization separately from recurring expiry. Do not invent protocol names in the Consumer before the provider contract is implemented.

### Verify

Test successful initial issuance/continuation; multiple access-token expirations; invalid/expired/revoked continuation; wrong client/key/audience/environment; scope or resource escalation; proof/nonce/assertion replay; simultaneous renewal; lost response after rotation; rotated credential reuse; provider/registry partial failure; logout/revocation racing renewal; bounded lifetime; worker eligibility; and unchanged authorization-code-only behavior. Re-run relevant v1 admission and cross-tenant regressions. Use isolated multi-connection/provider tests for race guarantees.

### Done and handoff

Deliver the implementation, documented contract, exact registration and migration changes, evidence and reversible rollout/backout plan. Produce the IG #0003 continuation handoff. IS completion unblocks IG-NEXUS-TCA-P1; it does not claim the Renew button has been removed or Phase 1 has passed hosted acceptance.

**Excluded:** consent-policy changes, unified admission, operation-grant removal, longer access-token lifetimes, and Production activation.

## IG-NEXUS-TCA-P1

**Title:** Automatic credential continuation and removal of the Renew button  
**Repository:** `sociosight/ig`  
**Priority:** P0; continuation of IG-NEXUS#0003/#0003A  
**Dependency:** Implemented IS-NEXUS-TCA-P1 contract and integration evidence; verified IG review baseline.

### Implement

1. Read the exact IS continuation contract and adapt the existing encrypted server-side credential store and acquisition path. Keep credentials and private keys out of browser storage, API responses, URLs, analytics, logs and queue payloads.
2. Before a protected Nexus operation, obtain a usable credential transparently. Renew near expiry during actual work and on demand after inactivity or tab suspension. Do not depend on browser timers, introduce idle polling loops, or keep a session alive solely because renewal is possible.
3. Coordinate renewal durably across requests, tabs, backend instances and eligible workers according to the IS contract. Commit rotated credentials with version/lease protection so a late response cannot overwrite a newer generation. Handle crash, lost response and abandoned ownership safely.
4. Apply bounded automatic retry only to recoverable authentication/transport cases. Classify transient outage, terminal credential failure, genuine interaction requirement and authorization denial separately. Do not repeatedly redirect, refresh on every 403, or replay a consequential generation request blindly.
5. **Remove the user-facing Nexus Renew button and all routine expiry prompts that depend on manual renewal.** Display ordinary sign-in only for actual authentication expiry/required interaction; display access denied for revoked admission. Preserve the workspace and safe unsaved state during recoverable failures and legitimate interaction.
6. Preserve existing #0003 new-tab fallback/callback protections when real interaction is necessary. Do not allow state from one user/account to appear after a different account signs in.
7. On local logout, invalidate access to stored continuation credentials and perform the supported IS revocation/invalidation action. Ensure workers cannot continue from a removed IG session or revoked authorization.
8. Integrate worker continuation through the existing Redis/RQ and Vercel Queue abstraction, retaining fresh admission/resource checks and existing execution fences. Never place refresh secrets in a job message or use renewal to bypass an expired worker authorization.
9. Preserve v1 membership, admission, `ig:tenant.access` enforcement, canonical mappings, local permissions and resource ownership. Keep any necessary legacy-mode rollout explicit and temporary; the migrated default experience must not depend on a Renew button.

### Verify

- Automated controlled-clock tests cover repeated expiry, idle/tab-suspension recovery, simultaneous requests/workers, credential persistence races, lost-response recovery, denial/revocation, logout and both queue adapters.
- Verify no duplicate provider submissions, jobs or charges from authentication recovery.
- Run frontend tests for button removal, preserved workspace state and distinct sign-in/denied/transient states.
- Run hosted acceptance for **at least four successive actual access-token expiry/renewal cycles** during one legitimately valid session, plus idle/resume and concurrent requests. Record timings and sanitized request evidence; no renewal clicks, repeated consent or workspace loss.
- Test normal session expiry and revoked membership/entitlement: expected sign-in or denial, with no credential retry loop. Phase 2's initial-consent improvement is not required to pass recurring-renewal acceptance.

### Done and handoff

Phase 1 joint acceptance requires hosted proof that automatic continuation works and the user-facing Renew button is absent. If hosted access is blocked, finish the reviewable patch and report the phase pending. Update IG's roadmap and return Consumer compatibility, worker, UI and release/rollback evidence to IS.

## IS-NEXUS-TCA-P2

**Title:** Operator-governed transparent initial Consumer authorization  
**Repository:** `sociosight/is`  
**Dependency:** Phase 1 joint acceptance.

### Implement

1. Inspect the pinned provider's `skip_consent`, consent persistence and non-interactive authorization behavior. Reuse supported behavior; prove that consent handling does not bypass human authentication or client/resource/scope checks.
2. Support two generic policies: **explicit user consent (default)** and **trusted first-party authorization**, eligible to complete transparently under an existing valid human IS session.
3. Bind first-party approval to the exact Consumer registration and environment. Only the platform authority already responsible for Consumer administration may approve/change/revoke it. Require durable audit and test authority enforcement. Consumers, ordinary tenant admins and self-supplied request parameters cannot grant trust.
4. Preserve approved resource/scopes, exact callback and Origin/BFF validation, PKCE, state/session protections, and separate ordinary OIDC/Consumer registrations. Application-name exceptions are prohibited.
5. Define the supported automatic post-login authorization flow, including existing consent, scope changes, missing/expired session, wrong intended identity and denied/revoked trust. Return exact protocol-level outcomes for authentication required, consent required, denial and transient failure; do not force IG to infer them from text.
6. Define the effect of trust withdrawal on new authorizations and already-issued credentials. Reuse existing lifecycle/revocation mechanisms and document the scope of invalidation. Trust-policy changes must not widen scopes or bypass tenancy checks.
7. Keep current explicit-consent clients functional and Phase 1 continuation intact. No default global consent bypass.

### Verify and hand off

Test default explicit consent; approved first-party success with an existing session; no session; expired session; revoked approval; changed scope/resource; wrong environment; attempted client/tenant-admin self-designation; incorrect callback/Origin; concurrent policy change/authorization; and audit failure. Cover provider behavior, operator authorization and hosted flow as available.

Publish the exact policy/admin contract, registration procedure, protocol outcomes, identity-correlation requirements, audit/revocation effects, database changes or “none,” and rollback to explicit consent. Hand off to IG-NEXUS-TCA-P2. Preserve operation grants and the existing admission response in this phase.

## IG-NEXUS-TCA-P2

**Title:** Automatic post-login Consumer authorization  
**Repository:** `sociosight/ig`  
**Dependency:** IS-NEXUS-TCA-P2 contract and eligible test registration; Phase 1 remains accepted.

### Implement

1. After ordinary IS login, automatically initiate and complete the documented Consumer authorization when credentials are absent and the registration/session qualify. Reuse valid existing authorization and continuation; do not launch authorization on every page load or token expiry.
2. Remove the separate routine “Verify/Authorize with Nexus” step for the supported first-party flow. Ordinary users should enter an authorized workspace after their normal sign-in. Phase 1's Renew button must remain absent.
3. Bind every attempt and callback to its originating IG session/user, verified issuer/subject, exact Consumer, environment, state, PKCE verifier and approved return location. Reject mismatched accounts, stale callbacks and replay. Never join identities using email or silently attach a different IS session's user.
4. Handle the actual IS authentication/consent-required outcome through ordinary interaction only when necessary. Retain the workspace-preserving new-tab fallback where suitable, with safe return/resume. Do not assume hidden iframes, third-party cookies or unsolicited popups will work.
5. Coordinate simultaneous login/authorization attempts; cancel or supersede them safely on logout/account switch. Bound automatic attempts and stop on user denial or revoked authorization. Resume a consequential action only through its existing idempotency safeguards.
6. Keep all tenant admission, operation checks and local resource permissions. Successful transparent authorization only establishes API credentials.

### Verify and hand off

Hosted acceptance for an approved first-party registration must show **one normal sign-in followed by usable authorized tenancy without another Nexus click**. Verify explicit-consent fallback, expired/no IS session, account mismatch, denied consent, trust withdrawal, malformed or stale callback, simultaneous tabs, popup/cookie limitations and preserved workspace state. Re-run repeated renewal acceptance from Phase 1.

Update IG's roadmap, document exact configured IS contract/registration and fallback behavior, and return evidence plus rollout/rollback instructions. The phase remains pending if only fixtures or local UI tests pass.

## IS-NEXUS-TCA-P3

**Title:** Unified, versioned Nexus admission evidence  
**Repository:** `sociosight/is`  
**Dependency:** Phase 2 joint acceptance; existing membership and decision contract inventory.

### Implement

1. Trace the authoritative policy evaluation used by membership GET and access-decision POST. Add a backward-compatible, explicitly versioned admission representation that can supply all required evidence in one evaluation. Choose the smallest compatible route/media/schema extension; a new API namespace is not mandatory.
2. A successful decision must identify the verified actor; exact Consumer client, application and environment; canonical tenant; active membership status; authoritative tenant membership role and version; effective application entitlement; current operation authorization; relevant policy versions; evaluation time; and bounded validity. Preserve request/decision correlation and define required fields precisely in the schema/OpenAPI.
3. Obtain all admission evidence from **one authoritative policy snapshot** with current Identity eligibility and transaction guarantees. Do not concatenate independently cached or separately timed responses. Define which state is locked/versioned and how concurrent revocation interacts with the evaluation.
4. Anchor validity to the authoritative evaluation/snapshot time, bounded by existing credential/authorization deadlines. Preserve the deployed freshness, no-stale-allow and revocation guarantees. Returning extra fields must not extend authorization duration.
5. Preserve minimal, non-enumerating denials. A denied or unauthorized caller must not receive hidden membership roles, entitlement details or policy versions. Fail closed on invalid evidence, unavailable policy or required audit failure.
6. Retain existing membership and access-decision behavior for current Consumers. Keep application operation-grant enforcement, including `ig:tenant.access`, effective in this phase. The new evidence must support later removal of that field through an explicit versioned contract, without silently weakening v1 now.
7. Return the Nexus tenant-governance role as a fact. Do not assign an IG application role or add app-resource permissions to the decision.

### Verify and hand off

Test a complete allow response, consistent role/version, denied and non-visible contexts, actor/client/application/environment/tenant mismatches, membership demotion/deactivation, entitlement and client revocation, stale/delayed responses, policy outage, audit failure and concurrent policy changes. Verify existing v1 schemas and Consumers remain compatible and operation denial still works.

Provide exact request/response/error and version-negotiation rules, field meanings, freshness/invalidation behavior, example fixtures and proof of snapshot consistency. Record database/registration changes or “none.” Update the roadmap/OpenAPI and hand off to IG-NEXUS-TCA-P3.

## IG-NEXUS-TCA-P3

**Title:** Replace the duplicate membership/admission pair with one decision  
**Repository:** `sociosight/ig`  
**Dependency:** Implemented IS-NEXUS-TCA-P3 contract and fixtures; Phase 2 accepted.

### Implement

1. Inventory all paths that currently make membership GET followed by access-decision POST for the same admission context. Adopt the published versioned decision and remove the redundant membership call where its evidence is fully supplied. Keep independent membership features that still need their own API operation.
2. Validate schema/version, verified actor, exact Consumer/application/environment binding, canonical tenant, active membership, role/version, entitlement, operation result, policy versions, timestamps and bounded validity before constructing IG's trusted admission context.
3. Use the returned tenant role for existing tenant-governance behavior, including the established Tenant Settings policy. Do not automatically convert Nexus owner/admin into unrestricted IG resource administrator. Preserve IG's separate action/resource permissions.
4. Retain local session validation, canonical mapping, resource ownership, current freshness checks and worker fences. Credentials obtained through automatic renewal still require fresh admission at protected boundaries.
5. Use an explicit deployment/configuration or documented capability-selection strategy if older IS versions remain supported. Never fall back after an authoritative denial, malformed/mismatched evidence, revoked authorization or outage. A compatibility path must retain full older enforcement.
6. Preserve automatic continuation, transparent first-party authorization and the absence of the Renew button. Keep the legacy operation dependency until Phase 4.

### Verify and hand off

Prove that each migrated admission evaluation uses one Nexus decision call, while still rechecking when required by existing freshness or side-effect boundaries. Test Tenant Settings roles, ordinary resource actions, role/status changes, membership-version changes, entitlement removal, mismatched actor/tenant/environment, missing fields, stale responses and deliberate older-contract compatibility.

Verify Redis/RQ and Vercel Queue worker entry points retain their fences. Run hosted allow/deny and UI acceptance, including Phase 1/2 regressions. Update the roadmap and return exact IS contract version, changed call sites, test results and rollback configuration.

## IS-NEXUS-TCA-P4

**Title:** Remove application-operation grants from Nexus admission  
**Repository:** `sociosight/is`  
**Dependency:** Phase 3 joint acceptance; complete inventory of affected Consumers and current grant dependencies.

### Target contract

Nexus admission answers whether the verified subject may use the calling registered application in the selected canonical tenant. API scopes authorize access to Nexus data and evaluation. Application-specific actions and resources remain the application's responsibility.

The new path must **not require `ig:tenant.access` or another application-operation identifier, per-operation client grant, wildcard operation, or renamed equivalent**. It must still enforce:

- Authenticated, active Consumer registration and its authoritative application/environment binding.
- Correct issuer/resource/audience, permitted Nexus API scope, sender key and credential lifecycle.
- Verified actor and legitimately visible canonical tenant.
- Active tenant/application/governance, active membership and effective application entitlement.
- Relevant policy/credential versions, bounded decision validity, revocation and audit.

The four existing Nexus scopes remain API capabilities; possession of one does not permit arbitrary tenancy-data access. A request cannot select a different app merely by supplying its ID.

### Checkpoint 1 — Make the replacement available

1. Inventory operation catalog/grant reads, issuance and credential dependencies, administration/provisioning, client metadata, schema, tests, jobs/delegated paths and other Consumers. Classify actual supported behavior separately from old proposed service/delegation contracts.
2. Define and implement an explicit contract version/capability that evaluates admission without application-specific operations. Preserve the unified membership evidence from Phase 3. Derive the application from the verified registration; validate any supplied application ID against it.
3. Preserve API scope and data-visibility enforcement on all affected routes, including tenant discovery, membership and entitlement reads. Do not replace exact authorized context with “any enabled client.”
4. Remove the operation-grant dependency only from the new path. Existing v1 requests must continue receiving their old enforcement during migration. Do not make the old operation field optional and treat its absence as permission.
   Define transition eligibility for the exact Consumer registration/environment. A v1 client cannot acquire operation-free admission merely by requesting a new contract version. Migrate the registration deliberately to the trusted-application API policy, preserving client/credential revocations and explicitly resolving legacy grant restrictions. Any temporary contract-eligibility marker selects the supported contract; it must not become a replacement per-operation permission registry.
5. Trace epochs currently tied to operation grants. Preserve an appropriate authoritative client/credential/admission revocation version so removing grant records cannot reset or resurrect previously revoked access. Do not retain a per-operation policy registry under a different name.
6. Simplify supported operator onboarding for the new contract. Approved Nexus scopes, exact application/client/environment binding, credential trust and tenant entitlement remain; operation registration/grant toggles are no longer required. Keep unrelated OIDC, security and tenant-governance controls.
7. Publish the exact replacement contract, activation/version selection, migration mappings and rollback behavior. Prove positive operation-free admission and all existing negative controls before IG cutover.

### Checkpoint 2 — Wait for Consumer migration evidence

Hand off to IG-NEXUS-TCA-P4. Record the exact IS release/contract and IG migration acceptance. Inventory every other affected supported Consumer; migrate it or explicitly retire its contract before deleting shared legacy infrastructure. Additive availability alone is not Phase 4 completion.

### Checkpoint 3 — Retire the obsolete machinery

After migrated Consumers pass acceptance, remove obsolete runtime operation-registry/grant checks, administrative UI, provisioning requirements, fixtures and configuration references. Retire old endpoints/contracts only when their supported users are accounted for.

Preserve historical audit evidence and immutable migrations. Prefer removing live dependencies while retaining historical storage; destructive database cleanup is not required for architectural completion. If schema change is necessary, use additive/data-preserving migration and verify downgrade compatibility. Keep client IDs and canonical tenant IDs stable where possible.

Reconcile the architecture document, roadmap, Consumer/OpenAPI docs and #8 onboarding requirements with the operation-free target. Do not leave contradictory “required operation grant” instructions for newly onboarded Consumers. Independent service/delegation or application-local authorization cannot be removed through a blind string deletion; document its disposition and keep unrelated unsupported routes closed.

### Verify and hand off

Prove new admission works with no registered/granted application operation. Test wrong client/application/environment/audience/scope/key, forged actor/tenant, hidden tenant enumeration, inactive membership/tenant/app, revoked entitlement, revoked client/credential and stale policy evidence. Include removal/reactivation/rollback cases so retired grant versions cannot restore access.

Prove v1 enforcement before retirement and intentional compatibility/retirement behavior afterward. An unmigrated v1 registration, including one whose operation grant is denied/revoked, must not self-upgrade by selecting the new version or omitting the operation field. Publish separately: replacement available, IG migrated, other Consumers accounted for, legacy runtime retired, and any retained historical schema. Return release ordering and rollback rules that never re-enable revoked authorization.

## IG-NEXUS-TCA-P4

**Title:** Remove IG's cross-service `ig:tenant.access` dependency  
**Repository:** `sociosight/ig`  
**Dependency:** IS-NEXUS-TCA-P4 replacement contract available; Phase 3 accepted. IS legacy retirement follows this task's acceptance.

### Implement

1. Revisit the #0003A check-by-check audit against the exact IS replacement contract. Identify every cross-service operation request field, configured value, parser, guard, fixture and documentation assumption involving `ig:tenant.access`.
2. Switch the migrated admission path to the operation-free contract. Remove the request operation field and the requirement for an IS-managed IG operation grant. Validate all remaining actor/client/app/environment/tenant, membership, entitlement, version and freshness evidence.
3. Remove only the obsolete cross-service dependency. Preserve IG local sessions, local grant/session bindings where still meaningful, resource/action permissions, canonical mapping, ownership and worker fences. If the same string also names an independent local permission, record and resolve its semantics instead of deleting it blindly.
4. Preserve automatic credential continuation, transparent first-party authorization, the unified admission call and the absence of manual Nexus Renew/Verify steps in normal operation.
5. Update configuration, tests, provisioning instructions and diagnostics. Do not replace the deleted operation with a new name, wildcard, hardcoded allow or broadened client-credentials path. Do not move IS policy checks into an unverified frontend claim.
6. If older IS remains supported during deployment, use explicit versioned compatibility with full old enforcement. It is temporary and cannot activate as an error/denial fallback. Remove it after the agreed Consumer cutover and IS retirement; identify the retirement condition in the roadmap.

### Verify and hand off

Hosted acceptance must demonstrate admitted IG use without `ig:tenant.access` registration or grant in the new contract, while untrusted clients, incorrect context, revoked admission, wrong resource tenant, insufficient local permission and expired authorization remain denied.

Cover browser/API paths and eligible workers through both queue providers. Re-run no-renewal, transparent initial authorization and unified-decision acceptance; record any genuinely unsupported delegated/service/editor callers as unsupported, never bypassed.

Return the migration receipt to IS: exact IG/IS SHAs and contract, deployment/configuration state, positive/negative evidence, affected entry points, remaining legacy users and rollback procedure. IS can then complete its retirement checkpoint. Update IG's roadmap to remove obsolete operation-grant requirements.

## Shared acceptance register

| Phase | IS implemented/tested | IG implemented/tested | Hosted joint acceptance | Meaning of complete |
| --- | --- | --- | --- | --- |
| 1 | Pending | Pending | Pending | Automatic continuation across real expiry cycles; Renew button removed. |
| 2 | Pending | Pending | Pending | Approved first-party users reach the workspace from normal sign-in without a separate Nexus action; real interaction requirements handled correctly. |
| 3 | Pending | Pending | Pending | One admission evaluation supplies consistent role/version and eligibility; no weaker fallback or revocation behavior. |
| 4 | Pending | Pending | Pending | Migrated path needs no application-operation grant; all affected Consumers accounted for and redundant runtime/admin machinery retired. |

Do not mark a phase accepted from this planning document. Record actual release evidence as each side reports results.

## Source and planning provenance

Reviewed on 2026-12-07:

- IS `master` at `15e6639b5215f8f7176188c575d8a6883bc1da40`: [roadmap](https://github.com/sociosight/is/blob/15e6639b5215f8f7176188c575d8a6883bc1da40/docs/ROADMAP.md), [Consumer service](https://github.com/sociosight/is/blob/15e6639b5215f8f7176188c575d8a6883bc1da40/src/lib/nexus-consumer/service.ts), [package pins](https://github.com/sociosight/is/blob/15e6639b5215f8f7176188c575d8a6883bc1da40/package.json) and repository instructions/design documents.
- IG `vercel-preview` at `e662d79056426d10beee596c19b3dd922d1df977`: [roadmap](https://github.com/sociosight/ig/blob/e662d79056426d10beee596c19b3dd922d1df977/docs/ROADMAP.md). The inspected remote feature/ref trees did not contain the complete #0003/#0003A handoff files.
- Owner-supplied IG audit and “Transparent Consumer Authorization and Unified Admission” handoff in the IS development conversation. Its reported test counts are not new test evidence for this task packet.
- Owner accepted the four-phase sequence and made manual Renew-button removal an explicit first shared milestone. These task labels are execution identifiers, not newly created GitHub issue numbers.


