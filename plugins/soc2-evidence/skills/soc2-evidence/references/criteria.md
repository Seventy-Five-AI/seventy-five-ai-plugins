# SOC 2 Trust Services Criteria catalog

Working catalog for mapping a company's code, infrastructure and policies to the
**2017 Trust Services Criteria (with revised points of focus, 2022)**. The 2022 revision
changed the points of focus only; the criteria IDs are the same as in 2017. AICPA has a newer
draft revision in progress: confirm which version the auditor uses before relying on this
list.

**These are our own one-line summaries, not the AICPA text.** The points of focus are not
reproduced. For the exact wording, use the official document:

- AICPA, 2017 Trust Services Criteria (with revised points of focus, 2022):
  <https://www.aicpa-cima.com/resources/download/2017-trust-services-criteria-with-revised-points-of-focus-2022>
- AICPA SOC suite of services (SOC 2 overview):
  <https://www.aicpa-cima.com/topic/audit-assurance/audit-and-assurance-greater-than-soc-2>

Each row lists:

- **Summary**: what the criterion is about, in one line of our own words.
- **Signals**: search terms and file patterns (case-insensitive; adapt to the stack). A hit is
  a lead, not evidence; read it.
- **Typical evidence**: what an auditor usually asks to see. `ext` marks evidence that rarely
  lives in a repo.
- **Owner**: the role usually accountable. Confirm with the user.

---

## Security: common criteria (always in scope)

### CC1 Control environment

| ID | Summary | Signals | Typical evidence | Owner |
| --- | --- | --- | --- | --- |
| CC1.1 | Leadership sets and models an ethical tone for the organization. | `code of conduct`, `ethics`, `acceptable use`, `whistleblow` | Code of conduct; signed acknowledgements (ext); disciplinary policy | Leadership, HR |
| CC1.2 | A board or equivalent body, independent of management, oversees internal control. | `board`, `governance`, `charter`, `oversight` | Board or advisory charter; minutes showing security reviewed (ext) | Leadership |
| CC1.3 | Management defines structure, reporting lines, authority and responsibilities. | `org chart`, `roles and responsibilities`, `RACI`, `security officer`, `CODEOWNERS` | Org chart (ext); security roles doc; job descriptions | Leadership |
| CC1.4 | The organization hires, trains and keeps competent people. | `onboarding`, `training`, `background check`, `security awareness` | Hiring and background-check procedure; training completion records (ext) | HR, Security |
| CC1.5 | People are held accountable for their part in internal control. | `performance review`, `sanction`, `disciplinary`, `responsibilities` | Performance review process (ext); sanctions policy | HR, Leadership |

### CC2 Communication and information

| ID | Summary | Signals | Typical evidence | Owner |
| --- | --- | --- | --- | --- |
| CC2.1 | The organization gets or produces reliable information to run its controls. | `asset inventory`, `data flow`, `system description`, `architecture`, `data classification` | System description; architecture and data-flow diagrams; asset inventory | Engineering, Security |
| CC2.2 | Control responsibilities and objectives are communicated inside the organization. | `security policy`, `handbook`, `policy acknowledg`, `internal comms`, `report a concern` | Published policies; acknowledgement records (ext); internal reporting channel | Security, HR |
| CC2.3 | Control-relevant matters are communicated with customers and other outside parties. | `security.txt`, `trust`, `status page`, `terms`, `SLA`, `responsible disclosure`, `vulnerability disclosure` | Customer-facing security page; contracts and SLAs; disclosure policy; status page | Leadership, Security |

### CC3 Risk assessment

| ID | Summary | Signals | Typical evidence | Owner |
| --- | --- | --- | --- | --- |
| CC3.1 | Objectives are stated clearly enough that risks to them can be found. | `objectives`, `service commitments`, `system requirements`, `SLO` | Documented service commitments and system requirements | Leadership |
| CC3.2 | Risks to objectives are identified and analysed to decide how to handle them. | `risk register`, `risk assessment`, `threat model`, `likelihood`, `impact` | Dated risk assessment and register with treatment and owner | Security |
| CC3.3 | The chance of fraud is considered when assessing risk. | `fraud`, `insider threat`, `misuse`, `segregation of duties` | Fraud and insider-threat entries in the risk assessment | Security, Finance |
| CC3.4 | Changes that could significantly affect internal control are spotted and assessed. | `change in risk`, `new vendor`, `architecture review`, `ADR`, `reorg` | Risk reassessment triggers; ADRs or reviews for major changes | Security, Engineering |

