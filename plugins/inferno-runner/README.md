# inferno-runner

A skill and a small script for running the ONC [Inferno](https://inferno-framework.github.io/)
test kits on your own machine against your own FHIR server, then fixing what fails.

- **Starts the kit** in Docker from its official repo: the
  [US Core Test Kit](https://github.com/inferno-framework/us-core-test-kit) (US Core 3.1.1 to
  8.0.0, plus SMART App Launch and TLS suites), the
  [ONC (g)(10) Standardized API Test Kit](https://github.com/onc-healthit/onc-certification-g10-test-kit)
  or the [Bulk Data Test Kit](https://github.com/inferno-framework/bulk-data-test-kit).
- **Drives Inferno's JSON API** with `scripts/inferno-run.mjs` (zero dependencies, Node 18+):
  create a session with suite options, run groups by short id (`2.1`) or name, poll until done,
  and pause with the right instruction when a SMART launch needs a browser step.
- **Summarizes the results** in `inferno-summary.md` and `inferno-results.json`: counts by
  result, every failure grouped by test group with its message, validator errors, the failing
  request (`GET <url> -> 404`) and the requirement ids it verifies, plus a failures-by-requirement
  table.
- **Points each failure at the code** that serves it (route, mapper, `/metadata` builder or auth
  middleware) and sorts out failures that are setup or test data rather than code.
- **Re-runs only the failing groups** in the same session: `run --session <id> --failed`.
- **Knows the local traps:** the TLS test always fails against a plain-HTTP URL (the skill shows
  how to omit it with `INFERNO_DISABLE_TLS_TEST` for local runs, and says so in the report),
  `localhost` inside Docker is not your host (`host.docker.internal`), and nginx answers 502
  after a container restart until it is restarted.

## Install

```
/plugin install inferno-runner@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install inferno-runner --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

Needs Docker (with Compose) and Node.js 18 or later. Nothing to `npm install`.

## Example prompts

- "Run the US Core 6.1.0 Inferno tests against my server on port 8080 with patients 85 and 355."
- "Dry-run (g)(10) locally and tell me which failures are code, which are data and which are setup."
- "Inferno session 6X2pqFNu1nZ had failures. Fix them and re-run only the failing groups."
- "Run the Bulk Data v2.0.0 export tests against http://localhost:8080/fhir."

The script also runs on its own:

```sh
node skills/inferno-runner/scripts/inferno-run.mjs suites
node skills/inferno-runner/scripts/inferno-run.mjs groups --suite us_core_v610 --option smart_app_launch_version=smart_app_launch_2
node skills/inferno-runner/scripts/inferno-run.mjs run --suite us_core_v610 --option smart_app_launch_version=smart_app_launch_2 \
  --group 2.1 --input url=http://host.docker.internal:8080/fhir --input patient_ids=85
node skills/inferno-runner/scripts/inferno-run.mjs run --session <id> --failed
```

`--base` (or `INFERNO_BASE_URL`) points it at an Inferno that is not on `http://localhost`.

## Config

None. Server URLs, patient ids and credentials are passed as inputs on each run and are stored
only in the kit's local database.

## Limits

- A local run is a dry run, not certification. ONC-authorized testing labs use the official
  process over HTTPS, and full (g)(10) terminology validation needs a UMLS account and the kit's
  terminology build, which the skill does not set up.
- SMART launches, token revocation and attestation tests need a person in the browser; the
  script waits and prints what to do, but cannot complete them itself.
- It drives the server-testing suites. Client suites (Inferno acting as a server for your app)
  run but need your client to make the calls.
- Suite ids, options and group numbering come from the kit version you clone; use `suites` and
  `groups` to see the live ones.
- Point it at test servers with synthetic data only: Inferno stores requests and responses.

## Written against

Inferno core 1.5.0 / 1.6.0, US Core Test Kit v1.2.1, ONC (g)(10) Standardized API Test Kit
v8.1.1, Bulk Data Test Kit v0.14.0 (releases current in December 2026). The API calls used are
listed in the skill. Trial: US Core v6.1.0 groups 2.1 and 2.2 against the public HAPI FHIR R4
test server, a `--failed` re-run of the same session, and the TLS suite against a plain-HTTP URL
with and without `INFERNO_DISABLE_TLS_TEST`.

## Test

```
node --test plugins/inferno-runner/skills/inferno-runner/scripts/inferno-run.test.mjs
```

Runs the summary, group selection and the full run flow against a mock Inferno API with
synthetic responses.
