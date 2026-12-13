---
name: cds-hooks
description: This skill should be used when the user asks to "build a CDS Hooks service", "add a patient-view hook", "handle order-sign" or "order-select", "write a CDS service discovery endpoint", "return CDS cards", "add a SMART app link to a card", "write prefetch templates", "add a feedback endpoint", "verify the EHR's JWT" for CDS Hooks, or "review this CDS Hooks service"; or when code mentions /cds-services, hookInstance, fhirAuthorization, prefetch, cards, systemActions, selectionBehavior or overrideReasons. Covers CDS Hooks 2.0 (STU 2) services and their security.
---

# CDS Hooks services: build and review

CDS Hooks lets an EHR (the CDS Client) call a remote decision-support service at set points in
the clinician's workflow and show what it returns as cards. This skill covers the service side:
the discovery endpoint, hook handlers, prefetch, cards and actions, the feedback endpoint, and
authenticating the EHR from its signed JWT. Written against **CDS Hooks 2.0.1 (STU 2 Release 2)**,
the current published version at https://cds-hooks.hl7.org/. Check that page for a newer release
before relying on a field rule; hooks carry their own versions and maturity levels.

Field-by-field rules are in `references/spec-reference.md`. The review checklist is
`references/review-checklist.md`. Worked synthetic payloads are in `examples/`.

## Start by reading the codebase

Before writing anything, find what exists: grep for `cds-services`, `hookInstance`, `prefetch`,
`selectionBehavior`, `fhirAuthorization`. Note the framework, how routes are declared, how JSON
is validated, how outbound FHIR calls are made, and whether JWT verification already exists.
Extend the existing layer; do not add a second router or a second HTTP client.

## The endpoints a service exposes

| Method and path | Purpose |
| --- | --- |
| `GET {base}/cds-services` | Discovery: `{ "services": [...] }`, one entry per service. 200 with an empty array when there are none. |
| `POST {base}/cds-services/{id}` | Invoke a service for one hook firing. Returns `{ "cards": [...], "systemActions": [...] }`. |
| `POST {base}/cds-services/{id}/feedback` | The EHR reports what the user did with cards (accepted or overridden). |

Each discovery entry needs `hook`, `description` and `id`; `title` is recommended; `prefetch`
and `usageRequirements` are optional. One `id` serves exactly one hook.

## Build steps

1. **Pick the hook and read its page.** Context fields differ per hook (see the table below).
   Validate `context` against the hook's required fields and return 400 for a malformed request.
2. **Declare prefetch** for the FHIR data needed on every call, keyed by name, using only
   tokens the hook marks as prefetch tokens (`{{context.patientId}}`, `{{context.encounterId}}`,
   `{{context.userId}}`) or `{{userPractitionerId}}`, `{{userPractitionerRoleId}}`,
   `{{userPatientId}}`, `{{userRelatedPersonId}}`. Nested fields such as `draftOrders` cannot be
   tokens. Keep queries to simple reads and searches the EHR is likely to support.
3. **Handle every prefetch outcome.** A key may be present with data, present as `null` (the
   EHR has no such data), present as an OperationOutcome (an error), or absent (the EHR declined
   or failed). When a needed key is absent and `fhirServer` + `fhirAuthorization` were sent,
   fetch it from the FHIR server; when it cannot be fetched, return **412**.
4. **Compute, then build cards.** Return `{"cards": []}` with 200 when there is nothing worth
   showing. Silence is a valid answer; low-value cards cause alert fatigue.
5. **Respond fast.** The spec asks for responses on the order of 500 ms; the clinician waits.
   Put a timeout on every outbound call, cache reference data, and prefer prefetch to fetching.
6. **Add feedback** if any card has suggestions or override reasons, and give those cards and
   suggestions a `uuid` (no uuid, no feedback).
7. **Authenticate the EHR** on every endpoint, discovery included, when the service can expose
   anything sensitive (see JWT section).

### Hook context (CDS Hooks 2.0.1 hook pages)

| Hook | Maturity | Context fields |
| --- | --- | --- |
| `patient-view` | 5 Mature | `userId` (req; Practitioner, PractitionerRole, Patient or RelatedPerson), `patientId` (req), `encounterId` (opt) |
| `order-select` | 4 Documented | `userId`, `patientId` (req), `encounterId` (opt), `selections` (req; `ResourceType/id` refs into draftOrders), `draftOrders` (req; Bundle) |
| `order-sign` | 5 Mature | `userId`, `patientId` (req), `encounterId` (opt), `draftOrders` (req; Bundle of unsigned orders, R4: MedicationRequest, ServiceRequest, DeviceRequest and others) |

For `order-select`, advise on the `selections` only and treat the rest of `draftOrders` as
context. For `order-sign`, this is the last chance before orders leave draft; it may include
re-signed orders whose status is not `draft`.

