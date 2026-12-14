---
name: work-loop
description: Use when the user wants a queue or backlog of work items run in the background while they keep chatting - "work through these issues", "run a build loop", "keep two builders going on this list", "loop over the backlog every 10 minutes", "resume the loop", "what is the loop doing", "stop the loop". Sets up a JSON state file, a brief for the builders and a session cron that reconciles finished items, keeps at most K background builder subagents active, resumes stalled ones and starts the next item; brings every product, security, cost or licensing decision to the user instead of guessing.
---

# Work loop

A work loop runs a list of items in the background, one background subagent ("builder") per item,
while the main chat stays free for the user. Three pieces:

| Piece | Default path | Who writes it |
| --- | --- | --- |
| State file | `.claude/work-loop/state.json` | the loop (tick) and each builder, for its own item |
| Brief | `.claude/work-loop/brief.md` | you, once, with the user; builders read it |
| Session cron | `CronCreate`, recurring | you; each fire runs one **tick** |

The `work-loop` band above the prompt reads the state file and shows
`loop <name> 2/3 active · 1 pr-open · 4 todo · 6 done · 1 blocked: <id> · 1 stalled: <id>`.

## Rules that hold everywhere

- **Decisions belong to the user.** A product, design, security, privacy, cost, licensing, legal,
  data-deletion or cross-team choice that no written source settles is never guessed by you or a
  builder. The builder builds what is unambiguous, sets its item `blocked` with a `decision`, and
  stops. The tick brings the decision to the user. Only the user unblocks.
- **Actions only the user can take** (an account, a licence, a credential, a production deploy,
  an app install, a payment) also make the item `blocked`, with `needs` saying what.
- **One item, one builder, one workspace.** Builders that change a repository each work in their
  own git worktree and branch, never in the main checkout.
- **The main chat stays free.** The tick is short: read, reconcile, start, report. Builders do the
  work; never do an item's work inside the tick.
- **No secrets in the files.** The state file and brief hold no credentials, tokens or personal
  data; builders read secrets from the user's own environment.

## 1. Set up a loop

Ask only for what you cannot infer, in one message, with defaults:

1. **Items.** A list the user gives, issue numbers, checkboxes in a file, a folder of tasks.
   Turn each into `{ id, title }` with a short stable `id` (slug or issue number) and keep the
   user's order. Note dependencies as `dependsOn: [ids]`.
2. **Name** of the loop (default: a slug from the goal).
3. **K, the most builders at once** (`maxActive`, default 2). More builders means more tokens in a
   burst and more merge conflicts; 2 to 4 is typical.
4. **Stall minutes N** (`stallMinutes`, default 30): a `doing` item with no update for N minutes is
   stalled.
5. **Cadence** (default every 10 minutes, off the round minutes: `3,13,23,33,43,53 * * * *`).
   Prefer odd minutes; many jobs fire at :00 and :30.
6. **What done means** for one item (a pull request opened? merged? a file written? tests green?)
   and any house rules (branch naming, commit trailers, PR template, labels, test commands).

Then write the two files and create the cron.

### State file

```json
{
  "loop": {
    "name": "docs-refresh",
    "maxActive": 2,
    "stallMinutes": 30,
    "cadence": "3,13,23,33,43,53 * * * *",
    "brief": ".claude/work-loop/brief.md",
    "cronId": null,
    "createdAt": "2030-01-15T09:00:00Z"
  },
  "items": [
    { "id": "api-guide", "title": "Rewrite the API guide", "status": "todo",
      "updatedAt": "2030-01-15T09:00:00Z", "notes": "" }
  ]
}
```

