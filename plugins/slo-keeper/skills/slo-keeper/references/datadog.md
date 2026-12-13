# Datadog

Worked example: `../examples/demo-checkout/datadog-slo-and-monitors.json`.

## SLO

Create a metric-based SLO (`POST /api/v1/slo`, `type: "metric"`) with a good-events
numerator and a total-events denominator, both `.as_count()`, and a threshold per timeframe
(`7d`, `30d` or `90d`) with `target` (and optional `warning`). Monitor-based and time-slice
SLOs also exist; burn-rate alert support differs by SLO type, so check the burn-rate page
below for the user's SLO type before promising one. Metric-based is the safe default.

## Burn-rate monitors

Monitor `type: "slo alert"`, query:

```
burn_rate("<SLO_ID>").over("30d").long_window("1h").short_window("5m") > 14.4
```

Rules from the Datadog docs (https://docs.datadoghq.com/service_management/service_level_objectives/burn_rate/):

- Long window: 1 h to 48 h. The UI sets the short window to 1/12 of the long window; through
  the API or Terraform any short window below the long window is accepted.
- `over(...)` is the SLO timeframe: `7d`, `30d` or `90d`.
- Datadog rejects thresholds above the maximum burn rate `1 / (1 - target)`.
- Datadog evaluates one window pair per monitor, so the Workbook's fast page is two monitors
  (1h/5m at 14.4 and 6h/30m at 6), routed to the same pager.
- The 3 d ticket window is over the 48 h cap; use 24h/2h at burn 3 (10% of a 30 d budget), which
  is also Datadog's own recommended row for 30 d.

Datadog's recommended table for a 30-day target matches the Workbook pages (14.4 at 1h/5m,
6 at 6h/30m). For 7-day and 90-day SLOs recompute `b = f * P / W` (`burn-rate-math.md`).

Terraform: `datadog_service_level_objective` and `datadog_monitor` with
`type = "slo alert"` and the same query string.

## Verify

- Check each threshold with `burn-rate-math.md` and against `1 / (1 - target)`.
- Creating monitors and SLOs changes the user's Datadog org: ask first, or hand over the JSON /
  Terraform for them to apply.
