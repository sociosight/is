import {test} from 'node:test';
import assert from 'node:assert/strict';
import {canonicalConsumerRequest} from '../src/lib/nexus-consumer/public-request.ts';
import {createConsumerHandler} from '../src/lib/nexus-consumer/http.ts';
import {CredentialError} from '../src/lib/identity/access-credentials.ts';

const publicOrigin='https://5480-deb13.lan.com:5180',bind='https://0.0.0.0:5180';
const path='/api/nexus/v1/me/tenants?limit=100',bff='https://5480-deb13.lan.com:5182';
function fixture(){
  const calls=[];
  const deps={enabled:()=>true,ready:()=>true,publicOrigin,transportOrigin:bind,
    trustedMutationOrigin:async req=>req.headers.get('origin')===bff,
    service:{execute:async req=>{calls.push(req);throw new CredentialError('invalid_token');}}};
  return {calls,deps,handler:createConsumerHandler(deps,'tenants')};
}
const request=(headers={},origin=bind)=>new Request(origin+path,{headers:{host:new URL(publicOrigin).host,...headers}});
test('canonical HTTPS without browser Origin reaches Identity with external URL and GET method',async()=>{
  for(const origin of [bind,publicOrigin]){
    const f=fixture(),res=await f.handler(request({},origin));
    assert.equal(res.status,401);assert.equal((await res.json()).error,'invalid_token');
    assert.equal(f.calls.length,1);assert.equal(f.calls[0].url,publicOrigin+path);
    assert.equal(f.calls[0].method,'GET');assert.equal(f.calls[0].headers.has('origin'),false);
  }
});
test('malformed, conflicting, spoofed and downgraded authorities never reach credentials',async t=>{
  for(const headers of [{host:'evil.test'},{host:''},{host:'5480-deb13.lan.com:5180, evil.test'},
    {'x-forwarded-host':'evil.test'},{'x-forwarded-host':'5480-deb13.lan.com:5180, evil.test'},
    {'x-forwarded-proto':'http'},{'x-forwarded-proto':'https,http'}, {'x-forwarded-port':'443'},
    {host:'evil.test','x-forwarded-host':new URL(publicOrigin).host}]){
    await t.test(JSON.stringify(headers),async()=>{const f=fixture(),res=await f.handler(request(headers));
      assert.equal(res.status,401);assert.equal((await res.json()).error,'invalid_dpop_proof');assert.equal(f.calls.length,0);});
  }
  for(const origin of ['http://0.0.0.0:5180','http://5480-deb13.lan.com:5180','https://127.0.0.1:5180','https://evil.test']){
    const f=fixture();assert.equal((await f.handler(request({},origin))).status,401);assert.equal(f.calls.length,0);
  }
});
test('matching forwarding metadata is redundant; browser Origin remains independently checked',async()=>{
  const f=fixture();await f.handler(request({'x-forwarded-host':new URL(publicOrigin).host,'x-forwarded-proto':'https','x-forwarded-port':'5180',origin:bff}));
  assert.equal(f.calls.length,1);assert.equal(f.calls[0].url,publicOrigin+path);
  for(const origin of ['null','https://evil.test',publicOrigin,bff+'/']){
    const bad=fixture();assert.equal((await bad.handler(request({origin}))).status,403);assert.equal(bad.calls.length,0);
  }
});
test('bind alias is opt-in, cookies denied and POST still requires approved Origin',async()=>{
  const f=fixture();assert.equal((await createConsumerHandler({...f.deps,transportOrigin:undefined},'tenants')(request())).status,401);
  assert.equal((await f.handler(request({cookie:'synthetic=1'}))).status,401);assert.equal(f.calls.length,0);
  for(const origin of [undefined,'null','https://evil.test']){
    const headers={host:new URL(publicOrigin).host,'content-type':'application/json',...(origin?{origin}:{})};
    const res=await createConsumerHandler(f.deps,'decision')(new Request(bind+'/api/nexus/v1/access-decisions',{method:'POST',headers,body:'{}'}));
    assert.equal(res.status,403);assert.equal(f.calls.length,0);
  }
});

