# SMART checklist (SMART App Launch 2.2.0)

Our own summary of the requirements, checked against SMART App Launch 2.2.0 (STU 2.2,
2024-04-30). Levels: **MUST** = the spec's SHALL / required, **SHOULD** = the spec's SHOULD /
recommended, **practice** = our advice, not a spec requirement. When in doubt, the official
page wins; links are at the end of each section.

## Discovery: `<fhir-base>/.well-known/smart-configuration`

- MUST (server): return JSON whatever the `Accept` header says.
- Required fields: `token_endpoint`, `grant_types_supported`, `capabilities`,
  `code_challenge_methods_supported`.
- Conditional: `authorization_endpoint` when `launch-ehr` or `launch-standalone` is supported;
  `issuer` and `jwks_uri` when `sso-openid-connect` is supported.
- Recommended: `scopes_supported`, `response_types_supported`, `management_endpoint`,
  `introspection_endpoint`, `revocation_endpoint`, `user_access_brand_bundle`,
  `user_access_brand_identifier`.
- Optional: `token_endpoint_auth_methods_supported`, `registration_endpoint`,
  `associated_endpoints` (experimental).
- MUST: `code_challenge_methods_supported` includes `S256` and does not include `plain`.
- Capability strings: `launch-ehr`, `launch-standalone`, `authorize-post`, `client-public`,
  `client-confidential-symmetric`, `client-confidential-asymmetric`, `sso-openid-connect`,
  `context-banner`, `context-style`, `context-ehr-patient`, `context-ehr-encounter`,
  `context-standalone-patient`, `context-standalone-encounter`, `permission-offline`,
  `permission-online`, `permission-patient`, `permission-user`, `permission-v1`,
  `permission-v2`, `smart-app-state`.

<https://hl7.org/fhir/smart-app-launch/STU2.2/conformance.html>

## Authorization request

| Parameter | Level | Notes |
| --------- | ----- | ----- |
| `response_type` | MUST | `code` |
| `client_id` | MUST | |
| `redirect_uri` | MUST | one of the registered URIs |
| `launch` | MUST in EHR launch | the opaque value received on the launch URL; omit in standalone |
| `scope` | MUST | minimum necessary (SHOULD) |
| `state` | MUST | at least 122 bits of entropy, validated on return, tied to the user's session |
| `aud` | MUST | the FHIR base URL the app wants; equals `iss` in EHR launch; server may also accept `resource` |
| `code_challenge` | MUST | PKCE, S256 |
| `code_challenge_method` | MUST | `S256` |

- MUST (server): accept both GET and POST at the authorization endpoint.
- MUST (resource server side of the auth server): check that `aud` is one of its own FHIR
  endpoints before issuing a token for it.
