# terminology

Medical code lookups for Claude Code: an MCP server and a skill that tells Claude to look codes up
instead of writing them from memory.

| Tool | Vocabulary | Source |
| --- | --- | --- |
| `icd10cm_search` | ICD-10-CM diagnosis codes, by words or code prefix | [NLM Clinical Tables](https://clinicaltables.nlm.nih.gov/) |
| `loinc_search` | LOINC codes (tests, panels, observations), by words or LOINC number | NLM Clinical Tables |
| `rxnorm_search` | RxNorm concepts by approximate name, or one concept by RxCUI, with term type (IN, SCD, SBD...) | [NLM RxNav](https://lhncbc.nlm.nih.gov/RxNav/) |
| `licensed_lookup` | SNOMED CT or CPT, by code (`CodeSystem/$lookup`) or text (`ValueSet/$expand`) | Only a FHIR terminology server you configure |

The free vocabularies need no key or account. **No licensed content (SNOMED CT, CPT) is bundled**,
and `licensed_lookup` refuses until you configure a server and list the systems you are licensed
for.

## Install

```
/plugin install terminology@seventy-five-ai
```

Needs Node.js 18 or later on `PATH`. There is nothing to `npm install`: the server has no
dependencies.

## Config

All options are optional. Leave them empty to use only ICD-10-CM, LOINC and RxNorm.

| Option | Notes |
| --- | --- |
| Licensed FHIR terminology server | Base URL of a FHIR R4 terminology server that serves SNOMED CT and/or CPT under your license. Must be `https`, or `http` on localhost. |
| Licensed systems | `snomed`, `cpt` or both, comma separated. Listing a system confirms you hold its license; unlisted systems stay refused even if the server has them. |
| Terminology server bearer token | Sent as `Authorization: Bearer` to that server only. Stored as a sensitive option. |

The `TERMINOLOGY_FHIR_URL`, `TERMINOLOGY_LICENSED_SYSTEMS` and `TERMINOLOGY_FHIR_TOKEN` environment
variables are used when the options are unset.

## Use

- "What is the ICD-10-CM code for type 2 diabetes with hyperglycemia?"
- "Find the LOINC code for hemoglobin A1c in blood"
- "RxCUI for lisinopril 10 mg oral tablet"
- "What does 718-7 mean?"

## Limits

- Searches send your query words to NLM's public APIs. Search for clinical concepts only; never
  include patient details.
- Clinical Tables returns up to 50 matches per call, RxNorm up to 25 unique concepts (one extra
  request per concept for its name and term type). RxNav asks clients to stay under 20 requests per
  second per IP address.
- ICD-10-CM is the current US release that Clinical Tables serves; no historical versions, no
  ICD-10-PCS, no ICD-10 (WHO).
- LOINC results include deprecated codes, marked "Deprecated" in the name.
- RxNorm search uses RxNav's approximate match on active RxNorm concepts; no NDC lookup or drug
  interaction checks.
- `licensed_lookup` relies on the server supporting `CodeSystem/$lookup` and implicit value sets
  (`<system>?fhir_vs`) for `$expand`. The CPT system URI used is `http://www.ama-assn.org/go/cpt`.
- Codes help with coding work; billing and clinical use still need a qualified coder's review.

## Test

```
node --test plugins/terminology/server/terminology.test.mjs
```

Runs offline with a fake `fetch`: result mapping, input checks, the license guard (no network call
without config), FHIR `$lookup`/`$expand` with the token, and an MCP stdio round trip. Set `LIVE=1`
to also query the real NLM APIs.