test('Vercel-style representations identify the exact transport check without logging host values',async()=>{
  const canonical='https://public.example.test';
  const target='/api/nexus/v1/me/tenants';
  // The confirmed ingress representation has no X-Forwarded-Port.
  const headers={host:'public.example.test','x-forwarded-host':'public.example.test','x-forwarded-proto':'https'};
  const cases=[
    {origin:'http://localhost:3000',reason:'transport_url_scheme',scheme:'http',authority:'unrecognized'},
    {origin:'https://localhost:3000',reason:'transport_url_authority',scheme:'https',authority:'unrecognized'},
    {origin:canonical,override:{'x-forwarded-port':'3000'},reason:'transport_forwarded_port',field:'forwardedPort'},
    {origin:canonical,override:{host:'alias.example.test'},reason:'transport_host',field:'host'},
    {origin:canonical,override:{'x-forwarded-host':'public.example.test, alias.example.test'},reason:'transport_forwarded_host',field:'forwardedHost'},
    {origin:canonical,override:{'x-forwarded-proto':'https,http'},reason:'transport_forwarded_proto',field:'forwardedProto'},
    {origin:canonical,override:{host:'alias.example.test',forwarded:'proto=https;host=public.example.test'},reason:'transport_host',field:'host'},
    {origin:'https://alias.example.test',override:{forwarded:'proto=https;host=public.example.test'},reason:'transport_url_authority',authority:'unrecognized'},
    {origin:canonical,path:target+'#opaque',reason:'transport_url_fragment'},
  ];
  for(const item of cases){
    const f=fixture(),events=[];
    const handle=createConsumerHandler({...f.deps,publicOrigin:canonical,transportOrigin:undefined,observe:event=>events.push(event)},'tenants');
    const res=await handle(new Request(item.origin+(item.path??target),{headers:{...headers,...item.override}}));
    const body=await res.json();
    assert.equal(res.status,401);
    assert.deepEqual(body,{error:'invalid_dpop_proof',requestId:events[0].requestId});
    assert.equal(res.headers.has('www-authenticate'),false);
    assert.equal(events[0].reason,item.reason);
    assert.equal(events[0].transport.scheme,item.scheme??'https');
    assert.equal(events[0].transport.authority,item.authority??'public');
    assert.equal(events[0].transport.forwardedPresent,Boolean(item.override?.forwarded));
    if(item.field)assert.equal(events[0].transport[item.field],'different');
    assert.doesNotMatch(JSON.stringify(events),/example\.test|localhost|opaque|3000/);
    assert.equal(f.calls.length,0);
  }

  for(const forwarded of [undefined,'proto=https;host=public.example.test','proto=http;host=alias.example.test, host=other.example.test']){
    const f=fixture(),events=[];
    const handle=createConsumerHandler({...f.deps,publicOrigin:canonical,transportOrigin:undefined,observe:event=>events.push(event)},'tenants');
    const input=new Request(canonical+target,{headers:{...headers,...(forwarded?{forwarded}:{})}});
    const res=await handle(input);
    assert.equal((await res.json()).error,'invalid_token');
    assert.equal(f.calls.length,1);
    assert.equal(f.calls[0].url,canonical+target);
    assert.equal(f.calls[0].headers.has('forwarded'),false);
    assert.equal(input.headers.get('forwarded'),forwarded??null);
    assert.equal(events[0].transport,undefined);
  }
});

test('invalid configured origins emit distinct dependency diagnostics',async()=>{
  for(const [publicOrigin,transportOrigin,reason] of [
    ['http://public.example.test',undefined,'transport_public_configuration'],
    ['https://public.example.test','https://localhost:3000/path','transport_listener_configuration'],
  ]){
    const f=fixture(),events=[];
    const handle=createConsumerHandler({...f.deps,publicOrigin,transportOrigin,observe:event=>events.push(event)},'tenants');
    const res=await handle(new Request('https://public.example.test/api/nexus/v1/me/tenants',{headers:{host:'public.example.test'}}));
    assert.equal(res.status,503);
    assert.equal((await res.json()).error,'dependency_unavailable');
    assert.equal(events[0].reason,reason);
    assert.equal(f.calls.length,0);
  }
});


test('an adapter-supplied URL containing userinfo is rejected before credentials',()=>{
  const input=new Request('https://public.example.test/api/nexus/v1/me/tenants',{headers:{host:'public.example.test'}});
  // Native Request construction rejects userinfo. Exercise the additional guard
  // with a synthetic transport adapter representation.
  Object.defineProperty(input,'url',{value:'https://opaque:opaque@public.example.test/api/nexus/v1/me/tenants'});
  assert.throws(()=>canonicalConsumerRequest(input,'https://public.example.test'),error=>
    error.code==='invalid_dpop_proof'&&error.diagnostic==='transport_url_userinfo'&&
      !JSON.stringify(error.transport).includes('opaque'));
});
