# ONC 170.315 criteria catalog

Working catalog for mapping a codebase to the 2015 Edition Cures Update criteria as amended by
the HTI rules. It summarizes; it does not replace the regulation text, the Certification
Companion Guides (CCGs) or the Test Procedures on healthit.gov. Standards and versions named
here are marked **(verify)** where they change through rulemaking or the Standards Version
Advancement Process (SVAP): confirm the current version before writing it into a checklist.

Each entry lists:

- **Requirements**: the lines to grade separately.
- **Code signals**: search terms and file patterns. Case-insensitive; adapt to the stack.
- **Test signals**: what an asserting test looks like.
- **External**: evidence that lives outside code.

Search tip: run one Grep per signal group with `-i` and a glob for source files, then read the
hits. A signal hit is a lead, not evidence.

---

## Pulled-in criteria

Scope always grows beyond the criteria a product names:

- **Privacy and security (d)**: the privacy and security certification framework (170.550(h))
  assigns (d) criteria to each certified criterion by category. Most clinical, care
  coordination, patient engagement and API criteria pull in (d)(1), (d)(2) or (d)(10), (d)(3),
  (d)(5), (d)(6), (d)(7), (d)(9), (d)(12) and (d)(13) in some combination. Look up the current
  mapping table for the exact set. For each, record approach 1 (demonstrated in the product) or
  approach 2 (system documentation showing an external service meets it).
- **(g)(3) safety-enhanced design**: required for listed (a) and (b) criteria such as CPOE,
  drug interaction checks, demographics, implantable device list, clinical information
  reconciliation, e-prescribing and decision support interventions **(verify list)**.
- **(g)(4) quality management system** and **(g)(5) accessibility-centered design**: required
  for every product certified to any criterion.
- **(g)(6) C-CDA creation performance**: for products certified to criteria that create C-CDA
  documents **(verify: check whether still required in the current edition)**.
- **Conditions and Maintenance of Certification** (170.400s): apply to the developer; some
  have product-facing evidence (see the last section).

---

## (a) Clinical

| Criterion | Requirements | Code signals | Test signals | External |
| --- | --- | --- | --- | --- |
| (a)(1) CPOE medications | Record, change, access medication orders | `MedicationRequest`, `order`, `cpoe`, `prescri` | Create/modify/view order tests with role checks | (g)(3) SED |
| (a)(2) CPOE laboratory | Record, change, access lab orders | `ServiceRequest`, `lab order` | Same, lab | (g)(3) SED |
| (a)(3) CPOE diagnostic imaging | Record, change, access imaging orders | `ServiceRequest`, `imaging`, `radiology` | Same, imaging | (g)(3) SED |
| (a)(4) Drug-drug, drug-allergy interaction checks | Interventions at order time; adjust severity by limited users | `interaction`, `allergyIntolerance`, `ddi`, `severity` | Alert fires on known interacting pair; severity config restricted by role | (g)(3) SED |
| (a)(5) Patient demographics and observations | Race, ethnicity, preferred language, sex, sexual orientation, gender identity and related USCDI elements with the required code sets; decline to specify | `race`, `ethnicity`, `ombCategory`, `sexualOrientation`, `genderIdentity`, `preferredLanguage` | Round-trip each element with codes; "declined" stored | USCDI version **(verify)** |
| (a)(12) Family health history | Record, change, access with SNOMED CT | `FamilyMemberHistory`, `familyHistory` | CRUD with coded conditions | Licensed SNOMED CT use |
| (a)(14) Implantable device list | Parse UDI, show device attributes, record status | `udi`, `Device`, `gudid`, `implant` | Parse UDI samples, list active devices | (g)(3) SED |
| (a)(15) Social, psychological, behavioral data | Record, change, access coded SDOH / behavioral data | `sdoh`, `socialHistory`, `questionnaire`, `screening` | Coded answers stored and retrieved | |

---

## (b) Care coordination

### (b)(1) Transitions of care
- **Requirements**: send and receive C-CDA documents via the edge protocols; validate and
  display received documents; detect and report non-conformant documents; create CCD,
  Referral Note and (for inpatient) Discharge Summary with USCDI data **(verify C-CDA and
  companion guide versions)**.
- **Code signals**: `C-CDA`, `ccda`, `ClinicalDocument`, `CCD`, `referral note`, `discharge
  summary`, `XDM`, `XDR`, `Direct`, `edge protocol`, `.xsd`, `schematron`.
- **Test signals**: generated documents validated against schema/schematron in tests; receipt
  of a malformed document produces an error report; display test.
- **External**: ONC C-CDA validator / Edge Testing Tool (ETT) results; (h)(1) or (h)(2) if
  Direct is used.

### (b)(2) Clinical information reconciliation and incorporation
- **Requirements**: match received document to the right patient; reconcile medications,
  allergies and problems side by side; incorporate; produce an updated C-CDA.
