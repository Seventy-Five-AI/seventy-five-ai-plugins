# issue-linked-pr

Every pull request links a GitHub issue. This plugin has two parts:

- **The `link-issue` skill.** Before Claude opens a PR, it reads the repo's own rules and finds the issue the work belongs to. It checks the branch name first, then searches open issues, epics included. If no issue fits, it opens one from the repo's issue templates, with their labels and acceptance criteria. Then it writes the PR body from the repo's pull request template, with a `Closes #N` line when the PR finishes the issue or `Refs #N` when the PR is one step of it.
- **A hook on tool calls.** In repos that opt in, it refuses `gh pr create` when the body has no issue link: `Closes`, `Fixes`, `Resolves` (any tense), `Refs` or `Part of`, followed by `#N`, `owner/repo#N` or an issue URL. It also checks a GitHub MCP server's `create_pull_request` tool. The refusal tells Claude how to find or open the issue and points it to the skill.

The hook reads the body the way the shell would: `--body` / `-b` (quoted, or built with `"$(cat <<'EOF' ... EOF)"`), `--body-file` / `-F` (it reads the file, after filling in a leading `~` and `$VAR`, `${VAR}`, `$env:VAR` or `%VAR%` for HOME, USERPROFILE, TEMP, TMP, TMPDIR, RUNNER_TEMP, APPDATA and LOCALAPPDATA from its own environment, as the shell would), `--body-file -` with a heredoc, and PowerShell here-strings. A command that only mentions `gh pr create`, such as `echo "gh pr create"` or a commit message, is not checked.

## Config

| Option | Default | Meaning |
| --- | --- | --- |
| `repos` | empty (off) | Comma-separated `owner/repo` names whose PRs must link an issue. `*` means every repo. |

The repo is taken from `gh pr create --repo` / `-R`, else from the `origin` remote of the session's folder.

## Limits

- `--fill` and `--web` are refused in opted-in repos, because the body they produce cannot be seen before the PR is created. Pass the body with `--body` or `--body-file`.
- A `--body-file` path is expanded only for the variables listed above, from the environment Claude Code runs in (a mod can read only variables it names). Other variables, and one set earlier in the same command line (`F=x.md; gh pr create --body-file $F`), are not expanded, and a file that cannot be read is refused: pass a literal absolute path or use `--body`.
- It checks that a link is there, not that it points to the right issue or that the issue exists. The skill covers choosing the issue.
- A `cd other-repo && gh pr create` is matched against the session folder's remote, not the other repo's. Use `-R owner/repo` in that case.
- PRs opened in the browser or by other tools are not checked. For a server-side gate, use a required CI check as well.

## Install

```
/plugin install issue-linked-pr@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install issue-linked-pr --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```
