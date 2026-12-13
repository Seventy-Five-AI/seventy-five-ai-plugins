# FSH quick reference

A working summary in our own words, checked against FSH 3.0.0
(<https://build.fhir.org/ig/HL7/fhir-shorthand/reference.html>). The specification is the
authority; open the linked section when a rule is not covered here. Items marked TU are Trial Use
in FSH 3.0.0 and SUSHI supports them.

## Items (declarations)

| Item | Keywords | Notes |
| --- | --- | --- |
| `Profile:` | `Parent:` (required), `Id`, `Title`, `Description` | Constrains a resource or datatype. |
| `Extension:` | `Parent` (optional), `Id`, `Title`, `Description`, `Context` (TU) | Default parent is `Extension`. |
| `Logical:` | `Parent`, `Id`, `Title`, `Description`, `Characteristics` (TU) | Logical model; elements added with add element rules. |
| `Resource:` | `Parent`, `Id`, `Title`, `Description` | Custom resource (rare outside FHIR core work). |
| `Instance:` | `InstanceOf:` (required), `Title`, `Description`, `Usage` | `Usage:` `#example` (default), `#definition` (conformance resources such as SearchParameter, CapabilityStatement), `#inline` (only used inside another instance, for example a `contained` resource or Bundle entry). |
| `ValueSet:` | `Id`, `Title`, `Description` | Include and exclude rules. |
| `CodeSystem:` | `Id`, `Title`, `Description` | Local concepts; hierarchy by indentation. |
| `Invariant:` | `Description`, `Expression`, `Severity`, `XPath` | Key is the item name. `Severity:` `#error` or `#warning`. XPath is not used in R5. |
| `Mapping:` | `Source:`, `Target:` (required), `Id`, `Title` | Mapping rules `* path -> "target" "comment"`. |
| `RuleSet:` | none | Reusable rules; parameterized with `RuleSet: Name(a, b)` and `{a}` in the body. |
| `Alias:` | none | `Alias: $LNC = http://loinc.org`. Global; only replaces full URIs. |

`Context:` forms (TU): an element path (`Context: Patient`, `Context: Patient.contact.telecom`,
`Context: USCoreCarePlanProfile.category[AssessPlan].coding`), a profile URL with a `#` path, a
quoted FHIRPath expression (`Context: "(Condition | Observation).code"`), or a comma-separated
list of any of these.

## Rules

| Rule | Example |
| --- | --- |
| Cardinality | `* identifier 1..*` / `* deceased[x] 0..0` |
| Flags | `* name MS` / `* status SU ?!` (also `N`, `TU`, `D`) |
| Cardinality and flags | `* telecom 1..* MS` |
| Binding | `* code from MyVS (required)` (`example`, `preferred`, `extensible`, `required`) |
| Type (only) | `* value[x] only Quantity or CodeableConcept` / `* subject only Reference(Patient or Group)` / `* definition[x] only Canonical(PlanDefinition)` |
| Assignment (pattern) | `* code = $LNC#8867-4 "Heart rate"` |
| Assignment (fixed) | `* code = $LNC#8867-4 (exactly)` |
| Quantity with UCUM | `* valueQuantity = 72 '/min' "beats/minute"` |
| Reference | `* subject = Reference(HtestPatientExample)` |
| Contains (slices) | `* component contains systolic 1..1 MS and diastolic 1..1 MS` |
| Contains (extensions) | `* extension contains MyExt named myExt 0..1 MS` (an extension name, id or URL; `named` gives the slice name) |
| Slicing setup | `* component ^slicing.discriminator.type = #pattern`, `* component ^slicing.discriminator.path = "code"`, `* component ^slicing.rules = #open` |
| Obeys | `* obeys htest-1` (whole item) / `* name obeys htest-2` (one element) |
| Caret (metadata) | `* ^status = #active` / `* ^experimental = true` / `* code ^short = "..."` |
| Insert | `* insert CommonMetadata` / `* insert Named(foo, "bar")` / path context: `* name insert NameRules` |
| Path rule | `* name` on its own line, with indented children (`  * given MS`) |
| Add element (Logical) | `* weight 0..1 Quantity "Body weight" "Weight measured at the visit."` |
| Mapping | `* identifier -> "PID-3" "Patient identifier"` |

Indentation: two spaces per level puts the indented rule's path under the parent rule's path.
This works for any rule, not only path rules.

Soft indexes for repeating elements in instances: `[+]` moves to the next index (first use on an
empty array means `[0]`), `[=]` stays on the current one.

```
* name[+].given = "Zaria"
* name[=].family = "Htest"
* telecom[+].system = #phone
* telecom[=].value = "555-0101"
```

## ValueSet rules

```
* include codes from system HtestCS                              // whole local system
* include $LNC#8867-4 "Heart rate"                                // one code (the word include is optional)
* include codes from system $SCT where concept is-a #123456789    // filter (illustrative code)
* include codes from valueset OtherVS
* exclude $LNC#8310-5
```

## CodeSystem rules

```
* #parent "Parent display" "Definition of parent"
  * #child "Child display" "Indented two spaces: child of #parent"
* #parent ^designation[0].value = "Alternate display"    // caret rule on one concept
```

Set `* ^caseSensitive = true` and, for local test systems, `* ^experimental = true`.

## sushi-config.yaml

Minimum for an IG build: `id`, `canonical`, `name`, `status`, `version`, `fhirVersion`,
`copyrightYear`, `releaseLabel`. Usually also: `title`, `description`, `license`, `publisher`,
`dependencies`. `url` defaults to `{canonical}/ImplementationGuide/{id}`; `packageId` defaults to
`id`.

```yaml
id: example.fsh.ig
canonical: http://example.org/fhir/example
name: ExampleIG
status: draft
version: 0.1.0
fhirVersion: 4.0.1
copyrightYear: 2026+
releaseLabel: ci-build
dependencies:
  hl7.fhir.us.core: 6.1.0
```

- `FSHOnly: true` converts FSH to JSON only (no ImplementationGuide resource); then only
  `canonical` and `fhirVersion` are needed. Use it when the resources feed a server rather than a
  published guide.
- Dependency versions: an exact version for release builds. `current` (latest CI build),
  `current$branch`, `dev` (local cache) and `latest` exist for development; do not ship them.
- Extended dependency form: `hl7.fhir.us.core: { id: uscore, uri: <IG url>, version: 6.1.0 }`.
- `instanceOptions`: `setMetaProfile` (`always` default, `never`, `inline-only`,
  `standalone-only`), `setId` (`always` default, `standalone-only`), `manualSliceOrdering`.
- `pages`, `menu`, `parameters`, `groups`, `resources` control the rendered guide. Supplying
  `pages` turns off automatic page generation.

Pick the dependency version the guide is meant to conform to. For US Core, check the versions on
the package registry (`https://packages.fhir.org/hl7.fhir.us.core`) and the version the target
certification or program names; the newest is not always the one required.
