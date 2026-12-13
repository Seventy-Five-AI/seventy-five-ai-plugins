---
name: smart-on-fhir
description: This skill should be used when the user asks to "add SMART on FHIR login", "build a SMART app", "implement EHR launch", "implement standalone launch", "add PKCE", "request SMART scopes", "what scopes do I need", "handle the launch context", "refresh the SMART token", "set up backend services auth", "client_credentials with a JWT", "private_key_jwt", "publish a JWKS", "write .well-known/smart-configuration", or is writing or debugging the client or server side of SMART App Launch or SMART Backend Services against a FHIR server. Covers discovery, the authorization code flow with PKCE, v1 and v2 scopes, launch context, refresh tokens, asymmetric client authentication and JWKS.
---

# SMART on FHIR

Build the client or server side of SMART App Launch and SMART Backend Services so it matches
the spec and survives a security review. Written against **SMART App Launch 2.2.0 (STU 2.2,
published 2024-04-30, FHIR R4)**. Exact field-by-field requirements are in
`references/spec-checklist.md`; read it before writing code that builds or parses a request,
token response or discovery document.

## 1. Find out what is being built

Settle these before writing code, from the codebase first and the user second:

- **Side:** client app, authorization server, FHIR resource server, or several.
- **Flow:** EHR launch (the EHR opens the app with `iss` and `launch`), standalone launch (the
  user opens the app and picks a server), or backend services (no user, system-to-system).
- **Client type:** public (browser SPA, native app: cannot keep a secret), confidential
  asymmetric (holds a private key; preferred), confidential symmetric (holds a client secret).
- **Audience:** patient-facing (`patient/` scopes), clinician-facing (`user/` scopes) or system
  (`system/` scopes).
- **Existing pieces:** an OAuth or OIDC library already in the project, the house HTTP client,
  where secrets and keys come from (env, a secret manager), and how sessions are stored. Use
  them. Prefer a maintained OAuth/OIDC library over hand-rolled token handling; add SMART
  specifics (launch, `aud`, context fields) on top.

## 2. Discovery

Fetch `<fhir-base>/.well-known/smart-configuration` with `Accept: application/json`. Read
`authorization_endpoint`, `token_endpoint`, `capabilities`, `code_challenge_methods_supported`,
`grant_types_supported` and, when present, `scopes_supported`, `revocation_endpoint`,
`introspection_endpoint`. Never hard-code endpoints that discovery provides.

Check before proceeding: `code_challenge_methods_supported` contains `S256`; `capabilities`
contains the launch mode and client type in use (`launch-ehr` or `launch-standalone`,
`client-public` / `client-confidential-asymmetric` / `client-confidential-symmetric`) and
`permission-v2` when sending v2 scopes. Fail with a clear message when a needed capability is
missing rather than guessing.

On the **server** side, publish the document with the required fields and capability strings
listed in the checklist, advertise `S256` and never `plain`.

## 3. App launch (authorization code + PKCE)

1. **EHR launch only:** receive `iss` and `launch` on the launch URL. Check `iss` against an
   allowlist of FHIR servers the app is registered with before doing discovery against it; an
   unchecked `iss` lets anyone point the app at a hostile server that then receives the
   authorization code exchange.
2. Generate a fresh `state` (at least 122 bits of randomness, e.g. 32 random bytes base64url)
   and a PKCE `code_verifier` (43-128 chars, high entropy); derive
   `code_challenge = base64url(sha256(code_verifier))`. Store both server-side or in the
   session, bound to this browser session. Never put the verifier in the URL.
3. Redirect to `authorization_endpoint` with `response_type=code`, `client_id`,
   `redirect_uri` (exactly as registered), `scope`, `state`, `aud` (the FHIR base URL; equals
   `iss` in EHR launch), `code_challenge`, `code_challenge_method=S256`, and `launch` in EHR
   launch. Use POST (`authorize-post`) when the scope string is long and the server supports it.
4. On the redirect back: reject unless `state` matches the stored value exactly (then delete
   it); handle `error` responses; exchange the `code` at once (codes live about a minute).
5. Token request (`application/x-www-form-urlencoded`): `grant_type=authorization_code`,
   `code`, `redirect_uri`, `code_verifier`. Public clients add `client_id`; confidential
   clients authenticate instead (asymmetric: `client_assertion_type` + `client_assertion`;
   symmetric: HTTP Basic).
6. Read the response: `access_token`, `token_type` (Bearer), `scope`, usually `expires_in`,
   optional `refresh_token`, `id_token`, and context (`patient`, `encounter`, `fhirContext`,
   `need_patient_banner`, `smart_style_url`, `intent`, `tenant`).

**Granted scope is what counts.** The server may grant fewer or different scopes than asked.
Parse the returned `scope` and drive the UI from it (hide features whose scope was not
granted) instead of assuming the request succeeded in full.

## 4. Scopes

