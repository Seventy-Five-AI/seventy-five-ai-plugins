# Review file template

Copy into `<name>.review.md` and fill in.

```markdown
# Security questionnaire review: <questionnaire file name>

> Drafted by the security-questionnaire skill on YYYY-MM-DD from the evidence cited below.
> This is a working draft, not an audit, an attestation or legal advice. A person who owns
> these answers must review them before anything is sent.

Evidence searched: <folders and repos>. Answer library: <path> (<n> entries reused).

## Summary

| Status | Count |
| --- | --- |
| Yes | n |
| Partial | n |
| No | n |
| N/A | n |
| NEEDS HUMAN | n |

Answered questions resting on policy alone for at least one part (no implementation or record seen): n. Listed in the detail.

## Needs a human

### Security
- `<question_ref>` <question ID>: <why: no evidence / conflict / attachment requested / commitment>. <what was found, if anything>.

### Engineering
### Legal and contracts
### People (HR)

## Conflicts

- `<question_ref>` <question ID>: `<path:line>` says <x>; `<path:line>` shows <y>.

## Detail

### <question ID> (`<question_ref>`, answer in `<answer_cell>`, explanation in `<comment_cell>`)

- **Status:** <status> (<evidence kind>)
- **Customer answer:** <text or empty>
- **Evidence:** `<path:line>`: <what it shows>
- **Reviewer note:** <wording choices, gaps, dates>
```
