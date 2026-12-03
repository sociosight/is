import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createConsumerHandler } from '../src/lib/nexus-consumer/http.ts';
import { CredentialError } from '../src/lib/identity/access-credentials.ts';
import { LifecycleError } from '../src/lib/identity/credential-registry.ts';
import { ConsumerError } from '../src/lib/nexus-consumer/service.ts';
import { DpopNonceRequired } from '../src/lib/identity/dpop-nonce.ts';
import { observeAuthSchemaCheck } from '../src/lib/identity/schema-diagnostics.ts';

const issuer='https://is.example.test';
const tenantId=randomUUID(),applicationId=randomUUID();
function fixture(op, options={}) {
  const events=[];
  const headers={host:'is.example.test',authorization:'DPoP sensitive-fixture',dpop:'sensitive-proof',origin:'https://consumer.example.test'};
  const request=op==='membership'?
    new Request(`${issuer}/api/nexus/v1/tenants/${tenantId}/membership`,{headers}) :
    new Request(`${issuer}/api/nexus/v1/access-decisions`,{method:'POST',headers:{...headers,'content-type':'application/json'},
      body:JSON.stringify({tenantId,applicationId,operation:'synthetic.tenant.access'})});
  const handler=createConsumerHandler({enabled:()=>true,ready:()=>true,publicOrigin:issuer,trustedMutationOrigin:async()=>true,
    observe:event=>events.push(event),...options},op);
  return {events,run:()=>handler(request,{tenantId})};
}

test('authorization diagnostics correlate outcomes and preserve sanitized responses',async()=>{
  for(const [options,status,reason,external] of [
    [{enabled:()=>false},404,'api_disabled','resource_not_available'],
    [{service:{execute:()=>{throw new CredentialError('invalid_token');}}},401,'invalid_token','invalid_token'],
    [{service:{execute:()=>{throw new CredentialError('invalid_token',{diagnostic:'consumer_environment_mismatch'});}}},401,'consumer_environment_mismatch','invalid_token'],
    [{service:{execute:()=>{throw new CredentialError('invalid_token',{diagnostic:'inactive_application'});}}},401,'inactive_application','invalid_token'],
    [{service:{execute:()=>{throw new CredentialError('invalid_dpop_proof');}}},401,'invalid_dpop_proof','invalid_dpop_proof'],
    [{service:{execute:()=>{throw new DpopNonceRequired('sensitive-nonce');}}},401,'dpop_nonce_required','use_dpop_nonce'],
    [{service:{execute:()=>{throw new ConsumerError(403,'invalid_request','origin_rejected');}}},403,'origin_rejected','invalid_request'],
    [{service:{execute:()=>{throw new LifecycleError('identity_unavailable',Object.assign(new Error('sensitive-detail'),{code:'42P01'}));}}},503,'database_schema_failure','dependency_unavailable'],
  ]) {
    const {run,events}=fixture('membership',options);
    const response=await run();
    const body=await response.json();
    assert.equal(response.status,status);
    assert.equal(body.error,external);
    assert.equal(events.length,1);
    assert.equal(events[0].requestId,response.headers.get('x-request-id'));
    assert.equal(events[0].requestId,body.requestId);
    assert.equal(events[0].status,status);
    assert.equal(events[0].reason,reason);
    assert.ok(events[0].durationMs>=0);
    assert.doesNotMatch(JSON.stringify(events),/sensitive|consumer\.example/);
  }
});

test('policy denials keep internal reasons out of membership and decision responses',async()=>{
  for(const reason of ['inactive_tenant','missing_membership','inactive_membership','missing_entitlement','missing_operation_grant']){
    const decisionId=randomUUID();
    for(const op of ['membership','decision']){
      const value=op==='membership'?{unavailable:true}:{allowed:false,code:'access_denied',decisionId};
      const {run,events}=fixture(op,{service:{execute:async(_request,_op,_input,_id,observeDenial)=>{observeDenial(reason);return value;}}});
      const response=await run();
      assert.equal(response.status,op==='membership'?404:200);
      assert.doesNotMatch(await response.text(),new RegExp(reason));
      assert.equal(events[0].reason,reason);
      assert.equal(events[0].outcome,'denied');
      assert.equal(events[0].decisionId,op==='decision'?decisionId:undefined);
    }
  }
});

test('schema check observation only logs credential-safe connection information',async t=>{
  const error=t.mock.method(console,'error',()=>{});
  observeAuthSchemaCheck(Promise.resolve({checkSchema:async()=>{throw Object.assign(new Error('private driver detail'),{code:'EAI_AGAIN'});}}));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(error.mock.callCount(),1);
  const event=JSON.parse(error.mock.calls[0].arguments[0]);
  assert.equal(event.event,'identity_schema_check_failed');
  assert.equal(event.reason,'database_connection_failure');
  assert.equal(event.databaseCode,'EAI_AGAIN');
  assert.doesNotMatch(JSON.stringify(event),/private/);
});
