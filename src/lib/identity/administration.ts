/** Identity-owned administration; native APIs plus the pinned atomic provisioning bridge. */
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { calculateJwkThumbprint, importJWK, decodeJwt } from 'jose';
import type { Pool, PoolClient } from 'pg';
import type { CredentialPolicy } from './access-credentials.ts';
import { purposeReadExpression, purposeSchemaReady } from './client-purposes.ts';
import { igTenantAccessOperation } from './ig-consumer-approval.ts';
import type { IgConsumerApproval } from './ig-consumer-approval.ts';
export const nexusScopes=['nexus:tenants:read','nexus:membership:self','nexus:access:evaluate','nexus:entitlements:read'];
const sandcastleCallback = 'https://5480-deb13.lan.com:5182/api/auth/callback';
const authority=new AsyncLocalStorage<{userId:string;sessionId:string;action:AdminInput['action'];audience:string;ig:boolean;generic:boolean}>();
export const consumerOperatorReference = 'is:nexus-consumer-operators';
export function consumerClientReference(userId:string) {
 const principal=authority.getStore();
 return principal?.generic && principal.userId===userId ? consumerOperatorReference : undefined;
}
export const inClientProvisioning=()=>authority.getStore()?.action==='provision';
export const inCredentialAdministration=()=>!!authority.getStore();
export function inResourceAdministration(userId:string,action:string,resourceId?:string){
 const a=authority.getStore();if(!a||a.userId!==userId||(resourceId!==undefined&&resourceId!==a.audience))return false;
 if(action==='list'||action==='read')return a.action==='resource'||a.action==='provision'||((a.ig||a.generic)&&a.action==='enable');
 if(action==='create')return a.action==='resource';
 return action==='link'&&a.action==='provision';
}

