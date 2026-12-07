# IS / Nexus Roadmap

**Updated:** 2026-12-07  
**Baseline:** IG shared-tenancy reference implementation, IS Production `https://auth.castleworld.app`  
**Reference source:** `sociosight/is` `master` at `1dc356fe527c2f48302b404c9e2498d537fb7ad2` (verified READY on Vercel)  
**Release label proposed:** `v0.2.0-nexus-reference` — tag/GitHub Release publication is a separate checkpoint; do not infer it from this document.

## Decision update — 2026-12-07: four-phase Consumer simplification

**Authority:** [IS–Nexus–Application Authorization Boundaries](design/IS_NEXUS_APPLICATION_AUTHORIZATION_BOUNDARIES.md).  
**Execution:** [Eight paired IS/IG Codex tasks](design/IS_IG_NEXUS_FOUR_PHASE_CODEX_TASKS.md). These are task definitions; implementation and hosted acceptance remain pending.

**Required outcome: one normal sign-in, zero manual Nexus renewals during a valid authorization lifetime.** Removing IG's user-facing Renew button is an explicit **Phase 1** acceptance criterion. The maximum 300-second access-token lifetime remains; IS and IG manage continuation automatically. Actual human-session expiry can require ordinary sign-in, and revoked access must be denied.

| Phase | IS responsibility | IG responsibility | Completion |
| --- | --- | --- | --- |
| **1 — P0 first** | Implement standard provider-based continuation where suitable, with bounded session/client/key binding, rotation, revocation, concurrency and lost-response handling. | Integrate automatic server-side continuation, both queue backends and recovery; remove Renew button. | Hosted use across successive expiry cycles without manual renewal. |
| **2** | Operator-governed first-party consent policy, explicit consent by default, documented interaction-required outcomes. | Automatic post-login Consumer authorization with identity correlation and workspace-preserving fallback. | Normal sign-in reaches authorized workspace without a separate Nexus action for approved first-party registrations. |
| **3** | Versioned unified admission evidence from one authoritative policy snapshot; membership role/version, entitlement, context and freshness. | Replace the redundant membership-plus-decision pair with one admission evaluation. | Consistency, revocation and resource isolation preserved; v1 operation checks retained. |
| **4** | Supply the operation-free admission contract, then retire legacy operation-grant runtime/admin after Consumer migration. | Remove the cross-service `ig:tenant.access` dependency and adopt the replacement. | IG and affected supported Consumers accepted; redundant machinery retired without resetting revocation or losing audit history. |

Within each phase, IS publishes the exact implemented contract before IG adopts it. Phase 4 is explicitly **IS replacement → IG migration/acceptance → IS retirement**. Execute one selected task at a time and complete joint acceptance before the next phase.

The IG audit identifies `ig:tenant.access` as a legacy **operation identifier**, separate from the four Nexus OAuth scopes. It is not a child of `nexus:tenants:read`. Phases 1–3 preserve its current enforcement; Phase 4 removes that dependency through a coordinated contract migration.

**Target architecture:** IS governs trusted application access to IS/Nexus APIs and tenancy information. Nexus governs canonical tenants, membership and application admission. Applications govern local roles, resources and actions. No application-specific permission registry or separate client operation-grant administration is required in the target design.

The #8 onboarding requirements below are a **v1 compatibility reference** and must be reconciled with these tasks. Avoid expanding per-operation grant UI/provisioning. Existing JWKS, DPoP and client authentication remain in scope as deployed protections; authorization simplification does not itself justify removing them.

---

## Mission and responsibilities

IS and Nexus provide the **shared identity and tenancy control plane** for IG, CastleWorld Studio (SandcastleV2), Axtor, and future ecosystem applications.

