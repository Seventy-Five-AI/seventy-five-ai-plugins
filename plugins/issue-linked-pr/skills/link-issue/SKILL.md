---
name: link-issue
description: Use before opening a pull request in a repo whose rule is that every PR links a GitHub issue, or when gh pr create was refused for a missing issue link. Finds the issue the work belongs to (or opens one from the repo's issue templates), then writes the PR body from the repo's pull request template with a Closes or Refs line.
---

# Link every pull request to an issue

Goal: the PR body carries one line such as `Closes #123` or `Refs #123` that points at the
issue this work really belongs to. Never link an unrelated issue to get a check green.

## 1. Read the repo's own rules first

Look for, in this order, and follow what they say over this skill:
`CONTRIBUTING.md`, `AGENTS.md`, `CLAUDE.md`, `.github/README.md`, `.github/pull_request_template.md`
(or `.github/PULL_REQUEST_TEMPLATE/*.md`, `docs/pull_request_template.md`), and
`.github/ISSUE_TEMPLATE/`. Note any required labels, branch names or link wording.

## 2. Find the issue

1. If the branch name or commits name an issue (`feat/123-thing`, `#123`), check it:
   `gh issue view 123 --json number,title,state,labels,body`.
2. Otherwise search open issues with two or three distinctive words from the change,
   epics and tracking issues included:
   `gh issue list --state open --search "<words>" --json number,title,labels --limit 20`
   Try a second search with other words before deciding there is none.
3. Pick the issue whose acceptance criteria this change advances. If several fit, prefer the
   narrowest one; mention the epic in the body only if the repo asks for it.
4. If the only match is closed, do not reopen it on your own: open a new issue that refers to it.

## 3. If none exists, open one from the templates

1. List the templates: `ls .github/ISSUE_TEMPLATE/`. Pick the one matching the change
   (bug, feature, chore, docs). A `.yml` issue form lists its fields and labels; a `.md`
   template has front matter with `labels:` and a body to fill.
2. Fill every required section: what and why, acceptance criteria as a checklist, and the
   labels the template or the repo rules name (type and product labels, for example).
3. Create it: `gh issue create --title "<title>" --body-file <filled body> --label <a> --label <b>`.
   Some templates require a field `gh` cannot set; then write the body by hand with the same
   headings.
4. Ask the user first if opening an issue needs a decision you cannot make (scope, product,
   priority), or if the repo is not yours to file in.

## 4. Choose Closes or Refs

- `Closes #N` (or `Fixes` / `Resolves`): this PR finishes the issue; GitHub closes it on merge.
- `Refs #N` (or `Part of #N`): this PR is one step; the issue stays open. After it merges,
  comment on the issue with what landed and what remains.
- An issue in another repo: `Closes owner/repo#N`.
- If the last step merged under `Refs`, close the issue by hand as completed, naming the PRs.

## 5. Write the body from the PR template

Copy the template's headings in order, fill each one, and put the link on its own line
where the template asks for it (else at the top). Remove template comments you filled in;
do not leave placeholder text. Then open the PR with the body in a file or heredoc:

```bash
gh pr create --title "<title>" --body-file pr-body.md
```

Keep secrets, credentials, customer data and patient data out of the issue and the PR.

## When the hook refused gh pr create

The issue-linked-pr hook checks the body passed with `--body`, `--body-file` or a heredoc.
It cannot see bodies built by `--fill` or `--web`, so pass the body explicitly. Fix the body,
do not work around the hook; if you believe the refusal is wrong, tell the user.
