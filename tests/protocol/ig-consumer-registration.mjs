import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createIgConsumerAdministration } from '../../src/lib/identity/administration.ts';
import { createDisabledOAuthClient } from '../../src/lib/identity/atomic-client-provisioning.ts';
import { igTenantAccessOperation, parseIgConsumerApproval } from '../../src/lib/identity/ig-consumer-approval.ts';

export async function provisionIgFixture(t, { auth, pool, policy, user, login, app, callback, pub, legacyClient }) {
  const session = await auth.api.getSession({ headers: login.headers });
  const principal = { userId: user.id, sessionId: session.session.id };
  await pool.query('INSERT INTO nexus_operators(user_id) VALUES($1) ON CONFLICT DO NOTHING', [user.id]);
  const provider = {
    getResource: async () => (await auth.api.adminListOAuthResources({ headers: login.headers }))
      .find(resource => resource.identifier === policy.audience),
    createDisabledClient: async (body, verify) => createDisabledOAuthClient(
      await auth.$context, () => auth.api.adminCreateOAuthClient({ headers: login.headers, body }), verify,
    ),
    updateClient: (client_id, update) => auth.api.adminUpdateOAuthClient({ headers: login.headers, body: { client_id, update } }),
    getClient: client_id => auth.api.getOAuthClient({ headers: login.headers, query: { client_id } }),
  };
  const approved = (action, clientId) => {
    const requestId = randomUUID();
    const approval = parseIgConsumerApproval(JSON.stringify({
      requestId, action, clientId, applicationId: app, actorId: user.id, environment: policy.environment,
      issuer: policy.issuer, resource: policy.audience, callback, jwks: { keys: [pub] },
    }), policy);
    assert.ok(approval);
    const admin = createIgConsumerAdministration(pool, policy, provider, approval);
    return () => admin.execute({ requestId, reason: 'Synthetic IG protocol acceptance' }, principal);
  };
  const readClient = async clientId => (await pool.query('SELECT * FROM "oauthClient" WHERE "clientId"=$1', [clientId])).rows[0];
  const preservedOidc = await readClient(legacyClient.client_id);
  const provision = approved('provision');
  await t.test('IG: production registration rejects the existing Development-only journal', async () => {
    await assert.rejects(provision(), error => error.code === 'consumer_journal_migration_required');
  });
  // Rehearse the candidate only in the disposable lifecycle cluster.
  const ddl = await readFile(new URL('../../db/proposals/ig-consumer-administration-environments.sql', import.meta.url), 'utf8');
  await pool.query(ddl);
  let clientId;
  await t.test('IG: disabled registration is audited, idempotent and scoped to IG', async () => {
    const receipt = await provision();
    clientId = receipt.clientId;
    assert.ok(clientId);
    assert.deepEqual(await provision(), receipt);
    assert.equal(receipt.profile, 'ig');
    assert.equal(receipt.applicationId, app);
    assert.deepEqual(receipt.operations, [igTenantAccessOperation]);
    assert.equal(receipt.keyThumbprints[0].kid, pub.kid);
    const native = await readClient(clientId);
    assert.equal(native.disabled, true);
    assert.equal(native.clientSecret, null);
    assert.equal(native.skipConsent, false);
    assert.equal((await pool.query(`SELECT enabled FROM identity_credential_epochs
      WHERE issuer=$1 AND kind='client' AND subject_key=$2`, [policy.issuer, clientId])).rows[0].enabled, false);
    assert.deepEqual(await readClient(legacyClient.client_id), preservedOidc);
    await assert.rejects(approved('enable', legacyClient.client_id)(), error => error.code === 'unknown_binding');
  });
  return { clientId, approved };
}
