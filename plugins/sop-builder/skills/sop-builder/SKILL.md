---
name: sop-builder
description: This skill should be used when the user asks to "write an SOP", "document this procedure", "standard operating procedure for ...", "turn these notes into a procedure", "update the SOP index", "which SOPs are overdue for review", or describes a repeatable team process (front desk check-in, prior authorization intake, month-end close, customer onboarding, access requests, release day) that needs a written, approved procedure. Writes the SOP in the team's existing format and keeps an SOP index that flags overdue reviews.
---

# SOP builder

Write a standard operating procedure that a new team member can follow on their first day,
that an approver can sign, and that an auditor can match to the records it says it keeps.
Plain language, short numbered steps, and every decision point says what to do on each branch.

## 1. Find the existing SOP home and format first

Before writing anything, look for where the team already keeps procedures and copy that:

- Search the repo or the folder the user names for `sops/`, `SOPs/`, `procedures/`,
  `policies/`, `docs/sop*`, `docs/procedures`, `handbook/`, `runbooks/`, and files named
  `SOP-*`, `*-sop.md`, `*procedure*`, `SOP-INDEX*`, `INDEX.md` or `README.md` inside them.
- If SOPs exist: read two of them and the index. Follow their numbering scheme (for example
  `SOP-FIN-004`), section order, headings, front matter keys, file naming and tone, even when
  they differ from the template here. Add missing required content (owner, approval, review
  date) as extra sections rather than restructuring the house format.
- If a `.docx` template or SOP exists and the user wants Word output, follow its headings.
- If nothing exists: propose `sops/` with the template in
  [references/sop-template.md](references/sop-template.md) and `sops/SOP-INDEX.md`, say so in
  one line, and continue.

Never overwrite an approved SOP in place without bumping its version and adding a revision
history row.

## 2. Gather the procedure

Work from what the user gives (notes, a recorded walkthrough, an old document, a ticket
thread, a checklist) and ask only for what is missing and cannot be inferred:

- The trigger (what starts the procedure) and the end state (how you know it is done).
- Who does each step, by **role**, never by person's name (Front desk associate, AP clerk,
  Release manager). Names belong only in the owner and approver fields if the house format
  uses names; otherwise use roles there too.
- Systems and forms used, by generic name unless the user names their own (practice
  management system, ERP, ticketing system).
- Time limits (same day, within 2 business days, by business day 5).
- What can go wrong and who is told (exceptions and escalation).
- Records produced and where they live (system, folder, retention).
- Which controls or obligations the SOP supports, if the team tracks them (see section 4).

If the user's notes disagree with each other, ask rather than pick. Never invent a time
limit, a retention period or an approval threshold: mark it `TBD - confirm with <role>` and
list it at the end of your reply.

## 3. Write it

Use the house format if one exists; otherwise the template. Required content, whatever the
format:

| Section | What good looks like |
| ------- | -------------------- |
| Header | ID, title, version, status (Draft, In review, Approved, Retired), owner role, approver role, approval date, effective date, next review date |
| Purpose | One or two sentences: why this exists and what goes wrong without it |
| Scope | In scope and out of scope, sites or teams covered |
| Roles | Each role and what it does here. Add a RACI table when three or more roles share steps or approval (R does the work, A owns the outcome and signs off, exactly one A per activity; C is asked before; I is told after) |
| Prerequisites | Access, training, forms, system state needed before step 1 |
| Procedure | Numbered steps, one action each, starting with a verb, naming the role. Decision points as **If / Then / Otherwise** with a step number to jump to. Time limits inline |
| Exceptions and escalation | Known exceptions with their handling; who to escalate to, by role, and within what time |
| Records | What record each step leaves, where it is kept, who can see it, and how long it is retained (or `TBD`) |
| Controls supported | Optional. The control IDs or obligations this SOP helps meet, as the team names them |
| Related documents | Linked SOPs, policies, forms |
| Revision history | Version, date, change, author role, approver role |

Writing rules:

- Short sentences. One action per step. Sub-steps only when an action has parts that must
  happen together.
- Say what the person sees or checks, not just what they do ("Confirm the coverage dates
  include today's date of service").
- Put the most common path first; push rare cases into Exceptions.
- A flowchart is optional: add a Mermaid `flowchart TD` only when there are three or more
  decision points, and only if the house format allows diagrams.
- Default review cycle: 12 months from the effective date unless the user, the house format,
  or the control framework says otherwise. Say which you used.

### No sensitive data in SOPs

SOPs are read widely and kept for years. Examples, screenshots and sample values must be
obviously fake: patient "Test, Patient" with DOB 01/01/1900, member ID `HTEST0001`, phone
`555-0100`, state `ZZ`, vendor "Example Supply Co", invoice `INV-TEST-001`. Never put real
patient, customer, employee or vendor data, account numbers, passwords, door codes or system
credentials in an SOP. If the user pastes real data, use it only to understand the process,
replace it with placeholders in the SOP, and say you did.

## 4. Controls it supports (optional)

When the team maps procedures to a framework, list the control references they use (their
own control IDs, or framework references such as a HIPAA Security Rule section, a SOC 2
criterion ID, an ISO 27001 Annex A control number, or an internal finance control ID). Write
the reference and one line in your own words on how this SOP supports it. Do not paste
framework text, do not claim the SOP alone satisfies a control, and do not add frameworks the
team did not ask about. For HIPAA-covered teams, note that the Security Rule asks that
policies and procedures be retained for six years from creation or last effective date,
made available to the people who carry them out, and reviewed periodically (45 CFR
164.316(b)(2)); that is a reason to keep retired SOPs, not delete them.

This is a writing aid. It is not legal, compliance or clinical advice, and approval is the
approver's decision.

## 5. Keep the SOP index

After writing or updating an SOP, update the index (the existing one, or `SOP-INDEX.md` next
to the SOPs):

1. Read the header of **every** SOP in the folder, not only the one just written.
2. Write one row per SOP: ID, title (linked to the file), owner role, version, status,
   effective date, next review date, review state.
3. Review state, computed against today's date (state the date used at the top of the index):
   - `OVERDUE` when the next review date is before today, or missing on an approved SOP.
   - `Due soon` when it falls within the next 30 days.
   - `Current` otherwise. Drafts show `Draft`; retired SOPs show `Retired` and stay listed.
4. Sort by ID. Under the table, list overdue and due-soon SOPs with their owner role so the
   owner can be chased.

Never mark a review as done because the date was rolled forward; only a reviewed and
re-approved SOP gets a new next review date and a revision history row.

## 6. Word output (optional)

If the user wants `.docx`, use what they already have, in this order: a docx skill available
in the session; `pandoc` if installed (`pandoc SOP-X.md -o SOP-X.docx`, adding
`--reference-doc=<their template.docx>` when they have one); otherwise give them the Markdown
and say Word can open it. Do not install software without asking. Keep the Markdown as the
source of truth so the index can read it.

## 7. Hand back

Reply with: the file paths written, the index summary (counts of current, due soon, overdue),
every `TBD` that needs an answer and from which role, and anything you replaced because it
looked like real sensitive data.
