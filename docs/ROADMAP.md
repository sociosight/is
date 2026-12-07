# IS Roadmap

**Updated:** 2026-12-08  
**Current decision:** [IS authentication and application-owned tenancy](design/IS_AUTHENTICATION_AND_APP_OWNED_TENANCY.md).  
**Status:** Architecture accepted. Runtime retirement and application cutovers remain pending verification.

## Active direction

IS provides shared user identity and OAuth/OIDC user authentication. Each application owns its own multitenancy and authorization when relevant. IG returns to its existing legacy multitenancy mode.

Retire Nexus tenancy, membership, entitlement, admission and application-operation grant functions. Preserve the identity, session, login-client, token and issuer verification functionality needed for ordinary authentication.

| Area | Responsibility |
| --- | --- |
| User identity, OAuth/OIDC login, SSO and IS authentication sessions | IS |
| Local tenant/workspace lifecycle, memberships, tenant roles, invitations and access | Each application |
| Application sessions, resources, feature permissions and workers | Each application |
| IG multitenancy | Existing IG legacy implementation |
| Other applications | Their own tenancy implementation when needed; no Nexus adoption requirement |

## Next implementation work

These are two bounded changes. The former four-phase Nexus program is cancelled.

| Work | Deliverable | Completion evidence |
| --- | --- | --- |
| **IG — Restore legacy multitenancy** | Select the supported local mode; reconcile intended local access; remove Nexus calls, Consumer authorization and Renew/Verify UI from that mode. Preserve IS login and application authorization. | Normal login, tenant access and Tenant Settings work; representative resource/worker operations succeed; insufficient permission and cross-tenant access remain denied; no Nexus dependency during normal use. |
| **IS — Retire Nexus functions, retain authentication** | Remove unused Nexus routes, UI, tenancy/admission/provisioning and dedicated Consumer machinery while preserving the OAuth/OIDC login service and necessary administration. | Ordinary authentication works without Nexus tenancy/admission; existing login-client protections still hold; retired functionality is inaccessible after the cutover. |

IS cleanup can be prepared in parallel. Verify IG's legacy cutover and account for any other application still using Nexus before disabling shared Nexus endpoints. Actual application changes belong in their own repositories.

Use the actual code and deployment configuration for the cutover. Do not infer an environment flag or assume a local membership mirror is current. An explicit switch to local authority must not become a fallback that grants access when Nexus denies or fails.

### Acceptance and status

Record source commit, target environment, applied configuration/schema changes, focused test results and rollback steps for each implementation. Keep local verification and deployed verification distinct. Relevant checks cover normal authentication, authorized local tenant access, rejected unauthorized/cross-tenant access and consequential worker actions.

Preserve identity and tenant/resource IDs, records, immutable migrations and audit history. Database deletion and broad credential revocation are outside this initial documentation change. Retain issuer signing keys/JWKS and ordinary OAuth/OIDC clients needed for user authentication. Dedicated Nexus credentials can be retired when their consumers no longer depend on them.

Runtime/deployment status has not been re-audited by this documentation update. No deployment or database change is claimed.

## Cancelled and superseded work

- All eight [IS/IG four-phase Nexus tasks](design/IS_IG_NEXUS_FOUR_PHASE_CODEX_TASKS.md), including automatic Nexus renewal, transparent Consumer consent, unified admission and the replacement operation-free contract.
- The shared tenancy/admission ownership in the former [authorization-boundaries decision](design/IS_NEXUS_APPLICATION_AUTHORIZATION_BOUNDARIES.md).
- New Nexus application/tenant onboarding, centralized governance expansion, and Nexus adoption by CastleWorld Studio, Axtor or other applications.
- Nexus-specific onboarding and flag-consolidation work from the prior roadmap. Authentication maintenance and onboarding remain in scope where independently needed.

The Nexus portions of [IS #8](https://github.com/sociosight/is/issues/8), [IS #6](https://github.com/sociosight/is/issues/6) and [IS #3](https://github.com/sociosight/is/issues/3) must be reconciled with this decision when their issues are next maintained. This roadmap update does not claim to close or edit those issues. IG implementation status belongs in its own roadmap and release record.

## Historical reference

The owner-confirmed December 2026 IG/Nexus reference and its security/audit evidence remain historical records. They do not require continued Nexus development.

The complete [2026-12-07 roadmap](https://github.com/sociosight/is/blob/e18e963026a70e6884c0aa541746fcf607ead254/docs/ROADMAP.md) preserves the former milestones, environment notes, onboarding plan and reference baseline. Its planned releases and Nexus prerequisites are superseded by the current decision.

## Working practices

Maintain this roadmap as implementation evidence arrives. Keep changes focused on restoring app-owned tenancy and simplifying IS authentication dependencies. Follow existing repository controls for local validation, immutable migrations, environment separation and explicitly authorized releases. Never report a runtime cutover from a documentation commit.
