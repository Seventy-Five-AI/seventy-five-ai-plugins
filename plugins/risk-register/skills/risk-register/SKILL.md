---
name: risk-register
description: This skill should be used when the user asks to "build a risk register", "update our risk register", "do a HIPAA risk analysis", "security risk assessment for HIPAA", "SRA", "164.308(a)(1)(ii)(A)", "risk analysis for ePHI", "score these risks", "likelihood and impact", "what are our top risks", "which risks are overdue for review", or "operational risk register" for any company. Finds an existing register first, then builds or updates one in Markdown or CSV with assets, threats, vulnerabilities, 5x5 likelihood x impact, existing controls, residual risk, treatment, owner and review date, mapping each score to the HHS SRA Tool's Low / Moderate / High / Critical levels.
---

# Risk register

Build and keep a risk register. Two kinds, often in one file:

- **HIPAA security risk analysis** for anything that creates, receives, maintains or
  transmits ePHI: the analysis required by 45 CFR 164.308(a)(1)(ii)(A) and the risk
  management plan of 164.308(a)(1)(ii)(B).
- **Operational risk register** for any company: outages, vendors, key people, money,
  legal, security and delivery risks.

This is a working aid. It is not legal advice, an audit, an attestation or a certification,
and it never says an organization "is HIPAA compliant". Put that sentence in the register
header (the template has it) and say it once in the reply.

## Ground rules

- **Find before you write.** Never start a second register next to an existing one.
- **Score with the house scale, every time.** 5x5, score = likelihood x impact, SRA level by
  the bands in `references/scoring.md`. Those bands are ours, not HHS's; the header says so.
- **Residual drives decisions.** Rate likelihood and impact with today's controls in place.
  Controls count only when there is evidence (a config, a policy, a test, a ticket, a person
  who confirmed it); otherwise list them as "claimed, not verified" and do not lower the score.
- **Every row has an owner and a review date.** No owner known: write `owner: TBD (ask
  <role>)` and list it as an open question. Never invent a person's name.
- **No PHI, no secrets.** Assets are described by type, location and rough volume, never by
  record contents, real patient names, hostnames that reveal internals, keys or passwords.
  If a source contains PHI or a credential, record that as a finding without quoting it.
- **The user decides acceptance.** Draft treatments; leave `accept` decisions and the
  "Approved by" line for a named person.

## Workflow

### 1. Find an existing register

Search the repo or folder the user points at, before asking anything else:

- File names: `*risk*register*`, `*risk-register*`, `*risk_analysis*`, `*risk-assessment*`,
  `*SRA*`, `*hipaa*risk*`, in `.md`, `.csv`, `.xlsx`, `.docx`, `.json`, `.yaml`.
- Likely folders: `docs/compliance/`, `docs/security/`, `compliance/`, `security/`, `risk/`,
  `policies/`, `docs/`.
- Content: `risk register`, `risk analysis`, `164.308`, `likelihood`, `residual risk`,
  `Security Risk Assessment`, `SRA Tool`.

Then:

- **Found one we can edit** (Markdown or CSV): update it in place. Keep its risk IDs, column
  order, human notes, sign-offs and accepted-risk records. Add missing columns at the end
  rather than reshaping. If it uses a different scale, do not silently convert: show the
  mapping you propose and ask, or add the house score in new columns beside the old ones.
- **Found one we cannot safely edit** (xlsx, docx, an SRA Tool `.sra` file or PDF export):
  read what can be read, write a Markdown or CSV register next to it that cites it as a
  source, and do not modify the original.
- **Found several:** list them with dates and ask which is current.
- **Found none:** say where you looked, then create one (step 3).

### 2. Set scope and collect

Ask only what the files cannot answer: register type (HIPAA, operational, both), what is in
scope, output format (Markdown, CSV or both) and path. Defaults: both kinds if the
organization handles ePHI; `docs/compliance/risk-register.md` (plus `risk-register.csv` if CSV
is wanted, or if the register has more than about 30 risks).

Collect evidence from what exists: architecture and data-flow docs, infrastructure as code,
auth and logging code, backup config, vendor list and BAAs, policies, incident write-ups,
prior assessments and SRA Tool reports, access reviews. Read each source before relying on
it, and keep a source list for the header.

