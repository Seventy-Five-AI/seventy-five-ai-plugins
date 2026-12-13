---
name: release-notes
description: This skill should be used when the user asks to "write release notes", "draft the changelog", "update CHANGELOG.md", "what changed since the last release", "what's in this release", "prepare release v2.4.0", "what version should this be", "suggest the next version", "draft a GitHub release", "write customer-facing release notes", or otherwise wants the merged PRs and commits since the last tag turned into release notes, a changelog entry, a version bump suggestion or a draft release. Follows the repo's own commit convention (Conventional Commits or PR labels) and changelog format (Keep a Changelog 1.1.0 when it has one).
---

# Release notes

Turn the merged pull requests and commits since the last release into notes people can use:
breaking changes and how to migrate first, security fixes called out, everything else grouped
by type. Write two versions from the same facts, one for customers and one for the team, and
suggest the next version number. The repo's own conventions always win over the defaults here.

Never invent a change, a migration step or an impact. Every line traces back to a commit or a
PR; anything inferred is marked for the user to confirm.

## 1. Find the range

1. **Last release.** `git fetch --tags` first when there is a remote. Then
   `git describe --tags --abbrev=0 --match 'v[0-9]*'` (or `--match '[0-9]*'` when tags have no
   `v`). Check `git tag --sort=-v:refname | head` too: `describe` follows the current branch,
   so a release tagged on another branch will not show. Skip pre-release tags (`-rc.1`,
   `-beta`) as the base for a final release unless the user says otherwise.
2. **Monorepos.** Tags such as `pkg@1.2.3`, `pkg/v1.2.3` or `pkg-v1.2.3` mean per-package
   releases. Match that package's pattern and limit history to its path
   (`git log <tag>..HEAD -- packages/pkg`). Ask which package when it is unclear.
3. **No tags yet.** This is the first release: use the whole history, and say so.
4. **End of range** is `HEAD` of the release branch (usually the default branch) unless the
   user names a ref. Confirm the range in one line before writing: `v1.4.2..main, 37 commits,
   12 merged PRs`.

## 2. Learn the repo's conventions

Read before writing:

- **Commit convention.** Take the subjects in range (`git log <range> --no-merges
  --format=%s`). If most match `type(scope)!: description` (`feat`, `fix`, `perf`, `refactor`,
  `docs`, `chore`, `build`, `ci`, `test`, `style`, `revert`), use Conventional Commits.
  Check for `commitlint.config.*`, `.commitlintrc*`, `.czrc`, `release-please-config.json`,
  `.releaserc*` or `cliff.toml` as confirmation and for custom types.
- **Labels.** If `.github/release.yml` exists, its `changelog.categories` (title, labels,
  `'*'` catch-all) and `changelog.exclude` (labels, authors) define the groups: use them.
  Otherwise look at the labels on the merged PRs (`bug`, `enhancement`, `feature`,
  `breaking-change`, `security`, `dependencies`, `semver-major`...). When commits are free
  text but PRs are labelled, group by labels.
- **Neither.** Group by reading each change; mark the grouping as inferred.
- **Existing outputs.** `CHANGELOG.md` (or `CHANGES.md`, `HISTORY.md`, `NEWS.md`), earlier
  GitHub releases (`gh release list --limit 5`, `gh release view <tag>`), and any release
  rules in `CONTRIBUTING.md`, `RELEASING.md`, `AGENTS.md` or `CLAUDE.md`. Copy the style of
  the last two releases: headings, tone, whether PR numbers and authors appear.
- **Release tooling.** If release-please, semantic-release, changesets (`.changeset/`) or
  git-cliff own the changelog, say so: offer notes for review, and do not hand-edit files the
  tool generates unless the user asks. Pending changesets are a source of entries too.

## 3. Collect the changes

- **Commits.** `git log <range> --no-merges --format='%H%x1f%s%x1f%b%x1f%an%x1e'` gives the
  body too, which holds `BREAKING CHANGE:` footers and `Refs`/`Closes` lines.
