# Repository instructions

## Scope and authority

**Current architecture decision (2026-12-08):** [IS authentication and application-owned tenancy](docs/design/IS_AUTHENTICATION_AND_APP_OWNED_TENANCY.md) supersedes shared Nexus tenancy/admission ownership in older plans. IS retains user identity and OAuth/OIDC authentication; IG returns to legacy multitenancy, and every other application owns its own tenancy when relevant. The former four-phase IS/IG Nexus tasks are cancelled. IS implementation is limited to [IS-TENANT-UI#0001](docs/design/IS_TENANT_FEATURES_ENABLEMENT_CODEX_TASK.md): add `NEXUS_TENANT_UI_ENABLED` (default `false`) to hide exactly Tenants, Application Access and Consumer API navigation links/cards. Enabling it restores those entries under existing permissions. Keep Operators, Applications, all other navigation, OAuth/OIDC and existing backend services/data/credentials intact. Backend cleanup is not required. Menu changes and application cutovers remain pending verification; existing validation and release controls below still apply.

IS remains one deployable Next.js application. Existing Nexus runtime stays in place; use the smallest navigation change for this task. Read `docs/ARCHITECTURE.md`, `docs/BACKLOG.md`, `docs/IS_CODEX_HANDOFF.md`, `docs/STAGE-0-AUDIT.md` and `docs/NEXUS-MEMBERSHIPS-PLAN.md` before related work. The requested `docs/CODEX_HANDOFF.md` does not exist; use `docs/IS_CODEX_HANDOFF.md`.

Stage 2 is currently authorized for consumer API contracts, OpenAPI, architecture/migration/security plans and baseline local validation only. Read `docs/NEXUS-CONSUMER-API-CONTRACT.md` and linked artifacts before related work. Do not write Stage 2 runtime code or migrations until contract review authorizes implementation. Existing authorization for disposable local PostgreSQL regression tests with synthetic data remains. Do not apply migrations to existing databases. Preserve uncommitted files and all existing functionality and records. Do not deploy, push, merge, change production databases, provision production OAuth clients or rotate secrets without explicit authorization. Do not run migration/bootstrap scripts as audit checks. Never print environment secrets or connection strings. Do not reset or clean the working tree.

## Architecture and security

- Identity owns Better Auth users, provider links, sessions, OAuth/OIDC and global admission. Keep password authentication disabled and public client registration disabled. Use exact HTTPS redirects and Authorization Code + PKCE; do not restore custom LAN HTTP validation.
- Each application owns its tenant IDs, memberships, tenant administrators, application admission and entitlements in the accepted target architecture. Existing Nexus services/data remain in place with their current protections; menu disabling changes navigation only. Keep IS administration and app tenant administration separate. Authentication, domains and email matches grant no tenant access.
- Better Auth owns OAuth credentials and authoritative redirects. Nexus stores linkage; use supported provider APIs for changes and verify persistence.
- Billing owns future financial tables and integrates through module interfaces. Consumers use OIDC and published authenticated APIs, never IS database tables or privileged registry routes. Human ID tokens are not generic API credentials.
- Preserve IG user IDs, tenant IDs, records and foreign keys. Link identities with verified stable provider/IS subjects and explicit proof, never email alone. No consumer repository changes here.
- Every server route must authorize; mutations require strict origin/CSRF checks. Scope queries to authorized tenants, use parameterized SQL, transactionally audit changes, return structured errors and avoid sensitive logs.
- Put new Nexus writes in its service/repository module, not page components. Recheck mutable authorization in the write transaction. Protect the last active tenant administrator against concurrent role/status/removal changes in the database. Preserve last Nexus operator protection.

## Migrations and verification

Historical SQL migrations are immutable, including `0006_dev_http_redirects.sql`. Do not fill the `0005` gap. Stage 1 added `0007`; the user reports it applied to the verified IS database. Next candidate is `0008`, conditional on reconciling the actual ledger and other branches before approved implementation. Better Auth migrations are separate. Use additive schema, restrictive foreign keys and data-preserving application rollback; never automatically drop membership or audit data.

Before any authorized migration, verify the exact environment/project/branch/database, ledger/checksums, isolated rehearsal, backup/restore procedure and rollback. Use a direct Neon connection with verified TLS. Never use an unverified default `DATABASE_URL` as a test database.

Use the host Node 24 environment for all npm scripts, tests, Next.js builds and migration tooling. The execution shell may otherwise select Node 20. Initialize it before Node commands:

```bash
export NVM_DIR="$HOME/.nvm"
. "$NVM_DIR/nvm.sh"
nvm use 24
node --version
npm --version
```

If NVM initialization is unavailable, prepend `/home/user/.nvm/versions/node/v24.22.0/bin` to PATH. Verified host versions are Node v24.22.0 and npm 11.19.1. Preserve the existing `.nvmrc` (24). Do not downgrade dependencies or change application code to accommodate Node 20.

 Run route generation, typecheck, tests and build. Report blocked checks accurately. Tests for membership work must include real isolated PostgreSQL concurrency, authorization/CSRF, cross-tenant denial, audit atomicity and migration compatibility; helper tests alone do not prove security. Keep existing acceptance checks. Do not claim live or cross-application verification without evidence.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
