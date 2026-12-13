---
name: fhir-shorthand
description: This skill should be used when the user asks to "write a FHIR profile", "add an extension in FSH", "write FSH", "create a ValueSet or CodeSystem in FSH", "compile with SUSHI", "fix a SUSHI error", "set up sushi-config.yaml", "add US Core as a dependency", "run the IG Publisher", "read the QA report", "fix qa.html errors", "make the examples validate", or "review this FSH"; or when a repo contains sushi-config.yaml, input/fsh/*.fsh or fsh-generated/. Covers authoring and reviewing FHIR Shorthand, the SUSHI build, the HL7 IG Publisher and its QA report.
---

# FHIR Shorthand (FSH), SUSHI and the IG Publisher

FSH is a text language for FHIR conformance resources and examples. SUSHI compiles it to FHIR
JSON in `fsh-generated/`. The HL7 IG Publisher runs SUSHI, validates every resource and example,
renders the guide and writes a QA report. Treat the QA report, not SUSHI's summary, as the
definition of "valid".

Written against FSH 3.0.0, SUSHI 3.21.x and IG Publisher 3.0.x. Check versions first
(step 1); when the project pins different ones, follow the project.

## 1. Read the project before writing

1. Find `sushi-config.yaml`. Note `fhirVersion`, `canonical`, `id`, `FSHOnly`, `dependencies`
   (package id and version, for example `hl7.fhir.us.core: 6.1.0`) and `instanceOptions`.
2. List `input/fsh/**/*.fsh`. Learn the house layout (one file per item, or grouped by
   profiles / extensions / terminology / examples), naming (`Name` vs `Id`, `$Alias` prefix),
   and any shared `RuleSet`s before adding new ones.
3. Check tool versions: `npx fsh-sushi --version` (or `sushi -v`), `npm view fsh-sushi version`
   for the latest, `java -version`, and `fsh.ini` (it can pin `sushi-version`). Do not upgrade a
   pinned SUSHI or a dependency version without saying so.
4. Read the parent definitions before constraining them. For a US Core profile, open the
   StructureDefinition in the package cache (`~/.fhir/packages/hl7.fhir.us.core#<version>/package/`)
   or on the published guide. Note which elements are already `1..`, Must Support, or bound.

## 2. Write FSH

Use `references/fsh-rules.md` for exact syntax. Key habits:

- **Profile on the right parent.** Use the parent's `name` or canonical URL in `Parent:`
  (`USCorePatientProfile`, or `http://hl7.org/fhir/us/core/StructureDefinition/us-core-patient`).
  Profiles may only narrow: tighter cardinality, narrower types, stronger bindings. Never loosen
  what the parent requires.
- **Metadata on every item.** Give `Id` (lower-kebab, max 64 chars, unique per resource type),
  `Title` and `Description`. SUSHI builds the canonical URL from `canonical` + type + `Id`.
- **Extensions.** Set `Context:` (FSH 3.0) so the extension says where it may be used. Constrain
  `value[x]` with `only`, bind it, and add it to a profile with
  `* extension contains Ext named sliceName 0..1 MS`.
- **Bindings.** Pick the strength deliberately: `required` only when the codes are closed;
  `extensible` when other codes are allowed only if none fit. Bind to a ValueSet canonical, never
  to a CodeSystem.
- **ValueSets and CodeSystems.** Declare local codes in a `CodeSystem` with display and
  definition, then `include codes from system X` in a ValueSet. Reference external codes through an
  `Alias` (`$LNC = http://loinc.org`). Never paste licensed content (SNOMED CT descriptions, CPT
  descriptors) into a CodeSystem; reference the codes and let a licensed terminology server supply
  displays.
- **Invariants.** Write FHIRPath in `Expression:`, set `Severity: #error` or `#warning`, and
  attach with `obeys`. Give each invariant a project-prefixed key (`htest-pat-1`).
- **Must Support.** Flag `MS` only on elements the guide documents an obligation for; when
  narrowing a US Core profile, inherited MS flags stay.
- **Reuse with RuleSets.** Repeated metadata or slices go in a `RuleSet`, inserted with
  `* insert Name` (parameterized: `* insert Name(arg1, arg2)`).

## 3. Write examples that match their profiles

Every profile gets at least one `Instance` with `InstanceOf:` the profile and `Usage: #example`.

- Fill every element the profile (and its parents) makes `1..` and every Must Support element
  that a realistic record would carry.
- Use slice names in paths (`extension[contactPreference].valueCodeableConcept`,
  `category[us-core]`), and soft indexes `[+]` / `[=]` for repeating elements.
- Use codes that are in the bound ValueSet. For a `required` binding the code must be a member.
- Keep data synthetic and visibly fake: names such as `Htest`, state `ZZ`, phone `555-01xx`,
  identifiers under an `example.org` system. Never use real patient data.
