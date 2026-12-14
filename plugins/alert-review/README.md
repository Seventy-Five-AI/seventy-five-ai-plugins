# alert-review

A read-only review agent for alerting configuration. It looks for the two ways alerting fails:
alerts that page people for nothing, and outages that page nobody. It returns ranked findings with
`file:line` and a fix written in the file's own syntax.

It reads:

| Tool | What it reads |
| --- | --- |
| Prometheus | rule files (`groups:` / `- alert:`), `PrometheusRule` resources, Alertmanager `route`, `receivers`, `inhibit_rules` |
| CloudWatch | CDK `Alarm` / `createAlarm`, CloudFormation `AWS::CloudWatch::Alarm` and `CompositeAlarm`, Terraform `aws_cloudwatch_metric_alarm` |
| Datadog | monitor JSON, Terraform `datadog_monitor` |
| Grafana | alerting file provisioning (rule groups, contact points, notification policies), Terraform `grafana_rule_group` |
| Paging | Terraform `pagerduty_service` / escalation policies, Opsgenie routing rules and escalations |

First it learns the house conventions (severity values, `team` / `owner` labels, the runbook key,
the critical user paths from the README and routes, and any alerting rules in `CLAUDE.md` or
`AGENTS.md`). Then it checks each alert and route for:

| Category | Examples |
| --- | --- |
| No duration | Prometheus rule with no `for`, `EvaluationPeriods: 1` on a noisy metric, Grafana `for: 0s` |
| No runbook or context | no `runbook_url`, summaries that do not say what broke or for whom |
| No owner, severity or team | labels the routing tree needs are missing; CloudWatch alarm with no `AlarmActions`; Datadog monitor with no `@` handle |
| Duplicates | same expression twice, the same symptom paged from two tools, warning and critical both paging |
| Cause-based paging | CPU, memory, pod restarts or one replica down paged as critical instead of the user-facing symptom |
| Thresholds nobody can act on | raw counts that scale with traffic, `> 0` on busy counters, rate windows shorter than the scrape interval |
| Flapping | no `keep_firing_for` or recovery thresholds, `TreatMissingData: breaching` on sparse metrics, short `repeat_interval` |
| Missing inhibition and grouping | no `inhibit_rules`, `group_by` per pod, `continue: true` double pages, no composite alarm |
| Critical paths with no alert | user-facing paths, jobs and queues with no symptom alert; no `up` / `absent()` / dead-man's-switch alert |
| Routing defects | severities no route matches, critical alerts to email only, PagerDuty low urgency for critical |

Findings are ranked Critical, High, Medium, Low. The report also lists categories that came back
clean and anything it could not see (for example routing kept in a vendor UI).

## Install

```
/plugin install alert-review@seventy-five-ai
```

## Use

Ask for it in your own words, for example:

- "Review the alert rules in `monitoring/` for noise and gaps."
- "Run alert-review on my branch before I merge the new Datadog monitors."
- "On-call got 40 pages last night. Which of our Prometheus alerts are the worst offenders?"
- "Which of our critical paths have no alert at all?"

Claude can also call it on its own after adding or changing alert rules, before opening a PR.
Findings give paths relative to the repository root.

## Config

None. The agent only reads: its tools are Read, Grep, Glob and Bash, and it is told to run only
read-only `git` and `gh` commands. It never runs `promtool`, `terraform` or `cdk`, and never calls
a monitoring or paging API. Project alerting rules take precedence over its defaults.

## Limits

- It reviews files in the repo. Alerts and routing built in a vendor UI are reported as "not
  reviewed" unless you export them into the repo first.
- It does not see live metric values, so it cannot tell whether a threshold sits inside normal
  variance. It flags thresholds that look suspect and says what to measure.
- It does not invent thresholds or SLOs; for SLO and burn-rate design use a dedicated tool.
- It is judgment by a model, not a linter: expect some misses and some false positives. Pair it
  with `promtool check rules` in CI for syntax.

## Written against

Checked in December 2026 against the current official docs:
[Prometheus alerting rules](https://prometheus.io/docs/prometheus/latest/configuration/alerting_rules/)
(`for`, `keep_firing_for`),
[Alertmanager configuration](https://prometheus.io/docs/alerting/latest/configuration/)
(`inhibit_rules` with `source_matchers` / `target_matchers` / `equal`; `match` and `source_match` deprecated),
[CloudWatch PutMetricAlarm](https://docs.aws.amazon.com/AmazonCloudWatch/latest/APIReference/API_PutMetricAlarm.html)
(`DatapointsToAlarm`, `TreatMissingData`),
[Datadog create monitor](https://docs.datadoghq.com/api/latest/monitors/) and the
[Terraform `datadog_monitor`](https://registry.terraform.io/providers/DataDog/datadog/latest/docs/resources/monitor)
resource (`priority` 1 to 5, recovery thresholds, `new_host_delay` deprecated),
[Grafana alerting file provisioning](https://grafana.com/docs/grafana/latest/alerting/set-up/provision-alerting-resources/file-provisioning/)
(`for`, `noDataState`, `execErrState`, notification policies), and the
[Terraform `pagerduty_service`](https://registry.terraform.io/providers/PagerDuty/pagerduty/latest/docs/resources/service)
resource (`incident_urgency_rule`).
