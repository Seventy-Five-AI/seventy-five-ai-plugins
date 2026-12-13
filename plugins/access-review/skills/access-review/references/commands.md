# Read-only commands per system

Every command here only reads. Replace `ORG`, `DOMAIN` and similar placeholders. Save each
response to the evidence folder as it comes back (`> raw/<name>.json`). Checked against the
vendors' documentation in December 2026; links at the end of each section.

## GitHub organization (`gh` CLI)

Needs a token with `read:org`. The 2FA filters work only for organization owners; for
anyone else they fail or return nothing, so record "MFA not checked" rather than "all fine".

| What | Command | Key fields |
|------|---------|-----------|
| Org settings | `gh api orgs/ORG` | `two_factor_requirement_enabled`, `default_repository_permission` |
| All members | `gh api --paginate "orgs/ORG/members?per_page=100"` | `login`, `id`, `type` (`User` or `Bot`) |
| Owners | `gh api --paginate "orgs/ORG/members?role=admin&per_page=100"` | `login` |
| Members without 2FA | `gh api --paginate "orgs/ORG/members?filter=2fa_disabled&per_page=100"` | `login` |
| Members with insecure 2FA (SMS) | `gh api --paginate "orgs/ORG/members?filter=2fa_insecure&per_page=100"` | `login` |
| One member's role | `gh api orgs/ORG/memberships/LOGIN` | `role` (`admin`, `member`, `billing_manager`), `state` |
| Outside collaborators | `gh api --paginate "orgs/ORG/outside_collaborators?per_page=100"` (also `filter=2fa_disabled`) | `login` |
| Their repo access | `gh api --paginate "repos/ORG/REPO/collaborators?affiliation=outside&per_page=100"` | `login`, `role_name`, `permissions.admin` / `push` / `pull` |
| Pending invitations | `gh api --paginate "orgs/ORG/invitations?per_page=100"` | `login`, `email`, `role`, `created_at`, `inviter.login` |
| Failed invitations | `gh api --paginate "orgs/ORG/failed_invitations?per_page=100"` | `failed_at`, `failed_reason` |

**Last activity.** GitHub has no per-member "last active" field in the REST API for most
plans. Organizations on GitHub Enterprise Cloud can query the audit log (180 days):
`gh api --paginate "orgs/ORG/audit-log?phrase=actor:LOGIN&per_page=100"` and take the newest
`@timestamp`. On other plans, write `unknown (no audit log API on this plan)` unless the user
supplies an export (for example the Enterprise dormant-users report or their SSO provider's
last sign-in for the GitHub app).

Docs: <https://docs.github.com/en/rest/orgs/members>,
<https://docs.github.com/en/rest/orgs/outside-collaborators>,
<https://docs.github.com/en/rest/collaborators/collaborators>,
<https://docs.github.com/en/organizations/keeping-your-organization-secure/managing-security-settings-for-your-organization/reviewing-the-audit-log-for-your-organization>

## AWS IAM users and root (`aws` CLI)

Needs `iam:GenerateCredentialReport`, `iam:GetCredentialReport` and read-only IAM list calls
(the AWS managed `SecurityAudit` or `ReadOnlyAccess` policy covers them). Run once per
account in scope, with `--profile` per account.

| What | Command |
|------|---------|
| Build the credential report (may take a few seconds; reused if under 4 hours old) | `aws iam generate-credential-report` |
| Download it (CSV, base64 in `Content`) | `aws iam get-credential-report --query Content --output text` then base64-decode into `raw/credential-report-<account>.csv` |
| Who holds AdministratorAccess directly or by group or role | `aws iam list-entities-for-policy --policy-arn arn:aws:iam::aws:policy/AdministratorAccess` |
| Members of a group that holds it | `aws iam get-group --group-name G` |
| Who can assume an admin role | `aws iam get-role --role-name R` (`Role.AssumeRolePolicyDocument`) |
| A user's policies and groups | `aws iam list-attached-user-policies --user-name U`, `aws iam list-user-policies --user-name U`, `aws iam list-groups-for-user --user-name U` |

Credential report columns used: `user`, `arn`, `user_creation_time`, `password_enabled`,
`password_last_used`, `mfa_active`, `access_key_1_active`, `access_key_1_last_used_date`,
`access_key_1_last_rotated`, and the same for key 2. The root user is the row named
`<root_account>`.

Read the values with care:

- `password_last_used` is `no_information` when the password was never used (or not since
  October 2014) and `N/A` when the user has no password.
- `access_key_N_last_used_date` is `N/A` when the key does not exist or was never used.
- The report covers only the first two access keys and no service-specific credentials;
  `additional_credentials_info` says when there are more.

Docs: <https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_getting-report.html>

## AWS IAM Identity Center (`aws` CLI)

Run from the management account (or the delegated administrator) in the Identity Center
Region.

