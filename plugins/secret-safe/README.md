# secret-safe

A Claude Code mod that stops Claude from running shell commands that would print a secret into the conversation, and points it to ways of using the secret without printing it.

Before a `Bash` or `PowerShell` call runs, secret-safe reads the command the way the shell would. It splits it into pipelines and simple commands and handles quoting, heredocs, `$(...)` and nested `bash -c` / `pwsh -Command`. Then it blocks the commands whose output would carry a secret:

- reads from secret stores: `aws secretsmanager get-secret-value` / `batch-get-secret-value`, `aws ssm get-parameter --with-decryption`, `aws sts` credentials, `gh auth token`, `gcloud auth print-access-token`, `az account get-access-token`, `kubectl get secret -o yaml`, `vault`, `op read`, `doppler secrets`, `heroku config`, `pass show`, the macOS keychain
- printing secret files: `cat`, `head`, `grep`, `Get-Content` and similar on `.env` and `.env.*` (but not `.env.example`), `.npmrc`, `.netrc`, `.git-credentials`, `~/.aws/credentials`, private keys (`id_rsa`, `*.key`, `*.pem` but not certificates), `.kube/config`
- environment dumps: `env`, `printenv`, `export -p`, `set`, `Get-ChildItem env:`
- printing a secret-named variable (`*_TOKEN`, `*_KEY`, `*_SECRET`, `*_PASSWORD`, `DATABASE_URL`, ...): `echo $GITHUB_TOKEN`, `printenv NPM_TOKEN`, `$env:OPENAI_API_KEY`

The check decides what actually reaches the output, so these pass:

- text that only mentions a command: `echo "do not cat .env"`, `git commit -m "block printenv"`, a heredoc body, `rg "cat .env" docs`
- output that goes somewhere other than the screen: `gh auth token | docker login --password-stdin`, `export GH_TOKEN=$(gh auth token)`, `... > secret.json`, `Get-Content .env | Out-Null`
- variables passed to a program rather than printed: `curl -H "Authorization: Bearer $API_TOKEN" ...`

When it blocks a command, it shows a toast naming what would have been printed (never the value). It tells Claude to resolve the secret at runtime instead: a reference the consuming tool resolves (such as a CloudFormation dynamic reference `{{resolve:secretsmanager:<secret-id>:SecretString:<json-key>}}`), reading the variable inside the program that needs it, or piping the value straight into its consumer.

## Commands

- `/secret-safe`: show whether it is on
- `/secret-safe allow`: let the next blocked command run, once
- `/secret-safe off` / `/secret-safe on`

Only you can run `allow` and `off`, by typing them at the prompt. Claude and other plugins cannot.

## Limits

It is a safety net against accidents, not a sandbox. It does not try to catch a determined workaround such as an inline script (`node -e "console.log(process.env.X_TOKEN)"`), `awk` or `sed` over a secret file, a recursive `grep` that happens to reach a `.env`, or a program that prints a secret on its own. It checks shell commands only. The `Read` tool opening a `.env` file is not blocked. Variable names are matched by convention, so a secret in a variable named `FOO` passes.

## Install

```
/plugin install secret-safe@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install secret-safe --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```
