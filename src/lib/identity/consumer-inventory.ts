import type { Pool } from 'pg';
import { purposeReadExpression, purposeSchemaReady } from './client-purposes.ts';

type InventoryClient = {
  application: string;
  purpose: 'nexus_consumer';
  environment: string;
  client_id: string;
  status: 'missing' | 'disabled' | 'enabled' | 'unknown';
  resources: string[];
  registration_ready: boolean;
};

/** Read registrations from the current database, using only server-owned links. */
export async function readConsumerInventory(pool: Pool) {
  const tx = await pool.connect();
  try {
    await tx.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const schemaReady = await purposeSchemaReady(tx);
    const { bindings, provider, resources } = (await tx.query(`SELECT
      to_regclass('identity_credential_bindings') IS NOT NULL AS bindings,
      to_regclass('"oauthClient"') IS NOT NULL AS provider,
      to_regclass('"oauthClientResource"') IS NOT NULL AND to_regclass('"oauthResource"') IS NOT NULL AS resources`)).rows[0];
    const purpose = bindings ? purposeReadExpression : "to_jsonb(o)->>'purpose'";
    const trustedResources = bindings && resources && provider ? `SELECT b.audience, bool_and(b.enabled AND r.disabled IS FALSE) AS ready
      FROM identity_credential_bindings b
      JOIN "oauthClientResource" cr ON cr."clientId"=b.client_id AND cr."resourceId"=b.audience
      JOIN "oauthResource" r ON r.identifier=b.audience
      WHERE b.client_id=o.oauth_client_id AND b.application_id=o.application_id AND b.environment=o.environment
        GROUP BY b.audience` : 'SELECT NULL::text AS audience, false AS ready WHERE false';
    const { rows } = await tx.query<InventoryClient>(`SELECT a.name AS application,
      'nexus_consumer' AS purpose, o.environment, o.oauth_client_id AS client_id,
      ${provider ? `CASE WHEN c."clientId" IS NULL THEN 'missing'
        WHEN c.disabled IS TRUE THEN 'disabled' WHEN c.disabled IS FALSE THEN 'enabled' ELSE 'unknown' END` : "'unknown'"} AS status,
      matched.resources,
      (${provider ? 'c."clientId" IS NOT NULL' : 'false'}
       AND a.status='active' AND matched.ready AND $1::boolean) AS registration_ready
      FROM nexus_application_oauth_clients o
      JOIN nexus_applications a ON a.id=o.application_id
      ${provider ? 'LEFT JOIN "oauthClient" c ON c."clientId"=o.oauth_client_id' : ''}
      CROSS JOIN LATERAL (
        SELECT COALESCE(array_agg(audience ORDER BY audience), ARRAY[]::text[]) AS resources,
          count(*)=1 AND COALESCE(bool_and(ready), false) AS ready
        FROM (${trustedResources}) linked
      ) matched
      WHERE ${purpose}='nexus_consumer' ORDER BY o.environment,a.name,o.oauth_client_id LIMIT 201`, [schemaReady]);
    return { schemaReady, clients: rows.slice(0, 200), truncated: rows.length > 200 };
  } finally {
    await tx.query('ROLLBACK').catch(() => {});
    tx.release();
  }
}
