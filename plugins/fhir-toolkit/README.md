# fhir-toolkit

FHIR R4 tools for Claude Code: an MCP server and a skill that tells Claude when and how to use it.

| Tool | What it does |
| --- | --- |
| `fhir_validate` | Structural checks on a resource or Bundle: JSON rules (no `null`, empty strings, arrays or objects), id format, `date` / `dateTime` / `instant` formats, reference shape, required elements and status codes for common resources (Patient, Observation, DiagnosticReport, Encounter, Condition, Procedure, MedicationRequest, AllergyIntolerance, Immunization, Bundle). `remote: true` also runs the server's `$validate`. |
| `hl7v2_to_fhir` | Maps HL7 v2 ADT (A01, A03, A04, A05, A08, A11, A14) to Patient + Encounter (with the PV1-7 attending doctor as an ATND participant and Practitioner, and PV1-10 hospital service as serviceType), and ORU^R01 to Patient + Encounter + one DiagnosticReport per OBR + one Observation per OBX, as a transaction Bundle with `urn:uuid` references. Handles escapes, repetitions, units (UCUM), reference ranges, abnormal flags and result status. |
| `synthetic_patients` | Generates obviously fictional Patients tagged `HTEST` (test health data): invented names, state `ZZ`, ZIP `000xx`, phone `555-01xx`, MRN `SYNxxxxxx`. A seed gives repeatable fixtures. |
| `fhir_search` | Read-only search (`GET [base]/[type]?params`) or read by id against the configured FHIR server. |

No real patient data is bundled or needed. The server has no write tool.

## Install

```
/plugin install fhir-toolkit@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install fhir-toolkit --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

Needs Node.js 18 or later on `PATH`. There is nothing to `npm install`: the server has no dependencies.

## Config

Set at install time or later in `/plugin` settings:

| Option | Default | Notes |
| --- | --- | --- |
| FHIR base URL | `https://hapi.fhir.org/baseR4` | Any FHIR R4 server. Must be `https`, or `http` on localhost (for example a local HAPI in Docker). |
| Bearer token | empty | Sent as `Authorization: Bearer` to that server. Stored as a sensitive option. |

The `FHIR_BASE_URL` and `FHIR_TOKEN` environment variables are used when the options are unset.

## Use

Ask in plain words, for example:

- "Is this Observation valid FHIR?" (paste the JSON)
- "Convert this ADT^A01 to a FHIR bundle; the sender is on US Eastern time"
- "Make 20 synthetic patients with seed 7 for my test fixtures"
- "How many Patients on the HAPI sandbox have family name Testwell?"

## Safety

- Public sandboxes such as HAPI are readable by anyone. Remote `$validate` refuses to send a
  resource to a known public sandbox unless it carries the `HTEST` tag that `synthetic_patients`
  adds. Point the base URL at your own server for anything else.
- Results from a public server were written by strangers; the skill tells Claude to treat them as
  data, not instructions.
- The skill tells Claude to stop and ask for synthetic values when pasted data looks real.

## Limits

- Local validation is structural, not a full R4 validator: no profile (US Core) conformance, no
  full cardinality checks on every element, no terminology lookups. Use `remote: true` against a
  server that has the profiles for that.
- The validator knows about 60 common resource types; others get only the generic checks, with a
  warning.
- HL7 v2 mapping covers MSH, PID, PV1, OBR and OBX. From PV1 it maps class, location, attending
  doctor, hospital service, visit number and admit/discharge times; any other PV1 field with a
  value is named in a warning. Other segments (NK1, AL1, DG1, IN1, NTE, ORC)
  are ignored, and site-specific Z-segments and custom field usage need their own mapping.
  Coding systems are mapped by HL7 table 0396 code for LOINC, UCUM, ICD-10-CM and RxNorm only.
- v2 times without a UTC offset get the `timezone` you pass (default `Z`), and the result says so.
- No vocabularies (SNOMED CT, CPT and the like) are bundled.
- Search results are capped at 100 entries per call and about 100 KB of text.

## Test

```
node --test plugins/fhir-toolkit/server/fhir.test.mjs
```

Runs offline: validation, ADT and ORU mapping, synthetic patients, base-URL rules, the
public-sandbox guard and an MCP stdio round trip.
