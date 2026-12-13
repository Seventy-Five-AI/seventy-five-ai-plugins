# SOC 2 evidence checklist: {{company / system name}}

> Working aid for evidence preparation only. This is not an audit, an attestation, a readiness
> opinion or legal advice; only a licensed CPA firm issues a SOC 2 report. Statuses reflect
> evidence found on the dates shown, not an auditor's conclusion.

| | |
| --- | --- |
| System in scope | {{products, environments, cloud accounts}} |
| Categories | Security {{+ Availability / Confidentiality / Processing Integrity / Privacy}} — chosen by: {{user / repo doc at path}} |
| Report type and period | {{Type 1 as of YYYY-MM-DD / Type 2 YYYY-MM-DD to YYYY-MM-DD / to confirm}} |
| Criteria version | 2017 Trust Services Criteria (revised points of focus, 2022) — auditor confirmed: {{yes / to confirm}} |
| Subservice organizations | {{provider: carved out (inherited) / included}} |
| Repository revision | {{commit SHA}} |
| Last updated | {{YYYY-MM-DD}} by {{who or "Claude, soc2-evidence"}} |

Status key: `covered` design and operating evidence, dated in period · `partial` incomplete ·
`missing` not found · `external` lives outside the repo · `inherited` subservice organization ·
`n/a` out of scope (reason given).

## Summary

| Group | Covered | Partial | Missing | External | Inherited | N/A |
| --- | --- | --- | --- | --- | --- | --- |
| {{CC1 Control environment}} | | | | | | |

### Top gaps (ranked by audit risk)

1. {{criterion}}: {{gap}} — owner: {{role}} — next action: {{one ticket-sized step}}
2.
3.
4.
5.

## Criteria

### {{CC6}} {{group name}}

| ID | Control (what we do) | Status | Evidence source | Owner | Evidence date | Gap |
| --- | --- | --- | --- | --- | --- | --- |
| {{CC6.1}} | {{one sentence}} | {{status}} | `{{path:line}}`, {{CI job / document / system}} | {{role or name}} | {{date or range; collected YYYY-MM-DD}} | {{one concrete action, or "none"}} |

<!-- Repeat the group block for each criteria group in scope. -->

## Recurring controls (Type 2)

| Control | Criterion | Frequency | Instances in period | Last instance | Owner | Gap |
| --- | --- | --- | --- | --- | --- | --- |
| Access review | CC6.2, CC6.3 | {{quarterly}} | {{n of expected}} | {{date}} | | |
| Risk assessment | CC3.2 | {{annual}} | | | | |
| Restore test | A1.3 | {{annual}} | | | | |
| Vendor review | CC9.2 | {{annual}} | | | | |
| Security awareness training | CC1.4, CC2.2 | {{annual}} | | | | |
| Policy review | CC5.3 | {{annual}} | | | | |

## Inherited controls

| Provider | Report reviewed (type, period) | Criteria relied on | Complementary user entity controls handled | Reviewed by / date |
| --- | --- | --- | --- | --- |
| {{cloud provider}} | | | | |

## Change log

- {{YYYY-MM-DD}}: {{what changed in this checklist}}
