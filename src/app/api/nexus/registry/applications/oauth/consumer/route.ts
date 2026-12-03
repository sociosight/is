import { consumerIdentityIntegration } from '@/lib/auth';
import { pool } from '@/lib/database';
import { AdministrationError, createCredentialAdministration, createGenericConsumerAdministration, parseAdminInput } from '@/lib/identity/administration';
import { createAdministrationReadHandler, createCredentialMutationHandler } from '@/lib/identity/administration-http';
import { currentVerifiedNexusOperatorId, verifiedNexusOperatorSession } from '@/lib/nexus-operator-access';
import { readConsumerAdministration } from '@/lib/identity/administration-read';
import { consumerPolicy, consumerRegistryEnvironments, isDevelopmentCredentialAdministration } from '@/lib/identity/consumer-policy';
import { readConsumerInventory } from '@/lib/identity/consumer-inventory';
import { providerAdministration } from '@/lib/identity/provider-administration';
import { consumerEnabled } from '@/lib/nexus-consumer/runtime';
import { membershipsEnabled } from '@/lib/nexus-memberships/runtime';

export const runtime='nodejs';
const administrationEnabled=()=>process.env.NEXUS_OAUTH_ADMIN_ENABLED==='true';

export const GET=createAdministrationReadHandler({
  operator:currentVerifiedNexusOperatorId,
  read:async (operator,request)=>{
    const params=new URL(request.url).searchParams;
    const clientId=params.get('clientId')??undefined;
    const requestId=params.get('requestId')??undefined;
    if([...params.keys()].some(key=>!['clientId','requestId'].includes(key)||params.getAll(key).length!==1)||
       (clientId!==undefined&&(!clientId.trim()||clientId.length>255))||
       (requestId!==undefined&&!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(requestId))){
      throw new AdministrationError(400,'invalid_query');
    }
    const policy=consumerPolicy();
    const administration=policy ? await readConsumerAdministration(pool,policy,String(operator),{clientId,requestId}) : null;
    if(clientId&&administration&&!administration.clients.length)throw new AdministrationError(404,'unknown_binding');
    const identityConfigured=Boolean(consumerIdentityIntegration);
    const membershipsConfigured=membershipsEnabled();
    const availability=!policy?'configuration_required'
      : !administrationEnabled()?'gate_disabled'
      : !identityConfigured?'identity_disabled'
      : !administration?.schemaReady?'schema_required'
      : !administration.identitySchemaReady?'identity_schema_required'
      : 'available';
    return {availability,administration,
      inventory:administration?.identitySchemaReady?null:await readConsumerInventory(pool),
      registrationEnvironments:policy?consumerRegistryEnvironments(policy.environment):[],
      status:{configured:Boolean(policy),runtimeEnabled:consumerEnabled(),administrationEnabled:administrationEnabled(),
        authorized:true,identityConfigured,identityOperational:identityConfigured&&administration?.resourceReady===true,
        membershipsConfigured,membershipsOperational:membershipsConfigured&&administration?.membershipSchemaReady===true,
        liveAuthorizationVerified:false},
      legacyMaintenance:Boolean(policy&&isDevelopmentCredentialAdministration(policy.environment)),
    };
  },
});

export const POST=createCredentialMutationHandler({
  enabled:administrationEnabled,
  policy:()=>consumerIdentityIntegration?.registry.policy,
  session:verifiedNexusOperatorSession,
  execute:async(input,principal,headers)=>{
    const policy=consumerIdentityIntegration?.registry.policy;
    if(!policy)throw new AdministrationError(503,'identity_disabled');
    const provider=providerAdministration(headers,policy.audience);
    const action=input&&typeof input==='object'&&'action' in input?input.action:null;
    if((action==='invalidate'||action==='revoke_token')&&isDevelopmentCredentialAdministration(policy.environment)){
      return createCredentialAdministration(pool,policy,provider).execute(await parseAdminInput(input),principal);
    }
    return createGenericConsumerAdministration(pool,policy,provider,consumerRegistryEnvironments(policy.environment)).execute(input,principal);
  },
});
