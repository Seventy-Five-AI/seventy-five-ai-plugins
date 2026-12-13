---
name: incident-writeup
description: This skill should be used when the user asks to "write up the incident", "draft a postmortem", "post-incident review", "incident report", "RCA for the outage", "root cause analysis", or wants a blameless summary of an outage, data exposure or security event after it is resolved. Produces a short blameless write-up with impact, UTC timeline, root cause, action items and a PHI gate that routes possible breaches to the privacy officer.
---

# Incident write-up

Turn what is known about a resolved (or stabilised) incident into a short, blameless write-up
that a team can review in one meeting. The write-up describes systems and decisions, never
blames people, and never contains PHI.

## Gather first

Collect from the user, the chat, linked tickets, alerts, logs and deploy history:

- What users or systems saw, and when it started, was detected, was mitigated and was resolved.
- What changed shortly before (deploys, config, vendor changes, traffic).
- What was done to mitigate, in order, and by which role (on-call, vendor, DBA), not by name
  unless the user asks for names.
- Whether protected health information (PHI) or other sensitive data could have been seen,
  sent, altered, lost or made unavailable.

Ask only for what is missing and needed. Mark anything unconfirmed as `(unconfirmed)` rather
than guessing. Convert all times to UTC and keep one format (`2026-03-04 14:05 UTC`).

## PHI gate (do this before writing)

If PHI may have been involved in any way (wrong recipient, exposed bucket or log, lost device,
unauthorised access, ransomware, data altered or destroyed):

1. Put a **Privacy review required** banner at the top of the write-up.
2. State that the HIPAA breach determination (the four-factor risk assessment in 45 CFR
   164.402) belongs to the privacy or compliance officer, not to the incident author, and
   that notification clocks run from the date of **discovery**, so the review must start now.
3. Record only counts and categories (`~120 appointment records: name, date, clinic`), never
   identifiers, record contents, screenshots of records or patient names.
4. Do not decide "not a breach" in the write-up. Write the facts the privacy officer needs:
   what data, who received or accessed it, whether it was actually viewed or acquired, and
   what mitigation happened (deletion confirmed, access revoked, recipient attested).

If the user's material contains PHI, leave it out and say so in one line.

## Write

Use this structure. Keep it to one or two pages; cut empty sections rather than padding them.

```markdown
# Incident: <short title> (<YYYY-MM-DD>)

Severity: <SEV1-4 or the team's scale> · Status: <resolved | monitoring> · Author: <role>
<Privacy review required banner, if the PHI gate applies>

## Summary
Two to four sentences: what broke, who was affected, how long, how it was fixed.

## Impact
- Users / customers affected: <count or estimate, and which>
- Duration: <detected-to-resolved>, <start-to-resolved if different>
- Data: <none | categories and counts, no identifiers>
- Clinical or revenue effect: <e.g. orders delayed, claims not submitted, none known>

## Timeline (UTC)
| Time | Event |
| ---- | ----- |
| ... | First symptom / alert / customer report / mitigation / resolution |

## Root cause and contributing factors
The technical cause in plain words, then the conditions that let it happen or slowed
detection (missing alert, unclear runbook, risky default). Ask "why" until the answer is a
system or process, not a person.

## What went well / what was hard
Short bullets each.

## Action items
| Action | Type (prevent / detect / mitigate / process) | Owner (role) | Due | Tracking |
| ------ | --------------------------------------------- | ------------ | --- | -------- |
```

## Quality checks before handing back

- Every action item is specific, has an owner role and a due date, and would have prevented,
  shortened or detected this incident. Drop vague items ("be more careful").
- The timeline shows detection time separately from start time; call out the gap if large.
- No names in blame position, no PHI, no secrets, tokens or internal hostnames that the
  user did not ask to include.
- If the incident touched a vendor or payer, note whether their status page or ticket
  confirms the cause; if not, mark the cause `(unconfirmed)`.

Save to the path the user gives, or to the repo's existing postmortem folder if one exists
(look for `postmortems/`, `docs/incidents/`, `docs/ops/`); otherwise return it in the reply.
