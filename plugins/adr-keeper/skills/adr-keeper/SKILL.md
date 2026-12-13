---
name: adr-keeper
description: This skill should be used when the user asks to "write an ADR", "record this decision", "add an architecture decision record", "supersede ADR 3", "deprecate this ADR", "accept the proposed ADR", "mark the ADR as rejected", "write up the spike result", "record the spike outcome as an ADR", "update the ADR index", "link the ADR from the PR", or otherwise wants an architecture decision written down, renumbered, indexed or moved to a new status. Finds the repo's existing ADR folder and format and follows it, falling back to MADR 4.
---

# ADR keeper

Write and maintain architecture decision records (ADRs) the way the repo already does it.
A new record looks like its neighbours, gets the next free number, appears in the index, and
any record it replaces says so. The repo's own conventions always win over the defaults here.

## 1. Find the existing ADRs

Look before writing anything:

1. A `.adr-dir` file at the repo root or above (adr-tools): its single line is the folder.
2. A `.log4brains.yml` (log4brains): `project.adrFolder` is the folder, and each entry under
   `project.packages` may have its own `adrFolder`. log4brains names files
   `YYYYMMDD-slug.md` and uses the slug, not a number, as the record's ID; keep that scheme.
3. The usual folders: `docs/decisions` (MADR default), `doc/adr` (adr-tools default),
   `docs/adr`, `doc/architecture/decisions`, `docs/architecture/decisions`, `adr`, `decisions`,
   `architecture/decisions`.
4. Otherwise glob for numbered records (`**/[0-9][0-9][0-9][0-9]-*.md`, also 3-digit and
   `ADR-NNN-*.md` forms), skipping `node_modules`, `vendor` and build output, and grep for
   `## Status` or a `status:` front-matter key to confirm they are ADRs.
5. Check `CONTRIBUTING.md`, `AGENTS.md`, `CLAUDE.md` and the docs README for ADR rules.

In a monorepo with several ADR folders, use the one owned by the code the decision is about;
ask if that is unclear. Never start a second ADR folder beside an existing one.

## 2. Learn the format from the records

Read the two or three most recent records and the template file if one exists
(`template.md`, `adr-template.md`, `0000-template.md`, `templates/template.md`). Note:

- **Layout**: MADR 3 or 4 (YAML front matter with `status` and `date`; 3 says `deciders`,
  4 says `decision-makers`), MADR 2 (status, deciders and date as bullet lines under the
  title), adr-tools / Nygard (`# N. Title`, `Date:` line, `## Status` section), or a house
  layout. See `references/formats.md` to recognise each.
- **File name**: number width (`0007` vs `007` vs `7`), separator, slug case, prefix (`ADR-`).
- **Title line**: with or without the number (`# 7. Use Postgres` vs `# Use Postgres`).
- **Status words and spelling**: copy them exactly. adr-tools writes `Superceded by`; keep
  that spelling in an adr-tools repo rather than mixing two spellings.
- **Date format**, people fields (`decision-makers`, `Deciders`), link style between records.
- **The index**: `README.md` or `index.md` in the folder, a table or list in the docs README,
  or a generated table of contents (`adr generate toc`, log4brains). Note its columns.

Copy those conventions, not the defaults. Where records disagree, follow the newest.

## 3. No ADRs yet: use MADR 4

When the repo has no ADRs, use MADR 4.0.0: folder `docs/decisions`, files
`NNNN-title-with-dashes.md` (four digits, lowercase dashed title), YAML front matter with
`status` and `date`, and the section headings in `references/formats.md`. Create
`docs/decisions/README.md` as the index. Mention once that the folder was created and why.

## 4. Number the new record

- Next number = highest number found in the folder + 1, counting every record (rejected,
  deprecated and superseded ones included). Never reuse or fill a gap.
- Check for numbers already claimed on other branches: open pull requests that add files to
  the ADR folder (`gh pr list --state open --json number,files` where available) and
  `git ls-tree -r --name-only origin/<default-branch> <folder>`. Take the next number after
  all of them, and say which numbers were skipped and why.
- If a collision shows up at merge time, renumber the newer record and fix every link to it.

## 5. Write the record

- **Status**: `proposed` unless the user says the decision is made (then `accepted`).
- **Date**: today, in the repo's format. MADR's `date` means "last updated".
- **Title**: names the problem solved and the choice, short ("Use Postgres for the job queue").
- **Context**: the problem and the forces in plain terms, with links to the issue, spike,
  incident or benchmark that prompted it. No solution yet.
