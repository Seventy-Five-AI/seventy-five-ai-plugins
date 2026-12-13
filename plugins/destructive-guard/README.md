# destructive-guard

A Claude Code mod that stops Claude before it runs a shell command that cannot be undone, asks you first, and names the safer way to do the same job.

Before a `Bash` or `PowerShell` call runs, destructive-guard reads the command the way the shell would. It splits it into pipelines and simple commands and handles quoting, heredocs, here-strings, `$(...)`, `cd` earlier in the line, and nested `bash -c` / `pwsh -Command` / `eval` (the same parser approach as the secret-safe mod). When a command matches a rule, the call goes to you as a permission question with the reason. It is an ask, not a hard block: you can still let it run. Your allow rules, auto mode and bypass mode do not skip the question. Where nobody can be asked (a headless `claude -p` run, a background subagent), the call is refused and Claude reads the same reason.

| Rule id | Asks before | Safer way it names |
| --- | --- | --- |
| `sql-drop` | `DROP DATABASE`, `DROP TABLE`, `DROP SCHEMA` or `TRUNCATE` sent to `psql`, `mysql`, `mariadb` or `sqlite3` as an argument (`-c`, `-e`), a heredoc or here-string, or piped in from `echo`/`printf`/`cat`; also through `docker`/`podman`/`kubectl exec` | back up first (`pg_dump`, `mysqldump`, `sqlite3 .backup`) and check the host and database |
| `prisma-reset` | `prisma migrate reset`, `prisma db push --force-reset` (also through `npx`, `pnpm`, `yarn`, `bun`) | add a migration (`prisma migrate dev --create-only`), reset only a local dev database |
| `prisma-accept-data-loss` | `prisma db push --accept-data-loss` | a reviewed migration that keeps the data |
| `rds-skip-final-snapshot` | `aws rds delete-db-instance` / `delete-db-cluster` with `--skip-final-snapshot` | `--final-db-snapshot-identifier <name>` instead |
| `cloudformation-delete-stack` | `aws cloudformation delete-stack` | `describe-stack-resources` first, `DeletionPolicy: Retain` or `Snapshot`, termination protection |
| `s3-destroy` | `aws s3 rb --force`, `aws s3 rm --recursive` (not with `--dryrun`) | `--dryrun` first, bucket versioning |
| `cdk-destroy` | `cdk destroy` | `cdk diff`, `RemovalPolicy.RETAIN` / `SNAPSHOT` |
| `terraform-destroy` | `terraform destroy`, `terraform apply -destroy`, and the same for `tofu` | `plan -destroy`, `-target`, `prevent_destroy` |
| `git-force-push` | `git push --force`, `-f`, `--force-with-lease` or a `+refspec` to `main`, `master` or the remote's default branch, or with `--all`/`--mirror` | a feature branch and a pull request |
| `git-reset-hard` | `git reset --hard` when tracked files have uncommitted changes (it runs `git status` to check) | `git stash push` first |
| `git-clean` | `git clean -f` (`-fd`, `-fdx`, ...) when there are untracked files git has no copy of | `git clean -n` with the same flags, or `git stash push --include-untracked` |
| `rm-rf` | a recursive `rm` (or `Remove-Item -Recurse`, `rd`, `del`) of `/`, a drive root, your home folder, the whole workspace, or a path outside the workspace | delete the exact folder inside the workspace, or move it aside first |

The list is kept short on purpose, so it asks rarely. These pass without a question:

- text that only mentions a command: `grep -rn 'DROP TABLE' migrations`, `echo "rm -rf /"`, a commit message or heredoc body
- previews and safe forms: `terraform plan -destroy`, `cdk diff`, `aws s3 rm ... --recursive --dryrun`, `git clean -n`, `prisma migrate dev --create-only`, an RDS delete that keeps a final snapshot
- `git push --force-with-lease` (or `--force`) to a feature branch, a plain `git push origin main`
- `git reset --hard` and `git clean -fdx` on a tree with nothing uncommitted
- `rm -rf node_modules`, `rm -rf ./build/*` and other paths inside the workspace, and paths under a temporary folder (`/tmp`, `$TMPDIR`, `%TEMP%`)

## Settings

`disabledRules`: a comma-separated list of rule ids from the table that should stop asking, for example `cdk-destroy, terraform-destroy` on a sandbox account you tear down daily. Set it when you install the plugin, or later in the plugin's config. Empty (the default) keeps every rule on.

## Example

Claude tries `rm -rf ../old-checkout` from your project folder. Instead of running it, Claude Code asks you:

> destructive-guard: This command recursively deletes ../old-checkout (outside the workspace /home/you/project). Safer: delete only the exact folder you mean, inside the workspace, or move it aside first (mv it to a temporary folder) and delete it once nothing is missed. (rule rm-rf) This cannot be undone, so it needs your go-ahead.

## Limits

It is a safety net against accidents, not a sandbox, and it does not try to catch a determined workaround. It does not read SQL files (`psql -f drop.sql`), npm scripts (`npm run db:reset`), `Makefile` targets or programs that delete on their own, and it does not cover `dropdb`, `find -delete`, `xargs rm` or commands run over `ssh`. A path built from a variable it cannot read (`rm -rf "$BUILD_DIR"`) passes. "The workspace" is the folder the session started in; extra working directories you added count as outside it. Default-branch detection reads `refs/remotes/<remote>/HEAD`, so a clone that never set it falls back to `main` and `master`. It checks the `Bash` and `PowerShell` tools only.

Written and tested against Claude Code 2.1.346. Command facts checked against the official references: [AWS CLI `rds delete-db-cluster`](https://docs.aws.amazon.com/cli/latest/reference/rds/delete-db-cluster.html), [AWS CLI `s3 rm`](https://docs.aws.amazon.com/cli/latest/reference/s3/rm.html), [Prisma CLI reference](https://www.prisma.io/docs/orm/reference/prisma-cli-reference), [Terraform `destroy`](https://developer.hashicorp.com/terraform/cli/commands/destroy).

## Install

```
/plugin install destructive-guard@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install destructive-guard --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```