- **Merged PRs** (GitHub, with `gh`):
  `gh pr list --state merged --base <release-branch> --search "merged:>=<tag date>" --limit 500
  --json number,title,body,labels,author,mergedAt,mergeCommit,url`.
  The date filter is coarse. Keep only PRs whose `mergeCommit.oid` is in
  `git rev-list <range>`, so nothing from before the tag or from another branch slips in.
  If the list hits the limit, narrow the date window and page.
- **Join them.** A squash merge subject usually ends `(#123)`; a merge commit says
  `Merge pull request #123`. Treat a PR and its commits as one entry, titled from the PR
  (or from the squash subject when it is cleaner). Direct pushes with no PR are entries of
  their own.
- **Reverts.** When a change and its revert are both in range, drop both. A revert of
  something from an earlier release is a real entry ("Reverted ...", usually Changed or Fixed).
- **Off GitHub or without `gh`**: use commits alone and say PR data was not available.

## 4. Classify

Put each entry in one Keep a Changelog group: **Added, Changed, Deprecated, Removed, Fixed,
Security**. The mapping from commit types and labels is in `references/formats.md`. Then:

- **Breaking.** A `!` before the colon (`feat!:`, `fix(api)!:`), a `BREAKING CHANGE:` or
  `BREAKING-CHANGE:` footer, or a `breaking-change` / `semver-major` style label. Also flag
  changes that look breaking but are not marked (a removed endpoint, flag or config key, a
  renamed public function, a raised minimum runtime or database version, a changed default)
  as "possibly breaking, please confirm"; never mark them breaking on a guess.
- **Migration steps.** For each breaking change, take the steps from the footer, the PR body
  ("Migration", "Upgrade notes", "How to upgrade") or a linked doc. If none are written down,
  write `Migration steps needed` and ask; do not invent them.
- **Security.** A `security` label or type, a CVE or GHSA identifier, a Dependabot security
  update, or a fix for injection, auth bypass, exposure of data or similar. Describe the
  affected area and the action ("update to 2.4.1"), with the CVE/GHSA link when public.
  Never include exploit details, payloads, secrets or the names of reporters who did not ask
  to be credited. If an advisory looks unpublished (embargoed), ask before mentioning it.
- **Internal only.** `chore`, `ci`, `build`, `test`, `style`, most `refactor` and `docs`,
  non-security dependency bumps, and bot PRs (anything matching `changelog.exclude`) go in
  the internal version only. A `perf` change goes under Changed (or Fixed when it fixes a
  regression), and in the customer version when users will notice it.
- **Deprecated vs Removed.** "Deprecate" means it still works and will go; "remove" means it
  is gone, which is usually breaking.

## 5. Suggest the version

Following SemVer 2.0.0, from the current version (the last tag):

| Entries in range | Suggestion |
| ---------------- | ---------- |
| Any breaking change | MAJOR (`1.4.2` to `2.0.0`) |
| New features or deprecations, nothing breaking | MINOR (`1.4.2` to `1.5.0`) |
| Only fixes, performance or security fixes | PATCH (`1.4.2` to `1.4.3`) |
| Only internal changes | No user-facing release needed; PATCH if one is cut anyway |

- In `0.y.z` (initial development) the API is not stable: a breaking change usually bumps
  MINOR (`0.6.3` to `0.7.0`) and a feature or fix bumps PATCH. Follow what the repo did in
  earlier `0.x` releases and say which rule was used.
- Pre-releases (`2.0.0-rc.1`) only when the user asks for one.
- Give the suggestion with the entries that drove it ("MAJOR, because of #212 and #230").
  It is a suggestion: the user picks the number. Respect a version already set in
  `package.json`, `pyproject.toml`, `Cargo.toml` and the like, and point out any mismatch.

## 6. Write the two versions

Templates are in `references/formats.md`. Both versions use the same order:

