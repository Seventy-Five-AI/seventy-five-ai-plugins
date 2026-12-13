# Bulk Data export protocol, step by step

Our own summary of Bulk Data Access IG 3.0.0 (STU 3). Where this file and the official page
disagree, the official page wins: https://hl7.org/fhir/uv/bulkdata/STU3/export.html

All examples are synthetic. Hosts use `example.org`; patients are fictional and tagged
`HTEST`.

## 1. Kick-off request

### Endpoints

| Level | Endpoint | OperationDefinition canonical |
| --- | --- | --- |
| System | `GET [base]/$export` | `http://hl7.org/fhir/uv/bulkdata/OperationDefinition/export` |
| All patients | `GET [base]/Patient/$export` | `http://hl7.org/fhir/uv/bulkdata/OperationDefinition/patient-export` |
| Group | `GET [base]/Group/[id]/$export` | `http://hl7.org/fhir/uv/bulkdata/OperationDefinition/group-export` |

GET is required for servers. POST with a FHIR `Parameters` body is optional for servers.

Patient and Group level use the Patient compartment as the guide to which resource types to
return, and should include the Patient resources themselves. Supporting resources outside the
compartment (Practitioner, Organization, Location, Medication) may be added for context.
A server that offers Group export should also allow reading and searching Group, so clients
can find a Group by `identifier`.

### Headers

| Header | Value | Notes |
| --- | --- | --- |
| `Accept` | `application/fhir+json` | Format of any OperationOutcome. Client should send it. |
| `Prefer` | `respond-async` | Client should send it. Optionally `respond-async,separate-export-status` (STU 3). |
| `Prefer` | `handling=lenient` | Asks the server to ignore unsupported parameters instead of failing. |
| `Authorization` | `Bearer <token>` | When the server uses SMART Backend Services. |

### Parameters

"Server" is whether a server must support it; "client" is whether a client must send it.

| Parameter | Server | Client | Type | Meaning |
| --- | --- | --- | --- | --- |
| `_outputFormat` | required | optional | string | Default `application/fhir+ndjson`; also accept `application/ndjson` and `ndjson`. |
| `_since` | required | optional | instant | Changed after this time (last-updated based). |
| `_until` | optional | optional | instant | Changed before this time. New in STU 3. |
| `_type` | optional | optional | comma list of types | Only these types. |
| `_elements` | optional, experimental | optional | comma list | Trim to listed top-level elements; mark trimmed resources with the `SUBSETTED` tag. |
| `patient` | optional | optional | Reference, POST only | Limit to these patients. Not for system level. |
| `includeAssociatedData` | optional, experimental | optional | comma list | `LatestProvenanceResources`, `RelevantProvenanceResources`, or server `_custom` values. |
| `_typeFilter` | optional | optional | search query string | Per-type filter; see below. |
| `organizeOutputBy` | optional | optional | resource type | Group output into per-resource blocks (STU 3). |
| `allowPartialManifests` | optional | optional | boolean | Allow paged / early manifests (STU 3). |

Server behaviour when it cannot honour a parameter: error + OperationOutcome so the client can
retry without it; with `Prefer: handling=lenient` it may run the export anyway and note each
ignored parameter in the error file.

Provenance default: without `includeAssociatedData` (or if unsupported), the server includes
all available Provenance whose target is in scope, unless `_type` excludes Provenance.

### `_typeFilter` details

- Value is `ResourceType?search-params`, URL-encoded when it travels in a query string.
- Repeating it for one type is a logical OR. Different types are filtered independently.
- Only one resource type per query; no system-wide or compartment searches.
- `_include`, `_revinclude`, `_sort`, `_count`, `_elements` are not allowed inside it.
- Chained parameters are experimental.
- Servers should list `_typeFilter`-usable search parameters in the CapabilityStatement.
- Clients treat it as a hint: a server may ignore it, so filter again on the client if exactness
  matters.

Example (newlines added for reading):

```
GET [base]/Patient/$export
  ?_type=MedicationRequest,Observation
  &_typeFilter=MedicationRequest%3Fstatus%3Dactive
  &_typeFilter=Observation%3Fcategory%3Dlaboratory
```

### Logical processing order (server)

1. Start from everything available for export.
2. Drop what the client is not authorized for (scopes plus business rules).
3. Group export: drop patients not in the Group (and not in `patient`, when given).
4. Drop types not in `_type`.
5. Drop resources outside `_since` / `_until` (Group exception for newly added members, when
   documented).
6. For each type with `_typeFilter` queries, keep resources matching at least one.
7. Add associated data (`includeAssociatedData`), then context resources.

### Kick-off responses

| Outcome | Status | Headers | Body |
| --- | --- | --- | --- |
| Accepted | 202 | `Content-Location: <absolute status URL>`; `Preference-Applied` if `separate-export-status` honoured | optional OperationOutcome |
| Rejected | 4xx / 5xx | `Content-Type: application/fhir+json` | OperationOutcome (required) |
| Busy (one job per client) | 429 | `Retry-After` | optional OperationOutcome |

