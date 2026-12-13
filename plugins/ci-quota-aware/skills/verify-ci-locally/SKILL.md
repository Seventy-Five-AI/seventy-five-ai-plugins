---
name: verify-ci-locally
description: Use when a CI check is queued, failing or refused because of GitHub Actions minutes, spending limits, billing, a self-hosted runner that is offline, or a code scanner's quota (for example "recent account payments have failed", "spending limit", "not started because of billing", "monthly test limit reached"); when about to wait on, poll or ask about CI before merging or reporting done; or when asked to verify a change "the way CI would". Reproduces the CI job locally from the workflow or Jenkinsfile and reports what was verified instead of blocking.
---

# Verify locally; never block on hosted CI

Hosted CI is a convenience, not the source of truth. When it cannot run, the job still has a
definition in the repo, and you can run that definition here. Do not wait, poll in a loop,
re-run the job hoping for minutes, or stop to ask the user about it.

## 1. Sort the failure: noise or signal

**Noise** (the job never tested the code). Note it once and move on:

- Actions refused for billing: "recent account payments have failed", "spending limit needs
  to be increased", "job was not started because of billing", minutes or storage quota used up.
- Queued for a long time with no runner: the runner label has no online runner, or the
  self-hosted runner is down.
- A scanner or SaaS check refused for its plan: monthly test or scan limit reached, seats
  exhausted, token for the service missing on forks.
- A check that is required by branch protection but whose app is not installed or not
  reporting (shown as "Expected" with "Waiting for status to be reported").

**Signal** (the job ran your code and it failed). Treat it like a local test failure: read the
log, reproduce, fix. A compile error, a failing test, a lint finding or a scanner finding with a
file and line is signal even if the same run also hit a quota.

When unsure, read the job log (`gh run view <id> --log-failed`, or the check's details URL). If
the log has no step output from the repo's own commands, it is noise.

## 2. Find the job definition

Look in the repo, not in your memory of the project:

- GitHub Actions: `.github/workflows/*.yml` (and any reusable workflows or composite actions
  they call under `.github/actions/` or `uses: ./...`).
- Jenkins: `Jenkinsfile` or `jenkins/*.groovy`, plus any shared-library steps it names.
- Others when present: `.gitlab-ci.yml`, `.circleci/config.yml`, `buildspec.yml`,
  `azure-pipelines.yml`, `bitbucket-pipelines.yml`.

Pick the jobs that would run for this change: match `on:` triggers, `paths:` / `paths-ignore:`
filters, `if:` conditions and `when { changeset ... }` blocks against the files you changed.
List them before running anything.

## 3. Run the same commands

For each selected job, translate its steps into local commands, in order:

1. **Toolchain.** Read versions from `setup-node` / `setup-python` / `setup-java` / `setup-go`
   inputs, `.nvmrc`, `.python-version`, `.tool-versions`, `global.json`, or the Jenkins agent
   image. Use the same major (and minor where the job pins it). If yours differs, say so in the
   report instead of silently using it.
2. **Install.** Use the job's exact install command (`npm ci`, `pnpm install --frozen-lockfile`,
   `pip install -r ...`, `poetry install`, `bundle install`), not a looser one.
3. **Environment.** Copy the job's `env:` values that are not secrets. For secrets, use local
   test values or a `.env.example`; never fetch production credentials to make a check pass.
   Skip steps that only make sense on the hosted runner: cache restore/save, artifact upload,
   coverage upload, status comments, deploy steps.
4. **Services.** Start the job's `services:` (or the Jenkins `docker.image(...).withRun`,
   `docker compose` step) with Docker, same image and tag, same ports and env, for example
   `docker run -d --rm --name ci-postgres -e POSTGRES_PASSWORD=postgres -p 5432:5432 postgres:16`.
   Wait for the health check the job uses before running tests. Stop what you started when done.
5. **Steps.** Run each `run:` block (or `sh` / `bat` / `pwsh` step) from the same working
   directory (`working-directory:`, `dir(...)`), with the same flags. For a matrix, run at
   least the row closest to production; run more rows if the change touches what varies.
6. **Third-party actions.** For an action with no local command (a linter or scanner action),
   run the tool it wraps at the same version (the action's README names the CLI), or record it
   as not reproduced.

If the repo documents a local CI script (`make ci`, `npm run ci`, `scripts/ci.sh`,
`act`-based setup), prefer it, but check it still matches the workflow.

Windows and macOS hosts: when a step needs Linux (bash-only scripts, case-sensitive paths,
Linux-only binaries), run that step in a container from the job's image or `ubuntu:<version>`,
with the repo mounted, instead of skipping it.

## 4. Report what was verified

End with a short, honest table. Every job the change would trigger appears in it:

| Job | Ran locally | Result | Notes |
| --- | --- | --- | --- |
| `test (node 20)` | `npm ci && npm test` | pass, 412 tests | Node 20.11 local vs 20.x in CI |
| `lint` | `npm run lint` | pass | |
| `integration` | `docker run postgres:16`, `npm run test:int` | pass | |
| `codeql` | not reproduced | n/a | no local equivalent; scanner quota refused in CI |

Then one line on the hosted CI state, for example: "Actions did not run (billing refusal);
the checks above are the local equivalent." Do not claim CI passed. Do not leave out a job
because it was inconvenient: "not reproduced" with a reason is a valid row.

## Rules

- Never change workflow files, branch protection or required checks to get around a refusal,
  and never add `[skip ci]` to hide one.
- Never pay, raise spending limits or change billing settings; that is the owner's decision.
  Mention it once in the report if it keeps recurring.
- Never mark a real failure as noise. If a step fails locally, it is a failure to fix.
- If the repo's own instructions (`CLAUDE.md`, `AGENTS.md`, `CONTRIBUTING.md`) say how CI
  refusals are handled, follow them over this skill.