export async function authorizeCredentialAdministration(tx:PoolClient,actor:{actorId:string}) {
 const principal=authority.getStore();if(!principal||principal.userId!==actor.actorId)return false;
 return (await tx.query(`SELECT 1 FROM nexus_operators o JOIN "session" s ON s."userId"=o.user_id JOIN "user" u ON u.id=o.user_id
 WHERE o.user_id=$1 AND s.id=$2 AND s."expiresAt">clock_timestamp() AND u."emailVerified" FOR SHARE OF o,s,u`,[principal.userId,principal.sessionId])).rowCount===1;
}
export class AdministrationError extends Error {readonly status:number;readonly code:string;constructor(status:number,code:string){super(code);this.status=status;this.code=code;}}
const fail=(code:string,status=400):never=>{throw new AdministrationError(status,code);};
export async function publicKeys(value:unknown){
 if(!value||typeof value!=='object'||Array.isArray(value))return fail('invalid_public_keys');
 const obj=value as Record<string,unknown>;if(Object.keys(obj).join(',')!=='keys'||!Array.isArray(obj.keys)||obj.keys.length<1||obj.keys.length>2)return fail('invalid_public_keys');
 const kids=new Set();for(const key of obj.keys){if(!key||typeof key!=='object'||Array.isArray(key))return fail('invalid_public_keys');
 const k=key as Record<string,unknown>;if(Object.keys(k).some(x=>!['kty','crv','x','y','kid','alg','use'].includes(x))||k.kty!=='EC'||k.crv!=='P-256'||k.alg!=='ES256'||k.use!=='sig'||typeof k.kid!=='string'||!/^[-a-zA-Z0-9_]{1,80}$/.test(k.kid)||kids.has(k.kid))return fail('invalid_public_keys');kids.add(k.kid);try{
  for(const coordinate of [k.x,k.y]){
   if(typeof coordinate!=='string'||!/^[-_A-Za-z0-9]{43}$/.test(coordinate)||Buffer.from(coordinate,'base64url').toString('base64url')!==coordinate)return fail('invalid_public_keys');
  }
  await importJWK(k,'ES256');
 }catch{return fail('invalid_public_keys');}}
 return obj as {keys:Record<string,unknown>[]};
}
export interface AdminInput {action:'resource'|'provision'|'disable'|'enable'|'keys'|'revoke_token'|'invalidate'|'retire'|'register_operation'|'set_operation_grant';requestId:string;reason:string;environment:string;applicationId?:string;clientId?:string;assertion?:string;jwks?:unknown;operations?:string[];grantEnabled?:boolean;scopes?:string[];origin?:string;callback?:string;name?:string;tokenId?:string;kind?:'session'|'user'|'sender_key'|'signing_key';key?:string}
export async function parseAdminInput(raw:unknown):Promise<AdminInput>{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return fail('invalid_body');const r=raw as Record<string,unknown>;
 const common=['action','requestId','reason','environment'];const fields:Record<string,string[]>={resource:[],provision:['applicationId','jwks','operations'],disable:['clientId'],enable:['clientId'],keys:['clientId','jwks','assertion'],revoke_token:['tokenId'],invalidate:['kind','key']};
 if(typeof r.action!=='string'||!Object.hasOwn(fields,r.action)||Object.keys(r).some(k=>![...common,...fields[r.action as string]].includes(k))||r.environment!=='development'||typeof r.requestId!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(r.requestId)||typeof r.reason!=='string'||!r.reason.trim()||r.reason.length>512)return fail('invalid_body');
 for(const f of fields[r.action])if(!(f in r))return fail('invalid_body');
 if(r.applicationId!==undefined&&(typeof r.applicationId!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(r.applicationId)))return fail('invalid_application');
 for(const k of ['clientId','tokenId','key'])if(r[k]!==undefined&&(typeof r[k]!=='string'||!(r[k] as string).trim()||(r[k] as string).length>2048))return fail('invalid_target');
 if(r.kind!==undefined&&!['session','user','sender_key','signing_key'].includes(String(r.kind)))return fail('invalid_kind');
 if(r.action==='keys'){if(typeof r.assertion!=='string'||r.assertion.length>4096)return fail('invalid_assertion');try{const c=decodeJwt(r.assertion);if(c.sub!==r.clientId||c.iss!==r.clientId)return fail('invalid_assertion');}catch{return fail('invalid_assertion');}}
 if(r.jwks!==undefined)await publicKeys(r.jwks);
 if(r.operations!==undefined&&(!Array.isArray(r.operations)||r.operations.length!==1||r.operations[0]!=='sandcastle:tenant.access'))return fail('invalid_operations');
 return r as unknown as AdminInput;
}
function verifyClient(c:Record<string,unknown>,jwks:unknown,disabled:boolean,audience:string,callback:string,strict=false,allowedScopes:readonly string[]=nexusScopes){
 const same=isDeepStrictEqual;
 const scopes=typeof c.scope==='string'?c.scope.split(' ').filter(Boolean).sort():[];
 if(c.disabled!==disabled||c.token_endpoint_auth_method!=='private_key_jwt'||c.require_pkce!==true||c.dpop_bound_access_tokens!==true||c.skip_consent!==false||c.subject_type!=='public'||
 !same(c.redirect_uris,[callback])||!same(c.grant_types,['authorization_code'])||!same(c.response_types,['code'])||!same(c.resources,[audience])||!same(scopes,[...allowedScopes].sort())||
 (jwks!==undefined&&!same(c.jwks,jwks))||
 (strict&&(c.application_type!=='web'||c.jwks_uri!=null||c.client_secret!=null)))return fail('client_readback_failed',503);
}
export function hasResourceProfile(resource: Record<string,unknown>|null, audience: string) {
 return resource?.identifier===audience&&resource.accessTokenTtl===300&&resource.signingAlgorithm==='EdDSA'&&
  resource.disabled===false&&resource.dpopBoundAccessTokensRequired===true&&Array.isArray(resource.allowedScopes)&&
  isDeepStrictEqual([...resource.allowedScopes].sort(),[...nexusScopes].sort());
}
export interface ProviderAdministration {rotateKeys(assertion:string,jwks:unknown):Promise<{client_id:string}>;createResource(body:Record<string,unknown>):Promise<unknown>;getResource():Promise<Record<string,unknown>|null>;createDisabledClient(body:Record<string,unknown>,verify:(record:Record<string,unknown>)=>void):Promise<{client_id:string}>;updateClient(clientId:string,update:Record<string,unknown>):Promise<unknown>;getClient(clientId:string):Promise<Record<string,unknown>>}
type Principal = {userId: string; sessionId: string};

export function createCredentialAdministration(pool:Pool,policy:CredentialPolicy,provider:ProviderAdministration){
 return {async execute(input:AdminInput,principal:Principal){
  if(policy.environment!=='development'||input.environment!==policy.environment)return fail('wrong_environment');
  return executeAdministration(pool,policy,provider,await parseAdminInput(input),principal);
 }};
}

export function createIgConsumerAdministration(pool: Pool, policy: CredentialPolicy, provider: ProviderAdministration, approval: IgConsumerApproval) {
 return {async execute(raw: unknown, principal: Principal) {
  if (approval.issuer !== policy.issuer || approval.resource !== policy.audience || approval.environment !== policy.environment) return fail('wrong_environment');
  if (principal.userId !== approval.actorId) return fail('forbidden', 403);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fail('invalid_body');
  const request = raw as Record<string, unknown>;
  if (Object.keys(request).some(key => !['requestId', 'reason'].includes(key)) ||
      typeof request.reason !== 'string' || !request.reason.trim() || request.reason.length > 512) return fail('invalid_body');
  if (request.requestId !== approval.requestId) return fail('approval_required', 403);
  const jwks = await publicKeys(approval.jwks);
  const input: AdminInput = {
   action: approval.action, requestId: approval.requestId, reason: request.reason, environment: policy.environment,
   applicationId: approval.applicationId, clientId: approval.clientId, jwks,
   operations: approval.action === 'provision' ? [igTenantAccessOperation] : undefined,
  };
  return executeAdministration(pool, policy, provider, input, principal, approval.callback);
 }};
}

