# migration-review

A read-only review agent for database migrations. It reads each migration in a change, works out
the SQL it will run, names the lock each statement takes on Postgres or MySQL, and returns ranked
findings with `file:line` and a safer rewrite in the same tool's syntax.

It works with Prisma, Rails, Django, Laravel, Alembic, Flyway, Liquibase, Knex and raw SQL, on a
branch, a commit range, staged edits, a PR diff (`gh pr diff`) or files you name. It first learns
the engine and version, how the tool wraps migrations in transactions, and the safe patterns the
repo already uses, then checks for:

| Category | Examples |
| --- | --- |
| Index builds | Postgres `CREATE INDEX` without `CONCURRENTLY` (a `SHARE` lock: writes blocked for the build); `CONCURRENTLY` inside a transaction, where it fails |
| Constraints in one step | `SET NOT NULL`, `ADD FOREIGN KEY`, `ADD CHECK` on an existing table without `NOT VALID` then `VALIDATE CONSTRAINT`; `ADD PRIMARY KEY`/`UNIQUE` without `USING INDEX` |
| Rewrites | `int` to `bigint`, volatile defaults such as `gen_random_uuid()`, MySQL operations that need `ALGORITHM=COPY` |
| Drops and renames without expand/contract | dropping or renaming a column the running code still reads; Prisma's rename that becomes DROP + ADD and loses the data |
| Backfills | whole-table `UPDATE` inside the migration transaction |
| Irreversible steps | no `down`/`downgrade`/`rollback`, Django `RunPython` without `reverse_code`, lossy changes that only a restore can undo |
| Timeouts | Postgres DDL on busy tables with no `lock_timeout` / `statement_timeout`; MySQL with no `lock_wait_timeout` |

Findings are ranked Critical, High, Medium, Low, with the lock mode, what it blocks and for how
long. The report also lists what came back clean and what it assumed (engine version, table size).

## Install

```
/plugin install migration-review@seventy-five-ai
```

## Use

Ask for it in your own words, for example:

- "Is the migration in this branch safe to deploy?"
- "Run migration-review on my branch."
- "Review `db/migrate/20261201_add_status_to_orders.rb` for locking problems; orders has 200M rows."

Claude can also call it on its own after writing a migration and before opening a PR.
Findings give paths relative to the repository root.

## Config

None. The agent's tools are Read, Grep, Glob and Bash, and it is told to run only read-only `git`
and `gh` commands. It never connects to a database or runs migrations. Telling it the engine
version and which tables are large makes the ranking sharper.

## Written against

- PostgreSQL current manual (19), [Explicit Locking](https://www.postgresql.org/docs/current/explicit-locking.html),
  [ALTER TABLE](https://www.postgresql.org/docs/current/sql-altertable.html),
  [CREATE INDEX](https://www.postgresql.org/docs/current/sql-createindex.html),
  [client settings](https://www.postgresql.org/docs/current/runtime-config-client.html) (`lock_timeout`, `statement_timeout`).
  `NOT VALID` on NOT NULL constraints needs Postgres 18 or later; the agent gives the CHECK-constraint
  route for older versions.
- MySQL 8.4 Reference Manual, [Online DDL Operations](https://dev.mysql.com/doc/refman/8.4/en/innodb-online-ddl-operations.html)
  and [Online DDL Performance and Concurrency](https://dev.mysql.com/doc/refman/8.4/en/innodb-online-ddl-performance.html).
- Tool docs for transaction handling: [Prisma customizing migrations](https://www.prisma.io/docs/orm/prisma-migrate/workflows/customizing-migrations),
  [Knex migrations](https://knexjs.org/guide/migrations.html), [Laravel migrations](https://laravel.com/docs/12.x/migrations).

## Limits

- It reads the migration files, not the live database: table sizes, traffic and long-running
  transactions are inferred or taken from you. With no hint it assumes a table is large and busy.
- For ORM calls it infers the SQL the tool will emit; it says when a finding rests on that inference.
- MariaDB, SQL Server, SQLite, CockroachDB and other engines are out of scope; it says so rather than
  applying Postgres or MySQL rules to them.
- It is a model's judgment, not a linter: expect some misses and some false positives. Pair it with
  a linter such as squawk or strong_migrations if you want hard gates.
- It does not edit files, run migrations or comment on PRs.
