# Waste and oversizing checks

Each check: the **billing signal** that makes something a candidate, the **read-only
command** that confirms it, how to **estimate** the saving from the bill, and the usual
**risk** if a human acts. Commands are AWS CLI unless noted; add `--region` and
`--profile` as the user directs, and run per region the bill shows usage in.

Never run the fix. Write it as an action for a human.

## Storage

**Unattached EBS volumes**
- Signal: `EBS:VolumeUsage*` cost on a `vol-` resource with no instance running in the
  same period, or simply every volume over a threshold.
- Confirm: `aws ec2 describe-volumes --filters Name=status,Values=available --query "Volumes[].{id:VolumeId,gb:Size,type:VolumeType,created:CreateTime,tags:Tags}"`
- Estimate: the volume's last-month cost (plus its IOPS / throughput line items), less
  what a snapshot kept as a safety copy will cost.
- Risk: low if snapshotted first and nobody claims it; medium if untagged and its owner is
  unknown.

**Old or orphaned snapshots**
- Signal: `EBS:SnapshotUsage*` (or `SnapshotArchiveStorage`) growing month over month.
- Confirm: `aws ec2 describe-snapshots --owner-ids self --query "Snapshots[].{id:SnapshotId,vol:VolumeId,gb:VolumeSize,start:StartTime,desc:Description}"`;
  orphaned = source volume no longer exists (`describe-volumes --volume-ids ...` fails) and
  not referenced by an AMI (`aws ec2 describe-images --owners self`). Check AWS Backup
  (`aws backup list-recovery-points-by-resource`) and Data Lifecycle Manager policies
  before calling anything orphaned.
- Estimate: snapshot storage is incremental, so per-snapshot cost is not in `VolumeSize`.
  Give the total snapshot line item and a range, not a per-snapshot number.
- Risk: high. A snapshot may be the only backup or under retention policy.

**Previous-generation volume types**
- Signal: `EBS:VolumeUsage.gp2` (gp2), `EBS:VolumeUsage.piops` (io1), plain
  `EBS:VolumeUsage` with no suffix (Magnetic `standard`).
- Confirm: `describe-volumes --filters Name=volume-type,Values=gp2` (or `io1`, `standard`).
- Estimate: AWS states gp3 costs up to 20% less per GB-month than gp2; compute from the
  bill's own gp2 and gp3 rates where both appear, otherwise mark "estimate needed".
- Risk: medium (online change, but the performance model differs: gp3 has a flat 3,000
  IOPS / 125 MiB/s baseline, while gp2 above 1,000 GiB has a higher baseline that gp3
  matches only with paid extra IOPS).

**S3 storage class and lifecycle**
- Signal: `TimedStorage-ByteHrs` (Standard) large and growing; incomplete multipart
  uploads; noncurrent versions.
- Confirm: `aws s3api get-bucket-lifecycle-configuration --bucket <b>` (an error means no
  lifecycle), S3 Storage Lens if enabled, `aws s3api list-multipart-uploads --bucket <b>`.
- Estimate: only with access-pattern data; otherwise list as candidate with no number.
- Risk: medium (retrieval fees and minimum storage durations on colder classes).

## Network

**NAT gateway data processing**
- Signal: `NatGateway-Bytes` large or jumping; `NatGateway-Hours` for gateways in VPCs
  with little traffic.
- Confirm: `aws ec2 describe-nat-gateways`; traffic sources and destinations only from
  VPC Flow Logs on the NAT gateway's network interface. CloudWatch `BytesOutToDestination`
  per gateway shows how much and when, not where
  (`aws cloudwatch get-metric-statistics --namespace AWS/NATGateway --metric-name BytesOutToDestination --dimensions Name=NatGatewayId,Value=<id> ...`).
  Check for S3 / DynamoDB gateway endpoints: `aws ec2 describe-vpc-endpoints`.
- Estimate: the share of `NatGateway-Bytes` going to S3 or DynamoDB in the same region can
  move to a gateway endpoint (no data processing or hourly charge). Without flow data,
  give a range from 0 to the full line item.
- Risk: medium (route table change; test in one VPC first).

**Idle public IPv4 / Elastic IPs**
- Signal: `PublicIPv4:IdleAddress` (all public IPv4 is charged, idle or in use;
  `InUseAddress` is the in-use part).
- Confirm: `aws ec2 describe-addresses --query "Addresses[?AssociationId==null]"`.
- Estimate: the `IdleAddress` line item.
- Risk: low, unless the address is allow-listed by a partner (releasing loses it for good).

**Idle load balancers**
- Signal: `LoadBalancerUsage` hours with little or no `LCUUsage` on the same resource.
- Confirm: `aws elbv2 describe-load-balancers`, `aws elbv2 describe-target-groups` /
  `describe-target-health` (no healthy targets), CloudWatch `RequestCount` (ALB) or
  `ProcessedBytes` (NLB) summed over 14 days.
