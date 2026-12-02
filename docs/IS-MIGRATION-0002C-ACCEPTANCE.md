# IS-MIGRATION#0002C — Sociosight production runtime acceptance

2026-12-01. Overall **PARTIAL**. Browser acceptance is **QA_PENDING**. Keep Consumer functionality gated pending the remaining evidence.

## Deployment evidence

The Sociosight Vercel team `team_L566b7gH5hPPQ1Vkp0d5H6kB` owns project `is` (`prj_iXPcH9z9z3Yxn0hermBhXpQ9pm3P`). Vercel reports production deployment `dpl_7BVxHk5mU5KBwaMWDEz7qPCNSGnJ` READY, built from [sociosight/is master at 6dafe41dddb7c23acc18dd7fca4380966b35c67c](https://github.com/sociosight/is/commit/6dafe41dddb7c23acc18dd7fca4380966b35c67c). The generated address is `is-na9gyllpu-team-sociosightid.vercel.app`. The verified Vercel alias `auth.castleworld.app` maps to that deployment with no configured alias redirect. Vercel's strict domain check reported a configured CNAME, zero conflicts and `misconfigured=false`. Public DNS resolution and a hostname-validated TLS handshake could not be completed from this runner.

Vercel project metadata reports Next.js and Node `26.x`. Repository validation uses Node 24. Reconcile this runtime difference before any later configuration change. An earlier production deployment of the same SHA is marked ERROR. The READY deployment returned no warning, error or fatal runtime entries in the queried window starting at its creation. This result covers the returned logs, including the search for database/TLS, session, origin and OAuth initialization issues.

## Acceptance matrix

| Area | Status | Evidence and remaining check |
| --- | --- | --- |
| Sociosight deployment | PASS | Team, project, production target, READY state, repository, branch and commit verified in Vercel. |
| Canonical domain and TLS | PARTIAL | Verified project domain, alias mapping and Vercel DNS configuration. Public DNS and certificate handshake remain pending. |
| OIDC discovery | BLOCKED | Live discovery fetch failed through the shell and web tool. The Vercel fetch connector required approval unavailable in this session. Verify exact issuer `https://auth.castleworld.app/api/auth`, HTTPS authorization/token/JWKS and other advertised endpoints, usable public signing keys, and absence of legacy hostname references or redirects to a generated hostname. |
| Google login and sessions | PARTIAL / QA_PENDING | Owner reported successful Google login. The deployed source requires Google email verification, checks the global permit list, and configures a seven-day session lifetime with a one-day update age. Check persistence and expiry behavior, Secure/HttpOnly/SameSite, logout and session invalidation, anonymous denial, invalid Origin/CSRF rejection, and a non-admitted user only with an approved isolated fixture. |
| Global Admin authority | PARTIAL / QA_PENDING | Owner reported a manual database bootstrap. Source uses a separate `is_administrators` lookup. Verify verified Google identity and matching permit and administrator rows, admin page and admission UI, and negative API cases. |
| Nexus Operator authority | PARTIAL / QA_PENDING | Owner reported a manual database bootstrap for the same identity. Source independently checks `nexus_operators`. Verify Applications, Tenants and Operator management and API denial for a non-operator, including a Global Admin without an operator assignment. Check independent authorization in the other direction as well. |
| Database schema and ledger | BLOCKED | The connected Neon account did not expose the authoritative Sociosight target. Verify project, branch, database, runtime role, TLS, Better Auth tables, Identity/Nexus tables and constraints, and all 12 `is_schema_migrations` names and SHA-256 checksums through `0013`, including order and absence of drift. The candidate source contains all 12 application migration files with the historical `0005` gap. |
| Production/Preview isolation | BLOCKED | Database variable metadata targets both environments. This does not establish their endpoint, branch or role mapping. Verify separation from each other and from hosted Staging before Preview uses credentials. |
| Feature-gate behavior | PARTIAL | All seven named gates were absent from the returned configuration metadata. Deployed source uses explicit true checks, with Google sign-in and ordinary OIDC configured separately. Live disabled-route behavior and independent OIDC acceptance remain pending. |
| Runtime and security acceptance | PARTIAL | Vercel reports a READY build and no returned warning/error/fatal runtime logs in the queried window. Exact-lock local validation, authenticated browser checks and native PostgreSQL suites remain pending. |

The production environment inventory used Vercel metadata with decryption disabled. It confirmed Production entries for `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `DATABASE_URL`. The value of `BETTER_AUTH_URL` remains unverified. The metadata covered `IDENTITY_NEXUS_CREDENTIALS_ENABLED`, `NEXUS_MEMBERSHIPS_ENABLED`, `NEXUS_CONSUMER_API_ENABLED`, `NEXUS_OAUTH_ADMIN_ENABLED`, `IS_ADMISSION_ENABLED`, `NEXUS_DOMAIN_BINDINGS_ENABLED`, and `IS_DOMAIN_ADMISSION_ENABLED`. Confirm deployed configuration and live fail-closed behavior before enabling any features. The future Nexus Consumer audience is `https://auth.castleworld.app/api/nexus/v1`.

### Manual bootstrap exception

The owner reported that the first Global Admin and Nexus Operator were created directly through the production database. Direct SQL bypasses the application's normal audit-writing code paths. Production row and audit presence remain unverified. On the verified read-only Sociosight connection, check the approved user's verified account, permit and role rows, and look for matching entries in `is_admission_audit` and `nexus_operator_audit`. Record any confirmed audit gap as a bootstrap exception without inserting historical entries.

### Local validation and release follow-up

An isolated export of the exact deployment source was tested under Node 24.22.0 with synthetic environment values and the workspace dependency tree. Route generation, typecheck and all 12 standard test files passed with that tree. The deployed lockfile pins Next.js 16.4.2, while the available tree has 16.4.6. Exact-lock validation is blocked by a package cache miss with registry access unavailable. The fallback Turbopack build could not resolve the dependency symlink outside the export root, and the Webpack fallback could not parse TypeScript's `--showConfig` output. These local results do not establish a production build defect. OAuth provider, Identity lifecycle/Consumer administration and membership concurrency suites stopped at disposable PostgreSQL startup before assertions. The workspace sandbox denies Unix socket binds.

Rerun with the exact lockfile on the authorized native Debian runner and verify the intended Node runtime against Vercel. Obtain read-only Sociosight Neon access, collect public TLS/discovery/JWKS evidence from a network-capable runner, and complete browser QA with approved identities. Use a separate approved release for any corrective configuration updates.

This checkpoint added only this document. Production configuration, data, credentials, feature gates and hosted Staging were untouched. The existing local edit to `docs/STAGE-2D-NEXUS-CONSUMER-RUNTIME.md` remains outside this checkpoint. No commit or push was performed.
