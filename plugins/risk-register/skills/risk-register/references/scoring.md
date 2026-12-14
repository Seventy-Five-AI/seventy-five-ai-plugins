# Scoring: 5x5 likelihood x impact, and the SRA level column

Every risk gets a likelihood (1-5) and an impact (1-5). The score is likelihood x impact
(1-25). A second column maps the score to the Low / Moderate / High / Critical levels used by the HHS
Security Risk Assessment (SRA) Tool, so a register can sit next to an SRA Tool report.

**The scales, the band boundaries and the mapping below are ours (Seventy-Five AI), not HHS's
or NIST's.** The Security Rule does not prescribe a scoring method. A team may change the
boundaries; if it does, it records the change in the register header and rescores every row.

## Likelihood (rate with the controls that exist today)

| Value | Label | Guidance |
| --- | --- | --- |
| 1 | Rare | Not expected in the next 3 years; would need several controls to fail at once. |
| 2 | Unlikely | Could happen in the next 3 years; no known attempts or near misses here. |
| 3 | Possible | Could happen in the next year; seen at similar organizations or as a near miss here. |
| 4 | Likely | Expected in the next year; attempts or minor events seen here. |
| 5 | Almost certain | Happening now or expected within months; known exploitable gap. |

## Impact (worst credible outcome, not worst imaginable)

| Value | Label | ePHI and security | Operations and money |
| --- | --- | --- | --- |
| 1 | Negligible | No ePHI exposed or altered; no reportable event. | Minutes of disruption; no customer notices. |
| 2 | Minor | ePHI of a handful of people briefly at risk, contained, likely not a breach after assessment. | Hours of disruption; a few customers notice; small cost. |
| 3 | Moderate | ePHI of tens to hundreds of people exposed or unavailable; breach assessment needed; notification possible. | A day of disruption; SLA credits; noticeable cost. |
| 4 | Major | ePHI of hundreds to thousands exposed or lost; notification likely; regulator interest. | Days of outage of a core service; contract at risk; large cost. |
| 5 | Severe | Large-scale ePHI exposure, loss or corruption; patient safety affected; enforcement likely. | Weeks of outage or loss of data with no recovery; existential cost. |

Pick the column that fits the register. For a HIPAA risk analysis, rate on the ePHI column
and raise the value if the operational or patient-safety column is worse.

## Score and SRA level

| Score (L x I) | SRA level | What it means for treatment |
| --- | --- | --- |
| 1-4 | Low | Accept and monitor, or fix when convenient. Review yearly. |
| 5-12 | Moderate | Treat with a dated plan and an owner. Review at least every 6 months. |
| 15-16 | High | Treat first; name an owner and a near date; tell leadership. Review at least quarterly (90 days). |
| 20-25 | Critical | Act now: interim containment within days, an executive owner, leadership told at once. Review at least monthly (30 days). |

A 5x5 product can only be 1, 2, 3, 4, 5, 6, 8, 9, 10, 12, 15, 16, 20 or 25, so no score
falls between 12 and 15 or between 16 and 20. Why these boundaries: Critical is 4 or 5 on
both axes; High is 5 x 3 or 4 x 4; a risk rated 5 on one axis and 1 or 2 on the other is
Moderate, so a catastrophic but rare event still gets a plan.

Grid for checking:

| L \ I | 1 | 2 | 3 | 4 | 5 |
| --- | --- | --- | --- | --- | --- |
| **5** | 5 Mod | 10 Mod | 15 High | 20 Crit | 25 Crit |
| **4** | 4 Low | 8 Mod | 12 Mod | 16 High | 20 Crit |
| **3** | 3 Low | 6 Mod | 9 Mod | 12 Mod | 15 High |
| **2** | 2 Low | 4 Low | 6 Mod | 8 Mod | 10 Mod |
| **1** | 1 Low | 2 Low | 3 Low | 4 Low | 5 Mod |

### How this relates to the SRA Tool itself

- In SRA Tool v3.7 the user rates each threat's likelihood and impact as Low, Moderate or
  High, and the tool combines the two with its own rating key. Its Risk Report counts threats
  in four levels: Low, Moderate, High and Critical. This register uses the same four names
  with its own score bands, so a row's level can differ from what the tool's key would give
  for the same threat; say so if a user compares the two.
- If a user also enters the risks into the SRA Tool, translate each 1-5 rating to the tool's
  three-point input: 1-2 = Low, 3 = Moderate, 4-5 = High. That translation is ours too.
- The SRA Tool's "Risk Score" percentage is a different thing: the share of multiple-choice
  answers in "Areas for Review". It is not a likelihood x impact score.

## Residual risk and treatment

- **Inherent**: likelihood and impact if the listed controls were absent. Optional; fill it
  when it helps show what a control is worth.
- **Residual**: likelihood and impact with the existing controls working as they do today.
  Treatment decisions and the SRA level use the residual score.
- **Target**: the residual score expected after the planned treatment. Required when the
  treatment is `mitigate`.

Treatment values: `mitigate` (add or strengthen controls), `transfer` (insurance, contract,
a vendor that carries the control; the risk to ePHI still has to be managed), `avoid` (stop the
activity), `accept` (named person signs, with a reason and an expiry). A High residual risk is
never `accept`ed without a named executive and a review date within 90 days; a Critical one
needs the same with a review within 30 days.

## Review dates

Default next review from the residual level: Critical 30 days, High 90 days, Moderate 180 days, Low 365 days,
and sooner after any of the changes in SKILL.md ("When to review again"). A row whose review
date has passed is reported as overdue.
