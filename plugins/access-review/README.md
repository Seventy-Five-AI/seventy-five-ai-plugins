# access-review

A skill for the periodic user access review: who has access, at what privilege, whether they
still should, and what a human should remove.

The `access-review` skill pulls members, roles, last activity and MFA state through the CLIs
you are already signed in to, compares them with an HR roster you provide, and flags:

- **Departed staff** who still have live access (and any activity after their end date).
- **Stale and never-used** accounts and access keys (default 90 days; your threshold wins).
- **Missing MFA**, admins first, and org-level 2FA not enforced.
- **Admin sprawl**: every admin listed per system, admins not on your approved list.
- **Shared, generic and break-glass accounts**: owner, MFA, recent use.
- **Outside collaborators and guests** without a sponsor or end date.
- **AWS root**: root access keys, root without MFA, recent root sign-in.
- Pending invitations and accounts nobody owns.

It writes two files in a private location you choose: `access-review-record.md` (scope,
identities used, sources, gaps, findings by severity with evidence, sign-off block) and
`removal-list.csv` (one proposed action per row, with blank decision and approver columns).

**It never removes, disables or changes access.** It runs list, get and report calls only,
records anything it could not check, and hands the removal list back to a person. It is a
working aid, not an audit, an attestation or legal advice.

| System | Through | What it reads |
|--------|---------|---------------|
| GitHub organization | `gh api` | members, owners, 2FA-disabled lists, outside collaborators and their repo roles, invitations; audit log on Enterprise Cloud |
| AWS IAM | `aws iam` | credential report (passwords, MFA, access-key use, root row), AdministratorAccess holders |
| AWS IAM Identity Center | `aws sso-admin`, `aws identitystore`, `aws cloudtrail lookup-events` | users, groups, permission sets, account assignments, `UserAuthentication` sign-ins |
| Google Workspace | GAM, or the Admin SDK Directory API | admin flags, last login, 2-Step Verification, suspended, admin roles |
| Microsoft Entra ID | Microsoft Graph via `az rest` or Graph PowerShell | users with `signInActivity`, MFA registration details, directory role assignments, guests |

## Install

```
/plugin install access-review@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install access-review --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

## Example prompts

- "Run our quarterly access review for the GitHub org and AWS. HR roster is in `~/reviews/roster.csv`."
- "Who still has access after leaving? Check Google Workspace against this leavers list."
- "List every admin in Entra and AWS and tell me which ones lack MFA."
- "Review our GitHub outside collaborators and pending invitations."
- "Run an access review using the sample files in the plugin's examples folder." (synthetic data, no CLI calls)

## Needs

- The CLIs for the systems in scope, already signed in with read access: `gh` (token with
  `read:org`; owner for the 2FA filters), `aws` (for example the `SecurityAudit` managed
  policy), GAM or Admin SDK read access, `az` or Microsoft Graph PowerShell with
  `User.Read.All`, `AuditLog.Read.All` and `RoleManagement.Read.Directory`.
- An HR roster export (name, work email, status, end date; optional GitHub username). Without
  it the departed-staff check is skipped and the record says so.

## Limits

- GitHub has no last-activity field outside the Enterprise Cloud audit log (180 days); on
  other plans GitHub activity is recorded as `unknown`, never as stale.
- Identity Center sign-ins come from CloudTrail event history (90 days) unless you have a
  trail or CloudTrail Lake; per-user Identity Center MFA is not in the API.
- Entra `signInActivity` needs Entra ID P1 or P2 and `AuditLog.Read.All`;
  `lastSuccessfulSignInDateTime` exists only from December 2023. PIM-eligible roles are not
  listed.
- The IAM credential report covers two access keys per user and no service-specific
  credentials.
- Matching people to accounts is only as good as the roster; partial name matches are marked
  `unmatched`, not guessed.
- It is guidance for Claude, not a hook: it does not technically block a write command. Its
  rules tell Claude to run read-only calls only.

## Written against

Checked in December 2026 against: GitHub REST API version 2022-11-28 (organization members,
outside collaborators, repository collaborators, invitations, audit log docs); the AWS IAM
credential report format, AWS CLI v2 `sso-admin` and `identitystore` references and the IAM
Identity Center sign-in events guide; the Google Admin SDK Directory API `users` resource and
the GAM7 wiki (Users, Administrators); Microsoft Graph v1.0 `signInActivity`,
`userRegistrationDetails` and `unifiedRoleAssignment`; 45 CFR 164.308.

- <https://docs.github.com/en/rest/orgs/members>
- <https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_getting-report.html>
- <https://docs.aws.amazon.com/singlesignon/latest/userguide/understanding-sign-in-events.html>
- <https://developers.google.com/workspace/admin/directory/reference/rest/v1/users>
- <https://learn.microsoft.com/graph/api/resources/signinactivity>
