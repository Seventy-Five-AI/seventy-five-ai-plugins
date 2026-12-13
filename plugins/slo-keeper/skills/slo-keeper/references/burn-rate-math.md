# Burn-rate math

Source: Google SRE Workbook, chapter 5 "Alerting on SLOs"
(https://sre.google/workbook/alerting-on-slos/). Formulas below are restated, not quoted.

## Terms

- **SLI** = good events / valid events, over a window. Availability: non-5xx / all requests
  (exclude what the service cannot control, such as 4xx, unless the team decides otherwise).
  Latency: requests faster than the threshold / all requests.
- **SLO** = target for the SLI over the SLO period, e.g. 99.9% over a rolling 30 days.
- **Error budget** = 1 - SLO. At 99.9% that is 0.001 of requests, or 43.2 minutes of total
  outage in 30 days.
- **Burn rate** = how fast the budget is spent relative to the SLO:
  `burn = error ratio over the window / (1 - SLO)`. Burn 1 spends exactly the whole budget
  over the SLO period.

## The three formulas

With `P` = SLO period, `W` = alert window, `b` = burn-rate threshold, `f` = fraction of the
budget the alert allows to be spent before it fires:

```
budget consumed when it fires  f = b * W / P
burn-rate threshold            b = f * P / W
time to exhaust a full budget    = P / b
```

Check every table you write with these. 30-day period, P = 720 h:

| Severity | Long W | Short W (W/12) | b | f = b*W/P | Exhausts budget in |
|---|---|---|---|---|---|
| page | 1 h | 5 m | 14.4 | 14.4*1/720 = 2% | 720/14.4 = 50 h |
| page | 6 h | 30 m | 6 | 6*6/720 = 5% | 720/6 = 120 h (5 d) |
| ticket | 3 d (72 h) | 6 h | 1 | 1*72/720 = 10% | 30 d |

These are the Workbook's recommended starting parameters. The short window is 1/12 of the
long window (the Workbook's guideline); it makes the alert stop soon after the burn stops.

## Alert condition

For each pair, fire when **both** windows exceed `b * (1 - SLO)`:

```
ratio(long) > b * (1 - SLO)  AND  ratio(short) > b * (1 - SLO)
```

Fast page = pair 1 OR pair 2. Ticket = pair 3. At 99.9%: thresholds 0.0144, 0.006, 0.001.

## Other SLO periods

Keep the budget fractions (2%, 5%, 10%) and recompute `b = f * P / W`:

| Period | P (h) | 1h page (2%) | 6h page (5%) | 3d ticket (10%) |
|---|---|---|---|---|
| 28 d | 672 | 13.44 | 5.6 | 0.933 |
| 30 d | 720 | 14.4 | 6 | 1 |
| 90 d | 2160 | 43.2 | 18 | 3 |

Platforms that cap the long window (Datadog: 48 h) cannot use the 3 d ticket; use 24 h / 2 h
instead: at 30 d, `b = 10% * 720 / 24 = 3`.

## Sanity checks before shipping a rule

1. **Max burn rate** = `1 / (1 - SLO)` (the burn at 100% errors). If a threshold is above it,
   the alert can never fire. 99.9% -> 1000; 99% -> 100; 95% -> 20; 90% -> 10, so a 14.4 page
   on a 90% SLO is dead. Lower the threshold or use a longer window.
2. **Time to detect a total outage** = `W * b * (1 - SLO)`. 1 h * 14.4 * 0.001 = 0.0144 h,
   about 52 s. If this is longer than the team can tolerate, the SLO is too loose for paging.
3. **Low traffic.** With few requests, one failure is a huge ratio. Check the request count per
   short window: under roughly 100 requests in the 5 m window, expect noise. Workbook remedies:
   synthetic traffic, combine services into one SLO, change the product so one failure matters
   less, or lengthen the window / loosen the SLO. A minimum-traffic guard can be added to a
   rule, e.g. `and on(job) sum by (job)(rate(total[1h])) * 3600 > 100`, but say that it hides
   real failures below that volume.
4. **Budget arithmetic in minutes** (30 d = 43,200 min): 99.99% -> 4.32 min, 99.95% -> 21.6,
   99.9% -> 43.2, 99.5% -> 216, 99% -> 432.

## Picking the SLO from real traffic

1. Pull 4+ weeks of the SLI (daily good/valid ratio, or the 28/30-day ratio).
2. Note the current level and the worst days, and which bad days users actually complained
   about.
3. Propose a target at or slightly below what the service achieves now on normal days, not
   an aspirational number: a target the service already misses pages forever. Round to a
   step people understand (99%, 99.5%, 99.9%).
4. Show the budget in minutes and how many of the past weeks would have breached it.
5. Latency: pick a threshold that matches a histogram bucket boundary (Prometheus `le`),
   otherwise the SLI is interpolated, not counted.
