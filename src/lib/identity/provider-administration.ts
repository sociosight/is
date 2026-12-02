import { auth } from '@/lib/auth';
import type { ProviderAdministration } from './administration.ts';
import { createDisabledOAuthClient } from './atomic-client-provisioning.ts';

export function providerAdministration(headers: Headers, audience: string): ProviderAdministration {
  return {
    rotateKeys: (assertion, jwks) => auth.api.rotateClientKeys({ headers, body: {
      client_assertion: assertion,
      client_assertion_type: 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer',
      jwks: jwks as { keys: Record<string, unknown>[] },
    } }),
    createResource: body => auth.api.adminCreateOAuthResource({
      headers, body: body as NonNullable<Parameters<typeof auth.api.adminCreateOAuthResource>[0]>['body'],
    }),
    getResource: async () => {
      const resources = await auth.api.adminListOAuthResources({ headers });
      const resource = resources.find(candidate => candidate.identifier === audience);
      return resource ? { ...resource } : null;
    },
    createDisabledClient: async (body, verify) => createDisabledOAuthClient(
      await auth.$context,
      () => auth.api.adminCreateOAuthClient({
        headers, body: body as NonNullable<Parameters<typeof auth.api.adminCreateOAuthClient>[0]>['body'],
      }),
      verify,
    ),
    updateClient: (clientId, update) => auth.api.adminUpdateOAuthClient({
      headers, body: { client_id: clientId, update },
    }),
    getClient: async clientId => ({ ...await auth.api.getOAuthClient({
      headers, query: { client_id: clientId },
    }) }),
  };
}
