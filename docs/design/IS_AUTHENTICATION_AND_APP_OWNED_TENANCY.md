# IS authentication and application-owned tenancy

**Decision accepted:** 2026-12-08  
**Status:** Current architecture. Runtime retirement and application cutovers remain pending verification.  
**Scope:** IS, IG and every other application that uses IS authentication.  
**Reason:** Reduce development and operating complexity so application development can proceed faster.

## Decision

Retire Nexus tenancy, membership, entitlement and application-admission functions. Keep IS as the shared user identity and OAuth/OIDC authentication service, including the supporting identity, session and login-client functionality it needs.

IG returns to its existing legacy multitenancy implementation. Every other application manages its own multitenancy when relevant. Applications that do not need multitenancy do not need to introduce it.

| Responsibility | Owner |
| --- | --- |
| Shared user identity, stable identity subjects, external login-provider links, OAuth/OIDC user authentication and SSO | IS |
| IS authentication sessions, login-client registration, credentials, approved callbacks, token issuance, signing and verification support | IS |
| Application sessions and linking an authenticated IS identity to a local user | Each application |
| Tenant/workspace lifecycle, memberships, invitations, tenant roles and administrator governance | Each application, when relevant |
| Application admission, feature access/entitlements, resource ownership, action permissions and worker authorization | Each application |
| Nexus tenancy registry, shared membership/admission APIs, tenant entitlement decisions and application-operation grant administration | Retired target functionality |

**Authentication establishes who the user is. Each application decides what that user may access.** An IS login, email domain or supplied tenant ID does not grant application access by itself.

There is no requirement for applications to share a canonical Nexus tenant ID, membership store or tenant registry. Preserve existing local IDs, records and useful mappings during the transition; removing Nexus authority does not require renumbering data. Link identities through verified stable provider/issuer subjects rather than email alone.

## Authentication retained

Preserve the existing supported OAuth/OIDC login flow and its necessary protections, including approved client registrations and callbacks, session handling, PKCE and token validation. Keep the IS issuer signing keys, discovery and JWKS support needed for authentication.

Dedicated Nexus Consumer authorization is separate from ordinary user login. Retire its scopes, credentials, key requirements and administration only where they serve the retired Nexus functions. Resolve any implementation coupling that ordinary login still needs before removing shared components. Do not require Nexus tenant membership or a Nexus operation grant to complete ordinary application login.

The four Nexus scopes (`nexus:access:evaluate`, `nexus:entitlements:read`, `nexus:membership:self`, `nexus:tenants:read`) and the `ig:tenant.access` operation are obsolete dependencies in the target application access flow. The operation was never a child of `nexus:tenants:read`; both belong to the retired integration for different purposes.

## User experience

Users authenticate through the normal IS login flow. Each application then applies its own access rules.

IG's legacy mode must not require Nexus Consumer consent, a Nexus Renew/Verify button, or periodic Nexus credential renewal. Remove those dependencies with the Nexus integration. Genuine authentication-session expiry continues to use the ordinary sign-in flow.

## Implementation order

1. **IG restores legacy multitenancy.** Use the existing supported local mode explicitly. Verify the actual branch, configuration and local memberships rather than assuming a flag name or that local membership data is current. Reconcile intended current access without restoring stale or revoked grants. Preserve user/tenant IDs, resource isolation, roles, application sessions and worker checks. Verify login, tenant selection, Tenant Settings, representative resource/worker operations and cross-tenant denial, with no Nexus calls or renewal UI in this mode.
2. **IS retires Nexus functions.** Prepare the change alongside IG; disable/remove shared Nexus runtime only after applications still using it have completed their local cutover. Remove obsolete tenancy/admission routes, UI, provisioning, operation grants and dedicated Consumer machinery. Preserve OAuth/OIDC authentication and the administration needed to operate it. Verify ordinary login and its negative cases independently of Nexus availability.

Other applications follow the same ownership boundary in their own repositories. This is an application dependency cutover, not a requirement to build a replacement shared authorization service. A Nexus error or denial must never trigger an automatic fallback to broader local access.

Preserve historical migrations, identity records, tenant/resource IDs and audit history. Destructive database cleanup is unnecessary for the initial retirement. Follow existing environment and release authorization; this documentation change does not switch deployments or revoke live credentials.

## Superseded work and evidence

The [four-phase IS/IG Nexus task packet](IS_IG_NEXUS_FOUR_PHASE_CODEX_TASKS.md) is cancelled in full. Automatic Nexus credential continuation, transparent Nexus Consumer consent, unified Nexus admission and the replacement operation-free Nexus contract are no longer prerequisites or active deliverables. Retain previous acceptance and audit records as history.

The former [authorization-boundaries decision](IS_NEXUS_APPLICATION_AUTHORIZATION_BOUNDARIES.md) is superseded wherever it assigns tenant or application-admission authority to Nexus. New Nexus onboarding/adoption work is cancelled; ordinary IS authentication onboarding remains supported.

Track implementation and deployment evidence in the owning application's roadmap. Publishing this decision establishes the target architecture; it does not establish that IG is already in legacy mode or that Nexus runtime has already been removed.
