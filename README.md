# Seventy-Five AI plugins for Claude Code

Free, open-source add-ons for Claude Code from Seventy-Five AI. Some guard your data, some help with healthcare work, and some smooth out everyday software work.

## Contents

- [Getting started](#getting-started)
- [What the types mean](#what-the-types-mean)
- [Plugins](#plugins)
  - [Healthcare and compliance](#healthcare-and-compliance)
  - [Security](#security)
  - [Operations and reliability](#operations-and-reliability)
  - [Security and compliance operations](#security-and-compliance-operations)
  - [Business and clinic operations](#business-and-clinic-operations)
  - [Development workflow](#development-workflow)
  - [Interface and productivity](#interface-and-productivity)
- [Use with other AI tools](#use-with-other-ai-tools)
- [Contributing](#contributing)
- [License](#license)

## Getting started

**What is this?** [Claude Code](https://code.claude.com/docs) is Anthropic's AI coding assistant. A *plugin* adds new abilities to it. A *marketplace* is a catalog of plugins you can install from. This repository is a marketplace named `seventy-five-ai`.

### 1. Add the marketplace (once)

In a Claude Code session, type:

```
/plugin marketplace add Seventy-Five-AI/seventy-five-ai-plugins
```

### 2. Install a plugin

```
/plugin install <name>@seventy-five-ai
```

For example, `/plugin install phi-guard@seventy-five-ai`. Replace `<name>` with any plugin name from the tables below.

To browse instead, type `/plugin` and open the **Discover** tab. To pick who gets the plugin (just you, everyone on this repository, or you in this repository only), run `/plugin install <name>` without the `@seventy-five-ai` part and choose a scope in the details screen.

**Shortcut:** you can add the marketplace and install in one step:

```
/plugin install <name> --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

**From your shell** (no session needed), the same commands start with `claude plugin`:

```
claude plugin marketplace add Seventy-Five-AI/seventy-five-ai-plugins
claude plugin install <name>@seventy-five-ai
```

**In the desktop app:** click **+** next to the prompt box, then **Add plugins** (or **Plugins**, then **Browse plugins**). Add the marketplace `Seventy-Five-AI/seventy-five-ai-plugins` there. **In VS Code:** type `/plugins`, add the marketplace on the **Marketplaces** tab, then install from the **Plugins** tab.

### 3. Change a plugin's settings

Some plugins have options (listed in each plugin's README). Set them when you install, or later: type `/plugin`, open the **Installed** tab, select the plugin and choose **Configure options**.

### Update or remove

| To do this | In a session | In your shell |
| --- | --- | --- |
| Update one plugin | `/plugin`, **Installed** tab, select it, **Update now** | `claude plugin update <name>@seventy-five-ai` |
| Update everything from this marketplace | `/plugin`, **Marketplaces** tab, select `seventy-five-ai`, **Update marketplace** | |
| Turn a plugin off for now | `/plugin disable` (opens the panel) | `claude plugin disable <name>@seventy-five-ai` |
| Turn it back on | `/plugin enable` | `claude plugin enable <name>@seventy-five-ai` |
| Uninstall a plugin | `/plugin uninstall` | `claude plugin uninstall <name>@seventy-five-ai` |
| Remove the marketplace | `/plugin marketplace remove seventy-five-ai` | `claude plugin marketplace remove seventy-five-ai` |

Automatic updates are **off** by default for marketplaces like this one. To turn them on: `/plugin`, **Marketplaces** tab, select `seventy-five-ai`, turn auto-update on. Removing the marketplace can also uninstall the plugins you got from it.

Full details: [Install and manage plugins](https://code.claude.com/docs/en/discover-plugins) in the Claude Code docs.

## What the types mean

| Type | In plain words |
| --- | --- |
| **Mod** | Changes how Claude Code itself looks or behaves: a panel beside the chat, a status line, or a check that runs before Claude uses a tool and can stop it. Claude Code only. |
| **Skill** | A written playbook Claude reads when your request matches it, such as "write up this incident". It is a Markdown file (`SKILL.md`), so some other AI tools can use it too. |
| **Agent** | A specialist helper Claude can hand a job to, with its own instructions and a limited set of tools. It works on its own and reports back. |
| **MCP server** | A small program that gives the AI new tools, such as looking up a medical code. MCP (Model Context Protocol) is an open standard, so many AI apps can use it, not just Claude Code. |

## Plugins

Click a plugin's name for its full README: what it does in detail, its options and its limits.

### Healthcare and compliance

For teams building or running health IT. None of these give legal, clinical or compliance advice, and none need real patient data.

| Plugin | What it does for you | Who it's for | Type | Works with |
| --- | --- | --- | --- | --- |
| [phi-guard](plugins/phi-guard) | Stops Claude from sending patient details (SSNs, Medicare IDs, record numbers, birth dates, patient names) off your machine in issues, pull requests, messages or web requests. | Anyone using Claude near patient data | Mod | Claude Code only |
| [hipaa-change-review](plugins/hipaa-change-review) | Reviews a code change for HIPAA-relevant mistakes, such as missing audit logs, patient data in logs or URLs, or unencrypted storage. Lists ranked findings, each with the file, line and a fix. Read-only. | Developers and reviewers on healthcare code | Agent | Claude Code; [usable as a prompt elsewhere](#agents-as-prompts) |
| [fhir-toolkit](plugins/fhir-toolkit) | Checks FHIR R4 records for errors, converts HL7 v2 hospital messages (ADT, ORU) to FHIR, makes obviously fake test patients and searches a FHIR server (the public HAPI test server by default). | Developers working with health data formats | MCP server + Skill | Claude Code; [MCP apps](#mcp-servers-fhir-toolkit-and-terminology); [skill tools](#skills) |
| [terminology](plugins/terminology) | Looks up medical codes from the official free sources: ICD-10-CM diagnoses, LOINC lab tests and RxNorm drugs. SNOMED CT and CPT only through a licensed server you set up. | Developers, analysts, coders | MCP server + Skill | Claude Code; [MCP apps](#mcp-servers-fhir-toolkit-and-terminology); [skill tools](#skills) |
| [onc-cert-tracker](plugins/onc-cert-tracker) | Maps your code, tests and docs to the ONC Health IT Certification criteria (45 CFR 170.315), shows what evidence is missing and writes a checklist with file and line references. Tracks readiness; it does not certify. | Health IT product and compliance teams | Skill | Claude Code; [skill tools](#skills) |
| [ops-runbooks](plugins/ops-runbooks) | Four short playbooks: a blameless incident write-up that flags possible breaches for your privacy officer, a change request with risk and rollback, an EHR and payer downtime plan, and a checklist for a vendor's business associate agreement (BAA). | Health IT operations, IT and compliance staff | Skill (4) | Claude Code; [skill tools](#skills) |
| [smart-on-fhir](plugins/smart-on-fhir) | Helps build SMART on FHIR sign-in (SMART App Launch 2.2 and Backend Services: PKCE, scopes, launch context, refresh, signed client tokens), and reviews auth changes for over-broad scopes, missing PKCE or state, unsafe token storage and missing audience checks. The review lists ranked findings with the file, line and a fix. Read-only. | Developers building SMART apps or FHIR servers | Skill + Agent | Claude Code |
| [fhir-bulk-data](plugins/fhir-bulk-data) | Helps build and review FHIR Bulk Data `$export` servers and clients: kick-off at system, Group and Patient level, status polling, the manifest, NDJSON files, cancel and backend-services auth, with an 82-case test checklist. Written against Bulk Data IG 3.0.0. | Developers moving population-level FHIR data | Skill | Claude Code |
| [cds-hooks](plugins/cds-hooks) | Helps build and review CDS Hooks 2.0 decision-support services: discovery, prefetch, cards with suggestions and SMART app links, feedback, and checking the EHR's signed token, with a review checklist. | Developers building clinical decision support | Skill | Claude Code |
| [fhir-shorthand](plugins/fhir-shorthand) | Helps write and review FHIR profiles, extensions, ValueSets and examples in FHIR Shorthand (FSH), build them with SUSHI, run the HL7 IG Publisher and fix its QA report. | Implementation guide authors | Skill | Claude Code |
| [inferno-runner](plugins/inferno-runner) | Runs the ONC Inferno test kits (US Core, (g)(10), Bulk Data) on your machine in Docker against your FHIR server, groups the failures by test and requirement, points them at the code that serves them and re-runs only the failing groups. | Teams preparing for ONC certification testing | Skill | Claude Code |
| [clinical-ui-review](plugins/clinical-ui-review) | Reviews a screen change for accessibility defects (WCAG 2.2 AA, Section 508) and clinical display hazards: meaning shown only by colour, missing units, trailing zeros on doses, ambiguous dates, look-alike drug names, cut-off text and alert fatigue. Lists ranked findings with the file, line and a fix. Read-only; design-safety advice, not certification. | Developers and designers of clinical screens | Agent | Claude Code |
| [ccda-toolkit](plugins/ccda-toolkit) | Summarises C-CDA documents (document type, sections and entries), runs structural checks (US Realm Header, the required CCD sections, section codes, empty sections) and converts problems, allergies, medications, results and vital signs to a FHIR R4 Bundle. Runs on your machine; structural checks, not a certification validator. | Developers working on transitions of care and C-CDA exchange | MCP server + Skill | Claude Code |
| [x12-edi](plugins/x12-edi) | Reads X12 005010 healthcare EDI files (eligibility 270/271, claim status 276/277, prior authorization 278, remittance 835, claims 837P and 837I), groups them into loops, explains a transaction in plain English and checks the envelopes: control numbers, segment counts and HL numbering. Runs on your machine; not an implementation guide validator. | Developers and analysts working with claims and payer files | MCP server + Skill | Claude Code |

Needs: fhir-toolkit, terminology, ccda-toolkit and x12-edi need [Node.js](https://nodejs.org/) 18 or later. inferno-runner needs Docker (with Compose) and Node.js 18 or later. fhir-shorthand needs Node.js for SUSHI, and a Java JDK to run the IG Publisher. cds-hooks' token-check example uses the `jose` package. Nothing else to install.

#### What you see

All examples use made-up data.

<details>
<summary><strong>phi-guard</strong>: a blocked call</summary>

Claude tries to open a GitHub issue whose text holds a birth date and a record number. You get a toast, and the call does not run:

```text
phi-guard blocked a Bash call: it held a medical record number, date of birth
```

Claude is told why, without the values being repeated:

```text
phi-guard blocked this Bash call: its arguments look like they hold protected health
information (medical record number, date of birth). Do not repeat or quote the values.
Remove them or replace them with clearly synthetic data, then try again. If this is a
false positive, tell the user; only they can let it through, by typing /phi-guard allow.
```

</details>

<details>
<summary><strong>hipaa-change-review</strong>: a findings excerpt</summary>

```text
## HIPAA change review: branch feat/patient-export vs main, 6 files

| # | Severity | Category      | Location                   | Finding                                              |
|---|----------|---------------|----------------------------|------------------------------------------------------|
| 1 | Critical | Authorization | src/api/patients.ts:42     | GET /patients/:id loads any patient with no care-team check |
| 2 | High     | PHI in logs   | src/jobs/export.ts:88      | logger.info logs the whole patient record            |

### 1. Patient lookup skips the care-team check (Critical, Authorization)
Where: src/api/patients.ts:42
Why it matters: any signed-in user can read any patient's record by changing the id.
Fix: call requireCareTeamAccess(user, patientId) before the query, as the sibling routes do.
```

</details>

<details>
<summary><strong>fhir-toolkit</strong>: validating a resource</summary>

You ask: "Is this Observation valid FHIR?" and paste one with `"status": "done"` and `"effectiveDateTime": "2024-13-01"`. Claude calls `fhir_validate`, which returns:

```json
{
 "valid": false,
 "issues": [
  { "severity": "error", "path": "status",
    "message": "Observation.status \"done\" is not one of: registered, preliminary, final, amended, corrected, cancelled, entered-in-error, unknown" },
  { "severity": "error", "path": "effectiveDateTime",
    "message": "\"2024-13-01\" is not a valid FHIR dateTime" }
 ]
}
```

</details>

<details>
<summary><strong>terminology</strong>: looking up a code</summary>

You ask: "What is the ICD-10-CM code for type 2 diabetes with hyperglycemia?" Claude calls `icd10cm_search`, which returns:

```json
{
 "system": "http://hl7.org/fhir/sid/icd-10-cm",
 "total": 1,
 "results": [
  { "code": "E11.65", "display": "Type 2 diabetes mellitus with hyperglycemia" }
 ]
}
```

</details>

<details>
<summary><strong>onc-cert-tracker</strong>: a checklist excerpt</summary>

```text
### 170.315(d)(2) Auditable events and tamper-resistance

| # | Requirement                              | Status  | Evidence                                               | Note                          |
| - | ---------------------------------------- | ------- | ------------------------------------------------------ | ----------------------------- |
| 1 | Record auditable events with all fields  | covered | src/audit/logger.ts:31, test audit.test.ts > logs read |                               |
| 2 | Detect tampering                         | partial | src/audit/store.ts:12                                  | hash chain, no asserting test |
| 3 | Disabling is role-restricted and audited | missing |                                                        | no event when logging stops   |

Missing evidence
- [ ] Add a test that altering a stored audit record is detected
- [ ] Restrict who may disable audit logging and record when it happens
```

</details>

### Security

| Plugin | What it does for you | Who it's for | Type | Works with |
| --- | --- | --- | --- | --- |
| [secret-safe](plugins/secret-safe) | Stops Claude from running shell commands that would print a password, token or key into the chat (for example `cat .env` or `echo $GITHUB_TOKEN`), and shows it how to use the secret without printing it. | Anyone who lets Claude run commands | Mod | Claude Code only |
| [destructive-guard](plugins/destructive-guard) | Asks you first before Claude runs a command that cannot be undone, such as dropping a database, `prisma migrate reset`, deleting an RDS database without a final snapshot, `cdk destroy` or `terraform destroy`, force-pushing to the main branch, `git reset --hard` over unsaved work or `rm -rf` outside the project. It names the safer way. Single rules can be turned off. | Anyone who lets Claude run commands | Mod | Claude Code only |

See also [phi-guard](plugins/phi-guard) under Healthcare: it blocks patient data from leaving your machine.

<details>
<summary><strong>secret-safe</strong>: a blocked command</summary>

Claude tries to run `cat .env`. You get a toast, and the command does not run:

```text
secret-safe blocked a command that would print the file .env
```

Claude is told how to use the secret without printing it:

```text
secret-safe blocked this command: it would print the file .env into the conversation.
Do not print secret values, and do not try another command that prints them. Resolve
them at runtime instead: ... read the variable from the environment inside the program
that needs it, pipe the value straight into its consumer ... To check that a variable
is set, print only that: test -n "$X" && echo set.
```

</details>

### Operations and reliability

For teams that run production systems. The reviews are read-only; anything that would create or delete a resource stops and asks first.

| Plugin | What it does for you | Who it's for | Type | Works with |
| --- | --- | --- | --- | --- |
| [slo-keeper](plugins/slo-keeper) | SLIs and SLOs from real traffic, error budgets, multiwindow burn-rate alerts (Prometheus, CloudWatch, Datadog, Grafana), error-budget policy and monthly SLO report | SREs and teams running production services | Skill | Claude Code |
| [alert-review](plugins/alert-review) | Reviews alert rules and paging routes for noise and gaps: no duration, runbook or owner, duplicates, cause-based pages, flapping, missing inhibition, critical paths with no alert. Ranked findings with file:line and a fix. | On-call engineers and SREs | Agent | Claude Code |
| [oncall-handoff](plugins/oncall-handoff) | Writes the shift handoff from what happened: do-first actions, open incidents, alerts fired, deploys and rollbacks, PRs merged, config changes, watch items and promises made. UTC, links not pastes, no PHI or secrets. | On-call engineers | Skill | Claude Code |
| [iac-review](plugins/iac-review) | Reviews an infrastructure-as-code change (and plan or cdk diff output) for security and reliability defects before apply, with ranked findings and fixes | Developers and reviewers of infrastructure code | Agent | Claude Code |
| [migration-review](plugins/migration-review) | Reviews database migrations for lock-heavy DDL, non-concurrent index builds, one-step constraints, rewrites, unsafe drops and renames, big backfills and missing rollback, on Postgres and MySQL, with a safer rewrite for each finding. | Developers shipping database changes | Agent | Claude Code |
| [cloud-cost-review](plugins/cloud-cost-review) | Explain a cloud bill read-only: top movers with causes, waste candidates, tag and commitment coverage, savings list with risk | Teams paying a cloud bill | Skill | Claude Code |
| [restore-drill](plugins/restore-drill) | Backup restore drills: isolated restore, checksum verification, RTO/RPO, teardown and HIPAA/SOC 2 evidence; local Docker rehearsal included. | Operations teams that keep backups | Skill | Claude Code |
| [domain-health](plugins/domain-health) | Read-only checks on a domain you name: DNS and dangling CNAMEs, CAA, SPF syntax and the 10-lookup limit, DKIM keys, DMARC policy and reporting, TLS chain, expiry and host coverage, and HSTS/CSP/framing/HTTPS-redirect headers. | Anyone who runs a domain, website or email | MCP server + Skill | Claude Code |

Needs: domain-health needs [Node.js](https://nodejs.org/) 18 or later. cloud-cost-review and restore-drill use your own cloud CLI, signed in.

### Security and compliance operations

Working aids for security and compliance work. None of them is an audit, an attestation or legal advice, and none bundles licensed criteria or questionnaire text. Tools that read cloud or identity accounts are read-only and use your own CLI sign-in.

| Plugin | What it does for you | Who it's for | Type | Works with |
| --- | --- | --- | --- | --- |
| [access-review](plugins/access-review) | Periodic user access review across GitHub, AWS, Google Workspace and Entra: departed staff, stale accounts, missing MFA, admin sprawl and outside collaborators, written up as a review record and a removal list for a human to approve; read-only, never removes access | IT, security and compliance staff | Skill | Claude Code |
| [soc2-evidence](plugins/soc2-evidence) | Maps code, IaC, CI and policies to the SOC 2 Trust Services Criteria (2017, revised points of focus 2022) and keeps an evidence checklist with owner, source, date and gap. | Teams preparing for a SOC 2 audit | Skill | Claude Code |
| [risk-register](plugins/risk-register) | HIPAA security risk analysis and operational risk register in Markdown or CSV: assets, threats, vulnerabilities, 5x5 scoring mapped to SRA Tool levels, controls, residual risk, treatment, owner and review date. Finds and updates an existing register first. A working aid, not legal advice. | Security, compliance and operations leads | Skill | Claude Code |
| [security-questionnaire](plugins/security-questionnaire) | Drafts customer security questionnaire answers (SIG, CAIQ, custom xlsx/csv/docx) from your policies, code and IaC; every answer cites file:line, unknowns and conflicts go to a human, nothing claimed without evidence; keeps an answer library. | Teams answering customer security reviews | Skill | Claude Code |

### Business and clinic operations

For the people who run the business side: procedures and regulatory files. Synthetic examples only, never patient data.

| Plugin | What it does for you | Who it's for | Type | Works with |
| --- | --- | --- | --- | --- |
| [sop-builder](plugins/sop-builder) | SOPs for any team (front desk check-in, prior auth intake, month-end close, onboarding, access requests, release day) in your existing SOP format, with an index that flags overdue reviews | Any team that writes procedures | Skill | Claude Code |
| [price-transparency](plugins/price-transparency) | Validate hospital price transparency files (CMS template v3.0.0, JSON and CSV tall/wide) and health plan Transparency in Coverage files: required fields, valid values, attestation, version, CMS conditional rules and summary counts; streams large files | Hospitals, health plans and the people who build their files | MCP server + Skill | Claude Code |

Needs: price-transparency needs [Node.js](https://nodejs.org/) 18 or later.

### Development workflow

| Plugin | What it does for you | Who it's for | Type | Works with |
| --- | --- | --- | --- | --- |
| [worktree-subagents](plugins/worktree-subagents) | Sends the work in each git worktree (a second working copy of a repository) to its own background helper, so your main chat stays free. Refuses draft pull requests. Can push and tidy up a worktree when its session ends (off until you turn it on). | Developers who run several tasks at once | Mod + Agent | Claude Code only |
| [issue-linked-pr](plugins/issue-linked-pr) | Makes sure every pull request links an issue. A skill finds the right issue (or opens one) and fills in `Closes #N` or `Refs #N`. In repositories you opt in, a check refuses to open a pull request without that link. | Teams with an "every PR links an issue" rule | Skill + Mod | Claude Code; the skill also works in [skill tools](#skills) |
| [ci-quota-aware](plugins/ci-quota-aware) | When hosted CI (such as GitHub Actions) refuses to run because of billing or quota, Claude stops waiting on it. It runs the same CI steps on your machine and reports exactly what passed. | Developers on repositories with CI | Skill | Claude Code; [skill tools](#skills) |
| [adr-keeper](plugins/adr-keeper) | Writes and maintains architecture decision records (ADRs) the way your repository already does (MADR, adr-tools, log4brains; MADR 4 if there are none yet): the next free number, the index, status changes that update both records, spike outcomes and links from the pull request and issue. | Teams that record design decisions | Skill | Claude Code |
| [release-notes](plugins/release-notes) | Release notes and changelog since the last tag, grouped by Conventional Commits or labels; breaking changes with migration steps and security fixes first; customer-facing and internal versions; Keep a Changelog 1.1.0; semver bump suggestion; draft GitHub release, never published without asking. | Developers and release managers | Skill | Claude Code |
| [dependency-sweep](plugins/dependency-sweep) | Batch dependency upgrades (npm, pnpm, yarn, pip, uv, poetry, composer, go, cargo): group patch and minor together and each major alone, read changelogs, run codemods, verify locally, one PR per group with evidence; replaces stuck Dependabot PRs. | Developers maintaining repositories | Skill | Claude Code |
| [work-loop](plugins/work-loop) | Background work queue: state file, brief and session cron that reconciles, resumes stalled builders, keeps K active and asks you for decisions; a band shows progress | Developers running long batches of work with Claude | Mod + Skill | Claude Code only |
| [quiet-merge](plugins/quiet-merge) | Opt-in per repo: arms GitHub auto-merge on your PRs once they are quiet, threads resolved, required checks passing and no hold label; never merges directly unless you turn on mergeWhenReady | Developers who want quiet pull requests to merge on their own | Mod | Claude Code only |

Needs: issue-linked-pr, worktree-subagents and adr-keeper (to link the record from the pull request and issue) use the [GitHub CLI](https://cli.github.com/) (`gh`). worktree-subagents' session-end step needs Node.js. ci-quota-aware needs Docker only for CI jobs that start services such as a database.

#### What you see

<details>
<summary><strong>worktree-subagents</strong>: a draft pull request refused</summary>

```text
No draft PRs. Open a PR only when the work is ready: committed, verified locally, the
linked issue in the body if the repository asks for one, its PR template filled. Then
create it without --draft so it is ready for review. Not ready yet? Push the branch and
leave the PR for later.
```

</details>

<details>
<summary><strong>issue-linked-pr</strong>: a pull request without an issue link refused</summary>

```text
issue-linked-pr: gh pr create was refused: its body links no issue. Every pull request
in this repo links a GitHub issue. Find the issue this work belongs to (gh issue list
--search "<words>" --state open, epics and tracking issues included); if none fits, open
one from the repo's issue templates first. Then put the link on its own line in the PR
body: "Closes #N" (or Fixes / Resolves) when this PR finishes the issue, "Refs #N" (or
Part of #N) when it is one step of it. Never link an unrelated issue just to pass. The
link-issue skill walks through this.
```

</details>

<details>
<summary><strong>ci-quota-aware</strong>: the verification report</summary>

```text
| Job              | Ran locally                                   | Result          | Notes                                          |
| ---------------- | --------------------------------------------- | --------------- | ---------------------------------------------- |
| `test (node 20)` | `npm ci && npm test`                          | pass, 412 tests | Node 20.11 local vs 20.x in CI                 |
| `lint`           | `npm run lint`                                | pass            |                                                |
| `integration`    | `docker run postgres:16`, `npm run test:int`  | pass            |                                                |
| `codeql`         | not reproduced                                | n/a             | no local equivalent; scanner quota refused in CI |
```

</details>

### Interface and productivity

| Plugin | What it does for you | Who it's for | Type | Works with |
| --- | --- | --- | --- | --- |
| [open-choices](plugins/open-choices) | Collects the questions Claude leaves open in a Decisions pane beside the chat, so none get lost. Pick an option with one key, or answer in your own words and it ticks the decision off. | Anyone who works with Claude Code | Mod | Claude Code only |
| [status-band](plugins/status-band) | Shows a small band above the prompt with your background helpers (running, done, failed) and the current repository's open pull requests with their check status. | Developers | Mod | Claude Code only |

Needs: status-band's pull request row needs the GitHub CLI (`gh`), signed in. Without it, that row is simply hidden.

#### What you see

**open-choices**: the Decisions pane in the terminal, with nothing open and one settled decision.

![The open-choices Decisions pane in Claude Code: a Decisions tab beside Diff and Memory, the header "75 SEVENTY-FIVE AI DECISIONS, nothing open", and one entry under Decided marked "picked in the pane"](media/open-choices-decisions-pane.png)

**status-band**: the band above the prompt.

```text
agents 2 running: build docs, fix tests · 3 done · 1 failed
PRs #12 ✓  #15 ✗  #18 ●
```

`✓` all checks passed, `✗` a check failed, `●` checks still running.

## Use with other AI tools

Only some parts of these plugins work outside Claude Code. This section lists only what is genuinely compatible.

| Part | Works outside Claude Code? |
| --- | --- |
| **Mods** (open-choices, phi-guard, secret-safe, destructive-guard, status-band, the band in work-loop, quiet-merge, and the checks in issue-linked-pr and worktree-subagents) | **No.** They use Claude Code's own interface and hooks. |
| **MCP servers** (fhir-toolkit, terminology) | **Yes**, in any app that supports local MCP servers. Instructions below. |
| **Skills** (`SKILL.md` files) | **Yes**, in tools that support the Agent Skills format. Instructions below. |
| **Agent** (hipaa-change-review) | **Partly.** Its instructions are plain Markdown you can use as a prompt. |
| **Agent** (worktree-worker, in worktree-subagents) | **No.** It relies on Claude Code's background subagents and the worktree-subagents mod. |

### MCP servers (fhir-toolkit and terminology)

Both servers are plain JavaScript with no dependencies. You need [Node.js](https://nodejs.org/) 18 or later and a copy of this repository:

```
git clone https://github.com/Seventy-Five-AI/seventy-five-ai-plugins.git
```

In the examples, replace `/path/to/seventy-five-ai-plugins` with the full path to that folder. On Windows, forward slashes work (`C:/Users/you/seventy-five-ai-plugins/...`), or write each backslash twice inside JSON.

**Settings** are passed as environment variables. All are optional.

| Server | Variable | What it is |
| --- | --- | --- |
| fhir | `FHIR_BASE_URL` | The FHIR R4 server to search. Default `https://hapi.fhir.org/baseR4` (a public test server; never send real data to it). |
| fhir | `FHIR_TOKEN` | A bearer token for that server, if it needs one. |
| terminology | `TERMINOLOGY_FHIR_URL` | Your own licensed FHIR terminology server, for SNOMED CT or CPT. |
| terminology | `TERMINOLOGY_LICENSED_SYSTEMS` | `snomed`, `cpt` or both. Listing one confirms you hold its license. |
| terminology | `TERMINOLOGY_FHIR_TOKEN` | A bearer token for that server. |

Leave out the ones you do not need. Do not put tokens in a config file you share or commit.

<details>
<summary><strong>Claude Desktop</strong></summary>

In Claude Desktop, open **Settings** from the Claude menu, then **Developer**, then **Edit Config**. That opens `claude_desktop_config.json`:

- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Windows: `%APPDATA%\Claude\claude_desktop_config.json`
- Linux: `~/.config/Claude/claude_desktop_config.json`

Add the servers under `mcpServers`, save, then quit and restart Claude Desktop:

```json
{
  "mcpServers": {
    "fhir": {
      "command": "node",
      "args": ["/path/to/seventy-five-ai-plugins/plugins/fhir-toolkit/server/index.mjs"],
      "env": { "FHIR_BASE_URL": "https://hapi.fhir.org/baseR4" }
    },
    "terminology": {
      "command": "node",
      "args": ["/path/to/seventy-five-ai-plugins/plugins/terminology/server/index.mjs"]
    }
  }
}
```

Source: [Connect to local MCP servers](https://modelcontextprotocol.io/docs/develop/connect-local-servers).

</details>

<details>
<summary><strong>Cursor</strong></summary>

Create `.cursor/mcp.json` in your project (for that project only) or `~/.cursor/mcp.json` in your home folder (for every project):

```json
{
  "mcpServers": {
    "fhir": {
      "command": "node",
      "args": ["/path/to/seventy-five-ai-plugins/plugins/fhir-toolkit/server/index.mjs"],
      "env": { "FHIR_BASE_URL": "https://hapi.fhir.org/baseR4" }
    },
    "terminology": {
      "command": "node",
      "args": ["/path/to/seventy-five-ai-plugins/plugins/terminology/server/index.mjs"]
    }
  }
}
```

To pass a token without writing it in the file, use `"FHIR_TOKEN": "${env:FHIR_TOKEN}"` and set `FHIR_TOKEN` in your environment.

Source: [Cursor MCP docs](https://cursor.com/docs/context/mcp).

</details>

<details>
<summary><strong>VS Code (GitHub Copilot agent mode)</strong></summary>

Create `.mcp.json` at the root of your workspace. To use the servers in every workspace, put the same content in your personal Copilot file, `~/.copilot/mcp-config.json`:

```json
{
  "mcpServers": {
    "fhir": {
      "type": "stdio",
      "command": "node",
      "args": ["/path/to/seventy-five-ai-plugins/plugins/fhir-toolkit/server/index.mjs"],
      "env": { "FHIR_BASE_URL": "https://hapi.fhir.org/baseR4" }
    },
    "terminology": {
      "type": "stdio",
      "command": "node",
      "args": ["/path/to/seventy-five-ai-plugins/plugins/terminology/server/index.mjs"]
    }
  }
}
```

To pass a token without writing it in the file, use `"FHIR_TOKEN": "${FHIR_TOKEN}"` and set `FHIR_TOKEN` in your environment.

Source: [VS Code MCP configuration reference](https://code.visualstudio.com/docs/agents/reference/mcp-configuration).

</details>

<details>
<summary><strong>OpenAI Codex CLI</strong></summary>

Add each server with one command:

```
codex mcp add fhir --env FHIR_BASE_URL=https://hapi.fhir.org/baseR4 -- node /path/to/seventy-five-ai-plugins/plugins/fhir-toolkit/server/index.mjs
codex mcp add terminology -- node /path/to/seventy-five-ai-plugins/plugins/terminology/server/index.mjs
```

Or edit `~/.codex/config.toml` (or `.codex/config.toml` in a trusted project) by hand:

```toml
[mcp_servers.fhir]
command = "node"
args = ["/path/to/seventy-five-ai-plugins/plugins/fhir-toolkit/server/index.mjs"]

[mcp_servers.fhir.env]
FHIR_BASE_URL = "https://hapi.fhir.org/baseR4"

[mcp_servers.terminology]
command = "node"
args = ["/path/to/seventy-five-ai-plugins/plugins/terminology/server/index.mjs"]
```

Source: [Codex MCP docs](https://developers.openai.com/codex/mcp).

</details>

The same safety rules apply in every app. The fhir server refuses to send records to a public test server unless they are tagged as test data, and it has no tool that writes to a server. Terminology searches go to the US National Library of Medicine's public APIs, so never put patient details in a search.

### Skills

A skill is a folder holding a `SKILL.md` file, sometimes with extra files beside it. Tools that support the Agent Skills format read the same files. To use one, copy the **whole skill folder** (not just `SKILL.md`) from `plugins/<plugin>/skills/<skill>/` into the tool's skills folder:

| Tool | Project folder (shared with your team) | Personal folder (all your projects) |
| --- | --- | --- |
| OpenAI Codex | `.agents/skills/` | `~/.agents/skills/` |
| GitHub Copilot in VS Code | `.github/skills/` | `~/.copilot/skills/` |
| Cursor | `.cursor/skills/` or `.agents/skills/` | `~/.cursor/skills/` or `~/.agents/skills/` |

For example, `plugins/ops-runbooks/skills/incident-writeup/` becomes `.agents/skills/incident-writeup/` for Codex. Restart the tool if a new skill does not show up.

The skills in this repository:

| Plugin | Skill folders | Notes |
| --- | --- | --- |
| ops-runbooks | `incident-writeup`, `change-request`, `downtime-playbook`, `vendor-baa-checklist` | Stand alone. |
| onc-cert-tracker | `onc-cert-tracker` | Its `references/` folder must come along. |
| ci-quota-aware | `verify-ci-locally` | Needs a tool that can run shell commands. |
| issue-linked-pr | `link-issue` | Uses the GitHub CLI (`gh`). The enforcing check is a Claude Code mod and does not come along. |
| fhir-toolkit | `fhir-toolkit` | Set up the [fhir MCP server](#mcp-servers-fhir-toolkit-and-terminology) too; the skill drives its tools. |
| terminology | `terminology` | Set up the [terminology MCP server](#mcp-servers-fhir-toolkit-and-terminology) too; the skill drives its tools. |

The skills were written for Claude and mention it by name. Other tools can follow them, but we test them in Claude Code.

Sources: [Codex skills](https://developers.openai.com/codex/skills), [VS Code Agent Skills reference](https://code.visualstudio.com/docs/agents/reference/agent-skills-reference), [Cursor skills](https://cursor.com/docs/context/skills).

### Agents as prompts

[`plugins/hipaa-change-review/agents/hipaa-change-review.md`](plugins/hipaa-change-review/agents/hipaa-change-review.md) is plain Markdown. In another AI tool, paste the text below its `---` header into the chat along with your change, or save it as a reusable prompt. Outside Claude Code nothing enforces its read-only tool list, so check what the tool is allowed to do.

## Contributing

To add a plugin:

1. Put it in its own folder, `plugins/<name>/`, with `.claude-plugin/plugin.json` whose `name` matches the folder.
2. Add an entry to `.claude-plugin/marketplace.json` with `"source": "./plugins/<name>"`.
3. Add it to the right table in this README, with its type and what it works with.
4. Run `claude plugin validate plugins/<name>` (and `claude plugin test plugins/<name>` for a mod with tests).

A plugin can hold any of `skills/`, `agents/`, `commands/`, `hooks/` (including mod modules) and an `.mcp.json` for MCP servers.

**Screenshots:** put images in `media/`, named `<plugin>-<what>.png` (for example `status-band-band.png`). Link them with a relative path (`media/...` from this README, `../../media/...` from a plugin's README), with alt text and a one-line caption. Use synthetic data only.

Never put real patient data, credentials or tokens in an issue, a pull request, a screenshot or a test fixture.

## License

MIT. See [LICENSE](LICENSE).
