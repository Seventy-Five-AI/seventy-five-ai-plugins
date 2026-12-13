# soc2-evidence

A skill that maps a company's code, infrastructure-as-code, CI config and policies to the
SOC 2 Trust Services Criteria and keeps an evidence checklist up to date. Security (CC1 to
CC9) is always in scope; Availability, Confidentiality, Processing Integrity and Privacy are
added when you choose them. It works on any stack.

Ask Claude things like:

- "Map this repo to SOC 2 Security and Availability and tell me what evidence is missing."
- "We have a Type 2 window from March to August. Which recurring controls have no instance?"
- "Which criteria does our Terraform cover? Start with CC6 and CC7."
- "Refresh docs/compliance/soc2-evidence-checklist.md."

The skill then:

1. **Sets scope**: categories, Type 1 or Type 2 and the period, the system boundary, the
   criteria version your auditor uses and any subservice organizations (cloud providers whose
   controls you inherit). Anything unknown is marked `to confirm`.
2. **Inventories** policies, IaC, CI and repository config and application code with
   per-criterion search signals from its catalog, and reads each hit before counting it.
3. **Grades** each control line `covered` (design and operating evidence, dated in the
   period), `partial`, `missing`, `external`, `inherited` or `n/a`, with an **owner**,
   **source**, **evidence date** and **gap** for every line.
4. **Writes the checklist** (default `docs/compliance/soc2-evidence-checklist.md`) from a
   template: per-criterion evidence, a recurring-controls table for Type 2 periods, an
   inherited-controls table, a summary and the top five gaps by audit risk. An existing
   checklist is updated in place, keeping human notes and owner names.

## Install

```
/plugin install soc2-evidence@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install soc2-evidence --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

## Config

None.

## Written against

**2017 Trust Services Criteria (with revised points of focus, 2022)**, AICPA:
<https://www.aicpa-cima.com/resources/download/2017-trust-services-criteria-with-revised-points-of-focus-2022>.
The 2022 revision changed the points of focus, not the criteria.

AICPA has a newer draft revision of the criteria in progress. Check which version your auditor
examines against; if it is not the 2017 criteria, the catalog may not match.

## Limits

- **A working aid, not an audit.** It does not issue an opinion, an attestation or legal
  advice, and it never says you are compliant. Only a licensed CPA firm issues a SOC 2
  report. The checklist header says so.
- **Our words, not AICPA's.** The catalog summarises each criterion in one line of our own,
  keyed by its ID, and does not reproduce the criteria text or the points of focus. Use the
  official document when exact wording matters.
- **Much SOC 2 evidence is not in code.** Board oversight, HR records, training, background
  checks, signed acknowledgements and vendor contracts are listed as `external` with an
  owner, not searched for in source.
- **Read-only.** It reads files and, if you allow it, runs read-only queries with your own CLI
  credentials. It never changes cloud resources, identity settings or repository settings to
  close a gap.
- **No secrets or personal data in the checklist.** Evidence is paths, identifiers, counts and
  dates. A live-looking secret in the repo is reported as a finding, not quoted.
