# Contributing

Thanks for helping. Bug fixes, clearer docs, new rules for the guards and new plugins are all welcome.

By taking part you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md). Found a security problem? Don't open an issue or a pull request; follow [SECURITY.md](SECURITY.md) instead.

## Contents

- [House rules](#house-rules)
- [Before you start](#before-you-start)
- [Plugin layout](#plugin-layout)
- [Adding a plugin](#adding-a-plugin)
- [MCP servers: no dependencies](#mcp-servers-no-dependencies)
- [Validate and test](#validate-and-test)
- [Versions and the changelog](#versions-and-the-changelog)
- [Commits and pull requests](#commits-and-pull-requests)
- [Screenshots](#screenshots)

## House rules

These apply to every issue, pull request, commit, test fixture, sample file and screenshot. A change that breaks them is closed or reworked, however good the rest of it is.

1. **No real patient data.** No protected health information (PHI) of any kind: names, dates of birth, record numbers, SSNs, Medicare IDs, addresses, visit notes, claims or messages taken from a real system. Use clearly synthetic data, and mark it as synthetic where the format allows (for example the `HTEST` tag in FHIR, or a `SYNTHETIC TEST DATA` line).
2. **No secrets.** No API keys, tokens, passwords, private keys, connection strings or `.env` contents, real or "expired".
3. **No personal or internal details.** No personal email addresses, local paths (`C:\Users\...`, `/home/...`), account ids, internal hostnames or customer names. Use `example.com`, `example.org` and the documentation IP ranges (`192.0.2.0/24` and friends).
4. **No licensed content.** Don't paste licensed code sets, criteria text or questionnaire wording (for example CPT descriptors, SNOMED CT releases, AICPA criteria text, SIG questions). Link to the source and name what the user needs to license.
5. **No advice dressed up as certainty.** Healthcare, compliance and security plugins are working aids. Say what a check covers and what it does not, and don't claim a result certifies anything.

## Before you start

- **For a bug,** check the [open issues](https://github.com/Seventy-Five-AI/seventy-five-ai-plugins/issues) first, then [file a bug report](https://github.com/Seventy-Five-AI/seventy-five-ai-plugins/issues/new?template=bug_report.yml) if it is new.
- **For a new plugin or a big change,** open a [plugin request](https://github.com/Seventy-Five-AI/seventy-five-ai-plugins/issues/new?template=plugin_request.yml) before writing much code, so we can agree on scope.
- You need [Claude Code](https://code.claude.com/docs) for `claude plugin validate` and `claude plugin test`, and [Node.js](https://nodejs.org/) 18 or later for the MCP servers and their tests.

## Plugin layout

Every plugin lives in its own folder under `plugins/`. The folder name, the `name` in `plugin.json` and the marketplace entry all match.

```text
plugins/<name>/
├── .claude-plugin/
│   └── plugin.json        name, version, description, license, optional userConfig
├── README.md              what it does, settings, limits, example output
├── skills/<skill>/        SKILL.md, plus any references/, scripts/ or examples/ it reads
├── agents/<agent>.md      agent definitions (front matter, then instructions)
├── commands/<command>.md  slash commands
├── hooks/                 hooks.json and, for a mod, register.tsx and register.test.tsx
├── types/index.d.ts       mod API types, for mods written in TypeScript
├── .mcp.json              MCP servers, started with ${CLAUDE_PLUGIN_ROOT}
└── server/                an MCP server's code and its *.test.mjs
```

A plugin holds only the parts it needs. [phi-guard](plugins/phi-guard) is a mod, [fhir-toolkit](plugins/fhir-toolkit) is an MCP server with a skill, and [smart-on-fhir](plugins/smart-on-fhir) is a skill with an agent. Copy the closest one when you start.

The plugin's `README.md` is its manual: what it does, who it is for, its settings, what it reads and where it connects, its limits, and an example of its output with synthetic data.

## Adding a plugin

1. Create `plugins/<name>/` with `.claude-plugin/plugin.json`. Start at `"version": "0.1.0"` and set `"license": "MIT"`.
2. Add an entry to [`.claude-plugin/marketplace.json`](.claude-plugin/marketplace.json):

   ```json
   {
     "name": "<name>",
     "source": "./plugins/<name>",
     "description": "One sentence on what it does for the user"
   }
   ```

3. Add a row to the right table in the [README](README.md#plugins), with its type and what it works with, and a "Needs" note if it needs anything installed. Update the plugin count badge at the top of the README.
4. Add a line under `## [Unreleased]` in [CHANGELOG.md](CHANGELOG.md).
5. [Validate and test](#validate-and-test).

## MCP servers: no dependencies

MCP servers in this repository are plain JavaScript (`.mjs`) that run on Node.js 18 or later with **no dependencies**: no `package.json`, no `node_modules`, no MCP SDK. They speak JSON-RPC 2.0 over stdio themselves (see [fhir-toolkit's server](plugins/fhir-toolkit/server/index.mjs)). That way installing a plugin never runs `npm install`, there is no supply chain to audit, and the servers also work in other MCP apps from a plain clone.

So:

- Use only Node.js built-ins (`node:fs`, `node:readline`, `fetch`, `node:test` and so on).
- Keep the protocol code in `index.mjs` and the logic in a separate module that tests can import without starting the server.
- Pass the `fetch` function in (for example a `fetchImpl` option) so tests run offline with a fake.
- Read settings from environment variables set in `.mcp.json` (from `userConfig`), and never log their values.
- Don't write to a remote server unless that is the plugin's stated job, and refuse to send anything that looks like real data to a public test server.

A skill's example code may use a well-known package when the example is about that package (cds-hooks' token check uses `jose`); say so in the plugin README.

## Validate and test

Run these from the repository root before you open a pull request. CI runs the same.

```sh
# The marketplace and every plugin in it
claude plugin validate .

# An MCP server's or script's tests (Node.js built-in test runner)
node --test plugins/<name>/server/*.test.mjs

# A mod's tests (*.test.ts and *.test.tsx under the plugin)
claude plugin test plugins/<name>
```

Then try the plugin for real in Claude Code, from your clone:

```text
/plugin marketplace add ./
/plugin install <name>@seventy-five-ai
```

- **Mods:** test the decision itself (allow, ask, deny) and the message Claude reads, including what must pass untouched. Guards should rarely get in the way: add a test for each false positive you fix.
- **Skills and agents:** run each example prompt from the plugin README in a fresh session on a synthetic repository, and check that it triggers the skill or agent and that the output matches the README.
- **MCP servers:** tests run offline. A test that needs the network must be opt-in (terminology uses `LIVE=1`).

## Versions and the changelog

Each plugin has its own [Semantic Versioning](https://semver.org/) version in its `plugin.json`. Claude Code uses it to decide when to update, so bump it in any pull request that changes what a user gets:

- **Patch** (`0.1.0` to `0.1.1`): a fix, a tighter rule, better wording.
- **Minor** (`0.1.1` to `0.2.0`): new behaviour, a new setting, or a change in what a guard does by default (for example ask to refuse).
- **Major:** after `1.0.0`, a change that breaks existing settings or output.

Docs-only changes don't need a bump. Record every user-visible change in [CHANGELOG.md](CHANGELOG.md) under `## [Unreleased]`, naming the plugin and its new version.

## Commits and pull requests

**Commit messages** start with the plugin name, then say what changed in plain words. Mention a version bump in the body or in brackets:

```text
phi-guard: check the local file an upload command sends

Only the command text was checked, so curl --data-binary @file with PHI in
the file went through. The hook now reads the first 256 KB of each named
file and applies the same checks. Version 0.1.1.
```

Use `Add <name>: <what it does>` for a new plugin, and `marketplace:` or `docs:` for changes that are not about one plugin. Keep a commit to one plugin where you can. The body says why, and how you checked it.

**Pull requests:**

- Fill in the [pull request template](.github/PULL_REQUEST_TEMPLATE.md), and link the issue (`Closes #N`) if there is one.
- Open the pull request when the work is ready for review, not as a draft.
- Keep it to one plugin or one concern.
- Expect review on wording as well as code: the README and the messages Claude reads are part of the product.

## Screenshots

Put images in `media/`, named `<plugin>-<what>.png` (for example `status-band-band.png`). Link them with a relative path (`media/...` from the root README, `../../media/...` from a plugin's README), with alt text and a one-line caption.

Before you add one, look at every pixel. Synthetic data only, and nothing from the [house rules](#house-rules): no names, emails, local paths, account ids, internal URLs, or other people's windows and notifications. Crop to the part that matters.

## License

By contributing, you agree that your contributions are licensed under the repository's [MIT license](LICENSE).
