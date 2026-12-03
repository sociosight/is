'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { readConsumerInventory } from '@/lib/identity/consumer-inventory';
import { actionLabels, AuditConfirmation, ConsumerMaintenance, CredentialInvalidation } from './consumer-maintenance';
import type { Action, SubmitAction } from './consumer-maintenance';

type JournalEntry = {request_id:string;action:Action;state:string;created_at:string;environment:string;reason:string;client_id:string|null};
type Client = {
  client_id:string; application:string; application_status:string; application_id:string; name:string|null; environment:string; origin:string|null;
  callbacks:string[]|null; scopes:string[]|null; operation_grants:{operation:string;enabled:boolean}[]; can_manage:boolean; inSync:boolean;
  disabled:boolean|null; binding_enabled:boolean|null; effective_state:'enabled'|'disabled'|'retired'|'review_required';
  keys:{jwks:{keys:object[]};keyThumbprints:{kid:string;thumbprint:string}[]}|null; last_action:JournalEntry|null;
};
type Administration = {
  resourceReady:boolean;resourcePresent:boolean;
  applications:{id:string;name:string;app_key:string;status:string}[];
  clients:Client[]; journal:JournalEntry[]; truncated:boolean;
  registeredOperations:{application_id:string;environment:string;operation:string}[];
  reconciliations:{request_id:string;action:Action;environment:string;state:string;orphan_client_id:string|null}[];
  profile:{issuer:string;audience:string;scopes:string[];algorithm:string;curve:string;pkce:string;legacyEnvironment:string};
};
type Status = {
  configured:boolean;runtimeEnabled:boolean;administrationEnabled:boolean;authorized:boolean;identityConfigured:boolean;
  identityOperational:boolean;membershipsConfigured:boolean;membershipsOperational:boolean;liveAuthorizationVerified:boolean;
};
const availabilityLabels = {
  available:'Credential administration is available.',
  configuration_required:'Set the Consumer environment and canonical HTTPS Nexus resource on this IS deployment.',
  gate_disabled:'Credential administration is disabled. Enable NEXUS_OAUTH_ADMIN_ENABLED for this deployment.',
  identity_disabled:'Enable IDENTITY_NEXUS_CREDENTIALS_ENABLED to administer Consumer credentials.',
  schema_required:'The generic administration schema is pending. Reconcile and apply the approved IS database migrations.',
  identity_schema_required:'The OAuth credential schema is incomplete. Verify the Better Auth and IS migration ledgers.',
};
type ResponseData = {
  administration:Administration|null; inventory:Awaited<ReturnType<typeof readConsumerInventory>>|null;
  registrationEnvironments:string[]; status:Status; availability:keyof typeof availabilityLabels;legacyMaintenance:boolean;
};
const endpoint='/api/nexus/registry/applications/oauth/consumer';
const receiptKey='is.nexus-consumer.administration.v1';
const previousReceiptKey='is.nexus-consumer.provision.v1';
const knownErrors:Record<string,string>={
  forbidden:'A current, verified Nexus operator session is required.',
  invalid_origin:'Open this page on the canonical IS HTTPS origin.',
  invalid_public_keys:'Provide one or two valid ES256 P-256 public keys with distinct key IDs. Remove all private fields.',
  invalid_callback:'Enter a canonical HTTPS origin and an exact HTTPS callback URI.',
  invalid_scopes:'Select at least one supported Consumer scope.',
  invalid_operations:'Select registered operations and include the access evaluation scope when granting them.',
  operation_scope_required:'This client needs the access evaluation scope before it can receive operation grants.',
  unknown_operation_grant:'Refresh the inventory. The operation is no longer granted to this client.',
  invalid_operation_grant:'The operation must be registered for this application and environment.',
  invalid_application:'Select an active registry application.',
  invalid_body:'Complete the required fields and confirmation.',
  invalid_assertion:'Generate a fresh one-use rotation assertion for this client.',
  already_provisioned:'This application and environment already have a Consumer client.',
  registration_review_required:'Reconcile the client’s registration, exact grants and audit receipt before enabling it.',
  resource_not_ready:'Prepare or reconcile the configured Nexus OAuth resource first.',
  administration_busy:'Another credential administration action is in progress. Check the journal before retrying.',
  incomplete_operation_review_required:'Review the outstanding journal entry and its native client before making another change.',
};
function errorText(code:string) { return knownErrors[code]??`Credential administration returned ${code}.`; }

