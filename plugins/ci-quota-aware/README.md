# ci-quota-aware

A skill that stops Claude from blocking on hosted CI.

When GitHub Actions refuses to run (minutes or storage used up, a failed payment, a spending
limit), when a self-hosted runner is offline, or when a code scanner hits its plan quota, the
check fails without having tested anything. Claude tends to wait, poll, re-run, or stop and ask.
The `verify-ci-locally` skill teaches it to:

- **Sort noise from signal.** Billing, minutes, quota and missing-runner refusals are noise:
  noted once, never waited on. A job that ran the code and failed is signal and gets fixed.
- **Read the real job definition** from `.github/workflows/*.yml` or the `Jenkinsfile` (and
  GitLab, CircleCI, CodeBuild, Azure Pipelines files when present), and pick the jobs the
  change would trigger from their triggers, path filters and conditions.
- **Run the same commands locally**: the same toolchain versions, the exact install command,
  the job's non-secret env, its `services:` started with Docker at the same image and tag, and
  each `run:` / `sh` step from the same working directory. Linux-only steps run in a container
  on Windows and macOS.
- **Report what was verified** in a table with every triggered job: the command run, the result,
  version differences, and "not reproduced" with a reason where there is no local equivalent.
  It never claims hosted CI passed.

It never edits workflows or branch protection, never adds `[skip ci]`, and never touches billing.

## Install

```
/plugin install ci-quota-aware@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install ci-quota-aware --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

## Config

None. A repo's own `CLAUDE.md`, `AGENTS.md` or `CONTRIBUTING.md` rules on CI take precedence
over the skill.

## Limits

- It is guidance, not a hook: nothing stops a session from waiting on CI if the skill does not
  trigger. Mention "CI was refused" or "verify locally" to bring it in.
- Steps that need hosted secrets, cloud access or a deploy target are reported as not
  reproduced rather than faked.
- Third-party actions with no CLI equivalent (some scanners) cannot be reproduced locally.
- Docker is needed for jobs with service containers.