### CC4 Monitoring activities

| ID | Summary | Signals | Typical evidence | Owner |
| --- | --- | --- | --- | --- |
| CC4.1 | Ongoing or periodic evaluations check that controls exist and work. | `internal audit`, `control testing`, `compliance scan`, `config rules`, `security hub`, `policy as code` | Continuous compliance tooling config; internal control test records; pen test report (ext) | Security |
| CC4.2 | Control deficiencies are assessed and reported promptly to those who can fix them. | `remediation`, `findings`, `POA&M`, `corrective action`, `tracking issue` | Findings tracker with owners and due dates; management reporting (ext) | Security, Leadership |

### CC5 Control activities

| ID | Summary | Signals | Typical evidence | Owner |
| --- | --- | --- | --- | --- |
| CC5.1 | Control activities are chosen and built to bring risks down to an acceptable level. | `control matrix`, `controls`, `mitigation`, `risk treatment` | Control matrix mapped to risks | Security |
| CC5.2 | General controls over technology are chosen and built. | `hardening`, `baseline`, `CIS`, `IaC`, `terraform`, `policy` | Infrastructure baselines; IaC with security settings; technology control list | Engineering, Security |
| CC5.3 | Controls are put in place through policies and the procedures that carry them out. | `policies/`, `procedure`, `runbook`, `SOP`, `review date` | Approved, dated policies with procedures; review history | Security |

### CC6 Logical and physical access

| ID | Summary | Signals | Typical evidence | Owner |
| --- | --- | --- | --- | --- |
| CC6.1 | Access to information assets is protected by logical access software, infrastructure and design. | `auth`, `SSO`, `SAML`, `OIDC`, `MFA`, `IAM`, `kms`, `encrypt`, `rbac`, `password policy` | SSO and MFA config; IAM policies in IaC; encryption at rest settings; auth middleware | Engineering, IT |
| CC6.2 | People get credentials only after approval, and lose them when they no longer need them. | `onboarding`, `offboarding`, `provision`, `deprovision`, `SCIM`, `access request` | Access request and approval records; offboarding tickets with timestamps (ext) | IT, HR |
| CC6.3 | Access is granted, changed and removed by role, with least privilege and separated duties. | `role`, `least privilege`, `permission`, `policy.json`, `admin`, `access review` | Role definitions; periodic access review records (ext); IAM without wildcards | IT, Security |
| CC6.4 | Physical access to facilities and hardware is limited to authorized people. | `data center`, `badge`, `office access`, `physical security` | Usually inherited from the cloud provider's SOC report; office badge logs if in scope | IT, Facilities |
| CC6.5 | Data and devices are retired only once the data on them cannot be recovered. | `disposal`, `wipe`, `decommission`, `crypto-shred`, `media sanitiz` | Disposal procedure; device wipe records (ext); cloud provider media destruction (inherited) | IT |
| CC6.6 | Logical access controls guard against threats from outside the system boundary. | `security group`, `firewall`, `WAF`, `ingress`, `0.0.0.0/0`, `vpn`, `bastion`, `rate limit` | Network rules in IaC; WAF config; no public admin ports | Engineering |
| CC6.7 | Data moving between parties or places is limited to authorized recipients and protected. | `TLS`, `https`, `HSTS`, `sftp`, `DLP`, `removable media`, `presigned`, `bucket policy` | TLS settings and minimum version; transfer restrictions; DLP or device policy | Engineering, IT |
| CC6.8 | Unauthorized or malicious software is prevented or detected. | `antivirus`, `EDR`, `malware`, `allowlist`, `image scan`, `dependabot`, `sbom`, `signed` | Endpoint protection coverage (ext); container and dependency scanning in CI | IT, Security |

### CC7 System operations

