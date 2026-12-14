## What and why

<!-- What this changes and why. One plugin or one concern per pull request. -->

Closes #

## Plugins touched

<!-- Name, old version -> new version. Docs-only changes need no bump. -->

- 

## How I checked it

<!-- Delete the lines that don't apply, and say what you ran and saw. -->

- [ ] `claude plugin validate .` passes
- [ ] `node --test plugins/<name>/server/*.test.mjs` passes (MCP servers and scripts)
- [ ] `claude plugin test plugins/<name>` passes (mods)
- [ ] Tried it in Claude Code from my clone; the README's example prompts still work

## Checklist

- [ ] The plugin's `version` in `plugin.json` is bumped for any user-visible change
- [ ] `CHANGELOG.md` has a line under `## [Unreleased]`
- [ ] The plugin README and the root README table say what the plugin now does
- [ ] A new plugin has a `marketplace.json` entry, a README row and an updated plugin count
- [ ] No real patient data, credentials, tokens, personal details, local paths or internal hostnames anywhere in this change, including tests, samples and screenshots
