# adr-keeper

A skill that writes and maintains architecture decision records (ADRs) the way your repo
already does them.

- **Follows the repo first.** Finds the ADR folder (`.adr-dir`, `.log4brains.yml`,
  `docs/decisions`, `doc/adr`, `docs/adr`, `doc/architecture/decisions` and similar) and reads
  the newest records to copy their layout, file naming, status wording and index. Recognises
  MADR 2, 3 and 4, adr-tools (Nygard) and log4brains records.
- **Falls back to MADR 4.** With no ADRs yet, it uses MADR 4.0.0 in `docs/decisions` with a
  `README.md` index.
- **Numbers safely.** Next number after every existing record, and after numbers already
  claimed by open pull requests. Never reuses a number.
- **Keeps the index.** Adds the new record and updates the status of any record it changes.
- **Moves status.** Proposed, accepted, rejected, deprecated, superseded by N. A supersede
  updates both records and the index in one change, and never rewrites the old decision.
- **Records spikes.** Turns a spike's question, measured results and outcome into an ADR
  (accepted, rejected, or proposed with the open questions).
- **Links it up.** Adds the ADR to the PR description (keeping the existing issue-link lines)
  and comments on the issue, or gives you the text to paste.

## Install

```
/plugin install adr-keeper@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install adr-keeper --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

## Ask Claude things like

- "Write an ADR for moving the job queue from Redis to Postgres."
- "ADR 1 is replaced by what we decided today. Supersede it."
- "The ADR for the event bus was accepted in review; update it."
- "Deprecate ADR 4, we dropped the mobile app."
- "Write up the outcome of the caching spike as an ADR and link it from issue 42."
- "Our ADR index is out of date; fix it."

## Config

None. Rules in the repo's `CONTRIBUTING.md`, `AGENTS.md` or `CLAUDE.md`, and the format of
its existing records, take precedence over the skill.

## Limits

- **It writes what you decided.** It does not make the decision, and it never invents
  decision-makers, options or results.
- **Markdown ADRs only.** AsciiDoc, wiki or tool-hosted decision logs are not handled.
- **Generated indexes.** If the index is generated (adr-tools, log4brains) and the tool is not
  installed, it edits the file by hand in the same shape and tells you.
- **Posting needs `gh`.** Linking from the PR and issue uses the GitHub CLI; on other hosts,
  or without `gh`, it gives you the text.

## Written against

- MADR 4.0.0 (2024-09-17), with MADR 3.0.0 and 2.1.2 recognised: <https://adr.github.io/madr/>,
  <https://github.com/adr/madr>
- adr-tools (master): <https://github.com/npryce/adr-tools>
- log4brains (master): <https://github.com/thomvaill/log4brains>
- Background on ADRs: <https://adr.github.io/>
