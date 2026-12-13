# Sources: commands, columns and queries

Checked against the official references in December 2026 (links at the end). Field names
change between export versions: read the header or schema of the file in hand before
writing a query, and adapt.

## AWS Cost Explorer (CLI)

All Cost Explorer calls go to `us-east-1` regardless of the workload region. Add
`--profile <name>` as the user directs. `--time-period` End is exclusive. Each request,
including each extra page, is billed (USD 0.01 on the primary billing view, per the Cost
Explorer pricing page checked 2026-12-13), so run these few, save the output to files,
and work from the files.

```bash
# 1. Monthly cost by service and usage type for two full months (one request, maybe a few pages)
aws ce get-cost-and-usage --region us-east-1 \
  --time-period Start=2026-10-01,End=2026-12-01 --granularity MONTHLY \
  --metrics UnblendedCost UsageQuantity \
  --group-by Type=DIMENSION,Key=SERVICE Type=DIMENSION,Key=USAGE_TYPE \
  --output json > ce-service-usage.json

# 2. Tag coverage for one tag key (group "team$" with an empty value = untagged)
aws ce get-cost-and-usage --region us-east-1 \
  --time-period Start=2026-11-01,End=2026-12-01 --granularity MONTHLY \
  --metrics UnblendedCost --group-by Type=TAG,Key=team --output json > ce-tag-team.json

# 3. Exclude credits and refunds to see usage-only movement
aws ce get-cost-and-usage --region us-east-1 \
  --time-period Start=2026-10-01,End=2026-12-01 --granularity MONTHLY \
  --metrics UnblendedCost --group-by Type=DIMENSION,Key=RECORD_TYPE --output json

# 4. Commitments
aws ce get-savings-plans-coverage    --region us-east-1 --time-period Start=2026-11-01,End=2026-12-01 --granularity MONTHLY
aws ce get-savings-plans-utilization --region us-east-1 --time-period Start=2026-11-01,End=2026-12-01 --granularity MONTHLY
# Reservation coverage and utilization default to EC2; filter on SERVICE for the others.
# GroupBy and Granularity can't be combined on these two calls.
aws ce get-reservation-coverage      --region us-east-1 --time-period Start=2026-11-01,End=2026-12-01 --granularity MONTHLY
aws ce get-reservation-coverage      --region us-east-1 --time-period Start=2026-11-01,End=2026-12-01 --granularity MONTHLY \
  --filter '{"Dimensions":{"Key":"SERVICE","Values":["Amazon Relational Database Service"]}}'
aws ce get-reservation-utilization   --region us-east-1 --time-period Start=2026-11-01,End=2026-12-01 --granularity MONTHLY

# 5. Latest recommendations (read the last generated set; do NOT run start-*-generation)
aws ce get-savings-plans-purchase-recommendation --region us-east-1 \
  --savings-plans-type COMPUTE_SP --term-in-years ONE_YEAR \
  --payment-option NO_UPFRONT --lookback-period-in-days THIRTY_DAYS
aws ce get-savings-plans-purchase-recommendation --region us-east-1 \
  --savings-plans-type DATABASE_SP --term-in-years ONE_YEAR \
  --payment-option NO_UPFRONT --lookback-period-in-days THIRTY_DAYS
aws ce get-reservation-purchase-recommendation --region us-east-1 \
  --service "Amazon Relational Database Service" --term-in-years ONE_YEAR \
  --payment-option NO_UPFRONT --lookback-period-in-days THIRTY_DAYS
aws ce get-rightsizing-recommendation --region us-east-1 --service AmazonEC2

# 6. Anomalies already detected by Cost Anomaly Detection (if monitors exist)
aws ce get-anomalies --region us-east-1 --date-interval StartDate=2026-11-01,EndDate=2026-11-30
```

Verified parameters:

