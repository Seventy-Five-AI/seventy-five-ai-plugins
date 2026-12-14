# risk-register

A skill that builds and keeps a risk register in Markdown or CSV:

- a **HIPAA security risk analysis** (45 CFR 164.308(a)(1)(ii)(A)) and its risk management
  plan, for any product or practice that holds ePHI, and
- a general **operational risk register** for any company.

Ask Claude things like:

- "Do a HIPAA risk analysis for this repo."
- "Build an operational risk register for our clinic SaaS, CSV please."
- "Update docs/compliance/risk-register.md: we added a transcription vendor."
- "Which risks are overdue for review?"
- "Score these five risks and tell me which ones are High."

The skill then:

1. **Finds an existing register first** (by file name, folder and content) and updates it in
   place, keeping IDs, notes and sign-offs. Files it cannot safely edit (xlsx, docx, SRA Tool
   files) are read and cited, never changed.
2. **Builds the asset inventory** (for HIPAA: every place ePHI is stored, processed or sent,
   vendors and backups included) and walks threat and vulnerability prompts per asset.
3. **Writes one row per threat and vulnerability pair**: assets, threat, vulnerability,
   existing controls with evidence, likelihood and impact (1-5), score (1-25), SRA level,
   treatment, plan, owner, due date, status and review date.
4. **Checks the result**: scores recomputed, every ePHI asset and every SRA Tool section
   covered, no High or Critical risk accepted without a named executive, no PHI or secrets in the file.
5. **Reports** counts by level, the top five risks, overdue reviews and open questions.

## Scoring

5x5: likelihood 1-5 x impact 1-5 = score 1-25, rated on residual risk (with today's
controls). A column maps each score to the Low / Moderate / High / Critical levels used by the HHS SRA
Tool:

| Score | SRA level | Default review |
| --- | --- | --- |
| 1-4 | Low | 365 days |
| 5-12 | Moderate | 180 days |
| 15-16 | High | 90 days |
| 20-25 | Critical | 30 days |

**These boundaries are ours (Seventy-Five AI), not HHS's.** The Security Rule prescribes no
scoring method, and the SRA Tool uses its own three-point likelihood and impact inputs and its
own rating key, so a row's level here may differ from the level the tool would give. The
scale definitions are in `skills/risk-register/references/scoring.md`.

## Install

```
/plugin install risk-register@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install risk-register --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

## Config

None. Needs nothing beyond Claude Code's file tools.

## Limits

- **A working aid, not legal advice**, an audit, an attestation or a certification. It
  records the organization's own judgment. Whether a HIPAA risk analysis is accurate and
  thorough is for the organization, its counsel and regulators.
- **It reads, it does not scan.** Controls count when there is evidence in files or a person
  confirms them; it does not run vulnerability scanners or log into cloud accounts.
- **No PHI or secrets** go into the register. Assets are described by type, location and
  rough volume.
- **Rules move.** Written against the Security Rule as in force in December 2026. HHS's
  proposed Security Rule update (NPRM, January 2025) is not final; the skill treats its items
  as optional and marks them "proposed".

## Written against

- 45 CFR 164.308, 164.312, 164.316 as in force December 2026:
  <https://www.ecfr.gov/current/title-45/subtitle-A/subchapter-C/part-164/subpart-C>
- HHS OCR, Guidance on Risk Analysis Requirements under the HIPAA Security Rule (2010):
  <https://www.hhs.gov/hipaa/for-professionals/security/guidance/guidance-risk-analysis/index.html>
- ONC/OCR Security Risk Assessment Tool v3.7 and its user guide (seven assessment sections;
  Low / Moderate / High likelihood and impact; Low / Moderate / High / Critical risk levels):
  <https://www.healthit.gov/topic/privacy-security-and-hipaa/security-risk-assessment-tool>

No regulatory or tool text is copied; the references are our own summaries.