function RuntimeStatus({status}: {status:Status}) {
  return <section className="identity-box" aria-labelledby="consumer-runtime-status">
    <h2 id="consumer-runtime-status">Runtime status</h2>
    <ul>
      <li>Consumer API configured · {status.configured?'Yes':'No'}</li>
      <li>Consumer API runtime flag · {status.runtimeEnabled?'Enabled':'Disabled'}</li>
      <li>Credential administration flag · {status.administrationEnabled?'Enabled':'Disabled'}</li>
      <li>Current administrator · {status.authorized?'Authorized Nexus operator':'Unauthorized'}</li>
      <li>OAuth credential integration · {status.identityOperational?'Resource and schema checks passed':status.identityConfigured?'Resource or schema checks pending':'Disabled'}</li>
      <li>Tenant membership integration · {status.membershipsOperational?'Schema check passed':status.membershipsConfigured?'Schema check pending':'Disabled'}</li>
      <li>Independent live authorization · {status.liveAuthorizationVerified?'Verified':'No verification recorded'}</li>
    </ul>
  </section>;
}

function ApplicationOptions({applications, environments}: {applications:Administration['applications'];environments:string[]}) {
  return <>
    <label>Application <select name="applicationId" required defaultValue="">
      <option value="">Select an application</option>
      {applications.map(app=><option key={app.id} value={app.id} disabled={app.status!=='active'}>{app.name} ({app.app_key})</option>)}
    </select></label>
    <label>Consumer environment <select name="environment" required defaultValue="">
      <option value="">Select an environment</option>
      {environments.map(environment=><option key={environment}>{environment}</option>)}
    </select></label>
  </>;
}

function RegistrationForm({data, environments, disabled, submit, close}: {
  data:Administration; environments:string[]; disabled:boolean; submit:SubmitAction; close:()=>void;
}) {
  const [applicationId,setApplicationId]=useState('');
  const [environment,setEnvironment]=useState('');
  const [allowsDecisions,setAllowsDecisions]=useState(false);
  const operations=data.registeredOperations.filter(operation=>operation.application_id===applicationId&&operation.environment===environment);
  const duplicate=data.clients.some(client=>client.application_id===applicationId&&client.environment===environment);
  function handleSubmit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form=event.currentTarget;
    const values=new FormData(form);
    submit('provision',{applicationId,environment,name:values.get('name'),origin:values.get('origin'),callback:values.get('callback'),
      scopes:values.getAll('scopes'),operations:values.getAll('operations'),jwks:values.get('jwks')},form);
  }
  return <form className="admin-form" onSubmit={handleSubmit} onChange={event=>{
    if(event.target instanceof HTMLSelectElement&&event.target.name==='applicationId')setApplicationId(event.target.value);
    if(event.target instanceof HTMLSelectElement&&event.target.name==='environment')setEnvironment(event.target.value);
  }}>
    <h3>Add Client</h3>
    <ApplicationOptions applications={data.applications} environments={environments} />
    <label>Client name <input name="name" required maxLength={120} /></label>
    <label>Exact HTTPS application origin <input name="origin" type="url" required placeholder="https://app.example.com" /></label>
    <label>Exact OAuth callback URI <input name="callback" type="url" required placeholder="https://app.example.com/oauth/callback" /></label>
    <label>Issuer <input readOnly value={data.profile.issuer} /></label>
    <label>Nexus resource <input readOnly value={data.profile.audience} /></label>
    <p>Authorization Code with PKCE {data.profile.pkce}, private_key_jwt, DPoP and explicit consent.</p>
    <label>Public JWKS <textarea name="jwks" rows={6} required spellCheck={false} autoComplete="off" /></label>
    <p>Generate the {data.profile.algorithm} ({data.profile.curve}) key in the Consumer application and keep its private key there. Paste only the public JWKS. IS calculates each thumbprint.</p>
    <fieldset><legend>Allowed Consumer scopes</legend>{data.profile.scopes.map(scope=><label className="consumer-check" key={scope}>
      <input name="scopes" type="checkbox" value={scope} onChange={scope==='nexus:access:evaluate'?event=>setAllowsDecisions(event.target.checked):undefined} /> {scope}
    </label>)}</fieldset>
    <fieldset key={`${applicationId}/${environment}`} disabled={!allowsDecisions}><legend>Allowed application operations</legend>
      {operations.length?operations.map(({operation})=><label className="consumer-check" key={operation}>
        <input name="operations" type="checkbox" value={operation} /> {operation}
      </label>):<p>{applicationId&&environment?'No operations are registered for this application and environment.':'Select an application and environment to see its operations.'}</p>}
      {!allowsDecisions&&<p>Select the access evaluation scope to grant operations.</p>}
    </fieldset>
    {duplicate&&<p role="status">This application and environment already have a Consumer registration.</p>}
    {!data.resourceReady&&<p role="status">Prepare or reconcile the Nexus resource before registering a client.</p>}
    <AuditConfirmation label="Confirm this registration will start disabled" />
    <div className="button-row consumer-actions">
      <button type="submit" className="button" disabled={disabled||duplicate||!data.resourceReady}>Register disabled client</button>
      <button type="button" className="button secondary" onClick={close}>Cancel</button>
    </div>
  </form>;
}