| ID | Summary | Signals | Typical evidence | Owner |
| --- | --- | --- | --- | --- |
| CC7.1 | Configuration changes that introduce vulnerabilities, and exposure to newly discovered vulnerabilities, are detected and monitored. | `vulnerability scan`, `trivy`, `snyk`, `codeql`, `config drift`, `aws config`, `patch` | Scanner jobs in CI; drift detection; vulnerability tickets with SLAs | Security, Engineering |
| CC7.2 | System components are watched for anomalies that suggest attack, failure or error. | `cloudtrail`, `guardduty`, `alarm`, `alert`, `siem`, `log group`, `prometheus`, `pagerduty` | Audit logging enabled; alert rules with routing; log retention | Engineering, Security |
| CC7.3 | Security events are evaluated to decide whether they are incidents. | `triage`, `severity`, `incident classification`, `security event` | Triage procedure with severity levels; triaged event records | Security |
| CC7.4 | Incidents are handled through a defined response program. | `incident response`, `IRP`, `on-call`, `postmortem`, `escalation` | Incident response plan; incident tickets and postmortems; tabletop record (ext) | Security, Engineering |
| CC7.5 | Recovery from incidents is planned and carried out. | `recovery`, `restore`, `rollback`, `lessons learned`, `post-incident` | Recovery steps in the plan; post-incident actions closed | Engineering |

### CC8 Change management

| ID | Summary | Signals | Typical evidence | Owner |
| --- | --- | --- | --- | --- |
| CC8.1 | Changes to infrastructure, data, software and procedures follow a controlled path from request and approval through testing to release. | `pull request`, `CODEOWNERS`, `required review`, `branch protection`, `ruleset`, `workflow`, `deploy`, `environment approval`, `migration` | Change policy; PR history with reviews; required checks and rulesets (export); deploy approvals; emergency change records | Engineering |

### CC9 Risk mitigation

| ID | Summary | Signals | Typical evidence | Owner |
| --- | --- | --- | --- | --- |
| CC9.1 | Risks of business disruption are identified and mitigated. | `business continuity`, `BCP`, `insurance`, `disaster recovery`, `multi-az`, `redundan` | BCP; DR design; cyber insurance (ext) | Leadership, Engineering |
| CC9.2 | Risks from vendors and business partners are assessed and managed. | `vendor`, `subprocessor`, `third party`, `due diligence`, `DPA`, `BAA`, `SOC report` | Vendor inventory with risk rating; annual vendor reviews; contracts (ext) | Security, Legal |

---

## Availability (optional)

| ID | Summary | Signals | Typical evidence | Owner |
| --- | --- | --- | --- | --- |
| A1.1 | Capacity and usage are tracked and planned so availability commitments can be met. | `autoscal`, `capacity`, `quota`, `utilization`, `load test` | Capacity dashboards and alarms; scaling config; capacity reviews | Engineering |
| A1.2 | Environmental protections, backups and recovery infrastructure are in place and maintained. | `backup`, `snapshot`, `point-in-time`, `PITR`, `retention`, `replica`, `multi-region`, `deletion_protection` | Backup config in IaC; backup monitoring; DR architecture; environmental controls inherited | Engineering |
| A1.3 | Recovery plans and procedures are tested. | `restore test`, `DR test`, `failover`, `game day`, `RTO`, `RPO` | Dated restore or failover test records with measured RTO and RPO | Engineering |

## Confidentiality (optional)

| ID | Summary | Signals | Typical evidence | Owner |
| --- | --- | --- | --- | --- |
| C1.1 | Confidential information is identified and kept protected. | `data classification`, `confidential`, `encrypt`, `access control`, `NDA`, `tag` | Classification policy; encryption and access controls on tagged data; NDAs (ext) | Security |
| C1.2 | Confidential information is disposed of when its retention period ends. | `retention`, `lifecycle`, `ttl`, `purge`, `delete job`, `expiration` | Retention schedule; lifecycle rules or deletion jobs; disposal records | Engineering, Security |

## Processing Integrity (optional)

