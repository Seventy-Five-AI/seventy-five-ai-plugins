# ccda-toolkit

C-CDA tools for Claude Code: a local MCP server and a skill that tells Claude when and how to use
it. Useful for transitions-of-care and reconciliation work (ONC § 170.315(b)(1) and (b)(2)).

| Tool | What it does |
| --- | --- |
| `ccda_summarize` | Document template (CCD, Discharge Summary, Referral Note and the other C-CDA document types) and C-CDA release from the header `templateId/@extension`, document code, title, and each section with its templateId, LOINC section code, `nullFlavor`, entry count and entry templates. Does not echo patient demographics. |
| `ccda_check` | Structural checks: US Realm Header required elements (`realmCode`, `typeId`, `templateId`, `id`, `code`, `title`, `effectiveTime`, `confidentialityCode`, `languageCode`, `recordTarget`, `author`, `custodian`); for a CCD, document code 34133-9, `documentationOf/serviceEvent` and the six required sections (Allergies, Medications, Problems, Results, Social History, Vital Signs); section templateId and LOINC code agreement; section `title` and `text`; sections that require entries but have none and no `nullFlavor`; empty sections without `nullFlavor`. |
| `ccda_to_fhir` | Maps the Patient, Problems (Condition), Allergies (AllergyIntolerance, including no-known-allergy), Medications (MedicationRequest), Results (DiagnosticReport + Observation) and Vital Signs (panel Observation + members, blood pressure as one Observation with systolic and diastolic components) to a FHIR R4 transaction Bundle with `urn:uuid` references. Follows the HL7 C-CDA on FHIR mapping tables and concept maps; returns warnings for anything it had to assume. |

Each tool takes the XML as `document` or a local file as `path` (up to 20 MB). Everything runs
locally: the server makes no network calls and has no write tool.

The XML reader is built in (no dependencies). It handles namespaces, the five XML entities,
character references, CDATA and comments, and refuses any `DOCTYPE` or entity declaration, so
external entities (XXE) and entity expansion attacks are not possible.

## Install

```
/plugin install ccda-toolkit@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install ccda-toolkit --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

Needs Node.js 18 or later on `PATH`. There is nothing to `npm install`.

## Use

Ask in plain words, for example:

- "What's in this CCD?" (give the file path)
- "Check this C-CDA before we send it for a transitions-of-care test"
- "Why does the validator say my Medications section is wrong?"
- "Convert the problems and meds in this CCD to a FHIR bundle; the sender is on US Eastern time"

A synthetic sample CCD is in [`server/samples/synthetic-ccd.xml`](server/samples/synthetic-ccd.xml).

## Written against

- HL7 C-CDA 5.0.0 (STU5), <https://hl7.org/cda/us/ccda/>: document, section and entry template
  ids, section LOINC codes, required CCD sections and US Realm Header cardinalities, taken from
  the published StructureDefinitions. Header and document templates at `2024-05-01` are reported
  as "C-CDA R3.0 or later" (R3.0 to 5.0 share that extension); `2015-08-01` as R2.1.
- HL7 C-CDA on FHIR 2.0.0 (STU2, FHIR R4), <https://hl7.org/fhir/us/ccda/>: the C-CDA to FHIR
  pages for problems, allergies, medications, results and vital signs, the mapping guidance
  (dates, identifiers, codes) and its `ConceptMap-CF-*` resources.
- Code system URIs: FHIR R4 terminologies page and terminology.hl7.org naming systems.

## Limits

- `ccda_check` is structural, not schema (XSD) or Schematron validation. It does not check entry
  templates, cardinality inside entries, or vocabulary bindings. For certification use the ONC
  C-CDA validator.
- Section names come from the current (entries-required) section templates. Older
  entries-optional section templateIds (removed in C-CDA 3.0) are recognised by their LOINC code
  and reported as a warning.
- `ccda_to_fhir` maps only the five sections above plus the Patient (identifiers, name, gender,
  birth date). Not mapped: other sections, authors as Practitioner/Provenance, encounters,
  specimens, narrative, Medication resources (the drug goes in `medicationCodeableConcept`),
  event-based timing (`EIVL_TS`), supply orders and free-text sig.
- Result categories are set to `laboratory`; the guide infers them from the LOINC CLASSTYPE,
  which needs a terminology lookup. Pulse oximetry is mapped one-to-one, without the US Core
  two-coding layout.
- Medications with `moodCode="EVN"` (history) map to MedicationRequest with intent `plan`, as the
  guide's concept map does; the guide notes there is no consensus mapping for medication history.
- The guide has no separate concern-status map for allergies; the Allergy Concern Act status uses
  the Condition one (active to active, completed to inactive) when there is no Allergy Status
  Observation.
- Times without a UTC offset take the `timezone` argument, else the offset on the document's
  `effectiveTime`, else are cut to the date. The result says which.
- No vocabularies are bundled. The only SNOMED CT codes in the server are the handful that the
  HL7 concept maps use for status, allergy type, severity and no-known-allergy.

## SNOMED CT codes

The server holds about 20 bare SNOMED CT codes, and the synthetic sample 6 more. They are used
only to recognise values that C-CDA documents carry, and the server's codes are taken from HL7's
published C-CDA on FHIR ConceptMaps. No SNOMED CT descriptions or release files are included.
Where your work needs SNOMED CT content, you need your own SNOMED CT licence or affiliate access.
- Tool results are capped at about 200 KB of text.

## Test

```
node --test plugins/ccda-toolkit/server/ccda.test.mjs
```

Runs offline: the XML reader (namespaces, entities, CDATA, XXE refusal, malformed input),
summarise, each check, every mapped section, timezone handling and an MCP stdio round trip.
