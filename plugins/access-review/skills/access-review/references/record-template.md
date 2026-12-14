# Review record and removal list formats

## access-review-record.md

```markdown
# User access review: <organization>, <period, e.g. 2026 Q4>

> Working aid prepared with the access-review skill. It is not an audit, an attestation or
> legal advice. A named reviewer must check the findings and sign below.

- Review date: <YYYY-MM-DD>
- Prepared by: <person> using <identities from preflight, e.g. gh user, AWS caller ARN>
- Systems in scope: <list>
- HR roster: <file name, export date, row count>
- Known-accounts list: <file name or "none given">
- Thresholds: stale <90> days, never-used <30> days, unused keys <90> days, invitations <14> days
- Evidence folder: <path>/raw/ (raw responses, unchanged)

## Gaps (not checked)

| System | What was not checked | Why |
|--------|----------------------|-----|

## Inventory

| System | Accounts | Admins | Without MFA | Outside / guest | Unmatched |
|--------|----------|--------|-------------|-----------------|-----------|

Pending invitations are not accounts: count them separately. AWS root counts as an account
(not as an admin); IAM roles appear only in the admins table. For root, roles, service and
break-glass accounts, the Person column holds the owner from the known-accounts list, or
`n/a (root)` / `unknown`.

### All accounts

| System | Account | Person (match method) | Type | Privilege | Last activity (source) | MFA | Status |
|--------|---------|-----------------------|------|-----------|------------------------|-----|--------|

### Activity not available

<accounts whose last activity is `unknown`, grouped by reason; never treated as stale>

## Findings

### Critical
| # | System | Account | Person | Finding | Evidence (file: field = value) |
|---|--------|---------|--------|---------|-------------------------------|

### High
...

### Medium
...

### Low
...

### Info
...

## Admins per system

| System | Account | Person | Role | On approved list |
|--------|---------|--------|------|------------------|

## Sign-off

| Role | Name | Decision | Date |
|------|------|----------|------|
| Reviewer | | | |
| System owner | | | |
```

## removal-list.csv

One row per proposed action, Critical to Low; Info findings stay in the record, not here.
The last four columns are left blank for the approver.

```
id,system,account,person,proposed_action,reason,severity,evidence,decision,approver,date_actioned,notes
AR-001,github,<login>,<name>,remove from organization,departed <end date>,High,raw/github-members.json,,,,
```

Allowed `proposed_action` values, in words: `remove from organization`, `remove outside
collaborator`, `disable account`, `suspend user`, `remove admin role`, `downgrade to member`,
`deactivate access key`, `delete root access key`, `require MFA`, `confirm owner and purpose`,
`set sponsor and end date`, `cancel invitation`, `enable org-wide MFA requirement`,
`open incident review` (activity after an end date), `attach justification` (root or
break-glass use), `review role trust policy` (an admin role whose assumers are not known).
For GitHub owners use `downgrade to member`; `remove admin role` is for the other systems. No commands in this file: the approver acts
through their own change process.

`decision` values for the approver: `approved`, `rejected (keep: reason)`, `deferred (date)`.
