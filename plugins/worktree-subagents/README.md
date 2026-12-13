# worktree-subagents

A Claude Code mod and agent for working in git worktrees without tying up the main chat.

- **The rule.** It adds a short section to the system prompt: any task that works in a git worktree (implementing, testing, committing, pushing, opening the PR) goes to a background subagent, one per worktree, with a complete brief. The main chat stays free for your other requests and keeps the decisions: questions for you, choosing the next item, anything outward-facing.
- **The agent.** `worktree-subagents:worktree-worker` carries one task through in one worktree: reads the repository's rules, makes the change, verifies it locally, commits, pushes, opens a ready-for-review PR, and reports back in a few lines. It stops and reports instead of guessing when it meets a decision only you can make.
- **No draft PRs.** `gh pr create --draft` (or `-d`), `gh pr ready --undo`, and an MCP `create_pull_request` call with `draft: true` are refused, with a note telling Claude to open the PR only when the work is ready, or push the branch and leave the PR for later.
- **Next steps after a PR.** When `gh pr create` (or an MCP `create_pull_request`) returns a PR URL, Claude is told what to do next: do not merge it or turn on auto-merge unless you asked, say so if it must not merge yet, comment on a partly-done issue, then report the link and finish.
- **Session end.** When a session that runs inside a linked worktree ends, its branch is pushed (never a PR) and the worktree is removed if it is clean. The branch is always kept. Opt-in, per repository: see Config.

## Install

```
/plugin install worktree-subagents@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install worktree-subagents --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

## Config

| Option | What it does |
| --- | --- |
| `allowedRepos` | Comma-separated `owner/repo` names whose worktrees are pushed and removed when a session in them ends, for example `acme/app, acme/site`. `*` means any repository. Empty (the default) turns the session-end step off; the rest of the plugin works either way. |

Set it in the plugin's config screen at install, or later from `/plugin`.

## What session end does, exactly

It runs only when the session's directory is a linked worktree (not the main checkout), its `origin` remote names an allowed repository, and it is on a branch other than the default one. Then:

1. A worktree with uncommitted changes, or with ignored `.env` files that removing it would delete, is left alone.
2. If the branch has commits beyond the default branch that are not on the remote, it is pushed with `git push -u origin <branch>`. No pull request is opened.
3. The worktree is removed with `git worktree remove` (retried for about 30 seconds while Windows releases the folder). The branch stays, locally and on the remote.

`/clear` does not trigger it. Each step is logged to `worktree-finish.log` in the plugin's data folder. You can run it by hand, with a dry run first:

```
node <plugin folder>/scripts/worktree-finish.mjs --run <worktree> --repos acme/app --dry-run
```

## Limits

- The session-end step needs Node.js on your `PATH`. Without it the worktree is simply left in place.
- It reads `owner/repo` from the last two parts of the `origin` URL, so it works with GitHub, GitLab and most hosts, and pushes to `origin` only.
- Subagents do not end sessions, so a worktree a subagent used inside your main session is not finished by this step; it runs when a session started in the worktree (for example `claude --worktree`) ends.
- The draft-PR guard reads shell commands segment by segment; a PR opened another way (a script, the web UI) is not seen.
- The rule is guidance in the system prompt, not enforcement: Claude can still choose to do a quick worktree edit itself, as the rule allows.
