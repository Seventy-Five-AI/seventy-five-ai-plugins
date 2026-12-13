# cds-hooks

A skill for building and reviewing [CDS Hooks](https://cds-hooks.hl7.org/) services: the
remote decision-support services an EHR calls while a clinician opens a chart or signs orders.

The `cds-hooks` skill covers:

- **Discovery**: `GET /cds-services` with each service's `hook`, `id`, `description` and
  prefetch templates.
- **Hooks**: `patient-view`, `order-select` and `order-sign`, with their context fields
  (`selections`, `draftOrders`) and how to read them.
- **Prefetch**: allowed tokens, the four outcomes per key (data, `null`, OperationOutcome,
  absent), falling back to `fhirServer`, and when to answer 412.
- **Cards**: `summary`, `indicator`, `source`, suggestions with create/update/delete actions and
  `selectionBehavior`, override reasons, and links, including SMART app links with `appContext`.
- **systemActions** and when not to use them.
- **Feedback endpoint**: accepted and overridden outcomes, accepted suggestions, override reasons.
- **JWT auth from the EHR**: allowlisted issuers and JWK Set URLs, `kid` lookup, asymmetric
  algorithms only, exact `aud`, `exp`/`iat`, `jti` replay protection, plus safe handling of the
  `fhirAuthorization` token and `fhirServer` (no SSRF, never logged).
- **A review checklist**: security, patient safety, conformance and tests, with findings
  ranked and pointed at `file:line`.

It ships a field reference, synthetic example payloads (discovery, an `order-sign` request and
response, feedback) and a Node JWT verification sketch using `jose` with a `node --test` self-check.

## Install

```
/plugin install cds-hooks@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install cds-hooks --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

## Example prompts

- "Add a CDS Hooks `order-sign` service that warns when an NSAID is ordered for a patient on an
  anticoagulant."
- "Write the discovery endpoint and prefetch templates for our patient-view service."
- "Add a SMART app link to this card that opens our dosing calculator."
- "Verify the EHR's JWT on our CDS service routes."
- "Review this CDS Hooks service against the spec and for security."

## Config

None. The skill reads your code first and extends the framework, router and HTTP client you
already use.

## Written against

CDS Hooks **2.0.1 (STU 2 Release 2)**, checked at https://cds-hooks.hl7.org/ on 2026-12-13, with
the hook pages for [patient-view](https://cds-hooks.hl7.org/hooks/patient-view.html) (1.0,
maturity 5), [order-select](https://cds-hooks.hl7.org/hooks/order-select.html) (1.0, maturity 4)
and [order-sign](https://cds-hooks.hl7.org/hooks/order-sign.html) (1.0, maturity 5). The
reference files are our own summary, not spec text; the spec is the authority.

## Limits

- **Guidance, not certification.** It does not test against a real EHR or a conformance suite.
- **Not clinical advice.** The example drug-interaction card is synthetic and exists to show the
  payload shape, not to recommend therapy.
- **Three hooks in depth.** Other hooks (`encounter-start`, `appointment-book`,
  `medication-refill` and more) get the general rules; read their pages for context fields.
- **The JWT sketch needs `jose`** and keeps its replay cache in memory: use a shared store when
  the service runs on more than one instance.
- Synthetic data only (`HTEST` ids, `example.org` hosts). Do not paste real patient data.
