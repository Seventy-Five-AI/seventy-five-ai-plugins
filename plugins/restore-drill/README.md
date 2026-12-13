# restore-drill

A skill that plans, runs and records a backup restore test, so you know the backup works,
how long recovery takes and how much data you would lose, with a record you can hand to an
auditor.

The `restore-drill` skill walks Claude through:

1. **Scope**: the system, its criticality, the RTO and RPO targets (or "none set", recorded
   as a baseline), the tables and app queries to verify.
2. **Pick the backup** with read-only calls: RDS instance snapshot or point-in-time, Aurora
   cluster snapshot or point-in-time, a `pg_dump` or `mysqldump` file, or an EBS snapshot.
3. **Plan and ask**: every command marked READ, CREATE, WRITE or DELETE, with names, tags,
   network isolation and cost. Nothing is created until you say yes.
4. **Restore** to an isolated target (new `restore-drill-` name, drill tag, private subnets,
   a drill-only security group, no public access), declaring T0 and timing each milestone.
5. **Verify**: per-table row counts and content checksums against the source, foreign-key
   orphans, invalid indexes, the app's own queries, the newest restored write.
6. **Measure** RTO (verification passed minus T0) and RPO (T0 minus the newest restored
   write), and say what the RTO leaves out.
7. **Tear down** after asking, then confirm nothing with the drill tag is left.
8. **Write the evidence record**, mapped to HIPAA 45 CFR 164.308(a)(7)(ii)(A), (B) and (D),
   plus (E) when the system has a criticality rating, and to SOC 2 A1.2 and A1.3.

It never touches the source beyond read-only calls (describe, list, `pg_dump`, `mysqldump`,
SELECT), never prints credentials, and asks before every create and every delete.

## What is in it

| Path | What |
| --- | --- |
| `skills/restore-drill/SKILL.md` | The workflow and ground rules |
| `skills/restore-drill/references/aws-rds.md` | RDS and Aurora: discovery, isolated restore, the Aurora `create-db-instance` step, teardown, leftover check |
| `skills/restore-drill/references/logical-and-volume.md` | `pg_dump`/`pg_restore`, `mysqldump`, EBS snapshot restores and their checks |
| `skills/restore-drill/references/evidence-template.md` | The evidence record template |
| `skills/restore-drill/examples/evidence-local-pg-drill.md` | A finished record from a local rehearsal on synthetic data |
| `skills/restore-drill/scripts/pg-fingerprint.sql` | Read-only row count and md5 per table, for diffing source and target |
| `skills/restore-drill/scripts/pg-docker-drill.sh` | A whole drill against two throwaway Postgres containers with no network |

## Install

```
/plugin install restore-drill@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install restore-drill --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

## Example prompts

- "Run a restore drill on the orders RDS instance from last night's snapshot."
- "Test that we can restore the Aurora cluster to 30 minutes ago and tell me the RTO."
- "We have a nightly pg_dump in S3. Prove it restores and write the HIPAA evidence."
- "Rehearse a restore drill locally so I can see how it works."

## Try it locally

Needs Docker, bash, `diff` and GNU `date` (Linux, WSL or Git Bash; on macOS use coreutils).
Each stage is one call, so you approve every create and delete:

```bash
S=skills/restore-drill/scripts/pg-docker-drill.sh
bash $S plan            # prints the plan, creates nothing
bash $S create-source   # CREATE: source container, synthetic data (10000 accounts, 25000 orders)
bash $S backup          # pg_dump -Fc, then 5 more writes so the RPO is not zero
bash $S create-target   # CREATE: empty target container; declares T0
bash $S restore         # pg_restore --single-transaction
bash $S verify          # fingerprints, health, RTO, RPO; exit code 1 on any mismatch
bash $S teardown        # DELETE: both containers and the dump
```

Work files go to `./restore-drill-work` (set `DRILL_DIR` to change it, `DRILL_IMAGE` for
another Postgres image). Containers run with `--network none` and are labelled
`restore-drill=<id>`; teardown removes only containers with that label.

## Config

None. Your own runbooks, RTO/RPO targets and naming rules take precedence; point Claude at them.

## Limits

- Guidance plus two scripts, not an orchestrator: cloud restores run through your own AWS CLI
  credentials, one approved step at a time. GCP Cloud SQL, Azure, MongoDB and other engines
  follow the same phases but have no command reference here.
- Cloud restores cost money while they run (instance hours, storage, snapshot reads). The plan
  states this; teardown the same day.
- Checksums read every row. On large databases verify key tables in full and compare row
  counts for the rest; the record says which.
- A drill restores data; it does not test DNS cutover, app redeploys or people, unless you add
  those steps. The RTO it reports says what it left out.
- The evidence record is a working aid for your own compliance program. It is not an audit,
  an attestation or legal advice, and it does not reproduce AICPA criteria text.

## Written against

- HIPAA Security Rule 45 CFR 164.308(a)(7), as published (https://www.ecfr.gov/current/title-45/subtitle-A/subchapter-C/part-164/subpart-C/section-164.308)
- AICPA 2017 Trust Services Criteria with revised points of focus (2022), A1.2 and A1.3 (https://www.aicpa-cima.com/resources/download/2017-trust-services-criteria-with-revised-points-of-focus-2022)
- AWS CLI v2 RDS and EC2 command reference, December 2026 (https://docs.aws.amazon.com/cli/latest/reference/rds/)
- PostgreSQL 17 `pg_dump`/`pg_restore` (https://www.postgresql.org/docs/17/app-pgrestore.html); trial run on `postgres:17-alpine`
- MySQL 8.4 `mysqldump` and `CHECKSUM TABLE` (https://dev.mysql.com/doc/refman/8.4/en/mysqldump.html)
