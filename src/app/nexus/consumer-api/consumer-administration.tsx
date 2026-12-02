"use client";
import {useCallback,useEffect,useRef,useState} from 'react';
import type {FormEvent} from 'react';
import {ConsumerMaintenance} from './consumer-maintenance';

import type {readConsumerInventory} from '@/lib/identity/consumer-inventory';

type Administration={schemaReady:boolean;resourceReady:boolean;resource:{identifier:string}|null;
 applications:{id:string;app_key:string;name:string;status:string}[];
 clients:{application_id:string;environment:string;oauth_client_id:string;disabled:boolean|null;binding_present:boolean;provider_present:boolean;authentication_method:string|null;redirect_uris:string[]|null;pkce:boolean|null;dpop:boolean|null;skip_consent:boolean|null;epoch_enabled:boolean|null;scopes:string[]|null;public_key_ids:string[]}[];
 journal:{request_id:string;action:string;state:string;reason:string;created_at:string;application_id:string|null;client_id:string|null}[];
 orphans:{client_id:string;disabled:boolean;request_id:string}[];
 operations:{client_id:string;operation:string;enabled:boolean}[];
 profile:{environment:string;audience:string;callback:string;scopes:string[];operations:string[]}};
const availabilityLabels = {
 available: 'Credential administration available for the configured environment.',
 administration_unavailable: 'Credential administration records are unavailable.',
 configuration_required: 'Credential administration requires valid environment and resource configuration.',
 environment_restricted: 'Credential administration is unavailable for this deployment.',
 gate_disabled: 'Credential administration is disabled by configuration.',
 identity_disabled: 'Credential administration requires the Identity credential integration.',
};
type InventoryResponse = {
 inventory: Awaited<ReturnType<typeof readConsumerInventory>>;
 configuration: {environment:string;resource:string}|null;
 availability: keyof typeof availabilityLabels;
 administration: Administration|null;
};
const requestStorage='is.nexus-consumer.provision.v1';
export function ConsumerAdministration(){
 const [result,setResult]=useState<InventoryResponse|null>(null),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [applicationId,setApplicationId]=useState(''),[jwks,setJwks]=useState(''),[reason,setReason]=useState('');
 const [busy,setBusy]=useState(false),[retained,setRetained]=useState('');
 const inFlight=useRef(false);
 const load=useCallback(async()=>{
  try{
   const response=await fetch('/api/nexus/registry/applications/oauth/consumer',{cache:'no-store'});
   const data=await response.json();
   if(!response.ok)throw new Error(data.error??'Cannot read consumer administration');
   setResult(data);
  }catch(error){
   setResult(null);
   throw error;
  }
 },[]);
 useEffect(()=>{void load().catch(e=>setError(e instanceof Error?e.message:'Cannot load administration'));
  try{setRetained(sessionStorage.getItem(requestStorage)??'');}catch{setError('Browser request storage is unavailable. Provisioning is blocked.');setRetained('unavailable');}
 },[load]);
 const data = result?.administration;
 const selected=data?.applications.find(a=>a.id===applicationId);
 const duplicate=data?.clients.some(c=>c.application_id===applicationId&&c.environment===data.profile.environment);
 const unresolved=data?.journal.some(j=>j.state!=='complete'&&(j.action==='resource'||j.application_id===applicationId))||!!data?.orphans.length;
 const blocked=!data?.schemaReady||!data.resourceReady||selected?.app_key!=='sandcastle'||selected.status!=='active'||duplicate||unresolved||!!retained;
 async function provision(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(blocked||inFlight.current||!data)return;
  setError('');setNotice('');inFlight.current=true;setBusy(true);
  try{
   const publicJwks=JSON.parse(jwks),requestId=crypto.randomUUID();
   // Retain only the operation ID, never credentials. Unknown responses require reconciliation.
   sessionStorage.setItem(requestStorage,requestId);setRetained(requestId);
   const response=await fetch('/api/nexus/registry/applications/oauth/consumer',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'provision',environment:data.profile.environment,requestId,reason,applicationId,jwks:publicJwks,operations:data.profile.operations})});
   const result=await response.json();
   if(!response.ok)throw new Error(`${result.error??'Request failed'}. Request ${requestId}: reconcile the journal before another submission.`);
   if(result.disabled!==true||!result.clientId)throw new Error(`Unexpected result for ${requestId}. Stop and reconcile.`);
   setNotice(`Nexus Consumer API client ${result.clientId} recorded disabled. Request ${requestId}. Activation requires separate approval.`);
   await load();
  }catch(e){setError(e instanceof Error?e.message:'Provisioning response unavailable. Reconcile before retrying.');}
  finally{inFlight.current=false;setBusy(false);}
 }
 return <section className="identity-box" aria-labelledby="consumer-clients-heading">
  <h2 id="consumer-clients-heading">Consumer clients</h2>
  <button type="button" className="button secondary" disabled={busy} onClick={()=>{setError('');void load().catch(e=>setError(e instanceof Error?e.message:'Refresh failed'));}}>Refresh client inventory</button>
  {error&&<p role="alert" className="error">{error}</p>}{notice&&<p role="status">{notice}</p>}
  {result ? <>
   <p role="status">{availabilityLabels[result.availability]}</p>
   {result.configuration && <p>Configured environment: {result.configuration.environment} · Nexus resource: <code>{result.configuration.resource}</code></p>}
   <p>{result.inventory.schemaReady ? 'Purpose-specific registration schema is available.' : 'Purpose-specific registration schema is incomplete.'}</p>
   {result.inventory.truncated && <p>Showing the first 200 registrations.</p>}
   {!result.inventory.clients.length ? <p>No Consumer registrations returned.</p> :
    <div className="consumer-inventory-scroll" role="region" aria-labelledby="consumer-inventory-caption" tabIndex={0}>
    <table className="consumer-inventory">
     <caption id="consumer-inventory-caption">Registered Consumer clients</caption>
     <thead><tr><th scope="col">Application</th><th scope="col">Environment</th><th scope="col">Client identifier</th><th scope="col">Client status</th><th scope="col">Nexus resource</th><th scope="col">Registration</th><th scope="col">Administration</th></tr></thead>
     <tbody>{result.inventory.clients.map(client => <tr key={client.client_id}>
      <th scope="row">{client.application}</th><td>{client.environment}</td>
      <td><code>{client.client_id}</code></td><td>{client.status}</td>
      <td>{client.resources.length ? client.resources.join(', ') : 'No verified resource link'}</td>
      <td>{client.registration_ready ? 'Registration linked' : 'Review required'}</td>
      <td>{result.availability === 'available' && result.configuration?.environment === client.environment
        && client.registration_ready && client.resources.includes(result.configuration.resource) ? 'Available' : 'Unavailable'}</td>
     </tr>)}</tbody>
    </table></div>}
   <p className="muted">Public JWKS documents and key thumbprints are unavailable through this inventory. Client details list public key IDs when available.</p>
   {!data&&<p className="muted">Detailed OAuth configuration, lifecycle actions and journal entries are unavailable for this deployment.</p>}
   <p className="muted">IG lifecycle actions use the existing server-approved workflow. Its approval status is unavailable here.</p>
  </> : !error && <p>Loading Consumer inventory…</p>}
  {data && <>
   {!data.schemaReady&&<p role="status">Read-only: candidate migration 0012 requires separate approval and application. Existing OIDC clients remain available.</p>}
   {!data.resourceReady&&<p role="status">The approved Nexus resource is missing or its policy differs. Stop for resource-administrator review; this form does not register or change resources.</p>}
   <form onSubmit={provision} className="admin-form">
    <h3>Provision a disabled Nexus Consumer API client</h3>
    <label htmlFor="consumer-app">Application</label>
    <select id="consumer-app" required value={applicationId} disabled={busy} onChange={e=>setApplicationId(e.target.value)}>
     <option value="">Select application</option>{data.applications.map(a=><option key={a.id} value={a.id} disabled={a.app_key!=='sandcastle'}>{a.name} ({a.app_key}) · {a.status}</option>)}
    </select><p>The reviewed profile currently supports Sandcastle Development only.</p>
    <label htmlFor="consumer-env">Environment</label><input id="consumer-env" readOnly value={data.profile.environment}/>
    <label htmlFor="consumer-resource">Approved Nexus resource</label><select id="consumer-resource" value={data.profile.audience} disabled><option>{data.profile.audience}</option></select>
    <label htmlFor="consumer-callback">Exact HTTPS callback</label><input id="consumer-callback" readOnly value={data.profile.callback}/>
    <p>Authorization Code + PKCE S256 · private_key_jwt · ES256 assertions ≤60 seconds · DPoP required · explicit consent · first committed client state disabled.</p>
    <h4>Approved human scopes</h4><ul>{data.profile.scopes.map(s=><li key={s}><code>{s}</code></li>)}</ul>
    <label htmlFor="consumer-operation">Restricted application operation</label><input id="consumer-operation" readOnly value={data.profile.operations.join(', ')}/>
    <label htmlFor="consumer-jwks">Public ES256 JWKS</label><textarea id="consumer-jwks" required rows={8} value={jwks} disabled={busy} onChange={e=>setJwks(e.target.value)}/>
    <p>Paste the existing approved public JWKS only. No private key, secret, replacement key or remote key URL.</p>
    <label htmlFor="consumer-reason">Reason</label><input id="consumer-reason" required maxLength={512} value={reason} disabled={busy} onChange={e=>setReason(e.target.value)}/>
    {selected?.status==='disabled'&&<p role="status">Application is disabled. Separate approval is required before restoring application eligibility.</p>}
    {duplicate&&<p role="status">A consumer registration already occupies this application/environment. Read back and reconcile it; do not create another.</p>}
    {unresolved&&<p role="alert">Incomplete provisioning or an orphan client requires operator reconciliation. No automatic retry or repair.</p>}
    {retained&&<p role="status">Retained submission: <code>{retained}</code>. Check its journal and authoritative records before any further write.</p>}
    <button type="submit" className="button" disabled={busy||blocked}>{busy?'Provisioning disabled consumer client…':'Provision disabled Nexus Consumer API client'}</button>
   </form>
   <h3>Consumer registrations and operation grants</h3>
   {!data.clients.length?<p>No Nexus Consumer API client is registered.</p>:<ul>{data.clients.map(c=><li key={c.oauth_client_id}><strong>{data.applications.find(a=>a.id===c.application_id)?.name??c.application_id}</strong> · <code>{c.oauth_client_id}</code> · {c.environment} · {c.provider_present?(c.disabled===null?'status unknown':c.disabled?'disabled':'enabled'):'provider record missing'} · {c.authentication_method} · {c.binding_present?'binding recorded':'binding missing'}
    <p>Client generation: {c.epoch_enabled===false?'disabled':c.epoch_enabled===true?'enabled':'missing'}</p>
    {c.provider_present && <>
     <p>PKCE: {c.pkce===null?'unknown':c.pkce?'required':'absent'} · DPoP: {c.dpop===null?'unknown':c.dpop?'required':'absent'} · consent: {c.skip_consent===null?'unknown':c.skip_consent?'skipped':'explicit'}</p>
     <p>Registered callbacks: {c.redirect_uris?.length ? c.redirect_uris.join(', ') : 'Unavailable'}</p>
     <p>Scopes: {c.scopes?.join(' ')||'none'}<br/>Public key IDs: {c.public_key_ids.join(', ')||'none'}</p>
    </>}
    <ul>{data.operations.filter(o=>o.client_id===c.oauth_client_id).map(o=><li key={o.operation}>{o.operation}: {o.enabled?'configured':'disabled'}</li>)}</ul></li>)}</ul>}
   <h3>Administration journal and reconciliation</h3><p>Up to 50 actions, incomplete actions first. Provisioning and operation grants are audited together. Started or failed actions require review; status refresh performs no writes.</p>
   {!data.journal.length?<p>No administration actions recorded.</p>:<ul>{data.journal.map(j=><li key={j.request_id}><code>{j.request_id}</code> · {j.action} · <strong>{j.state}</strong> · {j.created_at} · {j.reason}{j.client_id&&<> · client <code>{j.client_id}</code></>}</li>)}</ul>}
   {!!data.orphans.length&&<><h4>Unlinked provider clients requiring reconciliation</h4><ul>{data.orphans.map(o=><li key={o.client_id}><code>{o.client_id}</code> · {o.disabled?'disabled':'enabled: stop'} · request <code>{o.request_id}</code></li>)}</ul></>}
   <p>Activation, revocation and key maintenance remain separately approved administration operations; provisioning never enables a client.</p>
   <ConsumerMaintenance clientIds={data.clients.map(c=>c.oauth_client_id)} resourceExists={!!data.resource} onRecorded={load}/>
  </>}
 </section>;
}
