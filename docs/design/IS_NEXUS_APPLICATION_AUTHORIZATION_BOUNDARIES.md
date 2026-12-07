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
| **IS** | Global identities, authentication, SSO/OIDC, sessions, client registration and authentication, token issuance, audience and API-operation scopes | Whether the subject belongs to a tenant, may use an app in that tenant, or may perform an app-local action |
| **Nexus (within IS)** | Canonical tenant identity/lifecycle, tenant membership/owner governance, application admission and tenant-level entitlements, access-evaluation facts/decisions | IG jobs/artifacts, Studio projects, Axtor agent actions, or other app-local resources, roles and policies |
| **Consuming app** | Local resources, project/workspace roles, ownership, action/resource authorization, app-local quotas and runtime policy | Global user identities, canonical tenant lifecycle, or competing membership authority |

Clarification: an app-local administrator role is distinct from a Nexus tenant owner/admin role. A Nexus tenant admin does not automatically become an IG, Studio, or Axtor resource administrator. Nexus app admission similarly does not mean every app feature is available.

## Exact meaning of the current OAuth scopes

The names below identify **API access capabilities**, not user tenancy grants. Actual route-level operation mappings must be verified against the running contract.

| Scope | Intended API capability | Does **not** mean |
| --- | --- | --- |
| `nexus:access:evaluate` | May invoke an approved Nexus access-evaluation operation | Caller may grant itself tenant or application access |
| `nexus:entitlements:read` | May invoke an approved entitlement-reading API | Subject possesses those entitlements |
| `nexus:membership:self` | May read the authenticated subject's memberships through the self-scoped endpoint | Subject belongs to any particular tenant |
| `nexus:tenants:read` | May read tenant data through allowed Nexus operations | Caller may enter or administer all listed tenants |
| `ig:tenant.access` | **Pending audit:** only valid as an IG API-access scope if it gates an actual IG API operation | A Nexus membership, IG tenant admission, or blanket IG tenant permission |

No scope is a child of another solely because of its spelling. In particular, **`ig:tenant.access` is not part of `nexus:tenants:read`**. There is no implicit inheritance between these two namespaces.

**Disposition of `ig:tenant.access`:** inspect its issuer registration, token audience, middleware checks, and consuming code. If it is only a surrogate for Nexus tenant admission, deprecate that semantic and migrate safely; if it protects a distinct IG API entry point, document that API permission precisely and keep it independent of membership/admission. Do not remove or repurpose it until compatibility, negative-path and production-reference tests pass.

## Required access decision

For an operation against app resource R in tenant T, enforce the applicable checks:

1. **Authentication / API boundary (IS):** verify the subject or calling client, issuer, audience, token validity, and required scope/operation authorization. A valid OAuth scope only permits the appropriate API call.
2. **Shared tenancy and admission (Nexus):** determine that the subject is eligible for canonical tenant T and that T is admitted/entitled to use the target application. Do not accept tenant IDs supplied by the client as authorization evidence. Service-to-service operations require an explicit trusted subject/tenant binding; a service credential is never unlimited tenant access by default.
3. **Application-local authorization (app):** enforce local resource ownership, role/policy, tenant isolation and the precise action. No Nexus permit bypasses application policy.

If any mandatory check fails or cannot be established reliably, deny or use a narrowly documented safe degradation path. Trusted server-side checks and appropriately bounded caching may make admission transparent to the ordinary user; manual “verify with Nexus once” should not be an end-user prerequisite.

### Example

A caller with `nexus:tenants:read` may be permitted to query authorized tenant metadata, but that does not confer access to IG artifacts. A caller with `ig:tenant.access` still may not operate in arbitrary IG tenants. The authenticated user must have Nexus-backed membership and app admission for the selected canonical tenant, and IG must authorize the requested artifact/job action.

## JWKS, OAuth client keys and unnecessary complexity

**JWKS is a key-distribution/verification mechanism, not a source of tenant or resource permissions.** It is separate from OAuth scopes, membership and application authorization.

- **No JWKS per user or tenant.** Tenant creation/admission must not require cryptographic key provisioning.
- Current Nexus Consumer reference uses a **client/deployment-level public JWKS**, `private_key_jwt` client authentication and DPoP-bound tokens. Existing documented operation grants, keys and bindings are **deployed contract details**, not automatically redundant because the authorization responsibilities are now clarified.
- Distinguish **IS issuer signing keys / discovery JWKS** (used by relying parties to validate issuer-signed tokens) from a **Consumer client's JWKS** (used to validate that client's signature). They solve different authentication problems and should not be conflated.
- Never store Consumer private keys in IS; never turn possession of a signing key into a tenant-access grant.
- Keep one Consumer client per appropriate application deployment/environment trust boundary, **not one per tenant**.
- Before changing or removing `private_key_jwt`, DPoP or client JWKS, document the threat model, alternative authentication mode, operating cost, rotation/revocation story, and how the existing IG reference and negative tests remain safe. Prefer the simplest **demonstrably sufficient** method, not merely the simplest-looking method.
- New implementation work must explain why any additional token type, scope, key, JWKS endpoint, tenant-specific credential or user verification ceremony is needed; default to reusing existing contracts.

## Implementation and acceptance guardrails

1. Avoid permission duplication: canonical membership/admission in Nexus, resource/action grants in apps.
2. Do not encode a list of permitted tenant IDs or app roles into an API scope's name or treat scope issuance as the final admission decision.
3. Keep OIDC interactive login and confidential Nexus Consumer authentication conceptually separate; simplify onboarding UX without collapsing different trust boundaries.
4. Use existing generic Nexus APIs for consuming applications; do not create new app-named `/consumer/<app>` backends without an independently justified reason.
5. Keep IS–IG's accepted reference behavior stable; any migration needs tests for wrong tenant, removed membership, revoked entitlement, stale decision, invalid audience/key, expired token and app-local resource denial.
6. Before coding a new IS/Nexus feature, write a one-paragraph ownership explanation: **IS API access, Nexus tenant/admission, or application-local authorization?** If it is application-local, implementation belongs in that app's repository/conversation.
7. Treat authorization policy and cryptographic implementation as separate design reviews. A decision about the former does not silently approve changes to the latter.

## Relationship to existing documents

- [IS/Nexus Roadmap](../ROADMAP.md) describes the **currently deployed Nexus Consumer reference**, rollout sequencing, and existing JWKS/DPoP contract. This document governs interpretation of **authority and permissions**, and flags mechanisms requiring a separate review rather than superseding the deployed contract.
- Future onboarding and IG integration tasks should link to this decision explicitly.
- If a future implementation conflicts with this document, record a deliberate decision and migration plan instead of introducing a second, implicit permission model.