## Cards

Required on each card: `summary` (one line, under 140 characters), `indicator` (`info`,
`warning`, `critical`, in rising urgency), and `source.label`. Optional: `uuid`, `detail`
(GitHub Flavored Markdown), `source.url` / `source.icon` / `source.topic`, `suggestions`,
`selectionBehavior`, `overrideReasons`, `links`.

- **Suggestions**: each has a `label`, optional `uuid`, optional `isRecommended`, and `actions`.
  When `suggestions` is present, `selectionBehavior` is required: `at-most-one` or `any`.
- **Actions**: `type` (`create`, `update`, `delete`) and `description` always. `create` and
  `update` carry the full `resource`; `delete` uses `resourceId` (a reference like
  `MedicationRequest/htest-mr-1`). Actions in one suggestion apply together.
- **Links**: `label`, `url`, `type`. Use `absolute` for a web page. Use `smart` to launch a
  SMART app: the EHR adds `iss` and `launch` and runs the SMART launch; pass state in
  `appContext` (only valid on `smart` links). `autolaunchable` is a hint the EHR may ignore.
- **overrideReasons**: Codings, each with a `display`, offered when the user dismisses the card.
- Cards from an earlier call of the same service are replaced on the next call, so each response
  must stand alone.

## systemActions

Same shape as card actions, returned beside `cards`. They are never shown to the user; the EHR
decides whether to apply them. Use them for low-risk, non-clinical updates only (for example a
draft order field the user would expect); anything that changes care belongs in a suggestion the
clinician accepts.

## Feedback endpoint

Body: `{ "feedback": [ { "card", "outcome", "acceptedSuggestions", "overrideReason",
"outcomeTimestamp" } ] }`. `outcome` is `accepted` or `overridden`; `acceptedSuggestions` (a list
of `{ "id": <suggestion uuid> }`) is required when accepted; `overrideReason` holds an optional
`reason` Coding and `userComment`. Ignored cards are not reported. Authenticate it like the
service call, accept an array, store it idempotently by card uuid + timestamp, and treat
`userComment` as free text that may contain PHI.

## Authenticating the EHR (signed JWT)

The EHR sends `Authorization: Bearer <jwt>`. Verify, in this order, and reject with 401 on any
failure:

1. Header `typ` is `JWT`, `kid` is present, `alg` is an asymmetric algorithm on an explicit
   allowlist (the spec recommends ES384 and RS384; `none` and HMAC algorithms are prohibited).
2. `iss` is on the service's allowlist of known EHRs. Look up that issuer's JWK Set URL from
   configuration. If `jku` is sent, accept it only when it matches that issuer's allowlisted URL;
   never fetch an arbitrary `jku` (SSRF and key substitution).
3. Select the key by `kid` from the issuer's JWK Set (cached, refreshed on unknown `kid` with a
   cooldown) and verify the signature.
4. `aud` equals the exact URL of the endpoint called (string or array). Build the expected value
   from the configured public base URL, not from the request `Host` header.
5. `exp` is in the future and `iat` is recent (allow small clock skew). The spec sets no maximum
   lifetime; pick a short local limit (a few minutes) and document it.
6. `jti` has not been seen before for this issuer; keep seen values until their `exp` passes.
7. If `tenant` is present and the service is multi-tenant, bind the request to that tenant.

`examples/verify-cds-jwt.mjs` shows these checks with the `jose` library.

### The FHIR token the EHR hands over

`fhirAuthorization` (`access_token`, `token_type` Bearer, `expires_in`, `scope`, `subject`, and
`patient` with patient scopes) is a short-lived token for `fhirServer` only. Use it for this
request only: never log, store, cache or forward it. Before calling `fhirServer`, check it
belongs to the authenticated issuer (an allowlist per `iss`); otherwise a caller can send the
token, or the service's requests, to a host it controls. Request only what `scope` grants.

## Reviewing a CDS Hooks service

Run `references/review-checklist.md` against the code. Report findings ranked by severity
(security, then patient safety, then spec conformance, then quality), each with `file:line`, what
is wrong, and the fix. Say which checklist sections were not applicable.

## Additional resources

- **`references/spec-reference.md`**: every request, response, card, suggestion, action, link,
  feedback and JWT field with its optionality, paraphrased from CDS Hooks 2.0.1.
- **`references/review-checklist.md`**: the review checklist.
- **`examples/discovery.json`**, **`examples/order-sign-request.json`**,
  **`examples/order-sign-response.json`**, **`examples/feedback.json`**: synthetic payloads.
- **`examples/verify-cds-jwt.mjs`**: JWT verification sketch (Node, `jose`).
- Official spec: https://cds-hooks.hl7.org/ and hook pages under
  https://cds-hooks.hl7.org/hooks/ (for example `patient-view.html`).
