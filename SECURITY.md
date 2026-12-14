# Security policy

Several plugins here exist to keep data safe (phi-guard, secret-safe, destructive-guard), and others handle health data formats. We take reports about them seriously and thank everyone who reports responsibly.

## Supported versions

The marketplace installs each plugin from the `main` branch, so the supported version of a plugin is the one in its `plugins/<name>/.claude-plugin/plugin.json` on `main`. Security fixes land there, with a version bump, and reach you when you update the plugin or the marketplace.

| Version | Supported |
| --- | --- |
| The latest version of each plugin on `main` | Yes |
| Any earlier version | No. Update with `claude plugin update <name>@seventy-five-ai` |

## Reporting a vulnerability

**Please don't report security problems in a public issue, pull request or discussion.**

Report them privately through GitHub:

1. Open the repository's [Security tab](https://github.com/Seventy-Five-AI/seventy-five-ai-plugins/security).
2. Choose **Report a vulnerability** ([direct link](https://github.com/Seventy-Five-AI/seventy-five-ai-plugins/security/advisories/new)).
3. Describe the problem, the plugin and version, how to reproduce it, and what an attacker could do with it.

If you can't use GitHub, email [support@seventyfiveai.com](mailto:support@seventyfiveai.com?subject=Security%20report) with the subject "Security report".

Never include real patient data, live credentials or customer data in a report. Use synthetic values; we can reproduce from a description.

## What happens next

- We confirm we received the report and keep you updated in the advisory.
- We reproduce it, work out the impact and agree a fix with you.
- We fix it on `main`, bump the plugin's version, note the fix in [CHANGELOG.md](CHANGELOG.md) and publish a GitHub security advisory. We credit you there unless you would rather stay anonymous.

Please give us a reasonable time to fix a problem before you disclose it publicly.

## What counts

In scope, for example:

- A way to get past phi-guard, secret-safe or destructive-guard that a person or a prompt could use on purpose (not just a pattern the guard has never covered; see below).
- A hook or mod that can be made to run commands, read files or send data it shouldn't.
- An MCP server that can be made to read local files outside what it was given, reach hosts other than the one configured, or leak a configured token.
- A skill or agent whose instructions lead Claude to expose secrets or patient data.

Out of scope:

- A guard that misses a format it never claimed to cover, or blocks something harmless. These are welcome as public [bug reports](https://github.com/Seventy-Five-AI/seventy-five-ai-plugins/issues/new?template=bug_report.yml), with synthetic examples.
- Problems in Claude Code itself. Report those to Anthropic.
- Problems in a third-party service a plugin talks to, such as a public FHIR test server.

The guards are a safety net, not a guarantee. The Limits section of each guard's README lists what it does not catch.
