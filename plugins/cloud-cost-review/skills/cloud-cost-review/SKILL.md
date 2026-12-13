---
name: cloud-cost-review
description: This skill should be used when the user asks "why did our AWS bill go up", "explain this cloud bill", "what moved month over month", "find idle resources", "where can we save on cloud", "review our Cost Explorer data", "analyze this CUR / Data Exports / FOCUS file", "check our Savings Plans or RI coverage", "which costs are untagged", or pastes AWS Cost Explorer JSON, a Cost and Usage Report (CUR 2.0 or legacy CUR), a FOCUS export, a GCP billing export, an Azure cost export or infracost JSON. Produces top movers with causes, waste candidates, tag coverage, commitment coverage and a short savings list with estimated amount and risk per item. Read-only; never changes cloud resources.
---

# Cloud cost review (read-only)

Explain what a cloud bill is made of, what moved and why, and where money can be saved.
The output is a short, evidenced savings list. Nothing is changed in any account.

## Hard rules

- **Read-only.** Run only commands that read: `aws ce get-*`, `aws ce list-*`,
  `aws * describe-*`, `aws * list-*`, `aws cloudwatch get-metric-statistics` /
  `get-metric-data`, `aws compute-optimizer get-*`, `gcloud ... list/describe`,
  `bq query` with `SELECT` only, `az ... list/show`, `az costmanagement query`.
  Never run anything that creates, modifies, stops, deletes, tags, purchases or starts a
  job (`delete-*`, `terminate-*`, `release-*`, `modify-*`, `purchase-*`, `create-*`,
  `start-*`, including `aws ce start-savings-plans-purchase-recommendation-generation`).
  The savings list says what a human could do; the human does it.
- **The user's own credentials.** Use the CLI profile, project or subscription the user
  names. If none is named, ask which one; never guess an account. Never print, copy or
  store credentials, and never put account IDs in a file meant for sharing.
