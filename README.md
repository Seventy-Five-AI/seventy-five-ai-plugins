# Seventy-Five AI plugins for Claude Code

The `seventy-five-ai` marketplace: Claude Code plugins, skills, agents, mods and MCP servers from Seventy-Five AI.

## Plugins

| Plugin | What it does |
| --- | --- |
| [open-choices](plugins/open-choices) | Keeps the decisions Claude leaves open in a branded Decisions pane beside the chat until they are settled: press a number to draft an answer and send the drafts together, or answer in your own words and the decision settles itself. Claude can resolve or drop decisions too. |
| [phi-guard](plugins/phi-guard) | Blocks tool calls that would send protected health information out of your machine (issues, PRs, commit messages, web requests, messaging tools), and tells Claude to use synthetic data instead. |
| [secret-safe](plugins/secret-safe) | Blocks shell commands that would print a secret into the conversation (secret-manager reads, `cat .env`, env dumps, `echo $GITHUB_TOKEN`) without tripping on text that only mentions them, and steers Claude to resolve secrets at runtime. |
| [status-band](plugins/status-band) | A compact band above the prompt: this session's subagents (running, done, failed) and the current repo's open PRs with their check state, folding to one line beside other band rows and staying quiet when `gh` is not signed in. |
| [ci-quota-aware](plugins/ci-quota-aware) | A skill that never blocks on hosted CI: treats GitHub Actions minutes/billing refusals and scanner quota as noise, reproduces the triggered jobs locally from the workflow or `Jenkinsfile` (Docker for services) and reports exactly what was verified. |
| [issue-linked-pr](plugins/issue-linked-pr) | Every PR links an issue: a skill that finds the issue (or opens one from the repo's templates) and writes `Closes #N` / `Refs #N` into the PR template, plus a hook that refuses `gh pr create` without an issue link in repos you opt in. |
| [hipaa-change-review](plugins/hipaa-change-review) | A read-only agent that reviews a diff for HIPAA-relevant defects: missing audit logging or authorization on PHI access, PHI in logs, errors, URLs or analytics, unencrypted storage or transport, open-ended retention and real-looking PHI in fixtures. Returns ranked findings with `file:line` and a fix. |
| [fhir-toolkit](plugins/fhir-toolkit) | An MCP server and skill for FHIR R4: validate resources and Bundles, map HL7 v2 ADT and ORU^R01 messages to FHIR transaction Bundles, generate synthetic `HTEST`-tagged patients and run read-only searches against a configurable FHIR server (the public HAPI sandbox by default). No real patient data. |
| [terminology](plugins/terminology) | An MCP server and skill for medical code lookups: ICD-10-CM and LOINC from NLM Clinical Tables and RxNorm from NLM RxNav, all free and public. SNOMED CT and CPT only through a FHIR terminology server you configure after confirming your license; nothing licensed is bundled. |
| [onc-cert-tracker](plugins/onc-cert-tracker) | A skill that maps a health IT codebase to ONC certification criteria (45 CFR 170.315: (b) care coordination, (d) privacy and security, (g)(10) standardized API and the rest), grades each requirement with `file:line` evidence, lists what is missing and writes an evidence checklist. Readiness tracking, not certification. |
| [ops-runbooks](plugins/ops-runbooks) | Four short ops skills for health IT teams: a blameless incident write-up with a PHI gate that routes possible breaches to the privacy officer, a change request with risk tier, PHI impact and rollback, a payer and EHR downtime playbook (declare, downtime procedures, recover and reconcile) and a BAA checklist for a new vendor graded against 45 CFR 164.504(e). |
| [worktree-subagents](plugins/worktree-subagents) | Hands each git worktree's work to its own background subagent (with a `worktree-worker` agent for it), refuses draft PRs, tells Claude the next steps once a PR is open, and on session end pushes the worktree's branch and removes the clean worktree. |

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install open-choices --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

Answer `y` to add the marketplace, then pick a scope (user installs it for every session).

From a shell:

```
claude plugin install open-choices --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

In the desktop app: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `Seventy-Five-AI/seventy-five-ai-plugins`, then **Add plugin**.

## Adding a plugin

1. Put it in its own folder under `plugins/<name>/`, with `.claude-plugin/plugin.json` whose `name` matches the folder.
2. Add an entry to `.claude-plugin/marketplace.json` with `"source": "./plugins/<name>"`.
3. Run `claude plugin validate plugins/<name>` (and `claude plugin test plugins/<name>` for a mod with tests).

A plugin can hold any of `skills/`, `agents/`, `commands/`, `hooks/` (including mod modules) and an `.mcp.json` for MCP servers.

## License

MIT. See [LICENSE](LICENSE).
