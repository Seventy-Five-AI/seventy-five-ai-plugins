---
name: onc-cert-tracker
description: This skill should be used when the user asks to "map our code to ONC criteria", "track ONC certification evidence", "what evidence are we missing for 170.315", "are we ready for (g)(10)", "build an ONC evidence checklist", "gap analysis for ONC Health IT certification", or names a 45 CFR 170.315 criterion such as (b)(1), (b)(10), (d)(1), (d)(13), (g)(10) or (g)(4) in the context of a codebase. Maps code, tests and docs to the criteria, lists missing evidence, and writes an evidence checklist with file:line citations.
---

# ONC certification evidence tracker

Map a health IT codebase to the ONC Health IT Certification Program criteria in 45 CFR 170.315,
find the evidence that already exists (code, tests, docs, test-tool runs), name what is missing,
and write a checklist an engineer or a certification lead can work from.

This is a readiness and evidence tool. It never says a product **is** certified or **will
pass**: only an ONC-Authorized Certification Body (ONC-ACB) and an ONC-Authorized Testing Lab
(ONC-ATL) decide that. Say so once in the checklist header.

## Ground rules

- **Cite or it does not count.** Every piece of evidence is a `path:line` (or a test name, doc
  path or CI job). No citation means status `missing`, however likely the feature seems.
- **A test that exercises the behavior is evidence; a test that mentions a word is not.** Read
  the test body. `it("logs audit event")` with no assertion on the audit record is `partial`.
- **Standards versions move.** ONC updates criteria through rulemaking (Cures Update, HTI-1 and
  later HTI rules) and the Standards Version Advancement Process. The versions in
  `references/criteria.md` are a starting point, not a source of truth. Before writing a
  version into the checklist, check the current Certification Companion Guide (CCG) and Test
  Procedure for that criterion on healthit.gov, if web access is available. If it is not, mark
  the version `verify` and say which page to check.
- **No PHI.** Evidence lists paths and identifiers, never record contents. If a fixture looks
  like real patient data, flag it as a finding instead of quoting it.
- **Do not guess scope.** Which criteria the product seeks drives everything. Ask, or infer
  from docs and say it was inferred.

## Workflow

### 1. Establish scope

Find out which criteria are in scope, in this order:

1. The user names them.
2. The repo states them: search docs for `170.315`, `ONC`, `CHPL`, `certification`, `(g)(10)`,
   `ONC-ACB`, `real world testing`.
3. Infer from the product type and say so. A patient-facing API product usually means
   (g)(7), (g)(9), (g)(10) plus the (d) privacy and security criteria they pull in. A full EHR
   module means most of (a), (b), (d), (e), (f), (g).

Then add the criteria that scope pulls in automatically (see "Pulled-in criteria" in
`references/criteria.md`): the (d) privacy and security set per the approach the developer
takes, (g)(4) quality management, (g)(5) accessibility-centered design, (g)(3) safety-enhanced
design for the criteria that require it, (g)(6) for C-CDA creators where applicable, and the
Conditions and Maintenance of Certification (API documentation, real world testing,
attestations, EHI export).

### 2. Inventory the repo

For each in-scope criterion, read its entry in `references/criteria.md`. Each entry has
**code signals** (search terms and file patterns), **test signals** and **external evidence**
the criterion needs. Use Grep and Glob with those signals; read the hits before counting them.

Look in these places, whatever the stack:

- Source: API routes and handlers, FHIR resource providers, auth and session code, audit
  logging, export jobs, CDS rules, C-CDA builders.
- Tests: unit, integration, contract and end-to-end suites; Inferno, Touchstone or other
  conformance runs saved in the repo or CI config.
- Docs: API documentation, ADRs, runbooks, security docs, QMS and user-centered design
  records, real world testing plans and results.
- CI and infra: job names that run conformance kits, encryption and TLS config, IaC for audit
  log retention.

Keep a running table as hits come in. For large repos, run the searches per criterion family
((b), (d), (g)) rather than all at once.

### 3. Grade each requirement

Break each criterion into the requirement lines listed in `references/criteria.md` (a criterion
such as (d)(2) has several). Grade each line:

| Status | Meaning |
| --- | --- |
| `covered` | Code implements it **and** a test asserts it, both cited. |
| `partial` | Code without a test, a test without assertions on the requirement, or only part of the requirement (for example audit events recorded but not tamper-evident). |
| `missing` | No code or no evidence found after searching the listed signals. |
| `external` | Needs evidence that cannot live in code: a test-tool report, a signed attestation, a usability study, a public URL. Note whether a copy or link exists in the repo. |
| `n/a` | Out of scope, with the reason. |

When grading, prefer `partial` over `covered` if in doubt, and write the one-line reason.

### 4. Write the checklist

Copy `references/checklist-template.md` and fill it in. Default location
`docs/compliance/onc-evidence-checklist.md`, unless the repo already keeps compliance docs
elsewhere or the user names a path. If a checklist already exists there, update it in place:
keep human-written notes and sign-offs, refresh statuses and citations, and add a dated line to
its change log.

The checklist has, per criterion:

- the requirement lines with status and evidence citations,
- **Missing evidence**: concrete next actions, each small enough to be one issue or PR
  ("add an integration test asserting the audit record for a FHIR read has actor, patient,
  action, timestamp and outcome"), not "improve auditing",
- external evidence still to collect, with the tool or document named.

End with a summary table (criterion, covered / partial / missing / external counts) and the top
five gaps ranked by certification risk: blocking test-procedure steps first, then Conditions of
Certification, then documentation.

### 5. Report back

In the reply, give the summary table, the top gaps and the checklist path. Offer to open issues
for the gaps; do not open them unasked.

## Pitfalls

- **(g)(10) is more than a FHIR server.** It needs SMART App Launch (standalone and EHR launch,
  patient and user scopes, refresh tokens), bulk FHIR export for multiple patients, token
  revocation and introspection, US Core profiles for every USCDI data class, and public API
  documentation. A FHIR endpoint alone is `partial` at most.
- **(b)(10) EHI export covers all electronic health information** the product stores, for a
  single patient and the whole population, with format documentation published at a public
  link. An export of the C-CDA or US Core subset is not enough.
- **(d) criteria follow the privacy and security certification framework.** Each certified
  criterion lists which (d) criteria apply. A developer may meet some by demonstration in the
  product or by documenting how an external service meets them (approach 2). Record which
  approach is used per (d) criterion.
- **Audit logging is graded on content and integrity**, not on a logger existing: the event
  types, required fields, tamper detection, and who can disable it.
- **Decision support moved to (b)(11).** HTI-1 replaced (a)(9) clinical decision support with
  (b)(11) decision support interventions, including source attributes for predictive models
  and risk management practices. Check whether the repo still targets (a)(9).
- **Monorepos:** scope evidence to the certified product. Code in a sibling product does not
  count unless it ships in the certified release.

## Additional resources

- **`references/criteria.md`**: the criteria catalog: requirement lines, code and test signals,
  external evidence and pulled-in criteria for (a), (b), (c), (d), (e), (f), (g), (h) and the
  Conditions of Certification.
- **`references/checklist-template.md`**: the checklist file to copy and fill in.
