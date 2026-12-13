---
name: soc2-evidence
description: This skill should be used when the user asks to "map our repo to SOC 2", "build a SOC 2 evidence checklist", "what evidence are we missing for SOC 2", "SOC 2 gap analysis", "are we ready for a SOC 2 Type 1 / Type 2", "which Trust Services Criteria does this cover", "refresh the SOC 2 checklist", or names a criterion such as CC6.1, CC7.2, CC8.1, A1.2, C1.1, PI1.3 or P4.2 in the context of a codebase, infrastructure or policy set. Maps code, infrastructure-as-code, CI config and policies to the criteria, records owner, source, date and gap per item, and writes an evidence checklist.
---

# SOC 2 evidence tracker

Map a company's code, infrastructure and policies to the AICPA Trust Services Criteria used in
SOC 2 examinations, find the evidence that already exists, name what is missing, and keep a
checklist that says who owns each item, where its evidence comes from, how fresh it is and
what the gap is.

This is a working aid for preparing evidence. It is not an audit, an attestation, a readiness
opinion or legal advice: only a licensed CPA firm issues a SOC 2 report. Say so once in the
checklist header and never write that the company "is compliant" or "will pass".

## Which criteria version

The catalog follows the **2017 Trust Services Criteria with the revised points of focus
(2022)**. The 2022 revision changed the points of focus, not the criteria. AICPA has a newer
draft revision in progress: ask which version the company's auditor will examine against, and
record it in the checklist header. If the auditor uses a different version, stop and say the
catalog may not match; do not guess at the newer text.

The criteria summaries in `references/criteria.md` are our own one-line wording, keyed by
criterion ID. They are not the AICPA text and the points of focus are not bundled. Point the
user to the official document (linked in the catalog) when exact wording matters.

## Ground rules

- **Cite or it does not count.** Every piece of evidence has a source: a `path:line`, a CI job,
  a policy document path, a ticket or report the user names, or a system export. No source
  means status `missing`, however likely the control seems.
- **A control on paper is not a control in operation.** A policy that says "MFA is required"
  is design evidence. A config or export that shows MFA enforced is operating evidence. Grade
  both, separately.
- **Dates matter.** Type 1 looks at design on one date; Type 2 looks at operation across a
  period (often 3 to 12 months). Record the date or date range of every piece of evidence and
  flag anything outside the audit period, or a recurring control (access review, restore test,
  risk assessment) with no instance in the period.
- **Ask, do not guess, the scope.** Security (CC1 to CC9) is always in scope. Availability,
  Confidentiality, Processing Integrity and Privacy are added only when the user chooses them.
  Also ask for the system boundary (which products, environments and accounts) and the audit
  period, or mark them `to confirm`.
- **Inherited is not missing.** Controls run by a subservice organization (a cloud provider's
  data centre access, for example) are `inherited`: the evidence is that provider's current
  SOC report plus a record that the company reviewed it and handles the complementary user
  entity controls it lists.
- **No secrets, no personal data.** Evidence lists paths, identifiers and counts. Never paste
  keys, tokens, user lists with names, or customer records into the checklist. If a repo holds
  a live-looking secret, report it as a finding without quoting it.
- **Read-only.** Read files and, when the user allows, run read-only CLI queries with the
  user's own credentials. Never change cloud resources, identity settings or repository
  settings to close a gap; write the gap as a next action instead.

## Workflow

### 1. Establish scope

Confirm, in this order:

1. **Categories**: Security plus any of Availability (A1), Confidentiality (C1), Processing
   Integrity (PI1), Privacy (P1 to P8) the user chooses. If the repo has an existing SOC 2
   document (search for `SOC 2`, `SOC2`, `Trust Services`, `TSC`, `CC6.1`), use its choice and
   say where it came from.
2. **Report type and period**: Type 1 (a date) or Type 2 (a period).
3. **System boundary**: products, environments, cloud accounts, third parties in scope.
4. **Criteria version** the auditor uses (see above).
5. **Subservice organizations** and whether their controls are carved out (inherited) or
   included.

### 2. Inventory evidence

For each in-scope criterion, read its row in `references/criteria.md`. Each row has
**signals** (search terms and file patterns for code, IaC, CI and policy docs), **typical
evidence** and a **usual owner**. Use Grep and Glob with the signals and read each hit before
counting it.

Look in these places, whatever the stack:

