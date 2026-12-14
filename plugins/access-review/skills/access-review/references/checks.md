# Checks, severities and edge cases

Severity: **Critical** (act this week), **High** (act within the review cycle), **Medium**
(fix or justify), **Low** (tidy up), **Info** (record only). Raise one level when the account
holds admin or owner rights, unless the check already names an admin severity, is itself
about admin rights (section 4), or is about break-glass accounts or AWS root (sections 5 and
7 set their own severities); never raise more than one level. Every finding cites the raw
file and field. "Older than N days" means strictly more than N days before the review date.

## 1. Departed staff with live access (High; Critical if admin)

An account matched to a roster row with status `leaver` and an end date before the review
date, and the account is still active (GitHub member or collaborator, IAM user with an active
password or key, Identity Center user with an assignment, Google user not suspended, Entra
user with `accountEnabled: true`).

- Leave of absence is not departure: record as Info and check the user's policy.
- When the system gives no activity data (`unknown`), say in the finding's reason that
  "activity after end date" could not be checked.
- Activity after the end date is a separate, more serious finding: report it as **Critical**
  and recommend the user's incident process, not just removal.
- A suspended Google user or disabled Entra user is no longer a live login, but list it as
  Low if it still holds an admin role (or a licence or shared-resource ownership the user
  reports; the commands here do not pull those).

## 2. Stale and never-used (Medium)

- Last activity older than the stale threshold (default 90 days).
- Never used and created more than 30 days ago (`password_last_used: no_information` with no
  key use; Google `lastLoginTime` at the 1970 epoch; Entra `signInActivity` empty while
  `createdDateTime` is old).
- Active access key not used for 90 days, or never used: propose deactivating the key, not the
  user.
- Action for a stale or never-used account: `disable account` / `suspend user` for people and
  guests; `confirm owner and purpose` for service accounts.
- Break-glass accounts on the known-accounts list are exempt: no use is the expected state.
- `unknown` activity is never stale. List those accounts once under "activity not available"
  with the reason.

## 3. MFA (High for admins and root, Medium otherwise)

- GitHub: login in the `2fa_disabled` list; `2fa_insecure` (SMS) is Low. Org setting
  `two_factor_requirement_enabled: false` is one Medium finding for the org.
- IAM user with `password_enabled: TRUE` and `mfa_active: FALSE`. Keys-only users have no
  console MFA to check; note them under access keys instead.
- Google: `isEnrolledIn2Sv: false` (High for `isAdmin` or `isDelegatedAdmin`); enrolled but
  `isEnforcedIn2Sv: false` for that user is Info (one line listing them, not one per user).
- Entra: `isMfaRegistered: false`; admins first (`isAdmin: true`).
- Identity Center: per-user MFA is not in the API; record the directory setting only.

## 4. Admin sprawl (Medium per unapproved admin; Info for the count)

List every admin per system: GitHub owners, IAM principals with `AdministratorAccess` or
`*:*` inline policies, Identity Center permission sets with `AdministratorAccess` and who
reaches them (directly or through groups), Google super and delegated admins, Entra role
assignments for privileged roles (Global Administrator, Privileged Role Administrator,
User Administrator, Security Administrator and similar).

- Admin not on the user's approved admin list: Medium. This includes IAM roles: read who
  can assume each admin role from its trust policy (`aws iam get-role`) and list them.
- No approved list given: list every admin with "confirm need and owner" instead of a finding.
- Report the count per system. A common rule of thumb is a small number of owners (for
  example two to four Global Administrators in Entra); quote the user's own policy if they
  have one rather than a number of our own.

## 5. Shared, generic and break-glass accounts

Spot them by an empty roster match plus a generic name (`admin`, `ops`, `shared`, `team`,
`test`, `svc`, `bot`, `deploy`, `breakglass`, `emergency`) or a mailbox-style address.

- On the known-accounts list with an owner: no finding (inventory only), but check the items
  below.
- Not on the list: Medium "confirm owner and purpose" (High if admin).
- A human login shared by several people: High; propose individual accounts.
- Break-glass: should exist, have strong MFA (record the method as a gap where the system
  does not show it), a named owner, and almost no use. Missing MFA:
  Critical. Any sign-in in the period: Medium "attach the ticket that justified it".
- Service accounts with console passwords: Medium. Unused or old keys fall under section 2,
  not here.

## 6. Outside collaborators and guests (Medium without sponsor or end date)

GitHub outside collaborators (with repo and `role_name` from the repo collaborators call),
Entra `userType: Guest`, Google external users with admin roles.

- Each needs a sponsor and an end date. Missing either: Medium.
- Admin or maintain rights on a repo: raise to High.
- Matched to a roster leaver (contractor ended): treat as departed staff.
- A roster contractor who is a full member or user (not a collaborator or guest) with no end
  date: Medium "set sponsor and end date".

## 7. AWS root (per account)

From the `<root_account>` row of the credential report:

- `access_key_1_active` or `access_key_2_active` is `TRUE`: Critical.
- `mfa_active: FALSE`: Critical.
- `password_last_used` within the review period: Medium "confirm the task needed root".
- For organizations with centralized root access management, member accounts may have no
  root credentials at all; that is the good case, record Info.

## 8. Pending invitations and unmatched accounts (Low)

- Invitation older than 14 days: Low, propose cancelling.
- Account with no roster match, not on the known-accounts list, and no other finding: Low
  "find an owner"; it moves to Medium at the next review if still unowned.

## Not findings

- An account that is merely inactive while on approved leave.
- `unknown` values caused by plan or licence limits (they go in the gaps section).
- Bots and apps listed by the platform as `type: Bot` when on the known-accounts list.
