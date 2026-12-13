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

It is a safety net, not a compliance control. It matches labelled and well-formed identifiers, so free-text clinical notes without them pass. It checks what a tool call sends, not the content of files a `git push` uploads, and it does not check local tools such as Write or Edit.

## Install

```
/plugin install phi-guard --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```
