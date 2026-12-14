# Risk register: {{organization or product}}

> Working aid, not legal advice, an audit or a certification. It records this organization's
> own judgment of its risks on the date shown. For HIPAA, it documents the risk analysis and
> risk management plan required by 45 CFR 164.308(a)(1)(ii)(A) and (B); whether it is
> "accurate and thorough" is for the organization, its counsel and its regulators to judge.

| | |
| --- | --- |
| Register type | {{HIPAA security risk analysis / operational risk register / both}} |
| Scope | {{systems, sites, vendors and data in scope; what is out and why}} |
| Method | 5x5 likelihood x impact, residual score drives treatment; scales and bands in "Scoring" below (ours, not HHS's) |
| Prepared by | {{names and roles; "drafted with Claude, risk-register skill" if so}} |
| Approved by | {{name, role, date}} (blank until a person approves) |
| Last full review | {{YYYY-MM-DD}} |
| Next full review | {{YYYY-MM-DD}} |
| Sources | {{docs, configs, interviews, SRA Tool report, prior register}} |

## Summary

| SRA level | Open risks | Overdue reviews | Treatments past due |
| --- | --- | --- | --- |
| Critical (20-25) | | | |
| High (15-16) | | | |
| Moderate (5-12) | | | |
| Low (1-4) | | | |

### Top risks

1. {{risk_id}} {{title}}: residual {{score}} {{level}}; next step {{action}}, {{owner}}, {{due}}
2.
3.
4.
5.

## Asset inventory

| asset_id | asset | type | holds_ephi | ephi_volume | location | owner | vendor_and_baa | notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |

## Risks

Columns match `risk-register.csv` when both are kept.

| risk_id | title | asset_ids | threat | vulnerability | existing_controls | L | I | score | sra_level | treatment | treatment_plan | target | owner | due_date | status | review_date | sra_section | cfr_ref |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |

L and I are residual (with existing controls). Inherent values, when kept, go in the CSV or in
a note.

## SRA Tool coverage

| Section | Rows | Note |
| --- | --- | --- |
| 1 SRA basics | | |
| 2 Policies, procedures, documentation | | |
| 3 Workforce | | |
| 4 Data (technical safeguards) | | |
| 5 Practice (physical safeguards) | | |
| 6 Vendors | | |
| 7 Contingency planning | | |

## Accepted risks

| risk_id | accepted by (name, role) | reason | expires |
| --- | --- | --- | --- |

## Scoring

Likelihood and impact 1-5 (definitions below); score = L x I. SRA level: 1-4 Low, 5-12
Moderate, 15-16 High, 20-25 Critical. These bands are Seventy-Five AI's, not HHS's; the HHS SRA
Tool uses the same four level names but its own rating key.
{{paste or link the likelihood and impact tables actually used}}

## Change log

| Date | Who | Change |
| --- | --- | --- |
| {{YYYY-MM-DD}} | {{who}} | Register created |
