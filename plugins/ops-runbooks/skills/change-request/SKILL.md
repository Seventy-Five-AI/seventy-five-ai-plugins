---
name: change-request
description: This skill should be used when the user asks to "write a change request", "draft an RFC for this change", "CAB submission", "change ticket", "plan a maintenance window", "what's the rollback plan", or is about to make a production change (deploy, migration, config, firewall, interface or vendor cutover) that needs approval. Produces a short change request with risk tier, PHI impact, implementation steps, test evidence, rollback and verification.
---

# Change request

Draft a change request that an approver can say yes or no to in a few minutes. It names the
risk honestly, shows that the change was tested, and gives a rollback that someone other than
the author could run.

## Gather first

Read the diff, PR, migration or plan the user points to, then establish:

- What changes, where (environment, service, interface), and why now.
- Who and what is affected: users, downstream systems, interfaces (HL7, FHIR, X12), vendors.
- Whether the change touches PHI: new access paths, storage, logging, retention, encryption,
  sharing with a new party, audit logging.
- How it was tested and where the evidence is (CI run, staging test, dry run).
- Whether it can be rolled back, how long that takes, and whether rollback loses data.

Ask only for what cannot be found. Never invent test results.

## Pick the risk tier

| Tier | When | Approval |
| ---- | ---- | -------- |
| Standard | Pre-approved, repeatable, low risk, has a runbook (cert rotation, routine patch) | Per team policy, often none |
| Normal | Anything else planned | Reviewer or change board before the window |
| Emergency | Fixing an active incident or imminent risk | Fast approval now, full review after |

Raise the tier when any of these hold: irreversible data migration, PHI access or flow
changes, an interface partners depend on, a vendor cutover, no tested rollback, or a change
during clinical peak hours. Say which factor raised it.

## Write

```markdown
# Change: <short title>

Tier: <standard | normal | emergency> · Requested by: <role> · Window: <date, start-end with timezone>
Linked: <issue / PR / incident>

## What and why
Two or three sentences.

## Impact
- Systems and interfaces: <list>
- Users: <who notices, and expected downtime or degradation, if any>
- PHI: <none | what changes: access, storage, logging, sharing, retention>
- Dependencies and partners to notify: <list or none>

## Risk
Main ways this could go wrong, likelihood, and how each is reduced.

## Pre-checks
- [ ] Backups / snapshots taken and restorable: <how verified>
- [ ] Test evidence: <link to CI, staging run, dry run>
- [ ] Notifications sent: <who, when>

## Implementation steps
Numbered, copy-pasteable where possible, each with the expected result.

## Verification
How to confirm success right after the change (health checks, a test transaction, metrics,
interface ACKs) and who watches for how long.

## Rollback
Trigger (what result means roll back), numbered steps, time to complete, data effect.
If rollback is impossible, say so in bold and describe the forward-fix plan instead.

## Communication
Before, during and after: who is told and through which channel.
```

## Quality checks before handing back

- The rollback names a trigger and can be run by someone other than the author.
- PHI impact is stated explicitly, even when it is "none".
- Times include a timezone; clinical systems avoid peak hours unless justified.
- Emergency changes include a line committing to a follow-up review and, if an incident
  caused them, a link to the incident write-up.
- No secrets, credentials or customer names in the request.

Save to the path the user gives or the repo's change folder if one exists; otherwise return
it in the reply, ready to paste into the team's change tool.
