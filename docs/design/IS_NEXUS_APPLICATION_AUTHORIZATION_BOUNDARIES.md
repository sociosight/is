# IS–Nexus–Application Authorization Boundaries

**Status:** Accepted architectural decision (2026-12-07)  
**Scope:** IS, embedded Nexus tenant control plane, and all consuming applications (IG, CastleWorld Studio, Axtor, and successors).  
**Decision type:** Responsibility and security contract; not an instruction to remove deployed authentication mechanisms.

## Decision in one paragraph

**IS authenticates users and clients, manages identities, SSO and sessions, and issues credentials with scopes that authorize calls to particular APIs. Nexus, operating as the shared tenancy and application-admission control plane within IS, is authoritative for canonical tenants, memberships, tenant-level application admission and shared entitlements. Each consuming application independently defines and enforces its own roles, actions, resource ownership and resource permissions.** API scopes do **not** imply tenant membership, application admission, subscription entitlement, tenant role, or application permission.

These are logical ownership boundaries, not a mandate for three network requests on every operation.

## Responsibility matrix

| Owner | Authoritative for | Not authoritative for |
| --- | --- | --- |
| **IS** | Global identities, authentication, SSO/OIDC, sessions, trusted application registration and authentication, token issuance, audience and coarse API-access scopes/policies | Whether the subject belongs to a tenant, may use an app in that tenant, or may perform an app-local action |
| **Nexus (within IS)** | Canonical tenant identity/lifecycle, tenant membership/owner governance, application admission and tenant-level entitlements, access-evaluation facts/decisions | IG jobs/artifacts, Studio projects, Axtor agent actions, or other app-local resources, roles and policies |
| **Consuming app** | Local resources, project/workspace roles, ownership, action/resource authorization, app-local quotas and runtime policy | Global user identities, canonical tenant lifecycle, or competing membership authority |

Clarification: an app-local administrator role is distinct from a Nexus tenant owner/admin role. A Nexus tenant admin does not automatically become an IG, Studio, or Axtor resource administrator. Nexus app admission similarly does not mean every app feature is available.

## Nexus API scopes and the legacy operation identifier

IS/Nexus scopes describe access to IS/Nexus APIs. The target design does not require a separate application-operation grant registry.

| OAuth scope | Nexus API capability | Does not establish |
| --- | --- | --- |
| `nexus:access:evaluate` | Request an admission evaluation for an authorized subject/tenant and the calling application | A successful admission decision or an IG action permission |
| `nexus:entitlements:read` | Read effective entitlement information within the caller's permitted context | Possession of an entitlement |
| `nexus:membership:self` | Read the authenticated subject's own visible memberships | Membership in an arbitrary tenant |
| `nexus:tenants:read` | Read tenant information visible to the authorized caller | Permission to enter or administer every tenant |

**Correction from the IG #0003/#0003A audit:** `ig:tenant.access` is a legacy **operation identifier** submitted to the Nexus v1 access-decision API and checked against the exact Consumer registration. It is separate from the four OAuth scopes above and is not part of `nexus:tenants:read`. The [current Consumer service](https://github.com/sociosight/is/blob/15e6639b5215f8f7176188c575d8a6883bc1da40/src/lib/nexus-consumer/service.ts) separately selects the endpoint scope and checks the requested operation.

The earlier description of `ig:tenant.access` as a possible OAuth scope is superseded. There is no implicit scope inheritance or application permission grant from its spelling.

**Target:** Nexus evaluates tenant/application admission from the authenticated Consumer, its application/environment binding, permitted Nexus API access, verified subject, canonical tenant, active membership and effective application entitlement. It does not require an IG-specific operation name or administer IG's resource/action permissions.

**Migration:** retain v1 operation enforcement in Phases 1–3. In Phase 4, IS first supplies an explicit versioned admission contract without application-specific operations; IG migrates and passes acceptance; IS then retires redundant operation-grant administration and runtime after all affected supported Consumers are accounted for. Preserve current API/data restrictions, audit history and credential-revocation semantics. Do not silently change v1 to ignore its operation field or replace the registry with renamed equivalent flags.

## Required access decision

For an operation against app resource R in tenant T, enforce the applicable checks:

1. **Authentication / API boundary (IS):** verify the subject or calling client, issuer, audience, token validity, and appropriate API-access policy. A valid OAuth scope only permits the appropriate API call.
2. **Shared tenancy and admission (Nexus):** determine that the subject is eligible for canonical tenant T and that T is admitted/entitled to use the target application. Do not accept tenant IDs supplied by the client as authorization evidence. Service-to-service operations require an explicit trusted subject/tenant binding; a service credential is never unlimited tenant access by default.
3. **Application-local authorization (app):** enforce local resource ownership, role/policy, tenant isolation and the precise action. No Nexus permit bypasses application policy.

If a mandatory authorization check fails or cannot be established reliably, deny the protected action. Recover credentials automatically when the continuation contract permits, while preserving authorization freshness and revocation behavior. The target user experience has no periodic Nexus renewal or verification ceremony.

### Example

A caller with `nexus:tenants:read` may query tenant metadata only within its permitted visibility. Access to IG artifacts additionally requires Nexus-backed membership and admission for the canonical tenant, followed by IG's own authorization of the artifact/job action. In v1 the decision also checks the registered `ig:tenant.access` operation; Phase 4 replaces that cross-service dependency without removing the other checks.

## User experience and four-phase delivery

**One normal sign-in, zero manual Nexus renewals during a valid authorization lifetime.** Access tokens remain short-lived (maximum 300 seconds). Credential continuation is handled by IS and the consuming application. The user-facing **Renew** button must be removed in Phase 1, with hosted evidence across successive expiry/renewal cycles.

