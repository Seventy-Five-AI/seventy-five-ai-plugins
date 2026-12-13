# dependency-sweep

A skill for batch dependency upgrades the way a pre-production team wants them: take the
upgrades now, in reviewable groups, each proven locally before it becomes a pull request.

The `dependency-sweep` skill teaches Claude to:

- **Inventory** every manifest in a repo or monorepo (npm, pnpm, Yarn classic and modern,
  pip, uv, Poetry, Composer, Go modules, Cargo) and list outdated packages with each tool's
  own machine-readable command.
- **Group** the updates: patch and minor together per ecosystem, each major alone (packages
  released in lockstep stay together), deliberate pins held with their reason, runtime and
  toolchain bumps left as follow-ups. It shows the plan before changing anything.
- **Read the release notes** for every major at the source (changelog, GitHub releases,
  migration guide) and record the breaking changes that touch this repo, new minimum runtime
  versions and peer changes. It does not summarise notes it did not read.
- **Run the official codemod** when the migration guide names one (for example
  `@next/codemod`, `@tailwindcss/upgrade`, `@eslint/migrate-config`, `ng update`, `go fix`,
  `cargo fix --edition`) and review its diff.
- **Verify locally**: frozen install, build, typecheck, lint, tests, with counts, compared
  against the default branch so pre-existing failures are not blamed on the upgrade.
- **Open one PR per group** with a body built from evidence: what moved, which release-note
  items mattered and what changed to fit, the local verification table, and what it supersedes.
- **Take over from Dependabot** when its PRs conflict and it will not rebase (it stops once
  someone else pushes to its branch, and after 30 days): fold those updates into the sweep
  groups and name the PRs the sweep supersedes.

It never pushes to the default branch, never hand-edits a lockfile, and never hides a forced
install, a disabled test or a loosened type check. Pushing and opening PRs are confirmed with
the user first unless already asked for.

## Install

```
/plugin install dependency-sweep@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install dependency-sweep --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

## Example prompts

- "Sweep our outdated npm and Python dependencies and open one PR per group."
- "The Dependabot PRs are all conflicting and won't rebase. Take them over."
- "Upgrade eslint to the latest major, run its migration, and prove nothing broke."
- "What's outdated across the monorepo? Just the plan, no changes yet."

## Config

None. The repo's own `CLAUDE.md`, `AGENTS.md`, `CONTRIBUTING.md`, PR template, and
`dependabot.yml` / `renovate.json` ignore rules and groups take precedence over the skill.

## Limits

- It is guidance, not automation: there is no scheduler or bot. Ask for a sweep to start one.
- It needs the registry: if a package index is unreachable, that ecosystem is skipped and
  reported, never guessed.
- Verification is only as strong as the repo's tests; thin coverage is called out in the PR,
  not hidden. Steps with no local equivalent (hosted secrets, deploys) are reported as not
  verified.
- Cargo has no stable built-in listing of major updates; the skill compares `Cargo.toml`
  with `cargo info`. Go majors above v1 are new module paths, which `go list -u` does not
  report, so they are checked by hand.
- Runtime, toolchain and base-image upgrades are listed as follow-ups, not done.

## Written against

npm 10.9, pnpm 9.15, Yarn 1.22 and the Yarn 4 CLI docs, pip 26.1, uv 0.12, Poetry and
Composer CLI docs (December 2026), Go 1.27, Cargo 1.100, and GitHub's Dependabot docs.
Official pages:

- npm outdated: https://docs.npmjs.com/cli/commands/npm-outdated
- pnpm outdated: https://pnpm.io/cli/outdated
- Yarn CLI: https://yarnpkg.com/cli
- uv CLI: https://docs.astral.sh/uv/reference/cli/
- Poetry CLI: https://python-poetry.org/docs/cli/
- Composer CLI: https://getcomposer.org/doc/03-cli.md
- Go modules reference: https://go.dev/ref/mod
- cargo update: https://doc.rust-lang.org/cargo/commands/cargo-update.html
- Dependabot PR management: https://docs.github.com/en/code-security/dependabot/working-with-dependabot/managing-pull-requests-for-dependency-updates
- Dependabot comment commands: https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-pull-request-comment-commands