### POST kick-off (synthetic)

```http
POST /fhir/Group/htest-cohort-1/$export HTTP/1.1
Host: fhir.example.org
Accept: application/fhir+json
Prefer: respond-async
Content-Type: application/fhir+json
Authorization: Bearer <token>

{"resourceType":"Parameters","parameter":[
  {"name":"_type","valueString":"Patient,Condition,Observation"},
  {"name":"_since","valueInstant":"2026-01-01T00:00:00Z"},
  {"name":"patient","valueReference":{"reference":"Patient/htest-0001"}},
  {"name":"patient","valueReference":{"reference":"Patient/htest-0002"}}
]}
```

## 2. Status request

`GET <status URL>`, client sends `Accept: application/json`.

| State | Default status | With `separate-export-status` | Headers | Body |
| --- | --- | --- | --- | --- |
| In progress | 202 | 200 + `X-Export-Status: 202 Accepted` | `X-Progress` (optional, < 100 chars), `Retry-After` (should) | none, or a partial manifest when `allowPartialManifests=true` |
| Failed | 4xx / 5xx | 200 + `X-Export-Status: <4xx/5xx>` | `Content-Type: application/fhir+json` | OperationOutcome (should) |
| Complete | 200 | 200 + `X-Export-Status: 200 OK` | `Content-Type: application/json`, `Expires` (should) | manifest |
| Polling too fast | 429 | 429 | `Retry-After` | optional OperationOutcome |
| Deleted / unknown | 404 | 404 | `Content-Type: application/fhir+json` | OperationOutcome |

- `Retry-After` is either delta-seconds (`120`) or an HTTP date
  (`Fri, 31 Dec 2027 23:59:59 GMT`). Clients must parse both.
- A temporary problem answering the poll (not a job failure) uses a transient IssueType code
  (`transient`, `lock-error`, `no-store`, `exception`, `timeout`, `throttled`, `incomplete`)
  so the client knows to retry.
- Partial success (some resources failed) is a complete 200 with entries in `error`.
- A server that keeps polling too fast may terminate the session with 429.

## 3. The manifest (complete status body)

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `transactionTime` | yes | instant | Cut-off of the export; use as next `_since`. Server may need to wait for in-flight transactions before starting. |
| `request` | yes | string | Full kick-off URL (POST: without the body parameters). |
| `requiresAccessToken` | yes | boolean | `true` when files are protected by the same OAuth bearer token. |
| `outputOrganizedBy` | when `organizeOutputBy` was used | string | Echo of that parameter. |
| `output` | yes | array | One item per file: `url` (absolute), `type` (unless organized by), optional `count`, `continuesInFile`. Empty array when nothing matched. |
| `deleted` | no | array | Files of transaction Bundles with DELETE entries (mainly for `_since` exports). |
| `error` | yes | array | Files of OperationOutcome NDJSON; empty array when none. |
| `link` | no | array | One `{ "relation": "next", "url": ... }` with partial manifests. |
| `extension` | no | object | Server-specific additions; allowed at root and inside items. |

### Synthetic complete-status example

```http
HTTP/1.1 200 OK
Content-Type: application/json
Expires: Sat, 02 Jan 2027 12:00:00 GMT
```

```json
{
  "transactionTime": "2027-01-01T12:00:00Z",
  "request": "https://fhir.example.org/fhir/Patient/$export?_type=Patient,Observation&_since=2026-12-01T00:00:00Z",
  "requiresAccessToken": true,
  "output": [
    { "type": "Patient", "url": "https://files.example.org/bulk/9f2c1e7a/Patient-1.ndjson", "count": 2 },
    { "type": "Observation", "url": "https://files.example.org/bulk/9f2c1e7a/Observation-1.ndjson", "count": 3 }
  ],
  "deleted": [
    { "type": "Bundle", "url": "https://files.example.org/bulk/9f2c1e7a/deleted-1.ndjson" }
  ],
  "error": [
    { "type": "OperationOutcome", "url": "https://files.example.org/bulk/9f2c1e7a/error-1.ndjson" }
  ]
}
```

### Synthetic NDJSON lines

`Patient-1.ndjson` (one resource per line):

```
{"resourceType":"Patient","id":"htest-0001","meta":{"tag":[{"system":"http://terminology.hl7.org/CodeSystem/v3-ActReason","code":"HTEST"}]},"name":[{"family":"Testpatient","given":["Alpha"]}],"gender":"female","birthDate":"1980-01-01","address":[{"state":"ZZ","postalCode":"00001"}],"telecom":[{"system":"phone","value":"555-0101"}]}
{"resourceType":"Patient","id":"htest-0002","meta":{"tag":[{"system":"http://terminology.hl7.org/CodeSystem/v3-ActReason","code":"HTEST"}]},"name":[{"family":"Testpatient","given":["Bravo"]}],"gender":"male","birthDate":"1975-06-15","address":[{"state":"ZZ","postalCode":"00002"}],"telecom":[{"system":"phone","value":"555-0102"}]}
```

