# release-notes

A skill that turns the merged pull requests and commits since your last tag into release
notes, a changelog entry, a version suggestion and a draft GitHub release.

- **Finds the range.** Last release tag (monorepo `pkg@1.2.3` style tags included, limited to
  that package's path) to `HEAD`, or the whole history for a first release. Joins each merged
  PR to its commits and drops changes reverted within the range.
- **Follows the repo's convention.** Conventional Commits when the commits use them, PR
  labels (and `.github/release.yml` categories) when they do not, and the style of your last
  releases and changelog entries.
- **Breaking changes first.** Marked by `!`, `BREAKING CHANGE:` footers or labels, each with
  its migration steps taken from the PR or footer. Changes that look breaking but are not
  marked are listed for you to confirm. Missing migration steps are flagged, never invented.
- **Security fixes called out.** CVE / GHSA links when public, no exploit detail, and a
  question first if an advisory looks embargoed.
- **Two versions.** An internal one with every change, PR numbers, the "Internal" group and a
  "Needs confirmation" list; and a customer one in plain language with no ticket numbers,
  scopes, branch, module or people names.
- **Keep a Changelog.** If the repo keeps a Keep a Changelog `CHANGELOG.md`, moves
  `Unreleased` into a dated version section and updates the compare links. Other changelog
  formats are followed as they are. Files owned by release-please, semantic-release,
  changesets or git-cliff are left to the tool.
- **Version suggestion.** MAJOR, MINOR or PATCH per SemVer 2.0.0 (with the `0.y.z` rule),
  naming the changes that drove it. You pick the number.
- **Draft release only.** Creates a draft with `gh release create --draft`. Publishing,
  pushing a tag or posting the notes anywhere happens only after you say yes.

## Install

```
/plugin install release-notes@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install release-notes --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

## Ask Claude things like

- "Write release notes for everything since the last tag."
- "What version should the next release be?"
- "Update CHANGELOG.md for 2.4.0 and draft the GitHub release."
- "Give me a customer-facing version of these notes for the email."
- "What's breaking in this release, and what do users have to change?"
- "Release notes for the `api` package only."

## Config

None. Release rules in the repo's `CONTRIBUTING.md`, `RELEASING.md`, `AGENTS.md` or
`CLAUDE.md`, its `.github/release.yml`, and the format of its past releases take precedence.

## Needs

- `git`.
- The GitHub CLI (`gh`, signed in) for merged-PR data and the draft release. Without it, or
  on another git host, the notes come from commits alone and you get the release text to
  paste.

## Limits

- **It reports what merged.** It never invents changes, impacts or migration steps; anything
  it inferred is in the "Needs confirmation" list.
- **Commit quality in, notes quality out.** With free-text commits and no labels, grouping is
  inferred from reading each change and marked as such.
- **Never publishes.** It creates drafts only, and does not create or push tags, merge
  release PRs or post notes without an explicit yes.
- **One release at a time.** It does not rewrite or backfill older changelog sections unless
  asked.
- **Not a security advisory.** Security lines say what was fixed and what to do; writing and
  publishing an advisory is a separate step.

## Written against

- Keep a Changelog 1.1.0: <https://keepachangelog.com/en/1.1.0/>
- Conventional Commits 1.0.0: <https://www.conventionalcommits.org/en/v1.0.0/>
- Semantic Versioning 2.0.0: <https://semver.org/spec/v2.0.0.html>
- GitHub automatically generated release notes (`.github/release.yml`):
  <https://docs.github.com/en/repositories/releasing-projects-on-github/automatically-generated-release-notes>
- GitHub CLI 2.x `gh release create` / `gh pr list`: <https://cli.github.com/manual/gh_release_create>,
  <https://cli.github.com/manual/gh_pr_list>
