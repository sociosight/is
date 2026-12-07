# IS / IG — Four-phase Nexus Codex tasks

**Status:** CANCELLED / SUPERSEDED — 2026-12-08.  
**Reason:** End centralized Nexus tenancy development while retaining IS OAuth/OIDC user authentication and the Operator and Application sections. IG returns to legacy multitenancy; all other applications own their multitenancy when relevant.  
**Current authority:** [IS authentication and application-owned tenancy](IS_AUTHENTICATION_AND_APP_OWNED_TENANCY.md).

Do not dispatch or continue the eight tasks below. None is a prerequisite for IG's return to legacy multitenancy or IS's minimal menu change. The original packet is retained as [historical planning at the 2026-12-07 commit](https://github.com/sociosight/is/blob/e18e963026a70e6884c0aa541746fcf607ead254/docs/design/IS_IG_NEXUS_FOUR_PHASE_CODEX_TASKS.md).

## Cancelled task register

| Former phase | IS task | IG task | Status |
| --- | --- | --- | --- |
| 1 — Automatic Nexus credential continuation | IS-NEXUS-TCA-P1 | IG-NEXUS-TCA-P1 | Cancelled |
| 2 — Transparent initial Consumer authorization | IS-NEXUS-TCA-P2 | IG-NEXUS-TCA-P2 | Cancelled |
| 3 — Unified Nexus admission | IS-NEXUS-TCA-P3 | IG-NEXUS-TCA-P3 | Cancelled |
| 4 — Replacement operation-free admission and grant retirement | IS-NEXUS-TCA-P4 | IG-NEXUS-TCA-P4 | Cancelled |

This cancellation also supersedes unfinished renewal/unified-admission work proposed through IG-NEXUS#0003/#0003A and the earlier IS-NEXUS-TCA#0001A / Phase A handoff. Preserve their audits, accepted reference tags and useful prior work as history. Cancellation does not imply that an existing branch has been deleted, reverted, deployed or accepted.

## Replacement direction

1. IG restores the existing local tenancy/authorization mode, preserves ordinary IS login and verifies intended local access. Nexus consent, periodic renewal and Renew/Verify controls disappear with that dependency.
2. IS disables Nexus frontend menus other than Operator and Application. Keep both sections, OAuth/OIDC and existing backend services, routes, schema and credentials intact. This navigation change can proceed independently of IG. Backend cleanup is not required.

Other applications follow the same local-ownership rule in their own repositories. The [current roadmap](../ROADMAP.md) records the implementation work and pending verification. No replacement Nexus continuation protocol, consent policy or admission API is required.

## Previous task anchors

The identifiers remain below so old links resolve to their cancellation.

## IS-NEXUS-TCA-P1

**Cancelled.** Do not implement automatic Nexus Consumer credential continuation.

## IG-NEXUS-TCA-P1

**Cancelled.** Remove the Nexus renewal dependency through legacy-mode restoration.

## IS-NEXUS-TCA-P2

**Cancelled.** Do not implement the proposed Nexus Consumer consent policy.

## IG-NEXUS-TCA-P2

**Cancelled.** Do not add automatic Nexus Consumer authorization.

## IS-NEXUS-TCA-P3

**Cancelled.** Do not implement the proposed unified Nexus admission contract.

## IG-NEXUS-TCA-P3

**Cancelled.** Do not migrate to a new Nexus admission API.

## IS-NEXUS-TCA-P4

**Cancelled.** Apply only the approved Nexus menu change; no replacement admission contract or backend retirement is required.

## IG-NEXUS-TCA-P4

**Cancelled.** Remove Nexus access dependencies through local tenancy restoration, preserving IG's own authorization.
