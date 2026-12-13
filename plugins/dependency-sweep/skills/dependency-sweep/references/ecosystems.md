# Commands per ecosystem

Checked against each tool's own docs or `--help` (versions in the plugin README). Flags drift
between releases: if a command errors, read `<tool> <command> --help` before trying another.

## Node

### npm

| Purpose | Command |
| --- | --- |
| Outdated (root and configured workspaces, direct deps) | `npm outdated --json` |
| One workspace | `npm outdated --json --workspace <name>` |
| Include transitive deps | `npm outdated --json --all` |
| Patch/minor within ranges | `npm update` (or `npm update <pkg> ...`) |
| Move to a version outside the range | `npm install <pkg>@<version>` (`-D` for dev deps; `-w <name>` for a workspace) |
| Frozen install | `npm ci` |
| Where a package comes from | `npm ls <pkg>`, `npm explain <pkg>` |
| Release notes link | `npm view <pkg> repository.url homepage` |

`npm outdated --json` maps each package to `current`, `wanted` (highest version that satisfies
the range in `package.json`), `latest` (the registry's `latest` tag), `dependent` and
`location`. In a workspace repo the same package can appear once per dependent workspace.
`npm outdated` exits 1 when anything is outdated; that is not an error.

A target outside the range (`wanted` < `latest`) needs `npm install <pkg>@<version>` and
changes the range in `package.json`; `npm update` alone will not cross it.

### pnpm

| Purpose | Command |
| --- | --- |
| Outdated, every workspace | `pnpm outdated -r --format json` |
| In-range only | `pnpm outdated -r --compatible` |
| One workspace | `pnpm outdated --filter <selector>` |
| Patch/minor within ranges | `pnpm update -r` |
| Cross ranges | `pnpm update -r --latest <pkg>` or `pnpm add <pkg>@<version> --filter <selector>` |
| Frozen install | `pnpm install --frozen-lockfile` |

Keep `workspace:` protocol entries as they are; they are internal packages, not upgrades.

### Yarn

Classic (1.x): `yarn outdated` (table; exits non-zero when outdated), `yarn upgrade` (in
range), `yarn upgrade <pkg> --latest` (cross range), frozen install
`yarn install --frozen-lockfile`.

Modern (2+, `.yarnrc.yml` present): there is no `yarn outdated`. Use `yarn info <pkg>` or
`npm view <pkg> version` per package for the latest version, `yarn up <pkg>@<version>` to
move, `yarn upgrade-interactive` only when a human drives it, and frozen install
`yarn install --immutable`.

## Python

### pip (requirements files)

| Purpose | Command |
| --- | --- |
| Outdated in the active environment | `pip list --outdated --format=json` |
| Upgrade | edit the pin in `requirements*.txt`, then `pip install -r requirements.txt` in a fresh venv |

If the repo uses `pip-tools` (`requirements.in` + compiled `requirements.txt`), change the
`.in` file and recompile with the repo's command; never hand-edit the compiled file.
`pip list --outdated` reports the environment, not the files: build the venv from the files
first.

### uv

| Purpose | Command |
| --- | --- |
| Outdated | `uv tree --outdated` (project) or `uv pip list --outdated --format json` (environment) |
| One package in the lockfile | `uv lock --upgrade-package <pkg>` (`-P <pkg>`) |
| Everything allowed by the constraints | `uv lock --upgrade` |
| Cross a constraint | edit `pyproject.toml` (or `uv add "<pkg>>=<version>"`), then `uv lock` |
| Frozen install | `uv sync --locked` |

### Poetry

| Purpose | Command |
| --- | --- |
| Outdated, direct deps | `poetry show --outdated --top-level` |
| Preview in-range updates | `poetry update --dry-run` |
| In-range updates, lockfile only | `poetry update --lock` |
| Cross a constraint | `poetry add <pkg>@latest` or `poetry add "<pkg>@^<version>"` |
| Install from the lock | `poetry install` |

## PHP: Composer

| Purpose | Command |
| --- | --- |
| Outdated, direct deps | `composer outdated --direct --format=json` |
| Majors only / minors only / patches only | `--major-only`, `--minor-only`, `--patch-only` |
| Preview | `composer update <pkg> --dry-run` |
| Update a package and its dependencies | `composer update <pkg> --with-dependencies` (`-w`; `-W` also allows root requirements) |
| Cross a constraint | `composer require <pkg>:^<version>` |
| Install from the lock | `composer install` |

Rector is the usual codemod for PHP and framework upgrades when the project already uses it.

## Go

| Purpose | Command |
| --- | --- |
| Outdated modules | `go list -m -u -json all` (the `Update` field holds the newer version) |
| Patch updates | `go get -u=patch ./...` |
| Minor/patch updates | `go get -u ./...` |
| One module | `go get <module>@<version>` |
| Tidy after every change | `go mod tidy` |
| Verify | `go mod verify`, `go build ./...`, `go vet ./...`, `go test ./...` |

A Go major version above 1 is a different module path (`example.com/mod/v2`), so `go list -u`
does not report it. Check the module's releases for a `/vN` path, then change the import paths
(and `go.mod`) as one major group. In a multi-module repo (several `go.mod` or a `go.work`),
run per module.

## Rust: Cargo

| Purpose | Command |
| --- | --- |
| Preview semver-compatible lockfile updates | `cargo update --dry-run` |
| Apply them | `cargo update` (or `cargo update <crate>`) |
| Pin one crate to an exact version | `cargo update <crate> --precise <version>` |
| Latest published version of a crate | `cargo info <crate>` |
| Cross a major | edit the requirement in `Cargo.toml`, then `cargo update <crate>` |
| Verify | `cargo build --locked`, `cargo clippy`, `cargo test` |

Cargo has no stable built-in "outdated" listing of majors; compare each direct dependency's
requirement in `Cargo.toml` with `cargo info <crate>`. The third-party `cargo-outdated` is
fine if the repo already uses it. For `0.x` crates, a minor bump (`0.4` -> `0.5`) is breaking
under Cargo's rules: treat it as a major group.

## Semver quirks that change the grouping

- `0.x`: a minor bump is breaking (npm caret ranges and Cargo both treat `^0.4` as `<0.5`).
- Pre-releases (`-beta`, `-rc`) are never part of a sweep unless the user asks.
- A package that publishes a new major under a new name (for example a scoped rename) is a
  migration, not an upgrade; list it as a follow-up.
- Type packages (`@types/*`) follow their runtime package's major, not their own cadence:
  group them with the runtime package.
