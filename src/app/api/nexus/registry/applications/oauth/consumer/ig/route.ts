import { auth, consumerIdentityIntegration } from '@/lib/auth';
import { pool } from '@/lib/database';
import { AdministrationError, createIgConsumerAdministration } from '@/lib/identity/administration';
import { createCredentialMutationHandler } from '@/lib/identity/administration-http';
import { parseIgConsumerApproval } from '@/lib/identity/ig-consumer-approval';
import { providerAdministration } from '@/lib/identity/provider-administration';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  const manifest = process.env.NEXUS_IG_CONSUMER_APPROVAL;
  const policy = consumerIdentityIntegration?.registry.policy;
  const canonical = process.env.VERCEL_ENV !== 'production' || (
    policy?.issuer === 'https://auth.castleworld.app/api/auth' &&
    policy.audience === 'https://auth.castleworld.app/api/nexus/v1'
  );
  const approval = policy && canonical && manifest ? parseIgConsumerApproval(manifest, policy) : null;
  return createCredentialMutationHandler({
    enabled: () => Boolean(manifest),
    policy: () => approval ? policy : undefined,
    session: headers => auth.api.getSession({ headers }),
    execute: (input, principal, headers) => {
      if (!approval || !policy) throw new AdministrationError(503, 'not_ready');
      return createIgConsumerAdministration(pool, policy, providerAdministration(headers, policy.audience), approval)
        .execute(input, principal);
    },
  })(request);
}