Ask for the least that the feature needs. v2 syntax: `<context>/<Resource|*>.<cruds>` where
the letters are a subset of `c r u d s` **in that order** (`rs`, `cud`, never `sr`), plus an
optional `?param=value` filter, for example
`patient/Observation.rs?category=http://terminology.hl7.org/CodeSystem/observation-category|laboratory`.
v1 `.read` maps to `.rs`, `.write` to `.cud`, `.*` to `.cruds`.

| Need | Scopes |
| ---- | ------ |
| Patient picks themselves in a standalone app | `launch/patient` + specific `patient/X.rs` scopes |
| App opened from the EHR chart | `launch` + specific `patient/` or `user/` scopes |
| Who is the user | `openid fhirUser` (validate the `id_token` as OIDC requires) |
| Keep working after the session | `offline_access`; `online_access` while the user stays logged in |
| Backend job | `system/X.rs`, never `system/*.*` unless truly needed |

Red flags to avoid and to report in review: `*.*`, `.cruds` or write letters on a read-only
feature, `user/` when `patient/` would do, `offline_access` in a browser app that has no safe
place to keep a refresh token, `system/*` scopes for a job that reads two resource types.

## 5. Tokens, storage and refresh

- **Browser apps:** keep tokens in memory, or behind a backend-for-frontend that holds them
  server-side and gives the browser an `HttpOnly; Secure; SameSite` session cookie. Do not put
  access or refresh tokens in `localStorage`, `sessionStorage`, URLs, logs or analytics.
- **Native apps:** platform secure storage (Keychain, Keystore), never plain preferences.
- **Servers:** encrypt refresh tokens at rest; scope them to user and client.
- Send the access token only to the FHIR server it was issued for (`aud`). When a resource
  references another server's URL, do not follow it with the same token.
- **Refresh:** POST `grant_type=refresh_token` and `refresh_token` (plus client auth for
  confidential clients). A `scope` sent on refresh must be narrower than or equal to what was
  granted. If the response carries a new `refresh_token`, replace the old one atomically and
  discard it. Refresh shortly before `expires_in` runs out; on `invalid_grant`, clear tokens
  and restart the launch rather than looping.
- **Server side:** send `Cache-Control: no-store` and `Pragma: no-cache` on token responses,
  keep access tokens to an hour or less, bind refresh tokens to the `client_id`, and support
  revocation when advertised.

## 6. Resource server checks

On every FHIR request: validate the token (signature and `iss` for JWTs, or introspection
for opaque tokens), check `exp`, check that the token's audience is this FHIR base URL, and
enforce the granted scopes and patient context (a `patient/` token reads only that patient's
compartment). A valid token for another audience or patient is a 401/403, not a 200.

## 7. Backend Services (client_credentials + private_key_jwt)

1. **Keys:** generate an RS384 (RSA, 2048-bit or larger) or ES384 (P-384) key pair. Keep the
   private key in a secret manager or KMS, never in the repo. Publish the public key as a JWKS
   (each JWK has `kty`, `kid` and the public values only) at a TLS URL that needs no auth, and
   register that URL with the server (preferred) or register the JWKS inline. Rotate by adding
   the new key, switching `kid`, then removing the old key after tokens signed with it expire.
2. **Client assertion JWT:** header `alg` (RS384 or ES384), `kid`, `typ: "JWT"`, optional `jku`
   matching the registered JWKS URL. Claims `iss` = `sub` = client_id, `aud` = the token
   endpoint URL, `exp` no more than 5 minutes ahead, and a unique `jti` per assertion.
3. **Token request:** POST form `grant_type=client_credentials`, `scope` (system scopes),
   `client_assertion_type=urn:ietf:params:oauth:client-assertion-type:jwt-bearer`,
   `client_assertion=<jwt>`.
4. **Response:** `access_token`, `token_type`, `expires_in` (expect about 300 s), `scope`. No
   refresh token: mint a new assertion and request a new token when the old one expires; cache
   the token until shortly before expiry instead of requesting one per call.
5. **Server side:** validate per RFC 7523: signature with exactly one key whose `kid` matches
   and whose `kty` fits `alg`; `iss` = `sub` = a known client; `aud` = own token endpoint;
   `exp` present and not too far ahead; reject a `jti` already seen for that client within the
   assertion lifetime; accept `jku` only when it equals the registered JWKS URL; respect the
   JWKS `Cache-Control`; return `invalid_client` on any failure.

## 8. Before calling it done

- Walk the matching list in `references/spec-checklist.md`.
- Test the unhappy paths: wrong `state`, missing `code_verifier`, a scope narrower than asked,
  expired access token with and without a refresh token, replayed `jti`, wrong `aud`.
- Run the change past the `smart-auth-review` agent in this plugin.
- For certification work, the ONC Inferno test kits exercise these flows end to end.

## Additional resources

- **`references/spec-checklist.md`**: field-level requirements (SHALL / SHOULD) for discovery,
  authorization and token requests and responses, scopes, refresh, asymmetric client
  authentication and Backend Services, with links to each official page.
- Official spec: <https://hl7.org/fhir/smart-app-launch/> (current published version, STU 2.2).
