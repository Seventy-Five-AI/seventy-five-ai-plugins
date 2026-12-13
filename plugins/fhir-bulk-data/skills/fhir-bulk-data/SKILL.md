---
name: fhir-bulk-data
description: This skill should be used when building, reviewing, testing or debugging a FHIR Bulk Data Access (Flat FHIR) server or client, for example "implement $export", "add bulk export to our FHIR server", "write a bulk data client", "review this $export handler", "why does my export poll forever", "Group/[id]/$export", "Patient/$export", "NDJSON export", "completion manifest", "requiresAccessToken", "Retry-After on the status endpoint", "_typeFilter", "_since incremental export", "cancel an export with DELETE", "backend services token for bulk export", or ONC (g)(10) bulk export. Covers kick-off at system, Group and Patient level, Prefer respond-async, status polling with Retry-After and X-Progress, the manifest, NDJSON output files, the error file, deleted resources, cancel, file access and SMART Backend Services auth, with a test checklist.
---

# FHIR Bulk Data Access ($export)

Written against **Bulk Data Access IG 3.0.0 (STU 3, published 2025-12-11, FHIR R4 4.0.1)**
and **SMART App Launch 2.2.0** for Backend Services. An STU 4 ballot (4.0.0-ballot,
2026-08) exists; it is not a published standard yet. Before relying on a detail, check which
version the project targets: a certification program or a partner contract can pin an older
release (STU 2 servers are valid STU 3 servers, because STU 3 additions are optional).

Official pages (link to them; never paste their prose into code comments or docs):

- Export: https://hl7.org/fhir/uv/bulkdata/STU3/export.html
- Groups: https://hl7.org/fhir/uv/bulkdata/STU3/group.html
- OperationDefinitions and CapabilityStatement: https://hl7.org/fhir/uv/bulkdata/STU3/artifacts.html
- Backend Services: https://hl7.org/fhir/smart-app-launch/STU2.2/backend-services.html
- Asymmetric client auth: https://hl7.org/fhir/smart-app-launch/STU2.2/client-confidential-asymmetric.html
- Version list: https://hl7.org/fhir/uv/bulkdata/history.html

## The flow in one picture

```
client --(signed JWT)--> token endpoint --> access token (<= 300 s)
client --GET [base]/$export | Patient/$export | Group/[id]/$export
         Accept: application/fhir+json, Prefer: respond-async
       <-- 202 Accepted, Content-Location: <status URL>
client --GET <status URL> (repeat, honour Retry-After)
       <-- 202 + X-Progress + Retry-After          (in progress)
       <-- 4xx/5xx + OperationOutcome              (failed)
       <-- 200 + application/json manifest + Expires (complete)
client --GET each output[].url / error[].url / deleted[].url  (NDJSON)
client --DELETE <status URL>  (cancel, or "done downloading") <-- 202
```

## Choose the task

Identify which of these applies, then follow its section and the matching reference file.

1. **Build or change a server** (FHIR resource server, status endpoint, file server).
2. **Build or change a client** (an app pulling data, a data warehouse loader, a test harness).
3. **Review a change** to either: read the diff against the rules below and the checklist,
   and report findings as `file:line`, the rule, and the fix, most severe first.
4. **Write or run tests**: use `references/test-checklist.md`.

Read the project first: find the operation routes (`$export`), the async job store, the file
writer, the auth middleware and the CapabilityStatement. Reuse the project's existing FHIR
server framework (HAPI, Firely, Microsoft FHIR server, a Node/Python stack) rather than
introducing a new one. Many frameworks already ship a bulk export module; configure and
test it before writing a new one.

## Rules that matter most

These are the points most implementations get wrong. Detail and the full parameter list are
in `references/protocol.md`.

### Kick-off

- Three endpoints: `[base]/$export` (system), `[base]/Patient/$export` (all patients),
  `[base]/Group/[id]/$export` (members of a Group). GET is required on the server; POST with a
  `Parameters` body is optional (and is the only way to send the `patient` parameter).
- Client sends `Accept: application/fhir+json` and `Prefer: respond-async`. A server may reject
  a request without them or treat them as sent; a client should always send both.
- Success is **202 Accepted** with an **absolute** `Content-Location` status URL. Never 200 with
  data, never a relative URL.
- Errors at kick-off are 4xx/5xx **with an OperationOutcome body** (unsupported parameter,
  unknown type, unauthorized Group).
- Unsupported `_type`, `_typeFilter`, `_elements`, `patient`, `organizeOutputBy` or
  `includeAssociatedData` values: return an error with OperationOutcome, unless the client sent
  `Prefer: handling=lenient`, in which case the server may proceed and list each ignored
  parameter as an OperationOutcome in the error file.
- `_outputFormat` defaults to `application/fhir+ndjson`; the server must also accept
  `application/ndjson` and `ndjson`.
- Comma-separated parameters may also be repeated; treat repeats as one comma list.
- To refuse a second concurrent export, answer **429** with `Retry-After`.

### Filters

- `_since` (instant): resources changed after it. `_until` (STU 3, optional): changed before it.
  Both work on last-updated time, not clinical dates. For "encounters in March" use
  `_typeFilter=Encounter?date=...`, not `_since`.
- `_type`: only these types. Omitted means every supported type within the client's scopes.
- `_typeFilter`: a URL-encoded search query per type, for example
  `_typeFilter=MedicationRequest%3Fstatus%3Dactive`. Repeats for the same type are OR'd; each
  type is filtered independently. No `_include`, `_sort` or `_elements` inside it. Clients must
  cope with servers that ignore it.
- Group export with `_since`: the server may also return older data for patients who joined
  the Group after `_since`. If it does, it documents that.

