# IS Roadmap

**Updated:** 2026-12-08  
**Current decision:** [IS authentication and application-owned tenancy](design/IS_AUTHENTICATION_AND_APP_OWNED_TENANCY.md).  
**Status:** IS navigation switch implemented and locally checked. Deployed verification and application cutovers are pending.

## Active direction

IS provides shared user identity and OAuth/OIDC authentication. Each application owns its own multitenancy and authorization when relevant. IG returns to its existing legacy multitenancy mode.

**IS uses `NEXUS_TENANT_UI_ENABLED`, default `false`.** It hides exactly **Tenants**, **Application Access** and **Consumer API** in the Nexus sidebar and dashboard. **Operators** and **Applications** retain their existing visibility and permissions. Only the exact value `true` restores the three entries. Existing backend services, routes, schema, credentials and access controls remain in place.

## Implementation work

**Implemented in the working tree based on `8ca96e1`:** [IS-TENANT-UI#0001 — Tenant features enablement switch](design/IS_TENANT_FEATURES_ENABLEMENT_CODEX_TASK.md).

| Work | Deliverable | Acceptance |
| --- | --- | --- |
| **IS — Tenant features enablement switch** | Add `NEXUS_TENANT_UI_ENABLED=false`; conditionally hide Tenants, Application Access and Consumer API links/cards. Keep Operators, Applications and OAuth/OIDC working. | Unset/false hides exactly those entries; true restores them under existing permissions; retained sections and login work. |
| **IG — Restore legacy multitenancy** | Use the existing local tenancy mode, verify intended local access and make only necessary corrections. Normal use has no Nexus admission calls, Consumer consent or Renew/Verify controls. Preserve IS login and local authorization. | Intended tenant access, Tenant Settings and representative resource/worker operations work; unauthorized and cross-tenant access remain denied. |

The IS menu change can proceed independently of IG because Nexus backend behavior remains available. IG implementation belongs in its own repository/conversation. Other applications likewise manage their tenancy locally when relevant.

Menu visibility is a navigation change. Direct URLs and API routes retain their existing behavior and authorization; endpoint shutdown is not an acceptance criterion. No backend removal, database migration, credential retirement or new feature-flag framework is required.

## IS switch operation

Set `NEXUS_TENANT_UI_ENABLED=true` in the intended environment to restore the three entries for Nexus operators. Set it to `false` or remove it to hide them again. For local or self-hosted IS, update the server environment and restart the Next.js process. For Vercel, save the value for the intended environment and redeploy after either change. [Vercel environment variables](https://vercel.com/docs/environment-variables#troubleshooting-environment-variables)

## Verification and status

Keep checks proportionate to the change: both switch states, Operators, Applications and ordinary authentication for IS; local tenancy behavior and its existing authorization for IG. Follow applicable repository checks and release controls. Broaden work only to resolve a concrete dependency or regression.

Node 24 local render checks covered unset, `false`, `true` and `TRUE` with synthetic sessions. They checked the sidebar and dashboard, both retained pages, non-operator redirects, the separate Tenant administration link and the sign-in page. An in-memory Better Auth smoke check exercised OIDC discovery and Google sign-in initiation with the flag unset, `false` and `true`.

Route generation, type checking and `npm test` passed. The standard build compiled and then stopped at Next.js's local `tsc --showConfig` parsing error. A Webpack production build passed in a scratch copy using Next.js's TypeScript compiler API. The disposable PostgreSQL Identity compatibility suite was blocked by local socket permissions. Live Google sign-in and deployed navigation remain unverified. No deployment or environment change was made.

The 2026-12-08 release attempt verified that `auth.castleworld.app` still served READY deployment `dpl_Hg5jqvucH7CLx613BhFuR3YMZVRe` from `8ca96e1`. The session approval policy blocked GitHub publication and the Production environment-variable write. The implementation was committed in an isolated checkout. Hosted build and smoke checks for the implementation remain pending.

## Cancelled and superseded work

- All eight [IS/IG four-phase Nexus tasks](design/IS_IG_NEXUS_FOUR_PHASE_CODEX_TASKS.md).
- The former [shared tenancy/admission ownership decision](design/IS_NEXUS_APPLICATION_AUTHORIZATION_BOUNDARIES.md).
- New Nexus renewal, consent and unified-admission contracts; new Nexus onboarding, centralized governance expansion and Nexus adoption by other applications.
- The earlier instruction to remove Nexus backend services, routes, provisioning, credential machinery or data. The owner narrowed IS implementation to a reversible UI visibility switch for three named navigation entries.

The Nexus portions of [IS #8](https://github.com/sociosight/is/issues/8), [IS #6](https://github.com/sociosight/is/issues/6) and [IS #3](https://github.com/sociosight/is/issues/3) should follow this scope when their issues are next maintained. This document does not claim to edit or close them.

## Historical reference

The [2026-12-07 roadmap](https://github.com/sociosight/is/blob/e18e963026a70e6884c0aa541746fcf607ead254/docs/ROADMAP.md) preserves the previous reference milestone and plans. The [initial retirement plan](https://github.com/sociosight/is/blob/71354666de8d89c9aed1128751a8b3be8ad68234/docs/ROADMAP.md) records the broader cleanup proposal, now superseded by the minimal menu scope above. Historical acceptance records remain evidence of the work done, not prerequisites for further Nexus development.
