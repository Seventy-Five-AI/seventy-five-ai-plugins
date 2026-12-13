# Cloud cost review: synthetic account (us-east-2), October vs November 2026 (USD, unblended)

<!-- Reference answer for the synthetic inputs in this folder. All names and IDs are fake.
     The CUR file is rolled up to one row per resource and usage type for brevity; a real
     CUR has hourly or daily rows. Rates below are the bill's own cost / quantity, not
     AWS list prices. -->

**Total:** 2,558.32 -> 3,328.12 (+769.80, +30.1%). NAT gateway data processing and
CloudWatch Logs ingestion explain 92% of the increase.
Source: `ce-2026-10-to-2026-11.json` (SERVICE x USAGE_TYPE, both months final),
`cur2-2026-11.csv`. Read-only; nothing was changed.

## What moved
| Service / usage type | Oct | Nov | Change | Why (evidence) |
| --- | ---: | ---: | ---: | --- |
| EC2 - Other / USE2-NatGateway-Bytes | 140.00 | 610.00 | +470.00 | Quantity up 4.4x (3,111 -> 13,556 GB), effective rate flat at 0.045/GB. One gateway, `nat-0f1e2d3c4b5a60001`. Destination unknown. |
| AmazonCloudWatch / USE2-DataProcessing-Bytes | 20.00 | 260.00 | +240.00 | Logs ingestion 40 -> 520 GB, effective rate flat at 0.50/GB; a log group started logging far more. No resource ID or tags on the CUR line. |
| EC2 - Other / USE2-EBS:VolumeUsage.gp3 | 300.00 | 320.00 | +20.00 | 3,750 -> 4,000 GB-month (a volume grew or was added). |
| Amazon Elastic Load Balancing / USE2-LoadBalancerUsage | 32.40 | 48.60 | +16.20 | A third ALB: 1,440 -> 2,160 LB-hours. `app/zz-loadtest-tmp/...` has 720 h, no LCU line and no tags; likely the new one. |
| EC2 - Other / USE2-EBS:SnapshotUsage | 180.00 | 195.00 | +15.00 | Snapshot storage growing (3,600 -> 3,900 GB-month). |
| Other: S3 Standard, idle public IPv4 | 97.20 | 105.80 | +8.60 | S3 TimedStorage +5.00; a third idle Elastic IP (+3.60, 1,440 -> 2,160 h). |

Unchanged: 4 x m5.2xlarge on-demand (1,105.92), RDS db.r6g.xlarge (650.00), NAT hours
(32.40), ALB LCUs (0.40).

## Savings list
| # | Action | Est. monthly saving | Risk | Confidence | Evidence and how to confirm |
| --- | --- | ---: | --- | --- | --- |
| 1 | Route same-region S3/DynamoDB traffic through gateway VPC endpoints instead of the NAT gateway | 0-610 (470 is the growth since Oct) | medium | candidate | `NatGateway-Bytes` 610.00. Destinations only from VPC Flow Logs on the gateway's interface; `BytesOutToDestination` (`aws cloudwatch get-metric-statistics --namespace AWS/NATGateway --metric-name BytesOutToDestination --dimensions Name=NatGatewayId,Value=nat-0f1e2d3c4b5a60001 ...`) shows volume and timing only. Existing endpoints: `aws ec2 describe-vpc-endpoints`. |
| 2 | Find the log group behind the ingestion jump; lower its log level, set retention | ~240 (back to Oct baseline) | low | candidate | `DataProcessing-Bytes` 20 -> 260. `aws logs describe-log-groups`, then `IncomingBytes` per group. |
| 3 | Review snapshot age and orphans; expire what no policy needs | 0-195 | high | candidate | `EBS:SnapshotUsage` 195.00, growing. `aws ec2 describe-snapshots --owner-ids self`; check AWS Backup / DLM before deleting. |
| 4 | Check untagged gp3 volume `vol-0c1d2e3f4a5b60003` (500 GB); snapshot and delete if unattached | up to 40.00, less the safety snapshot's cost | medium | candidate | 40.00 in Nov, no tags, owner unknown. `aws ec2 describe-volumes --volume-ids vol-0c1d2e3f4a5b60003` (status `available`?). |
| 5 | Delete the idle load balancer `app/zz-loadtest-tmp/...` | 16.20 | low | candidate | 720 LB-hours, zero LCU. `aws elbv2 describe-target-health`, `RequestCount` over 14 days, check DNS. |
| 6 | Release the 3 idle Elastic IPs | 10.80 | low | candidate | `PublicIPv4:IdleAddress`, 3 x 3.60. `aws ec2 describe-addresses --query "Addresses[?AssociationId==null]"`; check partner allow-lists first. |
| 7 | Compute Savings Plan for the steady m5 fleet | estimate needed | high | candidate | 1,105.92 on-demand, 0% coverage, flat for two months. `aws ce get-savings-plans-purchase-recommendation --savings-plans-type COMPUTE_SP --term-in-years ONE_YEAR --payment-option NO_UPFRONT --lookback-period-in-days THIRTY_DAYS`. |
| 8 | Reserved Instance or Database Savings Plan for the RDS db.r6g.xlarge | estimate needed | high | candidate | 650.00 on-demand, 720 h both months. `aws ce get-reservation-purchase-recommendation --service "Amazon Relational Database Service" ...` and `get-savings-plans-purchase-recommendation --savings-plans-type DATABASE_SP ...` (Database Savings Plans cover only recent instance generations; check db.r6g is eligible). |
| 9 | Find the owner of untagged `i-0a1b2c3d4e5f60003` (m5.2xlarge); rightsize or stop | estimate needed | medium | candidate | 276.48 in Nov, no tags. Rightsizing saving needs `aws ce get-rightsizing-recommendation --service AmazonEC2` or CloudWatch `CPUUtilization`. Overlaps item 7. |

Non-overlapping items with a number (1-6): up to 1,112.00/month, of which up to 267.00
(items 2, 5, 6) is low risk.

## Tag coverage
| Tag key | Untagged cost | Share | Top untagged resources |
| --- | ---: | ---: | --- |
| team | 1,440.88 | 43.3% | NAT gateway 642.40, i-...60003 276.48, CloudWatch Logs 260.00, snapshots 195.00, vol-...60003 40.00 |
| env | 1,440.88 | 43.3% | same set |

Tagged: payments 1,379.40, search 507.84.

## Commitment coverage
| Type | Coverage | Utilization | Note |
| --- | --- | --- | --- |
| Savings Plans | 0% | n/a | No `SavingsPlanCoveredUsage` lines; all EC2 is on-demand. |
| Reserved Instances | 0% | n/a | No `DiscountedUsage` lines; RDS on-demand. |

## Not checked
- Live state of every candidate (no account access in this run): the commands above.
- NAT traffic destinations: VPC Flow Logs.
- Which log group grew: the CUR line has no resource ID.
- Commitment and rightsizing savings amounts: the recommendation commands above.