### Status polling

- In progress: **202**, optional `X-Progress` (free text under 100 characters) and
  `Retry-After` (seconds or an HTTP date). Clients back off exponentially and obey
  `Retry-After`; servers answer clients that poll too fast with **429** + `Retry-After`.
- Failed: 4xx/5xx with an OperationOutcome. A temporary polling problem (not a failed job)
  uses a **transient** issue code so the client retries.
- Complete: **200**, `Content-Type: application/json`, should carry `Expires`, body is the
  manifest.
- STU 3 `Prefer: respond-async,separate-export-status`: if supported, the server echoes
  `Preference-Applied`, status responses are 200 and the job state moves to `X-Export-Status`.
- Partial success is still **200**: the problems go into the error files.

### The manifest

Required fields: `transactionTime` (instant), `request` (kick-off URL), `requiresAccessToken`
(boolean), `output` (array; empty when nothing matched), `error` (array; empty when there are
no messages). Optional: `deleted`, `link` (partial manifests), `outputOrganizedBy`,
`extension`. Each `output` item has `url` (absolute) and `type` (one resource type per file,
unless `organizeOutputBy` was used), optional `count`.

- `transactionTime` is the cut-off: everything changed up to and including it is in, nothing
  after it should be. Clients store it and pass it as the next `_since`.
- `requiresAccessToken: true` when the file server checks the same OAuth bearer token as the
  FHIR API. `false` means the URLs are capability URLs (for example pre-signed object-store
  links): the client **must not** send its bearer token to them, and they expire on the same
  short timescale as a backend-services token.
- `error` files are NDJSON of OperationOutcome resources, never mixed into `output`.
- `deleted` files hold transaction Bundles whose entries are `request.method: DELETE` with a
  `request.url` (`Patient/123`). A resource in `deleted` never also appears in `output`.

### Output files

- NDJSON: one complete resource per line, UTF-8, `\n` separated, no pretty printing, no
  wrapping array, no Bundle. `Content-Type: application/fhir+ndjson`.
- Only the latest version of each resource.
- Only resources the client is authorized for; out-of-band policy may withhold more, reported
  in the error file.
- Patient-related `Binary` content goes out as `DocumentReference` with an attachment; an
  attachment `url` must be absolute and reachable with the same access rule as the files.
- Clients send `Accept-Encoding: gzip`; servers may gzip and then set `Content-Encoding`;
  clients must handle both plain and gzip.

### Cancel

`DELETE <status URL>` returns **202**; afterwards the status URL returns **404** with an
OperationOutcome. After completion, a DELETE tells the server the client has finished and the
files can be removed.

### Auth (SMART Backend Services)

- Client registers a JWKS (URL or inline) and gets a `client_id`.
- Token request: `POST` form-encoded to the token endpoint with
  `grant_type=client_credentials`, `scope=system/...`,
  `client_assertion_type=urn:ietf:params:oauth:client-assertion-type:jwt-bearer`,
  `client_assertion=<signed JWT>`.
- The JWT: header `alg` RS384 or ES384, `kid`, optional `jku`; claims `iss` = `sub` =
  `client_id`, `aud` = token URL, `exp` no more than 5 minutes ahead, unique `jti`.
- Server: verifies the signature with the registered key, rejects a reused `jti` within the
  JWT lifetime, checks requested scopes against what the client was pre-authorized for, issues
  a token with `expires_in` of 300 or less, and no refresh token.
- Status and file requests with `requiresAccessToken: true` need a token whose scopes cover
  everything exported. Long exports outlive one token: clients fetch a fresh token per
  request burst rather than expecting a long-lived one.
- Group export: also check the client may read that Group (for example `system/Group.rs`).
- Scopes use SMART v2 syntax (`system/Observation.rs`); accept v1 (`system/*.read`) only if the
  server already does.

### Capability documentation

The CapabilityStatement must list the export operations actually supported (instantiates the
IG's CapabilityStatement, operations by their OperationDefinition canonicals) and should list
exportable types and the search parameters usable in `_typeFilter`. Types readable over REST
but not exportable carry the `operation-not-supported` extension. Server docs should say how
files are split, which supporting resources are added, which formats and
`includeAssociatedData` values are supported, and the Group `_since` behaviour.

## Security review points

- Data scoping: the job filters by the token's scopes and by Group membership **at kick-off**,
  and the job records which client started it. Status and file endpoints check the caller is
  that client (or at least holds equivalent scopes).
- Status URLs and file URLs are unguessable (random job IDs, not sequential integers).
- Capability URLs (`requiresAccessToken: false`) are short-lived and never logged in full.
- Files are removed after `Expires` or a DELETE, but not while a download is in progress.
- No PHI in logs: log job IDs, counts and timings, never resource content or file URLs with
  signatures.
- Export is expensive: rate-limit kick-off per client, run jobs off the transactional
  database where possible, and cap concurrent jobs.
- TLS 1.2 or later on every hop, including the file server.
- A client never follows a resource's absolute reference to another server with its token.

## Test data

Use synthetic data only, visibly fake: names like `Testpatient HTEST`, state `ZZ`, phone
`555-0100` to `555-0199`, MRNs `SYN000001`. Never export from a server holding real patients to
debug a client; never paste real NDJSON into a conversation, a test fixture or an issue.

## Additional resources

- **`references/protocol.md`**: every kick-off parameter with server and client optionality,
  each response by status code, the manifest field by field, a synthetic manifest and NDJSON
  lines, partial manifests and `organizeOutputBy`, and a client polling loop.
- **`references/test-checklist.md`**: server and client test cases, grouped by step, with the
  expected result for each, plus how to run the ONC Inferno Bulk Data test kit against a
  local server.
