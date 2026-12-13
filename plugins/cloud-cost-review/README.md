# cloud-cost-review

A read-only skill that explains a cloud bill and ends with a short savings list.

Give Claude a billing export, or let it query Cost Explorer with your own read-only CLI
profile, and the `cloud-cost-review` skill:

- **Finds what moved and why.** Month-over-month delta by service, then usage type / SKU /
  meter, then resource. Each mover gets a cause with evidence: more usage, a rate change,
  a new resource, a credit that ended, or a one-off fee.
- **Flags waste and oversizing.** Unattached volumes, old or orphaned snapshots, idle load
  balancers, idle public IPv4 addresses, NAT gateway data processing, overprovisioned
  instances and databases, log ingestion and retention, storage class, data transfer,
  non-production running around the clock. Each item is a *candidate* (seen in the bill)
  or *confirmed* (checked with a read-only describe or metric call), with the confirming
  command.
- **Measures tag coverage.** Untagged cost and share per tag key, and the top untagged
  resources.
- **Checks commitment coverage.** Savings Plans and Reserved Instance coverage and
  utilization (GCP committed use discounts and Azure reservations and savings plans from
  their exports), quoting the provider's own recommendation for savings.
- **Writes a savings list:** at most ten actions, each with an estimated monthly saving
  taken from the bill's own amounts (or "estimate needed" when the data cannot price it,
  as with rightsizing), a risk (low, medium, high) and a confidence.

It never modifies, deletes, tags, stops or buys anything, and it does not trigger new
recommendation generation. The savings list is for a human to act on.

## Inputs

| Source | How |
| ------ | --- |
| AWS Cost Explorer | `aws ce get-cost-and-usage` and the coverage, utilization and recommendation `get-*` calls, run with your profile, or JSON you saved from them |
| AWS CUR 2.0, legacy CUR, FOCUS 1.2 (Data Exports) | CSV, gzip CSV or Parquet files; DuckDB queries included |
| GCP Cloud Billing export | BigQuery `SELECT` on `gcp_billing_export_v1_*` / `gcp_billing_export_resource_v1_*`, or a CSV of it |
| Azure cost details / Cost Management export | CSV (EA and MCA column names) |
| infracost | `breakdown --format json` (classic) or `scan --json` (current CLI): a forecast of what code will cost, not a bill |

## Install

```
/plugin install cloud-cost-review@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install cloud-cost-review --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

## Example prompts

- "Our AWS bill jumped last month. Why? Use the `finance-readonly` profile."
- "Here's our November CUR export. Where can we save?"
- "What share of our spend has no `team` tag?"
- "Check our Savings Plans coverage and utilization."
- "Explain this GCP billing export: what moved between October and November?"
- "What will this Terraform change add to the bill?" (with infracost output)

A synthetic dry run is in `skills/cloud-cost-review/examples/`: a Cost Explorer JSON, a
November CUR 2.0 CSV and the review they should produce.

## Needs

- Nothing for files you provide (DuckDB or Python make large CUR files faster).
- For live queries: the AWS CLI v2, `gcloud`/`bq` or `az`, signed in with a read-only role.
  AWS: Cost Explorer read access (`ce:Get*`, `ce:List*`, `ce:Describe*`) plus
  `ec2:Describe*`, `elasticloadbalancing:Describe*`, `logs:DescribeLogGroups`,
  `cloudwatch:GetMetric*` to confirm candidates; the AWS managed `ReadOnlyAccess` policy
  covers them.

## Limits

- **Cost Explorer API calls are billed**: USD 0.01 per request on the primary billing
  view, each extra page counting as a request ([pricing page](https://aws.amazon.com/aws-cost-management/aws-cost-explorer/pricing/),
  checked 2026-12-13). The skill keeps to a handful of calls and reuses saved JSON.
- A bill shows cost, not state: idle and unattached findings stay *candidates* until a
  describe or metric call confirms them.
- Savings estimates come from the bill's own amounts; rightsizing and commitment savings
  come from the provider's recommendation, or are marked "estimate needed". It does not
  quote list prices from memory.
- Resource-level detail needs CUR with resource IDs (or GCP's detailed export); Cost
  Explorer resource data is opt-in and covers 14 days.
- Tag keys appear in AWS billing data only after activation as cost allocation tags (and
  for earlier months only if a tag backfill was run, up to 12 months back).
- It is guidance for a review, not a FinOps platform: no dashboards, no history, no
  automated clean-up.

## Written against

Checked in December 2026 against: AWS Cost Explorer API and CLI v2 reference
(`GetCostAndUsage`, coverage, utilization and recommendation operations), the CUR 2.0 and
FOCUS 1.2 with AWS columns data dictionaries, the GCP standard and detailed usage cost
export schema, the Microsoft Cost Management cost details fields, and the infracost CLI
(current `scan` / `inspect` commands and the classic JSON schema). Links are in
`skills/cloud-cost-review/references/sources.md`.

## License

MIT
