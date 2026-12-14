# Changelog

All notable changes to this repository are recorded here. The format follows [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/).

Each plugin is versioned on its own with [Semantic Versioning](https://semver.org/spec/v2.0.0.html): its version is the `version` field in `plugins/<name>/.claude-plugin/plugin.json`, and that is the version Claude Code shows and updates to. The marketplace as a whole has no version and no release tags yet, so entries are grouped by date, and every entry names the plugin version it shipped in.

## [Unreleased]

### Added

- Repository front page and community files: a README header with the Seventy-Five AI logo, badges, featured plugins, screenshots, an FAQ and an About section; `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `SUPPORT.md` and this changelog.
- Issue templates (bug report, plugin request), a pull request template, `CODEOWNERS` and a Dependabot config for GitHub Actions.
- A CI workflow that runs `claude plugin validate .`, the MCP servers' and scripts' `node --test` suites and every mod's `claude plugin test`, on pull requests and pushes to `main`.

### Changed

- The README's destructive-guard row now says it refuses irreversible commands, matching 0.2.0 (it said it asks first).

## 2026-12-13

The marketplace's first day: 40 plugins, all MIT licensed.

### Added

- The `seventy-five-ai` marketplace (`.claude-plugin/marketplace.json`), under the MIT license.
- Mods: open-choices 0.1.0, phi-guard 0.1.0, secret-safe 0.1.0, status-band 0.1.0, destructive-guard 0.1.0, quiet-merge 0.1.0.
- Mod + agent: worktree-subagents 0.1.0 (the worktree-worker agent and a mod that refuses draft PRs and tidies up worktrees at session end).
- Mod + skill: issue-linked-pr 0.1.0, work-loop 0.1.0.
- MCP server + skill: fhir-toolkit 0.1.0, terminology 0.1.0, ccda-toolkit 0.1.0, x12-edi 0.1.0, domain-health 0.1.0, price-transparency 0.1.0.
- Skill + agent: smart-on-fhir 0.1.0.
- Agents: hipaa-change-review 0.1.0, clinical-ui-review 0.1.0, alert-review 0.1.0, iac-review 0.1.0, migration-review 0.1.0.
- Skills: ci-quota-aware 0.1.0, onc-cert-tracker 0.1.0, ops-runbooks 0.1.0 (four skills), fhir-bulk-data 0.1.0, cds-hooks 0.1.0, fhir-shorthand 0.1.0, adr-keeper 0.1.0, inferno-runner 0.1.0, slo-keeper 0.1.0, oncall-handoff 0.1.0, cloud-cost-review 0.1.0, restore-drill 0.1.0, sop-builder 0.1.0, release-notes 0.1.0, access-review 0.1.0, soc2-evidence 0.1.0, risk-register 0.1.0, security-questionnaire 0.1.0, dependency-sweep 0.1.0.
- quiet-merge 0.1.0: an opt-in `mergeWhenReady` setting that merges a quiet PR GitHub could merge now, instead of only arming auto-merge. Off by default.
- fhir-toolkit 0.1.1: `hl7v2_to_fhir` maps PV1-7 (attending doctor) to a Practitioner referenced from `Encounter.participant` and PV1-10 (hospital service) to `Encounter.serviceType`. Other PV1 fields with a value are now named in a warning.

### Changed

- open-choices 0.2.0: a pick is a draft. Answers stay editable until you send them (hotkey 0).
- open-choices 0.3.0: decisions move to their own Decisions pane beside the chat (`/decisions`). Open decisions stay until settled, typed answers in chat settle them, and settled ones go to a Decided section you can clear. 0.2.0 choice blocks still parse.
- destructive-guard 0.2.0: a command the guard is sure would destroy work is now refused in every permission mode, instead of asking. Claude is told what would be lost and the safer way, and you can still run it yourself (`! <command>`) or turn the rule off. It still asks when `git status` fails and it cannot tell.
- hipaa-change-review 0.1.1, alert-review 0.1.1, iac-review 0.1.1, migration-review 0.1.1: natural review requests ("review my branch for ...") now reach the agent instead of the main thread reviewing by itself, and findings give paths relative to the repository root.

### Fixed

- phi-guard 0.1.1: upload commands are checked too. For `curl -d @file`, `-F name=@file`, `-T file`, `wget --post-file` and `Invoke-WebRequest -InFile` and similar, the hook reads the start of each local file named and applies the same checks.
- issue-linked-pr 0.1.1: a `--body-file` path with `~` or an environment variable (such as `$TEMP/pr-body.md`) is expanded before the hook reads it, instead of being refused as unreadable.
- x12-edi 0.1.1: the 835 sample now goes from the payer to the provider, matching its N1 loops.