- Estimate: the load balancer's hourly line item.
- Risk: low to medium (check DNS records still pointing at it).

**Data transfer**
- Signal: `DataTransfer-Regional-Bytes` (cross-AZ), `DataTransfer-Out-Bytes` (internet),
  `*-AWS-Out-Bytes` (inter-region).
- Confirm: Flow Logs, or which resources carry it in CUR with resource IDs.
- Estimate: line item; savings depend on architecture (same-AZ placement, CloudFront).
- Risk: medium to high (architecture change).

## Compute and databases

**Overprovisioned instances**
- Signal: steady `BoxUsage:<type>` on large types.
- Confirm: `aws ce get-rightsizing-recommendation --region us-east-1 --service AmazonEC2`,
  or `aws compute-optimizer get-ec2-instance-recommendations` (needs opt-in), or
  CloudWatch `CPUUtilization` max over 14 days (memory needs the CloudWatch agent; say so).
- Estimate: the recommendation's estimated monthly savings when one exists; otherwise
  "estimate needed". The bill gives the instance's current cost, not what a smaller size
  would cost.
- Risk: medium (needs a stop/start and a load test).

**Overprovisioned databases**
- Signal: `InstanceUsage:db.*` steady; `Multi-AZUsage:db.*` on non-production.
- Confirm: `aws rds describe-db-instances`, CloudWatch `CPUUtilization`,
  `DatabaseConnections`, `FreeableMemory`; `aws compute-optimizer get-rds-database-recommendations` if opted in.
- Estimate: the recommendation's estimated savings when one exists; otherwise "estimate
  needed".
- Risk: medium to high (failover, maintenance window).

**Non-production running 24x7**
- Signal: resources tagged `env=dev|test|staging` with 720-744 hours a month.
- Confirm: tags plus instance state; ask whether a schedule is acceptable.
- Estimate: hourly compute cost x (1 - scheduled hours / 730), for example ~64% off for
  weekdays 12h (about 261 of 730 hours). Attached EBS volumes are still billed while an
  instance is stopped.
- Risk: low to medium.

**Older instance families**
- Signal: older families such as `m4`, `c4`, `r4`, `t2`, where a newer family in the same
  class may cost less for the same capacity.
- Estimate: only from current price data (the official pricing page or the Price List
  API, with the date); otherwise "estimate needed".
- Risk: medium.

## Observability

**Log ingestion and retention**
- Signal: CloudWatch `DataProcessing-Bytes` (Logs ingestion) or `TimedStorage-ByteHrs`
  under AmazonCloudWatch jumping.
- Confirm: `aws logs describe-log-groups --query "logGroups[].{name:logGroupName,stored:storedBytes,retention:retentionInDays}"`
  (no `retentionInDays` = kept forever); `aws cloudwatch get-metric-statistics --namespace AWS/Logs --metric-name IncomingBytes --dimensions Name=LogGroupName,Value=<g> ...`
  for the noisy group.
- Estimate: the increase over the previous baseline.
- Risk: low (log level and retention changes), medium if logs are compliance evidence.

## Commitments

**Uncovered steady usage** (purchase candidate) and **underused commitments** (waste)
- Signal: on-demand `Usage` for steady compute or database hours; on
  `SavingsPlanRecurringFee` lines, `savings_plan_used_commitment` below
  `savings_plan_recurring_commitment_for_billing_period` +
  `savings_plan_amortized_upfront_commitment_for_billing_period` (the gap is unused
  commitment); RI utilization below ~90% (a rule of thumb, not an AWS threshold).
- Confirm: `get-savings-plans-coverage`, `get-savings-plans-utilization`,
  `get-reservation-coverage`, `get-reservation-utilization`.
- Estimate: `EstimatedMonthlySavingsAmount` from `get-savings-plans-purchase-recommendation`
  (types `COMPUTE_SP`, `EC2_INSTANCE_SP`, `SAGEMAKER_SP`, `DATABASE_SP`) or
  `get-reservation-purchase-recommendation`; without one, "estimate needed".
- Risk: high (1- or 3-year contract). Say what happens if usage drops.

## GCP and Azure equivalents

- GCP: unattached persistent disks `gcloud compute disks list --filter="-users:*"`;
  unused static IPs `gcloud compute addresses list --filter="status=RESERVED"`;
  recommender `gcloud recommender recommendations list --recommender=google.compute.instance.MachineTypeRecommender --project=<p> --location=<zone>`
  (and `google.compute.disk.IdleResourceRecommender`, `google.compute.address.IdleResourceRecommender`).
- Azure: unattached managed disks `az disk list --query "[?diskState=='Unattached']"`;
  unassociated public IPs `az network public-ip list --query "[?ipConfiguration==null]"`;
  `az advisor recommendation list --category Cost`.
