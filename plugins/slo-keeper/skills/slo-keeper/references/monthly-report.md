# Monthly SLO report template

One page per service. Numbers come from the monitoring system (queries in `prometheus.md`, the
CloudWatch Application Signals SLO page, or the Datadog SLO API); state where each came from.
Mark anything not measured as `(not measured)`; never estimate an attainment number.

---

# SLO report: [service], [Month YYYY]

**Period** [YYYY-MM-01 00:00 UTC] to [YYYY-MM-DD 23:59 UTC] · **Prepared** [date] by [role]
**Source** [Prometheus / CloudWatch / Datadog, dashboard link]

## Summary

[One or two sentences: met or missed, budget left, the one thing that mattered most.]

| SLO | Target | Attained | Budget used | Budget left | Status |
|---|---|---|---|---|---|
| [availability] | [99.9%] | [99.95%] | [50%] | [50%] | [Met] |
| [latency p<300 ms] | [99%] | [98.7%] | [130%] | [-30%] | [Missed] |

Budget used = (1 - attained) / (1 - target). Example: (1 - 0.9995) / 0.001 = 0.5 = 50%.

## Where the budget went

| Date (UTC) | Event | Budget spent | Link |
|---|---|---|---|
| [2026-11-04] | [bad deploy, rolled back after 18 min] | [31%] | [incident / postmortem] |

Spend for one event = bad events in the event / (total events in the period x (1 - target)).
Remainder not tied to an event: [N%] ("background" errors).

## Alerts

| Alert | Fired | Real incident | No action needed | Missed (incident without alert) |
|---|---|---|---|---|
| fast burn (page) | [2] | [2] | [0] | [0] |
| slow burn (ticket) | [3] | [1] | [2] | [0] |

A page with no action needed, or an incident with no alert, is a finding: say whether the
threshold, window or SLI should change.

## Policy actions

[Release freeze yes/no, postmortems opened, exceptions granted, per the error-budget policy.]

## Trend

| Month | Attained | Budget used |
|---|---|---|
| [M-2] | | |
| [M-1] | | |
| [M] | | |

## Proposed changes

[Target, SLI definition, window or alert changes, each with the reason. "None" is fine.]

---

Checks before sending:

- Budget used and left add to 100% for each SLO; negative left only when attained < target.
- Period length matches the SLO period (calendar month vs rolling 30 d: say which).
- No customer names, user identifiers or PHI in event descriptions; describe systems.