| ID | Summary | Signals | Typical evidence | Owner |
| --- | --- | --- | --- | --- |
| PI1.1 | Definitions of the data processed and of the processing are kept and shared so processing can be done right. | `data dictionary`, `schema`, `spec`, `openapi`, `contract` | Data definitions; API and processing specifications | Engineering |
| PI1.2 | Inputs are checked so that they are complete and accurate. | `validate`, `zod`, `joi`, `pydantic`, `schema validation`, `reject` | Input validation code and tests; rejected-input handling | Engineering |
| PI1.3 | Processing is complete, accurate and on time. | `idempoten`, `retry`, `reconcil`, `checksum`, `transaction`, `dead letter`, `SLA` | Job monitoring; reconciliation checks; error queues worked | Engineering |
| PI1.4 | Outputs are complete, accurate and reach only the intended recipients on time. | `output`, `report`, `export`, `delivery`, `recipient`, `webhook` | Output checks; delivery confirmation; recipient authorization | Engineering |
| PI1.5 | Stored inputs, in-process items and outputs stay complete and accurate. | `integrity`, `checksum`, `versioning`, `immutable`, `backup verif` | Storage integrity controls; versioning; backup verification | Engineering |

## Privacy (optional)

| ID | Summary | Signals | Typical evidence | Owner |
| --- | --- | --- | --- | --- |
| P1.1 | People are told how their personal information is handled. | `privacy policy`, `privacy notice`, `/privacy` | Published privacy notice with version history | Legal |
| P2.1 | People are told their choices, and consent is obtained and recorded where needed. | `consent`, `opt-in`, `opt-out`, `cookie`, `preferences` | Consent capture and storage; preference handling | Legal, Engineering |
| P3.1 | Only the personal information needed for the stated purposes is collected. | `collect`, `minimiz`, `PII`, `personal data`, `form fields` | Data inventory showing purpose per field | Legal, Engineering |
| P3.2 | Explicit consent is obtained where required, with the consequences of refusing explained. | `explicit consent`, `sensitive data`, `special category` | Explicit consent flows and records | Legal, Engineering |
| P4.1 | Personal information is used only for the purposes given. | `purpose`, `use limitation`, `analytics`, `marketing` | Purpose mapping; restrictions on secondary use | Legal |
| P4.2 | Personal information is kept only as long as needed. | `retention`, `ttl`, `lifecycle`, `archive` | Retention schedule and enforcing jobs | Legal, Engineering |
| P4.3 | Personal information is disposed of securely. | `delete`, `erasure`, `purge`, `anonymi`, `crypto-shred` | Deletion jobs and records | Engineering |
| P5.1 | People can see the personal information held about them. | `DSAR`, `subject access`, `data export`, `download my data` | Access request procedure and fulfilled request log | Legal, Engineering |
| P5.2 | People can correct their information, and corrections reach third parties where needed. | `rectif`, `correct`, `update profile`, `amend` | Correction handling; downstream notification | Legal, Engineering |
| P6.1 | Personal information goes to third parties only with the person's consent, obtained before the disclosure. | `subprocessor`, `share`, `third party`, `DPA` | Subprocessor list; sharing agreements | Legal |
| P6.2 | Authorized disclosures of personal information are recorded. | `disclosure log`, `audit log`, `share event` | Disclosure records | Legal, Engineering |
| P6.3 | Unauthorized disclosures are recorded. | `breach`, `incident`, `unauthorized disclosure` | Breach and incident register | Security, Legal |
| P6.4 | Vendors with access to personal information commit to protecting it, and their compliance is checked periodically. | `DPA`, `BAA`, `vendor review`, `subprocessor` | Signed DPAs; vendor privacy reviews | Legal, Security |
| P6.5 | Vendors must report unauthorized disclosures to the company. | `breach notification`, `notify`, `DPA` | Notification clauses in vendor contracts (ext) | Legal |
| P6.6 | Affected people and authorities are notified of breaches as required. | `breach notification`, `notify regulator`, `incident communication` | Breach notification procedure; notification records | Legal, Security |
| P6.7 | People can get an account of the disclosures of their information. | `accounting of disclosures`, `disclosure report` | Procedure and records for disclosure reports | Legal |
| P7.1 | Personal information is kept accurate, complete and relevant. | `data quality`, `verify`, `validation`, `stale` | Data quality checks; update prompts | Engineering |
| P8.1 | Privacy questions, complaints and disputes are received, handled and monitored. | `privacy@`, `complaint`, `dispute`, `inquiry`, `DPO` | Contact channel; complaint log and resolution records | Legal |

---

## Criteria count check

Security 33 (CC1 5, CC2 3, CC3 4, CC4 2, CC5 3, CC6 8, CC7 5, CC8 1, CC9 2), Availability 3,
Confidentiality 2, Processing Integrity 5, Privacy 18. Total 61.