- Reference other examples by `Reference(OtherInstanceId)` so the publisher resolves them.

## 4. Compile with SUSHI

```
npx fsh-sushi build .          # or: sushi build .
```

- Output goes to `fsh-generated/resources/` and is wiped on each run: never hand-edit it.
- The first build downloads dependency packages into `~/.fhir/packages`; that needs network
  access to the FHIR package registry.
- Read the summary line (errors and warnings count) and the whole log above it: a failed package
  download shows as an `error` line near the top. SUSHI exits non-zero on errors. Fix every
  error; read every warning.
  `references/troubleshooting.md` maps common SUSHI messages to fixes.
- `-s` writes snapshots, `-p` writes preprocessed FSH to `_preprocessed` (useful to see what a
  RuleSet expanded to), `-l debug` adds detail.
- SUSHI checks paths, cardinality, types, slices and local codes. It does **not** run full
  validation: an example can compile cleanly and still fail invariants, external ValueSet
  membership or reference resolution. That is the IG Publisher's job (step 5).

## 5. Run the IG Publisher

Needs a Java JDK on `PATH` and, for the rendered site, Jekyll. Projects made with `sushi init`
carry the HL7 scripts `_build.sh` / `_build.bat`:

```
./_build.sh update     # download publisher.jar into input-cache/ (about 200 MB)
./_build.sh build      # java -jar input-cache/publisher.jar -ig .
./_build.sh notx       # same with -tx n/a (no terminology server; offline)
./_build.sh nosushi    # skip the SUSHI step (-no-sushi) after a separate sushi build
```

Without the scripts: `java -jar publisher.jar -ig .` from the project root. The publisher runs
SUSHI itself unless given `-no-sushi`. A full run can take minutes; run it in the background and
read the output when it ends.

Offline (`-tx n/a`) runs skip terminology validation, so code membership errors will not
appear. Say so when reporting results from such a run.

## 6. Read the QA report

Open `output/qa.html` (summary counts at the top: errors, warnings, information, broken links).
Also look for machine-readable siblings in `output/` (for example `qa.json` or `qa.txt`) and
prefer those for counting. Then:

1. **Errors first, grouped by resource.** Each message names the file
   (`StructureDefinition-htest-patient.json`, `Patient-HtestPatientExample.json`), the element
   path and the rule. Map the generated file back to its FSH item by `Id`.
2. **Decide where the fix belongs.** An example missing a required element: fix the example.
   An example that is right but fails the profile: the profile is wrong. A code not in a
   ValueSet: fix the code or the binding, not the validator.
3. **Warnings and broken links next.** Unresolved canonicals often mean a missing
   `dependencies` entry or a typo in an `Alias`.
4. **Suppress only with a reason.** Known, accepted warnings go in `input/ignoreWarnings.txt`
   with a comment explaining why. Never suppress errors to get a clean report.

`references/troubleshooting.md` lists common QA messages and their usual cause.

## 7. Review FSH

When asked to review FSH, check and report with `file:line` for each finding:

- Parent is the intended base and version; no rule loosens a parent constraint.
- Every item has `Id`, `Title`, `Description`; ids are unique per type and stable (changing an
  `Id` changes the canonical URL and breaks references).
- Extensions declare `Context`; `value[x]` is typed and bound.
- Binding strengths fit the use; bindings point to ValueSets; no licensed text is embedded.
- Invariants have valid FHIRPath, a severity and a unique key.
- Must Support flags match documented obligations.
- Every profile has a valid example; examples are synthetic and use slice names correctly.
- `sushi-config.yaml` dependencies are pinned to real versions (not `current` or `dev` in a
  release build) and match the profiles' parents.
- SUSHI builds with 0 errors; the latest QA report has 0 errors, and each suppressed warning has
  a reason.

Rank findings: errors that break the build or validation, then conformance problems, then style.

## Report

End with what was run and what it showed, for example: "SUSHI 3.21.1: 0 errors, 0 warnings,
5 resources. IG Publisher not run (no Java on this machine)." Never claim the guide validates
from a SUSHI run alone.

## Additional resources

- **`references/fsh-rules.md`**: FSH item and rule syntax, `sushi-config.yaml` keys.
- **`references/troubleshooting.md`**: common SUSHI and QA report messages with fixes.
- **`examples/htest-ig/`**: a minimal synthetic project (US Core 6.1.0 patient profile,
  extension, CodeSystem, ValueSet, invariant, example) that builds with 0 errors and 0 warnings in SUSHI 3.21.1.
- Official pages: FSH specification <https://build.fhir.org/ig/HL7/fhir-shorthand/>,
  FSH School and SUSHI docs <https://fshschool.org/docs/>, IG Publisher scripts
  <https://github.com/HL7/ig-publisher-scripts>, IG Publisher releases
  <https://github.com/HL7/fhir-ig-publisher/releases>.
