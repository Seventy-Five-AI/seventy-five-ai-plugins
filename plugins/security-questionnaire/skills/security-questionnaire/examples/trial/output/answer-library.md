# Security answer library

Reusable answers to security questionnaire topics, each backed by evidence in this repo.
Drafted with the security-questionnaire skill; a working aid, not an audit or attestation.
Only entries marked `approved` may be reused word for word. Review every entry by its
review date.

Evidence paths are relative to `examples/trial/company/`. Example Test Co is fictional.

Last updated: 2026-12-13

## mfa-workforce: MFA for workforce access to production

- **Status:** draft
- **Answer:** Yes
- **Customer answer:** Multi-factor authentication is required for all workforce access to production systems, the cloud console and source control.
- **Evidence:**
  - `policies/information-security-policy.md:7` (policy): MFA required for production, cloud console and source control
- **Caveats:** policy only; no identity provider configuration seen.
- **Last verified:** 2026-12-13
- **Review by:** 2027-12-13
- **Used in:** trial questionnaire, 2026-12-13

## access-review: periodic review of user access rights

- **Status:** draft
- **Answer:** Yes
- **Customer answer:** Each system owner reviews access rights every quarter, and the review record is kept for two years.
- **Evidence:**
  - `policies/information-security-policy.md:9` (policy): quarterly review, records kept two years
- **Caveats:** policy only; no review records seen.
- **Last verified:** 2026-12-13
- **Review by:** 2027-12-13
- **Used in:** trial questionnaire, 2026-12-13

## offboarding-access-removal: removing access when staff leave

- **Status:** draft
- **Answer:** Partial
- **Customer answer:** Accounts of departing staff are disabled within one business day of their last working day.
- **Evidence:**
  - `policies/information-security-policy.md:10` (policy): disabled within one business day
- **Caveats:** one business day does not meet a 24-hour requirement; grade against what each questionnaire asks. Policy only.
- **Last verified:** 2026-12-13
- **Review by:** 2027-12-13
- **Used in:** trial questionnaire, 2026-12-13

## encryption-at-rest: customer data encrypted at rest

- **Status:** draft
- **Answer:** Yes
- **Customer answer:** Customer data at rest is encrypted with AES-256, using keys held in our cloud provider's key management service. This covers our production database and file storage.
- **Evidence:**
  - `policies/information-security-policy.md:14` (policy): AES-256 at rest with provider KMS keys
  - `infra/main.tf:16-24` (implemented): file storage bucket uses KMS server-side encryption
  - `infra/main.tf:26-31` (implemented): database storage encrypted with the same key
- **Caveats:** covers the production file store and database defined in this repo; laptops and third-party services are not covered.
- **Last verified:** 2026-12-13
- **Review by:** 2027-12-13
- **Used in:** trial questionnaire, 2026-12-13

## key-management: encryption key custody and rotation

- **Status:** draft
- **Answer:** Yes
- **Customer answer:** Keys are held in our cloud provider's key management service and rotate automatically once a year.
- **Evidence:**
  - `policies/information-security-policy.md:14` (policy): keys held in provider KMS
  - `policies/information-security-policy.md:16` (policy): automatic yearly rotation
  - `infra/main.tf:7-10` (implemented): customer data key with `enable_key_rotation = true` (provider default period, yearly)
- **Caveats:** one key in this repo; other keys, if any, not covered.
- **Last verified:** 2026-12-13
- **Review by:** 2027-12-13
- **Used in:** trial questionnaire, 2026-12-13

## log-retention: central security logging and retention

- **Status:** draft
- **Answer:** Partial
- **Customer answer:** Security events from production systems are sent to a central log store. Security logs are currently retained for 90 days.
- **Evidence:**
  - `policies/information-security-policy.md:20` (policy): central log store
  - `policies/information-security-policy.md:21` (policy): 90-day retention
- **Caveats:** Partial against a one-year requirement (central collection met, retention not); Yes where 90 days or less is asked. No logging IaC seen.
- **Last verified:** 2026-12-13
- **Review by:** 2027-12-13
- **Used in:** trial questionnaire, 2026-12-13

## ir-plan-testing: documented incident response plan and annual exercise

- **Status:** draft
- **Answer:** Yes
- **Customer answer:** We maintain a documented incident response plan. It is exercised with a tabletop exercise at least once a year; the most recent exercise was in June 2026.
- **Evidence:**
  - `policies/incident-response-plan.md:1-14` (policy): the plan, roles and phases
  - `policies/incident-response-plan.md:22` (policy): annual tabletop, last held 2026-06-18