- **Options**: every option that was seriously considered, including "do nothing" when it was
  real. Each gets honest good and bad points. Do not invent options to pad the list.
- **Outcome**: the chosen option and the reason, in one sentence that can stand alone.
- **Consequences**: what gets easier and what gets harder, including costs and follow-up work.
  Add how compliance will be confirmed (a test, a lint rule, a review check) when there is one.
- **People**: fill decision-makers, consulted and informed only from what the user or the
  issue says. Never invent names; leave the field out or ask.

Keep it short: an ADR a reviewer can read in five minutes. Never put secrets, credentials,
customer data or personal data in a record.

## 6. Update the index

Add the new record to the index in the index's own format and order. Update the status
column for every record whose status changed. Keep hand-written text in the index as it is.
If the index is generated (adr-tools, log4brains), run the generator when it is installed;
otherwise edit the generated file by hand in the same shape and say so. If there is no index,
create `README.md` in the ADR folder with a table: number (linked), title, status, date.

## 7. Move a status

| Change | New record | Old record |
| ------ | ---------- | ---------- |
| proposed to accepted / rejected | n/a | Set the status and update the date (see the date rule below). A rejected record stays in the folder; add one line on why. |
| deprecated (no replacement) | n/a | Set `deprecated`, update the date per the date rule, add a line on why and what to do instead. |
| superseded by N | Write the new record (status per step 5) and state which record it supersedes, with a link. | Replace the old status (do not leave `Accepted` above it) with `superseded by ADR-NNNN` in the repo's wording, linked to the new file, and update the date per the date rule. |

Rules for every move:

- **Update both records in the same change**, and the index for both.
- **Date rule**: update the old record's date only where the layout's date means "last
  updated" (MADR, log4brains). In adr-tools / Nygard records the `Date:` line is the decision
  date: leave it, as `adr new -s` does; git history records when the status changed.
- **Never rewrite history.** Leave the old record's context, options and outcome as written;
  only the status, the date (per the date rule) and a short note at the end change. A
  record that was wrong stays as evidence of what was decided and why.
- Partial replacement: when the new record changes only part of the old decision, use the
  repo's amend wording if it has one (`Amended by` / `Amends`), otherwise supersede and say in
  the new record which parts still stand.
- Exact wording for each layout is in `references/formats.md`.

## 8. Record a spike's outcome

A spike (a timeboxed experiment) ends in an ADR when it settles or narrows a decision:

- **Context**: the question the spike set out to answer, its timebox, and a link to the spike
  issue and branch or PR.
- **Options**: the approaches the spike actually tried, plus any ruled out on paper.
- **Evidence**: the measured results in a short table (numbers, units, environment). Link the
  raw logs or notebook; do not paste them.
- **Outcome**: `accepted` with the chosen option when the spike settled it; `rejected` when it
  showed the idea does not work (worth keeping, so nobody repeats it); `proposed` with the open
  questions listed under More Information when it was inconclusive.
- Close the loop on the spike issue (step 9).

## 9. Link the ADR from the PR and the issue

- In the record, add the issue and PR links under More Information (or the repo's equivalent).
- **PR description**: add a line such as `ADR: [0007 Use Postgres for the job queue](<link>)`.
  Read the current body first (`gh pr view <n> --json body`) and append; never drop or change
  existing lines, especially the repo's required issue-link lines (`Closes #N`, `Refs #N`).
  Link to the file on the PR's head branch until it merges.
- **Issue**: comment with the ADR's number, title, status and link, and one line on the
  outcome. For a spike issue, say whether the spike's question is answered.
- Post to the PR or issue only when the user asked for the linking or the repo's rules call
  for it; otherwise give the ready-to-paste text. Off GitHub, give the text for the host.

## 10. Check before finishing

- The new file name, number and title line match the neighbours; the number is unique.
- Every status change appears in both records and in the index.
- Every link between records, and from the index, points to a file that exists
  (list the folder and compare).
- No section was left as template placeholder text; optional sections with nothing to say
  were removed, as MADR allows.

Report: the files created or changed, the number chosen (and any skipped), each status
change, and the PR and issue links posted or the text left to paste.

## Additional resources

- **`references/formats.md`**: how to recognise MADR 4, MADR 2/3, adr-tools / Nygard and
  log4brains records; the MADR 4 section list; supersede wording for each layout; an index
  table example.
