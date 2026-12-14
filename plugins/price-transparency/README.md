# price-transparency

Validate US price transparency machine-readable files in Claude Code: an MCP server and a skill
that tells Claude when and how to use it. Two kinds of file:

- **Hospital standard charges** (45 CFR 180.50), against the **CMS template v3.0.0**: JSON,
  CSV tall and CSV wide.
- **Health plan Transparency in Coverage** files, against the **CMS price-transparency-guide
  JSON schema v2.2.1**: in-network rates, allowed amounts and table of contents.

| Tool | What it does |
| --- | --- |
| `hpt_validate` | Detects JSON, CSV tall or CSV wide. Checks the general data elements (hospital name, MRF date, template version, locations, addresses, Type 2 NPIs, license number and state, attester name), the attestation statement text and its true/false value, CSV row 1 and row 3 headers (missing, duplicated, unreplaced `[state]` / `[i]` / `[payer_name]` / `[plan_name]` placeholders, `code\|i` numbering, all nine columns per wide payer and plan), valid values (setting, code type, methodology, drug type of measurement, state), positive numbers, the count of allowed amounts format, and the twelve CMS conditional requirements. Reports the declared template version and flags v2 elements. |
| `tic_validate` | Detects the file kind. Checks required fields, valid values (negotiation arrangement, billing code type, negotiated type, billing class, setting, plan id type, market type), dates, place of service codes (and `CSTM-00`), NPIs as 10-digit numbers, EIN and NPI TIN formats, the schema's conditional rules (professional billing needs `service_code`, `ein` plans need `plan_sponsor_name`, a table of contents entry needs an in-network or allowed amount file), and that every `provider_references` id used in a negotiated rate is defined. |

Both return `valid`, the declared and checked-against versions, errors and warnings with a row
number or JSON path, a count of every issue by code, and summary counts: items, standard charges,
payer-specific charges by type (dollar, percentage, algorithm), distinct payer and plan pairs,
settings, methodologies and code types for hospitals; in-network items, negotiated prices,
provider groups, arrangements, billing classes, reporting plans and file links for health plans.

Every check runs locally. Nothing is sent anywhere. Each tool takes `path` (a local file,
streamed, so a large file stays out of the conversation; `.gz` is decompressed on the fly) or
`text` (for a small file).

## Install

```
/plugin install price-transparency@seventy-five-ai
```

Needs Node.js 18 or later on `PATH`. There is nothing to `npm install`: the server has no dependencies.

## Use

Ask in plain words, for example:

- "Validate `mrf/000000000_htest-general_standardcharges.json` before we post it"
- "The CMS validator rejected our wide CSV. What is wrong with row 3?"
- "Is this file on template v3? What would we need to add?"
- "How many payer-specific charges and payer/plan pairs are in this file?"
- "Check this in-network rates file and tell me whether every provider reference resolves"
- "Make me a test tall CSV with one drug and one percentage-based charge, based on the sample"

## Versions and sources

| File | Checked against | Source |
| --- | --- | --- |
| Hospital MRF, JSON | CMS template v3.0.0 JSON schema and data dictionary | [CMSgov/hospital-price-transparency](https://github.com/CMSgov/hospital-price-transparency) (`Machine-readable file/documentation/JSON`) |
| Hospital MRF, CSV tall and wide | CMS template v3.0.0 CSV templates and data dictionary, including its 12 conditional requirements | same repository (`Machine-readable file/documentation/CSV`) |
| Transparency in Coverage | price-transparency-guide schemas at tag v2.2.1 (the CMS examples declare `"version": "2.0.0"`; any 2.x is accepted without a version warning) | [CMSgov/price-transparency-guide](https://github.com/CMSgov/price-transparency-guide) (`schemas/`) |

Checked at the source on 2026-12-13. Template v3.0.0 carries the changes in the
[CY 2026 OPPS/ASC final rule](https://www.federalregister.gov/documents/2025/11/25/2025-20907/medicare-program-hospital-outpatient-prospective-payment-and-ambulatory-surgical-center-payment):
attestation statement and attester name (replacing the affirmation), Type 2 NPIs, median, 10th
and 90th percentile allowed amounts and their count (replacing the estimated allowed amount),
effective January 1, 2026 with CMS enforcement from April 1, 2026. CMS revises the template; when
it does, the tool reports the version a file declares next to the one it checked against, and
this plugin needs an update. The official CMS examples for v3.0.0 (JSON, CSV tall, CSV wide) and
for the Transparency in Coverage schema pass with no issues.

## Samples

`samples/` has one synthetic file per format: `hpt-v3-tall.csv`, `hpt-v3-wide.csv`,
`hpt-v3.json`, `tic-in-network.json`, `tic-allowed-amounts.json` and
`tic-table-of-contents.json`. Every name and identifier is fake: `HTEST` hospital, payers and
plans, addresses in state `ZZ`, NPIs starting with 9, EINs starting with 99, `HTEST-0001` as the
license number. The license state is `CA` because the template only accepts real state codes.
Codes are public HCPCS Level II and MS-DRG values plus a fake NDC (`99999-0001-01`) and a local
code; descriptions are our own words. The samples pass both tools and are used by the tests.

## Limits

- **Not the CMS validator, and not a compliance determination.** It checks form and manner. It
  cannot tell whether charges are accurate or complete, whether every item and service is listed,
  or whether the right NPIs and locations are included. Check a hospital file with the
  [CMS online validator](https://cmsgov.github.io/hpt-tool/online-validator/) before posting it;
  health plan files with CMS's
  [price-transparency-guide-validator](https://github.com/CMSgov/price-transparency-guide-validator).
- **Hospital rules are v3.0.0 only.** A file declaring 2.x is checked against v3.0.0 and gets a
  version warning; its missing v3 elements show as errors.
- **Hand-written rules, not a JSON Schema engine.** The checks follow the CMS schemas and data
  dictionaries field by field. Hospital-defined optional columns and keys are ignored, as the
  template allows. `billing_class` and the other optional elements are not checked.
- **CSV modifier rows** (a modifier with no code) are held only to conditional requirement 11,
  as the CMS examples show.
- **Transparency in Coverage:** XML files are not read (JSON only). `provider_references` must
  be defined in the same file; up to 2 million provider group ids are cross-checked. Plan fields
  at the top of an in-network or allowed amounts file are optional in the schema; a note reminds
  you that a single-plan file without a table of contents needs them.
- **Size and speed.** The default cap is 2048 MB (after decompression); raise it with `maxMB`.
  Streaming runs at roughly 10 MB a second on a laptop, so a multi-gigabyte in-network file takes
  minutes. Memory stays small: only one item of the big arrays is held at a time. Issue detail is
  capped at `maxIssues` (default 200, every issue still counted) and tool output at about 100 KB.
- No CMS data dictionary text is reproduced beyond the field names, valid values and the
  attestation statement the template requires (regulation text). The rule descriptions are our
  own words; for the exact requirements, use the CMS pages linked above.

## Test

```
node --test plugins/price-transparency/server/price-transparency.test.mjs
```

Runs offline: the six samples, every CMS conditional requirement, header and attestation errors,
v2 detection, JSON and Transparency in Coverage error paths, the streaming JSON reader and CSV
parser at every chunk size (including split CRLF and escapes), a generated 20,000-item in-network
stream, gzip input, the size cap and gzip bomb guard, and an MCP stdio round trip.