- **Code signals**: `reconcil`, `incorporate`, `patient match`, `merge list`.
- **Test signals**: reconcile flow keeps, removes and merges entries; output document includes
  the result.
- **External**: (g)(3) SED.

### (b)(3) Electronic prescribing
- **Requirements**: NCPDP SCRIPT transactions (new, change, cancel, refill, fill status,
  medication history and others listed in the CCG) **(verify SCRIPT version and transaction
  list; HTI-4 updated this criterion)**; real-time prescription benefit where required
  **(verify)**.
- **Code signals**: `NCPDP`, `SCRIPT`, `NewRx`, `RxChange`, `CancelRx`, `RxRenewal`,
  `RxFill`, `Surescripts`, `eprescrib`, `RTPB`.
- **Test signals**: message build/parse tests per transaction type.
- **External**: NIST / ONC e-prescribing test tool results; (g)(3) SED.

### (b)(7) / (b)(8) Security tags (send / receive)
- **Requirements**: tag a C-CDA (document, section, entry level) with confidentiality codes per
  the DS4P standard **(verify)**; receive and preserve tags.
- **Code signals**: `ds4p`, `confidentialityCode`, `securityLabel`, `meta.security`.
- **Test signals**: tags present at each level in output; received tags preserved.

### (b)(9) Care plan
- **Requirements**: record, change, access, create and receive care plan documents (C-CDA Care
  Plan).
- **Code signals**: `CarePlan`, `care plan`, `goal`, `health concern`.

### (b)(10) Electronic health information (EHI) export
- **Requirements**: export all EHI the product stores for a single patient (on demand, by a
  user, without developer help) and for the whole patient population; computable format;
  format documentation published at a publicly accessible hyperlink; limit who can run it.
- **Code signals**: `ehi export`, `export all`, `population export`, `bulk export`, `data
  dictionary`, `export format`.
- **Test signals**: export includes every data store / table (compare against the schema);
  population export completes; role restriction enforced.
- **External**: public URL of the export format documentation.
- **Pitfall**: subset exports (C-CDA, US Core) are `partial`. Grade coverage against the
  product's real storage schema: list tables or collections that the export misses.

### (b)(11) Decision support interventions (DSI)
- **Requirements**: enable/disable DSIs by limited users; evidence-based and predictive DSIs;
  source attributes displayed and editable for predictive DSIs; intervention risk management
  practices; feedback capture **(verify attribute list against HTI-1 text)**.
- **Code signals**: `cds`, `decision support`, `rule`, `alert`, `predictive`, `model card`,
  `source attribute`, `cds-hooks`, `feedback`.
- **Test signals**: enable/disable restricted by role; source attributes rendered; feedback
  stored.
- **External**: risk management summary (public); (g)(3) SED.

---

## (c) Clinical quality measures

| Criterion | Requirements | Code signals | External |
| --- | --- | --- | --- |
| (c)(1) Record and export | Record CQM data, export QRDA Category I **(verify)** | `QRDA`, `eCQM`, `cqm`, `measure` | Cypress test tool results |
| (c)(2) Import and calculate | Import QRDA I, calculate measures | `calculate`, `numerator`, `denominator`, `CQL` | Cypress |
| (c)(3) Report | QRDA Category III / CMS implementation guide **(verify)** | `QRDA III`, `cat3` | Cypress |
| (c)(4) Filter **(verify: status in current edition)** | Filter by TIN, NPI, provider type, practice site, demographics | `filter`, `tin`, `npi` | Cypress |

---

## (d) Privacy and security

### (d)(1) Authentication, access control, authorization
- **Requirements**: verify a user is who they claim (unique identifier); grant access based on
  identity and permissions.
- **Code signals**: `authenticate`, `login`, `session`, `jwt`, `oidc`, `rbac`, `role`,
  `permission`, `authorize`, `policy`, middleware guards.
- **Test signals**: unauthenticated request rejected; user without role denied; permitted user
  allowed. One test per protected surface family (UI, API, export).

### (d)(2) Auditable events and tamper-resistance
- **Requirements**: record auditable events (access, create, change, delete, print/export,
  emergency access, audit log enable/disable, encryption status changes) with required fields
  per the ASTM audit standard referenced in the regulation **(verify)**: date/time,
  user, patient, action, outcome and source; audit logging on by default; limit who may disable
  it and record that; detect tampering.
- **Code signals**: `audit`, `AuditEvent`, `audit_log`, `hash chain`, `hmac`, `append-only`,
  `immutable`, `worm`, `object lock`.
- **Test signals**: each action type produces a record with all required fields; disabling is
  role-restricted and itself audited; altering a stored record is detected.
- **Pitfall**: application logs (`console.log`, stdout) are not an audit log.

