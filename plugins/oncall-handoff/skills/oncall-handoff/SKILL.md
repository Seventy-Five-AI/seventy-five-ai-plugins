---
name: oncall-handoff
description: This skill should be used when the user asks to "write the on-call handoff", "hand off my shift", "shift handoff", "end of shift notes", "on-call summary for the next shift", "what happened on call overnight", "pager handover", or wants a summary of what happened during an on-call window for the person taking over. Produces a compact handoff in UTC: what to do first, open incidents and their state, alerts that fired (from pasted or file exports), deploys and rollbacks, PRs merged (via gh), config changes, watch items and promises made, with links instead of pasted logs and a PHI and secret gate.
---

# On-call handoff

Write the note the next on-call reads in two minutes and acts on. It covers one time window,
records state rather than story, links to evidence instead of pasting it, and never carries
PHI, customer identifiers or secrets.

## 1. Fix the window and scope

- Window: start and end of the shift. If the user gives none, use the last 12 hours ending
  now and say so in the note. Convert every time to UTC and write it one way:
  `2026-03-04 14:05 UTC` (`14:05` inside tables once the date is clear). When a source uses
  local time or an offset, convert it; when the zone is unknown, mark the time `(zone?)`.
- Scope: team, services and repos covered. Default to the current repo.
- From and to: the outgoing and incoming on-call, by role or handle if the user gives them.

## 2. Gather from the sources that exist

Use each source that is available; skip the rest and list it under **Sources and gaps**.
Never block on a missing source.

**PRs merged** (needs `gh` signed in; repeat per repo):

```bash
gh pr list --repo OWNER/REPO --state merged --limit 200 \
  --search "merged:2026-03-04T20:00:00+00:00..2026-03-05T08:00:00+00:00" \
  --json number,title,url,mergedAt,author,baseRefName,labels
```

