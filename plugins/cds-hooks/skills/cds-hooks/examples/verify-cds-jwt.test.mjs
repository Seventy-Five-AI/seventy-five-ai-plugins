// Self-check for verify-cds-jwt.mjs. Run: npm i jose && node --test verify-cds-jwt.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose';
import { makeCdsJwtVerifier, assertFhirServerAllowed } from './verify-cds-jwt.mjs';

const ISS = 'https://ehr.example.org';
const JWKS_URL = 'https://ehr.example.org/.well-known/jwks.json';
const BASE = 'https://cds.example.org';
const PATH = '/cds-services/htest-nsaid-anticoag';

const { publicKey, privateKey } = await generateKeyPair('ES384');
const jwk = { ...(await exportJWK(publicKey)), kid: 'htest-key-1', alg: 'ES384', use: 'sig' };
const issuers = { [ISS]: { jwksUrl: JWKS_URL, fhirServers: ['https://ehr.example.org/fhir'] } };
const newVerifier = () =>
  makeCdsJwtVerifier({ issuers, publicBaseUrl: BASE, getJwks: () => createLocalJWKSet({ keys: [jwk] }) });

let n = 0;
async function sign({ iss = ISS, aud = BASE + PATH, header = {}, iat, exp = '2m', jti } = {}) {
  const t = new SignJWT({})
    .setProtectedHeader({ alg: 'ES384', typ: 'JWT', kid: 'htest-key-1', ...header })
    .setIssuer(iss)
    .setAudience(aud)
    .setIssuedAt(iat)
    .setExpirationTime(exp)
    .setJti(jti ?? `htest-jti-${++n}`);
  return 'Bearer ' + (await t.sign(privateKey));
}

test('accepts a valid token', async () => {
  const r = await newVerifier()(await sign(), PATH);
  assert.equal(r.iss, ISS);
});

test('rejects replayed jti', async () => {
  const v = newVerifier();
  const tok = await sign({ jti: 'htest-replay' });
  await v(tok, PATH);
  await assert.rejects(v(tok, PATH), /replayed/);
});

test('rejects wrong audience, unknown issuer, foreign jku, missing kid', async () => {
  const v = newVerifier();
  await assert.rejects(v(await sign({ aud: BASE + '/cds-services/other' }), PATH), /rejected/);
  await assert.rejects(v(await sign({ iss: 'https://evil.example.net' }), PATH), /unknown issuer/);
  await assert.rejects(v(await sign({ header: { jku: 'https://evil.example.net/jwks' } }), PATH), /jku/);
  await assert.rejects(v(await sign({ header: { kid: undefined } }), PATH), /kid/);
});

test('rejects expired and too-old tokens', async () => {
  const v = newVerifier();
  const now = Math.floor(Date.now() / 1000);
  await assert.rejects(v(await sign({ iat: now - 120, exp: now - 60 }), PATH), /rejected/);
  await assert.rejects(v(await sign({ iat: now - 3600, exp: now + 60 }), PATH), /rejected/);
});

test('rejects alg none and HMAC', async () => {
  const v = newVerifier();
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const claims = { iss: ISS, aud: BASE + PATH, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 60, jti: 'x' };
  const none = `${b64({ alg: 'none', typ: 'JWT', kid: 'htest-key-1' })}.${b64(claims)}.`;
  await assert.rejects(v('Bearer ' + none, PATH), /rejected/);
  const hs = await new SignJWT(claims)
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT', kid: 'htest-key-1' })
    .sign(new TextEncoder().encode('htest-shared-secret-htest-shared-secret'));
  await assert.rejects(v('Bearer ' + hs, PATH), /rejected/);
});

test('fhirServer allowlist', () => {
  assert.doesNotThrow(() => assertFhirServerAllowed(issuers[ISS], 'https://ehr.example.org/fhir'));
  assert.throws(() => assertFhirServerAllowed(issuers[ISS], 'https://evil.example.net/fhir'), /not allowed/);
});
