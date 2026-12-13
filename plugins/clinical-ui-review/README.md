# clinical-ui-review

A read-only review agent that checks one UI change for accessibility defects (WCAG 2.2 Level AA,
Section 508) and for clinical-safety display problems, and returns ranked findings with
`file:line`, the rule each one breaks, and a fix.

It reviews a branch against its base, a commit range, staged or unstaged edits, or a PR diff
(`gh pr diff`). It first learns the codebase's own design-system components (button, dialog,
field, table, alert) and clinical formatters (dates, doses and units, drug display names), then
checks each changed hunk for:

| Category | Examples | Grounded in |
| --- | --- | --- |
| Colour-only meaning | abnormal result shown only in red, status dot with no text | WCAG 1.4.1; NIST GCR 15-996 #259 |
| Keyboard and focus | clickable `div`, no visible focus, modal with no focus return, keyboard trap, focus hidden under a sticky header | WCAG 2.1.1, 2.1.2, 2.4.3, 2.4.7, 2.4.11 |
| Names and labels | placeholder used as label, icon-only button with no name, table with no headers | WCAG 1.1.1, 1.3.1, 2.5.3, 3.3.2, 4.1.2 |
| Errors and status | red border as the only error, saves and alerts with no live region | WCAG 3.3.1, 3.3.3, 4.1.3 |
| Contrast, size, reflow, timing | low contrast, targets under 24 by 24 px, text clipped on zoom, silent session timeout | WCAG 1.4.3, 1.4.11, 1.4.4, 1.4.10, 2.5.8, 2.2.1 |
| Units | dose or vital with no unit, `10mg` run together, units switched automatically | NIST #92, #283; ISMP |
| Dose designations | trailing zero (`1.0 mg`), naked decimal (`.5 mg`), `U`, `IU`, `QD`, `QOD`, `MSO4`, `cc` | ISMP list; Joint Commission "Do Not Use" |
| Dates | `03/05/2024` on clinical data, browser-locale dates, birth date shown a day early from `new Date('YYYY-MM-DD')` | NIST #142 |
| Look-alike drug names | names on the FDA/ISMP tall-man lists shown without tall-man letters, or flattened by `toUpperCase()` / `text-transform` | FDA and ISMP tall-man lists; NIST #322 |
| Truncation and patient identity | ellipsised drug or patient names, single-identifier patient pickers | NIST #192, #219 |
| Alert fatigue | interruptive modals for non-critical info, suppressible safety alerts, one style for every severity, fast flashing | NIST #7-14; WCAG 2.3.1 |

Findings are ranked Critical (wrong drug, dose, patient or date; a keyboard or screen-reader user
blocked from a clinical task), High (Level A failures on clinical screens, missing units, truncated
names), Medium (Level AA failures, ambiguous dates, error-prone abbreviations, alert fatigue) and Low.
The report also lists what came back clean and what it could not assess.

## Install

```
/plugin install clinical-ui-review@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install clinical-ui-review --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

## Use

Ask for it, for example:

- "Run clinical-ui-review on my branch."
- "Is the medication list in PR 87 accessible and safe to read?"
- "Check my staged changes to the vitals panel for 508 and dose-display problems."

Claude can also call it on its own before opening a PR that changes a screen showing
medications, doses, results, dates, patient banners or alerts.

## Config

None. The agent only reads: its tools are Read, Grep, Glob and Bash, and it is told to run only
read-only git and `gh` commands. Project rules (`CLAUDE.md`, `AGENTS.md`, lint config) take
precedence over its defaults.

## Sources

Written against these versions. The agent paraphrases and cites them; it bundles none of their text
or lists.

- W3C, [Web Content Accessibility Guidelines (WCAG) 2.2](https://www.w3.org/TR/WCAG22/),
  W3C Recommendation of 12 December 2024 ([what's new in 2.2](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/)).
- U.S. General Services Administration, [Section508.gov: applicability and conformance](https://www.section508.gov/develop/applicability-conformance/).
  The Revised 508 Standards incorporate WCAG 2.0 Level AA by reference; WCAG 2.2 AA keeps the 2.0
  criteria (4.1.1 Parsing aside, now obsolete), so the agent checks against 2.2 AA.
- Institute for Safe Medication Practices, [List of Error-Prone Abbreviations, Symbols, and Dose Designations](https://home.ecri.org/blogs/ismp-resources/list-of-error-prone-abbreviations) (2024),
  which marks the items on The Joint Commission's "Do Not Use" list.
- FDA and ISMP, [Lists of Look-Alike Drug Names with Recommended Tall Man (Mixed Case) Letters](https://online.ecri.org/hubfs/ISMP/Resources/ISMP_Look-Alike_Tallman_Letters.pdf) (2023),
  and FDA's [Name Differentiation Project](https://www.fda.gov/drugs/medication-errors-related-cder-regulated-drug-products/fda-name-differentiation-project).
- ONC, [§ 170.315(g)(3) Safety-enhanced design](https://www.healthit.gov/test-method/safety-enhanced-design)
  (user-centered design and summative usability testing for CPOE, interaction checks, demographics,
  e-prescribing, reconciliation and decision support).
- NIST, [GCR 15-996 Technical Basis for User Interface Design of Health IT](https://doi.org/10.6028/NIST.GCR.15-996) (2015);
  the bracketed numbers in the agent are its guideline numbers.

The ISMP lists are copyrighted and their reuse is restricted, so this plugin does not copy them.
The agent names only a few well-known FDA tall-man pairs as examples and otherwise tells you to
check the current list.

## Limits

- **Design-safety advice, not certification.** It is not a WCAG or Section 508 conformance claim,
  an Accessibility Conformance Report (VPAT), or an ONC (g)(3) determination. Those need testing
  with assistive technology and summative usability testing with clinical users.
- It reads code; it does not render the page. Contrast of themed or dynamic colours, real focus
  order and screen-reader output are reported as "not reviewed" or with lower confidence.
- It reviews the diff and the code it can reach. Components from a package it cannot read are
  judged by their usage only.
- It is model judgment, not a static analyzer or axe-style scanner: expect some misses and some
  false positives. Run your automated accessibility checks as well.
- It does not edit code, run tests, or comment on PRs.
