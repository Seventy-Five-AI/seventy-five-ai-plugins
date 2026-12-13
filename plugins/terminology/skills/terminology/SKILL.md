---
name: terminology
description: Use when a task needs a medical code or the meaning of one - an ICD-10-CM diagnosis code, a LOINC lab or observation code, an RxNorm drug concept (RxCUI), or a SNOMED CT or CPT code (for example "what is the ICD-10 code for type 2 diabetes", "LOINC for hemoglobin A1c", "RxCUI for metformin 500 mg tablets", "what does E11.65 mean", "fill in the coding for this Observation"). Drives the terminology MCP tools so codes come from the source vocabulary, not from memory.
---

# Terminology lookups

The `terminology` MCP server in this plugin looks codes up in the source vocabularies. Never write
a code from memory into code, fixtures, FHIR resources or an answer: look it up, then quote the
code and its display exactly as returned.

| Tool | Vocabulary | Source |
| --- | --- | --- |
| `icd10cm_search` | ICD-10-CM diagnoses (words or code prefix) | NLM Clinical Tables, free |
| `loinc_search` | LOINC tests, panels, observations (words or LOINC number) | NLM Clinical Tables, free |
| `rxnorm_search` | RxNorm ingredients and drugs by name, or one concept by `rxcui` | NLM RxNav, free |
| `licensed_lookup` | SNOMED CT or CPT, by `code` or `query` | Only the user's own licensed FHIR terminology server |

## How to use them

1. **Search with clinical words, then narrow.** Short queries work best ("hemoglobin a1c",
   "metformin 500"). If the first page misses, try a synonym or the code prefix. Results carry a
   `total`: say so when there are many more than you showed.
2. **Pick the most specific code that fits** and say why when several are close (for example
   E11.9 versus E11.65). ICD-10-CM category codes like `E11` are not billable on their own.
3. **RxNorm term types matter.** `IN` is an ingredient, `SCD` a clinical drug (ingredient +
   strength + form), `SBD` a branded drug. For prescriptions and MedicationRequest use an SCD or
   SBD, not an IN.
4. **Use the returned `system` URI** when writing FHIR `Coding` (for example
   `http://loinc.org`, `http://hl7.org/fhir/sid/icd-10-cm`).

## Licensed vocabularies (SNOMED CT, CPT)

- Nothing licensed is bundled, and the free tools never return SNOMED CT or CPT.
- `licensed_lookup` works only after the user sets the plugin options "Licensed FHIR terminology
  server" and "Licensed systems", which confirms they hold the license. If it returns the
  "not bundled" error, tell the user that, and do not offer SNOMED or CPT codes from memory or
  from another website instead.

## Rules

- Lookups send only the search words to NLM. Never put patient details (names, dates of birth,
  identifiers) in a query; search for the clinical concept only.
- Say when a lookup failed or returned nothing rather than guessing a code.
- Coding for billing or clinical decisions needs a qualified coder's review; say so when the user
  is coding real claims.
