# Former IS–Nexus–Application Authorization Boundaries

**Status:** SUPERSEDED — 2026-12-08.  
**Current authority:** [IS authentication and application-owned tenancy](IS_AUTHENTICATION_AND_APP_OWNED_TENANCY.md).

The owner has retired the shared Nexus tenancy/admission direction to accelerate development. IS retains user identity and OAuth/OIDC authentication. IG returns to its legacy multitenancy mode; every other application owns its own multitenancy and access rules when relevant.

The previous assignment of canonical tenants, memberships, tenant roles, entitlements and application admission to Nexus is no longer the target architecture. The four-phase continuation/consent/unified-admission/operation-grant plan is [cancelled](IS_IG_NEXUS_FOUR_PHASE_CODEX_TASKS.md).

Authentication remains separate from application authorization. Existing identity, session and login-client protections must survive the implementation cutover. Preserve the issuer signing keys/JWKS needed for ordinary login; remove Nexus-specific Consumer machinery only after its callers have moved away.

The [full 2026-12-07 decision](https://github.com/sociosight/is/blob/e18e963026a70e6884c0aa541746fcf607ead254/docs/design/IS_NEXUS_APPLICATION_AUTHORIZATION_BOUNDARIES.md) is retained in Git history for context. It is not an active implementation instruction.

**Operational status:** This supersession records the decision only. See the [current roadmap](../ROADMAP.md) for retirement/cutover work and its verification status.
