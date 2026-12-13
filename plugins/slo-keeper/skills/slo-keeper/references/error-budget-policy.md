# Error-budget policy template

Fill the bracketed parts with the user. Keep it to one page; a policy nobody reads is not a
policy. Write it as an agreement between the service owner, the product owner and whoever
carries the pager, and get each to sign off by name or role.

---

# Error-budget policy: [service]

**Version** [1.0] · **Effective** [YYYY-MM-DD] · **Review by** [YYYY-MM-DD, at most 12 months]
**Owners** service [role], product [role], on-call [team]

## SLOs this policy covers

| SLO | SLI (good / valid) | Target | Period | Budget |
|---|---|---|---|---|
| [checkout availability] | [non-5xx / all requests at the load balancer] | [99.9%] | [rolling 30 d] | [0.1%, 43.2 min] |

Excluded from the SLI: [planned maintenance announced N days ahead, 4xx client errors,
synthetic probes, ...]. Anything excluded is listed here, not decided during an incident.

## While budget remains

Ship normally. Budget is for spending: risky launches, experiments, planned maintenance.

## When the budget is spent (SLO missed over the period)

Until the SLI is back inside target over the trailing [30 days] (or [N] days have passed):

1. Feature releases for [service] pause, except fixes for reliability or security and changes
   with no production effect. [Product owner] may grant exceptions in writing.
2. The team's priority is the top causes of budget spend from the last period.
3. Any single incident that spent more than [20%] of the budget gets a written postmortem with
   at least one P0/P1 action item.

## Fast-spend triggers (before the budget is gone)

| Trigger | Action |
|---|---|
| [50%] of budget spent with more than half the period left | Review at the next team meeting; name the top cause. |
| [75%] spent | Freeze risky changes; on-call lead approves each deploy. |
| Page alert fires twice in [7 days] for the same cause | Postmortem required. |

## Escalation and disagreements

If the owners disagree on whether the policy applies or how to calculate it, [role, e.g. the
engineering director] decides within [2 business days]. The decision is recorded below.

## When the policy does not apply

- Budget spent by a dependency the team does not own and cannot mitigate (record it; it still
  counts toward the SLI unless listed in exclusions, but the release freeze is waived).
- [Declared company-wide incidents, ...]

## Review

Review the SLO targets and this policy every [quarter]. Change a target when users are clearly
happy below it, or unhappy above it, not to make a bad month look green.

## Decisions log

| Date | Decision | By |
|---|---|---|
| | | |

---

Notes for the skill:

- Adapted in structure from the example policy in the Google SRE Workbook appendix; the text is
  original. Do not paste that appendix.
- Ask the user for real numbers and owners. Leave a bracket in place rather than invent one.
