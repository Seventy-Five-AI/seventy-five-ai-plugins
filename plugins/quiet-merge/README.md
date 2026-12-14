# quiet-merge

A Claude Code mod that arms GitHub auto-merge on your pull requests once they have gone quiet. You choose the repositories. It is off until you list at least one.

**By default it only arms auto-merge and never merges a pull request itself.** Arming hands the PR to GitHub. GitHub merges it only after your branch protection rules or rulesets are met: required reviews, required checks, merge queue. If your rules let a PR merge without a review, an armed PR can merge with no human looking at it, so set your branch protection first.

**If you turn on `mergeWhenReady`, it merges directly.** When a quiet PR meets every condition below but GitHub could already merge it (so there is nothing to arm), quiet-merge merges it itself. Branch protection still applies to that merge: GitHub refuses a merge your rules do not allow.

## What it does

On a timer while a Claude Code session is open (every 10 minutes by default), or when you type `/quiet-merge`, it reads the open PRs of each repository you listed. A PR is armed only when all of these are true:

- it is not a draft
- it has no `hold` label (any case)
- its author is one you allowed (by default, the account `gh` is signed in as)
- auto-merge is not already on
- every review thread is resolved
- nothing has happened on it for N minutes (default 30): no new commit, comment or review since then
- it has no merge conflicts
- every **required** check on the head commit passed (success, neutral or skipped). One required check failing or still running is enough to wait.
- GitHub cannot merge it right now. See "Why some PRs show READY" below.

It arms the PR through the GitHub API (`enablePullRequestAutoMerge`) with your merge method. It also sends the head commit it checked, so if a commit lands between the check and the arm, GitHub refuses the arm.

Each sweep reports one line per PR it considered:

| Line | Meaning |
| --- | --- |
| `ARMED owner/repo#12 Title` | auto-merge is now on |
| `ARM_FAILED owner/repo#12 Title: <reason>` | GitHub refused, for example: auto-merge is not allowed in the repository, you have no write access, or a commit landed after the check |
| `READY owner/repo#12 Title (...)` | every condition is met and GitHub could merge it now; quiet-merge leaves it to you |
| `WAITING owner/repo#12 Title (<why>)` | unresolved threads, not quiet yet, conflicts, or a required check failed or pending |
| `MERGED owner/repo#12 Title` | only with `mergeWhenReady` on: quiet-merge merged it |
| `MERGE_FAILED owner/repo#12 Title: <reason>` | only with `mergeWhenReady` on: GitHub refused the merge, for example because the head moved after the check, or branch protection does not allow it |
| `ALREADY_ARMED owner/repo#12 Title` | auto-merge was already on |
| `ERROR owner/repo: <reason>` | `gh` failed for that repository (not installed, signed out, no access, not found) |

Drafts, `hold` PRs and PRs by other authors are left out of the report. `/quiet-merge` prints the whole report. The timer stays quiet except for a toast for each new `ARMED`, `ARM_FAILED`, `READY`, `MERGED` or `MERGE_FAILED` line (once per PR and outcome).

### Why some PRs show READY

GitHub arms auto-merge only on a PR that cannot merge yet, for example one still waiting for a required review. Once a PR's required checks have all passed and nothing else blocks it, GitHub can merge it straight away. At that point there is nothing to arm. `gh pr merge --auto` merges such a PR at once (its source treats the merge states `CLEAN`, `HAS_HOOKS` and `UNSTABLE` as mergeable now). By default quiet-merge does not do that: it reports `READY`, and the merge is yours to do. In a repository that requires an approving review, quiet-merge arms PRs while they wait for that review. In one with no required review, most quiet PRs will show `READY`.

With `mergeWhenReady` on, quiet-merge merges a `READY` PR directly instead. It does so only when every condition above holds. It uses your merge method and sends the head commit it checked, so GitHub refuses the merge (`MERGE_FAILED`) if a commit landed after the check.

## Install

```
/plugin install quiet-merge@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install quiet-merge --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

## Config

Set these in `/plugin` (the mod's options) or under `pluginConfigs.quiet-merge` in settings:

| Option | Default | What it does |
| --- | --- | --- |
| `repos` | empty (off) | `owner/name` of each repository to watch, separated by commas or spaces. |
| `authors` | `@me` | GitHub logins whose PRs may be armed. `@me` is the account `gh` is signed in as. `*` allows every author, bots included. Matching ignores case. |
| `quietMinutes` | `30` | Minutes with no commit, comment or review before a PR is armed. |
| `mergeMethod` | `squash` | `squash`, `merge` or `rebase`. The repository must allow the method you choose. |
| `mergeWhenReady` | `false` | Off: a PR GitHub could merge now is only reported `READY`. On: quiet-merge merges it directly (`MERGED`), under the same conditions, with your merge method and the checked head commit. |
| `intervalMinutes` | `10` | How often to sweep while a session is open. `0` sweeps only when you type `/quiet-merge`. Otherwise at least 5. |

## Commands

- `/quiet-merge`: sweep now and arm what qualifies (and, with `mergeWhenReady` on, merge what is ready)
- `/quiet-merge dry`: sweep and report only; arms and merges nothing (`WOULD_ARM`, and `WOULD_MERGE` with `mergeWhenReady` on)

## Example prompts

- "Run /quiet-merge dry and tell me which PRs are close to merging."
- "Why is example-org/app#42 still WAITING?"
- "Add example-org/api to quiet-merge's repos."

## Requirements and limits

- Needs the [GitHub CLI](https://cli.github.com/), signed in (`gh auth login`), with write access to each repository. The repository must have **Allow auto-merge** turned on in its settings. Without that, arms fail with `ARM_FAILED`.
- It runs only while a Claude Code session is open. It is not a server and does not run when you are away.
- It reads the 50 newest open PRs per repository, the first 100 review threads and the first 100 checks of each.
- "Required" is what GitHub reports for each check on the PR (`isRequired`). A required check that has not reported at all yet is not seen. Branch protection still blocks that merge.
- Quiet time is measured from the PR's creation, its latest commit's commit date, its latest comment and its latest review. A label change or a title edit does not reset it.
- quiet-merge does not delete branches. Turn on **Automatically delete head branches** in the repository settings if you want that.
- GitHub turns auto-merge off again if someone without write access pushes to the PR's branch. quiet-merge re-arms it on a later sweep once the PR is quiet again.
- Each sweep makes one GitHub API request per repository, plus one per PR that reaches the checks step and one per arm or merge, all against your own rate limit.

## Written against

- GitHub CLI manual, [`gh pr merge`](https://cli.github.com/manual/gh_pr_merge), and its source (`pkg/cmd/pr/merge/merge.go`, `isImmediatelyMergeable`) as of December 2026
- GitHub GraphQL API reference: [`enablePullRequestAutoMerge`, `mergePullRequest`, `PullRequest`, `PullRequestReviewThread`](https://docs.github.com/en/graphql/reference/pulls), [`CheckRun.isRequired`](https://docs.github.com/en/graphql/reference/checks), [`StatusContext.isRequired`](https://docs.github.com/en/graphql/reference/commits)
- GitHub Docs, [Automatically merging a pull request](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/incorporating-changes-from-a-pull-request/automatically-merging-a-pull-request)

## Tests

`claude plugin test plugins/quiet-merge` runs the tests in `hooks/register.test.ts`. They answer every `gh` call from recorded responses (a synthetic `example-org/app`), so no test reaches GitHub.
