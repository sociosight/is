'use client';

import type { FormEvent } from 'react';

export type Action = 'provision' | 'register_operation' | 'set_operation_grant' | 'resource' | 'enable' | 'disable' | 'retire' | 'keys' | 'revoke_token' | 'invalidate';
export type SubmitAction = (action: Action, fields: Record<string, unknown>, form: HTMLFormElement) => void;
export const actionLabels: Record<Action, string> = {
  provision: 'Register disabled client', register_operation: 'Register operation', set_operation_grant: 'Update operation grant', resource: 'Prepare Nexus resource',
  enable: 'Enable', disable: 'Disable', retire: 'Retire', keys: 'Rotate public keys',
  revoke_token: 'Revoke issued token', invalidate: 'Invalidate credential generation',
};

export function AuditConfirmation({label}: {label: string}) {
  return <>
    <label>Audit reason <input name="reason" required maxLength={512} autoComplete="off" /></label>
    <label className="consumer-check"><input name="confirmed" type="checkbox" required /> {label}</label>
  </>;
}

export function ConsumerMaintenance({action, environment, clientId, disabled, submit, cancel}: {
  action: 'enable'|'disable'|'retire'|'keys'|'resource'; environment: string; clientId?: string;
  disabled: boolean; submit: SubmitAction; cancel: () => void;
}) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form=event.currentTarget;
    const data=new FormData(form);
    submit(action,{environment,...(clientId ? {clientId} : {}),
      ...(action==='keys' ? {jwks:data.get('jwks'),assertion:data.get('assertion')} : {})},form);
  }
  return <form className="admin-form" onSubmit={handleSubmit}>
    <h3>{actionLabels[action]}</h3>
    {clientId&&<p>Client <code>{clientId}</code> · {environment}</p>}
    {action==='enable'&&<p>The server verifies the disabled registration and its grants before allowing fresh OAuth authorization.</p>}
    {action==='disable'&&<p>Disablement denies existing access credentials. The client can be enabled again for fresh authorization.</p>}
    {action==='retire'&&<p>Retirement revokes Consumer access and permanently reserves this client’s application and environment slot.</p>}
    {action==='keys'&&<>
      <label>Replacement public JWKS <textarea name="jwks" rows={6} required autoComplete="off" /></label>
      <label>One-use client assertion <textarea name="assertion" rows={3} required autoComplete="off" /></label>
      <p>Generate an assertion with the current application key for the provider’s <code>/oauth2/client/rotate-keys</code> endpoint. It expires within 60 seconds. Rotation disables the client and revokes its credentials.</p>
    </>}
    {action==='resource'&&<p>Create the configured Nexus resource with its fixed scope and DPoP policy.</p>}
    <AuditConfirmation label={`Confirm ${actionLabels[action].toLowerCase()}`} />
    <div className="button-row consumer-actions">
      <button type="submit" className="button" disabled={disabled}>{actionLabels[action]}</button>
      <button type="button" className="button secondary" onClick={cancel}>Cancel</button>
    </div>
  </form>;
}

export function CredentialInvalidation({submit, disabled}: {submit: SubmitAction; disabled: boolean}) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form=event.currentTarget;
    const data=new FormData(form);
    const tokenId=String(data.get('tokenId')??'').trim();
    submit(tokenId?'revoke_token':'invalidate',tokenId ? {environment:'development',tokenId}
      : {environment:'development',kind:data.get('kind'),key:data.get('key')},form);
  }
  return <details><summary>Credential incident response</summary>
    <form className="admin-form" onSubmit={handleSubmit}>
      <label>Issued token identifier <input name="tokenId" autoComplete="off" /></label>
      <p>To invalidate a credential generation, leave the token identifier empty and specify the target below.</p>
      <label>Generation type <select name="kind">{['session','user','sender_key','signing_key'].map(kind=><option key={kind}>{kind}</option>)}</select></label>
      <label>Generation target <input name="key" autoComplete="off" /></label>
      <AuditConfirmation label="Confirm credential invalidation" />
      <button type="submit" className="button secondary" disabled={disabled}>Apply invalidation</button>
    </form>
  </details>;
}
