# Restore drill 20261213-local: HTEST orders database (rehearsal)

> Working record for the organisation's own contingency-plan testing. It is not an audit,
> an attestation or legal advice. This example comes from a rehearsal run of
> `scripts/pg-docker-drill.sh` on synthetic data (HTEST accounts, state ZZ, 555-01xx phones).

| Field | Value |
| --- | --- |
| Drill id | 20261213-local (container id suffix 17215814904) |
| Date (UTC) | 2026-12-13 |
| System / data store | HTEST orders database, PostgreSQL 17 (postgres:17-alpine) |
| Criticality | not yet rated (rehearsal) |
| Owner | Platform team |
| Run by / approved by | On-call engineer / Platform lead |
| Result | PASS |

## Targets and results

| Measure | Target | Achieved | Met? |
| --- | --- | --- | --- |
| RTO | none set | 43.9 s | baseline |
| RPO | none set | 15 s | baseline |

RTO = verification passed minus T0. RPO = T0 minus the newest write in the restored data.
Not included in the RTO: application cutover, DNS, paging. Target container start took
23.1 s of the 43.9 s; the restore itself took 4.5 s.

## Backup used

- Type: pg_dump custom format (`pg_dump -Fc`)
- Identifier: backup.dump, 334,563 bytes (deleted at teardown)
- Backup time (UTC): 2026-12-13T23:22:36Z; dump took 4.0 s
- Encryption: n/a (local rehearsal)
- Retention check: n/a (single rehearsal backup)

## Target and isolation

- Target: container restore-drill-tgt-17215814904, label restore-drill=17215814904
- Network: `--network none` (no network interface besides loopback)
- Public access: none; nothing outside the two drill containers was touched

## Timeline (UTC)

| Time | Step | Approved by |
| --- | --- | --- |
| before 23:22:36 | Plan approved; source container created and seeded (CREATE) | Platform lead |
| 23:22:36 | Source fingerprinted, pg_dump taken; 5 writes made after it | |
| 23:22:45 | T0: target container created (CREATE) | Platform lead |
| 23:23:08 | Target ready | |
| 23:23:14 | pg_restore finished (single transaction) | |
| 23:23:29 | Verification passed | |
| 23:24:33 | Teardown approved and run (DELETE); 0 containers left | Platform lead |

## Verification

| Check | Method | Result |
| --- | --- | --- |
| Row counts and checksums, 2 tables | `pg-fingerprint.sql` on source at backup and on target, `diff` | 2 match, 0 differ |
| Referential integrity | orders without a matching account | 0 orphans |
| Indexes | `pg_index` where not `indisvalid` | 0 invalid |
| Newest restored write | max(orders.created_at) | 2026-12-13 23:22:29.755593+00 |
| Writes lost since backup | source orders newer than the newest restored write | 5 (expected: made after the dump) |

Per-table fingerprint (table | rows | md5):

    public.accounts|10000|62cbbe8ca27c273f29d41f190d8a6160
    public.orders|25000|1962da880b3575ca221dcf0297d03eb4

Negative check: one order was deleted from the target and `verify` re-run; it reported
`fingerprints: MISMATCH`, `public.orders|24999|...`, health FAIL and exit code 1.

## Findings and actions

| # | Finding | Severity | Owner | Due |
| --- | --- | --- | --- | --- |
| 1 | No RTO or RPO targets set for this system; measured values recorded as baseline | Medium | Platform lead | Next planning cycle |
| 2 | Most of the RTO is server start, not restore; keep a warm standby image if the target is under a minute | Low | Platform team | Next drill |

## Mapping

- HIPAA 45 CFR 164.308(a)(7)(ii)(A) data backup plan: the dump restored to an exact copy
  (matching fingerprints).
- HIPAA 164.308(a)(7)(ii)(B) disaster recovery plan: the restore procedure ran and restored
  the data.
- HIPAA 164.308(a)(7)(ii)(D) testing and revision procedures: this drill is the test; findings
  1 and 2 feed the revision.
- SOC 2 A1.2 and A1.3 (2017 Trust Services Criteria, revised points of focus 2022): this
  record and the findings list.

Next drill due: 2027-03-13.
