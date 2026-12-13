import { expect, test } from 'claude-code/testing'

import { findSecretPrints, isSecretFile, isSecretName } from './detect'

const bash = (c: string) => findSecretPrints(c, 'bash')
const pwsh = (c: string) => findSecretPrints(c, 'pwsh')

test('commands that print a secret are found, named without a value', () => {
  expect(bash('aws secretsmanager get-secret-value --secret-id app/db')).toEqual(['a Secrets Manager secret value'])
  expect(bash('aws --profile dev secretsmanager batch-get-secret-value --secret-id-list a b')).toEqual(['a Secrets Manager secret value'])
  expect(bash('aws secretsmanager get-secret-value --secret-id x | jq -r .SecretString')).toEqual(['a Secrets Manager secret value'])
  expect(bash('aws ssm get-parameter --name /app/key --with-decryption')).toEqual(['a decrypted SSM parameter'])
  expect(bash('cat .env')).toEqual(['the file .env'])
  expect(bash('head -n 3 ./app/.env.production')).toEqual(['the file .env.production'])
  expect(bash('cat ~/.aws/credentials')).toEqual(['the file credentials'])
  expect(bash('cat < .env')).toEqual(['the file .env'])
  expect(bash('ls && cat .env.local')).toEqual(['the file .env.local'])
  expect(bash('grep -i TOKEN .env')).toEqual(['the file .env'])
  expect(bash('sudo cat /srv/app/.env')).toEqual(['the file .env'])
  expect(bash('FOO=1 cat id_ed25519')).toEqual(['the file id_ed25519'])
  expect(bash('printenv')).toEqual(['the whole environment'])
  expect(bash('env | grep AWS')).toEqual(['the whole environment'])
  expect(bash('printenv GITHUB_TOKEN')).toEqual(['the value of GITHUB_TOKEN'])
  expect(bash('echo $OPENAI_API_KEY')).toEqual(['the value of OPENAI_API_KEY'])
  expect(bash('echo "token=${NPM_TOKEN}"')).toEqual(['the value of NPM_TOKEN'])
  expect(bash('echo $(gh auth token)')).toEqual(['a GitHub token'])
  expect(bash('gh auth token')).toEqual(['a GitHub token'])
  expect(bash('echo "$(cat .env)"')).toEqual(['the file .env'])
  expect(bash('bash -c "cat .env"')).toEqual(['the file .env'])
  expect(bash('echo $DB_PASSWORD >&2')).toEqual(['the value of DB_PASSWORD'])
  expect(pwsh('Get-Content .env')).toEqual(['the file .env'])
  expect(pwsh('type C:\\proj\\.env')).toEqual(['the file .env'])
  expect(pwsh('$env:GITHUB_TOKEN')).toEqual(['the value of GITHUB_TOKEN'])
  expect(pwsh('Write-Output $env:AWS_SECRET_ACCESS_KEY')).toEqual(['the value of AWS_SECRET_ACCESS_KEY'])
  expect(pwsh('gci env:')).toEqual(['the whole environment'])
  expect(pwsh("[Environment]::GetEnvironmentVariable('STRIPE_SECRET_KEY')")).toEqual(['the value of STRIPE_SECRET_KEY'])
})

test('quoted, echoed, captured or piped-away text passes', () => {
  for (const ok of [
    'echo "aws secretsmanager get-secret-value is blocked now"',
    'git commit -m "block cat .env and printenv GITHUB_TOKEN"',
    "git commit -F - <<'EOF'\ncat .env\nprintenv\naws secretsmanager get-secret-value\nEOF\ngit log -1",
    "echo '$GITHUB_TOKEN'",
    'echo "\\$GITHUB_TOKEN"',
    'cat .env.example',
    'cat README.md',
    'aws secretsmanager describe-secret --secret-id x',
    'aws secretsmanager get-secret-value --secret-id x > secret.json',
    'gh auth token | docker login ghcr.io -u me --password-stdin',
    'export GH_TOKEN=$(gh auth token)',
    'CONF="$(cat .env)" node app.js',
    'curl -H "Authorization: Bearer $API_TOKEN" https://example.com',
    'printenv PATH',
    'echo $HOME $PWD $AWS_ACCESS_KEY_ID',
    'test -n "$GITHUB_TOKEN" && echo set',
    'rg "cat .env" docs',
    'grep -rn "process.env.API_KEY" src',
    'cat .env | wc -l',
  ])
    expect([ok, bash(ok)]).toEqual([ok, []])
  expect(pwsh("Write-Output 'Use $env:GITHUB_TOKEN'")).toEqual([])
  expect(pwsh('Get-Content .env | Out-Null')).toEqual([])
  expect(pwsh('gci env:PATH')).toEqual([])
})

test('names and files', () => {
  for (const n of ['GITHUB_TOKEN', 'AWS_SECRET_ACCESS_KEY', 'DB_PASSWORD', 'DATABASE_URL', 'GH_PAT', 'SENTRY_DSN']) expect([n, isSecretName(n)]).toEqual([n, true])
  for (const n of ['PATH', 'PWD', 'HOME', 'AWS_ACCESS_KEY_ID', 'API_KEY_FILE', 'TOKEN_URL', 'BYPASS']) expect([n, isSecretName(n)]).toEqual([n, false])
  for (const f of ['.env', 'prod.env', '.envrc', '.npmrc', 'server.key', 'deploy.pem', '.kube/config']) expect([f, isSecretFile(f)]).toEqual([f, true])
  for (const f of ['.env.example', '.env.sample', 'fullchain.pem', 'id_rsa.pub', 'env.ts', 'config']) expect([f, isSecretFile(f)]).toEqual([f, false])
})

test('a shell command that prints a secret is denied without its value; others run', async ($, on) => {
  const ran: string[] = []
  on('tool.call', (_, e) => {
    ran.push(e.tool)
    return { result: {} }
  })

  const blocked = await $.tool.call({ tool: 'Bash', command: 'aws secretsmanager get-secret-value --secret-id app/db' })
  expect(blocked.deny).toContain('a Secrets Manager secret value')
  expect(blocked.deny).toContain('{{resolve:secretsmanager:')
  expect(blocked.deny).not.toContain('app/db')
  expect((await $.tool.call({ tool: 'PowerShell', command: 'Get-Content .env' })).deny).toContain('the file .env')
  expect(ran).toEqual([])

  await $.tool.call({ tool: 'Bash', command: 'echo "do not cat .env"' })
  await $.tool.call({ tool: 'Read', file_path: 'README.md' })
  expect(ran).toEqual(['Bash', 'Read'])
})

test('a command the person allows runs once; the model cannot allow or turn it off', async ($, on) => {
  on('tool.call', () => ({ result: {} }))
  const call = () => $.tool.call({ tool: 'Bash', command: 'cat .env' })
  const presentation = { isFullscreen: false, columns: 120 }
  const run = (args: string, kind: 'sdk' | 'composer') => $.command.run({ command: 'secret-safe', args, origin: { kind }, presentation })

  expect((await run('allow', 'sdk')).text).toContain('only you')
  expect((await run('off', 'sdk')).text).toContain('only you')
  expect((await call()).deny).toContain('.env')

  await run('allow', 'composer')
  expect((await call()).deny).toBeUndefined()
  expect((await call()).deny).toContain('.env')

  await run('off', 'composer')
  expect((await call()).deny).toBeUndefined()
})
