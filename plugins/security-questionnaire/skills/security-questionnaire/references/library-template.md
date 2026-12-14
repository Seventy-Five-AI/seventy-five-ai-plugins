# Answer library format

The library lives at `docs/security/answer-library.md` unless the user names another path. One
file, one entry per topic, written in our own words. It never stores a questionnaire's
question text (SIG and CAIQ text is licensed; a customer's custom questions may be
confidential).

Start a new library with this header:

```markdown
# Security answer library

Reusable answers to security questionnaire topics, each backed by evidence in this repo.
Drafted with the security-questionnaire skill; a working aid, not an audit or attestation.
Only entries marked `approved` may be reused word for word. Review every entry by its
review date.

Evidence paths are relative to <the repo root, or the evidence folder>.

Last updated: YYYY-MM-DD
```

Then one entry per topic:

```markdown
## <topic-id>: <topic in plain words>

- **Status:** draft | approved by <role or name>, YYYY-MM-DD
- **Answer:** Yes | Partial | No | N/A
- **Customer answer:** <short, factual, no internals>
- **Evidence:**
  - `<path>:<line or start-end>` (<policy | implemented | record>): <what it shows, in a few words>
- **Caveats:** <what the answer does not cover, or "none">
- **Last verified:** YYYY-MM-DD
- **Review by:** YYYY-MM-DD (one year after last verified, or sooner if the cited policy names an earlier review date or the evidence is a dated event such as an exercise: its anniversary)
- **Used in:** <questionnaire name or customer code>, YYYY-MM-DD; ...
```

Topic IDs are short and stable, for example `mfa-workforce`, `encryption-at-rest`,
`tls-in-transit`, `log-retention`, `backup-restore-test`, `pen-test`, `ir-notification`.

## Example entry (synthetic, fictional company)

```markdown
## encryption-at-rest: customer data encrypted at rest

- **Status:** draft
- **Answer:** Yes
- **Customer answer:** Customer data at rest is encrypted with AES-256 using keys held in our cloud provider's key management service.
- **Evidence:**
  - `policies/information-security-policy.md:14` (policy): AES-256 at rest with provider-managed KMS keys
  - `infra/main.tf:16-24` (implemented): file storage bucket uses KMS server-side encryption
  - `infra/main.tf:26-31` (implemented): database storage encrypted with the same key
- **Caveats:** covers the production file store and database defined in this repo; laptops and third-party services are not covered here.
- **Last verified:** 2026-12-13
- **Review by:** 2027-12-13
- **Used in:** trial questionnaire, 2026-12-13
```

## Rules for updating

- Keep a person's wording and approval when refreshing an entry. If the evidence no longer
  supports an approved answer, change the status back to `draft` and say why in Caveats.
- Line numbers drift: find the cited text again and update the line; if the text is gone,
  the citation is gone.
- `NEEDS HUMAN` topics are not library entries. Once a person answers one with evidence
  (for example by adding a policy), the next run picks it up.