- EHR launch: `iss` (the EHR's FHIR base) and `launch` arrive on the app's launch URL. The
  app uses `iss` for discovery. Practice: allowlist `iss` values the app is registered with.
- Practice: open redirectors are out; never forward to a URL taken from the request.

<https://hl7.org/fhir/smart-app-launch/STU2.2/app-launch.html>

## Token request (authorization code)

- Form-encoded POST: `grant_type=authorization_code`, `code`, `redirect_uri` (same as in the
  authorization request), `code_verifier`.
- Public client: send `client_id`, no authentication.
- Confidential client: authenticate; asymmetric preferred, symmetric (client secret, HTTP
  Basic) allowed.
- Codes are short-lived (about a minute).

## Token response

| Field | Level |
| ----- | ----- |
| `access_token` | required |
| `token_type` | required, `Bearer` |
| `scope` | required; may differ from the request |
| `expires_in` | recommended |
| `id_token` | when `openid` was requested and granted |
| `refresh_token` | optional |
| `patient`, `encounter` | when context was requested and established (string ids) |
| `fhirContext` | array of objects with `reference`, `canonical` or `identifier` (+ `type`, `role`) |
| `need_patient_banner` | boolean |
| `smart_style_url` | URL (experimental) |
| `intent` | free string agreed between app and EHR |
| `tenant` | opaque organization id |
| `authorization_details` | experimental, multi-server grants |

- MUST (server): `Cache-Control: no-store` and `Pragma: no-cache` on the response.
- SHOULD: access token lifetime one hour or less.
- SHOULD (client): examine granted scopes and adapt.

## Scopes

- v2 form: `patient|user|system` `/` resource type or `*` `.` permissions, optional
  `?param=value`. Permissions are a subset of `c r u d s` in that order. `r` covers read,
  vread and history on an instance; `s` covers search and type/system history; `u` includes
  patch.
- v1 equivalence: `.read` = `.rs`, `.write` = `.cud`, `.*` = `.cruds`. Servers SHOULD
  advertise `permission-v1` if they accept v1.
- `*` as the resource type means every type, including ones added later.
- Query filters: e.g. `?category=<system>|<code>`. Modifiers, chaining and `_filter` in scopes
  are experimental; no parameter is mandatory yet.
- Launch context: `launch` (EHR launch), `launch/patient`, `launch/encounter` (hints in EHR
  launch, SHOULD be honored in standalone). If a `patient/` scope is granted, the server MUST
  establish a patient in context.
- Identity: `openid` + `fhirUser`. `fhirUser` claim is a URL to a Patient, Practitioner,
  PractitionerRole, RelatedPerson or Person. Validate the `id_token` as OIDC requires.
- Refresh: `offline_access` (survives the user going offline), `online_access` (only while the
  user stays online).
- Servers may grant a subset, different scopes, or none.

<https://hl7.org/fhir/smart-app-launch/STU2.2/scopes-and-launch-context.html>

## Refresh

- Request: `grant_type=refresh_token`, `refresh_token`, optional `scope` (must be a subset of
  the original grant; omitted means the original grant). Confidential clients authenticate.
- Response: `access_token`, `token_type`, `expires_in`, `scope` required; `refresh_token`
  optional. If a new one comes back, the client SHOULD drop the old one and keep the new one.
- Refresh token is bound to the same `client_id`.
- Which clients get refresh tokens is server policy.

## Client protection (app side)

- Tokens and secrets go only to authenticated servers over TLS.
- No bearer tokens in clear-text cookies; keep tokens in app-specific storage, not
  system-wide discoverable places (SHOULD).
- Do not send the access token to another resource server named in a FHIR resource.
- Public clients: assume any embedded secret can be extracted.

## Asymmetric client authentication (private_key_jwt)

- Registration: JWKS URL (strongly preferred; TLS, no auth to fetch; client SHOULD send
  `Cache-Control`) or JWKS inline (discouraged). Server MUST support both.
- Each JWK: `kty`, `kid`, public values only (`n`, `e` for RSA; `crv`, `x`, `y` for EC).
- Algorithms: clients MUST support RS384 and ES384; servers MUST verify at least one of them.
- Header: `alg`, `kid` (unique in the set), `typ` = `JWT`, optional `jku` that MUST match the
  registered JWKS URL.
- Claims: `iss` = `sub` = client_id, `aud` = token endpoint URL, `exp` no more than 5 minutes
  ahead, unique `jti`. One-time use.
- Request: `client_assertion_type=urn:ietf:params:oauth:client-assertion-type:jwt-bearer`,
  `client_assertion=<jwt>`.
- Server validation: RFC 7523 section 3; reject reused `jti` for the same `iss` within the max
  lifetime; client_id known and equal to `iss`; `jku` (if any) equals registered URL; pick
  exactly one key by `kid` with `kty` matching `alg`; verify signature; MUST NOT cache JWKS
  beyond its `Cache-Control`; return `invalid_client` on any failure.

<https://hl7.org/fhir/smart-app-launch/STU2.2/client-confidential-asymmetric.html>

## Backend Services

- Client MUST register using asymmetric authentication.
- Token request: `grant_type=client_credentials`, `scope`, `client_assertion_type`,
  `client_assertion`.
- Scopes: `system/` expected; `user/` or `patient/` only by out-of-band agreement.
- Response: `access_token`, `token_type` (`bearer`), `expires_in`, `scope` required.
  `expires_in` SHOULD NOT exceed 300; tokens MUST be short-lived.
- Refresh tokens SHOULD NOT be issued.

<https://hl7.org/fhir/smart-app-launch/STU2.2/backend-services.html>

## Other pages

- Symmetric client authentication:
  <https://hl7.org/fhir/smart-app-launch/STU2.2/client-confidential-symmetric.html>
- Token introspection: <https://hl7.org/fhir/smart-app-launch/STU2.2/token-introspection.html>
