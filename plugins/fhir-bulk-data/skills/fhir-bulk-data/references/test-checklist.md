# Bulk Data test checklist

Each row is one test. Automate them against a server loaded with synthetic patients only
(`HTEST`-tagged, state `ZZ`, phones `555-01xx`). "MUST" rows map to SHALL statements in the IG;
"SHOULD" rows are strong recommendations a reviewer will still flag.

Record results as: test id, pass/fail, the request sent, the status and headers received.

## Server: kick-off

| Id | Test | Expected |
| --- | --- | --- |
| K1 | `GET [base]/Patient/$export` with `Accept: application/fhir+json`, `Prefer: respond-async`, valid token | MUST: 202, absolute `Content-Location` |
| K2 | Same for `[base]/Group/[id]/$export` on a Group the client may read | MUST (if Group export offered): 202 |
| K3 | Same for `[base]/$export` | MUST (if system export offered): 202 |
| K4 | Kick-off with no token / expired token / token without scopes for the requested types | 401 or 403 with OperationOutcome; no job created |
| K5 | Group export on a Group the client may not read | refused (403/404) with OperationOutcome |
| K6 | Group id that does not exist | 404 with OperationOutcome |
| K7 | `_outputFormat` = `application/fhir+ndjson`, `application/ndjson`, `ndjson` | MUST: all three accepted |
| K8 | `_outputFormat=text/csv` (unsupported) | 400 with OperationOutcome |
| K9 | `_type=Patient,Observation` | output holds only those types |
| K10 | `_type=Patient&_type=Observation` (repeated) | MUST: same as K9 |
| K11 | `_type=NotAType` | 400 with OperationOutcome; with `Prefer: handling=lenient`, may run and report it in `error` |
| K12 | `_since=<instant>` | only resources with `meta.lastUpdated` after it (plus documented exceptions) |
| K13 | `_since=2026-13-45` (bad instant) | 400 with OperationOutcome |
| K14 | `_typeFilter=Observation%3Fcategory%3Dlaboratory` | only lab Observations, other types unaffected; or an error if unsupported |
| K15 | Two `_typeFilter`s for one type | union (OR) of both |
| K16 | `_typeFilter` containing `_include` | rejected (or ignored under lenient, noted in `error`) |
| K17 | Unsupported parameter (`_elements`, `includeAssociatedData`, `organizeOutputBy`) without lenient | 400 with OperationOutcome |
| K18 | Second kick-off while one is running, if the server limits concurrency | 429 with `Retry-After` |
| K19 | POST kick-off with `Parameters` body, if POST is offered | 202; `patient` parameter limits output to those patients |
| K20 | `patient` naming a patient not in the Group | error with OperationOutcome |
| K21 | Response never returns data inline | no resources in the 202 body |

## Server: status

| Id | Test | Expected |
| --- | --- | --- |
| S1 | Poll while running | 202; `Retry-After` present (SHOULD); `X-Progress` under 100 chars if present |
| S2 | Poll faster than `Retry-After` repeatedly | SHOULD: 429 with `Retry-After` |
| S3 | Poll after completion | MUST: 200, `Content-Type: application/json`, manifest body; `Expires` (SHOULD) |
| S4 | Manifest has `transactionTime`, `request`, `requiresAccessToken`, `output`, `error` | MUST: all present, correct types; `output`/`error` are arrays even if empty |
| S5 | Every `output[].url` absolute; `type` set on each item (no `organizeOutputBy`) | MUST |
| S6 | Status URL polled by a different client, or with no token, when `requiresAccessToken` model is OAuth | refused |
| S7 | Job that fails | 4xx/5xx with OperationOutcome |
| S8 | Partial success (some data withheld) | 200 and at least one `error` file |
| S9 | Status URL is not guessable | random id (UUID or longer), not sequential |
| S10 | `Prefer: respond-async,separate-export-status`, if supported | kick-off echoes `Preference-Applied`; polls return 200 with `X-Export-Status` |

## Server: files

| Id | Test | Expected |
| --- | --- | --- |
| F1 | Download each `output` file with token (`requiresAccessToken: true`) | 200, `Content-Type: application/fhir+ndjson` |
| F2 | Same without token | 401/403 |
| F3 | Each file: every non-empty line parses as one JSON resource of the item's `type`; no array wrapper, no pretty printing | MUST |
| F4 | Line count equals `count`, when `count` is given | equal |
| F5 | Only the latest version of each resource; no duplicates of `resourceType/id` across files | MUST |
| F6 | Nothing the client's scopes do not cover | MUST |
| F7 | Patient/Group export: every patient-compartment resource belongs to an in-scope patient | MUST |
| F8 | `Accept-Encoding: gzip` | either plain, or gzip with `Content-Encoding: gzip` |
| F9 | `error` files contain only OperationOutcome lines | MUST |
| F10 | `deleted` files: transaction Bundles, each entry `request.method=DELETE` and `request.url` set; none of those ids in `output` | MUST |
| F11 | `requiresAccessToken: false`: URL works with no token, expires within minutes | MUST |
| F12 | Attachments with `url`: absolute, reachable with the same access rule | MUST |
| F13 | `transactionTime`: a resource updated after it does not appear | SHOULD not appear |
| F14 | Files gone after `Expires` (or after DELETE), but not mid-download | server policy |