- **Cost Explorer API calls are billed**: USD 0.01 per request on the primary billing
  view, and each extra page is another request (AWS Cost Explorer pricing page, checked
  2026-12-13: https://aws.amazon.com/aws-cost-management/aws-cost-explorer/pricing/).
  Plan the queries first, keep them to the handful in `references/sources.md`, and reuse
  the JSON already fetched.
- **Files first.** When the user gives an export file, work from it and only reach for the
  CLI to confirm a specific candidate.
- **Estimates come from the bill itself.** Price a saving from what that resource or usage
  type actually cost in the last full month, not from remembered list prices. Rightsizing
  and commitment savings come from the provider's own recommendation output; when the input
  data cannot compute a saving, write "estimate needed" with the command that produces
  one, never a guessed number. Rates quoted in a review are the bill's own effective rates
  (cost / quantity); a provider list price is quoted only from the official pricing page,
  with the date it was checked.

## Workflow

### 1. Identify the source and the period

Detect the input from its shape (column or key names are listed in
`references/sources.md`):

| Input | Tell-tale fields |
| ----- | ---------------- |
| AWS Cost Explorer JSON | `ResultsByTime`, `Groups[].Keys`, `Metrics.UnblendedCost.Amount` |
| AWS CUR 2.0 (Data Exports) | `line_item_unblended_cost`, `line_item_usage_type`, `resource_tags` |
| AWS legacy CUR | `lineItem/UnblendedCost`, `lineItem/UsageType`, `resourceTags/user:*` |
| FOCUS (AWS, Azure, GCP) | `BilledCost`, `EffectiveCost`, `ServiceName`, `ChargePeriodStart` |
| GCP billing export | `service.description`, `sku.description`, `cost`, `credits`, `usage_start_time` |
| Azure cost details / export | `CostInBillingCurrency` or `Cost`, `MeterCategory`, `ResourceId`, `Tags`, `Date` |
| infracost JSON | `totalMonthlyCost`, `diffTotalMonthlyCost`, `projects[].breakdown.resources[]` (classic `breakdown --format json`), or `monthly_cost` / `monthly_savings` (newer `scan --json` / `inspect --json`) |

Compare the last two **complete** calendar months unless the user asks otherwise. If the
latest month is partial (Cost Explorer `"Estimated": true`, or the file stops mid-month),
say so and compare on a per-day basis rather than raw totals. State the currency.

Pick one cost measure and name it: unblended / billed cost for "what moved", amortized /
effective cost when commitments are in play. Show credits, refunds, tax and support
separately so a credit running out is not mistaken for usage growth.

### 2. Top movers and why

1. Total per month, then delta by service and usage type, sorted by absolute change. Show
   the top five as rows and roll the rest into one combined row, so the rows add up to the
   total change.
2. For each mover, drill into usage type (AWS), SKU (GCP) or meter (Azure), then into
   resource ID when the data has it.
3. Name the cause with evidence, choosing from: more usage of the same thing (quantity
   up, rate flat), a rate change (rate up, quantity flat: tier, region, pricing change,
   commitment expired), a new resource or usage type that did not exist last month, a
   resource that stopped (negative mover), a credit or discount that ended, a one-off fee
   (RI or Savings Plan upfront, Marketplace, support). Compare usage quantity with cost to
   tell quantity from rate.
4. Say what is still unknown and the one read-only query that would settle it (for
   example VPC Flow Logs or CloudWatch metrics to see where NAT traffic goes).

### 3. Waste and oversizing candidates

Run the checks in `references/checks.md` that the data supports: unattached volumes, old
or orphaned snapshots, idle load balancers, idle public IPv4 / Elastic IPs, NAT gateway
data processing, overprovisioned instances and databases, log ingestion and retention,
storage class and lifecycle, cross-AZ and internet data transfer, non-production running
24x7, previous-generation instance and volume types.

A billing file shows cost, not state. Mark each item **candidate** (seen in the bill) or
**confirmed** (state checked with a read-only describe or metric call), and give the exact
confirming command for each candidate.

### 4. Cost-allocation tag coverage

Report the share of cost with no value for each tag key the organisation uses (owner,
team, environment, cost-center, application, or the keys the user names), and the top
untagged resources by cost. In Cost Explorer grouped by tag, the group `key$` (empty
value) is the untagged share. Note that AWS tag keys appear in billing data only after
they are activated as cost allocation tags, and only from activation onward unless the
management account has run a tag backfill (up to 12 months back); a key with zero
coverage everywhere may simply not be activated.

### 5. Commitment coverage

- AWS: Savings Plans and Reserved Instance coverage and utilization from
  `aws ce get-savings-plans-coverage`, `get-savings-plans-utilization`,
  `get-reservation-coverage`, `get-reservation-utilization`; or from CUR line item types
  (`SavingsPlanCoveredUsage`, `DiscountedUsage` vs on-demand `Usage`).
- Recommendations: `aws ce get-savings-plans-purchase-recommendation` and
  `get-reservation-purchase-recommendation` return the latest generated recommendation;
  quote `EstimatedMonthlySavingsAmount` from them. Do not trigger a new generation.
  Savings Plans types are Compute, EC2 Instance, SageMaker AI and Database (Database
  Savings Plans cover RDS, Aurora, DynamoDB and other database services, but only recent
  instance generations); for a database, compare a Reserved Instance with a Database
  Savings Plan recommendation.
- GCP: legacy committed use discounts appear as credits of type
  `COMMITTED_USAGE_DISCOUNT` / `COMMITTED_USAGE_DISCOUNT_DOLLAR_BASE`; under the newer
  spend-based CUD model, covered usage is billed at a discounted price (see the
  `consumption_model` fields) and the commitment fee is offset by `FEE_UTILIZATION_OFFSET`
  credits. Azure: `PricingModel` of `Reservation`,
  `SavingsPlan` vs `OnDemand`, and `ChargeType` `UnusedReservation` / unused savings plan.
- Flag both low coverage of steady usage (a purchase candidate) and low utilization of
  existing commitments (money already being wasted). A commitment is a contract: its risk
  is never "low".

### 6. Write the review

Use this shape. Keep it short; evidence goes in the tables, not prose.

```markdown
# Cloud cost review: <scope>, <month A> vs <month B> (<currency>, <cost measure>)

**Total:** <A> -> <B> (<+/-delta>, <pct>). <One sentence: what drove it.>
Source: <files or commands>. Read-only; nothing was changed.

## What moved
| Service / usage type | <A> | <B> | Change | Why (evidence) |

## Savings list
| # | Action | Est. monthly saving | Risk | Confidence | Evidence and how to confirm |

## Tag coverage
| Tag key | Untagged cost | Share | Top untagged resources |

## Commitment coverage
| Type | Coverage | Utilization | Note |

## Not checked
<what the data could not show, and the read-only command that would show it>
```

Savings list rules:

- Order by estimated monthly saving, largest first (a range sorts by its upper end;
  "estimate needed" items go last). At most ten items.
- **Estimate**: a number or a range from the bill's own amounts, with the arithmetic shown
  in a few words ("NatGateway-Bytes 610.00/mo; S3 share unknown, so 0-610"). Rightsizing,
  instance-family moves and commitments without the provider's recommendation output are
  "estimate needed", not a number. Do not add
  items that overlap (rightsizing and a Savings Plan on the same instances) into one total;
  give the total of non-overlapping items only.
- **Risk** (what can go wrong if a human acts): *low* (reversible, no user impact:
  release an idle IP, delete an unattached volume after a snapshot), *medium* (needs a
  change window or a test: rightsizing, storage class change, endpoint routing), *high*
  (data loss or a long contract: deleting snapshots or backups, buying a 1- or 3-year
  commitment).
- **Confidence**: *confirmed* or *candidate*, per step 3.
- Never recommend deleting backups or snapshots that may be the only copy, or anything
  under a retention or legal hold, without saying so in the risk column.

## Additional resources

- **`references/sources.md`**: per-source commands (with verified CLI parameters), column
  maps, and DuckDB / BigQuery queries for movers, tags and coverage.
- **`references/checks.md`**: each waste check: billing signal, confirming read-only
  command, how to estimate, typical risk.
- **`examples/`**: synthetic Cost Explorer JSON and CUR 2.0 CSV for a dry run, and the
  review they should produce (`expected-review.md`).