- **Caveats:** exercise notes not seen; the "most recent" date must be updated after each exercise. Weak for annual questions after 2027-06-18.
- **Last verified:** 2026-12-13
- **Review by:** 2027-06-18
- **Used in:** trial questionnaire, 2026-12-13

## ir-notification: customer notification of security incidents

- **Status:** draft
- **Answer:** Yes
- **Customer answer:** Customers whose data is affected by a confirmed security incident are notified without undue delay and no later than 72 hours after confirmation.
- **Evidence:**
  - `policies/incident-response-plan.md:18` (policy): notification within 72 hours of confirmation
- **Caveats:** a shorter deadline asked by a customer is a commitment for legal; clock starts at confirmation.
- **Last verified:** 2026-12-13
- **Review by:** 2027-12-13
- **Used in:** trial questionnaire, 2026-12-13

## backup-restore-test: daily backups and restore testing

- **Status:** draft
- **Answer:** Yes
- **Customer answer:** The production database is backed up daily with point-in-time recovery, and backups are kept for 35 days. A restore test is run every quarter into an isolated environment and the result is recorded.
- **Evidence:**
  - `policies/business-continuity.md:7-9` (policy): daily backups with PITR, 35 days, quarterly restore test
  - `infra/main.tf:32` (implemented): database backup retention 35 days
- **Caveats:** restore testing is policy only; the customer file bucket has no versioning or backup in the IaC.
- **Last verified:** 2026-12-13
- **Review by:** 2027-12-13
- **Used in:** trial questionnaire, 2026-12-13

## rto-rpo: recovery time and recovery point objectives

- **Status:** draft
- **Answer:** Yes
- **Customer answer:** Recovery time objective: 8 hours. Recovery point objective: 24 hours.
- **Evidence:**
  - `policies/business-continuity.md:13-14` (policy): RTO 8 hours, RPO 24 hours
- **Caveats:** targets only; no DR test result.
- **Last verified:** 2026-12-13
- **Review by:** 2027-12-13
- **Used in:** trial questionnaire, 2026-12-13

## vuln-remediation-sla: time limits for fixing vulnerabilities

- **Status:** draft
- **Answer:** Yes
- **Customer answer:** Critical vulnerabilities are fixed within 14 days (high within 30 days, medium within 90 days).
- **Evidence:**
  - `policies/vulnerability-management.md:7-11` (policy): remediation targets by severity
- **Caveats:** policy only; no tracking records.
- **Last verified:** 2026-12-13
- **Review by:** 2027-12-13
- **Used in:** trial questionnaire, 2026-12-13

## code-review: second-person review of code changes

- **Status:** draft
- **Answer:** Yes
- **Customer answer:** Every change to production code is reviewed and approved by a second engineer before it merges.
- **Evidence:**
  - `policies/information-security-policy.md:25` (policy): second-engineer review before merge
  - `CODEOWNERS:2` (implemented): all paths owned by the engineers team
- **Caveats:** required review is enforced (or not) by forge branch protection, which is not in the repo.
- **Last verified:** 2026-12-13
- **Review by:** 2027-12-13
- **Used in:** trial questionnaire, 2026-12-13

## dependency-scanning: scanning third-party dependencies

- **Status:** draft
- **Answer:** Yes
- **Customer answer:** Third-party dependencies are scanned for known vulnerabilities automatically on every pull request; high and critical findings fail the build.
- **Evidence:**
  - `policies/information-security-policy.md:26` (policy): scan on every build
  - `ci/ci.yml:3` (implemented): CI runs on pull requests
  - `ci/ci.yml:10` (implemented): `npm audit --audit-level=high`
- **Caveats:** pull requests only, npm only; moderate and low findings do not fail.
- **Last verified:** 2026-12-13
- **Review by:** 2027-12-13
- **Used in:** trial questionnaire, 2026-12-13

## security-training: annual security awareness training

- **Status:** draft
- **Answer:** Yes
- **Customer answer:** All staff complete security awareness training when they join and every year after.
- **Evidence:**
  - `policies/information-security-policy.md:30` (policy): onboarding and annual training
- **Caveats:** policy only; no completion records.
- **Last verified:** 2026-12-13
- **Review by:** 2027-12-13
- **Used in:** trial questionnaire, 2026-12-13
