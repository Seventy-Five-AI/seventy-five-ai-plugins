# smart-on-fhir

Build and review SMART on FHIR authorization. One skill for writing the code, one read-only
agent for reviewing it.

Written against **SMART App Launch 2.2.0 (STU 2.2, published 2024-04-30, FHIR R4)**, the
current published version at <https://hl7.org/fhir/smart-app-launch/>.

| Part | Ask Claude things like | What you get |
| ---- | ---------------------- | ------------ |
| `smart-on-fhir` skill | "Add SMART EHR launch to this app", "what scopes does a patient-facing standalone app need", "set up Backend Services auth with a JWKS", "write our `.well-known/smart-configuration`" | Code that follows the spec: discovery, authorization code with PKCE (S256) and `state`, `aud`, v1/v2 scopes, launch context (`patient`, `encounter`, `fhirContext`), token storage, refresh with rotation, resource-server token checks, and Backend Services (`client_credentials` with a signed client assertion, RS384/ES384, JWKS, `jti` replay protection). A field-level checklist ships in `references/spec-checklist.md`. |
| `smart-auth-review` agent | "Review my SMART launch PR", "check the scopes and token handling on this branch" | Ranked findings (Critical, High, Medium, Low) with `file:line`, why it matters and the smallest fix, across: scope over-grant, PKCE and `state`, token storage and exposure, audience and issuer checks, refresh handling, and other flow defects (open redirects, reused assertions, TLS off). |

## Install

```
/plugin install smart-on-fhir@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install smart-on-fhir --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

## Example prompts

- "Our clinician app is launched from the EHR. Add SMART EHR launch with PKCE and keep the tokens out of the browser."
- "Write a Node Backend Services client for a nightly job that reads Patient and Observation."
- "Is `patient/*.*` OK for a read-only symptom diary?"
- "Run smart-auth-review on PR 42."

## Config

None. The agent only reads: its tools are Read, Grep, Glob and Bash, and it is told to run
only read-only git and `gh` commands. Project rules take precedence over its defaults.

## Official pages

- [App Launch](https://hl7.org/fhir/smart-app-launch/STU2.2/app-launch.html)
- [Scopes and Launch Context](https://hl7.org/fhir/smart-app-launch/STU2.2/scopes-and-launch-context.html)
- [Backend Services](https://hl7.org/fhir/smart-app-launch/STU2.2/backend-services.html)
- [Asymmetric client authentication](https://hl7.org/fhir/smart-app-launch/STU2.2/client-confidential-asymmetric.html)
- [Conformance (discovery)](https://hl7.org/fhir/smart-app-launch/STU2.2/conformance.html)

## Limits

- Covers SMART App Launch 2.2.0. Experimental parts of the spec (`fhirContext` details,
  `smart_style_url`, `authorization_details`, app state) are mentioned, not built out.
- The checklist is our own summary, not the spec text; the official pages win where they differ.
- The agent reviews the diff and the code it can reach. Checks done in a gateway, a library
  default or another repo are reported as "not reviewed" or with lower confidence. It is a
  model's judgment, not a static analyzer: expect some misses and false positives.
- Neither part runs live flows, calls servers or replaces the ONC Inferno test kits or a
  penetration test.
