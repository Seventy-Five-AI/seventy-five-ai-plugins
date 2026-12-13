# Dump files and volume snapshots

Written against PostgreSQL 17 (`pg_dump`/`pg_restore`), MySQL 8.4 (`mysqldump`) and the
AWS CLI v2 EC2 reference, checked December 2026.

## PostgreSQL: pg_dump / pg_restore

Taking the backup is read-only on the source. Use the custom format so the archive can be
listed and restored selectively:

```bash
psql -X -At -v ON_ERROR_STOP=1 -f scripts/pg-fingerprint.sql "<source>" > fingerprint-source.txt
pg_dump -Fc -d "<source>" -f backup.dump          # READ on the source
pg_restore --list backup.dump > /dev/null         # the archive is readable
```

Restore into an empty database on an isolated server (CREATE, ask first):

```bash
createdb -h <target-host> -U <user> drilldb
pg_restore -h <target-host> -U <user> -d drilldb --no-owner --single-transaction backup.dump
psql -X -At -v ON_ERROR_STOP=1 -f scripts/pg-fingerprint.sql "<target>" > fingerprint-target.txt
diff fingerprint-source.txt fingerprint-target.txt
```

- Restore into the same or a newer major version. `pg_dump` output is not guaranteed to load
  into an older major version.
- `--single-transaction` makes a failed restore leave nothing behind. For large databases,
  `-j <n>` restores in parallel instead (the two options cannot be combined); then check the
  `pg_restore` exit code and its error output.
- Roles and tablespaces are not in a `pg_dump` archive. If the app needs them, they come from
  `pg_dumpall --globals-only` or IaC; note it in the record.
- `scripts/pg-fingerprint.sql` gives `schema.table|rows|md5` per table. Run both sides on the
  same major version with the settings the script sets; it reads every row, so on large
  databases limit it to key tables and compare row counts for the rest.
- For an RDS or Aurora PostgreSQL restore, the same script works against the source (as of
  the restore point, accepting newer rows) and the target.

## MySQL: mysqldump

```bash
mysqldump --single-transaction --routines --triggers --events \
  -h <source-host> -u <user> -p <db> > backup.sql        # READ (consistent for InnoDB)
mysql -h <target-host> -u <user> -p -e 'CREATE DATABASE drilldb'   # CREATE on the target
mysql -h <target-host> -u <user> -p drilldb < backup.sql
```

Compare per-table exact row counts (`SELECT COUNT(*)`, not `information_schema.TABLES.TABLE_ROWS`,
which is an estimate for InnoDB). `CHECKSUM TABLE <t>` gives a content checksum, but its value
depends on the table row format, so compare it only when source and target tables have the
same row format (same server version and settings is the simple way to get that). Users and
grants are not in a single-database dump.

## EBS volume snapshots

```bash
aws ec2 describe-snapshots --owner-ids self --filters Name=volume-id,Values=<source-volume> \
  --query 'reverse(sort_by(Snapshots,&StartTime))[].[SnapshotId,StartTime,State,VolumeSize,Encrypted]' --output table
# CREATE (ask first): a new volume in the drill instance's Availability Zone
aws ec2 create-volume --snapshot-id <snapshot-id> --availability-zone <az> --volume-type gp3 \
  --tag-specifications 'ResourceType=volume,Tags=[{Key=restore-drill,Value=<drill-id>}]'
aws ec2 wait volume-available --volume-ids <new-volume>
aws ec2 attach-volume --volume-id <new-volume> --instance-id <drill-instance> --device /dev/sdf
```

- Attach only to a drill instance, never to a production host.
- Mount read-only: `mount -o ro <device> /mnt/drill` (XFS copies of a mounted volume need
  `-o ro,nouuid`). Check the expected files, sizes and checksums (`sha256sum`) against a
  manifest, and run the application's own check (for a database data directory, start the
  engine on the copy in the isolated instance and run the fingerprint).
- Volumes created from snapshots load blocks on first read, so the first full read is slow.
  Count the time to read the data you need in the RTO, not just volume creation.
- Teardown (DELETE, ask first): `aws ec2 detach-volume --volume-id <new-volume>`, wait for
  `volume-available`, `aws ec2 delete-volume --volume-id <new-volume>`.

## Official pages

- https://www.postgresql.org/docs/current/app-pgdump.html
- https://www.postgresql.org/docs/current/app-pgrestore.html
- https://dev.mysql.com/doc/refman/8.4/en/mysqldump.html
- https://dev.mysql.com/doc/refman/8.4/en/checksum-table.html
- https://docs.aws.amazon.com/cli/latest/reference/ec2/create-volume.html
- https://docs.aws.amazon.com/ebs/latest/userguide/ebs-initialize.html
