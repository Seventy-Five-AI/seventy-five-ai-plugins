# SOP template (used only when the team has no format of its own)

File name: `sops/<ID>-<short-title>.md`, for example `sops/SOP-FIN-001-month-end-close.md`.
IDs: `SOP-<AREA>-<NNN>`, where AREA is a short team code (CLN clinic, FIN finance, OPS
operations, IT, HR, CS customer success, ENG engineering).

```markdown
---
id: SOP-<AREA>-<NNN>
title: <Title in plain words>
version: 1.0
status: Draft            # Draft | In review | Approved | Retired
owner: <role>
approver: <role>
approved: <YYYY-MM-DD or blank while Draft>
effective: <YYYY-MM-DD>
next_review: <YYYY-MM-DD>   # default: effective + 12 months
---

# <ID>: <Title>

## Purpose
<One or two sentences.>

## Scope
- In scope: <...>
- Out of scope: <...>

## Roles
| Role | Responsibility in this SOP |
| ---- | -------------------------- |
| <role> | <...> |

<Optional RACI when three or more roles share steps:>

| Activity | <Role A> | <Role B> | <Role C> |
| -------- | -------- | -------- | -------- |
| <activity> | R | A | I |

## Prerequisites
- <access, training, forms, system state>

## Procedure
1. **<Role>** <verb> <object>. <What to check or see.>
2. **<Role>** <...>
   - **If** <condition>, **then** <action> and go to step <n>.
   - **Otherwise** continue.
3. ...

## Exceptions and escalation
| Situation | Handling | Escalate to (within) |
| --------- | -------- | -------------------- |
| <...> | <...> | <role> (<time>) |

## Records
| Record | Where kept | Access | Retention |
| ------ | ---------- | ------ | --------- |
| <...> | <system/folder> | <roles> | <period or TBD> |

## Controls supported
| Reference | How this SOP supports it |
| --------- | ------------------------ |
| <team's control ID or framework reference> | <one line, own words> |

## Related documents
- <links>

## Revision history
| Version | Date | Change | Author | Approver |
| ------- | ---- | ------ | ------ | -------- |
| 1.0 | <YYYY-MM-DD> | First issue | <role> | <role> |
```

## Index template (`sops/SOP-INDEX.md`)

```markdown
# SOP index

Review state computed on <YYYY-MM-DD>. Due soon = next review within 30 days.

| ID | Title | Owner | Version | Status | Effective | Next review | Review state |
| -- | ----- | ----- | ------- | ------ | --------- | ----------- | ------------ |
| SOP-... | [Title](SOP-...md) | <role> | 1.0 | Approved | YYYY-MM-DD | YYYY-MM-DD | Current |

## Needs attention
- <ID> <title>: OVERDUE since <date>, owner <role>.
- <ID> <title>: due <date>, owner <role>.
```
