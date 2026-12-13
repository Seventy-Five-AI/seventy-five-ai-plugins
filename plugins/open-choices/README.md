# open-choices

A Claude Code mod that keeps the questions and decisions Claude leaves open in a **Decisions pane** beside the chat, and keeps them there until they are settled. Pick an option or type your own answer to draft it, then send the drafts together; or just answer in your own message and the mod settles the decision for you.

![The open-choices Decisions pane in Claude Code: a Decisions tab beside Diff and Memory, the header "75 SEVENTY-FIVE AI DECISIONS, nothing open", and one entry under Decided marked "picked in the pane"](../../media/open-choices-decisions-pane.png)

*The Decisions pane in the terminal, with nothing open and one decision settled in the pane.*

## The pane

The pane opens beside the transcript the first time a reply leaves a decision open (docked in the terminal's fullscreen layout, above the prompt otherwise; on the desktop app it can be minimized to a widget). `/decisions` opens it at any time.

```
75 SEVENTY-FIVE AI DECISIONS · 3 open · 1 drafted

╭──────────────────────────────────────────────╮
│ a Which cache should we use?                 │
│ 1: Redis   2: Postgres ★   3: In memory      │
│ [ Or type your own answer          ] draft   │
│ ★ recommended   -: Drop                      │
╰──────────────────────────────────────────────╯
b: Which region should it deploy to? ✓ eu-west-1
c: Keep the old endpoint during the migration?

▸ Decided (2)

[ Send answer ]                         (0)
1-9 draft · a-c switch · 0 send · - drop · z decided
```

- **Header**: the mark, the wordmark and `DECISIONS`, with how many are open and how many drafted.
- **The card in focus** (outlined in the accent color) shows its question, its options as numbered chips with the recommended one starred, a field for your own answer, and Drop. Press a number (or click) to draft that option; the drafted answer is shown in your theme's success color with a check, and the focus moves to the next undrafted card.
- **Other cards** are one line each, with their letter hotkey and their draft, if any. Press the letter to bring one into focus.
- **Send** appears once something is drafted and sends only the drafted decisions to the chat, as your own message: the answer alone when it is the only open decision, otherwise each question with its answer. Undrafted decisions stay open.
- **Decided** is folded and muted: each settled decision with its answer and how it was settled (picked in the pane, typed in the pane, answered in chat, resolved by Claude, dropped by Claude, dropped by you). `z` unfolds it, `x` clears it.

Keys work while the pane has the keyboard (`ctrl+x tab`, or a click): `1`-`9` draft, `a`-`i` switch card, `0` send, `-` drop, `z` Decided, `x` clear Decided.

While there are open decisions and the pane is not on screen (you closed it, or the terminal is too narrow for a pane opened unasked), one line above the prompt says how many are open, with a button (`o`) that opens the pane. Nothing else is drawn above the prompt.

## How decisions persist and settle

- Decisions accumulate across replies and stay listed until settled. A question repeated in a later reply updates its card instead of adding one (matched on its words, ignoring case and punctuation): the newest wording and options win, and a draft is kept while it is still an option or was your own text.
- A decision that has been settled is not reopened by a later reply, such as the main loop's reply to a background agent's notification. Subagents' own replies are never read.
- When you answer in your own message instead of clicking, the mod settles the decisions that message plainly answers, marked "answered in chat": an option's words (exact, ignoring case and punctuation, or every significant word of a longer option), "option 2" or "#2", a bare digit or the option alone when it is the only open decision, or "your recommendation". A match must be unambiguous: exactly one option of that decision, and either the only open decision, an option no other open decision has, or a sentence that also names the question's subject ("option 2 for the region"). Questions in your message ("would Redis be faster?"), negated options ("not Redis") and passing mentions in longer sentences with no word of choosing are ignored.
- With each message you type while decisions are open, the mod tells Claude (as context the transcript does not show) what it marked answered and what is still open, so Claude can settle the rest.
- Closing the pane by hand keeps it closed for new decisions until you open it again.
- Decisions are kept with the conversation: a resume brings them back, `/clear` starts without them.

## The block protocol

The mod adds a short rule to the system prompt asking Claude to end a reply that leaves decisions open with a fenced block whose info string is `choices`. The block is not drawn in the transcript (a dim line points at the pane instead).

```choices
{
  "questions": [
    { "q": "Which cache should we use?", "options": ["Redis", "Postgres", "In memory"], "recommended": 1 }
  ],
  "resolved": [{ "q": "Which region should it deploy to?", "answer": "eu-west-1" }],
  "dropped": ["Keep the old endpoint during the migration?"]
}
```

- `questions`: new or reworded open decisions, at most 4 per reply, each with up to 9 options read (the rule asks for 2 to 5) and an optional 0-based `recommended`.
- `resolved`: decisions the user settled in prose, or the work settled; each moves to Decided as "resolved by Claude" with its `answer`.
- `dropped`: decisions that no longer matter (strings, or objects with `q`); each moves to Decided as "dropped by Claude".
- `q` in `resolved` and `dropped` names an open decision by its words; a close match (most words shared) is accepted.
- Any of the three keys may be left out, so a block can hold only `resolved` or `dropped`. Only the last `choices` block of a reply is read, and a block that does not parse, or holds nothing usable, is ignored.
- Backward compatible with 0.2.0: a bare array of questions, or `{"questions": [...]}`, reads as before.

## Config

Set it in `/plugin` (the mod's options) or under `pluginConfigs.open-choices` in settings:

| Option | Default | What it does |
| --- | --- | --- |
| `palette` | `seventy-five` | `seventy-five`: the Seventy-Five AI look, a `75` mark and the wordmark, Neural Violet (`#8f45d6`) for the accent and Tactical Amber (`#c26f00`) for the mark and the recommended star, mid tones chosen to keep contrast on light and dark themes. `neutral`: no brand, a `◆` mark, and your Claude Code theme's own `claude` and `warning` colors. |

Text, muted text and the drafted answer always use your theme's own colors, so they follow light and dark themes. The palette lives in one constant (`PALETTES` in `hooks/register.tsx`) if you want to fork it with your own colors.

## Install

```
/plugin install open-choices --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

Answer `y` to add the marketplace, then pick a scope.

## Limits

- The pane is the terminal's dock in fullscreen and the desktop app's pane; a terminal not in fullscreen seats it inline above the prompt. A pane opened unasked waits undrawn below 144 columns (110 once you have opened it yourself); the line above the prompt then points at it.
- At most 9 decisions stay open (the oldest goes past that) and 30 in Decided.
- Matching your own words is a heuristic in English. It errs toward leaving a decision open; Claude can still settle it with `resolved`.
- A mod cannot read whether the terminal theme is light or dark, so the brand colors are single mid tones rather than per-theme values.
- A question settled once is not reopened by the same words; clear Decided to let it come back.
