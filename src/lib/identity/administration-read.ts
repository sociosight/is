import type { Pool } from 'pg';
import type { CredentialPolicy } from './access-credentials.ts';
import { purposeSchemaReady, purposeReadExpression } from './client-purposes.ts';
import { consumerOperatorReference, genericConsumerSchemaReady, hasResourceProfile, nexusScopes, publicKeyDetails } from './administration.ts';

export async function readConsumerAdministration(pool:Pool, policy:CredentialPolicy, operatorId:string, filters:{clientId?:string;requestId?:string}={}) {
  const tx=await pool.connect();
  try {
    await tx.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    await tx.query("SET LOCAL statement_timeout='2000ms'");
    const purposeReady=await purposeSchemaReady(tx);
    const schemaReady=purposeReady && await genericConsumerSchemaReady(tx);
    const dependencies=(await tx.query(`SELECT
      to_regclass('"oauthClient"') IS NOT NULL AND to_regclass('"oauthClientResource"') IS NOT NULL
        AND to_regclass('"oauthResource"') IS NOT NULL AND to_regclass('identity_credential_bindings') IS NOT NULL
        AND to_regclass('identity_credential_epochs') IS NOT NULL AND to_regclass('identity_consumer_codes') IS NOT NULL
        AND to_regclass('nexus_consumer_operations') IS NOT NULL AS identity,
      to_regclass('nexus_tenant_memberships') IS NOT NULL AND to_regclass('nexus_tenant_membership_governance') IS NOT NULL
        AND to_regclass('nexus_entitlements') IS NOT NULL AS memberships,
      to_regclass('identity_credential_administration') IS NOT NULL AS journal`)).rows[0];
    const resource=dependencies.identity ? (await tx.query(`SELECT identifier,disabled,"allowedScopes","accessTokenTtl",
      "signingAlgorithm","dpopBoundAccessTokensRequired" FROM "oauthResource" WHERE identifier=$1`, [policy.audience])).rows[0] : null;
    const resourceReady=hasResourceProfile(resource,policy.audience);
    const applications=(await tx.query(`SELECT id,app_key,name,status FROM nexus_applications ORDER BY name,id LIMIT 201`)).rows;
    const registeredOperations=schemaReady ? (await tx.query(`SELECT application_id,environment,operation
      FROM nexus_consumer_application_operations ORDER BY application_id,environment,operation`)).rows : [];
    const clients=dependencies.identity ? (await tx.query(`SELECT o.application_id,a.name AS application,o.environment,o.oauth_client_id AS client_id,
      to_jsonb(o)->>'consumer_origin' AS origin,o.redirect_uris AS registered_callbacks,
      c.name,c.disabled,c."redirectUris" AS callbacks,c.jwks,c.scopes AS native_scopes,
      (c."clientId" IS NOT NULL) AS provider_present,
      (c."userId"=$3 OR (c."userId" IS NULL AND c."referenceId"=$4)) IS TRUE AS can_manage,
      (c."clientSecret" IS NULL AND c."jwksUri" IS NULL AND c."tokenEndpointAuthMethod"='private_key_jwt'
       AND c."requirePKCE" AND c."dpopBoundAccessTokens" AND c."skipConsent" IS FALSE
       AND to_jsonb(c."grantTypes")='["authorization_code"]'::jsonb AND to_jsonb(c."responseTypes")='["code"]'::jsonb AND c."subjectType"='public'
       AND c."applicationType"='web') IS TRUE AS profile_ready,
      b.enabled AS binding_enabled,b.scopes,a.status AS application_status,e.enabled AS epoch_enabled,
      ARRAY(SELECT "resourceId" FROM "oauthClientResource" WHERE "clientId"=o.oauth_client_id ORDER BY 1) AS resources,
      COALESCE((SELECT jsonb_agg(jsonb_build_object('operation',g.operation,'enabled',g.enabled) ORDER BY g.operation)
        FROM nexus_consumer_operations g WHERE g.issuer=b.issuer AND g.client_id=b.client_id
          AND g.audience=b.audience AND g.environment=b.environment),'[]'::jsonb) AS operation_grants
      FROM nexus_application_oauth_clients o JOIN nexus_applications a ON a.id=o.application_id
      LEFT JOIN "oauthClient" c ON c."clientId"=o.oauth_client_id
      LEFT JOIN identity_credential_bindings b ON b.client_id=o.oauth_client_id AND b.application_id=o.application_id
        AND b.environment=o.environment AND b.issuer=$1 AND b.audience=$2
      LEFT JOIN identity_credential_epochs e ON e.issuer=$1 AND e.kind='client' AND e.subject_key=o.oauth_client_id
      WHERE ${purposeReadExpression}='nexus_consumer' AND ($5::text IS NULL OR o.oauth_client_id=$5)
      ORDER BY o.environment,a.name,o.oauth_client_id LIMIT 201`,[policy.issuer,policy.audience,operatorId,consumerOperatorReference,filters.clientId??null])).rows : [];
    const journal=dependencies.journal ? (await tx.query(`SELECT request_id,COALESCE(result->>'intent',action) AS action,state,reason,created_at,environment,
      result->>'applicationId' AS application_id,result->>'clientId' AS client_id
      FROM identity_credential_administration WHERE issuer=$1 AND ($2::uuid IS NULL OR request_id=$2)
        AND ($3::text IS NULL OR result->>'clientId'=$3)
      ORDER BY (state='complete'),created_at DESC LIMIT 101`,[policy.issuer,filters.requestId??null,filters.clientId??null])).rows : [];
    const lastActions=dependencies.journal ? (await tx.query(`SELECT DISTINCT ON (result->>'clientId')
      result->>'clientId' AS client_id,COALESCE(result->>'intent',action) AS action,state,created_at,request_id
      FROM identity_credential_administration WHERE issuer=$1 AND result->>'clientId'=ANY($2::text[])
      ORDER BY result->>'clientId',created_at DESC`,[policy.issuer,clients.slice(0,200).map(client=>client.client_id)])).rows : [];
    const reconciliations=dependencies.journal && dependencies.identity ? (await tx.query(`SELECT j.request_id,j.action,j.environment,j.state,
      result->>'applicationId' AS application_id,c."clientId" AS orphan_client_id,c.disabled AS orphan_disabled
      FROM identity_credential_administration j
      LEFT JOIN "oauthClient" c ON (c.metadata::jsonb->>'administration_request_id')=j.request_id::text
        AND NOT EXISTS (SELECT 1 FROM nexus_application_oauth_clients o WHERE o.oauth_client_id=c."clientId")
      WHERE j.issuer=$1 AND (j.state='started' OR (j.state='failed' AND j.action='provision'))
      ORDER BY j.created_at DESC LIMIT 100`,[policy.issuer])).rows : [];
    await tx.query('COMMIT');
    const safeClients=await Promise.all(clients.slice(0,200).map(async ({jwks,registered_callbacks,native_scopes,...client})=>{
      let keys:null|Awaited<ReturnType<typeof publicKeyDetails>>=null;
      try { keys=await publicKeyDetails(typeof jwks==='string'?JSON.parse(jwks):jwks); } catch { /* Invalid native records stay opaque. */ }
      const inSync=client.profile_ready && keys!==null && client.binding_enabled===true &&
        client.resources.length===1 && client.resources[0]===policy.audience &&
        JSON.stringify(client.callbacks)===JSON.stringify(registered_callbacks) &&
        JSON.stringify([...(native_scopes??[])].sort())===JSON.stringify([...(client.scopes??[])].sort());
      const effective_state=client.binding_enabled===false ? 'retired'
        : client.disabled===true || client.epoch_enabled===false ? 'disabled'
        : resourceReady && inSync && client.disabled===false && client.epoch_enabled===true && client.application_status==='active'
          ? 'enabled' : 'review_required';
      return {...client,operations:(client.operation_grants as {operation:string;enabled:boolean}[]).filter(grant=>grant.enabled).map(grant=>grant.operation),
        keys,inSync,effective_state,last_action:lastActions.find(action=>action.client_id===client.client_id)??null};
    }));
    return {schemaReady,purposeReady,resourceReady,resourcePresent:Boolean(resource),identitySchemaReady:dependencies.identity===true,
      membershipSchemaReady:dependencies.memberships===true,applications:applications.slice(0,200),registeredOperations,
      clients:safeClients,journal:journal.slice(0,100),reconciliations,
      truncated:clients.length>200||applications.length>200||journal.length>100,
      profile:{issuer:policy.issuer,audience:policy.audience,legacyEnvironment:policy.environment,scopes:nexusScopes,
        authentication:'private_key_jwt',algorithm:'ES256',curve:'P-256',pkce:'S256',dpop:true,consent:true,accessTokenTtl:300}};
  } catch(error) {
    await tx.query('ROLLBACK').catch(()=>{});
    throw error;
  } finally {
    tx.release();
  }
}