function OperationGrants({client, catalog, effective, writable, busy, submit}: {
  client:Client; catalog:Administration['registeredOperations']; effective:boolean; writable:boolean; busy:boolean; submit:SubmitAction;
}) {
  const [editing,setEditing]=useState<string|null>(null);
  const registered=catalog.filter(row=>row.application_id===client.application_id&&row.environment===client.environment);
  const operations=[...new Set([...registered.map(row=>row.operation),...client.operation_grants.map(grant=>grant.operation)])].sort();
  if(!operations.length)return <p>No registered operations or client grants for this application and environment.</p>;
  return <section aria-label="Client operation grants">
    <h3>Client operation grants</h3>
    <ul>{operations.map(operation=>{
      const grant=client.operation_grants.find(row=>row.operation===operation);
      const enabled=grant?.enabled===true;
      const canEnable=registered.some(row=>row.operation===operation)&&client.binding_enabled===true&&
        client.application_status==='active'&&client.scopes?.includes('nexus:access:evaluate');
      return <li key={operation}>
        <p><code>{operation}</code> · {grant?(enabled?'Granted, enabled':'Granted, disabled'):'No client grant'} · {enabled&&effective?'Effective':'Ineffective'}</p>
        {writable&&(enabled||canEnable)&&<button type="button" className="button secondary" disabled={busy}
          onClick={()=>setEditing(editing===operation?null:operation)}>{enabled?'Disable grant':grant?'Enable grant':'Grant operation'}</button>}
        {writable&&editing===operation&&(enabled||canEnable)&&<form className="admin-form" onSubmit={event=>{
          event.preventDefault();
          submit('set_operation_grant',{clientId:client.client_id,environment:client.environment,operation,enabled:!enabled},event.currentTarget);
          setEditing(null);
        }}>
          <AuditConfirmation label={`Confirm ${enabled?'disable':'enable'} for ${operation}`} />
          <button type="submit" className="button" disabled={busy}>Save grant</button>
        </form>}
      </li>;
    })}</ul>
  </section>;
}

