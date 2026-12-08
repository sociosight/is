# IS authentication and application-owned tenancy

**Decision accepted and implementation scope clarified:** 2026-12-08  
**Status:** Current architecture and task scope. IS menu changes and application cutovers remain pending verification.  
**Scope:** IS, IG and every other application that uses IS authentication.  
**Reason:** Minimize additional coding and accelerate application development.

## Decision

IS provides shared user identity and OAuth/OIDC authentication. IG returns to its existing legacy multitenancy mode. Every other application manages its own multitenancy and authorization when relevant; applications without multitenancy needs do not need to introduce it.

**The IS implementation is limited to one Tenant UI switch: `NEXUS_TENANT_UI_ENABLED`, default `false`.** It hides exactly **Tenants**, **Application Access** and **Consumer API** from the Nexus sidebar and matching dashboard cards. **Operators** and **Applications** retain their existing visibility and permissions. Setting it to `true` restores the three entries. Keep ordinary authentication and existing backend functionality in place.

This scope replaces the earlier instruction to remove Nexus backend services, routes, provisioning and Consumer credential machinery. Backend cleanup is not required and is not scheduled as a follow-up phase.

| Responsibility | Owner / treatment |
| --- | --- |
| User identity, OAuth/OIDC login, SSO, authentication sessions and supporting client/token infrastructure | IS |
| Operators and Applications administration | Retained in IS |
| Application sessions and identity links | Each application |
| Tenant/workspace lifecycle, memberships, invitations, roles and administrator governance | Each application, when relevant |
| Application admission, feature access, resource/action permissions and worker authorization | Each application |
| Tenants, Application Access and Consumer API navigation | Hidden when the Tenant UI switch is disabled; restored when enabled |
| Existing Nexus backend code, routes, tables, credentials and audit history | Left in place with existing access controls |

Authentication establishes who the user is. Each application decides what that user may access. Applications do not need a shared Nexus tenant registry, canonical tenant ID or membership store. Preserve existing user/tenant IDs and records when switching authority.

## IS implementation — minimal menu change

1. Implement [IS-TENANT-UI#0001](IS_TENANT_FEATURES_ENABLEMENT_CODEX_TASK.md). Only the exact environment value `true` enables the three named links/cards; unset, `false` or other values hide them. Preserve **Operators**, **Applications**, the existing permissions and all other navigation, including the separate **Tenant administration** link.
2. Preserve ordinary OAuth/OIDC authentication and its supporting sessions, clients, callbacks, signing keys and verification.
3. Leave backend services, API routes, database schema, stored credentials and historical migrations unchanged. Use the smallest existing navigation mechanism; no new feature-flag framework or architectural refactor is needed.
4. Check disabled/unset and enabled navigation, both retained sections and ordinary login, using relevant existing repository checks. Additional changes are justified only by a concrete dependency or regression.

Disabling a menu changes navigation. Existing direct URLs and APIs retain their current behavior and authorization. This task does not claim to shut down backend endpoints.

The IS menu change can proceed independently of IG's legacy-mode switch because it leaves the backend available.

## Application implementation

IG uses its existing supported legacy multitenancy mode explicitly. Verify the actual configuration and intended local memberships; avoid restoring stale or revoked grants. Preserve local roles, tenant/resource isolation, application sessions, user/tenant IDs and worker checks.

In that mode, normal IG use must not call Nexus for tenancy admission or require Nexus Consumer consent, a Renew/Verify button or periodic Nexus credential renewal. Keep the changes necessary to make the existing legacy path work; a wholesale deletion of Nexus integration code is not required.

Verify ordinary login, intended tenant access, Tenant Settings and representative resource/worker behavior, including rejection of unauthorized cross-tenant access. Genuine authentication-session expiry continues to use normal sign-in.

Other applications follow the same ownership rule in their own repositories. They do not need the four Nexus API scopes or the `ig:tenant.access` operation for local tenancy authorization. Existing IS API enforcement stays intact.

## Cancelled work and status

The [four-phase IS/IG Nexus task packet](IS_IG_NEXUS_FOUR_PHASE_CODEX_TASKS.md) remains cancelled. Do not build new Nexus renewal, consent or admission contracts, expand Nexus onboarding, or introduce a replacement shared authorization service.

The former [authorization-boundaries decision](IS_NEXUS_APPLICATION_AUTHORIZATION_BOUNDARIES.md) is superseded wherever it assigns shared application tenancy authority to Nexus.

Maintain implementation evidence in the [IS roadmap](../ROADMAP.md) and each application's own roadmap. This documentation update records the scope; it does not establish that the menus have changed or that IG is already using legacy mode.
