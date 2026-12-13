# fhir-bulk-data

A skill for building and reviewing FHIR Bulk Data Access (Flat FHIR) servers and clients: the
`$export` operation and the SMART Backend Services auth that protects it.

The `fhir-bulk-data` skill gives Claude the rules that matter and a test checklist for:

- **Kick-off** at system (`[base]/$export`), all-patient (`Patient/$export`) and Group
  (`Group/[id]/$export`) level, with `Accept: application/fhir+json` and
  `Prefer: respond-async`, GET and optional POST with a `Parameters` body.
- **Parameters**: `_outputFormat`, `_since`, `_until`, `_type`, `_typeFilter`, `_elements`,
  `patient`, `includeAssociatedData`, `organizeOutputBy`, `allowPartialManifests`, and
  `Prefer: handling=lenient`.
- **Status polling**: 202 with `X-Progress` and `Retry-After`, 429 for clients that poll too
  fast, transient vs. fatal errors, `separate-export-status`.
- **The completion manifest**: `transactionTime`, `request`, `requiresAccessToken`, `output`,
  `error`, `deleted`, `link`, and what each means for the client.
- **NDJSON output** files, the error file of OperationOutcomes, deleted-resource Bundles,
  gzip, attachments, file expiry.
- **DELETE to cancel** (and to signal "done downloading").
- **`requiresAccessToken`**: bearer-protected files vs. short-lived capability URLs.
- **SMART Backend Services**: `client_credentials` with a `private_key_jwt` assertion (RS384 or
  ES384), JWT claims, `jti` replay checks, 5-minute tokens, `system/` scopes.
- **Security review points** and a **test checklist** (82 server and client cases) with
  notes on running the Inferno Bulk Data test kit against a local server.

It works on the code in front of it: it reads your FHIR server's routes, job store, file
writer and CapabilityStatement first and prefers the bulk export module your framework
already has.

## Install

```
/plugin install fhir-bulk-data@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install fhir-bulk-data --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

## Use

Ask in plain words, for example:

- "Add Group-level `$export` to our FHIR server, with status polling and NDJSON files on S3"
- "Review this bulk export handler against the Bulk Data spec"
- "Write a client that pulls a nightly `_since` export and loads it into Postgres"
- "Our export client polls forever; here is the status response"
- "Should `requiresAccessToken` be true if we hand out pre-signed URLs?"
- "Give me a test plan for our bulk data server before we run Inferno"

## Version written against

- [FHIR Bulk Data Access IG 3.0.0 (STU 3)](https://hl7.org/fhir/uv/bulkdata/STU3/export.html),
  published 2025-12-11, FHIR R4 (4.0.1). See the
  [version list](https://hl7.org/fhir/uv/bulkdata/history.html); a 4.0.0 ballot (2026-08)
  exists but is not yet a published standard.
- [SMART App Launch 2.2.0, Backend Services](https://hl7.org/fhir/smart-app-launch/STU2.2/backend-services.html)
  and [asymmetric client authentication](https://hl7.org/fhir/smart-app-launch/STU2.2/client-confidential-asymmetric.html).

The skill is our own summary; it does not reproduce HL7 text. The official pages win where
they differ.

## Limits

- Guidance, not a validator or a test runner: it does not execute requests against a server.
  Use it with the [Inferno Bulk Data test kit](https://github.com/inferno-framework/bulk-data-test-kit),
  which tests IG v1.0.1 and v2.0.0, not the optional STU 3 additions.
- Export only. Bulk import and the 4.0.0-ballot Bulk Submit operation are not covered.
- Certification programs (for example ONC (g)(10)) may pin a specific IG version; the skill
  tells Claude to check, but it does not track those program rules.
- Group creation and management are out of scope of the IG and of this skill.
- Examples are synthetic (`HTEST` tag, state `ZZ`, phones `555-01xx`, `example.org` hosts).
  Never test with real patient data.
