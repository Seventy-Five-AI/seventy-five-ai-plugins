# work-loop

Run a queue of work in the background while you keep using the chat. You give Claude a list of
items; it writes a state file and a brief, and starts a session cron. Each time the cron fires,
Claude checks what finished, resumes builders that went quiet, starts the next items (never more
than K at once, each in its own background subagent), and brings you any decision a builder could
not make. A band above the prompt shows where the loop stands:

```
loop docs-refresh 2/2 active · 1 pr-open · 1 todo · 1 done · 1 blocked: glossary · 1 stalled: cli-guide
```

Two parts:

- **Skill `work-loop`**: sets up a loop (items, K, stall minutes, cadence, what "done" means, house
  rules), writes `.claude/work-loop/state.json` and `.claude/work-loop/brief.md`, creates the cron
  with `CronCreate`, and defines the tick each fire runs. It also answers "what is the loop doing?",
  pause, resume, stop, and changes to K, cadence or the item list.
- **Mod (band)**: reads the state file every 20 seconds and when a turn ends, and shows how many
  items are active (out of `maxActive`), open for review, to do and done; blocked items in red and
  stalled ones (`doing` with no update for `stallMinutes`) in yellow, by id. With no state file it
  draws nothing; when every item is done it says so in one dim line.

## Install

```
/plugin install work-loop@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install work-loop --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

## Example prompts

- "Work through issues 12, 15, 18 and 21 in the background, two builders at a time. Done means a PR is open."
- "Set up a work loop over the unchecked boxes in TODO.md, check every 15 minutes."
- "What is the loop doing?"
- "Pause the loop." / "Resume the loop from the state file."
- "Add 'update the changelog' to the loop after the API items."

## How the loop behaves

| Situation | What the tick does |
| --- | --- |
| A builder reports back | Its item becomes `done`, `pr-open` or `blocked`, from the builder's own update or its report |
| A `pr-open` item's PR merged | `done`; closed unmerged becomes `blocked` with a question for you |
| A `doing` item quiet for `stallMinutes` and its builder gone | Messages the builder if it still exists, else starts a new one told to continue from the item's notes; after the third stall, `blocked` |
| Fewer than `maxActive` items `doing` | Starts the next `todo` item whose `dependsOn` are done |
| A builder hit a decision or needs something only you can do | Puts the question to you once, with the options and the builder's recommendation; the item waits until you answer |
| Nothing left to do or start | Deletes the cron and sums up |

Builders change only their own item in the state file (read, then edit, retry if the file
changed), refresh `updatedAt` and `notes` every few minutes, and stop at any product, security,
privacy, cost, licensing or cross-team choice no written source settles.

## Config (band)

Set these in `/plugin` (the mod's options) or under `pluginConfigs.work-loop` in settings:

| Option | Default | What it does |
| --- | --- | --- |
| `stateFile` | `.claude/work-loop/state.json` | The state file the band reads, relative to the session's folder or absolute. Empty turns the band off. |
| `refreshSeconds` | `20` | How often to read it (5 at least). A turn's end also reads it. |

`maxActive` and `stallMinutes` live in the state file's `loop` object, so the band and the tick
use the same numbers.

## Limits

- The cron is session-only: `CronCreate` jobs live in memory and end with the Claude Code session
  (a recurring job also expires on its own after 30 days). Say "resume the loop" in a new session
  to start it again from the same state file. For work that must run without a session open, use
  a scheduled cloud task or CI.
- A tick runs only when the session can take a prompt; a long turn delays it.
- Builders are background subagents of this session: their token use adds up. K of 2 to 4 is
  typical.
- The state file is plain JSON written by several builders. Edits are per item and retried on
  conflict, but there is no lock; a hand edit while builders run can be lost. A half-written file
  leaves the band showing its last good reading.
- The band shows one loop: the state file in `stateFile`. Point it at another file to watch a
  different loop.
- The skill never merges, deploys, publishes or deletes on its own account, and never decides for
  you; blocked items wait as long as it takes.

## Written against

Claude Code 2.1 plugin API (hooks module, `ui.render` on `AbovePrompt`, `$.fs.read`, `$.clock`) and
its `CronCreate` / `CronDelete` tools (5-field cron in local time, recurring by default,
session-only). See the [Claude Code plugins documentation](https://code.claude.com/docs/en/plugins)
and [scheduled tasks](https://code.claude.com/docs/en/scheduled-tasks).
