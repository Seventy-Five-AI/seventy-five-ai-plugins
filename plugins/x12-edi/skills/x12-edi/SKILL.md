---
name: x12-edi
description: Use when working with X12 EDI healthcare files - reading or debugging an 837P/837I claim, 835 remittance, 270/271 eligibility, 276/277 claim status or 278 prior authorization; finding which loop a segment belongs to; explaining a transaction to someone; or checking why a trading partner rejected an envelope (for example "what does this 835 say", "parse this 837 into loops", "why is my SE count wrong", "check the control numbers in this file"). Drives the x12-edi MCP tools and keeps real patient data out of the work.
---

# X12 EDI

The `x12` MCP server in this plugin has three tools. Use them instead of counting segments or
splitting on `*` and `~` by hand: delimiters vary per file and are read from the ISA.

| Tool | Use it to |
| --- | --- |
| `x12_parse` | Get envelopes (ISA/GS/ST), the delimiters, and each transaction's loop tree. `loops: false` for envelopes only on a big file. |
| `x12_explain` | Walk a transaction loop by loop in plain words. `transaction` picks one by ST02 or position. |
| `x12_check` | Envelope integrity: control numbers (ISA13/IEA02, GS06/GE02, ST02/SE02), counts (IEA01, GE01, SE01), ISA length and fields, GS01 vs ST01, ST03 vs GS08, HL numbering. |

Pass `path` instead of `text` for a file on disk: the content then stays out of the conversation.

## Rules

1. **Real files carry PHI.** 837, 835, 270/271, 276/277 and 278 files hold names, member IDs,
   birth dates and diagnoses. If the user pastes or points at a file with ISA15 = `P`
   (production) or data that looks real, say so and suggest working on a de-identified copy or
   the synthetic samples in this plugin's `samples/` folder. Never copy patient details from a
   real file into an issue, PR, commit, message or web request. Quote segments by position
   (segment number, loop, element) rather than by content.
2. **Say what was not checked.** `x12_check` covers the envelope and HL structure (roughly SNIP
   level 1 plus counts). It does not check required segments, element lengths, code values,
   situational rules or balancing (for example that an 835's claim payments add up to BPR02).
   Say so when you report a file as clean.
3. **Loops come from rules, not from the file.** Loop IDs are inferred from segment order and
   qualifiers. If a segment lands in a loop that looks wrong, the file is probably out of order
   or uses a qualifier the tool does not know: report it, do not "fix" the loop by guessing.
4. **No implementation guide text.** X12 implementation guides (TR3s) are copyrighted. Explain
   in your own words and point the user to the guide or their trading partner's companion guide
   for exact rules. Do not reproduce guide pages from memory.

## Working pattern

- **Rejected file:** `x12_check` first. Fix errors in order of segment number; a missing SE
  usually explains the GE and IEA errors after it. Recount SE01 as every segment from ST to SE
  inclusive.
- **What does this file say:** `x12_explain` (one transaction at a time for big files), then
  answer the question in a sentence or two; do not paste the whole walk back unless asked.
- **Building a test file:** start from the matching file in `samples/`, change values, and keep
  them visibly fake (`HTEST` names, state `ZZ`, phone `555-01xx`, NPIs starting with 9). Run
  `x12_check` and fix the counts before handing it over.
- **Loop questions** ("where does the rendering provider go in an 837P"): `x12_parse` a sample,
  find the loop, and show the user that path.
