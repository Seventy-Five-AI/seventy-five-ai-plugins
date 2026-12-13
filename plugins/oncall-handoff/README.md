# oncall-handoff

A skill that writes the on-call shift handoff: the note the next person reads in two minutes
and acts on.

Give it a window (or it uses the last 12 hours) and whatever you have. It gathers:

- **PRs merged** in the window with `gh pr list --state merged --search "merged:START..END"`,
  flagging reverts, migrations, infrastructure, flag and config changes.
- **Deploys and rollbacks** from GitHub Actions runs (`gh run list --created`), GitHub
  Deployments and their latest status, releases, and any deploy log you paste. Each rollback is
  paired with the deploy it undid.
- **Config changes** from `git log` over infrastructure and config paths: what changed and
  where, never the values.
- **Alerts that fired** from an export you paste or point to (PagerDuty, Opsgenie,
  Alertmanager, Grafana, Datadog, CloudWatch, New Relic; CSV or JSON), grouped by alert with
  fire count, first and last time, and state at handoff (firing, acked, resolved, flapping).
- **Open incidents** from what you say or `incident`-labelled issues: severity, state,
  hypothesis, next step, owner, link.
- **Watch items and promises made** (who was told what, by when), asked for if you have not
  said.

It writes a compact note with **Do first** (at most three actions) at the top, every time in
UTC, links instead of pasted logs, and a **Sources and gaps** line saying what it could not
read.

**PHI and secret gate.** It never copies raw log lines, alert descriptions, stack traces or
request bodies; it leaves out patient and customer identifiers, emails, phone numbers,
account numbers, tokens, keys and signed-URL query strings, rewriting alert names that embed
one; it runs a final pattern scan over the draft; and it marks incidents that may involve PHI
exposure for privacy review without making the breach call.

## Install

```
/plugin install oncall-handoff@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install oncall-handoff --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

## Ask Claude things like

- "Write my on-call handoff for 20:00 to 08:00 UTC. Alerts export is in `~/Downloads/incidents.csv`."
- "Hand off my shift for the payments repos; I promised support an update at 09:00."
- "What happened on call overnight? Here's the Alertmanager JSON." (paste)

The note is saved to the path you name, or to an existing `handoffs/`, `oncall/`,
`docs/oncall/` or `ops/handoffs/` folder; otherwise it comes back in the reply, ready to paste.

## Needs

- `gh` signed in, for PRs, runs, deployments and incident issues. Without it the skill uses
  `git log` and what you paste, and says what was missing.
- An alert export, if you want alerts in the note. It does not call paging or monitoring APIs.

## Limits

- **It writes, it does not act.** No pages are acknowledged, no incidents changed, no
  messages posted.
- **Only what it can see.** Console changes, chat promises and vendor incidents appear only if
  you mention them; deploy systems outside GitHub need a pasted log.
- **Alert exports vary.** Column names differ by tool; it maps them by meaning and says when a
  field (such as resolved time) was missing.
- **The pattern scan is a backstop**, not a guarantee: read the note before you post it.

Written against `gh` 2.101.0 and GitHub's documented
[search syntax](https://docs.github.com/en/search-github/getting-started-with-searching-on-github/understanding-the-search-syntax),
[workflow runs](https://docs.github.com/en/rest/actions/workflow-runs#list-workflow-runs-for-a-repository)
and [deployments](https://docs.github.com/en/rest/deployments/deployments#list-deployments)
REST APIs (December 2026).
