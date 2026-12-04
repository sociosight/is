/** Nexus-owned policy reads shared by internal IS mediation and Consumer v1.
 * Caller supplies the transaction and Identity-verified user/registered app binding.
 * These functions never authenticate caller-provided IDs or create memberships.
 */
import type { PoolClient } from "pg";
export interface EligibilityPrincipal { readonly userId: string; readonly applicationId: string }
export interface EligibleRow {
  id: string; tenant_key: string; name: string; role: "owner" | "admin" | "member";
  membership_version: string; tenant_version: string; application_version: string; entitlement_version: string;
}
const eligible=`FROM nexus_tenants t
  JOIN nexus_tenant_membership_governance g ON g.tenant_id=t.id AND g.active_admin_count>0
  JOIN nexus_tenant_memberships m ON m.tenant_id=t.id AND m.user_id=$1 AND m.status='active'
  JOIN nexus_applications a ON a.id=$2 AND a.status='active'
  JOIN nexus_entitlements e ON e.tenant_id=t.id AND e.application_id=a.id AND e.enabled
  JOIN nexus_consumer_epochs mt ON mt.kind='membership' AND mt.subject_key=t.id::text||':'||m.user_id
  JOIN nexus_consumer_epochs tt ON tt.kind='tenant' AND tt.subject_key=t.id::text
  JOIN nexus_consumer_epochs aa ON aa.kind='application' AND aa.subject_key=a.id::text
  JOIN nexus_consumer_epochs ee ON ee.kind='entitlement' AND ee.subject_key=t.id::text||':'||a.id::text
  WHERE t.status='active'`;
const columns=`t.id,t.tenant_key,t.name,m.role,mt.version::text AS membership_version,tt.version::text AS tenant_version,
  aa.version::text AS application_version,ee.version::text AS entitlement_version`;

export async function readPolicyState(tx: PoolClient) {
  const revision = (await tx.query("SELECT version::text FROM nexus_consumer_revision WHERE id=true")).rows[0]?.version as string | undefined;
  const consumerGrant = (await tx.query("SELECT version::text FROM nexus_consumer_epochs WHERE kind='consumerGrant' AND subject_key='global'")).rows[0]?.version as string | undefined;
  return { revision, consumerGrant };
}
export async function listEffectiveTenants(tx: PoolClient, principal: EligibilityPrincipal, after: string | null, limit: number): Promise<EligibleRow[]> {
  return (await tx.query(`SELECT ${columns} ${eligible} AND ($3::uuid IS NULL OR t.id>$3) ORDER BY t.id LIMIT $4`,
    [principal.userId, principal.applicationId, after, limit])).rows;
}
export async function readEffectiveContext(tx: PoolClient, principal: EligibilityPrincipal, tenantId: string): Promise<EligibleRow | null> {
  return (await tx.query(`SELECT ${columns} ${eligible} AND t.id=$3`,
    [principal.userId, principal.applicationId, tenantId])).rows[0] ?? null;
}
export async function isOperationAllowed(tx: PoolClient, principal: { issuer: string; clientId: string; audience: string; environment: string }, operation: string): Promise<boolean> {
  return (await tx.query(`SELECT 1 FROM nexus_consumer_operations WHERE issuer=$1 AND client_id=$2 AND audience=$3 AND environment=$4 AND operation=$5 AND enabled`,
    [principal.issuer, principal.clientId, principal.audience, principal.environment, operation])).rowCount === 1;
}

/** Only explains a denied lookup. Legacy grants use the same exact lookup as before. */
export async function explainOperationGrantDenial(tx: PoolClient,
  principal: EligibilityPrincipal & {issuer:string;clientId:string;audience:string;environment:string}, operation: string) {
  const {issuer,clientId,audience,environment,applicationId}=principal;
  const grant=(await tx.query<{reason:string}>(`SELECT CASE WHEN environment=$4 THEN 'operation_grant_disabled'
    ELSE 'operation_grant_environment_mismatch' END AS reason
    FROM nexus_consumer_operations WHERE issuer=$1 AND client_id=$2 AND audience=$3 AND operation=$5
    ORDER BY (environment=$4) DESC LIMIT 1`,[issuer,clientId,audience,environment,operation])).rows[0];
  if(grant) return grant.reason;
  if(!(await tx.query("SELECT has_table_privilege(to_regclass('nexus_consumer_application_operations'),'SELECT') AS available")).rows[0].available) {
    return "missing_operation_grant";
  }
  const catalog=await tx.query(`SELECT 1 FROM nexus_consumer_application_operations
    WHERE application_id=$1 AND environment=$2 AND operation=$3`,[applicationId,environment,operation]);
  return catalog.rowCount===1 ? "operation_not_assigned" : "operation_not_registered";
}

/** Explain a denied result to internal telemetry within the same policy snapshot. */
export async function explainEligibilityDenial(tx:PoolClient,principal:EligibilityPrincipal,tenantId:string) {
  const result=await tx.query<{reason:'inactive_application'|'inactive_tenant'|'membership_governance_unavailable'|
    'missing_membership'|'inactive_membership'|'missing_entitlement'|'inactive_entitlement'|'policy_state_unavailable'}>(`SELECT CASE
      WHEN a.status IS DISTINCT FROM 'active' THEN 'inactive_application'
      WHEN t.status IS DISTINCT FROM 'active' THEN 'inactive_tenant'
      WHEN m.user_id IS NULL THEN 'missing_membership'
      WHEN m.status IS DISTINCT FROM 'active' THEN 'inactive_membership'
      WHEN COALESCE(g.active_admin_count,0)=0 THEN 'membership_governance_unavailable'
      WHEN e.application_id IS NULL THEN 'missing_entitlement'
      WHEN e.enabled IS NOT TRUE THEN 'inactive_entitlement'
      ELSE 'policy_state_unavailable' END AS reason
    FROM (SELECT $1::text AS user_id,$2::uuid AS application_id,$3::uuid AS tenant_id) p
    LEFT JOIN nexus_applications a ON a.id=p.application_id
    LEFT JOIN nexus_tenants t ON t.id=p.tenant_id
    LEFT JOIN nexus_tenant_membership_governance g ON g.tenant_id=t.id
    LEFT JOIN nexus_tenant_memberships m ON m.tenant_id=t.id AND m.user_id=p.user_id
    LEFT JOIN nexus_entitlements e ON e.tenant_id=t.id AND e.application_id=a.id`,
    [principal.userId,principal.applicationId,tenantId]);
  return result.rows[0].reason;
}
