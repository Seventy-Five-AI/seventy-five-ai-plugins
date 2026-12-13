---
name: dependency-sweep
description: Use when asked to upgrade, bump or refresh dependencies across a repo or monorepo ("update all our deps", "sweep outdated packages", "take the majors", "Dependabot PRs are stuck"), when Dependabot or Renovate PRs conflict and will not rebase, or when asked to batch upgrades into reviewable PRs. Lists outdated packages per ecosystem (npm, pnpm, yarn, pip, uv, poetry, composer, go, cargo), groups patch and minor updates together and each major alone, reads release notes for breaking changes, runs official codemods, verifies locally (install, build, typecheck, tests) and opens one PR per group with the evidence.
---

# Dependency sweep

Upgrade dependencies in reviewable batches, each one proven locally before it becomes a PR.
The output is a small set of branches (one per group), each with a PR body that shows what
moved, what the release notes say, what was changed to fit, and what was run to prove it.

## 0. Ground rules

- Read the repo's own rules first: `CLAUDE.md`, `AGENTS.md`, `CONTRIBUTING.md`, `.github/`
  PR templates, `dependabot.yml` / `renovate.json` (ignore lists and groups there are the
  team's decisions; respect them unless the user overrides). Repo rules beat this skill.
- Never push to the default branch. One branch per group, named after the repo's convention
  (fallback: `deps/<ecosystem>-<group>`, for example `deps/npm-minor-patch`,
  `deps/npm-react-19`).
- Opening PRs and pushing are outward-facing. Confirm with the user before the first push
  unless they already asked for PRs in this session. In a dry run or trial, stop at local
  commits and print the PR bodies instead.
- Lockfiles change only through the package manager, never by hand.
- Never disable a test, lower a type-check setting, or add `--force` / `--legacy-peer-deps`
  to make an upgrade pass without saying so in the PR body. A forced install is a finding.

## 1. Inventory

Find every manifest, not just the root one: `package.json` (and the workspace config:
`pnpm-workspace.yaml`, `workspaces` in `package.json`), `pyproject.toml`, `requirements*.txt`,
`composer.json`, `go.mod` (several in a multi-module repo), `Cargo.toml` (workspace members).
Skip vendored and generated folders (`node_modules`, `vendor`, `.venv`, `dist`, `target`).

For each ecosystem, run its outdated command in machine-readable form and collect rows of
`package, current, wanted (in-range), latest, where (workspace / module), dev or prod`.
The exact commands per manager are in `references/ecosystems.md`.

If the registry is unreachable, say so and stop the sweep for that ecosystem; never guess
versions from memory.

## 2. Group

Classify each row by the jump from `current` to the target version under semver:

- **patch / minor** (same major; for `0.x`, same minor): one group per ecosystem, per
  workspace if the repo releases workspaces separately.
- **major** (or a `0.x` minor bump): one group per package, alone. Packages that must move
  together stay together and the PR says why: a framework and its plugins (`react` +
  `react-dom` + `@types/react`), a monorepo family released in lockstep (`@babel/*`,
  `@aws-sdk/*`, `@storybook/*`), a peer dependency pair.
- **held**: anything pinned on purpose (an exact pin with a comment, an ignore rule, a
  `resolutions` / `overrides` entry, a note in the repo docs). List them with the reason;
  do not upgrade them unless the user says so.
- **runtime / toolchain** (Node, Python, Go, Rust versions, base images): out of scope by
  default; list them as follow-ups.

Show the plan as a table before changing anything:

| Group | Packages | From -> to | Risk |
| --- | --- | --- | --- |
| npm minor/patch | 14 packages | (list) | low |
| npm major: `eslint` | eslint | 8.57.0 -> 9.x | config format change |

Order: minor/patch first (it shrinks later diffs), then majors from the leaf packages
(dev tools, types) to the core (framework, ORM, runtime libraries).

## 3. Read the release notes (majors always; minors when a package is 0.x or known to break)

For each package in a major group, read the changelog between the two versions, at the
source: the repo's `CHANGELOG.md`, GitHub releases, or the project's migration guide.
`npm view <pkg> repository.url homepage`, `pip show`, `composer show <pkg>` and
`cargo info <crate>` give the links. Record:

- breaking changes that touch this repo (search the code for each removed or renamed API),
- new minimum runtime versions (`engines`, `requires-python`, `rust-version`, `go` directive),
- peer dependency changes,
- the official codemod or upgrade command, if the guide names one.

Do not summarise a changelog that was not read. If notes cannot be found, say so in the PR.

## 4. Apply, one group at a time

On a fresh branch from the up-to-date default branch:

1. Update the manifest ranges and the lockfile with the package manager's own command
   (`references/ecosystems.md`). Keep range style (`^`, `~`, exact) as the repo uses it.
2. Run the official codemod or upgrade tool when the migration guide names one, at the
   target version, and review its diff like any other change. Examples:
   `npx @next/codemod@<version> <transform>`, `npx @tailwindcss/upgrade`,
   `npx @eslint/migrate-config <old config>`, `ng update <pkg>`, `go fix ./...`,
   `cargo fix --edition`. Only run codemods the project's own docs point to.
3. Fix what the release notes and the codemod left: renamed imports, changed options,
   new required config. Keep each fix minimal and tied to a note.

## 5. Verify locally

Run what CI would run, from the repo's scripts and CI files, for every workspace the group
touched (in a monorepo, the affected workspaces and their dependents):

1. clean install with the frozen-lockfile command (`npm ci`, `pnpm install --frozen-lockfile`,
   `yarn install --immutable` / `--frozen-lockfile`, `uv sync --locked`, `poetry install`,
   `composer install`, `go mod verify`, `cargo build --locked`),
2. build, 3. typecheck, 4. lint, 5. unit tests, 6. any integration tests CI runs that can run
   locally (start service containers with Docker as CI does).

Capture for each: the command, pass/fail, and counts (tests passed / failed / skipped, type
errors). Compare with the same commands on the default branch first, so pre-existing failures
are not blamed on the upgrade; report them separately.

If a major cannot be made green in reasonable effort, do not force it: drop it from the sweep,
record why (the error and the release-note item behind it), and leave it as a follow-up.

## 6. Commit and open the PRs

One commit (or a few logical ones) per group. PR body, filled from evidence:

```markdown
## What
<group name>: <n> packages in <workspace(s)>.

| Package | From | To | Type |
| --- | --- | --- | --- |

## Breaking changes and what changed here
- <pkg> <version>: <release-note item> -> <file(s) changed> (link to notes)
- Codemod: `<command>` (diff reviewed)

## Verified locally
| Step | Command | Result |
| --- | --- | --- |
| install | `npm ci` | ok |
| typecheck | `npm run typecheck` | 0 errors |
| tests | `npm test` | 412 passed, 0 failed |

Pre-existing on the default branch: <failures, or "none">.
Not verified: <steps with no local equivalent, and why>.

## Supersedes
<Dependabot / Renovate PRs this replaces, by number>
```

Follow the repo's PR template and issue-link rules over this skeleton. Hosted CI being
refused or slow is not a reason to wait; the local table is the evidence.

## 7. When Dependabot will not rebase

Dependabot stops rebasing a PR once someone else has pushed commits to its branch, and after
30 days unmerged; `@dependabot rebase` / `@dependabot recreate` may also be ignored or slow.
Do not fight it:

1. List the stuck PRs (`gh pr list --app dependabot --state open`), read each one's
   update.
2. Fold their updates into the sweep groups above (same grouping rules), verify, and open
   the sweep PR.
3. In the sweep PR, name the PRs it supersedes. After it merges, close each Dependabot PR
   with a comment pointing at the sweep PR (ask first if the user has not approved closing
   PRs). Do not change `dependabot.yml` unless asked.

## 8. Report

End with a short summary: groups opened (branch, PR link or "local only"), groups dropped
with the reason, held packages, and follow-ups (runtime bumps, majors left behind).

## Additional resources

- **`references/ecosystems.md`**: outdated, upgrade and frozen-install commands for npm,
  pnpm, yarn (classic and modern), pip, uv, poetry, composer, go and cargo, with the
  semver quirks of each.
