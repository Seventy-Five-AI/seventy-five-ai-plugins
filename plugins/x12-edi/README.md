# x12-edi

X12 EDI tools for Claude Code: an MCP server and a skill that tells Claude when and how to use it.
Written against the HIPAA-adopted ASC X12 version 005010 transactions.

| Tool | What it does |
| --- | --- |
| `x12_parse` | Reads the delimiters from the ISA segment (element, component, repetition, segment terminator), walks the ISA/GS/ST envelopes, and groups each transaction's segments into loops for 270/271, 276/277, 278, 835, 837P and 837I. Other transaction sets get envelopes and a flat segment list. |
| `x12_explain` | A plain-English walk of one or all transactions, loop by loop: parties and their roles, claims and lines, payments and adjustments, benefits, statuses. |
| `x12_check` | Envelope integrity: ISA length and fields, ISA13/IEA02, GS06/GE02 and ST02/SE02 control numbers, IEA01 group count, GE01 transaction count, SE01 segment count, GS01 against ST01, ST03 against GS08, HL numbering, parents and child flags. |

Every tool runs locally. Nothing is sent anywhere. Each tool takes `text` (the X12) or `path`
(a local file, so a large or sensitive file stays out of the conversation).

## Install

```
/plugin install x12-edi@seventy-five-ai
```

Needs Node.js 18 or later on `PATH`. There is nothing to `npm install`: the server has no dependencies.

## Use

Ask in plain words, for example:

- "What does this 835 say? Which claims were paid and why was anything adjusted?" (paste or give a path)
- "Parse `claims/batch-0412.x12` into loops and show me where the rendering provider sits"
- "Our clearinghouse rejected this file with a 999. Check the envelope"
- "Walk transaction 0002 in this 277 and tell me which lines are still pending"
- "Make me a test 270 for subscriber HTEST AVERY, based on the sample"

## Transactions and versions

| Transaction | Guide version (ST03 / GS08) | GS01 |
| --- | --- | --- |
| 270 / 271 eligibility inquiry and response | 005010X279A1 | HS / HB |
| 276 / 277 claim status request and response | 005010X212 | HR / HN |
| 278 services review (prior authorization, referral) | 005010X217 | HI |
| 835 claim payment and remittance advice | 005010X221A1 | HP |
| 837P professional claim | 005010X222A1 | HC |
| 837I institutional claim | 005010X223A2 | HC |

Loop IDs and segment positions were checked against public CMS companion guides: the CMS
standard companion guides for [837P, 837I, 835 and 276/277](https://www.cms.gov/medicare/coding-billing/electronic-billing),
the [HETS 270/271 companion guide](https://www.cms.gov/data-research/cms-information-technology/hipaa-eligibility-transaction-system)
and the [esMD X12N 278 companion guide](https://www.cms.gov/files/document/esmd-x12n-278-companion-guide.pdf).
The 837P line-level loops 2420B, 2420G and 2420H were checked against the
[CMS 837P 4010A1 to 5010A1 comparison](https://www.cms.gov/files/document/professionalclaim4010a1to5010a1pdf),
and the 271 loop 2115C against X12's public
[RFI 2754](https://x12.org/resources/requests-for-interpretation/rfi-2754-271-iii-segment-repeat).
Public examples are on [x12.org/examples](https://x12.org/examples).

## Samples

`samples/` has one synthetic file per transaction (`270.x12` ... `837i.x12`). Every person,
provider and identifier is fake: `HTEST` names and IDs, state `ZZ`, phone `555-01xx`, NPIs
starting with 9 (real NPIs start with 1 or 2). Procedure and diagnosis codes are public HCPCS
Level II and ICD-10-CM values. The samples pass `x12_check` and are used by the tests.

The 837I sample carries two bare NUBC code values (revenue code `0450` and facility type `13`)
with no descriptions. NUBC code sets are maintained and licensed by the National Uniform Billing
Committee; no NUBC manual content is included in this plugin.

## Limits

- **Not an implementation guide validator.** `x12_check` covers the envelope and HL structure.
  It does not check required or situational segments, element lengths and types, code values,
  or balancing (835 totals, 837 line sums). Use your clearinghouse's or a commercial validator
  for SNIP levels 2 to 7.
- **Loops are inferred** from segment order, HL level codes and entity qualifiers. A file that
  is out of order, or that uses a qualifier outside the common set, can land a segment in the
  wrong loop. 837D (dental), 277CA, 820, 834 and 999 get envelopes and a flat list only.
- **278:** provider names under a service level are reported as loop 2010F; transport
  locations (pick-up, drop-off) and other UMOs under the patient event as 2010EB and 2010EC,
  other patient event providers as 2010EA.
- **Code lists are partial.** `x12_explain` names common entity, date, claim status, benefit,
  status category and adjustment group codes in its own words and shows other codes as-is.
  No CPT, revenue code or reason code descriptions are bundled.
- One set of delimiters per file (read from the first ISA). Files over 20 MB are refused, and
  tool output is capped at about 100 KB.
- X12 implementation guides (TR3s) are copyrighted by X12 and are not included or quoted. The
  descriptions in this plugin are our own. For the exact rules, use the guide and your trading
  partner's companion guide.

## Test

```
node --test plugins/x12-edi/server/x12.test.mjs
```

Runs offline: delimiter detection (including non-default delimiters and 00401), loop trees for
every sample, each envelope error `x12_check` reports, multi-transaction groups, the
explanation text and an MCP stdio round trip.
