# Formats and templates

## Commit type and label to group

Conventional Commits 1.0.0 defines only `feat` (MINOR) and `fix` (PATCH), plus breaking
changes (MAJOR) marked by `!` before the colon or a `BREAKING CHANGE:` / `BREAKING-CHANGE:`
footer, on any type. The other types come from the Angular convention used by
`@commitlint/config-conventional` and carry no version effect of their own.

| Commit type or label | Group | Customer version |
| -------------------- | ----- | ---------------- |
| `feat`, `enhancement`, `feature` | Added (or Changed when it changes an existing feature) | Yes |
| `fix`, `bug` | Fixed | Yes, unless purely internal |
| `perf`, `performance` | Changed (Fixed when it fixes a regression) | When users notice |
| `security`, CVE / GHSA id, Dependabot security update | Security | Yes |
| subject or label says deprecate | Deprecated | Yes |
| subject or label says remove / drop | Removed (usually breaking) | Yes |
| `revert` of an earlier release's change | Changed or Fixed | When users notice |
| `refactor`, `docs`, `style`, `test`, `build`, `ci`, `chore`, `dependencies` | Internal | No |
| `!`, `BREAKING CHANGE:`, `breaking-change`, `semver-major` | Breaking (listed first, plus its normal group) | Yes, first |

Repo-specific types (from `commitlint` config, `cliff.toml`, `release-please-config.json`
`changelog-sections`) and `.github/release.yml` categories override this table.

User-facing `docs` changes (a new guide, a corrected install step) may go in the customer
version under Changed when the repo's past notes include docs.

## Keep a Changelog 1.1.0 layout

Groups, in this order inside a version: Added, Changed, Deprecated, Removed, Fixed,
Security. Leave out empty groups. Newest version first, ISO 8601 dates, and an
`Unreleased` section kept at the top.

```markdown
# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [2.0.0] - 2026-03-02

### Changed

- **Breaking:** The `--output` option is now `--out`. Rename it in scripts and CI jobs.

### Removed

- **Breaking:** Dropped support for Node 16. Upgrade to Node 18 or later.

### Fixed

- Exports no longer skip the last row when the file ends without a newline.

### Security

- Updated the YAML parser to fix a denial-of-service issue with deeply nested input
  ([GHSA-xxxx-xxxx-xxxx](https://github.com/advisories/GHSA-xxxx-xxxx-xxxx)).

## [1.4.2] - 2026-01-15

### Fixed

- ...

[unreleased]: https://github.com/OWNER/REPO/compare/v2.0.0...HEAD
[2.0.0]: https://github.com/OWNER/REPO/compare/v1.4.2...v2.0.0
[1.4.2]: https://github.com/OWNER/REPO/compare/v1.4.1...v1.4.2
```

Keep a Changelog has no separate "Breaking" group. Put a breaking entry in its normal group
(usually Changed or Removed), prefix it with `**Breaking:**`, and list it first in that
group, unless the file already uses its own convention (a `### Breaking` or
`### ⚠ BREAKING CHANGES` heading): then follow the file.

A version pulled after release: `## [0.0.5] - 2014-12-13 [YANKED]`.

## Internal version template

```markdown
# <next version> (suggested) - internal notes

Range: <last tag>..<ref> - <n> commits, <n> merged PRs
Suggested version: <x.y.z> (<MAJOR|MINOR|PATCH>) because <the entries that drove it>

## Breaking changes
- <what changed> (#<pr>, <scope>)
  Migration: <steps from the PR or footer, or "Migration steps needed">

## Security
- <area and fix> (#<pr>, <CVE/GHSA if public>)

## Added
- <entry> (#<pr>)

## Changed
## Deprecated
## Removed
## Fixed

## Internal
- <chore / ci / refactor / dependency entries, one line each> (#<pr>)

## Needs confirmation
- <possibly breaking changes, missing migration steps, inferred groups, unclear entries>
```

## Customer version template

```markdown
# <Product or project> <x.y.z>

<One or two sentences on what this release is about, only if the changes support it.>

## Action required
- <What changed and exactly what the customer must do, and by when.>

## Security
- <What was fixed, and "update to x.y.z" or the action to take.>

## New
- <What the customer can now do.>

## Improved
- <What works better or faster.>

## Fixed
- <The problem the customer saw, now fixed.>

## Removed
- <What is gone and what to use instead.>

## Deprecated
- <What is going away, when, and what to use instead.>
```

Use the repo's past release-page headings when there are any. Leave out empty sections.
The customer version maps Added to New and Changed to Improved. Removed goes under Action
required when customers must change something, otherwise under Removed; never under
Improved.

## Wording: internal to customer

| Internal entry | Customer line |
| -------------- | ------------- |
| `feat(export): add tz offset to csv serializer (#212)` | Exported CSV files now include each time's time zone. |
| `fix(auth)!: reject tokens without exp claim (#230)` | Action required: sign-in tokens must now include an expiry time. Tokens without one are rejected. |
| `fix(deps): bump yaml to 2.4.2 [security] (#241)` | Fixed a security issue in how configuration files are read. Update to 2.0.0. |
| `chore(ci): cache pnpm store (#219)` | (left out) |