Item fields: `id`, `title`, `status`, `updatedAt` (ISO 8601 with time zone), `notes` (what is
done, what is next), and as they arise `dependsOn`, `agent` (the builder's id or name), `branch`,
`worktree`, `pr`, `attempts` (resumes so far, 0 when absent), `decision`
(`{ question, options, recommendation }`), `needs`, `askedAt` (when the tick put the decision or
need to the user), `result`. Paths in the file are relative to the session's working folder,
as the band reads them.

| status | meaning | set by |
| --- | --- | --- |
| `todo` | not started | setup |
| `doing` | a builder owns it | the tick when it starts the builder; the builder keeps `updatedAt` fresh |
| `pr-open` | its change is up for review, waiting to merge | the builder |
| `done` | finished as the brief defines | the builder, or the tick when it sees the merge |
| `blocked` | waits on a user decision or action (`decision` or `needs` says which) | the builder or the tick |

Keep the file out of commits unless the user wants it tracked: add `.claude/work-loop/` to
`.git/info/exclude`.

### Brief

The brief is the builder's whole context: it knows nothing else. Write it with the user, from
this outline, in plain words:

```markdown
# Brief: <loop name>

## Goal
<one paragraph: what the items add up to and for whom>

## Your item
You build ONE item per run: the one named in your prompt. You may have about <20> minutes before
your run ends: split a large item into slices that each end in a usable state (a pushed branch,
an open PR, a written file), and record the slice in notes.

## State
<state file path>. Change ONLY your own item. Read the file, then edit just your item's fields
(Read then Edit, not a whole-file rewrite); if the edit fails because the file changed, Read again
and retry. Every ~5 minutes and before you stop: set `updatedAt` to now and append to `notes`
what is done and what is next, so a later run can resume from them.
- Finished: `done` (or `pr-open` with `pr` while it waits to merge), and `result` in one line.
- Cannot go on without the user: `blocked`, with `decision` { question, options,
  recommendation } or `needs` (the action the user must take). Then stop.

## Where to work
<repo, base branch, worktree location and branch naming; touch only these paths>

## Rules
<house rules: tests to run, commit trailer, PR template, labels, never merge, no draft PRs,
synthetic data only, what must never be committed>

## Decisions
If a product, design, security, privacy, cost, licensing or cross-team choice comes up and no
written source settles it, build what is unambiguous, record the decision with options and your
recommendation, set the item blocked, and stop. Never guess.

## Done means
<the definition from setup>

## Report
Item, what landed (links), tests run with results, decisions needed (with options), what remains.
```

### Cron

Create one recurring job with `CronCreate`:

- `cron`: the cadence.
- `recurring`: true.
- `prompt`: `Work loop tick for <name>: follow the work-loop skill's tick for state file <path>.`

Store the returned job id in `loop.cronId`. Run the first tick right away rather than waiting for
the first fire. Tell the user, in two or three lines: the loop's name, K, cadence, how many items,
that the band shows progress, and that the cron is **session-only**: it stops when this Claude
session ends (and a recurring job expires on its own after 30 days). "Resume the loop" in a new
session sets it up again from the same state file.

## 2. The tick

Each fire runs these steps in order. Keep it to a handful of tool calls.

1. **Read** the state file and the brief path. If the file is missing or does not parse, stop and
   tell the user; never recreate it from memory.
2. **Reconcile** what finished since the last tick:
   - A builder's completion report has arrived: make sure its item says `done`, `pr-open` or
     `blocked` as the report says; if the builder ended without updating its item, update it from
     the report.
   - `pr-open` items: check the PR (for GitHub, `gh pr view <pr> --json state,mergedAt`). Merged:
     `done`. Closed without merging: `blocked`, with `needs` "PR closed unmerged: reopen, redo or
     drop?".
   - A builder that failed, was stopped, or no longer exists while its item is still `doing`:
     that item is stalled now, whatever its `updatedAt` (step 3).
3. **Resume stalled items.** A `doing` item whose builder has ended (step 2), or whose
   `updatedAt` is older than `stallMinutes` while its builder is not running:
   - If the builder still exists and can take a message, send it one ("resume from your notes");
     otherwise start a new background builder for the item with the brief and the item's
     `notes` and whichever of `branch` and `worktree` it has, told to continue rather than
     restart.
   - Record the new builder in `agent`, add one to `attempts`, and set `updatedAt`. At the third stall, stop retrying: `blocked` with
     `needs` "stalled 3 times: <last notes>".
   - A builder that is still running but quiet is not stalled; leave it.
4. **Start new items.** Count slots by status, after step 3: while fewer than `maxActive` items
   are `doing`, take the first `todo` item
   (in file order) whose `dependsOn` are all `done`: set it `doing`, `updatedAt` now, then start a
   background subagent with the brief path, the state file path and the item's `id` and `title`.
   Record its id or name in `agent`. One builder per item; never two on the same item.
5. **Bring decisions to the user.** For each `blocked` item without `askedAt`: put its
   `decision` to the user with the options and the builder's recommendation (or say what its
   `needs` asks of them), then set the item's `askedAt`. Ask each once; do not repeat a question the user has
   already seen unless they ask. When the user answers, write the answer into the item's
   `notes`, set it back to `todo` (or `doing` and message its builder), and clear `decision`,
   `needs` and `askedAt`.
6. **Report** only what changed, in a few lines: started, finished (with links), stalled and
   resumed, new decisions. A tick that changed nothing says one short line or nothing.
7. **Finish.** When no item is `todo` or `doing`: `CronDelete` the job, set `loop.cronId` to null,
   and give the user a summary (done with links, blocked with what each waits on).

## 3. Other requests

- **Status** ("what is the loop doing?"): read the state file and answer from it: per status, the
  ids, plus stalled and blocked with their reasons. Do not start anything.
- **Change K, cadence or N**: edit `loop`; for a new cadence `CronDelete` and `CronCreate` again.
- **Add, drop or reorder items**: edit `items`. Dropping a `doing` item: stop its builder first,
  with the user's say-so.
- **Pause**: `CronDelete` and set `cronId` null; builders already running finish their item.
  **Resume**: `CronCreate` again (also in a new session) and run one tick.
- **Stop**: pause, then ask whether to stop running builders too.

## What this skill does not do

- It never merges, deploys, publishes or deletes on its own account: those follow the brief's
  rules and the user's approval.
- It does not decide for the user. Blocked items wait as long as it takes.
- The cron lives only as long as the session. For work that must outlive it, use a scheduled
  cloud task or CI instead.