| Domain | Authoritative owner | Boundary |
| --- | --- | --- |
| Authentication, shared user identities, OIDC/SSO, sessions, Google sign-in | **IS** | Authentication alone does not grant tenant or application access. |
| Canonical tenant UUID, tenant lifecycle, owner/admin/member membership, tenant-domain relationships | **Nexus (within IS)** | A consuming application must not maintain a competing tenant or membership authority. |
| Registered applications, tenant application access/entitlements and trusted Consumer application/environment bindings | **Nexus (within IS), with Identity-owned credentials** | Tenant-level admission and bounded API data access; v1 operation grants are transitional, with retirement in Phase 4. |
| Media requests, jobs, artifacts, storage, generation-specific quotas and local resource permissions | **IG** | Preserve local resource identity and isolation, using an explicit canonical Nexus tenant mapping. |
| Creative spaces, stories, series, user-facing project permissions, Foundry/plugin entitlements | **CastleWorld Studio** | Plugin/feature entitlements remain in Foundry, not Nexus. |
| Agent action authorization and application-local policies | **Axtor / consuming app** | IS and Nexus establish identity and tenant eligibility, not permission for every application action. |

**Credential model:** A Consumer OAuth client belongs to an **application deployment/environment**, not to each tenant. The client proves the calling application; the authenticated human subject, current Nexus membership, application entitlement and API access policy decide which tenant may be used. The deployed v1 contract additionally checks operation grants until the Phase 4 migration. Each application can serve many tenants using an appropriately scoped client. Use separate clients/signing keys for independent trust boundaries as necessary. Keep private signing keys in the consuming application's custody and register only the public JWKS in IS.

The existing human OIDC login client and the DPoP-bound Nexus Consumer OAuth client serve different purposes and must retain separate credential and authorization policies.

## Achieved reference milestone — December 2026

**IG reference tenancy integration: achieved (owner-confirmed 2026-12-04).** It demonstrated shared IS authentication and Nexus-backed tenancy authorization for IG, while IG retained resource-level controls.

Established platform capabilities include:

- Shared Google / OIDC identity and sessions, with separate Development, hosted Staging/Preview and Production configurations.
- Nexus application registry; tenant registry; active owner/admin/member governance; admission and application entitlement services.
- Nexus Consumer v1 endpoints for tenant discovery, self-membership, application entitlement lookup and operation-specific access decisions.
- OAuth Authorization Code + PKCE, ES256 public JWKS / `private_key_jwt` client authentication, DPoP-bound resource tokens, short-lived access decisions, explicit consent, secure credential custody, disabled-by-default registration, audited enable/disable and revocation generations.
- Operator-facing **Consumer API** administration, client inventory, operation grant management and audit reconciliation.
- Canonical IS Production hostname `auth.castleworld.app` and first verified consuming application `ig-rust.vercel.app`.

**Important qualification:** The successful IG reference integration is not proof that every IG background worker, legacy service/editor credential, disaster recovery path, or every other consuming application has passed production acceptance. Preserve the distinction between an architecture/reference acceptance and full operational rollout.

**Reference protection:** Record the release tag, corresponding source SHA, production deployment SHA, schema migration ledger, applicable Consumer contract fixtures, and evidence for positive/negative decisions. Use the reference implementation as a regression baseline; do not change it casually while onboarding the next application.

## Issue cleanup — 2026-12-04

- **Closed #5 (completed):** public IS Production Nexus Consumer pilot and owner-accepted IG reference milestone. This is a reference acceptance, not full IG Production operational acceptance.
- **Closed #4 (superseded):** the previous IS Preview issuer-based IG cutover procedure. IG Production deployment stays independently tracked in [sociosight/ig#4](https://github.com/sociosight/ig/issues/4).
- **Closed #7 (consolidated):** generic Consumer administration UI delivered; JWKS paste guidance, full browser/negative checks, and unified onboarding experience moved to [#8](https://github.com/sociosight/is/issues/8).
- **Open #8 (onboarding), #6 (legacy-route removal), #3 (configuration cleanup).** Do not reopen duplicate issues merely to perform the remaining work.

## Delivery order

