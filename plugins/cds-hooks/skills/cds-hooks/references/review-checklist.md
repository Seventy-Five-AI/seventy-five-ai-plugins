# CDS Hooks service review checklist

Work through each section against the code. For every miss, report `file:line`, what is wrong,
why it matters, and the fix. Rank: **Security** > **Patient safety** > **Conformance** >
**Quality**. Mark sections that do not apply as N/A with a reason.

## 1. Authentication of the EHR (Security)

- [ ] Every endpoint (discovery, each service, feedback) requires `Authorization: Bearer <jwt>`
      when the service can expose anything sensitive. No route skips the check.
- [ ] `alg` is checked against an explicit allowlist of asymmetric algorithms. `none` and `HS*`
      are rejected. The library is not left to accept "whatever the key supports".
- [ ] `typ` is `JWT` and `kid` is present.
- [ ] `iss` must be on a configured allowlist; unknown issuers get 401.
- [ ] The JWK Set URL comes from configuration per issuer. A `jku` header is accepted only when
      it equals the allowlisted URL for that `iss`; the service never fetches an arbitrary `jku`.
- [ ] Key chosen by `kid`; JWK Set cached with a refresh cooldown (no fetch per request, no
      unbounded refetch on unknown `kid`).
- [ ] `aud` is compared with the exact URL of the endpoint called, built from the configured
      public base URL (not from `Host` or `X-Forwarded-*` without a trusted proxy).
- [ ] `exp` enforced with small skew; `iat` must be recent (local max age documented, since the
      spec sets none).
- [ ] `jti` replay cache keyed by `iss` + `jti`, kept until `exp`; shared across instances when
      the service is scaled out.
- [ ] `tenant`, when used, scopes data access and is not taken from an unauthenticated source.
- [ ] Failures return 401 without echoing token contents or verification internals.
- [ ] TLS everywhere; no plain-HTTP listener reachable outside local dev.

## 2. The FHIR access token and fhirServer (Security)

- [ ] `fhirServer` is checked against an allowlist for the authenticated issuer before any call
      (prevents SSRF and sending the token to an attacker-chosen host).
- [ ] `fhirAuthorization.access_token` is never logged, persisted, cached beyond the request,
      put in error messages, or forwarded to third parties.
- [ ] Logging middleware redacts the `Authorization` header and the `fhirAuthorization` and
      `prefetch` bodies.
- [ ] FHIR queries stay within the granted `scope` and the `patient` in context.
- [ ] Outbound FHIR calls have timeouts and size limits.

## 3. PHI handling (Security)

- [ ] Requests, prefetch and feedback (`userComment` included) are treated as PHI: not written to
      general logs, analytics or error trackers.
- [ ] Anything stored (feedback, audit) has a retention rule and access control.
- [ ] Card text holds no more patient detail than the clinician needs; `links` URLs carry no
      PHI in query strings (use `appContext` with a SMART link, or an opaque id).
- [ ] CORS, if enabled for browser clients, is restricted to known EHR origins.

## 4. Discovery (Conformance)

- [ ] `GET {base}/cds-services` returns `{ "services": [...] }`, 200, empty array allowed.
- [ ] Each entry has `hook`, `description`, `id`; `title` set.
- [ ] `id` is URL-safe and stable; changing it breaks EHR configuration.
- [ ] Prefetch templates use only tokens the hook allows; no nested fields such as
      `context.draftOrders`; queries stay in the recommended simple subset.
- [ ] `usageRequirements` names any SMART scopes or setup the EHR must provide.

## 5. Request handling (Conformance, Safety)

- [ ] Rejects a request whose `hook` does not match the service's hook.
- [ ] Validates required `context` fields for that hook; 400 on malformed input.
- [ ] Handles each prefetch outcome: data, `null`, OperationOutcome, key absent.
- [ ] Falls back to `fhirServer` for an absent key when a token was given; returns 412 when
      required data cannot be had. Does not silently decide on missing data.
- [ ] Treats an absent key and `null` differently ("not fetched" versus "none exists"). Treating
      "not fetched" as "no allergies" is a patient-safety defect.
- [ ] `order-select`: advises on `selections`, which resolve into `draftOrders` entries by
      `ResourceType/id`. `order-sign`: handles re-signed orders that are not `draft`.
- [ ] Handles R4 request types it may see (MedicationRequest, ServiceRequest, DeviceRequest,
      NutritionOrder) or ignores unknown types explicitly.
- [ ] Unknown `extension` members do not break parsing.
- [ ] Responds within the spec's guidance (about 500 ms): outbound timeouts, cached reference
      data, no blocking work on the request path.

## 6. Cards (Conformance, Safety)

- [ ] `summary` present and under 140 characters (enforced in code or tests).
- [ ] `indicator` is `info`, `warning` or `critical`, and matches the clinical urgency;
      `critical` is rare.
- [ ] `source.label` present; `source.url` points at the evidence or the service owner.
- [ ] `suggestions` present means `selectionBehavior` present, with `at-most-one` or `any`.
- [ ] Each action: `type` and `description`; `create`/`update` carry a full, valid resource;
      `delete` uses `resourceId`. Resources reference the right patient and encounter.
- [ ] Suggested resources are valid for the EHR's FHIR version and profiles.
- [ ] `links`: `type` is `absolute` or `smart`; `appContext` only on `smart` links; SMART link
      `url` is the app's launch URL; `autolaunchable` used sparingly.
- [ ] `overrideReasons` Codings each have a `display`.
- [ ] Cards and suggestions that expect feedback have a `uuid`.
- [ ] Empty result returns `{"cards": []}` with 200; no filler "all clear" cards.
- [ ] Each response stands alone (the EHR replaces earlier cards from the same service).
- [ ] Wording is clear, actionable and not alarmist; `detail` Markdown renders sanely.

## 7. systemActions (Safety)

- [ ] Used only for changes the clinician would expect and that do not alter care decisions.
- [ ] Same Action rules as above. The service does not assume they were applied.

## 8. Feedback endpoint (Conformance, Quality)

- [ ] `POST {base}/cds-services/{id}/feedback`, authenticated like the service call.
- [ ] Accepts the `feedback` array; validates `card`, `outcome`, `outcomeTimestamp`;
      `acceptedSuggestions` required when `accepted`.
- [ ] Idempotent (EHRs may retry); unknown card uuids handled without errors leaking.
- [ ] `userComment` stored as PHI or not at all.
- [ ] Feedback is actually used: override rates are reviewed to tune or retire noisy cards.

## 9. Tests (Quality)

- [ ] A test per hook with a synthetic request: required context, each prefetch outcome, the 412
      path.
- [ ] JWT tests: valid token; wrong `alg` (including `none` and `HS256`); unknown `iss`;
      unallowlisted `jku`; wrong `aud`; expired; old `iat`; replayed `jti`.
- [ ] Card shape tests: summary length, required fields, `selectionBehavior` with suggestions.
- [ ] Fixtures are synthetic; no real patient data in the repo.
- [ ] Optional: run the service against a CDS Hooks sandbox or test harness before EHR testing.
