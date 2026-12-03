import { consumerIdentityIntegration } from "@/lib/auth";
import { createConsumerService } from "./service.ts";
import { createConsumerHandler } from "./http.ts";
import type { ConsumerOperation } from "./service.ts";
export const consumerEnabled=()=>process.env.NEXUS_CONSUMER_API_ENABLED==="true";
export function consumerHandler(op:ConsumerOperation){
  return async(request:Request,params:Record<string,string>={})=>{
    const integration=consumerIdentityIntegration;
    const publicOrigin=integration?new URL(integration.registry.policy.audience).origin:"https://unconfigured.invalid";
    const service=integration?createConsumerService(integration.boundary,new Set((process.env.NEXUS_CONSUMER_TRUSTED_ORIGINS??"").split(","))):{execute:async()=>{throw new Error("Identity unavailable");}};
    return createConsumerHandler({enabled:consumerEnabled,
      ready:()=>process.env.NEXUS_MEMBERSHIPS_ENABLED==="true"&&!!integration,
      observe:op==="membership"||op==="decision" ? diagnostic=>console.info(JSON.stringify(diagnostic)) : undefined,
      publicOrigin,service,transportOrigin:process.env.NEXUS_CONSUMER_DIRECT_HTTPS_ORIGIN,
      trustedMutationOrigin:async req=>{
        const origin=req.headers.get("origin");
        if(!origin||origin==="null")return false;
        try{return new URL(origin).protocol==="https:"&&new URL(origin).origin===origin;}catch{return false;}
      },
    },op)(request,params);
  };
}
