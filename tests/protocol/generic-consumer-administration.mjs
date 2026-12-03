import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { jwt, testUtils } from 'better-auth/plugins';
import { oauthProvider } from '@better-auth/oauth-provider';
import { generateCodeChallenge, signPrivateKeyJwtClientAssertion } from 'better-auth/oauth2';
import { exportJWK, generateKeyPair } from 'jose';
import { authorizeCredentialAdministration, consumerClientReference, createGenericConsumerAdministration, inResourceAdministration, nexusScopes } from '../../src/lib/identity/administration.ts';
import { createDisabledOAuthClient } from '../../src/lib/identity/atomic-client-provisioning.ts';
import { readConsumerAdministration } from '../../src/lib/identity/administration-read.ts';
import { createConsumerIdentityIntegration } from '../../src/lib/identity/consumer-integration.ts';
import { createConsumerService } from '../../src/lib/nexus-consumer/service.ts';

export async function runGenericConsumerAdministrationTests(t,{pool,user,policy:base,proof,jkt,legacyClient}) {
  const policy={...base,environment:'production'};
  const {issuer,audience}=policy;
  const origin=new URL(issuer).origin;
  const environments=['development','staging','production'];
  let auth;
  const integration=createConsumerIdentityIntegration(pool,{enabled:true,policy,registryEnvironments:environments,
    authorize:authorizeCredentialAdministration,jwksFetch:()=>auth.api.getJwks(),reservations:async()=>(await auth.$context).internalAdapter});
  auth=betterAuth({baseURL:origin,secret:'synthetic-lifecycle-secret-000000000000000000',database:pool,
    emailAndPassword:{enabled:false},logger:{disabled:true},rateLimit:{enabled:false},
    hooks:{before:integration.before,after:integration.after},plugins:[jwt({disableSettingJwtHeader:true}),testUtils(),oauthProvider({
      loginPage:'/sign-in',consentPage:'/consent',allowDynamicClientRegistration:false,
      scopes:['openid','profile','email',...nexusScopes],enforcePerClientResources:true,storeTokens:'hashed',
      clientPrivileges:async ({user})=>!!user?.id&&(await pool.query('SELECT 1 FROM nexus_operators WHERE user_id=$1',[user.id])).rowCount===1,
      clientReference:({user})=>user&&consumerClientReference(user.id),
      resourcePrivileges:({user,action,resourceId})=>!!user&&inResourceAdministration(user.id,action,resourceId),
      assertionMaxLifetime:60,allowClientKeyRotation:true,extensions:[integration.extension],
      dpop:{signingAlgorithms:['ES256'],proofMaxAgeSeconds:60},
    })]});
  const ctx=await auth.$context;
  const login=await ctx.test.login({userId:user.id});
  const headers=login.headers;
  const principal={userId:user.id,sessionId:(await auth.api.getSession({headers})).session.id};
  const provider={
    rotateKeys:(client_assertion,jwks)=>auth.api.rotateClientKeys({headers,body:{client_assertion,jwks,
      client_assertion_type:'urn:ietf:params:oauth:client-assertion-type:jwt-bearer'}}),
    getResource:async()=> (await auth.api.adminListOAuthResources({headers})).find(resource=>resource.identifier===audience),
    createDisabledClient:(body,verify)=>createDisabledOAuthClient(ctx,()=>auth.api.adminCreateOAuthClient({headers,body}),verify),
    updateClient:(client_id,update)=>auth.api.adminUpdateOAuthClient({headers,body:{client_id,update}}),
    getClient:client_id=>auth.api.getOAuthClient({headers,query:{client_id}}),
  };
  const admin=createGenericConsumerAdministration(pool,policy,provider,environments);
  const applicationId=randomUUID();
  const operation='synthetic.tenant.access';
  const signing=await generateKeyPair('ES256',{extractable:true});
  const jwks={keys:[{...await exportJWK(signing.publicKey),kid:'synthetic-generic',use:'sig',alg:'ES256'}]};
  const command=(action,environment,fields={})=>({action,environment,requestId:randomUUID(),reason:'Synthetic generic administration',confirmed:true,...fields});
  const register=environment=>command('provision',environment,{applicationId,name:`Synthetic ${environment}`,
    origin:`https://${environment}.consumer.example.test`,callback:`https://${environment}.consumer.example.test/oauth/callback`,jwks,
    scopes:['nexus:access:evaluate'],operations:[operation]});
  await pool.query("INSERT INTO nexus_applications(id,app_key,name) VALUES($1,'generic-fixture','Generic fixture')",[applicationId]);
  const oidcBefore=(await pool.query('SELECT * FROM "oauthClient" WHERE "clientId"=$1',[legacyClient.client_id])).rows[0];
  const sessionUser=await ctx.test.saveUser(ctx.test.createUser({email:'generic-denied@example.test',emailVerified:true}));
  const ordinaryLogin=await ctx.test.login({userId:sessionUser.id});
  const ordinary={userId:sessionUser.id,sessionId:(await auth.api.getSession({headers:ordinaryLogin.headers})).session.id};
  const staging=register('staging');
  const production=register('production');
  let stagingClient,productionClient;
  await t.test('generic Production administration registers isolated staging and production clients disabled',async()=>{
    await assert.rejects(admin.execute(staging,ordinary),error=>error.code==='forbidden');
    await assert.rejects(admin.execute(staging,principal),error=>error.code==='invalid_operation_grant');
    for(const request of [staging,production]){
      await admin.execute(command('register_operation',request.environment,{applicationId,operation}),principal);
      const result=await admin.execute(request,principal);
      assert.ok(result.clientId);
      assert.equal(result.disabled,true);
      assert.equal(result.keyThumbprints[0].kid,jwks.keys[0].kid);
      assert.deepEqual(await admin.execute(request,principal),result);
      await assert.rejects(admin.execute({...request,reason:'Conflicting retry content'},principal),error=>error.code==='idempotency_conflict');
      if(request===staging)stagingClient=result.clientId;
      else productionClient=result.clientId;
    }
    const read=await readConsumerAdministration(pool,policy,user.id,{clientId:stagingClient});
    assert.equal(read.clients[0].effective_state,'disabled');
    assert.equal(read.clients[0].origin,staging.origin);
    assert.deepEqual(read.clients[0].keys.jwks,jwks);
    assert.equal(read.journal[0].request_id,staging.requestId);
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM nexus_entitlements WHERE application_id=$1',[applicationId])).rows[0].n,0);
    assert.deepEqual((await pool.query('SELECT * FROM "oauthClient" WHERE "clientId"=$1',[legacyClient.client_id])).rows[0],oidcBefore);
  });
  await t.test('generic provisioning retains a disabled orphan and blocks duplicate creation after audit failure',async()=>{
    const pending=register('development');
    await admin.execute(command('register_operation',pending.environment,{applicationId,operation}),principal);
    await pool.query(`CREATE FUNCTION fail_generic_admin_audit() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.state='complete' THEN RAISE EXCEPTION 'synthetic journal failure'; END IF; RETURN NEW; END $$;
      CREATE TRIGGER fail_generic_admin_audit BEFORE UPDATE ON identity_credential_administration
      FOR EACH ROW EXECUTE FUNCTION fail_generic_admin_audit()`);
    try{await assert.rejects(admin.execute(pending,principal));}
    finally{await pool.query('DROP TRIGGER fail_generic_admin_audit ON identity_credential_administration; DROP FUNCTION fail_generic_admin_audit()');}
    const orphan=(await pool.query(`SELECT disabled FROM "oauthClient" WHERE metadata::jsonb->>'administration_request_id'=$1`,[pending.requestId])).rows;
    assert.deepEqual(orphan,[{disabled:true}]);
    assert.equal((await pool.query("SELECT 1 FROM nexus_application_oauth_clients WHERE application_id=$1 AND environment='development'",[applicationId])).rowCount,0);
    await assert.rejects(admin.execute(pending,principal),error=>error.code==='incomplete_operation_review_required');
    await assert.rejects(admin.execute(register('development'),principal),error=>error.code==='incomplete_operation_review_required');
  });
  if(stagingClient&&productionClient)await t.test('operation catalog and per-client grant changes persist independently',async()=>{
    const extra='synthetic.tenant.review';
    const registration=command('register_operation','staging',{applicationId,operation:extra});
    await admin.execute(registration,principal);
    const inspect=()=>readConsumerAdministration(pool,policy,user.id,{clientId:stagingClient});
    const registered=await inspect();
    assert.ok(registered.registeredOperations.some(row=>row.application_id===applicationId&&row.environment==='staging'&&row.operation===extra));
    assert.ok(!registered.clients[0].operation_grants.some(row=>row.operation===extra));
    const grant=(environment,clientId,enabled)=>command('set_operation_grant',environment,{clientId,operation:extra,enabled});
    await assert.rejects(admin.execute(grant('staging',stagingClient,true),ordinary),error=>error.code==='forbidden');
    await assert.rejects(admin.execute(grant('production',stagingClient,true),principal),error=>error.code==='unknown_binding');
    await assert.rejects(admin.execute(grant('production',productionClient,true),principal),error=>error.code==='invalid_operation_grant');
    const enable=grant('staging',stagingClient,true);
    const receipt=await admin.execute(enable,principal);
    assert.deepEqual(await admin.execute(enable,principal),receipt);
    const granted=await inspect();
    assert.equal(granted.clients[0].operation_grants.find(row=>row.operation===extra).enabled,true);
    assert.ok(granted.journal.some(entry=>entry.request_id===enable.requestId&&entry.action==='set_operation_grant'));
    await admin.execute(grant('staging',stagingClient,false),principal);
    const disabled=await inspect();
    assert.equal(disabled.clients[0].operation_grants.find(row=>row.operation===extra).enabled,false);
    assert.ok(!disabled.clients[0].operations.includes(extra));
  });
  if(!stagingClient)return;
  const authorize=async()=>{
    const query=new URLSearchParams({client_id:stagingClient,redirect_uri:staging.callback,response_type:'code',scope:staging.scopes.join(' '),
      resource:audience,state:randomUUID(),code_challenge:await generateCodeChallenge('a'.repeat(64)),code_challenge_method:'S256',dpop_jkt:jkt});
    return auth.handler(new Request(`${issuer}/oauth2/authorize?${query}`,{headers}));
  };
  async function redirectFrom(response) {
    const text=await response.text();
    assert.ok(response.status<400,text);
    return new URL(response.headers.get('location')??JSON.parse(text).url,origin);
  }
  await t.test('staging uses consent and DPoP on Production with exact Origin, tenant denial and revocation',async()=>{
    assert.equal((await authorize()).status,403);
    await assert.rejects(admin.execute(command('enable','production',{clientId:stagingClient}),principal),error=>error.code==='unknown_binding');
    await admin.execute(command('enable','staging',{clientId:stagingClient}),principal);
    const consent=await redirectFrom(await authorize());
    assert.equal(consent.pathname,'/consent');
    const callback=await redirectFrom(await auth.handler(new Request(`${issuer}/oauth2/consent`,{method:'POST',
      headers:{...Object.fromEntries(headers),Origin:origin,'Content-Type':'application/json'},
      body:JSON.stringify({accept:true,oauth_query:consent.search.slice(1)}),
    })));
    const code=callback.searchParams.get('code');
    assert.ok(code);
    const assertion=await signPrivateKeyJwtClientAssertion({clientId:stagingClient,tokenEndpoint:issuer+'/oauth2/token',
      privateKeyJwk:await exportJWK(signing.privateKey),kid:jwks.keys[0].kid,algorithm:'ES256',expiresIn:60});
    const tokenResponse=await auth.handler(new Request(issuer+'/oauth2/token',{method:'POST',headers:{
      'Content-Type':'application/x-www-form-urlencoded',DPoP:await proof(undefined,issuer+'/oauth2/token','POST'),
    },body:new URLSearchParams({client_id:stagingClient,client_assertion_type:'urn:ietf:params:oauth:client-assertion-type:jwt-bearer',
      client_assertion:assertion,grant_type:'authorization_code',code,code_verifier:'a'.repeat(64),redirect_uri:staging.callback,resource:audience})}));
    const token=await tokenResponse.json();
    assert.equal(tokenResponse.status,200,token.error);
    assert.equal((await pool.query('SELECT environment FROM identity_access_issuances WHERE client_id=$1',[stagingClient])).rows[0].environment,'staging');
    const url=audience+'/access-decisions';
    const service=createConsumerService(integration.boundary,new Set());
    const tenantId=randomUUID();
    let denialReason;
    const decision=async (requestOrigin,nonce,requestedOperation=operation)=>service.execute(new Request(url,{method:'POST',headers:{Origin:requestOrigin,
      Authorization:`DPoP ${token.access_token}`,DPoP:await proof(token.access_token,url,'POST',{nonce}),
    }}),'decision',{tenantId,applicationId,operation:requestedOperation},randomUUID(),reason=>{denialReason=reason;});
    let nonce;
    await assert.rejects(decision(staging.origin),error=>{nonce=error.nonce;return error.code==='use_dpop_nonce';});
    await assert.rejects(decision(production.origin,nonce),error=>error.code==='invalid_request');
    assert.equal((await decision(staging.origin,nonce)).allowed,false);
    assert.equal(denialReason,'inactive_tenant');
    const database=await pool.connect();
    try {
      await database.query('BEGIN');
      await database.query(`INSERT INTO nexus_tenants(id,tenant_key,name) VALUES($1,'generic-tenant','Synthetic tenant')`,[tenantId]);
      await database.query('INSERT INTO nexus_tenant_membership_governance(tenant_id) VALUES($1)',[tenantId]);
      await database.query(`INSERT INTO nexus_tenant_memberships(tenant_id,user_id,role,status,created_by,updated_by)
        VALUES($1,$2,'owner','active',$2,$2)`,[tenantId,user.id]);
      await database.query('COMMIT');
    }finally{await database.query('ROLLBACK').catch(()=>{});database.release();}
    assert.equal((await decision(staging.origin,nonce)).allowed,false);
    assert.equal(denialReason,'missing_entitlement');
    await pool.query('INSERT INTO nexus_entitlements(tenant_id,application_id,updated_by) VALUES($1,$2,$3)',[tenantId,applicationId,user.id]);
    assert.equal((await decision(staging.origin,nonce)).allowed,true);
    assert.equal((await decision(staging.origin,nonce,'synthetic.tenant.review')).allowed,false);
    assert.equal(denialReason,'missing_operation_grant');
    await admin.execute(command('disable','staging',{clientId:stagingClient}),principal);
    await assert.rejects(decision(staging.origin,nonce),error=>error.code==='invalid_token');
    assert.equal((await authorize()).status,403);
    await admin.execute(command('retire','staging',{clientId:stagingClient}),principal);
    await assert.rejects(admin.execute(command('enable','staging',{clientId:stagingClient}),principal),error=>error.code==='client_retired');
  });
  if(!productionClient)return;
  await t.test('registered public key rotation uses a current signed assertion and requires fresh enablement',async()=>{
    const target={clientId:productionClient};
    await admin.execute(command('enable','production',target),principal);
    const replacement=await generateKeyPair('ES256',{extractable:true});
    const keys={keys:[{...await exportJWK(replacement.publicKey),kid:'synthetic-rotated',use:'sig',alg:'ES256'}]};
    const assertion=await signPrivateKeyJwtClientAssertion({clientId:productionClient,tokenEndpoint:issuer+'/oauth2/client/rotate-keys',
      privateKeyJwk:await exportJWK(signing.privateKey),kid:jwks.keys[0].kid,algorithm:'ES256',expiresIn:60});
    await admin.execute(command('keys','production',{...target,jwks:keys,assertion}),principal);
    const read=await readConsumerAdministration(pool,policy,user.id,target);
    assert.deepEqual(read.clients[0].keys.jwks,keys);
    assert.equal(read.clients[0].effective_state,'disabled');
    await admin.execute(command('enable','production',target),principal);
  });
}