Actual human-session termination can require ordinary sign-in; revoked tenant/application access requires denial. Neither condition is a reason for endless credential retries. Phase 2 separately enables transparent initial authorization for operator-approved first-party Consumers.

Follow the [paired IS and IG Codex tasks](IS_IG_NEXUS_FOUR_PHASE_CODEX_TASKS.md):

1. Automatic Consumer continuation and IG Renew-button removal.
2. Transparent initial authorization under governed first-party consent policy.
3. One versioned admission evaluation containing consistent role, membership version and entitlement evidence; v1 operation enforcement remains.
4. Coordinated removal of application-operation dependence and redundant grant administration.

Each phase has separate IS and IG implementation evidence and a shared hosted acceptance gate. This decision records the target; it does not assert that the phases have been implemented.

## JWKS, OAuth client keys and unnecessary complexity

**JWKS is a key-distribution/verification mechanism, not a source of tenant or resource permissions.** It is separate from OAuth scopes, membership and application authorization.

- **No JWKS per user or tenant.** Tenant creation/admission must not require cryptographic key provisioning.
- Current Nexus Consumer reference uses a **client/deployment-level public JWKS**, `private_key_jwt` client authentication and DPoP-bound tokens. Existing documented operation grants, keys and bindings are **deployed contract details** to review for removal or consolidation, not automatically safe to remove.
- Distinguish **IS issuer signing keys / discovery JWKS** (used by relying parties to validate issuer-signed tokens) from a **Consumer client's JWKS** (used to validate that client's signature). They solve different authentication problems and should not be conflated.
- Never store Consumer private keys in IS; never turn possession of a signing key into a tenant-access grant.
- Keep one Consumer client per appropriate application deployment/environment trust boundary, **not one per tenant**.
- Before changing or removing `private_key_jwt`, DPoP or client JWKS, document the threat model, alternative authentication mode, operating cost, rotation/revocation story, and how the existing IG reference and negative tests remain safe. Prefer the simplest **demonstrably sufficient** method, not merely the simplest-looking method.
- New implementation work must explain why any additional token type, scope, key, JWKS endpoint, tenant-specific credential or user verification ceremony is needed; default to reusing existing contracts.

## Implementation and acceptance guardrails

1. Avoid permission duplication: canonical membership/admission in Nexus, resource/action grants in apps.
2. Do not encode a list of permitted tenant IDs or app roles into an API scope's name or treat scope issuance as the final admission decision.
3. Keep OIDC interactive login and confidential Nexus Consumer authentication conceptually separate; simplify onboarding UX and eliminate redundant client operation-grant management without collapsing different trust boundaries.
4. Use existing generic Nexus APIs for consuming applications; do not create new app-named `/consumer/<app>` backends without an independently justified reason.
5. Keep IS–IG's accepted reference behavior stable; any migration needs tests for wrong tenant, removed membership, revoked entitlement, stale decision, invalid audience/key, expired token and app-local resource denial.
6. Before coding a new IS/Nexus feature, write a one-paragraph ownership explanation: **IS API access, Nexus tenant/admission, or application-local authorization?** If it is application-local, implementation belongs in that app's repository/conversation.
7. Treat authorization policy and cryptographic implementation as separate design reviews. A decision about the former does not silently approve changes to the latter.

## Accepted clarification — trusted application access, not client operation grants (2026-12-07)

IS must control **which applications may access IS/Nexus APIs and tenancy data**. This includes registering a trusted client/application, authenticating it, checking intended audience and authorized API access, enforcing data visibility and tenant/subject context, and supporting revocation/audit as justified by the threat model.

**IS/Nexus does not need to govern a separate list of operation grants per client.** The existing Consumer API operation registry, per-operation toggles and grant lifecycle are implementation details to assess for simplification or retirement, **not a required long-term architectural ownership domain**. Do not create more such grants solely because a new application is onboarded.

An API access scope may remain if it enforces a meaningful **coarse security boundary** (e.g. separating a user's self-service access from a trusted application's tenant-data access). Route handlers can still enforce the semantics of their APIs and data-scope constraints. This does not imply a central administrator must approve each `tenants.read`, `membership.self`, or `access.evaluate` operation separately for each client.

Do not confuse:

- **Application trust:** is the calling application authenticated and permitted to access this category of IS/Nexus API?
- **Nexus data authorization:** which tenant/member/entitlement information may this caller legitimately retrieve or evaluate?
- **Application-local authorization:** may the user perform this precise IG, CastleWorld, or Axtor action?

Nexus is authoritative for tenant membership/admission data, but neither possession of a trusted client credential nor a broad API scope permits unrestricted cross-tenant disclosure. Enforce least privilege and subject/tenant binding within the relevant API.

**Migration guardrail:** existing IG reference access relies on deployed Consumer client and grant mechanisms. Record actual uses and negative controls before removing per-operation grants, retain security checks that are essential, avoid breaking existing client IDs unexpectedly, and validate cross-tenant denial, wrong audience, stale/revoked credential, and non-admitted subject. Follow-on IS #8 work should simplify the client onboarding workflow against this target model rather than deepen the operation-grant subsystem.

## Relationship to existing documents

- [IS/Nexus Roadmap](../ROADMAP.md) describes the **currently deployed Nexus Consumer reference**, rollout sequencing, and existing JWKS/DPoP contract. This document governs interpretation of **authority and permissions**, and flags mechanisms requiring a separate review rather than superseding the deployed contract.
- Future onboarding and IG integration tasks should link to this decision explicitly.
- If a future implementation conflicts with this document, record a deliberate decision and migration plan instead of introducing a second, implicit permission model.

