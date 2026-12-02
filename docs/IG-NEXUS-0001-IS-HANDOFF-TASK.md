# IG-NEXUS#0001 handoff for IS-NEXUS#0001A

Work in `sociosight/ig`. Provide the evidence IS needs to register the IG Consumer and prepare for `IG-NEXUS#0002`.

1. Share an accessible ref and exact commit containing `app/tenancy/nexus.py` and `tests/test_nexus_authority.py`. The supplied SHA `07695c05ea7a8766089f798b9048952a41b6f28a` could not be resolved from the IS checkout or GitHub. Include the test command, commit tested and result.
2. Confirm the operation sent to `POST /api/nexus/v1/access-decisions`, including whether it is exactly `ig:tenant.access`. Describe the request, required human scopes, and how the BFF handles denied, stale, revoked and unavailable decisions. Confirm that the BFF verifies an IG session and binds the IS credential to that session on the server.
3. Provide the approved application environment, exact HTTPS callback URI and exact BFF Origin for each intended registration. Confirm the Production issuer `https://auth.castleworld.app/api/auth` and resource `https://auth.castleworld.app/api/nexus/v1`.
4. Supply the public ES256/P-256 JWKS with stable `kid` values and confirm the BFF retains the corresponding private keys. Confirm Authorization Code with PKCE S256, `private_key_jwt`, explicit consent and DPoP support.
5. Identify IG Prime fixtures and any jobs or artifacts whose tenant references will need reconciliation under `IG-NEXUS#0002`. Wait for the verified canonical Nexus UUID before mapping fixtures. Preserve ownership references until the reconciliation is reviewed.

Return the accessible ref, environment approvals and public evidence. Keep credentials, assertions, proofs and private keys out of the handoff. Production provisioning, deployment and fixture changes require their own approvals.
