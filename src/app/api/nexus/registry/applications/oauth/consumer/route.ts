import { createDisabledOAuthClient } from '@/lib/identity/atomic-client-provisioning';
import { auth,consumerIdentityIntegration } from '@/lib/auth';
import { pool } from '@/lib/database';
import { createCredentialAdministration } from '@/lib/identity/administration';
import { createAdministrationHandler,createAdministrationReadHandler } from '@/lib/identity/administration-http';
import { currentNexusOperatorId } from '@/lib/nexus-operator-access';
import { readConsumerAdministration } from '@/lib/identity/administration-read';
import { consumerPolicy, isDevelopmentCredentialAdministration } from '@/lib/identity/consumer-policy';
import { readConsumerInventory } from '@/lib/identity/consumer-inventory';
export const runtime='nodejs';
export const GET = createAdministrationReadHandler({
 operator: currentNexusOperatorId,
 read: async () => {
  const policy = consumerPolicy();
  const integration = consumerIdentityIntegration;
  const adminEnabled = process.env.NEXUS_OAUTH_ADMIN_ENABLED === 'true';
  const availability = !policy ? 'configuration_required'
    : !isDevelopmentCredentialAdministration(policy.environment) ? 'environment_restricted'
    : !adminEnabled ? 'gate_disabled'
    : !integration ? 'identity_disabled'
    : 'available';
  const inventory = await readConsumerInventory(pool);
  const administration = availability === 'available' && integration
    ? await readConsumerAdministration(pool, integration.registry.policy).catch(() => null)
    : null;
  return {
   inventory,
   configuration: policy ? { environment: policy.environment, resource: policy.audience } : null,
   availability: availability === 'available' && !administration ? 'administration_unavailable' : availability,
   administration,
  };
 },
});
export const POST=createAdministrationHandler({
 enabled:()=>process.env.NEXUS_OAUTH_ADMIN_ENABLED==='true',
 integration:()=>{
  const integration = consumerIdentityIntegration;
  return integration && isDevelopmentCredentialAdministration(integration.registry.policy.environment) ? integration : undefined;
 },
 session:headers=>auth.api.getSession({headers}),
 execute:async(input,principal,headers)=>{
 const integration=consumerIdentityIntegration;
 if(!integration)throw new Error('not_ready');
 return createCredentialAdministration(pool,integration.registry.policy,{
 rotateKeys:(assertion,jwks)=>auth.api.rotateClientKeys({headers:headers,body:{client_assertion:assertion,client_assertion_type:'urn:ietf:params:oauth:client-assertion-type:jwt-bearer',jwks:jwks as {keys:Record<string,unknown>[]}}}),
 createResource:body=>auth.api.adminCreateOAuthResource({headers:headers,body:body as NonNullable<Parameters<typeof auth.api.adminCreateOAuthResource>[0]>['body']}),
 getResource:async()=>{const all=await auth.api.adminListOAuthResources({headers:headers});return all.find(r=>r.identifier===integration.registry.policy.audience) as unknown as Record<string,unknown>??null;},
 createDisabledClient:async(body,verify)=>createDisabledOAuthClient(await auth.$context,()=>auth.api.adminCreateOAuthClient({headers,body:body as NonNullable<Parameters<typeof auth.api.adminCreateOAuthClient>[0]>['body']}),verify),
 updateClient:(clientId,update)=>auth.api.adminUpdateOAuthClient({headers:headers,body:{client_id:clientId,update}}),
 getClient:async clientId=>await auth.api.getOAuthClient({headers:headers,query:{client_id:clientId}}) as unknown as Record<string,unknown>,
 }).execute(input,principal);
 }
});
