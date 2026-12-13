# Prometheus (and Mimir, Thanos, VictoriaMetrics rulers)

Worked, tested example: `../examples/demo-checkout/slo-rules.yml` with unit tests in
`slo-rules.test.yml`. Copy it and change the job, metric, selectors and SLO.

## Layout

1. **Recording rules**, one per window the alerts use: 5m, 30m, 1h, 6h, 3d. Naming follows
   the Prometheus `level:metric:operations` convention and the Workbook example:
   `job:slo_errors_per_request:ratio_rate<window>`. Add an `slo` label so several SLOs on one
   job do not collide.
2. **Alert rules**: one fast-burn alert (`severity: page`, two pairs OR'ed) and one slow-burn
   alert (`severity: ticket`). Thresholds are written as `b * (1 - SLO)` so a reader can check
   them; see `burn-rate-math.md`.
3. **Annotations**: `summary`, `description`, `runbook_url`. Keep `$value` out of
   annotations you unit-test (it changes every evaluation).

## SLI expressions

Availability from a request counter:

```
sum by (job) (rate(http_requests_total{job="J",code=~"5.."}[W]))
/
sum by (job) (rate(http_requests_total{job="J"}[W]))
```

Latency from a histogram (bad = slower than 300 ms; `le` must be an existing bucket):

```
1 - (
  sum by (job) (rate(http_request_duration_seconds_bucket{job="J",le="0.3"}[W]))
  /
  sum by (job) (rate(http_request_duration_seconds_count{job="J"}[W]))
)
```

Native histograms: use `histogram_fraction(0, 0.3, sum by (job) (rate(m[W])))` for the good
fraction; check the Prometheus version supports it.

## Cost and correctness notes

- `rate(...[3d])` over raw counters is expensive on high-cardinality metrics. Keep `sum by`
  to the labels the SLO needs, or pre-aggregate with a 5m recording rule of the summed rates
  and derive the long windows from it with `sum_over_time` on counts (not `avg_over_time` of
  ratios: an average of ratios is wrong when traffic varies).
- No traffic in a window gives `NaN` (0/0), which compares false, so the alert does not fire.
  That is usually right; pair it with a separate absent/low-traffic alert if silence matters.
- Without a `for:` clause the alert fires on the first evaluation that matches; the
  short-window condition already filters blips, so the Workbook pattern needs none.

## Alertmanager routing

- Route `severity="page"` to the pager and `severity="ticket"` to the ticket queue.
- Inhibit the ticket while the page fires for the same SLO:

```yaml
inhibit_rules:
  - source_matchers: [severity="page"]
    target_matchers: [severity="ticket"]
    equal: [job, slo]
```

## Verify

```
promtool check rules slo-rules.yml
promtool test rules slo-rules.test.yml
```

No promtool installed? The Prometheus image carries it:

```
docker run --rm -v "$PWD:/w" -w /w --entrypoint promtool prom/prometheus check rules slo-rules.yml
docker run --rm -v "$PWD:/w" -w /w --entrypoint promtool prom/prometheus test rules slo-rules.test.yml
```

Write tests for at least: healthy traffic (nothing fires), a burn above the 1h threshold
(page), a burn between the ticket and page thresholds (ticket only), and recovery (page
clears once the short window is clean). `promql_expr_test` compares floats exactly, so wrap
computed burn rates in `round(x, 0.1)`.

## Monthly report queries

```
# SLI over the last 30 days
1 - (sum(increase(http_requests_total{job="J",code=~"5.."}[30d])) / sum(increase(http_requests_total{job="J"}[30d])))
# Budget remaining (1 = untouched, 0 = spent, negative = SLO missed); 0.001 = 1 - SLO
1 - ((sum(increase(http_requests_total{job="J",code=~"5.."}[30d])) / sum(increase(http_requests_total{job="J"}[30d]))) / 0.001)
```
