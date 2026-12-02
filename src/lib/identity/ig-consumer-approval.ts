import type { CredentialPolicy } from './access-credentials.ts';
import { validateRedirectUris } from '../oauth-redirect-uris.mjs';

export const igTenantAccessOperation = 'ig:tenant.access';

type ApprovalBase = {
  applicationId: string;
  actorId: string;
  requestId: string;
  issuer: string;
  resource: string;
  environment: string;
  callback: string;
  jwks: unknown;
};

export type IgConsumerApproval = ApprovalBase & (
  { action: 'resource' | 'provision'; clientId?: undefined } |
  { action: 'enable' | 'disable'; clientId: string }
);

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const requestUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const isIdentifier = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);

export function parseIgConsumerApproval(raw: string, policy: CredentialPolicy): IgConsumerApproval | null {
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const { action, applicationId, actorId, requestId, issuer, resource, environment, callback, jwks, clientId } = value;
    if (!['resource', 'provision', 'enable', 'disable'].includes(action) ||
        issuer !== policy.issuer || resource !== policy.audience || environment !== policy.environment ||
        typeof applicationId !== 'string' || !uuid.test(applicationId) ||
        !isIdentifier(actorId) || typeof requestId !== 'string' || !requestUuid.test(requestId) ||
        typeof callback !== 'string' || !validateRedirectUris([callback]) || !jwks) return null;
    if (new URL(callback).protocol !== 'https:') return null;
    const common = ['action', 'applicationId', 'actorId', 'requestId', 'issuer', 'resource', 'environment', 'callback', 'jwks'];
    const profile = { applicationId, actorId, requestId, issuer, resource, environment, callback, jwks };
    if (action === 'enable' || action === 'disable') {
      if (!isIdentifier(clientId) || Object.keys(value).some(key => ![...common, 'clientId'].includes(key))) return null;
      return { ...profile, action, clientId };
    }
    if (Object.keys(value).some(key => !common.includes(key))) return null;
    return { ...profile, action };
  } catch {
    return null;
  }
}