For HIPAA scope, follow `references/hipaa-sra.md`: build the asset inventory first (every
place ePHI is stored, processed or sent, including vendors, backups, logs, laptops and
exports), then walk the threat and vulnerability prompts per asset.

### 3. Write the risks

For each threat and vulnerability pair (one row each; do not merge different
vulnerabilities to make a row look smaller):

1. `risk_id` (`R-001`, ...; keep existing IDs), a short `title`, `asset_ids`.
2. `threat` (who or what) and `vulnerability` (the weakness it would use).
3. `existing_controls`, each with its evidence (`path:line`, document, ticket or "confirmed by
   <role> on <date>").
4. Residual likelihood and impact, 1-5, from the tables in `references/scoring.md`; one line
   of reasoning in `notes` when a rating is not obvious. Inherent values optional.
5. `residual_score` = L x I and `sra_level` from the bands. Recompute; never copy a score.
6. `treatment` (`mitigate`, `transfer`, `avoid`, `accept`) and a `treatment_plan` made of
   issue-sized steps ("enforce MFA on the admin console; owner IT lead; due 2027-02-01"), not
   "improve security". For `mitigate`, a target L, I and score.
7. `owner`, `due_date`, `status` (`open`, `in progress`, `treated`, `accepted`, `closed`).
8. `review_date` from the level (Critical 30 days, High 90, Moderate 180, Low 365) unless the user's
   policy says otherwise; `last_reviewed` today when the row was reviewed.
9. For HIPAA rows, `sra_section` (1-7) and `cfr_ref`.

Use `references/register-template.md` for Markdown and `references/register-template.csv`
for CSV (same column names). In CSV, quote any field containing a comma, a quote or a line
break, and write dates as `YYYY-MM-DD`.

### 4. Check before saving

- Every row: score equals L x I, level matches the band, owner and review date present.
- HIPAA: every asset with `holds_ephi` yes or unknown has at least one risk row; every SRA
  Tool section has a row or a reason in the coverage table; the six-year documentation
  retention is noted in the header or a policy row.
- No High or Critical residual risk has `accept` without a named executive and a review
  within 90 days (30 for Critical).
- No PHI, secrets or internal hostnames in the file.
- Update the summary counts by level, top five risks (by residual score, then impact), overdue reviews
  (review date before today) and treatments past due, and add a change-log line.

### 5. Report back

In the reply: path(s) written, counts by SRA level, the top five risks with next steps,
overdue items, open questions (unknown owners, unverified controls, unknown ePHI locations),
and the working-aid sentence. Offer to open issues for the treatment steps; do not open them
unasked.

## Keeping it current

When asked "what's overdue" or "review the register": list rows whose `review_date` has
passed and treatments past `due_date`, ask for updates, rescore what changed, and log it.

Review again, whatever the date, after: a security incident or breach, a new system or
vendor that touches ePHI, a major architecture or hosting change, an acquisition or new site,
a change in law or guidance, or a failed control test. This is the "environmental or
operational changes" trigger in 164.308(a)(8).

## Pitfalls

- **A risk analysis is not a gap checklist.** Answering yes/no questions (like the SRA Tool's
  multiple-choice sections) finds vulnerabilities; the analysis still needs likelihood,
  impact and a level for each threat and vulnerability pair.
- **Scope is all ePHI, not the main database.** Backups, logs, analytics exports, support
  tickets, email, developer laptops and vendor copies are where registers usually miss.
- **Transfer is not removal.** A vendor with a BAA still leaves a residual risk to rate.
- **Encryption at rest is addressable, not optional.** If not implemented, the register must
  say why and what equivalent measure is used.
- **Scores drift upward when everyone rates their own area.** Calibrate: compare a few rows
  side by side before finalizing.

## Additional resources

- **`references/scoring.md`**: likelihood and impact scales, score bands, SRA level mapping,
  residual and treatment rules, review intervals.
- **`references/hipaa-sra.md`**: the requirement, OCR's elements of a risk analysis, the SRA
  Tool v3.7 sections as a coverage check, threat and vulnerability prompts, asset inventory
  columns.
- **`references/register-template.md`** and **`references/register-template.csv`**: the
  files to copy.
