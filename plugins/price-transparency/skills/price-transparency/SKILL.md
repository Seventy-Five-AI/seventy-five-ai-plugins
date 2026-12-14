---
name: price-transparency
description: Use when checking or building a US price transparency machine-readable file - a hospital standard charges file under 45 CFR 180.50 (CMS template JSON, CSV tall or CSV wide) or a health plan Transparency in Coverage file (in-network rates, allowed amounts, table of contents). For example "validate our hospital MRF before we post it", "why does the CMS validator reject this CSV", "is this wide CSV on template v3", "check this in-network rates file", "how many charges and payers are in this file", "do all provider references resolve". Drives the price-transparency MCP tools.
---

# Price transparency files

The `price-transparency` MCP server in this plugin has two tools. Both stream the file, so pass
`path` for anything bigger than a few KB: the content stays out of the conversation and a
multi-gigabyte file works within the size cap (`maxMB`, default 2048, counted after `.gz`
decompression).

| Tool | Use it for |
| --- | --- |
| `hpt_validate` | Hospital files (45 CFR 180.50) against the CMS template v3.0.0. Detects JSON, CSV tall or CSV wide. |
| `tic_validate` | Health plan Transparency in Coverage files against the CMS price-transparency-guide schema v2.2.1. Detects in-network rates, allowed amounts or table of contents. |

Each returns `valid`, `declaredVersion`, `checkedAgainst`, `errors`, `warnings`, `countsByCode`
(every issue counted), `issues` (the first `maxIssues` in detail, each with a row number or JSON
path), and `summary` counts.

## Rules

1. **Say what version you checked against.** Report the file's `declaredVersion` and the
   `checkedAgainst` version together. A hospital file declaring 2.x is checked against v3.0.0
   rules and will show v3 elements as missing; say that it is on an old template rather than
   listing each missing element as a separate defect.
2. **This is not the CMS validator and not a compliance determination.** It checks form and
   manner (the template's required elements, valid values and conditional rules). It cannot tell
   whether the charges are correct or complete, whether every item and service is listed, or
   whether the right Type 2 NPIs are included. Before a hospital posts a file, point them to the
   CMS online validator (https://cmsgov.github.io/hpt-tool/online-validator/); for health plan
   files, CMS's price-transparency-guide-validator. Say so when you report a file as clean.
3. **The attestation is the hospital's statement.** If `confirm_attestation` (JSON) or the
   attestation column (CSV) is false, report it; do not change it to true in a file you edit.
   Only the hospital's designated senior official can attest.
4. **These files are public, but drafts and contracts may not be.** A draft MRF or a payer
   contract export may hold rates the organisation has not published. Do not paste rates into
   issues, PRs, commits or web requests unless the user says the file is already public. Quote
   problems by row number or JSON path.
5. **Fix in order.** Header problems first (row 1 and row 3 in CSV, top-level keys in JSON):
   one missing or misspelled header makes every data row look wrong. Then work down
   `countsByCode` from the largest count; one systematic mistake (a `$` in a dollar column,
   `N/A` in a blank cell) usually explains thousands of rows.

## Reading the issue codes

| Code | Means |
| --- | --- |
| `header-missing`, `header-placeholder`, `header-duplicate`, `header-code-number`, `header-payer-group` | CSV row 1 or row 3 headers. Placeholders are the `[state]`, `[i]`, `[payer_name]`, `[plan_name]` parts of the CMS template that must be replaced. A wide payer and plan needs all nine of its columns. |
| `required`, `type`, `enum`, `numeric`, `date`, `count-format` | A required value is blank, has the wrong type, is not an allowed value, is not a positive number, is not a valid date, or the count of allowed amounts is not `0`, `1 through 10` or a whole number 11 or more. CSV values are case-insensitive; JSON values are exact. |
| `CR1` ... `CR12` | The CMS conditional requirements, numbered as in the CMS CSV data dictionary (they apply to JSON too): payer, plan and methodology with a negotiated charge (1), a code with every charge (2), code and code type in pairs (3), notes for methodology `other` (4), at least one charge (5), min and max with a negotiated dollar (6), count (7) and allowed amounts (8) with a percentage or algorithm, notes for count `0` (9), drug unit and type for NDC (10), modifier rows (11), drug unit and type together (12). |
| `attestation-text`, `attestation-value`, `attestation-false` | The attestation statement does not match the v3.0.0 text (often the old v2 affirmation), the CSV value is not true or false, or it is false. |
| `version`, `v2-element` | The declared version is not the one checked against, or the file carries elements v3.0.0 removed (`affirmation`, `estimated_amount`). |
| `provider-reference-unresolved`, `conditional`, `service-code`, `npi-format`, `tin-format` | Transparency in Coverage: a `provider_references` id with no matching `provider_group_id`, a schema if/then rule (professional billing needs `service_code`, `ein` plans need `plan_sponsor_name`, a table of contents entry needs a file link), bad place of service codes, NPIs that are not 10-digit numbers, EIN or NPI TIN format. |

## Working patterns

- **"Check our file":** run the tool with `path`, then answer in a few lines: valid or not, the
  declared and checked versions, the top three issue codes with counts and one example location
  each, and the summary counts (items, payer-specific charges, distinct payer and plan pairs).
  Do not paste the whole issue list unless asked.
- **Building or fixing a file:** start from the matching synthetic file in this plugin's
  `samples/` (`hpt-v3-tall.csv`, `hpt-v3-wide.csv`, `hpt-v3.json`, `tic-in-network.json`,
  `tic-allowed-amounts.json`, `tic-table-of-contents.json`), keep test data visibly fake
  (`HTEST` names, state `ZZ` in addresses, NPIs starting with 9), and rerun the tool until it is
  clean.
- **Tall or wide?** Tall has one row per item and payer/plan, with `payer_name` and `plan_name`
  columns; wide has one row per item and nine columns per payer and plan. Both are allowed; the
  tool detects which from row 3.
- **Big files:** expect roughly 10 MB a second on a laptop. For a multi-gigabyte in-network
  file, tell the user it will take minutes, and lower `maxIssues` if they only want counts.