`error-1.ndjson`:

```
{"resourceType":"OperationOutcome","issue":[{"severity":"warning","code":"not-supported","diagnostics":"_typeFilter on Observation ignored (handling=lenient): search parameter 'value-quantity' not supported for export"}]}
{"resourceType":"OperationOutcome","issue":[{"severity":"error","code":"forbidden","diagnostics":"Some resources were withheld by access policy"}]}
```

`deleted-1.ndjson`:

```
{"resourceType":"Bundle","type":"transaction","entry":[{"request":{"method":"DELETE","url":"Observation/htest-obs-0042"}}]}
```

### Partial manifests and `organizeOutputBy` (STU 3, optional)

- `allowPartialManifests=true`: the server may return a manifest with the files ready so far
  in a 202 in-progress response, and may page with `link[next]`. A returned manifest never
  changes afterwards except to add `link` or refresh expired URLs, and listed files never
  change. Linked manifests repeat every field except `output`, `deleted` and `link`.
- `organizeOutputBy=Patient`: each file holds blocks; each block starts with a
  `Parameters` resource with a `header` parameter referencing the Patient, then that Patient,
  then the resources that reference it. `type` is omitted from `output` items; a block split
  across files repeats the header and the item carries `continuesInFile`.

## 4. File download

- `GET <output url>` with `Accept: application/fhir+ndjson` (optional) and
  `Accept-Encoding: gzip` (should).
- `requiresAccessToken: true`: send `Authorization: Bearer <token>`; the token's scopes must
  cover the exported data.
- `requiresAccessToken: false` (no other auth extension on the item): the URL is a
  capability URL; send **no** token. It expires on a backend-services-token timescale.
- Success: 200, `Content-Type: application/fhir+ndjson`, `Content-Encoding: gzip` if
  compressed. Error: 4xx/5xx.
- Links expired? Re-fetch the manifest; the server may hand out fresh URLs and a new `Expires`.
- The server should not delete a file mid-download even if `Expires` passed.

## 5. Delete (cancel or clean up)

`DELETE <status URL>` -> 202 (optional OperationOutcome). Errors are 4xx/5xx with an
OperationOutcome. Afterwards every request to the status URL gets 404 + OperationOutcome.

## 6. Group membership pattern (incremental cohort pulls)

1. First pull: `Group/[id]/$export`; keep the patient ids and `transactionTime`.
2. Later: `Group/[id]/$export?_type=Patient&_elements=id` to get the current members.
3. New members: `POST Group/[id]/$export` with a `patient` parameter per new member (full
   history for them).
4. Changes for everyone: `Group/[id]/$export?_since=<previous transactionTime>`. Overlap with
   step 3 is expected; de-duplicate on `resourceType/id` + `meta.lastUpdated`.

## 7. Client polling loop (sketch)

```js
// Sketch, Node 18+ (global fetch). getToken() returns a fresh backend-services token.
async function runExport(kickoffUrl, getToken, { maxWaitMs = 6 * 3600e3 } = {}) {
  const res = await fetch(kickoffUrl, {
    headers: { Accept: 'application/fhir+json', Prefer: 'respond-async',
               Authorization: `Bearer ${await getToken()}` },
  });
  if (res.status !== 202) throw new Error(`kick-off ${res.status}: ${await res.text()}`);
  const statusUrl = res.headers.get('content-location');
  if (!statusUrl) throw new Error('kick-off: no Content-Location');

  const deadline = Date.now() + maxWaitMs;
  let delay = 2000;
  while (Date.now() < deadline) {
    const s = await fetch(statusUrl, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${await getToken()}` },
    });
    if (s.status === 200) return s.json();                        // manifest
    if (s.status !== 202 && s.status !== 429) {
      throw new Error(`export failed ${s.status}: ${await s.text()}`); // OperationOutcome
    }
    console.log('progress:', s.headers.get('x-progress') ?? 'in progress');
    delay = retryAfterMs(s.headers.get('retry-after')) ?? Math.min(delay * 2, 300e3);
    await new Promise(r => setTimeout(r, delay));
  }
  await fetch(statusUrl, { method: 'DELETE', headers: { Authorization: `Bearer ${await getToken()}` } });
  throw new Error('export timed out; cancelled');
}

function retryAfterMs(v) {
  if (!v) return null;
  if (/^\d+$/.test(v.trim())) return Number(v) * 1000;            // delta-seconds
  const t = Date.parse(v);                                         // HTTP date
  return Number.isNaN(t) ? null : Math.max(0, t - Date.now());
}
```

Download step: for each `output`, `error` and `deleted` item, send the token only when
`requiresAccessToken` is true, stream the body line by line (never `JSON.parse` the whole
file), parse each non-empty line as one resource, and record the item `type` and `count` to
check against. Process `error` files every time, even on a 200. Persist `transactionTime` only
after every file loaded.