| Priority | Milestone | Deliverable / acceptance | Tracking |
| --- | --- | --- | --- |
| **P0 — Next** | **Phase 1: Automatic Consumer continuation** | IS continuation contract + IG integration; remove Renew button and prove repeated hosted expiry/renewal cycles. | [IS/IG P1 tasks](design/IS_IG_NEXUS_FOUR_PHASE_CODEX_TASKS.md#is-nexus-tca-p1) |
| **After Phase 1** | **Phase 2: Transparent initial authorization** | Operator-approved first-party policy and automatic Consumer authorization after normal sign-in. | [IS/IG P2 tasks](design/IS_IG_NEXUS_FOUR_PHASE_CODEX_TASKS.md#is-nexus-tca-p2) |
| **After Phase 2** | **Phase 3: Unified admission** | One consistent role/version/entitlement decision; retain v1 operation enforcement. | [IS/IG P3 tasks](design/IS_IG_NEXUS_FOUR_PHASE_CODEX_TASKS.md#is-nexus-tca-p3) |
| **After Phase 3** | **Phase 4: Retire application-operation grants** | Add replacement, migrate Consumers, then retire redundant runtime/admin; preserve tenancy-data access and revocation. | [IS/IG P4 tasks](design/IS_IG_NEXUS_FOUR_PHASE_CODEX_TASKS.md#is-nexus-tca-p4) |
| **Reconcile with Phases 1–4** | **IS-NEXUS-ONBOARDING#0001A: Unified Application Setup** | Guided application trust, exact environment/client binding, credential and Nexus-scope setup; preserve v1 compatibility while eliminating operation-grant administration in Phase 4. Existing IG client retains ID and access. | [#8](https://github.com/sociosight/is/issues/8) (absorbs #7 follow-ups) |
| **P0** | **IS-NEXUS-ONBOARDING#0001B: Unified Tenant Provisioning** | One guided tenant creation/reuse with canonical UUID, initial verified owner or governed invitation, membership governance, selected registered application access and audit. **No tenant JWKS**; no ownerless active tenants. | [#8](https://github.com/sociosight/is/issues/8) |
| **P0** | **CastleWorld Studio / SandcastleV2 Consumer adoption** | Integrate the Studio with existing IS login and generic Nexus Consumer contracts, establish the Studio Prime tenant and application entitlement, then verify tenant allow/deny, revocation and local resource isolation. Do **not** add `/consumer/sandcastle` as a new special backend. | [#6](https://github.com/sociosight/is/issues/6) |
| **P0/P1** | **Harden IG operational cutover** | Freeze the verified reference contract; confirm tenant mapping, protected HTTP routes, consequential worker boundaries, revocation/outage denial and compatibility or explicit retirement plan for legacy service/editor callers. | [IG integration handoff](https://github.com/sociosight/ig/issues/4) |
| **P1** | **IS Governance improvements** | Complete shared operator/global-admin safeguards, governed tenant administration and delegation, invitations, last-admin recovery and role/authorization separation without recreating tenancy inside applications. | Follow-on issue/specification |
| **P1** | **Axtor adoption** | Register Axtor as another Nexus consumer with its own client/environment contract and explicit tenant eligibility; Axtor retains runtime agent-action authorization. | Follow-on issue/specification |
| **P2 — After initial live adoption** | **Configuration and rollout cleanup** | Inventory and consolidate overlapping environment flags; target one high-level `NEXUS_ENABLED` deployment switch, retaining separate role-based operator permissions, approvals, credential revocation and fail-closed guards. Eliminate obsolete rollout-only variables and document environment profiles. | [#3](https://github.com/sociosight/is/issues/3) |
| **P2** | **Administrative UX polish** | Make the public JWKS input explain `{"keys":[...]}` and exclude exported `rfc7638_sha256` siblings or private `d`; keep strict validation rather than broadening the parser unnecessarily. | [#8](https://github.com/sociosight/is/issues/8) (from closed #7) |

## Existing v1 onboarding contract — compatibility reference

The steps below describe the deployed contract to preserve during migration. Phase 4 replaces the operation-grant portions; do not implement new operation-grant administration from this historical sequence.

### Application Setup — one provisioning submission, one activation

1. Create or select a registered application and its deployment environment. Review exact HTTPS callback and BFF Origin, approved capabilities/operation grants, Nexus resource/scopes and the consuming application's **public-only ES256/P-256 JWKS**.
2. **Provision**: Nexus ensures the approved environment resource exists, records allowed operations, creates a **disabled** OAuth Consumer client, establishes its registered purpose, environment, resource, credential binding, grants and epoch, then reconciles the native provider read-back.
3. **Activate**: An authorized Nexus Operator separately confirms the reviewed registration and enables the client **and its approved grants**, with auditable evidence. No extra clicks to register an operation or flip its grant.
4. Advanced maintenance remains available for disabling, retiring, key rotation, revocation and journal reconciliation.

A guided onboarding experience must not falsely promise one atomic database transaction across the native OAuth provider and Nexus. Use the existing **durable journal / idempotent reconciliation** approach. Incomplete or unknown outcomes remain disabled and fail closed.

The ordinary OIDC login registration stays separately authorized, even if shown in the same application setup experience.

### Tenant Setup — independent of client keys

1. Create/reuse canonical tenant identity and policy.
2. Assign an eligible, verified first owner; if the person is not yet admitted, use an explicit pending/invitation process rather than leaving an active ungoverned tenant.
3. Assign access to selected registered applications and record an auditable consistent result.
4. Consuming apps receive the canonical tenant UUID and enforce local resource permissions after Nexus admission.

No additional JWKS or OAuth client is created per tenant.

## Environment and deployment policy

- **IS Production:** `https://auth.castleworld.app` — publicly accessible canonical OIDC issuer `https://auth.castleworld.app/api/auth`; Nexus resource `https://auth.castleworld.app/api/nexus/v1`.
- **IS Preview:** `https://is-preview-beta.vercel.app` — separate Neon database, application data, issuer and sessions; deployment protection can prevent ordinary server-to-server public OIDC discovery. Do not introduce Vercel-specific authentication headers into consuming application protocols.
- **IG Staging/test deployment:** `https://ig-rust.vercel.app`, callback `/v2/auth/is/callback`, isolated IG Preview database and Blob storage; integration may use **Production IS** through a dedicated, scoped pilot Consumer client.
- **IG future Production:** `https://ig.castleworld.app` — distinct OAuth Consumer client/key and approved canonical Production tenant(s).
- **CastleWorld Studio future Production:** `https://studio.castleworld.app`; integrate through the generic Nexus client and tenant registration workflows.
- **Local Development:** Native Debian `5480-deb13`; local credentials, database and separate callback URLs.

Environment names on a Consumer registration are part of the **issuer's actual policy**; they must not be silently changed based on whether a consuming Vercel deployment is called Preview, Staging or Production.

Preserve immutable application migrations and ledger checksums, per-environment schema isolation, source-SHA deployment acceptance, narrow-scope Git fast-forward releases and explicit approval for security-sensitive Production changes. Avoid repeated managed-sandbox socket/DNS tests when the native Debian host can execute the same validation directly.

## Milestone acceptance and release hygiene

For each milestone, record:

- Reviewed source commit, branch and deployed alias.
- Database migration ledger state, backup/recovery checkpoint and any additive migrations.
- Client IDs and public key thumbprints (no private keys), canonical application and tenant UUIDs, approved operations and effective entitlements.
- Positive/negative authorization evidence, revocation, expiry, DPoP and cross-tenant denial.
- Known untested boundaries, rollback procedure and remaining follow-on issues.
- Whether the milestone is **IMPLEMENTED**, **DEPLOYED**, **REFERENCE ACCEPTED** or **OPERATIONALLY ACCEPTED**; never collapse these into one status.

## Working practices

**Execution guidance at the start of each task:** use Codex CLI on native Debian for IS OAuth/backend, migrations, protocol and PostgreSQL integration work; use the VS Code extension via Remote SSH for interactive UI refinement; use Codex Cloud for isolated review only when it adds value. Prefer direct native-terminal/operator tasks when that is faster than delegating a simple operation.

Use one shared Nexus API and registry-driven provisioning contract for new applications. Do not add app-specific Consumer administration backends. Keep the working IG reference implementation intact while CastleWorld Studio is integrated.

## Tracking

- [#8 — Unified Nexus onboarding](https://github.com/sociosight/is/issues/8)
- [#7 — Generic Consumer UI baseline (closed; remaining guidance transferred to #8)](https://github.com/sociosight/is/issues/7)
- [#6 — Remove IG-specific provisioning assumptions before Studio adoption](https://github.com/sociosight/is/issues/6)
- [#3 — Post-launch configuration/flag consolidation](https://github.com/sociosight/is/issues/3)
- [IG reference pilot and handoff](https://github.com/sociosight/ig/issues/4)