- `get-cost-and-usage`: `--time-period Start=,End=` (required, End exclusive),
  `--granularity DAILY|MONTHLY|HOURLY` (required), `--metrics` (required; valid:
  `AmortizedCost`, `BlendedCost`, `NetAmortizedCost`, `NetUnblendedCost`,
  `NormalizedUsageAmount`, `UnblendedCost`, `UsageQuantity`, plus the cost analytics
  metrics `BilledCost`, `ContractedCost`, `ListCost`, `PublicEquivalentBilledCost`,
  `PublicOnDemandCost`, and `EstimatedContractedCost` for AI usage type groups only),
  `--group-by` up to two groups, `Type` = `DIMENSION`, `TAG`, `COST_CATEGORY` or
  `PRODUCT_ATTRIBUTE`; DIMENSION group-by keys are `AZ`, `INSTANCE_TYPE`,
  `LEGAL_ENTITY_NAME`, `INVOICING_ENTITY`, `LINKED_ACCOUNT`, `OPERATION`, `PLATFORM`,
  `PURCHASE_TYPE`, `SERVICE`, `TENANCY`, `RECORD_TYPE`, `USAGE_TYPE`.
- `get-reservation-coverage` / `get-reservation-utilization`: without a `SERVICE` filter
  they report EC2 only; `--group-by` and `--granularity` are mutually exclusive.
- `UsageQuantity` summed across different units is meaningless; compare it only within
  one usage type.
- `get-savings-plans-purchase-recommendation`: `--savings-plans-type`
  (`COMPUTE_SP|EC2_INSTANCE_SP|SAGEMAKER_SP|DATABASE_SP`), `--term-in-years`
  (`ONE_YEAR|THREE_YEARS`), `--payment-option`, `--lookback-period-in-days`
  (`SEVEN_DAYS|THIRTY_DAYS|SIXTY_DAYS`) are all required.
- `get-reservation-purchase-recommendation`: `--service` is required.
- `get-rightsizing-recommendation`: `--service AmazonEC2` is required.
- Resource-level data (`get-cost-and-usage-with-resources`) is opt-in in Cost Explorer
  settings and covers only the last 14 days; prefer CUR for resource IDs.

### Reading the response

`ResultsByTime[]` has one entry per period with `TimePeriod`, `Estimated` (true while the
month is still open) and either `Total` (no grouping) or `Groups[]`. **With `--group-by`,
`Total` is empty**: sum `Groups[].Metrics.<metric>.Amount` yourself. Amounts are strings.
`Keys` holds one value per group-by, in order; tag keys come back as `key$value`, and
`key$` is "no value".

Quick movers from the JSON with `jq` (service level):

```bash
jq -r '.ResultsByTime[] | .TimePeriod.Start as $m | .Groups[] |
  [$m, .Keys[0], .Keys[1], (.Metrics.UnblendedCost.Amount|tonumber)] | @tsv' ce-service-usage.json
```

## AWS CUR 2.0 and FOCUS (Data Exports)

CUR 2.0 columns used here (snake_case, fixed schema):

| Need | CUR 2.0 column | Legacy CUR column | FOCUS 1.2 column |
| ---- | -------------- | ----------------- | ---------------- |
| Month | `bill_billing_period_start_date` | `bill/BillingPeriodStartDate` | `BillingPeriodStart` |
| Usage time | `line_item_usage_start_date` | `lineItem/UsageStartDate` | `ChargePeriodStart` |
| Service | `line_item_product_code` (or `product_servicecode`) | `lineItem/ProductCode` | `ServiceName` |
| Usage type | `line_item_usage_type` | `lineItem/UsageType` | none; use `SkuMeter` or `ChargeDescription` |
| Operation | `line_item_operation` | `lineItem/Operation` | `x_Operation` (AWS columns) |
| Resource | `line_item_resource_id` | `lineItem/ResourceId` | `ResourceId` |
| Charge type | `line_item_line_item_type` | `lineItem/LineItemType` | `ChargeCategory` |
| Cost | `line_item_unblended_cost` | `lineItem/UnblendedCost` | `BilledCost` |
| Amortized | derive from `savings_plan_savings_plan_effective_cost` / `reservation_effective_cost` | same in camelCase | `EffectiveCost` |
| Quantity | `line_item_usage_amount` | `lineItem/UsageAmount` | `ConsumedQuantity` |
| Tags | `resource_tags` (map; keys like `user_team`) | `resourceTags/user:team` | `Tags` |

