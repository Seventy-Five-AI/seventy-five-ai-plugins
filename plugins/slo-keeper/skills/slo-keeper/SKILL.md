---
name: slo-keeper
description: This skill should be used when the user asks to "define SLOs", "set an SLO for this service", "pick SLIs", "what should our availability target be", "set up error budgets", "write burn-rate alerts", "multiwindow multi-burn-rate alerts", "SLO alerting for Prometheus / CloudWatch / Datadog / Grafana", "error budget policy", "monthly SLO report", or wants to replace noisy threshold alerts with SLO-based ones. Defines SLIs and SLOs from real traffic, computes error budgets, writes multiwindow multi-burn-rate alert rules (Google SRE Workbook parameters) for Prometheus, CloudWatch, Datadog or Grafana, and drafts an error-budget policy and a monthly SLO report.
---

# SLO keeper

Turn a service's real traffic into SLIs, SLOs, error budgets and alerts that page only when the
budget is genuinely at risk. Every number written must be checkable: show the formula next to
it, and test rules where a tool exists.

## Workflow

### 1. Find the service and its telemetry

Work out, from the repo and the user:

- What the service does for users and which requests matter (checkout, login, API calls, page
  loads). One to three SLOs per service; more is noise.
- Which monitoring system holds the data: Prometheus-compatible (Prometheus, Mimir, Thanos,
  VictoriaMetrics, Grafana Cloud), CloudWatch, Datadog, or Grafana on top of one of those.
  Look for rule files, dashboards, `prometheus.yml`, CloudFormation/CDK/Terraform alarms,
  Datadog Terraform, OpenTelemetry config.
- The metric names and labels for request counts, error status and latency histograms. Read
  instrumentation code and existing dashboards; do not guess names.

Query live data only through tools the user already has (their CLI, an MCP server, pasted
exports), read-only. If there is no data access, ask for 4 weeks of daily good/total counts or
a dashboard export.

### 2. Define SLIs

Express each SLI as **good events / valid events**:

- Availability: non-5xx (or non-failed) responses / all responses, measured as close to the
  user as practical (load balancer or gateway beats the app's own counters).
- Latency: requests faster than a threshold / all requests. Pick a threshold that is an
  existing histogram bucket boundary.
- Other shapes when they fit: freshness (data newer than N minutes), correctness, job success.

State exclusions explicitly (4xx, health checks, synthetic probes) and why.

### 3. Choose the SLO from real traffic

Follow "Picking the SLO from real traffic" in `references/burn-rate-math.md`: measure what the
service achieves now over 4+ weeks, propose a target at or slightly below normal performance,
and show the budget in minutes and how many past weeks would have breached it. Default period:
rolling 30 days, unless the platform or business uses 28 d, a calendar month, 7 d or 90 d.
Get the user's agreement on each target before writing alerts.

### 4. Compute budgets and burn-rate thresholds

Use `references/burn-rate-math.md`. Defaults (Google SRE Workbook, "Alerting on SLOs"):

| Severity | Long window | Short window | Burn rate | Budget spent at fire |
|---|---|---|---|---|
| page | 1 h | 5 m | 14.4 | 2% |
| page | 6 h | 30 m | 6 | 5% |
| ticket | 3 d | 6 h | 1 | 10% |

Threshold on the error ratio = burn rate x (1 - SLO). Recompute burn rates for any period other
than 30 days with `b = f * P / W`. Run the four sanity checks in the math reference (max burn
rate, time to detect, low traffic, budget in minutes) and report any that fail.

### 5. Write the alerts for the user's platform

Load the matching reference and copy its worked example from `examples/demo-checkout/`:

| Platform | Reference | Example |
|---|---|---|
| Prometheus / Mimir / Thanos | `references/prometheus.md` | `slo-rules.yml`, `slo-rules.test.yml` |
| CloudWatch | `references/cloudwatch.md` | `cloudwatch-burn-alarms.yaml` |
| Datadog | `references/datadog.md` | `datadog-slo-and-monitors.json` |
| Grafana | `references/grafana.md` | uses the Prometheus rules |

Rules for every platform:

- Each alert pair fires only when **both** the long and the short window exceed the threshold.
- Two severities: page (fast burn) and ticket (slow burn). Route them differently and suppress
  the ticket while the page is firing for the same SLO.
- Every alert carries a summary, a description that says how much budget is burning, and a
  `runbook_url` (placeholder if none exists; say so).
- Put the files where the repo keeps its monitoring config; match its naming and layout.
- Write the threshold as `b * (1 - SLO)` (or a comment showing it) so reviewers can check it.

### 6. Verify

- Prometheus: run `promtool check rules` and `promtool test rules` (Docker fallback in
  `references/prometheus.md`). Write unit tests for healthy, page, ticket-only and recovery
  cases. Report the result with the counts.
- Other platforms or no promtool: verify each threshold by hand with the formulas, and show
  the arithmetic in the reply (e.g. `14.4 * 1 h / 720 h = 2%`).
- Never create, change or delete alarms, monitors, SLOs or dashboards in a live account without
  asking first. Writing files in the repo is fine.

### 7. Policy and reporting (when asked, or offer once)

- Error-budget policy: fill `references/error-budget-policy.md` with the user's real owners,
  numbers and freeze rules. Leave brackets where the user has not decided.
- Monthly report: fill `references/monthly-report.md` from measured numbers only. Show budget
  used = (1 - attained) / (1 - target) for each SLO, attribute spend to incidents, and review
  alert quality (pages without action, incidents without alerts).

## Output

Reply with, in this order: the SLO table (SLI, target, period, budget in minutes), the alert
table (window pair, burn rate, threshold, budget at fire, severity), the files written, the
verification result, and open questions (missing metrics, low traffic, owners to confirm).

## Limits

- Writes config and documents; does not deploy or change monitoring accounts unless asked.
- Workbook parameters are a starting point; tune with the team after a month of real alerts.
- No customer identifiers, user data or PHI in SLI labels, alert text or reports.

## Additional resources

- `references/burn-rate-math.md` - formulas, tables for other periods, sanity checks, choosing targets
- `references/prometheus.md` - recording and alert rules, Alertmanager routing, promtool, report queries
- `references/cloudwatch.md` - Application Signals SLOs and metric-math composite alarms
- `references/datadog.md` - metric SLOs and `slo alert` burn-rate monitors
- `references/grafana.md` - Grafana SLO, ruler-managed and Grafana-managed rules
- `references/error-budget-policy.md` - policy template
- `references/monthly-report.md` - report template
- `examples/demo-checkout/` - a synthetic service with tested Prometheus rules, CloudWatch and Datadog equivalents
