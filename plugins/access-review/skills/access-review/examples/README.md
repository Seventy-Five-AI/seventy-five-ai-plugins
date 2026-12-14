# Sample inputs (synthetic)

Recorded, invented responses for a fake organization `htest-org` / `example.com`, review
date 2026-12-13. Every name, login, address and account is made up. AWS ARNs use the
placeholder `EXAMPLE-ACCT` instead of a real 12-digit account ID.

| File | Stands in for |
|------|---------------|
| `hr-roster.csv` | the HR export the user provides |
| `known-accounts.csv` | the user's list of service and break-glass accounts with owners |
| `approved-admins.csv` | the user's approved admin list |
| `github-*.json` | `gh api` responses (org, members, owners, 2fa_disabled, outside collaborators, repo collaborators, invitations) |
| `aws-credential-report.csv` | decoded `aws iam get-credential-report` |
| `aws-admin-entities.json`, `aws-group-Admins.json` | `aws iam list-entities-for-policy` (AdministratorAccess) and `aws iam get-group` |
| `google-users.csv` | `gam print users fields ...` |
| `entra-*.json` | Microsoft Graph users with signInActivity, userRegistrationDetails, roleAssignments, roleDefinitions |

The org is on a plan without the GitHub audit log API, so GitHub last activity is `unknown`.

Left out on purpose, so a run should list them as gaps (not checked): IAM Identity Center,
GitHub `2fa_insecure`, outside collaborators' 2FA, failed invitations and repos other than
`htest-app`, IAM role trust policies (`get-role`) and per-user policies, `gam print admins`,
Entra PIM-eligible assignments, and a sponsor list for guests and outside collaborators.