The search date syntax (ISO 8601, `..` ranges, optional `THH:MM:SS+00:00`) is GitHub's
[search syntax](https://docs.github.com/en/search-github/getting-started-with-searching-on-github/understanding-the-search-syntax).
`--limit` defaults to 30, so keep it high. Flag PRs whose title starts with `Revert` (a
rollback), and PRs that touch migrations, infrastructure, feature flags or config.

**Deploys and rollbacks:**

- GitHub Actions runs in the window:
  `gh run list --repo OWNER/REPO --created "2026-03-04T20:00:00+00:00..2026-03-05T08:00:00+00:00" --limit 200 --json workflowName,displayTitle,event,headBranch,headSha,status,conclusion,createdAt,url`.
  Keep deploy, release, rollback and promote workflows; drop plain CI unless it failed on the
  default branch.
- GitHub Deployments (no date filter in the API, so filter on `created_at`):
  `gh api "repos/OWNER/REPO/deployments?per_page=100" --jq '.[] | select(.created_at >= "2026-03-04T20:00:00Z" and .created_at < "2026-03-05T08:00:00Z") | {id, environment, ref, sha, created_at}'`,
  then `gh api repos/OWNER/REPO/deployments/ID/statuses --jq '.[0].state'` for the latest
  state (`success`, `failure`, `error`, `in_progress`, `queued`, `pending`, `inactive`).
- `gh release list` for releases cut in the window, and any deploy log the user pastes
  (Argo CD, Spinnaker, CodeDeploy, Heroku, Vercel, a chat channel export).

A rollback is a revert PR, a rollback workflow run, a redeploy of an older SHA, or a deploy
the user says was rolled back. Pair each rollback with the deploy it undid.

**Config changes:** `git log --since="<start>" --until="<end>" --date=iso-strict --format="%h %ad %s" -- <config paths>`
over paths such as `infra/`, `terraform/`, `k8s/`, `helm/`, `cdk/`, `config/`,
`*.tf`, `*.yaml` under deploy folders, and feature-flag files. Add console or flag changes
the user reports. Name what changed and where, not the values: never copy a secret, key,
connection string or token, even when the diff shows one.

**Alerts:** from an export the user pastes or points to (PagerDuty, Opsgenie, Alertmanager,
Grafana, Datadog, CloudWatch, New Relic: CSV or JSON). Read the fields that carry name,
severity, service, triggered, resolved and status, whatever they are called. Group by alert
name: count, first and last fire in UTC, and state at handoff (`firing`, `acked`,
`resolved`, `flapping` when it fired three or more times). Never query a paging or
monitoring API with credentials the user has not supplied for this.

**Incidents:** what the user says, a pasted incident list, or issues:
`gh issue list --repo OWNER/REPO --label incident --state all --search "updated:>=2026-03-04T20:00:00+00:00" --json number,title,state,url,labels,updatedAt`
(use the label the repo actually uses). For each: severity, state (`investigating`,
`mitigated`, `monitoring`, `resolved`), current hypothesis, next step, owner, link.

**Watch items and promises:** ask the user if they have not said. A watch item is something
not yet broken that the next shift should look at (a disk at 80 percent, a queue draining
slowly, a vendor incident open). A promise is anything someone was told: "I'll update support
at 09:00", "the customer success team expects a root cause by Friday". Each promise gets who
was told (team or role), what, and by when in UTC.

## 3. PHI and secret gate (before writing)

Treat every alert payload, log line, ticket body and chat message as possibly holding PHI or
secrets.

1. **Never copy raw log lines, alert descriptions, stack traces, request bodies, query
   strings or SQL.** Summarise in one plain line and link to the source (dashboard, log query,
   incident, PR, run). The link is the evidence; the note is the pointer.
2. **No identifiers.** Leave out patient or customer names, MRNs and member IDs, emails,
   phone numbers, dates of birth, addresses, account and claim numbers, IP addresses tied to a
   person, user IDs and session IDs. Use counts and categories instead:
   `~40 failed eligibility checks for one payer`, not the records.
3. **No secrets.** No tokens, keys, passwords, connection strings, signed URLs or cookie
   values, including in links: drop query strings that carry `token=`, `sig=`, `X-Amz-Signature`
   or similar.
4. **Alert names that embed an identifier** (`Login failures for <email>`) are rewritten to
   the category (`Login failures for one user`).
5. If the user's material contained PHI or secrets, say in one line under **Sources and gaps**
   that it was left out, without repeating it.
6. If an incident may involve PHI exposure, add `Privacy review needed` to its row and leave
   the breach call to the privacy or security officer.

## 4. Write

Keep it to one screen where possible. Write `None.` for **Open incidents** and **Promises
made** when there are none (that is information); drop any other empty section.

```markdown
# On-call handoff: <team or service>, <YYYY-MM-DD HH:MM> to <YYYY-MM-DD HH:MM> UTC

From: <outgoing> · To: <incoming> · Written: <YYYY-MM-DD HH:MM> UTC

## Do first
1. <the single most urgent action, with a link>
2. <at most three items; each is an action, not a status>

## Open incidents
| Incident | Sev | State | Since (UTC) | Now / hypothesis | Next step | Owner | Link |

## Alerts fired (<N> fires, <M> distinct)
| Alert | Sev | Fires | First to last (UTC) | At handoff | Note |

## Deploys and rollbacks
| Time (UTC) | What | Env | Result | Link |

## PRs merged (<N>)
- <#123 title> (<HH:MM>) <flag: revert / migration / config / flag> <link>

## Config changes
- <HH:MM> <what changed, where> <link>

## Watch items
- <what to watch, the threshold that means act, and the link>

## Promises made
| To (team or role) | What | By (UTC) | Link |

## Sources and gaps
- Used: <gh PRs for REPO, alert export FILE, ...>. Missing: <source and why>.
- <PHI or secrets left out, if any>
```

Rules for the content:

- **Do first** is derived, not invented: a firing or flapping alert with no owner, an open
  incident's next step, a promise due in the next shift, a rollback not yet followed up.
- Link alerts to their incident, and deploys to the alerts that followed them, when the times
  line up; say `(timing only, unconfirmed)` if the link is only temporal.
- With more than 15 PRs, list the flagged ones and count the rest by label or area.
- State facts. Mark guesses `(unconfirmed)`. No blame, no names in blame position.

## 5. Check before handing back

Run a last scan over the draft and fix any hit (replace with a category or a link):

```bash
grep -nEi '[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|\b(MRN|DOB|SSN|member id)\b|\b[0-9]{3}-[0-9]{2}-[0-9]{4}\b|\(?[0-9]{3}\)?[ .-][0-9]{3}-[0-9]{4}|\b([0-9]{1,3}\.){3}[0-9]{1,3}\b|bearer [a-z0-9._-]{10,}|AKIA[0-9A-Z]{16}|eyJ[a-z0-9_-]{10,}\.|password=|token=|sig=|X-Amz-Signature' handoff.md
```

Then confirm: every time is UTC; every incident has a next step and an owner; every promise
has a deadline; every table row that came from a system has a link.

Save to the path the user gives, or to an existing `handoffs/`, `oncall/`, `docs/oncall/` or
`ops/handoffs/` folder as `YYYY-MM-DD-HHMM-handoff.md` (end of window, UTC); otherwise return
it in the reply, ready to paste into the team channel.
