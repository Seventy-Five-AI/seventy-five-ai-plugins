---
name: restore-drill
description: This skill should be used when the user says "run a restore drill", "test our backups", "restore test", "can we restore from this snapshot", "DR test", "disaster recovery drill", "measure RTO", "measure RPO", "prove backups work for the audit", "backup restore evidence for HIPAA" or "SOC 2 A1.3 evidence", or asks to restore an RDS or Aurora snapshot, a point-in-time copy, a pg_dump or mysqldump file, or an EBS volume snapshot to check it. Plans the drill, restores to an isolated target only after asking, verifies row counts and checksums, measures RTO and RPO, tears down after asking, and writes an evidence record.
---

# Restore drill

Plan, run and record one backup restore test. The drill restores a copy next to production,
never over it, and proves three things: the backup can be restored, the restored data is
complete and usable, and how long it took (RTO) and how much data it lost (RPO).

## Ground rules

- **Never touch the source.** Against the source, only read-only calls: describe and list
  calls, `pg_dump`, `mysqldump`, SELECT queries. No modify, reboot, failover, rename or delete.
- **Ask before every create and every delete.** Show the exact commands, what they create or
  delete, a rough cost note for cloud resources, and wait for a yes. One approval covers one
  step; a new step asks again.
- **Isolate the target.** A new name with a `restore-drill-` prefix, a tag or label
  `restore-drill=<drill id>`, no public access, a security group or network that only the
  verifier can reach, and deletion protection off so teardown works. Never reuse a production
  name, endpoint, DNS record or connection string.
- **Credentials stay out of the conversation.** Use the user's own CLI profile and secret
  store. Never print passwords, connection strings with passwords, or secret values.
- **Restored data is production data.** If the source holds PHI or customer data, the target
  gets the same controls (encryption, access, logging), the evidence record holds counts and
  hashes only, never rows, and teardown happens the same day.
- Use the user's runbook, RTO/RPO targets and naming rules when the repo or user has them.

## Phase 1: Scope

Ask for, or find in the repo (runbooks, `docs/`, IaC), and confirm:

1. The system and data store, its owner, and its criticality (HIPAA calls this the
   applications and data criticality analysis).
2. The backup type: RDS instance snapshot, RDS point-in-time, Aurora cluster snapshot or
   point-in-time, `pg_dump`/`mysqldump` file, EBS volume snapshot. See the references.
3. The RTO and RPO targets. If none exist, say so and record the measured values as the
   baseline; do not invent targets.
4. The verification set: the key tables (or all tables when small), and two or three queries
   the application depends on, with expected results.
5. Where the evidence record goes (an existing `docs/dr/`, `compliance/` or ops folder, else
   the path the user names).

## Phase 2: Pick the backup (read-only)

List candidate backups with read-only calls and show: identifier, type, creation time,
size, encryption, and for point-in-time the earliest and latest restorable times. Recommend
one (usually the newest automated backup, plus an older one every few drills to prove
retention). The user chooses.

- AWS RDS and Aurora: `references/aws-rds.md`.
- `pg_dump`, `mysqldump`, EBS snapshots: `references/logical-and-volume.md`.

## Phase 3: Plan and ask

Write the plan as a numbered list: every command in order, marked READ, CREATE, WRITE or
DELETE, the target names and tags, the network isolation, the verification queries, the
teardown commands and the expected cost and duration. Pick a drill id
(`<yyyymmdd>-<short>`). Stop and ask for approval of the CREATE steps.

## Phase 4: Restore

1. Before restoring, fingerprint the source at the backup point when possible: for a dump
   taken now, run the fingerprint right before the dump. For a snapshot or point-in-time copy
   the source has moved on, so compare against counts the user accepts (or a fingerprint saved
   when the backup was taken) and treat differences newer than the restore point as expected.
2. Declare **T0** (UTC, to the second) the moment the first CREATE command runs. In a real
   outage T0 is when the failure was declared; in a drill it is the restore start.
3. Run the restore. Poll status with read-only calls (`wait` subcommands or describe calls),
   recording each milestone time: restore started, target available, data loaded.

## Phase 5: Verify

All of these, recorded with their output:

1. **Completeness:** per-table row counts and content checksums, source vs target.
   For Postgres use `scripts/pg-fingerprint.sql` on both sides and `diff` the outputs; for
   other engines see `references/logical-and-volume.md`.
2. **Integrity:** foreign-key orphans on the key relations, invalid indexes, constraint
   checks; for a volume, a filesystem check and the expected files and sizes.
3. **Application health:** the queries the application depends on run and return the
   expected results. If the user wants an app-level check, point a non-production copy of the
   app at the target, never a production one.
4. **Freshness:** the newest write in the restored data (max of a created/updated timestamp).

Any mismatch fails the drill. Record the failure and its cause; a failed drill with a clear
record is still useful evidence and a finding to fix.

## Phase 6: Measure RTO and RPO

- **RTO achieved** = time verification passed minus T0. Break it down: restore to available,
  load, verification. Compare with the target.
- **RPO achieved** = T0 (or the declared failure time) minus the newest write in the restored
  data. For point-in-time restores also record the latest restorable time the service
  reported. Writes lost = rows on the source newer than the restore point, when countable.
- Name what the drill did not include (DNS cutover, app redeploy, cache warm-up, people
  being paged) so the RTO is not overstated.

## Phase 7: Tear down (ask first)

Show the DELETE commands, scoped by the drill's names and tag, and wait for a yes. Skip final
snapshots of the drill target. Delete local dump copies made for the drill. Then confirm with a
read-only list that nothing tagged with the drill id remains, and record the teardown time.

## Phase 8: Evidence record

Write it from `references/evidence-template.md`: scope, backup used, target and isolation,
timeline in UTC, verification results with counts and hashes, RTO and RPO against targets,
deviations and findings with owners, teardown confirmation, and who approved each step. It
maps the drill to HIPAA 45 CFR 164.308(a)(7)(ii)(A), (B) and (D) and SOC 2 A1.2 and A1.3.
`examples/evidence-local-pg-drill.md` shows a finished record.

The record is a working aid for the user's own compliance program. It is not an audit, an
attestation or legal advice, and it says so.

## Rehearse locally first

`scripts/pg-docker-drill.sh` runs the whole drill against two throwaway Postgres containers
with synthetic data and no network: `plan`, `create-source`, `backup`, `create-target`,
`restore`, `verify`, `teardown`, one stage per call so every create and delete is approved.
Use it to try the process, or as the pattern for a real `pg_dump` drill. Needs Docker and bash.
