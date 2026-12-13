// Verify the JWT a CDS Client (EHR) sends to a CDS Hooks 2.0 service.
// Sketch for Node 18+ with the `jose` package (npm i jose). Adapt to your framework.
//
// Config shape (from your own config store, never from the request):
//   issuers: {
//     "https://ehr.example.org": {
//       jwksUrl: "https://ehr.example.org/.well-known/jwks.json",
//       fhirServers: ["https://ehr.example.org/fhir"],
//     },
//   }
//   publicBaseUrl: "https://cds.example.org"   // what the EHR calls; used to build `aud`
import { createRemoteJWKSet, decodeJwt, decodeProtectedHeader, jwtVerify } from 'jose';

const ALLOWED_ALGS = ['ES384', 'RS384']; // asymmetric only; never 'none' or HS*
const MAX_AGE_SECONDS = 300; // local policy: the spec sets no maximum lifetime
const CLOCK_SKEW_SECONDS = 30;

export class CdsAuthError extends Error {}

export function makeCdsJwtVerifier({ issuers, publicBaseUrl, getJwks }) {
  const jwksCache = new Map();
  const keySetFor = (iss) => {
    if (!jwksCache.has(iss)) {
      jwksCache.set(iss, getJwks ? getJwks(iss) : createRemoteJWKSet(new URL(issuers[iss].jwksUrl)));
    }
    return jwksCache.get(iss);
  };
  // shortcut: in-memory jti cache only works for one instance; use a shared store (Redis etc.) when scaled out.
  const seenJti = new Map(); // `${iss} ${jti}` -> exp (epoch seconds)

  // `path` is the route called, e.g. "/cds-services/htest-nsaid-anticoag".
  return async function verify(authorizationHeader, path) {
    const match = /^Bearer\s+(\S+)$/i.exec(authorizationHeader ?? '');
    if (!match) throw new CdsAuthError('missing bearer token');
    const token = match[1];

    let header, unverified;
    try {
      header = decodeProtectedHeader(token);
      unverified = decodeJwt(token);
    } catch {
      throw new CdsAuthError('malformed token');
    }
    if (!header.kid) throw new CdsAuthError('kid required');

    // Pick the trust anchor from the allowlist before trusting anything in the token.
    const iss = unverified.iss;
    const issuer = typeof iss === 'string' && Object.hasOwn(issuers, iss) ? issuers[iss] : null;
    if (!issuer) throw new CdsAuthError('unknown issuer');
    // Never fetch a jku the token names; accept it only if it is the configured one.
    if (header.jku !== undefined && header.jku !== issuer.jwksUrl) throw new CdsAuthError('jku not allowed');

    const audience = new URL(path, publicBaseUrl).href;
    let payload;
    try {
      ({ payload } = await jwtVerify(token, keySetFor(iss), {
        algorithms: ALLOWED_ALGS,
        typ: 'JWT',
        issuer: iss,
        audience,
        maxTokenAge: MAX_AGE_SECONDS,
        clockTolerance: CLOCK_SKEW_SECONDS,
        requiredClaims: ['exp', 'iat', 'jti'],
      }));
    } catch {
      throw new CdsAuthError('token rejected'); // do not echo verification internals
    }

    const now = Math.floor(Date.now() / 1000);
    for (const [k, exp] of seenJti) if (exp + CLOCK_SKEW_SECONDS < now) seenJti.delete(k);
    const jtiKey = `${iss} ${payload.jti}`;
    if (seenJti.has(jtiKey)) throw new CdsAuthError('replayed jti');
    seenJti.set(jtiKey, payload.exp);

    return { iss, tenant: payload.tenant, issuerConfig: issuer };
  };
}

// Call before using fhirServer / fhirAuthorization from the request body.
export function assertFhirServerAllowed(issuerConfig, fhirServer) {
  if (fhirServer === undefined) return;
  if (!issuerConfig.fhirServers?.includes(fhirServer)) throw new CdsAuthError('fhirServer not allowed for issuer');
}