export function ConsumerAdministration() {
  const [result,setResult]=useState<ResponseData|null>(null);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [receipt,setReceipt]=useState('');
  const [canRetryReceipt,setCanRetryReceipt]=useState(false);
  const [busy,setBusy]=useState(false);
  const [showAdd,setShowAdd]=useState(false);
  const [createdClient,setCreatedClient]=useState<string|null>(null);
  const [maintenance,setMaintenance]=useState<{action:'enable'|'disable'|'retire'|'keys'|'resource';client?:Client}|null>(null);
  const inFlight=useRef(false);
  const load=useCallback(async (requestId?:string)=>{
    const query=requestId?`?requestId=${encodeURIComponent(requestId)}`:'';
    const response=await fetch(endpoint+query,{cache:'no-store'});
    const data=await response.json();
    if(!response.ok)throw new Error(errorText(data.error));
    return data as ResponseData;
  },[]);
  const refresh=useCallback(async()=>setResult(await load()),[load]);
  useEffect(()=>{
    void refresh().catch(error=>setError(error.message));
    try{setReceipt(sessionStorage.getItem(receiptKey)??sessionStorage.getItem(previousReceiptKey)??'');}
    catch{setError('Browser request storage is unavailable.');}
  },[refresh]);
  function clearReceipt() {
    sessionStorage.removeItem(receiptKey);
    sessionStorage.removeItem(previousReceiptKey);
    setReceipt('');
    setCanRetryReceipt(false);
  }
  async function checkReceipt() {
    setError('');
    try{
      const record=(await load(receipt)).administration?.journal[0];
      await refresh();
      if(record){
        setNotice(`Request ${receipt} · ${record.state}${record.client_id?` · client ${record.client_id}`:''}.`);
        if(record.state==='complete'||record.state==='failed')clearReceipt();
      }else {
        setCanRetryReceipt(true);
        setNotice(`Request ${receipt} has no visible journal entry. The next submission will reuse its request ID.`);
      }
    }catch(error){setError(error instanceof Error?error.message:'Journal lookup failed.');}
  }
  const submit:SubmitAction=async (action,fields,form)=>{
    if(inFlight.current||(receipt&&!canRetryReceipt))return;
    const values=new FormData(form);
    if(typeof fields.jwks==='string'){
      try{fields.jwks=JSON.parse(fields.jwks);}catch{setError('Enter a valid public JWKS JSON document.');return;}
    }
    const requestId=receipt||crypto.randomUUID();
    setCanRetryReceipt(false);
    inFlight.current=true;
    setBusy(true);
    setError('');
    setNotice('');
    try{
      sessionStorage.setItem(receiptKey,requestId);
      setReceipt(requestId);
      const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
        action,requestId,reason:values.get('reason'),
        ...(!['invalidate','revoke_token'].includes(action)?{confirmed:values.get('confirmed')==='on'}:{}),...fields,
      })});
      const data=await response.json();
      if(!response.ok){
        if(response.status<500&&data.error!=='incomplete_operation_review_required')clearReceipt();
        throw new Error(errorText(data.error));
      }
      if(action==='provision'&&(data.disabled!==true||!data.clientId))throw new Error('The registration receipt could not be verified.');
      await refresh();
      clearReceipt();
      form.reset();
      if(action==='provision')setCreatedClient(data.clientId);
      setShowAdd(false);
      setMaintenance(null);
      setNotice(`${action==='provision'?'Registered disabled client':actionLabels[action]+' recorded'}${data.clientId?` ${data.clientId}`:''}. Journal request ${requestId}.`);
    }catch(error){setError(error instanceof Error?error.message:'Credential administration failed. Check the journal.');}
    finally{
      const assertion=form.elements.namedItem('assertion');
      if(assertion instanceof HTMLTextAreaElement)assertion.value='';
      setBusy(false);
      inFlight.current=false;
    }
  };
  const data=result?.administration;
  const available=result?.availability==='available';
  const availableEnvironments=result?.registrationEnvironments??[];
  const writesBlocked=busy||Boolean(receipt&&!canRetryReceipt)||Boolean(data?.reconciliations.some(entry=>entry.state==='started'));
  const activeClient=maintenance?.client;
  return <>
    {result&&<RuntimeStatus status={result.status} />}
    <section className="identity-box" aria-labelledby="consumer-clients-heading">
      <h2 id="consumer-clients-heading">Consumer clients</h2>
      <div className="button-row consumer-actions">
        {available&&<button type="button" className="button" aria-expanded={showAdd} disabled={writesBlocked} onClick={()=>{setMaintenance(null);setShowAdd(!showAdd);}}>Add Client</button>}
        <button type="button" className="button secondary" disabled={busy} onClick={()=>void refresh().catch(error=>setError(error.message))}>Refresh inventory</button>
      </div>
      {result&&<p role="status">{availabilityLabels[result.availability]}</p>}
      {!result&&!error&&<p role="status">Loading Consumer administration…</p>}
      {error&&<p role="alert" className="error">{error}</p>}
      {notice&&<p role="status">{notice}</p>}
      {receipt&&<p>Pending request <code>{receipt}</code> <button type="button" className="button secondary" disabled={busy} onClick={()=>void checkReceipt()}>Check journal</button></p>}
      {available&&data&&!data.resourceReady&&<p>{data.resourcePresent
        ?'The Nexus resource policy differs from the required profile. Reconcile it with an Identity administrator.'
        :<button type="button" className="button secondary" disabled={writesBlocked} onClick={()=>{setShowAdd(false);setMaintenance({action:'resource'});}}>Prepare Nexus resource</button>}</p>}
      {available&&data&&showAdd&&<RegistrationForm data={data} environments={availableEnvironments} disabled={writesBlocked} submit={submit} close={()=>setShowAdd(false)} />}
      {available&&maintenance&&!activeClient&&<ConsumerMaintenance key={maintenance.action} action={maintenance.action}
        environment={availableEnvironments.at(-1)??''} disabled={writesBlocked}
        submit={submit} cancel={()=>setMaintenance(null)} />}
      {data&&<details><summary>Registered application operations ({data.registeredOperations.length})</summary>
        {data.registeredOperations.length===0?<p>No application operations registered.</p>:<ul>{data.registeredOperations.map(entry=><li
          key={`${entry.application_id}/${entry.environment}/${entry.operation}`}>
          {data.applications.find(application=>application.id===entry.application_id)?.name??entry.application_id} · {entry.environment} · <code>{entry.operation}</code>
        </li>)}</ul>}
        {available&&<form className="admin-form" onSubmit={event=>{
          event.preventDefault();const form=event.currentTarget;const values=new FormData(form);
          submit('register_operation',{applicationId:values.get('applicationId'),environment:values.get('environment'),operation:values.get('operation')},form);
        }}>
          <ApplicationOptions applications={data.applications} environments={availableEnvironments} />
          <label>Operation identifier <input name="operation" required maxLength={120} pattern="[a-z][a-z0-9_.:\-]{1,119}" /></label>
          <p>Register an operation for this application and environment. Assign it from a client’s operation grants or during client registration.</p>
          <AuditConfirmation label="Confirm operation registration" />
          <button type="submit" className="button secondary" disabled={writesBlocked}>Register operation</button>
        </form>}
      </details>}
      {data?.truncated&&<p>Showing the latest 100 journal entries and up to 200 registrations or applications.</p>}
      {data?.clients.length===0&&<p>No Consumer registrations returned.</p>}
      {data?.clients.map(client=>{
        const grantWritable=available&&availableEnvironments.includes(client.environment)&&client.binding_enabled!==null;
        const effective=result?.status.runtimeEnabled===true&&result.status.identityOperational&&result.status.membershipsOperational&&
          availableEnvironments.includes(client.environment)&&Boolean(client.origin||client.environment===data.profile.legacyEnvironment)&&
          client.effective_state==='enabled'&&client.scopes?.includes('nexus:access:evaluate')===true;
        const allowed=available&&client.can_manage&&availableEnvironments.includes(client.environment)&&client.binding_enabled===true;
        const actions:('enable'|'disable'|'retire'|'keys')[]=[];
        if(allowed&&client.inSync&&client.disabled===true&&data.resourceReady&&client.application_status==='active')actions.push('enable');
        if(allowed&&client.disabled===false)actions.push('disable');
        if(allowed&&client.effective_state==='enabled')actions.push('keys');
        if(allowed)actions.push('retire');
        return <details className="consumer-client" key={client.client_id} open={client.client_id===createdClient||undefined}>
          <summary>{client.name??client.application} · {client.environment} · {client.effective_state.replace('_',' ')}</summary>
          <dl className="consumer-fields">
            <dt>Client ID</dt><dd><code>{client.client_id}</code></dd>
            <dt>Application</dt><dd>{client.application}</dd>
            <dt>Application origin</dt><dd>{client.origin??'Legacy deployment origin policy'}</dd>
            <dt>Callback</dt><dd>{client.callbacks?.join(', ')||'Missing'}</dd>
            <dt>Allowed scopes</dt><dd>{client.scopes?.join(', ')||'None'}</dd>
            <dt>Last action</dt><dd>{client.last_action?`${actionLabels[client.last_action.action]} · ${client.last_action.state} · ${new Date(client.last_action.created_at).toLocaleString()}`:'No journal entry'}</dd>
          </dl>
          <OperationGrants client={client} catalog={data.registeredOperations} effective={effective} writable={grantWritable} busy={writesBlocked} submit={submit} />
          {client.keys?<>
            <ul>{client.keys.keyThumbprints.map(key=><li key={key.kid}><code>{key.kid}</code> · <code>{key.thumbprint}</code></li>)}</ul>
            <details><summary>Public JWKS</summary><pre className="consumer-jwks">{JSON.stringify(client.keys.jwks,null,2)}</pre></details>
          </>:<p>Public keys require review.</p>}
          {available&&!client.can_manage&&<p>Lifecycle actions require the legacy OAuth client owner’s verified Nexus operator session.</p>}
          {available&&client.binding_enabled===null&&<p>Reconcile the Consumer binding before changing lifecycle state.</p>}
          <div className="button-row consumer-actions">{actions.map(action=><button key={action} className="button secondary" type="button" disabled={writesBlocked}
            onClick={()=>{setShowAdd(false);setMaintenance({action,client});}}>{actionLabels[action]}</button>)}</div>
          {maintenance&&activeClient?.client_id===client.client_id&&<ConsumerMaintenance key={maintenance.action}
            action={maintenance.action} environment={client.environment} clientId={client.client_id} disabled={writesBlocked}
            submit={submit} cancel={()=>setMaintenance(null)} />}
        </details>;
      })}
      {!data&&result?.inventory&&<ul>{result.inventory.clients.map(client=><li key={client.client_id}>{client.application} · {client.environment} · <code>{client.client_id}</code> · {client.status}</li>)}</ul>}
      {available&&result?.legacyMaintenance&&<CredentialInvalidation submit={submit} disabled={writesBlocked} />}
    </section>
    {data&&<section className="identity-box" aria-labelledby="consumer-journal-heading">
      <h2 id="consumer-journal-heading">Administrative journal</h2>
      {data.reconciliations.length>0&&<ul>{data.reconciliations.map(entry=><li key={`${entry.request_id}/${entry.orphan_client_id}`}>
        Review <code>{entry.request_id}</code> · {entry.environment} · {entry.state}{entry.orphan_client_id&&<> · unlinked native client <code>{entry.orphan_client_id}</code></>}
      </li>)}</ul>}
      {!data.journal.length&&<p>No journal entries.</p>}
      {data.journal.length>0&&<div className="consumer-inventory-scroll" tabIndex={0} aria-label="Administrative journal entries" role="region">
        <table className="consumer-inventory"><thead><tr><th>Action</th><th>Environment</th><th>State</th><th>Reason</th><th>Request</th></tr></thead>
          <tbody>{data.journal.map(entry=><tr key={entry.request_id}><td>{actionLabels[entry.action]}<br />{new Date(entry.created_at).toLocaleString()}</td>
            <td>{entry.environment}</td><td>{entry.state}</td><td>{entry.reason}</td><td><code>{entry.request_id}</code></td></tr>)}</tbody>
        </table></div>}
    </section>}
  </>;
}
