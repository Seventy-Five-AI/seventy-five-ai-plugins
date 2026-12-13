# Amazon CloudWatch

Two routes. Prefer the first when the service is instrumented for it.

## 1. Application Signals SLOs (native)

Application Signals SLOs can be request-based or period-based, on its own Latency and
Availability metrics or on any CloudWatch metric or metric expression. Burn rates are built in:

- Add burn-rate configurations to the SLO, each with a look-back window
  (`BurnRateConfigurations` -> `LookBackWindowMinutes`, 1 to 10080 minutes, in
  CreateServiceLevelObjective / UpdateServiceLevelObjective, or in the console).
- AWS defines `burn rate = error rate over the look-back window / (100% - attainment goal)`
  and `threshold = X% * SLO interval / look-back window`, the same formula as
  `burn-rate-math.md`. AWS's own worked example: 2% of a 28-day budget in 60 minutes ->
  13.44.
- Create an alarm per burn-rate metric, then a composite alarm that ANDs the long and short
  windows (1/12 of the long), as the AWS docs suggest.

Docs: https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch-ServiceLevelObjectives.html

## 2. Metric math on raw metrics

Worked example: `../examples/demo-checkout/cloudwatch-burn-alarms.yaml` (CloudFormation).

- One metric alarm per window and threshold. The ratio is `FILL(errors, 0) / requests` with
  both metrics at `Stat: Sum` and `Period` equal to the window (300, 1800, 3600, 21600,
  259200 s). `FILL` matters because many apps emit no Errors datapoint when there are none.
- The 6 h window appears twice (threshold 0.006 for the page pair, 0.001 for the ticket pair).
- Composite alarms combine them: page =
  `(ALARM(1h) AND ALARM(5m)) OR (ALARM(6h) AND ALARM(30m))`; ticket =
  `ALARM(3d) AND ALARM(6h-ticket)`. Put actions only on the composites.
- `TreatMissingData: notBreaching`: no traffic means no alarm. Add a separate alarm on
  `requests` if silence itself is an incident.
- Limits (CloudWatch docs): Period x EvaluationPeriods may be up to 7 days when the period is
  at least 1 hour, and 1 day for shorter periods. A 3 d single period fits.

Caveats to state to the user:

- A metric alarm on a single long period evaluates the datapoint CloudWatch produces for that
  period; it is not a true per-minute sliding window like PromQL `rate(...[1h])`. Expect the
  long windows to react later than the Prometheus version. Confirm behaviour with a test
  metric before relying on it, or use Application Signals.
- Cross-account composite alarms are not supported.

## Verify

- `aws cloudformation validate-template --template-body file://cloudwatch-burn-alarms.yaml`
  (syntax only), or `cfn-lint` if installed.
- Check each threshold = `b * (1 - SLO)` by hand against `burn-rate-math.md`.
- Deploying creates alarms in the user's account: ask before running any create/update.
