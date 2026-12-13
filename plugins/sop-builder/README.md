# sop-builder

A skill that writes standard operating procedures for any team: clinic front desk check-in,
prior authorization intake, month-end close, customer onboarding, access requests, release day.
It also keeps an SOP index that flags overdue reviews.

The `sop-builder` skill:

- **Finds your SOP folder and format first** (`sops/`, `procedures/`, `policies/`, an existing
  index or `SOP-*` files) and copies its numbering, headings, front matter and tone. If there is
  none, it proposes `sops/` and a plain template.
- **Writes the SOP**: purpose, scope, roles (with a RACI table when three or more roles share
  the work), prerequisites, numbered one-action steps with **If / Then / Otherwise** decision
  points, exceptions and escalation, records kept and where, the controls it supports (when you
  track them), version, owner, approver, effective date and next review date, and a revision
  history.
- **Never invents** a time limit, retention period or approval threshold. Unknowns are marked
  `TBD - confirm with <role>` and listed back to you with the role to ask.
- **Keeps sensitive data out.** Steps name roles, not people. Examples use obviously fake
  values (`Test, Patient`, DOB 01/01/1900, member ID `HTEST0001`, `555-0100`). If you paste
  real patient, customer or employee data, it uses it only to understand the process, leaves
  it out of the SOP and tells you.
- **Updates the index**: reads every SOP's header, writes one row each, and marks the review
  state against today's date: `OVERDUE`, `Due soon` (within 30 days), `Current`, `Draft` or
  `Retired`, with a "needs attention" list naming each owner. Rolling a date forward is not a
  review; only a re-approved SOP gets a new review date.
- **Word output if you want it**, through tools you already have: a docx skill in the session,
  or `pandoc` with your reference template. It does not install anything without asking.

## Install

```
/plugin install sop-builder@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install sop-builder --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

## Example prompts

- "Write an SOP for front desk patient check-in from these notes."
- "Turn this Slack thread into a prior authorization intake procedure."
- "Document our month-end close: AP cutoff BD2, bank recs BD3, close by BD5."
- "Write the release day SOP and link it to our change management controls."
- "Which SOPs are overdue for review? Update the index."
- "Export SOP-FIN-001 to Word using our template."

## Config

None. The SOP format already in your repo wins over the built-in template.

## Limits

- **A writing aid, not compliance, legal or clinical advice.** Approval is the approver's
  decision, and listing a control does not mean the SOP alone satisfies it. The skill does not
  copy framework text (SOC 2, ISO, HIPAA); it writes the reference and a line in its own words.
- **Default review cycle is 12 months** from the effective date unless your format or
  framework says otherwise. For HIPAA-covered teams it notes that the Security Rule asks for
  policies and procedures to be kept six years and reviewed periodically
  ([45 CFR 164.316(b)(2)](https://www.ecfr.gov/current/title-45/subtitle-A/subchapter-C/part-164/subpart-C/section-164.316)),
  so retired SOPs stay listed rather than deleted.
- **Index dates are only as good as the headers.** An approved SOP with no next review date is
  flagged `OVERDUE`.
- **It writes files; it does not route approvals**, send reminders or publish to a document
  system.

Written against 45 CFR 164.316 as published on eCFR, checked 2026-12-13.
