# security-questionnaire

A skill that drafts answers to the security questionnaires customers send: a SIG Lite or SIG
Core workbook, a CAIQ, or the customer's own spreadsheet or Word document. It answers from
what your company can show (policies, docs, code, infrastructure-as-code, CI config, records),
cites the file and line behind every answer, and sends anything it cannot prove to a human.

Ask Claude things like:

- "Fill in this security questionnaire from our policies: `~/Downloads/acme-vendor-review.xlsx`."
- "Answer the CAIQ in `caiq-copy.xlsx` using `docs/policies` and the Terraform in `infra/`."
- "Draft answers for this due-diligence doc and tell me what needs a human."
- "Refresh the answer library and check which entries are out of date."

The skill then:

1. **Reads the questionnaire** with a bundled zero-dependency script
   (`scripts/read-questionnaire.mjs`, Node 18+) that prints every non-empty cell of an xlsx,
   csv or docx with its reference (`Security Questions!C12`, `Table 2` row 4), so each answer
   points back to its question and answer cell. The script only reads; your file is never
   changed.
2. **Checks the answer library** (`docs/security/answer-library.md` by default) and reuses an
   entry only if it is in date and every citation still says what it claims.
3. **Finds evidence** per topic (MFA, encryption at rest and in transit, key management,
   logging, backups, incident response, pen testing, secure development, training, vendors,
   data location and more) with search signals for policies, IaC and CI config, and reads
   each hit before citing it.
4. **Grades** each answer `Yes`, `Partial`, `No`, `N/A` or `NEEDS HUMAN`, with the evidence
   kind (`policy`, `implemented`, `record`). It never rounds up ("one business day" does not
   answer "24 hours"), sends policy-versus-code conflicts to a human with both citations,
   and leaves commitments, attachments (SOC 2 report, pen test summary) and anything without
   evidence for a person.
5. **Writes** `<name>.answers.csv` (question ref, answer cell, status, customer-facing answer,
   `path:line` evidence, reviewer note), `<name>.review.md` (counts, the needs-a-human list by
   owner, conflicts, per-question detail) and draft library entries. On request it fills a
   copy of a csv, or of an xlsx when Python with `openpyxl` is installed.

Customer-facing answers never contain file paths, hostnames, account IDs or other internals;
those stay in the evidence and reviewer columns.

See `skills/security-questionnaire/examples/trial/` for a synthetic 20-question workbook,
synthetic policies and Terraform for a fictional company, and the output of a trial run.

## Install

```
/plugin install security-questionnaire@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install security-questionnaire --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

Needs Node.js 18 or later for the reader script. Nothing to `npm install`. Filling a copy of
an xlsx needs Python 3 with `openpyxl`; without it you get the answers CSV to paste by cell.

## Config

None. Tell Claude where your policies live if they are not under `docs/`, `policies/`,
`security/` or `compliance/` in the repo.

## Test

```
node --test plugins/security-questionnaire/skills/security-questionnaire/scripts/read-questionnaire.test.mjs
```

## Limits

- **A drafting aid, not an audit.** It is not an attestation, a certification or legal
  advice, and it does not decide what your company commits to. A person who owns the answers
  reviews and sends them; the review file says so.
- **Only as good as your evidence.** Controls that live outside the repo (IdP settings, HR
  records, branch protection, signed reports) come back `NEEDS HUMAN` or `policy` unless you
  point the skill at exported evidence.
- **No licensed questionnaire content is bundled.** SIG is licensed by Shared Assessments and
  the CAIQ is part of the Cloud Security Alliance's Cloud Controls Matrix (CCM and CAIQ v4.1
  are one workbook; a license is needed for commercial use or customization). The skill works
  on the copy you bring and writes library entries in its own words, never copying question
  text. Check your own license terms before reusing a licensed workbook.
- **File formats.** xlsx, xlsm, csv and docx. Old binary formats (xls, xlsb, doc), PDFs, ZIP64
  workbooks and web portals need an export first. The reader does not read data-validation
  lists, so allowed answer values come from the workbook's instructions or headers. Tables
  nested inside docx table cells are flattened into the cell's text.
- **Confidential by default.** Questionnaires and answers stay on your machine; the skill
  does not search the web with them, post them anywhere, or commit them unless you ask.

Written against: CSA Cloud Controls Matrix and CAIQ v4.1
([cloudsecurityalliance.org/research/cloud-controls-matrix](https://cloudsecurityalliance.org/research/cloud-controls-matrix/)),
and the Shared Assessments SIG 2026 workbook family (Lite, Core) as described publicly at
[sharedassessments.org](https://sharedassessments.org/). Office Open XML (ECMA-376) for
xlsx and docx; RFC 4180 for csv.