### (d)(3) Audit report(s)
- **Requirements**: sort and filter audit records by the required fields; produce a report.
- **Code signals**: `audit report`, `audit search`, `audit query`, admin audit view.
- **Test signals**: query by user, patient, date range, action returns the right records.

### (d)(4) Amendments
- **Requirements**: record a patient's amendment request, accepted or denied, and append or
  link it to the record.
- **Code signals**: `amendment`, `amend`, `correction request`.

### (d)(5) Automatic access time-out
- **Requirements**: end a session after a configurable period of inactivity; require
  re-authentication.
- **Code signals**: `idle`, `inactivity`, `timeout`, `session expiry`, `maxAge`.
- **Test signals**: session invalid after the configured idle period.

### (d)(6) Emergency access
- **Requirements**: an identified set of users can access records in an emergency
  ("break-the-glass"); such access is audited.
- **Code signals**: `break glass`, `break-the-glass`, `emergency access`, `override`.

### (d)(7) End-user device encryption
- **Requirements**: health information stored on end-user devices after use is encrypted with
  approved algorithms (FIPS 140-validated module) or not stored at all **(verify)**.
- **Code signals**: `localStorage`, `IndexedDB`, `sqlite`, `keychain`, `keystore`, `cache`,
  `offline`, `encrypt`, `AES`.
- **Test signals**: nothing PHI-bearing written to browser storage, or written only encrypted.

### (d)(8) Integrity
- **Requirements**: verify information exchanged has not been altered, with an approved hash
  algorithm.
- **Code signals**: `sha256`, `sha-2`, `hash`, `digest`, `signature`, `verify`.

### (d)(9) Trusted connection
- **Requirements**: secure transport (TLS) for message-level and transport-level exchange.
- **Code signals**: `https`, `tls`, `minVersion`, `ssl`, `HSTS`, load balancer listener config.
- **Test signals**: plain HTTP rejected or redirected; TLS minimum version enforced in config.

### (d)(10) Auditing actions on health information
- **Requirements**: an alternative to (d)(2) for some criteria: record actions on health
  information per the ASTM standard **(verify)**; tamper detection.
- **Signals**: same as (d)(2).

### (d)(11) Accounting of disclosures
- **Requirements**: record disclosures (date, time, patient, user, description).
- **Code signals**: `disclosure`, `accounting of disclosures`, `release of information`.

### (d)(12) Encrypt authentication credentials
- **Requirements**: attest yes/no whether credentials are stored encrypted or hashed per
  industry standards; developers may attest "no".
- **Code signals**: `bcrypt`, `argon2`, `scrypt`, `pbkdf2`, `password hash`, IdP config.
- **External**: attestation; public description if yes.

### (d)(13) Multi-factor authentication
- **Requirements**: attest yes/no whether MFA is supported for the relevant use cases; if yes,
  describe the use cases publicly.
- **Code signals**: `mfa`, `2fa`, `totp`, `webauthn`, `otp`, IdP MFA config.
- **External**: attestation and public description.

---

## (e) Patient engagement

| Criterion | Requirements | Code signals | External |
| --- | --- | --- | --- |
| (e)(1) View, download, transmit to 3rd party | Patients (and authorized representatives) view, download (C-CDA, human-readable) and transmit (encrypted email or Direct) their USCDI data; activity history log; timeframe selection; WCAG 2.0 Level A or higher **(verify)** | `patient portal`, `download`, `transmit`, `activity history`, `representative`, `proxy` | Accessibility conformance report; (g)(5) |
| (e)(2) Secure messaging | Patients and providers exchange messages securely | `message`, `inbox`, `secure messaging` | |
| (e)(3) Patient health information capture | Identify, record and access patient-provided information and links | `patient-provided`, `upload`, `patient generated` | |

---

## (f) Public health

| Criterion | Standard to verify | Code signals | External |
| --- | --- | --- | --- |
| (f)(1) Transmission to immunization registries | HL7 2.5.1 IG for immunization messaging; query/response | `VXU`, `QBP`, `RSP`, `CVX`, `MVX` | NIST immunization validation tool |
| (f)(2) Syndromic surveillance | HL7 2.5.1 syndromic IG | `ADT`, `syndromic` | NIST tool |
| (f)(3) Reportable lab tests and values/results | HL7 ELR IG | `ORU`, `ELR` | NIST tool |
| (f)(4) Cancer registries | HL7 CDA cancer registry IG | `cancer registry` | |
| (f)(5) Electronic case reporting | eICR / RR (CDA or FHIR) **(verify)** | `eICR`, `RCTC`, `reportability` | AIMS / eCR test results |
| (f)(6) Antimicrobial use and resistance | HAI IG | `antimicrobial`, `NHSN` | |
| (f)(7) Health care surveys | NHCS IG | `NHCS`, `survey` | |

