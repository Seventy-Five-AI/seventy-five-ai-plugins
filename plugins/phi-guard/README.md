# phi-guard

A Claude Code mod that stops protected health information from leaving your machine through Claude's tools.

Before a tool call that sends text somewhere else runs (a GitHub issue or PR, a commit message, a `curl`, a web fetch, or an MCP tool that sends, posts, creates or updates), phi-guard scans its arguments for patient identifiers:

- Social Security numbers (well-known fake ones such as 123-45-6789 are ignored)
- Medicare Beneficiary Identifiers (MBI)
- medical record numbers written as `MRN: ...`
- dates of birth written as `DOB: ...`
- patient names written as `Patient: First Last`
- diagnosis codes, when they appear beside one of the above

When it finds one it blocks the call, shows you a toast naming what it found, and tells Claude to remove the values or use synthetic data. It never repeats the value it matched.

## Commands

- `/phi-guard`: show whether it is on
- `/phi-guard allow`: let the next blocked call through, once
- `/phi-guard off` / `/phi-guard on`

Only you can run `allow` and `off`, by typing them at the prompt; Claude and other plugins cannot.

## Limits

It is a safety net, not a compliance control. It matches labelled and well-formed identifiers, so free-text clinical notes without them pass. It checks what a tool call sends. For a shell command that uploads a local file it also reads that file and applies the same checks: `curl` with `-d`, `--data`, `--data-binary`, `--data-ascii`, `--data-urlencode` or `--json` given `@file`, `-F name=@file` or `name=<file`, and `-T` / `--upload-file`; `wget --post-file` / `--body-file`; and PowerShell `Invoke-WebRequest` / `Invoke-RestMethod -InFile`. It reads only the first 256 KB of each file, at most 8 files per command, skips binary files (a NUL byte), and resolves relative paths against the session's folder, not a folder the command `cd`s into first. It does not read files that `scp`, `rsync`, `aws s3 cp`, `gh release upload` or a `git push` send, files piped in on stdin (`-d @-`), or paths built from shell variables, and it does not check local tools such as Write or Edit.

## Install

```
/plugin install phi-guard --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```
