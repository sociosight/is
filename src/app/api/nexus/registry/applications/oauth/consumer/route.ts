import { auth,consumerIdentityIntegration } from '@/lib/auth';
import { pool } from '@/lib/database';
import { createCredentialAdministration } from '@/lib/identity/administration';
import { createAdministrationHandler,createAdministrationReadHandler } from '@/lib/identity/administration-http';
import { currentNexusOperatorId } from '@/lib/nexus-operator-access';
import { readConsumerAdministration } from '@/lib/identity/administration-read';
import { consumerPolicy, isDevelopmentCredentialAdministration } from '@/lib/identity/consumer-policy';
import { readConsumerInventory } from '@/lib/identity/consumer-inventory';
import { providerAdministration } from '@/lib/identity/provider-administration';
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
 const {policy}=integration.registry;
 return createCredentialAdministration(pool,policy,providerAdministration(headers,policy.audience)).execute(input,principal);
 }
});
