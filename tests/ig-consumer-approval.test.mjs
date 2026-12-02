import assert from 'node:assert/strict';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createIgConsumerAdministration } from '../src/lib/identity/administration.ts';
import { createCredentialMutationHandler } from '../src/lib/identity/administration-http.ts';
import { parseIgConsumerApproval } from '../src/lib/identity/ig-consumer-approval.ts';

const origin = 'https://auth.castleworld.app';
const policy = { issuer: `${origin}/api/auth`, audience: `${origin}/api/nexus/v1`, environment: 'production' };
const key = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const publicJwk = { ...key.publicKey.export({ format: 'jwk' }), kid: 'synthetic-ig', alg: 'ES256', use: 'sig' };
const manifest = {
  action: 'provision', applicationId: randomUUID(), actorId: 'approved-operator', requestId: randomUUID(),
  issuer: policy.issuer, resource: policy.audience, environment: policy.environment,
  callback: 'https://ig.example.test/auth/callback', jwks: { keys: [publicJwk] },
};
const parse = (patch = {}) => parseIgConsumerApproval(JSON.stringify({ ...manifest, ...patch }), policy);

test('IG approval binds one exact issuer, resource, environment, application, callback and action', () => {
  assert.equal(parse().action, 'provision');
  assert.equal(parse({ action: 'enable', clientId: 'expected-ig-client' }).clientId, 'expected-ig-client');
  for (const patch of [
    { issuer: 'https://other.example.test/api/auth' }, { resource: policy.audience + '/' }, { environment: 'development' },
    { applicationId: 'ig' }, { callback: 'http://ig.example.test/auth/callback' },
    { callback: 'https://ig.example.test/auth/callback#fragment' }, { callback: 'https://ig.example.test/*' }, { action: 'enable' },
    { clientId: 'unchecked' }, { operation: 'sandcastle:tenant.access' }, { action: 'keys' },
  ]) assert.equal(parse(patch), null);
});

test('IG registration requires the approved authenticated operator, exact Origin and signed-off request ID', async () => {
  const body = { requestId: manifest.requestId, reason: 'Synthetic IG release approval' };
  const principal = { userId: manifest.actorId, sessionId: 'session' };
  const noDatabase = { connect: async () => assert.fail('unauthorized request reached the database') };
  const request = (json, requestOrigin = origin) => new Request(`${origin}/api/ig`, {
    method: 'POST', headers: { 'content-type': 'application/json', origin: requestOrigin }, body: JSON.stringify(json),
  });
  const handler = (approval, user = principal, enabled = true) => createCredentialMutationHandler({
    enabled: () => enabled, policy: () => policy,
    session: async () => user ? { user: { id: user.userId }, session: { id: user.sessionId } } : null,
    execute: (input, session) => createIgConsumerAdministration(noDatabase, policy, {}, approval).execute(input, session),
  });
  const check = async (response, status, error) => {
    assert.equal(response.status, status);
    assert.deepEqual(await response.json(), { error });
  };
  await check(await handler(parse(), principal, false)(request(body)), 404, 'not_found');
  await check(await handler(parse())(request(body, 'https://ig.example.test')), 403, 'invalid_origin');
  await check(await handler(parse(), null)(request(body)), 403, 'forbidden');
  await check(await handler(parse(), { ...principal, userId: 'other-operator' })(request(body)), 403, 'forbidden');
  await check(await handler(parse())(request({ ...body, requestId: randomUUID() })), 403, 'approval_required');
  for (const extra of [{ action: 'enable' }, { clientId: 'other-client' }, { applicationId: randomUUID() }, { jwks: {} }]) {
    await check(await handler(parse())(request({ ...body, ...extra })), 400, 'invalid_body');
  }
  const jwks = { keys: [{ ...publicJwk, d: key.privateKey.export({ format: 'jwk' }).d }] };
  await check(await handler(parse({ jwks }))(request(body)), 400, 'invalid_public_keys');
});