export const consumerOperationPattern = /^[a-z][a-z0-9_.:-]{1,119}$/;
const uuidPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const consumerAdminActions = {
 provision: ['applicationId','name','origin','callback','jwks','scopes','operations'],
 register_operation: ['applicationId','operation'],
 set_operation_grant: ['clientId','operation','enabled'],
 enable: ['clientId'], disable: ['clientId'], retire: ['clientId'],
 keys: ['clientId','jwks','assertion'], resource: [],
} as const;

export async function publicKeyDetails(value:unknown) {
 const jwks=await publicKeys(value);
 return {jwks, keyThumbprints:await Promise.all(jwks.keys.map(async key=>({
  kid:String(key.kid), thumbprint:await calculateJwkThumbprint(key),
 })))};
}

export async function parseGenericAdminInput(raw:unknown,environments:readonly string[]):Promise<AdminInput> {
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return fail('invalid_body');
 const input=raw as Record<string,unknown>;
 if(typeof input.action!=='string'||!Object.hasOwn(consumerAdminActions,input.action))return fail('invalid_body');
 const action=input.action as keyof typeof consumerAdminActions;
 const fields=consumerAdminActions[action] as readonly string[];
 const common=['action','environment','requestId','reason','confirmed'];
 if(Object.keys(input).some(key=>![...common,...fields].includes(key))||fields.some(key=>!Object.hasOwn(input,key))||
   typeof input.environment!=='string'||!environments.includes(input.environment)||input.confirmed!==true||
   typeof input.requestId!=='string'||!uuidPattern.test(input.requestId)||input.requestId[14]!=='4'||!/[89ab]/i.test(input.requestId[19])||
   typeof input.reason!=='string'||!input.reason.trim()||input.reason.length>512)return fail('invalid_body');
 const result:AdminInput={action,environment:input.environment,requestId:input.requestId,reason:input.reason.trim()};
 if(fields.includes('applicationId')){
  if(typeof input.applicationId!=='string'||!uuidPattern.test(input.applicationId))return fail('invalid_application');
  result.applicationId=input.applicationId.toLowerCase();
 }
 if(fields.includes('clientId')){
  if(typeof input.clientId!=='string'||!input.clientId.trim()||input.clientId.length>255)return fail('invalid_target');
  result.clientId=input.clientId;
 }
 if(action==='provision'){
  if(typeof input.name!=='string'||!input.name.trim()||input.name.length>120)return fail('invalid_client_name');
  if(typeof input.origin!=='string'||typeof input.callback!=='string'||input.origin.length>2048||input.callback.length>2048)return fail('invalid_callback');
  let callback:URL,origin:URL;
  try{callback=new URL(input.callback);origin=new URL(input.origin);}catch{return fail('invalid_callback');}
  if(origin.protocol!=='https:'||origin.origin!==input.origin||callback.protocol!=='https:'||
     callback.href!==input.callback||input.callback.includes('#')||callback.username||callback.password)return fail('invalid_callback');
  if(!Array.isArray(input.scopes)||!input.scopes.length||input.scopes.some(scope=>!nexusScopes.includes(scope))||
     new Set(input.scopes).size!==input.scopes.length)return fail('invalid_scopes');
  if(!Array.isArray(input.operations)||input.operations.length>50||
     input.operations.some(operation=>typeof operation!=='string'||!consumerOperationPattern.test(operation))||
     new Set(input.operations).size!==input.operations.length||
     (input.operations.length>0&&!input.scopes.includes('nexus:access:evaluate')))return fail('invalid_operations');
  Object.assign(result,{name:input.name.trim(),origin:input.origin,callback:input.callback,
   scopes:[...input.scopes].sort(),operations:[...input.operations].sort()});
 }
 if(action==='register_operation'||action==='set_operation_grant'){
  if(typeof input.operation!=='string'||!consumerOperationPattern.test(input.operation))return fail('invalid_operations');
  result.operations=[input.operation];
  if(action==='set_operation_grant'){
   if(typeof input.enabled!=='boolean')return fail('invalid_body');
   result.grantEnabled=input.enabled;
  }
 }
 if(action==='keys'){
  if(typeof input.assertion!=='string'||input.assertion.length>4096)return fail('invalid_assertion');
  try{const decoded=decodeJwt(input.assertion);if(decoded.sub!==result.clientId||decoded.iss!==result.clientId)return fail('invalid_assertion');}
  catch{return fail('invalid_assertion');}
  result.assertion=input.assertion;
 }
 if(fields.includes('jwks')){
  const value=input.jwks;
  const wrapped=value&&typeof value==='object'&&Object.keys(value).length===1&&Object.hasOwn(value,'jwks');
  const keys=await publicKeys(wrapped?(value as {jwks:unknown}).jwks:value);
  result.jwks={keys:keys.keys.map(key=>Object.fromEntries(Object.entries(key).sort(([a],[b])=>a.localeCompare(b))))};
 }
 return result;
}

