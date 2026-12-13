# CDS Hooks 2.0.1 field reference

Our own summary of the CDS Hooks 2.0.1 (STU 2 Release 2) specification, for quick lookup while
coding. It is not the spec: when a detail matters, confirm it at https://cds-hooks.hl7.org/.
REQ = required, OPT = optional, COND = required under a condition, REC = recommended.

## Discovery: `GET {base}/cds-services`

Response 200: `{ "services": [ CDSService, ... ] }` (empty array when none).

| CDSService field | | Notes |
| --- | --- | --- |
| `hook` | REQ | Hook name, e.g. `patient-view`. |
| `title` | REC | Human-friendly name. |
| `description` | REQ | What the service does. |
| `id` | REQ | Path segment: the service lives at `{base}/cds-services/{id}`. |
| `prefetch` | OPT | Object: key to FHIR query template. |
| `usageRequirements` | OPT | Human-readable setup notes (for example SMART scopes it needs). |

## Service call: `POST {base}/cds-services/{id}`

| Request field | | Notes |
| --- | --- | --- |
| `hook` | REQ | Hook name. |
| `hookInstance` | REQ | UUID, globally unique and unguessable, one per user action. |
| `fhirServer` | COND | Base URL of the EHR's FHIR server. Required when `fhirAuthorization` is sent. https for real data. |
| `fhirAuthorization` | OPT | Token for `fhirServer` (below). |
| `context` | REQ | Hook-specific fields. |
| `prefetch` | OPT | Key to resource/Bundle, `null`, or OperationOutcome. |

`fhirAuthorization`: `access_token` REQ, `token_type` REQ (fixed `Bearer`), `expires_in` REQ
(seconds), `scope` REQ (SMART scopes), `subject` REQ (the service's OAuth client id), `patient`
COND (present with patient-level scopes). Short-lived; the EHR should revoke it after the call.

### Prefetch rules

- Templates are FHIR read or search URLs relative to `fhirServer`, with `{{token}}` placeholders.
- Tokens: `{{context.<field>}}` for top-level primitive context fields the hook marks as prefetch
  tokens, plus `{{userPractitionerId}}`, `{{userPractitionerRoleId}}`, `{{userPatientId}}`,
  `{{userRelatedPersonId}}` derived from `userId`.
- Recommended query subset: instance reads, type searches with reference parameters, token
  equality, date comparisons with a few prefixes, `_count`, `_sort`. Anything more may not be
  supported by the EHR.
- Outcomes per key: data; `null` when the EHR has no matching data; an OperationOutcome on error;
  key omitted when the EHR declined or could not fetch it.
- A service never receives another service's prefetch.
- Data needed but unavailable and not fetchable: respond **412 Precondition Failed**.

## Response

200 with `cards` REQ (may be empty) and `systemActions` OPT. 412 as above. Other 4xx/5xx are
allowed for errors.

### Card

| Field | | Notes |
| --- | --- | --- |
| `uuid` | OPT | Needed for feedback. |
| `summary` | REQ | One sentence, under 140 characters. |
| `detail` | OPT | GitHub Flavored Markdown. |
| `indicator` | REQ | `info` < `warning` < `critical`. |
| `source` | REQ | `label` REQ; `url`, `icon` (100x100 PNG), `topic` (Coding) OPT. |
| `suggestions` | OPT | Array of Suggestion. |
| `selectionBehavior` | COND | REQ when `suggestions` present: `at-most-one` or `any`. An unknown value makes the EHR treat the card as an error. |
| `overrideReasons` | OPT | Codings, each with `display`. |
| `links` | OPT | Array of Link. |

### Suggestion

`label` REQ, `uuid` OPT (needed for feedback), `isRecommended` OPT boolean, `actions` OPT. All
actions of a suggestion apply together; the EHR processes deletes, then creates, then updates.

### Action (also the shape of each systemAction)

| Field | | Notes |
| --- | --- | --- |
| `type` | REQ | `create`, `update`, `delete`. |
| `description` | REQ | Human-readable. |
| `resource` | COND | REQ for `create` and `update`; an update carries the full resource. |
| `resourceId` | COND | Use for `delete` (a relative reference). Putting the id in `resource` for deletes is deprecated. |

### Link

| Field | | Notes |
| --- | --- | --- |
| `label` | REQ | |
| `url` | REQ | For `smart`, the app's launch URL. |
| `type` | REQ | `absolute` (open as is) or `smart` (EHR appends SMART launch parameters). |
| `appContext` | OPT | Only with `smart`; passed to the app at launch. |
| `autolaunchable` | OPT | Hint only; an EHR that autolaunches may not show the card. |

### systemActions

Array of Action. Not shown to users; the EHR decides whether to apply them automatically.

## Feedback: `POST {base}/cds-services/{id}/feedback`

Body `{ "feedback": [ Feedback, ... ] }`.

| Feedback field | | Notes |
| --- | --- | --- |
| `card` | REQ | The card's `uuid`. |
| `outcome` | REQ | `accepted` or `overridden`. |
| `acceptedSuggestions` | COND | REQ when accepted: `[{ "id": <suggestion uuid> }]`. |
| `overrideReason` | OPT | `reason` (Coding from the card's overrideReasons, COND when one was picked), `userComment` (string). |
| `outcomeTimestamp` | REQ | RFC 3339 instant, UTC. |

Ignored cards are not reported; cards and suggestions without a `uuid` cannot be reported. The
spec defines no response status for feedback; return a 2xx on success.

## Security

- HTTPS/TLS on every exchange. Mutual TLS is optional and can sit alongside the JWT.
- The service SHOULD require authentication when calling it could expose sensitive data. When it
  does, the EHR sends `Authorization: Bearer <JWT>` on every call, discovery included.
- JWT header: `alg` REQ, `kid` REQ (unique in the EHR's JWK Set), `typ` REQ (`JWT`), `jku` OPT
  (URL of the EHR's JWK Set).
- JWT claims: `iss` REQ, `aud` REQ (the exact endpoint URL called; string or array), `exp` REQ,
  `iat` REQ, `jti` REQ (nonce for replay protection), `tenant` OPT.
- Signing: asymmetric only. `none` and symmetric (HMAC) algorithms are not allowed. ES384 and
  RS384 are recommended.
- Keys: the service finds the key by `kid` in the EHR's JWK Set, from `jku` or shared out of
  band; services should keep allowlists of trusted `iss` and `jku` values.
- No maximum JWT lifetime is set by the spec.
- Browser-based clients need CORS; the spec does not prescribe a policy.

## Extensions

`extension` is reserved on most objects; its value is a JSON object with globally unique keys
(reverse-domain style recommended). Our advice: ignore unknown extensions rather than rejecting the request.
