# Evidence signals by topic

Where to look for each common questionnaire topic. Written for this plugin; topic names are
our own and do not follow any licensed questionnaire's structure. Search terms are
case-insensitive regex for Grep. Read every hit before citing it.

Evidence kinds: **policy** (a document says so), **implemented** (code, config or IaC shows
it), **record** (a report, log, ticket or exercise note shows it happened).

## Identity and access

| Topic | Policy terms | Code and config signals | Usually answered by |
| --- | --- | --- | --- |
| MFA | `multi-factor\|MFA\|2FA\|two-factor\|phishing-resistant\|passkey\|WebAuthn` | IdP config, `mfa`, `require_mfa`, `aws_iam_.*mfa`, SSO settings exported to the repo | policy + IdP config or screenshot |
| Least privilege / role-based access | `least privilege\|role-based\|RBAC\|need to know` | IAM policies (`Action": "*"` is a counter-signal), Kubernetes `Role`/`RoleBinding`, app role checks | policy + IaC |
| Access reviews | `access review\|recertif\|entitlement review\|quarterly review` | review records, tickets | policy + record |
| Offboarding | `terminat\|offboard\|leaver\|departure\|deprovision` | SCIM config, offboarding checklist | policy + record |
| Privileged and break-glass access | `privileged\|break.?glass\|emergency access\|admin account` | separate admin roles, session logging | policy + config |
| Passwords | `password\|passphrase\|complexity\|rotation` | auth library config, `minimum_password_length`, IdP policy | policy + config |

## Data protection

| Topic | Policy terms | Code and config signals | Usually answered by |
| --- | --- | --- | --- |
| Encryption at rest | `encrypt.*rest\|AES\|at rest` | `storage_encrypted`, `server_side_encryption`, `sse_algorithm`, `kms_key_id`, `encrypted = true`, `EncryptionConfiguration` | policy + IaC |
| Encryption in transit | `TLS\|SSL\|in transit\|HTTPS` | `ssl_policy`, `minimum_protocol_version`, `MinimumProtocolVersion`, `tls_version`, `ssl-protocols`, HSTS headers, `sslmode=require` | IaC (check the actual policy name's protocol range) |
| Key management | `key management\|KMS\|HSM\|key rotation` | `enable_key_rotation`, `rotation_period`, KMS/Key Vault/Cloud KMS resources | policy + IaC |
| Data classification and handling | `classif\|confidential\|restricted\|data handling` | data tags, DLP config | policy |
| Retention and deletion | `retention\|delet\|dispos\|purge` | lifecycle rules, `expiration`, TTL jobs, deletion endpoints | policy + config |
| Data location / residency | `region\|residen\|location\|hosted in` | provider `region`, replication config, backup regions, CDN, subprocessor list | IaC + subprocessor list (backups and subprocessors often sit elsewhere) |
| Tenant isolation | `isolat\|multi-tenant\|segregat` | row-level security, tenant ID checks, separate accounts/projects | code + docs |

## Operations

| Topic | Policy terms | Code and config signals | Usually answered by |
| --- | --- | --- | --- |
| Logging and monitoring | `log\|monitor\|SIEM\|audit trail` | CloudTrail / audit log resources, log shipping config, `retention_in_days`, alert rules | policy + IaC (retention is a number: compare it) |
| Vulnerability management | `vulnerab\|patch\|remediat\|CVE` | scanner config, Dependabot/Renovate, image scanning | policy + config |
| Dependency scanning | `dependenc\|SCA\|software composition` | `npm audit`, `pip-audit`, `osv-scanner`, `trivy`, `dependabot.yml`, Snyk config | CI config |
| Penetration testing | `penetration\|pen test\|pentest\|red team` | report files, engagement letters | record (a plan is not a test) |
| Secure development | `code review\|peer review\|SDLC\|secure coding` | `CODEOWNERS`, branch protection exported to the repo, PR templates, SAST in CI (`semgrep`, `codeql`) | policy + config; branch protection settings live in the forge, not the repo |
| Change management | `change management\|change request\|approval` | deploy pipelines with approvals, environment protection rules | policy + CI config |
| Secrets management | `secret\|credential\|vault` | secret manager references, no plaintext secrets, secret scanning in CI | config |
| Malware / endpoint protection | `anti-?malware\|endpoint\|EDR\|antivirus` | MDM profiles | policy + record |

## Resilience

| Topic | Policy terms | Code and config signals | Usually answered by |
| --- | --- | --- | --- |
| Backups | `backup\|snapshot\|point-in-time` | `backup_retention_period`, `point_in_time_recovery`, backup plans, `aws_backup_plan` | policy + IaC |
| Restore testing | `restore test\|recovery test\|DR test` | drill records | record |
| RTO / RPO | `RTO\|RPO\|recovery time\|recovery point` | DR docs | policy |
| Availability and redundancy | `high availability\|multi-AZ\|redundan\|failover` | `multi_az`, replica counts, multiple zones | IaC |
| Business continuity plan | `business continuity\|BCP\|disaster recovery` | | policy + exercise record |

## Incidents

| Topic | Policy terms | Code and config signals | Usually answered by |
| --- | --- | --- | --- |
| Incident response plan | `incident response\|IR plan\|severity` | on-call config, runbooks | policy |
| Plan testing | `tabletop\|exercise\|simulation` | exercise notes | record |
| Customer notification | `notif\|without undue delay\|hours` | | policy or contract (a deadline not in a policy is a commitment: NEEDS HUMAN) |

## People and third parties

| Topic | Policy terms | Code and config signals | Usually answered by |
| --- | --- | --- | --- |
| Security training | `awareness\|training` | training platform records | policy + record |
| Background checks | `background check\|screening\|vetting` | | policy (HR) |
| Confidentiality agreements | `NDA\|confidentiality agreement` | | policy (HR/legal) |
| Vendor / subprocessor management | `vendor\|supplier\|subprocessor\|third.?party risk` | subprocessor list, vendor reviews | policy + record |

## Governance and compliance

| Topic | Policy terms | Code and config signals | Usually answered by |
| --- | --- | --- | --- |
| Security policy and ownership | `information security policy\|CISO\|security officer\|approved by` | | policy (check version and review date) |
| Risk assessment | `risk assessment\|risk register` | | record |
| Audit reports and certifications | `SOC 2\|ISO 27001\|HITRUST\|PCI` | report files | record handed over by the user; never claimed from mentions alone |
| Privacy and regulatory | `GDPR\|HIPAA\|CCPA\|DPA\|BAA` | | policy + contract templates |
| Insurance | `cyber insurance\|liability` | | NEEDS HUMAN |
