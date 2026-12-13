# slo-keeper

A skill that turns a service's real traffic into SLIs, SLOs and error budgets, then writes
alerts that page only when the budget is at risk: multiwindow, multi-burn-rate alerts with the
Google SRE Workbook's starting parameters, for Prometheus, CloudWatch, Datadog or Grafana. It
also drafts an error-budget policy and a monthly SLO report.

| Step | What you get |
| ---- | ------------ |
| SLIs | Good / valid event ratios for availability, latency (on a real histogram bucket) or freshness, with exclusions written down. |
| SLOs | A target picked from 4+ weeks of measured traffic, the budget in minutes, and how many past weeks would have breached it. |
| Alerts | Page at 1h/5m burn 14.4 or 6h/30m burn 6; ticket at 3d/6h burn 1 (24h/2h burn 3 on Datadog). Each threshold shown as `burn x (1 - SLO)`. |
| Checks | `promtool check rules` and `promtool test rules` for Prometheus (Docker fallback); hand-checked arithmetic for the rest; max-burn-rate, time-to-detect and low-traffic checks. |
| Policy | A one-page error-budget policy: freeze rules, fast-spend triggers, escalation, review date. |
| Report | A monthly SLO report: attainment, budget used and left, where the budget went, alert quality, proposed changes. |

## Install

```
/plugin install slo-keeper@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install slo-keeper --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

## Example prompts

- "Define SLOs for the checkout service from the last month of Prometheus data."
- "Replace our 5xx > 1% alert with burn-rate alerts. We use CloudWatch and an ALB."
- "Write Datadog SLO burn-rate monitors for a 99.5% 30-day availability SLO."
- "Draft an error-budget policy for the API team."
- "Write November's SLO report for the payments API."

## Worked example

`skills/slo-keeper/examples/demo-checkout/` is a synthetic service (99.9% availability over
30 days) with:

- `slo-rules.yml`: recording rules for 5m, 30m, 1h, 6h, 3d and the two burn-rate alerts.
- `slo-rules.test.yml`: promtool unit tests for healthy traffic, a hard incident (page), a
  slow burn (ticket only) and recovery (page clears).
- `cloudwatch-burn-alarms.yaml`: the same alerts as CloudFormation metric-math and composite alarms.
- `datadog-slo-and-monitors.json`: a metric SLO and three `slo alert` monitors.

Run the tests from that folder:

```
promtool test rules slo-rules.test.yml
# or, without promtool:
docker run --rm -v "$PWD:/w" -w /w --entrypoint promtool prom/prometheus test rules slo-rules.test.yml
```

## Config

None. The skill reads telemetry only through tools you already have (your CLI, an MCP server,
pasted exports), read-only.

## Written against

- Google SRE Workbook, chapter "Alerting on SLOs": https://sre.google/workbook/alerting-on-slos/
  (burn-rate formulas, the 14.4 / 6 / 1 parameters, short window = 1/12 of the long window).
- Prometheus 3.x rules and unit-test format; examples tested with promtool 3.16.0.
  https://prometheus.io/docs/prometheus/latest/configuration/unit_testing_rules/
- Amazon CloudWatch alarms and Application Signals SLO burn rates (checked December 2026):
  https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch-ServiceLevelObjectives.html
- Datadog SLO burn-rate alerts (long window 1 h to 48 h):
  https://docs.datadoghq.com/service_management/service_level_objectives/burn_rate/
- Grafana Cloud SLO: https://grafana.com/docs/grafana-cloud/alerting-and-irm/slo/

## Limits

- **It writes, it does not deploy.** Alarms, monitors and SLOs in a live account are created
  only after you say so.
- **Starting parameters, not tuned ones.** Review after a month of real alerts.
- **CloudWatch raw-metric alarms** use one period per window, so long windows react later than
  PromQL's sliding `rate()`; Application Signals SLOs are the better CloudWatch route when available.
- **Low-traffic services** produce noisy burn rates; the skill flags this and lists the
  remedies rather than hiding it.
- **Grafana-managed rules** are described, not generated as provisioning YAML; export them from
  the Grafana UI once created.
- No customer identifiers, user data or PHI in labels, alert text or reports.