export async function genericConsumerSchemaReady(tx:Pool|PoolClient) {
 return (await tx.query(`SELECT to_regclass('nexus_consumer_application_operations') IS NOT NULL
  AND EXISTS (SELECT 1 FROM pg_attribute
    WHERE attrelid=to_regclass('nexus_application_oauth_clients') AND attname='consumer_origin' AND NOT attisdropped)
  AS ready`)).rows[0]?.ready===true;
}

export function createGenericConsumerAdministration(pool:Pool,policy:CredentialPolicy,provider:ProviderAdministration,environments:readonly string[]){
 return {async execute(raw:unknown,principal:Principal){
  const input=await parseGenericAdminInput(raw,environments);
  return executeAdministration(pool,{...policy,environment:input.environment},provider,input,principal,undefined,true);
 }};
}

async function executeAdministration(pool: Pool, policy: CredentialPolicy, provider: ProviderAdministration, input: AdminInput, principal: Principal, igCallback?: string, generic=false) {
 let callback = input.callback ?? igCallback ?? (generic ? '' : sandcastleCallback);
 let scopes = input.scopes ?? nexusScopes;
 const appKey = generic ? null : igCallback ? 'ig' : 'sandcastle';
 const clientName = input.name ?? (igCallback ? `IG ${policy.environment} Nexus` : 'Sandcastle Development Nexus');
 const ig=Boolean(igCallback);
 return authority.run({...principal,action:input.action,audience:policy.audience,ig,generic},async()=>{
 const tx=await pool.connect();let reserved=false;let clientId=input.clientId;
 let enableAttempted=false;
 let knownApplicationId=input.applicationId;
 const lockKey='credential-admin:'+policy.issuer;
 const hash=createHash('sha256').update(JSON.stringify(igCallback || generic ? {input, callback, issuer:policy.issuer, audience:policy.audience} : input)).digest('hex');
 const readClient=async(id:string):Promise<Record<string,unknown>>=>{
  const client=await provider.getClient(id);
  const resources=(await tx.query('SELECT "resourceId" FROM "oauthClientResource" WHERE "clientId"=$1 ORDER BY "resourceId"',[id])).rows.map(r=>r.resourceId);
  if(generic){
   const native=(await tx.query('SELECT "clientSecret" IS NULL AS no_secret FROM "oauthClient" WHERE "clientId"=$1',[id])).rows[0];
   if(native?.no_secret!==true && input.action!=='disable' && input.action!=='retire')return fail('client_readback_failed',503);
  }
  return {...client,resources};
 };
 const check=async()=>{if(!await authorizeCredentialAdministration(tx,{actorId:principal.userId}))return fail('forbidden',403);};
 const checkApplication=async()=>{
  const app=await tx.query("SELECT id FROM nexus_applications WHERE id=$1 AND ($2::text IS NULL OR app_key=$2) AND status='active' FOR SHARE",[knownApplicationId,appKey]);
  if(app.rowCount!==1)return fail('invalid_application');
 };
 const checkIgGrant=async()=>{
  const grant=await tx.query(`SELECT operation, enabled FROM nexus_consumer_operations
    WHERE issuer=$1 AND client_id=$2 AND audience=$3 AND environment=$4 FOR SHARE`,[policy.issuer,clientId,policy.audience,policy.environment]);
  if(grant.rowCount!==1 || !isDeepStrictEqual(grant.rows[0],{operation:igTenantAccessOperation,enabled:true}))return fail('invalid_operation_grant',409);
 };
 const checkOperationCatalog=async(operations:string[])=>{
  if(!operations.length)return;
  const registered=await tx.query(`SELECT operation FROM nexus_consumer_application_operations
   WHERE application_id=$1 AND environment=$2 AND operation=ANY($3::text[]) FOR SHARE`,
   [knownApplicationId,policy.environment,operations]);
  if(registered.rowCount!==operations.length)return fail('invalid_operation_grant',409);
 };
 let expectedKeyThumbprints:unknown;
 let effectiveOperations:string[]|undefined;
 const grantedOperations=async()=> (await tx.query(`SELECT operation FROM nexus_consumer_operations
  WHERE issuer=$1 AND client_id=$2 AND audience=$3 AND environment=$4 AND enabled ORDER BY operation FOR SHARE`,
  [policy.issuer,clientId,policy.audience,policy.environment])).rows.map(row=>row.operation as string);
 const checkBinding=async()=>{
  const link=await tx.query(`SELECT b.enabled, b.scopes, b.application_id, o.redirect_uris, to_jsonb(o)->>'consumer_origin' AS origin FROM identity_credential_bindings b
   JOIN nexus_application_oauth_clients o ON o.oauth_client_id=b.client_id
     AND o.application_id=b.application_id AND o.environment=b.environment
   JOIN nexus_applications a ON a.id=b.application_id AND ($5::text IS NULL OR a.app_key=$5)
   WHERE b.issuer=$1 AND b.client_id=$2 AND b.audience=$3 AND b.environment=$4
     AND ${purposeReadExpression}='nexus_consumer' AND ($6::uuid IS NULL OR a.id=$6)
   FOR SHARE OF b,o,a`,[policy.issuer,clientId,policy.audience,policy.environment,appKey,igCallback?input.applicationId:null]);
  if(link.rowCount!==1)return fail('unknown_binding',404);
  if(generic){
   const binding=link.rows[0];
   knownApplicationId=binding.application_id;
   scopes=binding.scopes;
   if(input.action==='enable'||input.action==='keys'){
    if(!binding.enabled)return fail('client_retired',409);
    if(!Array.isArray(binding.redirect_uris)||binding.redirect_uris.length!==1||typeof binding.redirect_uris[0]!=='string')return fail('invalid_binding',409);
    callback=binding.redirect_uris[0];
   }
   if(input.action==='set_operation_grant'&&input.grantEnabled){
    if(!binding.enabled)return fail('client_retired',409);
    if(!scopes.includes('nexus:access:evaluate'))return fail('operation_scope_required',409);
    await checkApplication();
    await checkOperationCatalog(input.operations!);
   }
   if(input.action==='enable'){
    if(!scopes.length||scopes.some(scope=>!nexusScopes.includes(scope)))return fail('invalid_binding',409);
    await checkApplication();
    const grants=await grantedOperations();
    if(binding.origin)await checkOperationCatalog(grants);
    const registration=(await tx.query(`SELECT result FROM identity_credential_administration
     WHERE issuer=$1 AND environment=$2 AND action='provision' AND state='complete'
       AND result->>'applicationId'=$3 AND result->>'clientId'=$4`,
     [policy.issuer,policy.environment,knownApplicationId,clientId])).rows[0]?.result;
    const auditedGrants=(await tx.query(`SELECT result->'effectiveOperations' AS operations FROM identity_credential_administration
     WHERE issuer=$1 AND environment=$2 AND state='complete' AND action='register_operation'
       AND result->>'intent'='set_operation_grant' AND result->>'clientId'=$3
     ORDER BY created_at DESC LIMIT 1`,[policy.issuer,policy.environment,clientId])).rows[0]?.operations;
    if(!registration || !isDeepStrictEqual([...(auditedGrants??registration.operations??[])].sort(),grants) ||
       !isDeepStrictEqual([...(registration.scopes??[])].sort(),[...scopes].sort()) ||
       (binding.origin && (registration.origin!==binding.origin || registration.callback!==callback)))return fail('registration_review_required',409);
    if(binding.origin){
     const lastKeys=(await tx.query(`SELECT result->'keyThumbprints' AS thumbprints FROM identity_credential_administration
      WHERE issuer=$1 AND environment=$2 AND result->>'clientId'=$3 AND state='complete' AND action IN ('provision','keys')
      ORDER BY created_at DESC LIMIT 1`,[policy.issuer,policy.environment,clientId])).rows[0];
     expectedKeyThumbprints=lastKeys?.thumbprints;
     if(!Array.isArray(expectedKeyThumbprints)||!expectedKeyThumbprints.length)return fail('registration_review_required',409);
    }
   }
  }
  if(igCallback&&input.action==='enable'){
   if(!link.rows[0].enabled || !isDeepStrictEqual([...link.rows[0].scopes].sort(),[...nexusScopes].sort()))return fail('invalid_binding',409);
   await checkApplication();
   await checkIgGrant();
   const registration=await tx.query(`SELECT 1 FROM identity_credential_administration
     WHERE issuer=$1 AND environment=$2 AND action='provision' AND state='complete'
       AND result->>'profile'='ig' AND result->>'applicationId'=$3 AND result->>'clientId'=$4
       AND result->'operations'=$5::jsonb`,[policy.issuer,policy.environment,input.applicationId,clientId,JSON.stringify([igTenantAccessOperation])]);
   if(registration.rowCount!==1)return fail('registration_review_required',409);
  }
 };
 const audit=async(state:string,result:Record<string,unknown>={})=>{const saved=await tx.query('UPDATE identity_credential_administration SET state=$2,result=result||$3::jsonb WHERE request_id=$1 RETURNING result',[input.requestId,state,JSON.stringify(result)]);if(saved.rowCount!==1)return fail('audit_unavailable',503);return saved.rows[0].result;};
 const epoch=async(enabled:boolean)=>{await tx.query(`INSERT INTO identity_credential_epochs(issuer,kind,subject_key,generation,enabled) VALUES($1,'client',$2,2,$3) ON CONFLICT(issuer,kind,subject_key) DO UPDATE SET generation=identity_credential_epochs.generation+1,enabled=EXCLUDED.enabled`,[policy.issuer,clientId,enabled]);};
 try{
 if((input.action==='provision'||igCallback) && !await purposeSchemaReady(tx))return fail('client_purpose_migration_required',503);
 if(!igCallback&&!generic&&!(await tx.query("SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS acquired",[lockKey])).rows[0].acquired)return fail('administration_busy',409);
 await tx.query('BEGIN');await check();
 // The IG reservation serializes across instances, including through transaction poolers.
 if((igCallback||generic)&&!(await tx.query("SELECT pg_try_advisory_xact_lock(hashtextextended($1,0)) AS acquired",[lockKey])).rows[0].acquired)return fail('administration_busy',409);
 if(igCallback&&input.action==='resource')await checkApplication();
 if(generic&&(!await genericConsumerSchemaReady(tx)||!await purposeSchemaReady(tx)))return fail('consumer_journal_migration_required',503);
 if(igCallback&&policy.environment!=='development'){
  const schema=await tx.query(`SELECT 1 FROM pg_constraint WHERE conrelid='identity_credential_administration'::regclass
    AND conname='identity_credential_administration_consumer_environment_check' AND contype='c' AND convalidated`);
  if(schema.rowCount!==1)return fail('consumer_journal_migration_required',503);
 }
 const old=(await tx.query('SELECT actor_id,payload_digest,state,result FROM identity_credential_administration WHERE request_id=$1',[input.requestId])).rows[0];
 if(old){if(old.actor_id!==principal.userId||old.payload_digest!==hash)return fail('idempotency_conflict',409);if(old.state!=='complete')return fail('incomplete_operation_review_required',409);await tx.query('COMMIT');return old.result;}
 if((igCallback||generic)&&(await tx.query("SELECT 1 FROM identity_credential_administration WHERE issuer=$1 AND state='started' LIMIT 1",[policy.issuer])).rowCount)return fail('incomplete_operation_review_required',409);
 if(generic){
  if(input.action==='provision'||input.action==='register_operation')await checkApplication();
  if(input.action==='provision'){
   await checkOperationCatalog(input.operations??[]);
   const previous=await tx.query(`SELECT 1 FROM identity_credential_administration
    WHERE issuer=$1 AND environment=$2 AND action='provision' AND state<>'complete' AND result->>'applicationId'=$3`,
    [policy.issuer,policy.environment,knownApplicationId]);
   if(previous.rowCount)return fail('incomplete_operation_review_required',409);
   const existing=await tx.query(`SELECT 1 FROM nexus_application_oauth_clients
    WHERE application_id=$1 AND environment=$2 AND purpose='nexus_consumer'`,[knownApplicationId,policy.environment]);
   if(existing.rowCount)return fail('already_provisioned',409);
   if(!hasResourceProfile(await provider.getResource(),policy.audience))return fail('resource_not_ready',409);
  }else if(clientId)await checkBinding();
 }
 await tx.query('INSERT INTO identity_credential_administration(request_id,actor_id,action,payload_digest,reason,issuer,environment,result) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[input.requestId,principal.userId,input.action==='set_operation_grant'?'register_operation':input.action,hash,input.reason,policy.issuer,policy.environment,JSON.stringify({...(input.action==='set_operation_grant'?{intent:input.action}:{}),...(generic?{profile:'generic'}:igCallback?{profile:'ig'}:{}),applicationId:knownApplicationId??null,clientId:clientId??null,tokenId:input.tokenId??null,kind:input.kind??null,key:input.key??null})]);await tx.query('COMMIT');reserved=true;
 if(input.action==='resource'){
 const found=await provider.getResource();if(found)return fail('resource_already_exists',409);
 await provider.createResource({identifier:policy.audience,name:igCallback||generic?'Nexus Consumer v1':'Nexus Development',accessTokenTtl:300,signingAlgorithm:'EdDSA',allowedScopes:nexusScopes,dpopBoundAccessTokensRequired:true});
 if(!hasResourceProfile(await provider.getResource(),policy.audience))return fail('resource_readback_failed',503);
 }else if(input.action!=='register_operation'&&input.action!=='set_operation_grant'){
 if(input.action==='provision'){
 await tx.query('BEGIN');await check();await checkApplication();
 if((await tx.query("SELECT 1 FROM identity_credential_administration WHERE issuer=$1 AND environment=$4 AND request_id<>$2 AND action='provision' AND state<>'complete' AND result->>'applicationId'=$3",[policy.issuer,input.requestId,input.applicationId,policy.environment])).rowCount)return fail('incomplete_operation_review_required',409);
 if((await tx.query("SELECT 1 FROM nexus_application_oauth_clients WHERE application_id=$1 AND environment=$2 AND purpose='nexus_consumer'",[input.applicationId,policy.environment])).rowCount)return fail('already_provisioned',409);await tx.query('COMMIT');
 if(!hasResourceProfile(await provider.getResource(),policy.audience))return fail('resource_not_ready',409);
 await tx.query('BEGIN');await check();await tx.query('COMMIT');
 const client=await provider.createDisabledClient({client_name:clientName,metadata:{administration_request_id:input.requestId,environment:policy.environment},application_type:'web',redirect_uris:[callback],token_endpoint_auth_method:'private_key_jwt',jwks:input.jwks,grant_types:['authorization_code'],response_types:['code'],scope:scopes.join(' '),resources:[policy.audience],require_pkce:true,dpop_bound_access_tokens:true,subject_type:'public',skip_consent:false},actual=>verifyClient(actual,input.jwks,true,policy.audience,callback,ig||generic,scopes));clientId=client.client_id;
 // The native transaction has committed disabled; local grants never activate it.
 const actual=await readClient(clientId);verifyClient(actual,input.jwks,true,policy.audience,callback,ig||generic,scopes);
 }else if(clientId){
 // Commit monotonic deny before any provider-side mutation. Failures stay denied.
 await tx.query('BEGIN');await check();await checkBinding();
 if((ig||generic)&&input.action==='enable'){
  if(!hasResourceProfile(await provider.getResource(),policy.audience))return fail('resource_not_ready',409);
  const before=await readClient(clientId);
  if(generic){
   const {keyThumbprints}=await publicKeyDetails(before.jwks);
   if(expectedKeyThumbprints&&!isDeepStrictEqual(expectedKeyThumbprints,keyThumbprints))return fail('registration_review_required',409);
  }
  verifyClient(before,input.jwks,true,policy.audience,callback,ig||generic,scopes);
 }
 await tx.query('UPDATE identity_credential_authorities SET revision=revision+1 WHERE issuer=$1',[policy.issuer]);await epoch(false);await tx.query('COMMIT');
 if(input.action==='keys'){const rotated=await provider.rotateKeys(input.assertion!,input.jwks);if(rotated.client_id!==clientId)return fail('rotation_target_mismatch',503);await provider.updateClient(clientId,{disabled:true});}
 else {
  enableAttempted=(ig||generic)&&input.action==='enable';
  await provider.updateClient(clientId,{disabled:input.action!=='enable'});
 }
 const actual=await readClient(clientId);if(actual.client_id!==clientId)return fail('client_readback_failed',503);
 if(generic&&(input.action==='disable'||input.action==='retire')){
  if(actual.disabled!==true)return fail('client_readback_failed',503);
 }else verifyClient(actual,input.action==='keys'||(ig&&input.action==='enable')?input.jwks:undefined,input.action!=='enable',policy.audience,callback,ig||generic,scopes);
 }
 }
 await tx.query('BEGIN');await check();
 await tx.query('INSERT INTO identity_credential_authorities(issuer) VALUES($1) ON CONFLICT DO NOTHING',[policy.issuer]);
 await tx.query('UPDATE identity_credential_authorities SET revision=revision+1 WHERE issuer=$1',[policy.issuer]);
 if(input.action==='register_operation'){
  await checkApplication();
  await tx.query(`INSERT INTO nexus_consumer_application_operations(application_id,environment,operation)
   VALUES($1,$2,$3) ON CONFLICT DO NOTHING`,[knownApplicationId,policy.environment,input.operations?.[0]]);
 }else if(input.action==='set_operation_grant'){
  await checkBinding();
  const args=[policy.issuer,clientId,policy.audience,policy.environment,input.operations?.[0]];
  if(input.grantEnabled){
   await tx.query(`INSERT INTO nexus_consumer_operations(issuer,client_id,audience,environment,operation,enabled)
    VALUES($1,$2,$3,$4,$5,true) ON CONFLICT(issuer,client_id,audience,environment,operation) DO UPDATE SET enabled=true`,args);
  }else{
   const disabled=await tx.query(`UPDATE nexus_consumer_operations SET enabled=false
    WHERE issuer=$1 AND client_id=$2 AND audience=$3 AND environment=$4 AND operation=$5`,args);
   if(disabled.rowCount!==1)return fail('unknown_operation_grant',404);
  }
  effectiveOperations=await grantedOperations();
 }else if(input.action==='provision'){
 if(igCallback||generic)await checkApplication();
 if(generic)await checkOperationCatalog(input.operations??[]);
 await epoch(false);
 if(generic)await tx.query(`INSERT INTO nexus_application_oauth_clients
  (application_id,environment,oauth_client_id,redirect_uris,created_by,purpose,consumer_origin)
  VALUES($1,$2,$3,$4,$5,'nexus_consumer',$6)`,[knownApplicationId,policy.environment,clientId,JSON.stringify([callback]),principal.userId,input.origin]);
 else await tx.query(`INSERT INTO nexus_application_oauth_clients(application_id,environment,oauth_client_id,redirect_uris,created_by,purpose) VALUES($1,$2,$3,$4,$5,'nexus_consumer')`,[input.applicationId,policy.environment,clientId,JSON.stringify([callback]),principal.userId]);
 await tx.query(`INSERT INTO identity_credential_bindings(issuer,client_id,audience,environment,application_id,scopes,enabled) VALUES($1,$2,$3,$4,$5,$6,true)`,[policy.issuer,clientId,policy.audience,policy.environment,input.applicationId,scopes]);
 for(const operation of input.operations??[])await tx.query('INSERT INTO nexus_consumer_operations(issuer,client_id,audience,environment,operation,enabled) VALUES($1,$2,$3,$4,$5,true)',[policy.issuer,clientId,policy.audience,policy.environment,operation]);
 }else if(input.action==='enable'){
 if(igCallback||generic)await checkBinding();
 await epoch(true);
 }
 else if(input.action==='retire'){
  await tx.query(`UPDATE identity_credential_bindings SET enabled=false
   WHERE issuer=$1 AND client_id=$2 AND audience=$3 AND environment=$4`,[policy.issuer,clientId,policy.audience,policy.environment]);
 }
 else if(input.action==='revoke_token'){const changed=await tx.query('UPDATE identity_access_issuances SET revoked_at=COALESCE(revoked_at,clock_timestamp()) WHERE issuer=$1 AND token_id=$2 RETURNING token_id',[policy.issuer,input.tokenId]);if(changed.rowCount!==1)return fail('unknown_token',404);}
 else if(input.action==='invalidate'){await tx.query(`INSERT INTO identity_credential_epochs(issuer,kind,subject_key,generation,enabled) VALUES($1,$2,$3,2,false) ON CONFLICT(issuer,kind,subject_key) DO UPDATE SET generation=identity_credential_epochs.generation+1,enabled=false`,[policy.issuer,input.kind,input.key]);}
 const keys=(input.jwks as Awaited<ReturnType<typeof publicKeys>>|undefined)?.keys;
 const keyThumbprints=(igCallback||generic)&&keys?await Promise.all(keys.map(async key=>({kid:key.kid,thumbprint:await calculateJwkThumbprint(key)}))):undefined;
 const result={action:input.action,clientId:clientId??null,disabled:input.action!=='enable',...(keys?{keyIds:keys.map(k=>k.kid)}:{}),...(keyThumbprints?{keyThumbprints}:{}),...(input.operations?{operations:input.operations,scopes,audience:policy.audience}:{}),...(generic&&input.action==='provision'?{origin:input.origin,callback}:{}),...(generic?{environment:policy.environment}:{}),...(effectiveOperations?{effectiveOperations,grantEnabled:input.grantEnabled}:{})};const recorded=await audit('complete',result);await tx.query('COMMIT');return recorded;
 }catch(e){await tx.query('ROLLBACK').catch(()=>{});if(reserved){if(clientId&&(['provision','keys'].includes(input.action)||enableAttempted))await provider.updateClient(clientId,{disabled:true}).catch(()=>{});await tx.query("UPDATE identity_credential_administration SET state='failed',result=result||$2::jsonb WHERE request_id=$1 AND state='started'",[input.requestId,JSON.stringify({clientId:clientId??null})]).catch(()=>{});}throw e;
 }finally{if(!igCallback&&!generic)await tx.query('SELECT pg_advisory_unlock(hashtextextended($1,0))',[lockKey]).catch(()=>{});tx.release();}
 });
}
