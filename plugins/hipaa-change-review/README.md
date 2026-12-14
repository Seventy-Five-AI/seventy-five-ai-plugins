# hipaa-change-review

A read-only review agent that checks one code change for defects that weaken the protection of
electronic protected health information (ePHI), and returns ranked findings with `file:line` and
a fix.

It reviews a branch against its base, a commit range, staged or unstaged edits, or a PR diff
(`gh pr diff`). It first learns the codebase's own PHI-bearing types and its house controls (audit
logger, authorization helper, redaction helper, encryption wrapper, retention jobs, and any PHI
rules in `CLAUDE.md`, `AGENTS.md` or `SECURITY.md`), then checks each changed hunk for:

| Category | Examples |
| --- | --- |
| Missing authorization | PHI route with no check, IDOR on a patient id, tenant filter dropped |
| Missing audit logging | PHI read, export or update without the audit event its siblings emit; denied access not audited |
| PHI in logs, errors, URLs, analytics | logging whole records, error bodies echoing PHI, names or DOB in query strings, PHI in analytics, replay or error-tracking SDKs |
| Encryption at rest and in transit | new unencrypted storage, `verify=False` / `rejectUnauthorized: false`, `http://`, public buckets |
| Retention and minimum necessary | stores or logs with no expiry, TTLs removed, `SELECT *` into list views |
| PHI in fixtures | valid-format SSNs, plausible name + DOB + address sets, production exports or screenshots |

Findings are ranked Critical, High, Medium, Low, each with why it matters and the smallest fix
using the project's own helper. The report also lists the categories that came back clean and
anything it could not assess.

## Install

```
/plugin install hipaa-change-review@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install hipaa-change-review --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

## Use

Ask for it in your own words, for example:

- "review my branch for HIPAA problems"
- "check my changes for PHI leaks"
- "run hipaa-change-review on my branch"

Claude can also call it on its own before opening a PR that touches patient data. Findings give
paths relative to the repository root.

## Config

None. The agent only reads: its tools are Read, Grep, Glob and Bash, and it is told to run only
read-only git and `gh` commands. Project rules on PHI take precedence over its defaults.

## Limits

- It reviews the diff and the code it can reach. Controls in a gateway, another repo or cloud
  configuration it cannot see are reported as "not reviewed" or with lower confidence.
- It is pattern- and context-based judgment by a model, not a static analyzer: expect some misses
  and some false positives.
- It does not edit code, run tests, or comment on PRs.
- It is an engineering review, not legal advice or a HIPAA compliance determination.
