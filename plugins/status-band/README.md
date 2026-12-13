# status-band

A Claude Code mod that keeps a short status band above the prompt:

```
agents 2 running: build docs, fix tests · 3 done · 1 failed
PRs #12 ✓  #15 ✗  #18 ● draft
```

- **agents**: this session's subagents and teammates, the running ones by name, plus how many finished and how many failed or were stopped. Read from Claude Code itself every 3 seconds; nothing leaves your machine.
- **PRs**: the open pull requests of the repository the session runs in, each with its check state: `✓` all checks passed, `✗` a check failed (or was cancelled or timed out), `●` checks still running, `·` no checks. Each number is a link to the PR. The list comes from `gh pr list`, run every 90 seconds and when a turn ends (at most every 15 seconds).

When nothing is running and there are no open PRs, the band draws nothing.

It stays out of the way of other rows in the band. When another plugin (such as [open-choices](../open-choices)) also draws there, status-band folds to one line (`agents 2 running · 3 done | PRs #12 ✓ #15 ✗`) and moves above that plugin's row, so the row you interact with stays next to the prompt. It gives the band up entirely while Claude Code shows a survey there. You can collapse the whole band with `ctrl+x ctrl+a` or its `[-]`.

## Install

```
/plugin install status-band@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install status-band --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

## Config

Set these in `/plugin` (the mod's options) or under `pluginConfigs.status-band` in settings:

| Option | Default | What it does |
| --- | --- | --- |
| `prScope` | `mine` | `mine`: open PRs you authored (`gh pr list --author @me`). `all`: every open PR in the repo. `off`: no PR row, and `gh` is never run. |
| `prRefreshSeconds` | `90` | How often to ask `gh` for the list. 30 at least. |

## Requirements and limits

- The PR row needs the [GitHub CLI](https://cli.github.com/) installed and signed in (`gh auth login`). Without it, signed out, offline, or in a folder that is not a GitHub repository, the PR row is simply left out. The agents row works regardless.
- It shows at most 8 PRs, the newest first.
- `gh` is run in the session's working directory. If Claude moves into a different worktree of the same repository, the list is the same; it does not follow a `cd` into another repository.
- The check state is a summary of GitHub's status check rollup. It does not tell required checks from optional ones.
- The agents row lists every subagent Claude Code tracks in this session, foreground and background alike. Finished agents drop out of the count when Claude Code stops tracking them.
- Each refresh of the PR list is one `gh` call (one GitHub API request against your own rate limit).
