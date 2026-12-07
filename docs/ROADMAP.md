# IS Roadmap

**Updated:** 2026-12-08  
**Current decision:** [IS authentication and application-owned tenancy](design/IS_AUTHENTICATION_AND_APP_OWNED_TENANCY.md).  
**Status:** Architecture and minimal implementation scope accepted. Menu changes and application cutovers remain pending verification.

## Active direction

IS provides shared user identity and OAuth/OIDC authentication. Each application owns its own multitenancy and authorization when relevant. IG returns to its existing legacy multitenancy mode.

**IS needs only a frontend menu change: retain Operator and Application; disable the other Nexus menus.** Existing backend services, routes, schema, credentials and access controls remain in place. Backend cleanup is not required and is not a planned follow-up phase.

## Implementation work

| Work | Deliverable | Acceptance |
| --- | --- | --- |
| **IS — Simplify Nexus navigation** | Disable Nexus menu entries other than Operator and Application using the smallest existing navigation change. Preserve both sections and ordinary authentication. | Navigation shows only the retained Nexus sections; Operator, Application and login work; relevant existing repository checks pass. |
| **IG — Restore legacy multitenancy** | Use the existing local tenancy mode, verify intended local access and make only necessary corrections. Normal use has no Nexus admission calls, Consumer consent or Renew/Verify controls. Preserve IS login and local authorization. | Intended tenant access, Tenant Settings and representative resource/worker operations work; unauthorized and cross-tenant access remain denied. |

The IS menu change can proceed independently of IG because Nexus backend behavior remains available. IG implementation belongs in its own repository/conversation. Other applications likewise manage their tenancy locally when relevant.

Menu visibility is a navigation change. Direct URLs and API routes retain their existing behavior and authorization; endpoint shutdown is not an acceptance criterion. No backend removal, database migration, credential retirement or new feature-flag framework is required.

## Verification and status

Keep checks proportionate to the change: navigation, Operator, Application and ordinary authentication for IS; local tenancy behavior and its existing authorization for IG. Follow applicable repository checks and release controls. Broaden work only to resolve a concrete dependency or regression.

Record the source commit, actual checks and any deployed verification. Preserve identity/tenant IDs, records, immutable migrations and audit history. This documentation change does not establish that either application's runtime configuration has changed.

## Cancelled and superseded work

- All eight [IS/IG four-phase Nexus tasks](design/IS_IG_NEXUS_FOUR_PHASE_CODEX_TASKS.md).
- The former [shared tenancy/admission ownership decision](design/IS_NEXUS_APPLICATION_AUTHORIZATION_BOUNDARIES.md).
- New Nexus renewal, consent and unified-admission contracts; new Nexus onboarding, centralized governance expansion and Nexus adoption by other applications.
- The earlier instruction to remove Nexus backend services, routes, provisioning, credential machinery or data. The owner narrowed IS implementation to menu disabling.

The Nexus portions of [IS #8](https://github.com/sociosight/is/issues/8), [IS #6](https://github.com/sociosight/is/issues/6) and [IS #3](https://github.com/sociosight/is/issues/3) should follow this scope when their issues are next maintained. This document does not claim to edit or close them.

## Historical reference

The [2026-12-07 roadmap](https://github.com/sociosight/is/blob/e18e963026a70e6884c0aa541746fcf607ead254/docs/ROADMAP.md) preserves the previous reference milestone and plans. The [initial retirement plan](https://github.com/sociosight/is/blob/71354666de8d89c9aed1128751a8b3be8ad68234/docs/ROADMAP.md) records the broader cleanup proposal, now superseded by the minimal menu scope above. Historical acceptance records remain evidence of the work done, not prerequisites for further Nexus development.
