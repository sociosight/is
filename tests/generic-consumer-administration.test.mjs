import assert from 'node:assert/strict';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { calculateJwkThumbprint } from 'jose';
import { parseGenericAdminInput, publicKeyDetails } from '../src/lib/identity/administration.ts';
import { createCredentialMutationHandler } from '../src/lib/identity/administration-http.ts';
import { consumerRegistryEnvironments } from '../src/lib/identity/consumer-policy.ts';

const keyPair=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const key={...keyPair.publicKey.export({format:'jwk'}),kid:'synthetic',alg:'ES256',use:'sig'};
const jwks={keys:[key]};
const origin='https://staging.consumer.example.test';
const request={action:'provision',environment:'staging',applicationId:randomUUID(),requestId:randomUUID(),
  name:'Synthetic staging Consumer',origin,callback:origin+'/oauth/callback',jwks,scopes:['nexus:access:evaluate'],
  operations:['synthetic.tenant.access'],reason:'Synthetic registration',confirmed:true};
const environments=consumerRegistryEnvironments('production','production');

test('Production administration permits registry environments and validates a fixed OAuth profile',async()=>{
  assert.deepEqual(environments,['development','staging','production']);
  assert.deepEqual(consumerRegistryEnvironments('staging','preview'),['staging']);
  assert.deepEqual(consumerRegistryEnvironments('development','production'),environments);
  for(const environment of environments)assert.equal((await parseGenericAdminInput({...request,environment},environments)).environment,environment);
  const parsed=await parseGenericAdminInput({...request,jwks:{jwks}},environments);
  assert.deepEqual(parsed.jwks,jwks);
  assert.deepEqual(await publicKeyDetails(parsed.jwks),{jwks,keyThumbprints:[{kid:key.kid,thumbprint:await calculateJwkThumbprint(key)}]});
  for(const change of [
    {environment:'preview'}, {confirmed:false}, {reason:' '}, {skipConsent:true}, {actorId:'forged'},
    {origin:origin+'/'}, {callback:'http://staging.consumer.example.test/oauth/callback'},
    {callback:origin+'/oauth/callback#fragment'}, {callback:'https://user@staging.consumer.example.test/callback'},
    {scopes:['openid']}, {operations:['*']}, {jwks:{keys:[key,key]}}, {jwks:{keys:[{...key,crv:'P-384'}]}},
    {jwks:{keys:[{...key,x:'invalid'}]}}, {jwks:{keys:[{...key,alg:'RS256'}]}},
    {jwks:{keys:[{...key,d:keyPair.privateKey.export({format:'jwk'}).d}]}},
    {jwks:{keys:[key],privateKey:'synthetic'}},
  ]) await assert.rejects(parseGenericAdminInput({...request,...change},environments));
});

test('Production admin mutations still require a session and exact canonical IS Origin',async()=>{
  let calls=0;
  const signedIn={user:{id:'synthetic-operator'},session:{id:'synthetic-session'}};
  const handler=createCredentialMutationHandler({enabled:()=>true,policy:()=>({audience:'https://is.example.test/api/nexus/v1'}),
    session:async headers=>headers.has('cookie')?signedIn:null,
    execute:async input=>{calls++;return {environment:(await parseGenericAdminInput(input,environments)).environment};},
  });
  const send=(origin,cookie)=>handler(new Request('https://is.example.test/consumer',{method:'POST',
    headers:{'Content-Type':'application/json',Origin:origin,...(cookie?{cookie:'synthetic=1'}:{})},body:JSON.stringify(request)}));
  assert.equal((await send('https://is.example.test',false)).status,403);
  assert.equal((await send('https://is.example.test.other.test',true)).status,403);
  assert.equal(calls,0);
  const result=await send('https://is.example.test',true);
  assert.equal(result.status,200);
  assert.deepEqual(await result.json(),{environment:'staging'});
});


test('client grant mutation has an explicit target, boolean state and audited confirmation',async()=>{
  const command={action:'set_operation_grant',environment:'staging',clientId:'synthetic-client',operation:'synthetic.tenant.access',
    requestId:randomUUID(),reason:'Synthetic grant review',confirmed:true,enabled:false};
  const parsed=await parseGenericAdminInput(command,environments);
  assert.equal(parsed.grantEnabled,false);
  assert.equal(parsed.clientId,command.clientId);
  assert.deepEqual(parsed.operations,[command.operation]);
  for(const change of [{enabled:'false'},{operation:'*'},{confirmed:false},{actorId:'forged'},{applicationId:randomUUID()}]){
    await assert.rejects(parseGenericAdminInput({...command,...change},environments));
  }
});
