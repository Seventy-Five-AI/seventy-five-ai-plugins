import { expect, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { findDestructive, type Ctx } from './detect'

// A fake repo: `status` is what `git status --porcelain` prints, `branch` the checked-out branch.
function ctx(repo: { status?: string; branch?: string; fail?: boolean } = {}, extra: Partial<Ctx> = {}): Ctx & { calls: string[][] } {
  const calls: string[][] = []
  return {
    workspace: '/work/app',
    home: '/home/dev',
    temps: [],
    off: new Set(),
    calls,
    git: async (args, cwd) => {
      calls.push([cwd, ...args])
      if (repo.fail) return { code: 128, out: '' }
      if (args[0] === 'status') return { code: 0, out: repo.status ?? '' }
      if (args[0] === 'rev-parse') return { code: 0, out: `${repo.branch ?? 'feature/x'}\n` }
      if (args[0] === 'symbolic-ref') return { code: 0, out: 'origin/trunk\n' }
      return { code: 0, out: '' }
    },
    ...extra,
  }
}

const rules = async (cmd: string, c: Ctx = ctx(), shell: 'bash' | 'pwsh' = 'bash') => (await findDestructive(cmd, shell, c)).map(f => f.rule)

test('database drops and resets are caught', async () => {
  expect(await rules('psql -h db.example.test -c "DROP TABLE patients"')).toEqual(['sql-drop'])
  expect(await rules('mysql -e "truncate table visits" app')).toEqual(['sql-drop'])
  expect(await rules('sqlite3 dev.db "DROP SCHEMA x"')).toEqual(['sql-drop'])
  expect(await rules("psql app <<'SQL'\nBEGIN;\nDROP DATABASE app;\nSQL")).toEqual(['sql-drop'])
  expect(await rules('psql <<< "TRUNCATE audit"')).toEqual(['sql-drop'])
  expect(await rules('echo "DROP TABLE x;" | psql app')).toEqual(['sql-drop'])
  expect(await rules('cat <<EOF | mysql app\nDROP TABLE x;\nEOF')).toEqual(['sql-drop'])
  expect(await rules('docker compose exec db psql -U app -c "DROP TABLE x"')).toEqual(['sql-drop'])
  expect(await rules('PGPASSWORD=x psql -c "drop   table x"')).toEqual(['sql-drop'])
  expect(await rules('npx prisma migrate reset --force')).toEqual(['prisma-reset'])
  expect(await rules('pnpm --filter db exec prisma db push --force-reset')).toEqual(['prisma-reset'])
  expect(await rules('prisma db push --accept-data-loss')).toEqual(['prisma-accept-data-loss'])
})

test('cloud deletes are caught', async () => {
  expect(await rules('aws rds delete-db-instance --db-instance-identifier db1 --skip-final-snapshot')).toEqual(['rds-skip-final-snapshot'])
  expect(await rules('aws --profile dev rds delete-db-cluster --db-cluster-identifier c1 --skip-final-snapshot')).toEqual(['rds-skip-final-snapshot'])
  expect(await rules('aws cloudformation delete-stack --stack-name app')).toEqual(['cloudformation-delete-stack'])
  expect(await rules('aws s3 rb s3://htest-bucket --force')).toEqual(['s3-destroy'])
  expect(await rules('aws s3 rm s3://htest-bucket/logs --recursive')).toEqual(['s3-destroy'])
  expect(await rules('npx cdk destroy --all')).toEqual(['cdk-destroy'])
  expect(await rules('terraform -chdir=infra destroy -auto-approve')).toEqual(['terraform-destroy'])
  expect(await rules('terraform apply -destroy')).toEqual(['terraform-destroy'])
  expect(await rules('bash -c "cd infra && tofu destroy"')).toEqual(['terraform-destroy'])
  expect(await rules('pwsh -Command "aws cloudformation delete-stack --stack-name x"')).toEqual(['cloudformation-delete-stack'])
})

test('git: force-push to the default branch, reset --hard and clean over uncommitted work', async () => {
  expect(await rules('git push --force origin main')).toEqual(['git-force-push'])
  expect(await rules('git push -f origin HEAD:master')).toEqual(['git-force-push'])
  expect(await rules('git push origin +trunk')).toEqual(['git-force-push']) // the remote's default branch
  expect(await rules('git push --force-with-lease origin main')).toEqual(['git-force-push'])
  expect(await rules('git push -f', ctx({ branch: 'main' }))).toEqual(['git-force-push'])
  expect(await rules('git push --force --all origin')).toEqual(['git-force-push'])

  const dirty = ctx({ status: ' M src/a.ts\n M src/b.ts\n' })
  const found = await findDestructive('git reset --hard', 'bash', dirty)
  expect(found.map(f => f.rule)).toEqual(['git-reset-hard'])
  expect(found[0]?.what).toContain('2 tracked files')
  expect(dirty.calls[0]).toEqual(['/work/app', 'status', '--porcelain', '--untracked-files=no'])

  const untracked = ctx({ status: '?? notes.md\n?? src/new.ts\n' })
  expect(await rules('git clean -fdx', untracked)).toEqual(['git-clean'])
  const scoped = ctx({ status: '?? build/x\n' })
  await findDestructive('git -C sub clean -fd build', 'bash', scoped)
  expect(scoped.calls[0]).toEqual(['/work/app/sub', 'status', '--porcelain', '--untracked-files=all', '--', 'build'])
  const unsure = await findDestructive('git reset --hard', 'bash', ctx({ fail: true })) // could not check: ask
  expect(unsure.map(f => [f.rule, f.unsure])).toEqual([['git-reset-hard', true]])
  expect(found[0]?.unsure).toEqual(undefined)
})

test('rm -rf on a root, home or outside the workspace is caught', async () => {
  for (const cmd of ['rm -rf /', 'rm -rf /*', 'rm -rf ~', 'rm -fr "$HOME"', 'sudo rm -r -f /etc', 'rm -rf ../other-repo', 'rm -rf .', 'cd .. && rm -rf app'])
    expect([cmd, await rules(cmd)]).toEqual([cmd, ['rm-rf']])
  const win = ctx({}, { workspace: 'D:\\work\\app', home: 'D:\\home\\dev' })
  expect(await rules('rm -rf /c/', win)).toEqual(['rm-rf'])
  expect(await rules('Remove-Item -Recurse -Force C:\\', win, 'pwsh')).toEqual(['rm-rf'])
  expect(await rules('Remove-Item -Path ..\\other -Recurse', win, 'pwsh')).toEqual(['rm-rf'])
  expect(await rules('rm -rf D:/Work/App/dist', win)).toEqual([]) // same path, other case
  expect(await rules('Remove-Item -Recurse .\\node_modules', win, 'pwsh')).toEqual([])
})

test('false positives: mentions, previews, feature branches and safe paths pass', async () => {
  for (const ok of [
    "grep -rn 'DROP TABLE' migrations",
    'echo "DROP TABLE x; TRUNCATE y"',
    'git commit -m "guard against DROP TABLE and rm -rf /"',
    "git commit -F - <<'EOF'\nrm -rf /\ngit push --force origin main\nprisma migrate reset\nEOF",
    'psql -c "SELECT * FROM drop_tables_log"',
    'psql -f migrations/001.sql',
    'prisma migrate dev --create-only',
    'prisma db push',
    'aws rds delete-db-instance --db-instance-identifier db1 --final-db-snapshot-identifier db1-final',
    'aws cloudformation describe-stacks',
    'aws s3 rm s3://htest-bucket/logs --recursive --dryrun',
    'aws s3 rm s3://htest-bucket/one.txt',
    'cdk diff',
    'terraform plan -destroy',
    'git push --force-with-lease origin feature/login',
    'git push -f origin fix/typo',
    'git push origin main',
    'git push -u origin feature/x',
    'git push origin :old-branch',
    'git clean -n -fdx',
    'rm -rf node_modules dist',
    'rm -rf ./build/*',
    'rm -rf /tmp/htest-cache',
    'rm -rf "$BUILD_DIR"',
    'rm -f /etc/hosts.bak',
    'ls /',
  ])
    expect([ok, await rules(ok)]).toEqual([ok, []])
  // A clean tree: reset --hard and clean lose nothing.
  expect(await rules('git reset --hard origin/main', ctx({ status: '' }))).toEqual([])
  expect(await rules('git clean -fdx', ctx({ status: ' M tracked.ts\n' }))).toEqual([])
  expect(await rules('git push --force', ctx({ branch: 'feature/x' }))).toEqual([])
})

test('disabled rules stay quiet', async () => {
  expect(await rules('cdk destroy', ctx({}, { off: new Set(['cdk-destroy']) }))).toEqual([])
  expect(await rules('rm -rf / && cdk destroy', ctx({}, { off: new Set(['cdk-destroy']) }))).toEqual(['rm-rf'])
})

function world(on: On, status: string) {
  on('session.cwd', () => ({ value: '/work/app' }))
  on('env.get', () => ({ value: undefined }))
  on('process.run', (_, e) => ({
    value: { exitCode: 0, stdout: e.argv[1] === 'status' ? status : 'feature/x\n', stderr: '', isStdoutTruncated: false, isStderrTruncated: false },
  }))
}

test('a sure finding is a deny with the reason, the safer way and how to run it yourself; other calls keep their verdict', async ($, on) => {
  world(on, ' M a.ts\n')
  on('tool.check', () => ({ decision: 'allow' }))

  const drop = await $.tool.check({ tool: 'Bash', input: { command: 'psql -c "DROP TABLE x"' } })
  expect(drop.decision).toEqual('deny')
  expect(drop.reason).toContain('DROP TABLE through psql')
  expect(drop.reason).toContain('Safer: back it up first')
  expect(drop.reason).toContain('`! psql -c "DROP TABLE x"`')
  expect(drop.reason).toContain('disabledRules')

  const reset = await $.tool.check({ tool: 'PowerShell', input: { command: 'git reset --hard' } })
  expect(reset.decision).toEqual('deny')
  expect(reset.reason).toContain('git stash push')

  expect((await $.tool.check({ tool: 'Bash', input: { command: 'ls -la' } })).decision).toEqual('allow')
  expect((await $.tool.check({ tool: 'Bash', input: { command: "grep 'DROP TABLE' x.sql" } })).decision).toEqual('allow')
  expect((await $.tool.check({ tool: 'Read', input: { file_path: '/' } })).decision).toEqual('allow')
})

// The mode reaches the hook as the verdict beneath: allow (bypass, an allow rule, acceptEdits),
// ask (default, auto before its classifier). A sure finding is a deny under every one.
for (const beneath of ['allow', 'ask'] as const)
  test(`a sure finding is a deny when the verdict beneath is ${beneath}`, async ($, on) => {
    world(on, '')
    on('tool.check', () => ({ decision: beneath }))
    for (const command of ['rm -rf ../old-checkout', 'npx cdk destroy', 'git push --force origin main'])
      expect([command, (await $.tool.check({ tool: 'Bash', input: { command } })).decision]).toEqual([command, 'deny'])
    expect((await $.tool.check({ tool: 'Bash', input: { command: 'rm -rf node_modules' } })).decision).toEqual(beneath)
  })

test('when git status fails it cannot tell what is lost, so it asks instead', async ($, on) => {
  on('session.cwd', () => ({ value: '/work/app' }))
  on('env.get', () => ({ value: undefined }))
  on('process.run', () => ({ value: { exitCode: 128, stdout: '', stderr: 'not a repo', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('tool.check', () => ({ decision: 'allow' }))
  const reset = await $.tool.check({ tool: 'Bash', input: { command: 'git reset --hard' } })
  expect(reset.decision).toEqual('ask')
  expect(reset.reason).toContain('could not check')
  // A sure finding beside it still blocks the line.
  expect((await $.tool.check({ tool: 'Bash', input: { command: 'git reset --hard && cdk destroy' } })).decision).toEqual('deny')
})

test('a deny beneath stays a deny', async ($, on) => {
  world(on, '')
  on('tool.check', () => ({ decision: 'deny', reason: 'blocked by rule' }))
  expect((await $.tool.check({ tool: 'Bash', input: { command: 'cdk destroy' } })).decision).toEqual('deny')
})

test('userConfig turns single rules off', { options: { disabledRules: 'cdk-destroy, sql-drop' } }, async ($, on) => {
  world(on, '')
  on('tool.check', () => ({ decision: 'allow' }))
  expect((await $.tool.check({ tool: 'Bash', input: { command: 'npx cdk destroy' } })).decision).toEqual('allow')
  expect((await $.tool.check({ tool: 'Bash', input: { command: 'terraform destroy' } })).decision).toEqual('deny')
})
