# AWS RDS and Aurora restore drills

Written against the AWS CLI v2 command reference (checked December 2026). Run every command
with the user's own profile (`--profile`, `--region`). Placeholders are in angle brackets.

## Read-only discovery

```bash
# RDS instance: latest restorable time, retention, encryption, subnet group, security groups
aws rds describe-db-instances --db-instance-identifier <source-id> \
  --query 'DBInstances[0].{Engine:Engine,Version:EngineVersion,Latest:LatestRestorableTime,Retention:BackupRetentionPeriod,Encrypted:StorageEncrypted,Subnets:DBSubnetGroup.DBSubnetGroupName,SGs:VpcSecurityGroups[].VpcSecurityGroupId}'
# Restore window of the automated backups (earliest and latest time)
aws rds describe-db-instance-automated-backups --db-instance-identifier <source-id> \
  --query 'DBInstanceAutomatedBackups[].RestoreWindow'
# Snapshots, newest first
aws rds describe-db-snapshots --db-instance-identifier <source-id> \
  --query 'reverse(sort_by(DBSnapshots,&SnapshotCreateTime))[].[DBSnapshotIdentifier,SnapshotType,SnapshotCreateTime,AllocatedStorage,Encrypted]' --output table

# Aurora cluster
aws rds describe-db-clusters --db-cluster-identifier <source-cluster> \
  --query 'DBClusters[0].{Engine:Engine,Version:EngineVersion,Earliest:EarliestRestorableTime,Latest:LatestRestorableTime,Subnets:DBSubnetGroup,SGs:VpcSecurityGroups[].VpcSecurityGroupId,Members:DBClusterMembers[].DBInstanceIdentifier}'
aws rds describe-db-cluster-snapshots --db-cluster-identifier <source-cluster> \
  --query 'reverse(sort_by(DBClusterSnapshots,&SnapshotCreateTime))[].[DBClusterSnapshotIdentifier,SnapshotType,SnapshotCreateTime,StorageEncrypted]' --output table
```

Restores of encrypted snapshots need use of the snapshot's KMS key; check that before the
drill, not during it.

## Isolation for the target

The restore APIs put the new resource in the default security group (and, for
`restore-db-instance-to-point-in-time`, the default subnet group) unless told otherwise.
Always pass:

- `--db-subnet-group-name <private-subnet-group>` (private subnets only)
- `--vpc-security-group-ids <drill-sg>`: a security group made for the drill whose only
  inbound rule allows the database port from the verifier host or bastion. Creating it is a
  CREATE step; ask.
- `--no-publicly-accessible` (instances; for Aurora, on each `create-db-instance`)
- `--no-deletion-protection` so teardown works
- `--tags Key=restore-drill,Value=<drill-id> Key=purpose,Value=restore-drill`

The restored database keeps the source's master user and password as of the backup. Connect
with the credentials from the user's secret store; never print them.

## CREATE: RDS instance (not Aurora)

From a snapshot:

```bash
aws rds restore-db-instance-from-db-snapshot \
  --db-instance-identifier restore-drill-<drill-id> \
  --db-snapshot-identifier <snapshot-id> \
  --db-instance-class <class> \
  --db-subnet-group-name <private-subnet-group> --vpc-security-group-ids <drill-sg> \
  --no-publicly-accessible --no-deletion-protection \
  --tags Key=restore-drill,Value=<drill-id>
```

To a point in time (use `--restore-time <ISO-8601 UTC>` or `--use-latest-restorable-time`):

```bash
aws rds restore-db-instance-to-point-in-time \
  --source-db-instance-identifier <source-id> \
  --target-db-instance-identifier restore-drill-<drill-id> \
  --use-latest-restorable-time \
  --db-instance-class <class> \
  --db-subnet-group-name <private-subnet-group> --vpc-security-group-ids <drill-sg> \
  --no-publicly-accessible --no-deletion-protection \
  --tags Key=restore-drill,Value=<drill-id>
```

