---
name: inferno-runner
description: Use when asked to run ONC Inferno tests (US Core, the ONC (g)(10) Standardized API certification kit, Bulk Data Access, SMART App Launch, TLS) against a FHIR server locally; to "run Inferno", "check US Core conformance", "dry-run (g)(10)", or "re-run the failing Inferno groups"; or to explain and fix Inferno failures. Starts the official test kit in Docker, drives it through Inferno's JSON API with a bundled script, groups failures by test group and requirement, points each failure at the server code that serves it, and re-runs only the failing groups.
allowed-tools: Bash(node "${CLAUDE_SKILL_DIR}/scripts/inferno-run.mjs" *)
---

# Run Inferno test kits locally and fix what fails

Inferno is the open-source FHIR testing framework that ONC uses for certification. Each test kit
is a Ruby app that runs in Docker and exposes a web UI and a JSON API at `http://localhost`.
This skill starts a kit, runs groups through the API with the bundled script, and turns the
results into a fix list tied to the user's code.

Written against Inferno core 1.5/1.6, US Core Test Kit 1.2.1, (g)(10) Test Kit 8.1.1 and
Bulk Data Test Kit 0.14.0. Check the kit's latest release before cloning; suite ids and
options change between versions, and the `suites` and `groups` commands show the live ones.

## 1. Pick the kit

| Goal | Repo (clone a release tag) | Suite ids |
| --- | --- | --- |
| US Core server conformance | `github.com/inferno-framework/us-core-test-kit` | `us_core_v311` ... `us_core_v610`, `us_core_v700`, `us_core_v800` |
| ONC (g)(10) certification dry run | `github.com/onc-healthit/onc-certification-g10-test-kit` | `g10_certification` |
| Bulk Data `$export` | `github.com/inferno-framework/bulk-data-test-kit` | `bulk_data_v101`, `bulk_data_v200` |

The US Core kit also ships the SMART App Launch (`smart`, `smart_stu2`, `smart_stu2_2`) and
`tls` suites. The (g)(10) kit bundles US Core, SMART, Bulk Data and TLS tests in one suite with
options `us_core_version` (`us_core_6` / `us_core_7`), `smart_app_launch_version`
(`smart_app_launch_2` / `smart_app_launch_2_2`) and `multi_patient_version`
(`multi_patient_api_stu1` / `multi_patient_api_stu2`).

## 2. Start it

```sh
git clone --depth 1 --branch <release-tag> https://github.com/inferno-framework/us-core-test-kit.git
cd us-core-test-kit
sh setup.sh            # docker compose pull + build + database migration (first time only)
docker compose up -d   # nginx on :80, redis on :6379, inferno, worker, HL7 validator
```

The first build takes several minutes. Wait until `curl -s http://localhost/api/version`
answers, then confirm the suites with `node "${CLAUDE_SKILL_DIR}/scripts/inferno-run.mjs" suites`.

Clone kits into a scratch or tools folder, never inside the user's repo. Ports 80 and 6379 must
be free; if not, change the `ports:` mapping in `docker-compose.background.yml` and set
`INFERNO_HOST` (for example `http://localhost:8081`) so redirect URIs match.

**Reaching the user's server from Docker.** Tests run inside the `worker` container, so
`localhost` there is the container, not the host. Give Inferno the server as
`http://host.docker.internal:<port>/fhir`. Docker Desktop resolves that name; on Linux add
`extra_hosts: ["host.docker.internal:host-gateway"]` to the `inferno` and `worker` services
in a `docker-compose.override.yml`.

**TLS on a plain-HTTP local run.** The TLS test ("Server only supports secure versions of TLS")
opens HTTPS connections to the `url` input. Against `http://...` it always fails with "Server
did not support any allowed TLS versions." That failure is expected locally and says nothing
about the code. Either test over HTTPS, or omit the test for local runs by creating
`docker-compose.override.yml` next to `docker-compose.yml`:

```yaml
services:
  inferno:
    environment:
      INFERNO_DISABLE_TLS_TEST: "true"
  worker:
    environment:
      INFERNO_DISABLE_TLS_TEST: "true"
```

then `docker compose up -d` and `docker compose restart nginx` (nginx caches the old container
address and answers 502 until restarted). The test then reports `omit`. A certification run
must keep the TLS test on and use HTTPS: say so in the report whenever it was disabled.

## 3. Run groups through the API

The script is zero-dependency Node 18+:

```sh
S="${CLAUDE_SKILL_DIR}/scripts/inferno-run.mjs"
node "$S" groups --suite us_core_v610 --option smart_app_launch_version=smart_app_launch_2
node "$S" run --suite us_core_v610 --option smart_app_launch_version=smart_app_launch_2 \
  --group 2.1 --group 2.2 \
  --input url=http://host.docker.internal:8080/fhir --input patient_ids=85,355 \
  --out inferno-results
node "$S" run --session <id> --failed     # re-run only the groups that failed
node "$S" summary --session <id>          # rewrite the summary without running
```