---

## (g) Design and performance

### (g)(1) / (g)(2) Automated numerator recording / measure calculation
- **Requirements**: record numerators (g)(1) or numerators and denominators (g)(2) for the
  program measures **(verify current program and measures)**.
- **Code signals**: `numerator`, `denominator`, `measure report`, `promoting
  interoperability`.

### (g)(3) Safety-enhanced design
- **Requirements**: user-centered design process applied to each listed criterion; summative
  usability testing with at least 10 participants per criterion; report in the NISTIR 7742
  format **(verify)**.
- **Code signals**: little in code. Look for `ucd`, `usability`, `summative`, design docs.
- **External**: UCD process name; usability test report per criterion.

### (g)(4) Quality management system
- **Requirements**: identify the QMS used (recognized standard or developed in-house) for each
  certified criterion.
- **Signals**: `QMS`, `ISO 13485`, `ISO 9001`, SDLC docs, code review rules, CI gates.
- **External**: QMS description.

### (g)(5) Accessibility-centered design
- **Requirements**: identify the accessibility-centered design standard used (or none).
- **Signals**: `wcag`, `axe`, `a11y`, `aria`, accessibility test suites.
- **External**: standard named; accessibility conformance report if claimed.

### (g)(6) C-CDA creation performance (verify status)
- **Requirements**: created C-CDA documents meet the reference C-CDA match.
- **External**: ETT results.

### (g)(7) Application access: patient selection
- **Requirements**: an application can request a unique patient identifier with enough
  information to select the patient.
- **Signals**: patient search/match endpoint, `Patient?`, `$match`.

### (g)(9) Application access: all data request
- **Requirements**: return all USCDI data for a patient as a C-CDA (CCD), for a date or date
  range.
- **Signals**: `ccd`, `$docref`, document generation endpoint.

### (g)(10) Standardized API for patient and population services
- **Requirements**, grade each line separately:
  1. FHIR R4 server conforming to US Core for every USCDI data class **(verify US Core and USCDI
     versions; SVAP may allow newer)**; CapabilityStatement.
  2. SMART App Launch: standalone launch and EHR launch, patient and user context, OpenID
     Connect identity, scopes (granular scopes in SMART v2 **(verify)**), PKCE, refresh tokens
     with the required lifetime for patient apps **(verify duration)**.
  3. Patient authorization: patient can choose scopes; offline access.
  4. Bulk Data Access (FHIR Bulk Data `$export`) for groups of patients with backend services
     authorization (SMART Backend Services, signed JWT client assertion).
  5. Token revocation within the required time **(verify)**; token introspection.
  6. Native and confidential app registration path.
  7. Public API documentation: terms, technical documentation, base URLs for every customer
     endpoint published in the required format **(verify: FHIR Endpoint / Organization
     bundle)**.
- **Code signals**: `CapabilityStatement`, `metadata`, `us-core`, `smart-configuration`,
  `.well-known`, `launch`, `scope`, `patient/*.read`, `patient/*.rs`, `offline_access`,
  `refresh_token`, `introspect`, `revoke`, `$export`, `Group`, `bulk`, `client_assertion`,
  `jwks`, `pkce`, `code_challenge`.
- **Test signals**: a saved Inferno ONC (g)(10) Standardized API test kit run (in CI or as a
  stored report) is the strongest evidence; otherwise integration tests per line above.
- **External**: Inferno (g)(10) test kit results **(verify kit version)**; public API
  documentation URL; service base URL list URL.

---

## (h) Transport methods

| Criterion | Requirements | Signals | External |
| --- | --- | --- | --- |
| (h)(1) Direct Project | Send and receive via Direct (SMTP/S-MIME), with XDM | `direct`, `HISP`, `s/mime`, `XDM` | ETT |
| (h)(2) Direct Project, Edge Protocol and XDR/XDM | Edge protocols to a HISP | `XDR`, `edge`, `IHE` | ETT |

---

## Conditions and Maintenance of Certification (developer level)

| Condition | Product-facing evidence to look for |
| --- | --- |
| Information blocking (170.401) | Policies; nothing in code restricting export or API access beyond allowed exceptions |
| Assurances (170.402) | Retention of records; EHI export (b)(10) delivered |
| Communications (170.403) | Contracts and terms do not gag usability or safety communications |
| API (170.404) | Public API documentation, terms, fees; service base URLs published; (g)(10) authorization rules |
| Real world testing (170.405) | Annual plan and results for each certified interoperability criterion, published; test harness or metrics code |
| Attestations (170.406) | Semi-annual attestations filed |
| Insights (170.407) **(verify: in force and reporting dates)** | Metrics collection for the required measures |
| Transparency / mandatory disclosures | Costs, limitations and certification details published |
