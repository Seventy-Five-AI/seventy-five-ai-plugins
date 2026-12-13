# ONC certification evidence checklist: {{product name}}

> Readiness tracking only. Certification is decided by an ONC-Authorized Certification Body
> after testing by an ONC-Authorized Testing Lab. Statuses below reflect evidence found in this
> repository on the date shown, not a test result.

| | |
| --- | --- |
| Product / module | {{name, certified release or version}} |
| Edition | 2015 Edition Cures Update, as amended by {{latest HTI rule in force, verify}} |
| Criteria in scope | {{list}} — source: {{user / repo docs at path / inferred}} |
| Privacy and security approach | {{per (d) criterion: approach 1 (demonstrated) or 2 (external service, documented)}} |
| Repository revision | {{commit SHA}} |
| Last updated | {{YYYY-MM-DD}} by {{who or "Claude, onc-cert-tracker"}} |

Status key: `covered` code and asserting test cited · `partial` incomplete · `missing` not
found · `external` evidence lives outside code · `n/a` out of scope (reason given).

## Summary

| Criterion | Covered | Partial | Missing | External | N/A |
| --- | --- | --- | --- | --- | --- |
| {{170.315(x)(n) name}} | | | | | |

### Top gaps (ranked by certification risk)

1. {{criterion}}: {{gap}} — next action: {{one issue-sized step}}
2.
3.
4.
5.

## Criteria

### 170.315({{x}})({{n}}) {{criterion name}}

Standards to verify against the current CCG / Test Procedure: {{standards and versions, or `verify`}}

| # | Requirement | Status | Evidence | Note |
| --- | --- | --- | --- | --- |
| 1 | {{requirement line}} | {{status}} | `{{path:line}}`, test `{{file > test name}}` | {{why partial / missing}} |

**Missing evidence**

- [ ] {{concrete action, one issue or PR in size}}

**External evidence to collect**

- [ ] {{test-tool report, attestation, public URL, study}} — owner: {{ }} — stored at: {{ }}

<!-- Repeat the criterion block for each criterion in scope. -->

## Conditions and Maintenance of Certification

| Condition | Status | Evidence | Note |
| --- | --- | --- | --- |
| API documentation publicly accessible (170.404) | | | |
| Real world testing plan and results (170.405) | | | |
| Attestations (170.406) | | | |
| Information blocking, assurances, communications (170.401–170.403) | | | |
| Mandatory disclosures / transparency | | | |

## Change log

- {{YYYY-MM-DD}}: {{what changed in this checklist}}