- `groups` creates a session and prints the tree: short ids (`2.1`), titles, test counts,
  `run-as-group` flags and full ids. `--group` takes a short id, a full id or an id suffix
  (`us_core_v610_patient`). Without `--group`, `run` runs the whole suite.
- Groups marked `run-as-group` run whole; their children cannot run alone. The script refuses
  a child and names the parent to run instead.
- Inputs: `--input name=value` (repeatable) or `--inputs file.json` holding an object. Object
  values (such as `smart_auth_info`) are sent as JSON strings, which is how Inferno stores
  `auth_info` inputs. With `--session`, inputs saved in the session are reused, so a re-run
  needs no inputs again. Never write real credentials into a file in the repo; keep inputs
  files in a scratch folder.
- Runs go one at a time (Inferno returns 409 while a run is active). The script polls
  `GET /api/test_runs/:id` until `done`. When a run is `waiting` (SMART launches, attestation
  steps), it prints the instruction from the waiting test: open the Inferno UI at
  `http://localhost/<suite_id>/<session_id>` or follow the printed link, finish the step, and
  the script carries on. Register `http://localhost/custom/smart/redirect` as the client's
  redirect URI for SMART launches.
- Output: `inferno-summary.md` and `inferno-results.json` in `--out`, plus the summary on
  stdout. Exit code 0 means no fail or error results, 1 means failures, 2 means a usage, API or
  timeout problem.

API used (Inferno core 1.5/1.6): `GET /api/test_suites`, `POST /api/test_sessions`
`{test_suite_id, suite_options:[{id,value}]}`, `POST /api/test_runs`
`{test_session_id, test_group_id | test_suite_id, inputs:[{name,value}]}`,
`GET /api/test_runs/:id?include_results=true`, `GET /api/test_sessions/:id/results`,
`GET /api/test_sessions/:id/session_data`, `GET /api/test_suites/:id/requirements`.

## 4. Read the failures

The summary lists every `fail` and `error` result by group with the result message, up to three
validator errors, the failing request (`GET <url> -> <status>`) and the requirement ids the test
verifies, then a table of failures by requirement. Sort them before touching code:

- **Environment, not code:** the TLS test on `http://`; `skip` because an input was empty (no
  patient ids, no auth); connection refused or DNS errors (check `host.docker.internal`); the
  validator reporting a missing package (re-run `setup.sh`). Fix the setup and re-run.
- **Data, not code:** "no resources returned" or "could not find values for must support
  element X" means the test patients lack that data. Name the patient and the element; the fix
  is test data, unless the server drops the element (then it is code).
- **Code:** wrong status code, missing search parameter, profile validation errors, missing
  `CapabilityStatement` entries, scope or audience checks. These go to step 5.

## 5. Point each failure at the code that serves it

For each code failure, find the handler before proposing a fix:

1. Take the request from the summary (`GET /Patient?identifier=...`, `GET /metadata`,
   `POST /token`). Search the server for the route: the resource type and interaction
   (`"Patient"` with `search`, `read`, `_revinclude`), the router or controller file, the
   search parameter name, or the framework's resource provider (HAPI `@Search`, Firely
   `ResourceController`, Express/Fastify routes, ASP.NET controllers, a FHIR facade's mapping).
2. Profile errors (`Observation.category: minimum required = 1`, a missing must-support
   element, a wrong code system): find where that resource is built or mapped from the
   database, the serializer or mapper, not the route.
3. CapabilityStatement failures: find where `/metadata` is generated (often a static JSON file
   or a builder) and the list of supported profiles, search parameters and `instantiates`.
4. Auth failures (401, 403, scope, `aud`, PKCE, token refresh): find the authorization server
   config and the middleware that checks scopes and audience.

Report each as `test short id -> file:line -> what is wrong -> fix`. Fix the code, restart the
server, then `run --session <id> --failed` so only those groups run again. Repeat until the
groups pass or only environment and data items remain.

## 6. Report

End with: kit and version, suite and options, the server URL tested (with any TLS or terminology
caveat), counts by result, the fixed failures with `file:line`, what remains (environment, data,
needs a decision), and the session id so the user can open it in the UI. Do not call a local run
a certification result: ONC-ATL testing uses the official process, HTTPS, and (for (g)(10))
the UMLS terminology build that local runs usually skip.

## Rules

- Synthetic or test patients only. Never point Inferno at a server holding real patient data
  unless the user owns that environment and asks; results and request logs store responses.
- Keep credentials out of the repo, out of commits and out of the summary. Inferno stores
  inputs in its local SQLite database under the kit's `data/` folder.
- Stop the kit when done if the user wants: `docker compose down` in the kit folder.
