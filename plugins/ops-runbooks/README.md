# ops-runbooks

Four short operations skills for health IT teams. Each one gathers what it needs, writes a
compact document and keeps PHI out of it.

| Skill | Ask Claude things like | What you get |
| ----- | ---------------------- | ------------ |
| `incident-writeup` | "Write up last night's outage", "draft a postmortem" | A blameless write-up: summary, impact, UTC timeline, root cause and contributing factors, action items with owners. A PHI gate puts a privacy-review banner on anything that may be a breach and leaves the breach call to the privacy officer. |
| `change-request` | "Write a change request for this migration", "what's the rollback plan" | A change request with risk tier (standard, normal, emergency) and what raised it, explicit PHI impact, pre-checks, steps, verification and a rollback someone else can run. |
| `downtime-playbook` | "The clearinghouse is down", "plan Saturday's EHR downtime", "write our downtime playbook" | A live checklist or a site playbook: confirm and size, declare and communicate, run downtime procedures (EHR and payer: eligibility, claims, prior auth), recover and reconcile, close out. |
| `vendor-baa-checklist` | "Do we need a BAA with this vendor?", "review this BAA" | A yes/no/likely on whether a BAA is needed, the nine required terms of 45 CFR 164.504(e) graded against the draft, practical gaps ranked by risk, and an onboarding checklist before PHI flows. |

Output goes to the path you name, or to the repo's existing incidents, changes or ops folder
when there is one; otherwise it comes back in the reply, ready to paste.

## Install

```
/plugin install ops-runbooks@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install ops-runbooks --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

## Config

None.

## Limits

- **Not legal, clinical or compliance advice.** The BAA checklist does not replace counsel,
  the breach determination stays with your privacy officer, and your site's approved
  downtime policy wins over the playbook.
- **No PHI.** Write-ups record counts and categories, never identifiers or record contents.
  If you paste PHI, the skills leave it out.
- **It writes, it does not act.** No tickets, pages, vendor calls or deploys are made for you.
- **Generic.** Vendor and payer contacts are placeholders unless you supply them.
