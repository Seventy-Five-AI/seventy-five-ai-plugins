---
name: access-review
description: This skill should be used when the user asks to "run an access review", "do a user access review", "quarterly access review", "who still has access", "find departed staff with access", "find stale accounts", "check for users without MFA", "list our admins", "review outside collaborators", or "offboarding audit" for a GitHub organization, AWS (IAM users, root, IAM Identity Center), Google Workspace or Microsoft Entra ID. It pulls members, roles, last activity and MFA state through the user's own read-only CLIs, compares them with an HR roster the user provides, and writes a review record plus a removal list for a human to approve. It never removes, disables or changes access.
---

# Access review

Run a periodic user access review: who has access, at what privilege, whether they still
should, and what a human should remove. The output is evidence (a review record) and a
decision list (the removal list). This skill reads; people decide and act.

## Hard rules

1. **Read only.** Run only list, get, describe, print and report commands. Never run a command
   that removes, suspends, disables, deletes, downgrades, rotates, invites or creates anything
   (for example `gh api -X DELETE|PUT|PATCH|POST`, `aws iam delete-*|detach-*|update-*|remove-*`,
   `aws sso-admin delete-*`, `gam update|delete|suspend`, `az ad user delete|update`,
   `az rest --method delete|patch|post`). The one write-like exception is
   `aws iam generate-credential-report`, which only builds the report.
2. **Never remove access**, even when the user says "go ahead". Hand the approved removal list
   back to the user to carry out through their own change process. If they want help with
   that, it is a separate task, outside this skill, with each change confirmed one by one.
3. **The user's own credentials.** Use the CLIs already signed in on this machine. Do not ask
   for, paste or store tokens or keys. If a call fails for lack of permission, record the gap
   ("not checked: needs `read:org`") and move on; never ask for a more powerful credential.
4. **Personal data stays private.** The record names people and their accounts. Ask where to
   save it (a private folder or the compliance drive), never in a public repo, and do not
   paste the roster or the findings into issues, PRs or chat tools.
5. **Unknown is not stale.** When a system gives no last-activity date (plan limits, licence,
   API gaps), write `unknown` and say why. Never infer inactivity from a missing field.
6. **A working aid, not an audit.** Say so in the record. It supports controls such as HIPAA
   45 CFR 164.308(a)(3)(ii)(C) and (a)(4)(ii)(C) or SOC 2 CC6.2 and CC6.3; it does not attest
   to them.

## Inputs to collect first

Ask in one message, accept "use defaults":

- **Systems in scope**: GitHub org name, AWS (which accounts, Identity Center in use?), Google
  Workspace domain, Entra tenant.
- **HR roster**: a CSV or sheet export with at least name, work email, status (active, leaver,
  leave of absence, contractor) and end date for leavers. Optional: GitHub username column;
  sponsor and end date for contractors. For outside collaborators and guests, ask for a
  sponsor and end date list, or record "none given".
  Without it, departed-staff checks are skipped and the record says so.
- **Known non-human and emergency accounts**: service accounts, bots, break-glass accounts,
  each with a named owner. Anything not on this list that looks shared gets flagged.
- **Approved admin list** per system, if one exists.
- **Review period**: since the last review, or the 90 days ending on the review date (both
  ends included).
- **Thresholds** (defaults, a finding only when strictly more than the number): stale after 90 days without activity; never-used accounts older
  than 30 days; unused access keys after 90 days; pending invitations older than 14 days.

## Workflow

### 1. Preflight

Confirm each CLI is signed in and to the right tenant, and print the identity used into the
record: `gh auth status`, `aws sts get-caller-identity`, `gam info domain`, `az account show`.
Create a dated evidence folder (for example `access-review-YYYY-MM-DD/raw/`) in the location
the user chose, and save every raw response there unchanged.

### 2. Pull the data

Use the verified commands in **`references/commands.md`**, one section per system. Pull, at
minimum: every account; its role or privilege; last activity with its source; MFA state;
account status; for GitHub, outside collaborators and pending invitations; for AWS, the root
row of the credential report and access-key use. Paginate fully (`--paginate`, `--all`,
`@odata.nextLink`). Note any call that failed and why.

### 3. Build one inventory

Normalize everything into one table, one row per account per system:

| system | account | person (HR match) | type | privilege | last activity (source) | MFA | status |

- **type**: human, service, shared, break-glass, guest, outside collaborator.
- **person**: match by work email first, then by the roster's GitHub column or a SAML/SSO
  identity, then by an account name equal to the email's local part (`ben.sample` for
  `ben.sample@example.com`, common for IAM users; note the method in the record), then by
  exact name. Never match on a partial name; mark `unmatched` instead.

### 4. Apply the checks

Use the rules and severities in **`references/checks.md`**:

- departed staff with live access;
- stale or never-used accounts and access keys;
- missing MFA (admins first), and org-level MFA not enforced;
- admin sprawl: every admin listed, admins not on the approved list, counts per system;
- shared, generic and break-glass accounts (owner, MFA, recent use);
- outside collaborators and guests (sponsor, end date, permission);
- AWS root use, root access keys, root without MFA;
- unmatched accounts with no owner.

Each finding cites the raw file and field it came from, so a reviewer can check it. When one
account trips several checks: if one action makes the others unnecessary (remove, disable or
suspend the account), keep that one and fold the rest into its reason; otherwise keep one
finding per distinct action (for example confirm owner, and separately require MFA). Activity
after an end date always gets its own `open incident review` row. A merged finding takes the
highest severity among the findings it covers.

### 5. Write the outputs

Use **`references/record-template.md`** for both files:

- `access-review-record.md`: scope, who ran it with which identity, date, sources, gaps not
  checked, inventory counts, findings by severity, and the sign-off block.
- `removal-list.csv`: one row per proposed action (remove, disable, downgrade, deactivate key,
  require MFA, confirm owner, set end date), with reason, evidence and blank `decision`,
  `approver` and `date_actioned` columns. Proposed actions are described in words, never as
  commands to paste.

### 6. Stop and hand back

Summarize in chat: counts by severity, the top items, and the gaps. Then stop. Do not act on
the list. Offer to re-run the review after the user has made changes, to record the evidence
that the removals happened.

## Additional resources

- **`references/commands.md`**: read-only CLI and API calls per system, with the fields they
  return and the permissions they need, checked against the vendors' docs.
- **`references/checks.md`**: the finding rules, severities and edge cases.
- **`references/record-template.md`**: the review record and removal list formats.
- **`examples/`**: synthetic, recorded responses for a fake org (`example.com`, all names and
  accounts invented) and an HR roster, to try the skill without touching a real system.
  Run the skill against the files instead of the CLIs: "run an access review using the
  sample files in the plugin's examples folder".
