# Restore drill evidence record: template

Fill every field; write "not done" or "n/a" with a reason rather than leaving one out. Counts,
hashes and times only: never paste rows, credentials or connection strings.

```markdown
# Restore drill <drill-id>: <system>

> Working record for the organisation's own contingency-plan testing. It is not an audit,
> an attestation or legal advice.

| Field | Value |
| --- | --- |
| Drill id | <yyyymmdd-short> |
| Date (UTC) | <yyyy-mm-dd> |
| System / data store | <name>, <engine and version> |
| Criticality | <tier from the criticality analysis, or "not yet rated"> |
| Owner | <role or team> |
| Run by / approved by | <role> / <role> |
| Result | PASS or FAIL |

## Targets and results

| Measure | Target | Achieved | Met? |
| --- | --- | --- | --- |
| RTO | <minutes, or "none set"> | <minutes:seconds> | <yes/no/baseline> |
| RPO | <minutes, or "none set"> | <seconds or minutes> | <yes/no/baseline> |

RTO = verification passed minus T0. RPO = T0 (or declared failure time) minus the newest
write in the restored data. Not included in the RTO: <DNS cutover, app redeploy, paging, ...>.

## Backup used

- Type: <RDS snapshot | RDS point-in-time | Aurora snapshot | Aurora point-in-time | pg_dump | mysqldump | EBS snapshot>
- Identifier: <snapshot id or file name and sha256>
- Backup time / restore point (UTC): <time>; latest restorable time at T0: <time or n/a>
- Encryption: <yes, key alias | no>
- Retention check: <oldest backup available and whether it meets the retention policy>

## Target and isolation

- Target: <name>, tags/labels <restore-drill=<drill-id>>
- Network: <private subnets, drill security group with inbound only from verifier | --network none>
- Public access: <off>; deletion protection: <off, for teardown>
- Same controls as the source for sensitive data: <encryption, access, logging>

## Timeline (UTC)

| Time | Step | Approved by |
| --- | --- | --- |
| <t> | Plan approved | <role> |
| <t> | T0: restore started (CREATE) | <role> |
| <t> | Target available | |
| <t> | Data loaded | |
| <t> | Verification passed / failed | |
| <t> | Teardown approved and run (DELETE) | <role> |
| <t> | Nothing left with the drill tag (checked) | |

## Verification

| Check | Method | Result |
| --- | --- | --- |
| Row counts and checksums, <n> tables | <pg-fingerprint.sql diff, COUNT(*) + CHECKSUM TABLE, sha256 manifest> | <n match / n differ> |
| Referential integrity | <orphan queries on key relations> | <0 orphans> |
| Indexes and constraints | <invalid index query, constraint check> | <0 invalid> |
| Application queries | <named queries> | <expected results returned> |
| Newest restored write | max(<timestamp column>) | <time> |
| Writes lost since restore point | <count on source newer than restore point> | <n> |

Per-table fingerprint (table | rows | md5):

    <paste the fingerprint output>

## Findings and actions

| # | Finding | Severity | Owner | Due |
| --- | --- | --- | --- | --- |
| 1 | <e.g. RTO over target because instance class is too small> | | | |

## Mapping

- HIPAA 45 CFR 164.308(a)(7)(ii)(A) data backup plan: the backup above exists and is
  retrievable as an exact copy (verification table).
- HIPAA 164.308(a)(7)(ii)(B) disaster recovery plan: the restore procedure was run and
  restored the data.
- HIPAA 164.308(a)(7)(ii)(D) testing and revision procedures: this drill is the periodic test;
  findings feed the plan revision.
- HIPAA 164.308(a)(7)(ii)(E) criticality analysis: the criticality row above (if rated).
- SOC 2 A1.2 (backup and recovery infrastructure) and A1.3 (recovery plan testing), 2017 Trust
  Services Criteria with revised points of focus (2022): this record and the findings list.

Next drill due: <date, per the organisation's testing schedule>.
```