- **Policies and procedures**: `policies/`, `docs/security/`, `docs/compliance/`, handbooks,
  runbooks, incident response plans, BCP/DR plans, vendor lists, risk registers.
- **Infrastructure-as-code**: Terraform, CloudFormation, CDK, Pulumi, Kubernetes manifests,
  Helm charts: encryption, logging, backups, network rules, IAM, alarms, retention.
- **CI and repository config**: workflows, branch protection or rulesets exported to the repo,
  `CODEOWNERS`, PR templates, dependency and secret scanning, deploy approvals.
- **Application code**: authentication, authorization, session handling, audit logging, input
  validation, data retention and deletion jobs, privacy request handling.
- **Records the user provides**: access review exports, training completion, background-check
  attestations, penetration test reports, restore drill records, board minutes. These are
  `external` unless a copy or link is in the repo.

Keep a running table as hits come in. For a large repo, work one criteria group at a time
(CC6, then CC7, then CC8 ...).

### 3. Grade each criterion

Write one or more control lines per criterion (what the company actually does, in a sentence)
and grade each:

| Status | Meaning |
| --- | --- |
| `covered` | Design evidence **and** operating evidence found, both with a source, dated inside the period. |
| `partial` | Only design (policy) or only operation (config), evidence outside the period, a recurring control with a missed instance, or only part of the criterion addressed. |
| `missing` | Nothing found after searching the listed signals. |
| `external` | Evidence lives outside the repo (an HR system, a signed document, a vendor portal). Name the system and whether a copy or link exists. |
| `inherited` | Run by a subservice organization; evidence is their SOC report and the company's review of it. |
| `n/a` | Out of scope, with the reason (for example no physical office). |

If in doubt between `covered` and `partial`, choose `partial` and write the one-line reason.

For every line record:

- **Owner**: the role accountable (Engineering lead, Security, HR, Leadership, IT). Use a
  name only if the user gives one; otherwise a role plus `to confirm`.
- **Source**: where the evidence comes from (`path:line`, CI job, system name, document).
- **Date**: the date or range the evidence shows, and when it was collected.
- **Gap**: what is missing, as one concrete action small enough for one ticket ("add a
  `deletion_protection = true` to `aws_db_instance.main` in `infra/db.tf`"), not "improve
  backups".

### 4. Write the checklist

Copy `references/checklist-template.md` and fill it in. Default location
`docs/compliance/soc2-evidence-checklist.md`, unless the repo already keeps compliance docs
elsewhere or the user names a path. If a checklist already exists there, update it in place:
keep human notes, owner names and sign-offs, refresh statuses and sources, and add a dated
line to its change log.

End with a summary table (criteria group, counts per status) and the top five gaps ranked by
audit risk: missing controls in CC6 access, CC7 operations and CC8 change management first
(auditors sample these most), then recurring controls with no instance in the period, then
documentation-only gaps.

### 5. Report back

In the reply, give the summary table, the top gaps and the checklist path. Offer to open
issues for the gaps; do not open them unasked.

## Pitfalls

- **One artifact, many criteria.** A change management policy plus PR history supports CC8.1
  and parts of CC5.3 and CC7.1. Cite it in each; do not count it as five controls.
- **Branch protection lives outside the repo.** A workflow file shows checks exist, not that
  they are required. Ask for the ruleset export or `gh api` output, or grade `partial`.
- **Logging is graded on use, not presence.** CC7.2 needs alerts someone acts on, not just
  log groups. Look for alarm definitions, routing and a record of response.
- **Access reviews are periodic.** CC6.2 and CC6.3 in a Type 2 need dated review records for
  each period instance, plus proof that removals happened.
- **CC1 and CC2 are mostly external.** Board oversight, org charts, code of conduct
  acknowledgement and training records rarely live in code. List them as `external` with an
  owner rather than hunting for them in source.
- **Privacy is its own body of work.** P1 to P8 need notices, consent records, request
  handling and disclosure logs. Do not add Privacy just because the product stores personal
  data; it is the user's choice.
- **Monorepos:** scope evidence to the system in the boundary. Code in a sibling product
  does not count unless it ships in the in-scope system.

## Additional resources

- **`references/criteria.md`**: the criteria catalog: our one-line summary, signals, typical
  evidence and usual owner for CC1 to CC9, A1, C1, PI1 and P1 to P8, with links to the
  official AICPA pages.
- **`references/checklist-template.md`**: the checklist file to copy and fill in.
