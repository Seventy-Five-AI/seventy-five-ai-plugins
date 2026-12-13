---
name: ccda-toolkit
description: Use when working with C-CDA or CDA R2 clinical documents - finding out what a CCD, Discharge Summary or Referral Note contains, checking a C-CDA for missing header elements or required sections, or converting C-CDA problems, allergies, medications, results and vital signs to FHIR R4 (for example "what sections are in this CCD", "why would this C-CDA fail a transitions-of-care check", "map this CCD to a FHIR bundle"). Drives the ccda-toolkit MCP tools and keeps real patient data out of the work.
---

# C-CDA toolkit

The `ccda` MCP server in this plugin reads C-CDA XML locally (nothing leaves the machine) and has
three tools. Each takes the XML in `document`, or a local file in `path`. Prefer `path` for real
files: it keeps a large document out of the conversation.

| Tool | Use it to |
| --- | --- |
| `ccda_summarize` | See what a document is: document template and C-CDA release, document code, and each section with its templateId, LOINC section code, nullFlavor, entry count and entry templates. Start here. |
| `ccda_check` | Structural checks. Fix every `error`; explain any `warning` you leave. |
| `ccda_to_fhir` | Map Problems, Allergies, Medications, Results and Vital Signs (plus the Patient) to a FHIR R4 transaction Bundle. Read `warnings` and pass them on. |

If the fhir-toolkit plugin is installed, run its `fhir_validate` on the Bundle that `ccda_to_fhir`
returns.

## Rules

1. **Synthetic data only in the conversation.** A C-CDA holds a patient's name, birth date,
   address and history. If the user pastes one that looks real, stop and ask them to use a
   synthetic document or a de-identified one. `ccda_summarize` and `ccda_check` never echo patient
   demographics; `ccda_to_fhir` does (it builds a Patient), so do not run it on a real document
   unless the user confirms it is synthetic or de-identified.
2. **Say what was not checked.** `ccda_check` is structural: header elements, the six required
   CCD sections, section templateId and LOINC code agreement, sections that require entries, and
   empty sections. It is not schema or Schematron validation: entry templates, cardinality inside
   entries and vocabulary bindings are not checked. For certification, point the user at the ONC
   C-CDA validator and say so.
3. **The mapping is partial by design.** Other sections (procedures, immunizations, encounters,
   social history and the rest), authors as Practitioner/Provenance, and the narrative are not
   mapped. Say which sections the document had that were not mapped.
4. **Times without a UTC offset.** FHIR needs an offset when a time is given. The tool uses the
   `timezone` argument, else the offset on the document's effectiveTime, else cuts the value to the
   date. If the document's times lack offsets and the user knows the sender's zone, re-run with
   `timezone` (for example `-05:00`).

## Working pattern

- **Reviewing a document:** `ccda_summarize`, then `ccda_check`. Group the issues by header,
  missing sections and per-section problems, and give the fix for each (for an entries-required
  section with nothing to report, the fix is `nullFlavor="NI"` on the section, not an empty
  section).
- **Converting:** `ccda_check` first (a broken document maps badly), then `ccda_to_fhir`. Report
  the resource counts, the warnings, and the sections left unmapped.
- **Writing test fixtures:** start from the synthetic sample in the plugin
  (`server/samples/synthetic-ccd.xml`), keep values visibly fake (`HTEST` ids, state `ZZ`,
  555-01xx phones, the HL7 example OID `2.16.840.1.113883.19`), and re-run `ccda_check`.
