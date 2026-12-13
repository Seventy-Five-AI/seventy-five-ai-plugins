# onc-cert-tracker

A skill that maps a health IT codebase to the ONC Health IT Certification Program criteria in
45 CFR 170.315 and keeps an evidence checklist up to date. It is generic: it works on any EHR
module, patient-facing API or other health IT product, in any language.

Ask Claude things like:

- "Map this repo to the ONC criteria we are certifying and tell me what evidence is missing."
- "Are we ready for (g)(10)?"
- "Gap analysis for 170.315 (b)(10) and the (d) criteria."
- "Refresh docs/compliance/onc-evidence-checklist.md."

The skill then:

1. **Sets scope**: the criteria you name, the ones your docs name, or (said so) the ones it
   infers, plus the criteria they pull in: the (d) privacy and security set, (g)(3), (g)(4),
   (g)(5) and the Conditions of Certification.
2. **Inventories** code, tests, docs and CI config with per-criterion search signals from its
   catalog, and reads each hit before counting it.
3. **Grades** each requirement line `covered` (code and an asserting test, both cited),
   `partial`, `missing`, `external` (test-tool reports, attestations, public URLs, usability
   studies) or `n/a`.
4. **Writes the checklist** (default `docs/compliance/onc-evidence-checklist.md`) from a
   template: per-criterion evidence with `path:line` citations, missing evidence as
   issue-sized next actions, external evidence to collect, a summary table and the top five
   gaps by certification risk. An existing checklist is updated in place, keeping human notes.

## Install

```
/plugin install onc-cert-tracker@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install onc-cert-tracker --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

## Config

None.

## Limits

- **Readiness, not certification.** Only an ONC-ACB, after testing by an ONC-ATL, certifies a
  product. The checklist says so.
- **Versions move.** The catalog covers the 2015 Edition Cures Update as amended by the HTI
  rules, and marks standards versions that change through rulemaking or SVAP as *verify*. The
  skill checks the current Certification Companion Guide and Test Procedure when it has web
  access; without it, versions stay marked *verify*.
- **It reads, it does not run test tools.** Inferno, the Edge Testing Tool, Cypress and the NIST
  tools must be run by you; the skill records their reports as evidence when they are in the
  repo or linked.
- **No PHI.** Evidence is paths and identifiers, never record contents. Real-looking patient
  data in fixtures is reported as a finding, not quoted.
- **Licensed vocabularies are not bundled.** Criteria that need SNOMED CT or other licensed
  code systems are graded on the code that uses them; the license is yours to hold.
