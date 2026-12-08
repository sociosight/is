# IS-TENANT-UI#0001 — Tenant features enablement switch

**Repository:** `sociosight/is`  
**Status:** READY FOR IMPLEMENTATION — task definition only; runtime and deployed verification pending.  
**Agreed:** 2026-12-08  
**Architecture:** [IS authentication and application-owned tenancy](IS_AUTHENTICATION_AND_APP_OWNED_TENANCY.md).

## Objective

Add one reversible configuration switch that controls the visibility of three Nexus navigation items. Keep **Operators**, **Applications** and ordinary OAuth/OIDC authentication working. Preserve the rest of the IS code base.

## Exact switch contract

```dotenv
NEXUS_TENANT_UI_ENABLED=false
```

Use the existing environment-variable convention: only the exact value `true` enables the menu entries. An unset variable, `false`, or any other value means disabled.

| Nexus item | Disabled / unset | Enabled (`true`) |
| --- | --- | --- |
| Operators | Existing visibility and permissions | Existing visibility and permissions |
| Applications | Existing visibility and permissions | Existing visibility and permissions |
| Tenants | Hidden | Existing visibility and permissions |
| Application Access | Hidden | Existing visibility and permissions |
| Consumer API | Hidden | Existing visibility and permissions |

This is one deployment-level **UI visibility switch**. It grants no permissions and changes no backend feature availability. Keep existing `canManageNexus` and route authorization checks. Re-enabling restores navigation under those checks; it does not restore a shared-tenancy requirement for consuming apps.

## Implementation

1. Read `AGENTS.md`, the current roadmap and the architecture decision above. Use the verified current checkout and preserve unrelated work.
2. Read the switch on the server using the existing `process.env.NAME === "true"` convention. Pass only the resulting boolean to the client sidebar. Reuse the same small configuration read for the Nexus dashboard. A tiny helper is sufficient if needed; keep rendering consistent from the first response.
3. Conditionally render exactly these sidebar links and their matching Nexus dashboard cards: `/nexus/tenants` (**Tenants**), `/nexus/entitlements` (**Application Access**) and `/nexus/consumer-api` (**Consumer API**).
4. Preserve **Operators** (`/admin/nexus/operators`) and **Applications** (`/nexus/applications`), their order, behavior and existing permissions. Preserve the Nexus parent entry and expansion behavior, login, and all other navigation. The separate **Tenant administration** link is outside these three named items and remains unchanged.
5. Add the setting with `false` and a concise UI-only comment to `.env.example`. Document setting it to `true` to restore the links and the actual restart/redeploy requirement for the chosen environment configuration.
6. Update `docs/ROADMAP.md` with the implementation status and verification performed.

Use the existing layout and components. Do not add a settings screen, database-backed toggle, flag service, new dependency or general feature-flag framework.

### Reviewed implementation locations

At `93ef36483044c6414a6c6c009a6984663b55009e`:

- [`src/components/app-sidebar.tsx`](https://github.com/sociosight/is/blob/93ef36483044c6414a6c6c009a6984663b55009e/src/components/app-sidebar.tsx) renders all five Nexus submenu links.
- [`src/app/layout.tsx`](https://github.com/sociosight/is/blob/93ef36483044c6414a6c6c009a6984663b55009e/src/app/layout.tsx) supplies the sidebar's server-derived props.
- [`src/app/nexus/page.tsx`](https://github.com/sociosight/is/blob/93ef36483044c6414a6c6c009a6984663b55009e/src/app/nexus/page.tsx) repeats the five entries as dashboard cards.
- `.env.example` supplies the configuration example.

Verify these locations in the working checkout before editing. Apply the same behavior to responsive presentations of this navigation if they have diverged.

## Scope limits

Keep all existing pages, components, services, API routes, authorization checks, OAuth/OIDC configuration, credentials, database structures, migrations and stored data. Only the navigation/configuration wiring and its documentation need to change.

Do not repurpose or change `NEXUS_MEMBERSHIPS_ENABLED` or `NEXUS_CONSUMER_API_ENABLED`: they already control backend behavior. Do not redirect or block direct URLs, disable endpoints, change client grants, or remove code because its menu entry is hidden.

Existing direct URLs and APIs keep their current behavior and authorization. IS implementation is independent of IG's legacy-mode change. No IG repository changes or renewed Nexus development belong in this task.

## Validation and completion

- With the switch unset and with `false`, confirm the three named links/cards are absent and **Operators** and **Applications** remain available to an authorized operator.
- With `true`, confirm the original five-item navigation is restored under the existing permissions.
- Smoke-check both retained sections and normal login. Confirm the flag has not broadened Nexus visibility for users without its existing permission.
- Run applicable repository checks with the required Node version. Reuse existing checks; no new test framework, exhaustive OAuth/tenancy audit or tests that simply repeat the boolean expression are needed.

Return a concise report with changed files, switch/default, activation and rollback instructions, checks performed and any actual blocker. Record implemented/local-tested/deployed status accurately. Follow existing release authorization; task completion does not itself claim a live deployment or an environment change.