- Resource IDs appear only if the export was created with resource IDs included.
- `line_item_line_item_type` values include `Usage`, `SavingsPlanCoveredUsage`,
  `DiscountedUsage` (RI), `SavingsPlanNegation`, `SavingsPlanRecurringFee`, `RIFee`,
  `Fee`, `Credit`, `Refund`, `Tax`, `BundledDiscount`, `Discount`. For "what moved", sum
  `Usage` + `SavingsPlanCoveredUsage` + `DiscountedUsage` and report the others separately.
- In CSV, map columns such as `resource_tags` hold a JSON object string. Tag keys appear
  only after activation as cost allocation tags.
- Usage types usually carry a region prefix (`USE2-NatGateway-Bytes`, `EUW1-...`), but
  many us-east-1 usage types have none (`BoxUsage:m5.large`, `DataTransfer-Out-Bytes`) and
  inter-region transfer carries two (`USE2-USE1-AWS-Out-Bytes`). Strip only a known region
  code, not "everything up to the first `-`", when comparing across regions; keep it when
  explaining.
- In FOCUS exports from AWS, Azure and GCP the core columns are the same, so the queries
  below work across clouds by swapping column names.

### DuckDB (reads CSV, gzip CSV and Parquet directly)

```sql
-- Monthly cost by service and usage type, usage charges only
SELECT date_trunc('month', CAST(line_item_usage_start_date AS TIMESTAMP)) AS month,
       line_item_product_code AS service, line_item_usage_type AS usage_type,
       round(sum(line_item_unblended_cost), 2) AS cost,
       round(sum(line_item_usage_amount), 2)   AS qty
FROM read_csv_auto('cur/*.csv*')            -- or read_parquet('cur/*.parquet')
WHERE line_item_line_item_type IN ('Usage','SavingsPlanCoveredUsage','DiscountedUsage')
GROUP BY ALL ORDER BY cost DESC;

-- Top resources in the latest month
SELECT line_item_resource_id, line_item_usage_type, round(sum(line_item_unblended_cost),2) AS cost
FROM read_csv_auto('cur/*.csv*')
WHERE line_item_resource_id <> '' GROUP BY ALL ORDER BY cost DESC LIMIT 25;

-- Untagged share for one key (CSV: map stored as JSON text)
SELECT coalesce(json_extract_string(resource_tags, '$.user_team'), '(untagged)') AS team,
       round(sum(line_item_unblended_cost), 2) AS cost
FROM read_csv_auto('cur/*.csv*') GROUP BY ALL ORDER BY cost DESC;
-- Parquet: resource_tags['user_team'] instead of json_extract_string

-- On-demand vs covered compute
SELECT line_item_line_item_type, round(sum(line_item_unblended_cost),2) AS cost
FROM read_csv_auto('cur/*.csv*') WHERE line_item_product_code = 'AmazonEC2'
  AND line_item_usage_type LIKE '%BoxUsage%' GROUP BY ALL;
```

Without DuckDB, Python's `csv` module does the same in a few lines; stream the file, do
not load a multi-GB CUR into memory.

## GCP Cloud Billing export (BigQuery)

Tables: standard `gcp_billing_export_v1_<BILLING_ACCOUNT_ID>`, detailed (resource level)
`gcp_billing_export_resource_v1_<BILLING_ACCOUNT_ID>`. `cost` is before credits; net =
`cost + SUM(credits.amount)` (credit amounts are negative). `credits.type` values:
`COMMITTED_USAGE_DISCOUNT`, `COMMITTED_USAGE_DISCOUNT_DOLLAR_BASE`,
`SUSTAINED_USAGE_DISCOUNT`, `FREE_TIER`, `PROMOTION`, `DISCOUNT`, `SUBSCRIPTION_BENEFIT`,
`RESELLER_MARGIN`, `FEE_UTILIZATION_OFFSET`. Only resource-level detail is in the
detailed table.

