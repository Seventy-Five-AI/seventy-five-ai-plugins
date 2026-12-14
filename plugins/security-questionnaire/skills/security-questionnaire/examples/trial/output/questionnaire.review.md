# Security questionnaire review: questionnaire.xlsx

> Drafted by the security-questionnaire skill on 2026-12-13 from the evidence cited below.
> This is a working draft, not an audit, an attestation or legal advice. A person who owns
> these answers must review them before anything is sent.

Evidence searched: `examples/trial/company/` (`policies/`, `infra/`, `ci/`, `CODEOWNERS`). Citations are relative to that folder. Answer library: `examples/trial/output/answer-library.md` (did not exist; 0 entries reused, 14 draft entries created).

Allowed values come from the workbook's Instructions sheet: Yes, No, Partial or N/A in column D, explanation in column E. `answer_cell` is the column D cell and `comment_cell` the column E cell, where the `customer_answer` text goes.

## Summary

| Status | Count |
| --- | --- |
| Yes | 12 |
| Partial | 2 |
| No | 0 |
| N/A | 0 |
| NEEDS HUMAN | 6 |

Answers from policy alone (no implementation or record seen for at least one part): 11 (AC-1, AC-2, AC-3, LG-1, IR-1, IR-2, BC-1 restore testing, BC-2, VM-2, SD-1, HR-1). Listed in the detail.

Flagged for wording review (Partial / No): AC-3, LG-1.

## Needs a human

### Security
- `Security Questions!C13` VM-1: attachment requested (pen test summary). No report found; the vulnerability standard says the annual third-party test is only planned for next financial year, so the factual answer is likely No.
- `Security Questions!C20` CP-1: attachment requested (SOC 2 Type II). No report and no mention of SOC 2 anywhere in the evidence.
- `Security Questions!C19` VN-1: no evidence. No vendor or subprocessor policy, list or review records.

### Engineering
- `Security Questions!C6` EN-2: conflict. Policy says TLS 1.2+; the load balancer listener allows TLS 1.0 and 1.1. See Conflicts.

### Legal and contracts
- `Security Questions!C21` PR-1: data residency commitment. Infrastructure is in one US region (us-east-2), but no subprocessor list or evidence for logs, copies or SaaS tools, so "nothing outside the US" cannot be stated.
- (Check, not blocking) IR-2 is answered from the incident response plan's 72-hour deadline; confirm the customer contract or DPA does not promise less.

### People (HR)
- `Security Questions!C18` HR-2: no evidence. No HR or screening policy in the evidence folders.

## Conflicts

- `Security Questions!C6` EN-2: `policies/information-security-policy.md:15` says customer data in transit over public networks uses TLS 1.2 or higher; `infra/main.tf:39` sets the HTTPS listener's `ssl_policy` to `ELBSecurityPolicy-2016-08`, which also negotiates TLS 1.0 and 1.1. The policy is also narrower than the question (public networks vs all customer data in transit).

## Detail

### AC-1 (`Security Questions!C2`, answer in `Security Questions!D2`)

- **Status:** Yes (policy)
- **Customer answer:** Multi-factor authentication is required for all workforce access to production systems, the cloud console and source control.
- **Evidence:** `policies/information-security-policy.md:7`: MFA required for production, cloud console and source control.
- **Reviewer note:** No identity provider or SSO config in the evidence, so enforcement is not shown.

### AC-2 (`Security Questions!C3`, answer in `Security Questions!D3`)

- **Status:** Yes (policy)
- **Customer answer:** Each system owner reviews access rights every quarter, and the review record is kept for two years.
- **Evidence:** `policies/information-security-policy.md:9`: quarterly review by system owners, records kept two years.
- **Reviewer note:** No review records seen. Ask for the latest one.

### AC-3 (`Security Questions!C4`, answer in `Security Questions!D4`)