| What | Command |
|------|---------|
| Instance and identity store | `aws sso-admin list-instances` (gives `InstanceArn`, `IdentityStoreId`) |
| Users | `aws identitystore list-users --identity-store-id ID` |
| Groups and memberships | `aws identitystore list-groups --identity-store-id ID`, `aws identitystore list-group-memberships-for-member --identity-store-id ID --member-id UserId=USER_ID` |
| Permission sets | `aws sso-admin list-permission-sets --instance-arn ARN`, `aws sso-admin describe-permission-set --instance-arn ARN --permission-set-arn PS`, `aws sso-admin list-managed-policies-in-permission-set --instance-arn ARN --permission-set-arn PS` |
| What a user or group can reach | `aws sso-admin list-account-assignments-for-principal --instance-arn ARN --principal-id ID --principal-type USER` (and `GROUP` for each of their groups) |

**Last activity.** Identity Center has no last-sign-in field in the API. Successful sign-ins
are CloudTrail `UserAuthentication` events from `signin.amazonaws.com` (event history keeps
90 days): `aws cloudtrail lookup-events --lookup-attributes AttributeKey=EventName,AttributeValue=UserAuthentication --region IDC_REGION`.
The user name is in `additionalEventData.UserName`. Older activity needs the organization's
CloudTrail trail in S3 or CloudTrail Lake; without it, write `unknown (90-day window)`.

**MFA.** Identity Center MFA is a directory setting, and with an external identity provider
it is enforced there. Record the setting the user confirms, or "not checked"; do not mark
individual users as missing MFA from this API.

Docs: <https://docs.aws.amazon.com/cli/latest/reference/sso-admin/list-account-assignments-for-principal.html>,
<https://docs.aws.amazon.com/singlesignon/latest/userguide/understanding-sign-in-events.html>

## Google Workspace (GAM or the Admin SDK)

GAM (GAM7 / GAMADV-XTD3) with a read scope, run by an admin:

```
gam print users fields primaryemail,name,isadmin,lastlogintime,isenrolledin2sv,isenforcedin2sv,suspended,archived,creationtime,orgunitpath > raw/google-users.csv
gam print admins > raw/google-admins.csv
```

In GAM `isadmin` is an alias that returns both `isAdmin` (super admin) and
`isDelegatedAdmin`. `gam print admins` lists every admin role assignment, including
delegated roles.

Admin SDK Directory API (`users.list`, `customer=my_customer`) gives the same fields:
`primaryEmail`, `isAdmin`, `isDelegatedAdmin`, `lastLoginTime`, `isEnrolledIn2Sv`,
`isEnforcedIn2Sv`, `suspended`, `archived`, `creationTime`, `orgUnitPath`. A `lastLoginTime`
of `1970-01-01T00:00:00.000Z` means the user has never signed in.

Docs: <https://developers.google.com/workspace/admin/directory/reference/rest/v1/users>,
<https://github.com/GAM-team/GAM/wiki/Users>, <https://github.com/GAM-team/GAM/wiki/Administrators>

## Microsoft Entra ID (Microsoft Graph through `az rest` or Graph PowerShell)

`signInActivity` needs `AuditLog.Read.All` plus a Microsoft Entra ID P1 or P2 licence, and a
reader role such as Global Reader or Reports Reader. If `az rest` returns 403 for it, the
Azure CLI token lacks that scope: use Microsoft Graph PowerShell
(`Connect-MgGraph -Scopes "User.Read.All","AuditLog.Read.All"`) or record "unknown".

```
az rest --method get --url "https://graph.microsoft.com/v1.0/users?\$select=id,displayName,userPrincipalName,mail,userType,accountEnabled,createdDateTime,signInActivity&\$top=999"
az rest --method get --url "https://graph.microsoft.com/v1.0/reports/authenticationMethods/userRegistrationDetails"
az rest --method get --url "https://graph.microsoft.com/v1.0/roleManagement/directory/roleAssignments?\$expand=principal"
az rest --method get --url "https://graph.microsoft.com/v1.0/roleManagement/directory/roleDefinitions?\$select=id,displayName"
```

Follow `@odata.nextLink` until it is gone. Fields used:

- users: `userType` (`Member` or `Guest`), `accountEnabled`, `createdDateTime`,
  `signInActivity.lastSuccessfulSignInDateTime` (preferred; recorded only since December
  2023), `signInActivity.lastSignInDateTime` (interactive), `lastNonInteractiveSignInDateTime`.
- userRegistrationDetails: `userPrincipalName`, `isMfaRegistered`, `isMfaCapable`, `isAdmin`,
  `methodsRegistered` (needs `AuditLog.Read.All`; not returned for disabled accounts).
- roleAssignments: `roleDefinitionId`, `principal`, `directoryScopeId`. Map the role id to its
  name with roleDefinitions. Eligible (PIM) assignments are separate and are not listed here.

Docs: <https://learn.microsoft.com/graph/api/resources/signinactivity>,
<https://learn.microsoft.com/graph/api/authenticationmethodsroot-list-userregistrationdetails>,
<https://learn.microsoft.com/graph/api/rbacapplication-list-roleassignments>
