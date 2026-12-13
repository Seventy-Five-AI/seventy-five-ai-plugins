# ADR formats: how to recognise them and how each one records status

Checked against MADR 4.0.0 (released 2024-09-17), MADR 3.0.0 and 2.1.2, adr-tools (master)
and log4brains (master) on 2026-12-13. When a repo's records differ from this page, the
repo wins.

## Recognise the layout

| Layout | Tell-tale signs | Default folder | File name |
| ------ | --------------- | -------------- | --------- |
| MADR 4 | YAML front matter with `status`, `date`, `decision-makers`, `consulted`, `informed`; `## Context and Problem Statement` | `docs/decisions` | `0005-title-with-dashes.md` |
| MADR 3 | Same front matter but `deciders` instead of `decision-makers` | `docs/decisions` | same |
| MADR 2 | No front matter; `* Status:`, `* Deciders:`, `* Date:` bullets under the title; optional `Technical Story:` line | `docs/adr` | same |
| adr-tools (Nygard) | `# 5. Title`, then `Date: YYYY-MM-DD`, then `## Status`, `## Context`, `## Decision`, `## Consequences`; a `.adr-dir` file may name the folder | `doc/adr` | `0005-title-with-dashes.md` |
| log4brains | MADR 2 style bullets (`- Status:`, `- Date:`); `.log4brains.yml` at the root | `docs/adr` (from `adrFolder`) | `20260105-title-with-dashes.md` (date prefix, no number) |

MADR files are lowercase and dashed with four-digit numbers. adr-tools title lines carry
the number; MADR title lines do not.

## MADR 4 sections (fallback layout)

Front matter keys, all optional: `status`, `date` (YYYY-MM-DD, last updated),
`decision-makers`, `consulted`, `informed`.

Headings, in order (optional ones marked):

1. `# <short title naming the problem and the chosen solution>`
2. `## Context and Problem Statement`
3. `## Decision Drivers` (optional)
4. `## Considered Options`
5. `## Decision Outcome`, opening with `Chosen option: "<option>", because <reason>.`
   - `### Consequences` (optional): bullets starting `Good, because` / `Bad, because`
   - `### Confirmation` (optional): how the decision will be checked
6. `## Pros and Cons of the Options` (optional): one `###` per option, bullets starting
   `Good, because`, `Neutral, because`, `Bad, because`
7. `## More Information` (optional): links, follow-ups, when to revisit

MADR also ships minimal and bare variants (`adr-template-minimal.md`, `adr-template-bare.md`,
`adr-template-bare-minimal.md`). If the repo copied one of those, follow it.

Status values in the MADR template: `proposed`, `rejected`, `accepted`, `deprecated`,
`superseded by ADR-NNNN` (the list is open, so a repo may add its own).

Official pages: <https://adr.github.io/madr/> and <https://github.com/adr/madr>.

## Supersede wording by layout

The examples supersede record 0001 with a new record 0003.

**MADR 4 / 3**, old record front matter:

```yaml
status: "superseded by ADR-0003"
date: 2026-12-13
```

Add a linked line at the end of the old record, since the YAML value is not a link:

```markdown
## More Information

2026-12-13: superseded by [ADR-0003](0003-use-postgres-for-the-job-queue.md).
```

New record: say it near the top of `## Context and Problem Statement` and again under
`## More Information`: `Supersedes [ADR-0001](0001-use-redis-for-the-job-queue.md).`
MADR has no `supersedes` front-matter key; do not invent one unless the repo already uses it.

**MADR 2 / log4brains**, old record:

```markdown
* Status: superseded by [ADR-0003](0003-use-postgres-for-the-job-queue.md)
* Date: 2026-12-13
```

log4brains links by slug: `superseded by [20261213-use-postgres-for-the-job-queue](20261213-use-postgres-for-the-job-queue.md)`.

**adr-tools**, what `adr new -s 1 <title>` produces. Old record:

```markdown
## Status

Superceded by [3. Use Postgres for the job queue](0003-use-postgres-for-the-job-queue.md)
```

New record:

```markdown
## Status

Accepted

Supercedes [1. Use Redis for the job queue](0001-use-redis-for-the-job-queue.md)
```

The `Accepted` line in the old record is replaced, not kept. adr-tools leaves the old record's
`Date:` line alone (it is the decision date).
adr-tools spells it `Superceded` / `Supercedes`. Match whatever spelling the repo's records
already use. When `adr` is installed, `adr new -s 1 "Title"` does both edits; still check the
result and update the index.

## Index example

adr-tools `adr generate toc` writes a plain list:

```markdown
# Architecture Decision Records

* [1. Use Redis for the job queue](0001-use-redis-for-the-job-queue.md)
* [2. Record decisions in MADR](0002-record-decisions-in-madr.md)
```

When creating an index from scratch, a table also shows status:

```markdown
# Decision log

| ADR | Title | Status | Date |
| --- | ----- | ------ | ---- |
| [0001](0001-use-redis-for-the-job-queue.md) | Use Redis for the job queue | Superseded by [0003](0003-use-postgres-for-the-job-queue.md) | 2026-12-13 |
| [0002](0002-record-decisions-in-madr.md) | Record decisions in MADR | Accepted | 2026-02-03 |
| [0003](0003-use-postgres-for-the-job-queue.md) | Use Postgres for the job queue | Accepted | 2026-12-13 |
```