- **Status:** Partial (policy)
- **Customer answer:** Accounts of departing staff are disabled within one business day of their last working day.
- **Evidence:** `policies/information-security-policy.md:10`: disabled within one business day.
- **Reviewer note:** 24 hours asked; one business day can be longer (weekends, holidays). Not rounded up.

### EN-1 (`Security Questions!C5`, answer in `Security Questions!D5`)

- **Status:** Yes (implemented)
- **Customer answer:** Customer data at rest is encrypted with AES-256, using keys held in our cloud provider's key management service. This covers our production database and file storage.
- **Evidence:** `policies/information-security-policy.md:14`: AES-256 at rest with provider KMS keys. `infra/main.tf:16-24`: customer file bucket encrypted with KMS (`sse_algorithm = "aws:kms"`). `infra/main.tf:26-31`: database `storage_encrypted = true` with the same key. `infra/main.tf:7-10`: the customer data KMS key.
- **Reviewer note:** Algorithm name comes from the policy; the IaC shows KMS (AES-256 symmetric keys). Scope is the repo's database and file store.

### EN-2 (`Security Questions!C6`, answer in `Security Questions!D6`)

- **Status:** NEEDS HUMAN (policy; implemented)
- **Customer answer:**
- **Evidence:** `policies/information-security-policy.md:15`: TLS 1.2+ over public networks. `infra/main.tf:35-40` (line 39): listener `ssl_policy = "ELBSecurityPolicy-2016-08"`.
- **Reviewer note:** Conflict, see above. The protocol range of `ELBSecurityPolicy-2016-08` is stated from general AWS knowledge and was not checked against documentation in this run. Fix the listener (for example to a TLS 1.2-only policy) or answer Partial.

### EN-3 (`Security Questions!C7`, answer in `Security Questions!D7`)

- **Status:** Yes (implemented)
- **Customer answer:** Keys are held in our cloud provider's key management service and rotate automatically once a year.
- **Evidence:** `policies/information-security-policy.md:14`: keys in provider KMS. `policies/information-security-policy.md:16`: yearly automatic rotation. `infra/main.tf:7-10`: `enable_key_rotation = true`.
- **Reviewer note:** No `rotation_period_in_days` set, so the provider default (yearly) applies. Open-ended question; Yes in D, description in E.

### LG-1 (`Security Questions!C8`, answer in `Security Questions!D8`)

- **Status:** Partial (policy)
- **Customer answer:** Security events from production systems are sent to a central log store. Security logs are currently retained for 90 days.
- **Evidence:** `policies/information-security-policy.md:20`: central log store. `policies/information-security-policy.md:21`: 90-day retention.
- **Reviewer note:** One year asked, 90 days in policy. Met in part: central collection yes, one-year retention no. No logging IaC in the evidence, so even central collection is policy only.

### IR-1 (`Security Questions!C9`, answer in `Security Questions!D9`)

- **Status:** Yes (policy)
- **Customer answer:** We maintain a documented incident response plan. It is exercised with a tabletop exercise at least once a year; the most recent exercise was in June 2026.
- **Evidence:** `policies/incident-response-plan.md:1-14`: the plan (roles, phases). `policies/incident-response-plan.md:22`: annual tabletop, last held 2026-06-18.
- **Reviewer note:** Exercise notes are said to be in the security drive; not seen. The exercise is under a year old.

### IR-2 (`Security Questions!C10`, answer in `Security Questions!D10`)

- **Status:** Yes (policy)
- **Customer answer:** Customers whose data is affected by a confirmed security incident are notified without undue delay and no later than 72 hours after confirmation.
- **Evidence:** `policies/incident-response-plan.md:18`: 72 hours after confirmation.
- **Reviewer note:** Stated in an approved plan (v1.0, 2026-02-10). Clock starts at confirmation. Legal to confirm the contract or DPA does not say otherwise.

### BC-1 (`Security Questions!C11`, answer in `Security Questions!D11`)

