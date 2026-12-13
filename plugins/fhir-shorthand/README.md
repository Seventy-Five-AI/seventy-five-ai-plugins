# fhir-shorthand

A skill for writing and reviewing FHIR implementation guide content in
[FHIR Shorthand (FSH)](https://build.fhir.org/ig/HL7/fhir-shorthand/): profiles, extensions,
ValueSets, CodeSystems, invariants and examples. It covers the whole loop:

- **Read the project first**: `sushi-config.yaml`, the existing `input/fsh/` layout and naming,
  pinned SUSHI and dependency versions, and the parent profile's own constraints (for example
  US Core) before narrowing them.
- **Write FSH** that only narrows its parent, gives every item an `Id`, `Title` and
  `Description`, declares extension `Context`, binds to ValueSets with a deliberate strength, and
  never embeds licensed terminology text.
- **Write examples that validate**: every required and Must Support element, slice names in paths,
  codes from the bound ValueSet, visibly synthetic data.
- **Compile with SUSHI** (`npx fsh-sushi build .`) and fix each error and warning.
- **Run the HL7 IG Publisher** (`_build.sh build`, or `java -jar publisher.jar -ig .`), then
  **read `output/qa.html`**: errors grouped by resource, mapped back to the FSH item, fixed where
  they belong, with warnings suppressed only with a written reason.
- **Review FSH** with a checklist and `file:line` findings, ranked by impact.

It reports exactly what it ran ("SUSHI: 0 errors; IG Publisher not run") and never claims a guide
validates from a SUSHI build alone.

The skill ships a FSH quick reference, a troubleshooting table for common SUSHI and QA report
messages, and a minimal synthetic example project (a US Core 6.1.0 patient profile with an
extension, CodeSystem, ValueSet, invariant and example) that builds with 0 errors and 0 warnings.

## Install

```
/plugin install fhir-shorthand@seventy-five-ai
```

or, before the marketplace is added:

```
/plugin install fhir-shorthand --marketplace Seventy-Five-AI/seventy-five-ai-plugins
```

## Needs

- Node.js for SUSHI (`npx fsh-sushi` works without a global install).
- A Java JDK, and Jekyll for the rendered site, to run the IG Publisher.
- Network access to the FHIR package registry the first time dependencies are downloaded, and to
  a terminology server for full code validation (offline runs use `-tx n/a`).

## Example prompts

- "Write a profile on US Core Patient that requires a phone or email and adds a contact
  preference extension, with an example."
- "SUSHI says `Cannot resolve element from path`; fix it."
- "Add US Core 6.1.0 as a dependency and profile Observation on it."
- "Run the IG Publisher and go through the QA report errors."
- "Review the FSH in input/fsh before I open the PR."

## Config

None. The project's own pinned versions and conventions take precedence over the skill.

## Written against

- FHIR Shorthand 3.0.0 (<https://build.fhir.org/ig/HL7/fhir-shorthand/>)
- SUSHI 3.21.1 (<https://fshschool.org/docs/sushi/>, npm `fsh-sushi`)
- IG Publisher 3.0.11 and the `_build` scripts from
  <https://github.com/HL7/ig-publisher-scripts>
- US Core 6.1.0 in the example project (the registry's latest is 9.0.0 at the time of writing;
  use the version your program requires)

## Limits

- It is guidance, not a validator. SUSHI catches structural errors only; full validation needs
  the IG Publisher (or the HL7 validator), which needs Java and, for terminology, network access.
  The bundled example was built with SUSHI; the IG Publisher was not run on it.
- It does not bundle any licensed content (SNOMED CT, CPT, LOINC tables) or copied HL7
  specification text; it links to the official pages.
- The QA report format changes between IG Publisher releases; the skill reads what the current
  report shows rather than relying on fixed message text.
- Examples it writes are synthetic. Do not paste real patient data into FSH.