## Server: delete

| Id | Test | Expected |
| --- | --- | --- |
| D1 | DELETE status URL while running | 202 |
| D2 | Poll after D1 | MUST: 404 with OperationOutcome |
| D3 | DELETE after completion | 202; files may be removed |
| D4 | DELETE by a different client | refused |

## Server: auth (SMART Backend Services)

| Id | Test | Expected |
| --- | --- | --- |
| A1 | Token request with valid RS384 or ES384 signed JWT, `grant_type=client_credentials` | 200, `token_type: bearer`, `expires_in` <= 300, `scope`, no `refresh_token` |
| A2 | JWT with `exp` more than 5 minutes ahead | `invalid_client` (or `invalid_grant`) |
| A3 | Replay the same `jti` | rejected |
| A4 | `aud` not the token URL | rejected |
| A5 | `iss` / `sub` not the registered `client_id` | rejected |
| A6 | Unknown `kid`, or signed with an unregistered key | rejected |
| A7 | `jku` not registered | rejected |
| A8 | Scope wider than pre-authorized | narrowed in the response `scope`, or refused |
| A9 | `.well-known/smart-configuration` lists `token_endpoint`, `private_key_jwt`, signing algs | present |
| A10 | Expired access token on status and file requests | 401 |

## Server: capability

| Id | Test | Expected |
| --- | --- | --- |
| C1 | CapabilityStatement lists each supported export operation with its OperationDefinition canonical | MUST |
| C2 | Lists exportable resource types and `_typeFilter` search parameters | SHOULD |
| C3 | Types readable but not exportable carry `operation-not-supported` | SHOULD |

## Client

| Id | Test (against a mock server) | Expected client behaviour |
| --- | --- | --- |
| L1 | Kick-off | sends `Accept: application/fhir+json` and `Prefer: respond-async` |
| L2 | Kick-off returns 4xx with OperationOutcome | surfaces the issue text; does not poll |
| L3 | Status returns `Retry-After: 30` | waits about 30 s before the next poll |
| L4 | Status returns `Retry-After: <HTTP date>` | waits until that time |
| L5 | No `Retry-After` | exponential backoff with a ceiling |
| L6 | Status returns 429 | backs off; does not treat it as failure |
| L7 | Status returns 5xx with a transient issue code | retries |
| L8 | Status returns 5xx with a non-transient code | stops, reports, does not re-kick-off in a loop |
| L9 | Token expires mid-export | gets a new token and continues |
| L10 | `requiresAccessToken: false` | sends no `Authorization` header to file URLs |
| L11 | `requiresAccessToken: true` | sends the bearer token to file URLs, never to other hosts' references inside resources |
| L12 | gzip and plain files | both decoded |
| L13 | Large file (synthetic, 1 GB) | streamed line by line; memory stays flat |
| L14 | `error` array non-empty on a 200 | errors read and reported |
| L15 | `deleted` entries | matching records removed downstream |
| L16 | Next run | uses previous `transactionTime` as `_since`; saved only after all files loaded |
| L17 | Expired file URL (403/404) | re-fetches the manifest once for fresh URLs |
| L18 | Overall timeout | sends DELETE to the status URL and stops |
| L19 | Server ignores `_typeFilter` | client still filters or tolerates extra rows |
| L20 | Logs | no resource content, tokens or signed URLs |

## Running the Inferno Bulk Data test kit locally

The open-source Inferno Bulk Data Access test kit
(https://github.com/inferno-framework/bulk-data-test-kit) covers export for IG v1.0.1 and
v2.0.0; it does not test the optional STU 3 additions (`_until`, `organizeOutputBy`, partial
manifests). The ONC (g)(10) certification kit
(https://github.com/onc-healthit/onc-certification-g10-test-kit) includes bulk export tests at
the versions that program allows.

1. Clone the kit, run `setup.sh`, then `run.sh` (Docker required); open `http://localhost`.
2. Inferno runs in Docker, so `localhost` inside it is not the host. Point it at
   `http://host.docker.internal:<port>/fhir` (Docker Desktop) or the host's LAN address.
3. Register Inferno as a backend-services client on the server: give it the JWKS URL or keys
   the kit documents, note the `client_id`, scopes such as `system/*.rs`, and a Group id that
   holds synthetic patients only.
4. Expect TLS-related tests to fail when the server runs on plain HTTP locally; that is a
   setup gap, not a code defect. Use a local TLS proxy if those tests matter.
5. Group the failures by test id, map each to the row above and to the code that serves it,
   fix, and re-run only the failing groups.