1. **Breaking changes**, each with its migration steps.
2. **Security** fixes.
3. Added, Changed, Deprecated, Removed, Fixed (empty groups left out).

**Internal version** (for the team, the PR description of a release PR, the internal channel):
every entry, including internal-only ones under a final "Internal" group; PR numbers and
links, scopes and authors (as `@handle` only if the repo's past notes do that); the range,
the suggested version and why; and a "Needs confirmation" list (possibly breaking, missing
migration steps, inferred groups).

**Customer version** (for the public release page, a status page, a customer email):

- Plain language about what the user can now do or what got better: "Exports now include
  time zones", not "feat(export): add tz to serializer".
- No internal names: no codenames, service or module names users never see, branch names,
  ticket or PR numbers, scopes, people, internal hosts or environments.
- Leave out internal-only entries. Merge several small fixes to one area into one line.
- Breaking changes stay first, written as what the customer must do and by when.
- Security: what was fixed and what to do, without detail an attacker could use.
- No marketing claims the changes do not support.

If the customer version would be empty, say so rather than padding it.

## 7. Update the changelog

- **Repo has a Keep a Changelog file** (header links keepachangelog.com, or `## [Unreleased]`
  and `## [x.y.z] - YYYY-MM-DD` headings): follow Keep a Changelog 1.1.0. Move the entries
  under `## [Unreleased]` into a new `## [x.y.z] - YYYY-MM-DD` section (ISO 8601 date, today
  unless the user gives the release date), merge in the new entries without duplicating any
  already written by hand, keep an empty `## [Unreleased]` at the top, and update the link
  references at the bottom (`[unreleased]` compares the new tag to `HEAD`, the new version
  compares the previous tag to the new one). Newest version first. A pulled release is
  marked `## [0.0.5] - 2014-12-13 [YANKED]`.
- **Changelog in another format**: follow that format exactly.
- **No changelog**: put the notes in the reply and the release only. Offer to start a
  `CHANGELOG.md` in Keep a Changelog 1.1.0; create it only if the user says yes.
- **Generated by a tool** (step 2): do not edit it; give the notes instead.
- Changelog entries are for people: the customer wording, grouped, with PR links only if the
  file already uses them. Never put secrets, customer data or personal data in it.

## 8. Draft the GitHub release

Only when the user wants a release (or asked for a draft):

1. Write the customer version (or the repo's usual release-page style) to a temporary
   notes file outside the repo.
2. Create a **draft**:
   `gh release create <tag> --draft --title "<tag>" --notes-file <file> --target <branch-or-sha>`.
   Add `--verify-tag` when the tag should already exist, and `--prerelease` only for a
   pre-release version. A draft is visible only to people with write access, and its tag
   is not created until it is published.
3. Give the user the draft URL and stop.

**Never publish without asking.** Publishing (`gh release edit <tag> --draft=false`),
creating or pushing a tag, merging a release PR, or posting the notes anywhere public happens
only after the user says yes to that specific action in this conversation. If a draft for
the tag already exists, update it (`gh release edit <tag> --notes-file <file>`) instead of
creating a second one, and say so. Off GitHub, give the notes and the command for the host.

## 9. Check before finishing

- Every PR merged in range appears in exactly one group (or was deliberately excluded), and
  nothing from before the last tag is included.
- Breaking changes and security fixes are at the top of both versions; every breaking change
  has migration steps or a `Migration steps needed` marker.
- The customer version has no PR numbers, ticket keys, scopes, branch names, people or
  internal names (scan it for `#\d+`, `[A-Z]+-\d+`, `(` scopes and known module names).
- The version suggestion matches the entries; the changelog heading, date and links match it.
- No release was published, no tag pushed.

Report: the range, the counts (commits, PRs, entries per group), the suggested version and
why, the files changed, the draft release URL if one was made, and the "Needs confirmation"
list.

## Additional resources

- **`references/formats.md`**: commit type and label to group mapping, the Keep a Changelog
  1.1.0 layout with link references, and templates for the internal and customer versions.