`restore-db-instance-to-point-in-time` does not apply to Aurora. Wait (read-only):

```bash
aws rds wait db-instance-available --db-instance-identifier restore-drill-<drill-id>
aws rds describe-db-instances --db-instance-identifier restore-drill-<drill-id> \
  --query 'DBInstances[0].[DBInstanceStatus,Endpoint.Address,InstanceCreateTime]'
```

## CREATE: Aurora cluster

Aurora restores create the cluster only. The AWS reference says you must then call
`create-db-instance` with the restored cluster's identifier, after the cluster is available.
Until an instance exists there is nothing to connect to, so the RTO includes both steps.

```bash
# from a cluster snapshot (--engine is required)
aws rds restore-db-cluster-from-snapshot \
  --db-cluster-identifier restore-drill-<drill-id> \
  --snapshot-identifier <cluster-snapshot-id> \
  --engine <aurora-postgresql|aurora-mysql> \
  --db-subnet-group-name <private-subnet-group> --vpc-security-group-ids <drill-sg> \
  --no-deletion-protection --tags Key=restore-drill,Value=<drill-id>

# or to a point in time (--restore-to-time <ISO-8601 UTC> or --use-latest-restorable-time)
aws rds restore-db-cluster-to-point-in-time \
  --source-db-cluster-identifier <source-cluster> \
  --db-cluster-identifier restore-drill-<drill-id> \
  --use-latest-restorable-time \
  --db-subnet-group-name <private-subnet-group> --vpc-security-group-ids <drill-sg> \
  --no-deletion-protection --tags Key=restore-drill,Value=<drill-id>

aws rds wait db-cluster-available --db-cluster-identifier restore-drill-<drill-id>

aws rds create-db-instance \
  --db-instance-identifier restore-drill-<drill-id>-1 \
  --db-cluster-identifier restore-drill-<drill-id> \
  --engine <aurora-postgresql|aurora-mysql> --db-instance-class <class> \
  --no-publicly-accessible --tags Key=restore-drill,Value=<drill-id>
aws rds wait db-instance-available --db-instance-identifier restore-drill-<drill-id>-1
```

Do not use `--restore-type copy-on-write` for a drill: a clone shares storage pages with the
source and does not prove the backup can be restored.

## Timing points to record

T0 (first CREATE command), cluster or instance available, Aurora instance available,
first successful connection, verification passed. For point-in-time restores, also record
`LatestRestorableTime` at T0 and the newest write found in the restored data.

## DELETE: teardown (ask first)

```bash
# RDS instance
aws rds delete-db-instance --db-instance-identifier restore-drill-<drill-id> \
  --skip-final-snapshot --delete-automated-backups
# Aurora: delete the instances first, then the cluster
aws rds delete-db-instance --db-instance-identifier restore-drill-<drill-id>-1 --skip-final-snapshot
aws rds wait db-instance-deleted --db-instance-identifier restore-drill-<drill-id>-1
aws rds delete-db-cluster --db-cluster-identifier restore-drill-<drill-id> --skip-final-snapshot
# the drill security group, after the database is gone
aws ec2 delete-security-group --group-id <drill-sg>
```

Confirm nothing is left (read-only):

```bash
aws resourcegroupstaggingapi get-resources --tag-filters Key=restore-drill,Values=<drill-id> \
  --query 'ResourceTagMappingList[].ResourceARN'
```

The tagging API can lag by a few minutes after a delete; re-check, and also run the
describe calls for the drill names.

## Official pages

- https://docs.aws.amazon.com/cli/latest/reference/rds/restore-db-instance-from-db-snapshot.html
- https://docs.aws.amazon.com/cli/latest/reference/rds/restore-db-instance-to-point-in-time.html
- https://docs.aws.amazon.com/cli/latest/reference/rds/restore-db-cluster-from-snapshot.html
- https://docs.aws.amazon.com/cli/latest/reference/rds/restore-db-cluster-to-point-in-time.html
- https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_PIT.html