```sql
-- bq query --use_legacy_sql=false (SELECT only)
SELECT invoice.month, service.description AS service, sku.description AS sku,
       ROUND(SUM(cost), 2) AS gross,
       ROUND(SUM(IFNULL((SELECT SUM(c.amount) FROM UNNEST(credits) c), 0)), 2) AS credits
FROM `project.dataset.gcp_billing_export_v1_XXXXXX`
WHERE invoice.month IN ('202610', '202611')
GROUP BY 1, 2, 3 ORDER BY gross DESC;

-- Unlabelled share for one label key
SELECT IFNULL((SELECT value FROM UNNEST(labels) WHERE key = 'team'), '(unlabelled)') AS team,
       ROUND(SUM(cost), 2) AS cost
FROM `project.dataset.gcp_billing_export_v1_XXXXXX` WHERE invoice.month = '202611'
GROUP BY 1 ORDER BY cost DESC;
```

BigQuery bills by bytes scanned: filter on the partition (`_PARTITIONTIME` or
`usage_start_time`) and select only needed columns. Run a `--dry_run` first on big tables.

## Azure cost details / Cost Management export (CSV)

Columns differ by agreement type: EA uses `Cost` / `CostInBillingCurrency`, MCA uses
`CostInBillingCurrency` and `costInUsd`; both have `Date`, `MeterCategory`,
`MeterSubCategory`, `MeterName`, `ResourceId`, `ResourceGroup`, `SubscriptionName`,
`Tags`, `ChargeType` (`Usage`, `Purchase`, `Refund`, `UnusedReservation`, ...),
`PricingModel` (`OnDemand`, `Reservation`, `Spot`, `SavingsPlan`, ...), `BenefitName`,
`ReservationName`. Casing can differ between account types; match case-insensitively.
`Tags` holds JSON (sometimes without the outer braces in older files). Resource group tags
are not included in `Tags`.

Read-only CLI: `az costmanagement query` (current scope cost, grouped), `az consumption
usage list` (legacy), `az advisor recommendation list --category Cost`.

## infracost

- Classic CLI (v0.10): `infracost breakdown --path . --format json --out-file infracost.json`
  and `infracost diff`. JSON root has `totalMonthlyCost`, `pastTotalMonthlyCost`,
  `diffTotalMonthlyCost`, `currency`, `projects[]` with `breakdown.resources[]`
  (`name`, `resourceType`, `monthlyCost`, `costComponents`, `tags`). Values are strings
  or null (null = usage-based, unknown without a usage file).
- Current CLI (`scan` / `inspect` commands): `infracost scan --json > infracost.json`, then
  `infracost inspect --file infracost.json --top 10 --json`, `--top-savings N`,
  `--missing-tag <key>`; summary JSON has `monthly_cost`, `monthly_savings`,
  `failing_policies`.
- infracost prices what the code would cost at list price; it is a forecast, not a bill.
  Use it for "what will this change add" and for missing tags in code, and say so.

## Official references

- Cost Explorer `GetCostAndUsage`: https://docs.aws.amazon.com/aws-cost-management/latest/APIReference/API_GetCostAndUsage.html
- CLI `aws ce`: https://docs.aws.amazon.com/cli/latest/reference/ce/
- Cost Explorer pricing (checked 2026-12-13): https://aws.amazon.com/aws-cost-management/aws-cost-explorer/pricing/
- `GetReservationCoverage`: https://docs.aws.amazon.com/aws-cost-management/latest/APIReference/API_GetReservationCoverage.html
- Savings Plans types: https://docs.aws.amazon.com/savingsplans/latest/userguide/plan-types.html
- EBS usage type codes: https://docs.aws.amazon.com/ebs/latest/userguide/ebs-billing-usage-reports.html
- NAT gateway CloudWatch metrics: https://docs.aws.amazon.com/vpc/latest/userguide/metrics-dimensions-nat-gateway.html
- CUR 2.0 data dictionary: https://docs.aws.amazon.com/cur/latest/userguide/table-dictionary-cur2.html
- FOCUS 1.2 with AWS columns: https://docs.aws.amazon.com/cur/latest/userguide/table-dictionary-focus-1-2-aws-columns.html
- GCP standard usage export schema: https://docs.cloud.google.com/billing/docs/how-to/export-data-bigquery-tables/standard-usage
- Azure cost details fields: https://learn.microsoft.com/en-us/azure/cost-management-billing/automate/understand-usage-details-fields
- infracost CLI: https://www.infracost.io/docs/features/cli_commands/ and JSON schema https://github.com/infracost/infracost/blob/master/schema/infracost.schema.json