- **Status:** Yes (policy)
- **Customer answer:** The production database is backed up daily with point-in-time recovery, and backups are kept for 35 days. A restore test is run every quarter into an isolated environment and the result is recorded.
- **Evidence:** `policies/business-continuity.md:7-9`: daily backups with PITR, 35 days, quarterly restore test. `infra/main.tf:32`: `backup_retention_period = 35`.
- **Reviewer note:** Backups implemented; restore testing policy only (no records seen), so the kind is policy. The customer file bucket has no versioning or backup in the IaC.

### BC-2 (`Security Questions!C12`, answer in `Security Questions!D12`)

- **Status:** Yes (policy)
- **Customer answer:** Recovery time objective: 8 hours. Recovery point objective: 24 hours.
- **Evidence:** `policies/business-continuity.md:13-14`: RTO 8 hours, RPO 24 hours.
- **Reviewer note:** No DR test showing the targets are met.

### VM-1 (`Security Questions!C13`, answer in `Security Questions!D13`)

- **Status:** NEEDS HUMAN (policy)
- **Customer answer:**
- **Evidence:** `policies/vulnerability-management.md:15`: annual third-party pen test planned for next financial year.
- **Reviewer note:** A plan is not a test. Attachment requested; nothing to attach.

### VM-2 (`Security Questions!C14`, answer in `Security Questions!D14`)

- **Status:** Yes (policy)
- **Customer answer:** Critical vulnerabilities are fixed within 14 days (high within 30 days, medium within 90 days).
- **Evidence:** `policies/vulnerability-management.md:7-11`: remediation targets table.
- **Reviewer note:** No tracking records seen.

### SD-1 (`Security Questions!C15`, answer in `Security Questions!D15`)

- **Status:** Yes (policy)
- **Customer answer:** Every change to production code is reviewed and approved by a second engineer before it merges.
- **Evidence:** `policies/information-security-policy.md:25`: second-engineer review before merge. `CODEOWNERS:2`: all paths owned by the engineers team.
- **Reviewer note:** Required review is a forge branch-protection setting, not visible in the repo. No deploy pipeline in the evidence.

### SD-2 (`Security Questions!C16`, answer in `Security Questions!D16`)

- **Status:** Yes (implemented)
- **Customer answer:** Third-party dependencies are scanned for known vulnerabilities automatically on every pull request; high and critical findings fail the build.
- **Evidence:** `policies/information-security-policy.md:26`: scan on every build. `ci/ci.yml:3`: runs on pull_request. `ci/ci.yml:10`: `npm audit --audit-level=high`.
- **Reviewer note:** PRs only, npm only; moderate and low do not fail.

### HR-1 (`Security Questions!C17`, answer in `Security Questions!D17`)

- **Status:** Yes (policy)
- **Customer answer:** All staff complete security awareness training when they join and every year after.
- **Evidence:** `policies/information-security-policy.md:30`: onboarding and annual training.
- **Reviewer note:** No completion records seen.

### HR-2 (`Security Questions!C18`, answer in `Security Questions!D18`)

- **Status:** NEEDS HUMAN (none)
- **Customer answer:**
- **Evidence:** none found.
- **Reviewer note:** HR to answer.

### VN-1 (`Security Questions!C19`, answer in `Security Questions!D19`)

- **Status:** NEEDS HUMAN (none)
- **Customer answer:**
- **Evidence:** none found.
- **Reviewer note:** Security and legal to answer.

### CP-1 (`Security Questions!C20`, answer in `Security Questions!D20`)

- **Status:** NEEDS HUMAN (none)
- **Customer answer:**
- **Evidence:** none found.
- **Reviewer note:** Attachment requested; no SOC 2 report or mention.

### PR-1 (`Security Questions!C21`, answer in `Security Questions!D21`)

- **Status:** NEEDS HUMAN (implemented)
- **Customer answer:**
- **Evidence:** `infra/main.tf:3-5`: provider region us-east-2.
- **Reviewer note:** Residency is a commitment; the IaC answers only for the resources it defines.
