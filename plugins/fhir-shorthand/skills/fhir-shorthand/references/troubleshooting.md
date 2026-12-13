# SUSHI and QA report troubleshooting

The first five SUSHI rows and the package and menu rows were reproduced with SUSHI 3.21.1; the
others are paraphrased. Message text can change between
releases; match on the meaning, not the exact words. Each SUSHI error names the `.fsh` file and
line; fix it there, never in `fsh-generated/`.

SUSHI exits non-zero when the build has errors (in 3.21.1 the exit code was the error count), so
`npx fsh-sushi build . && <next step>` stops on a broken build. A failed package download is
reported as an `error` line near the top of the log; read the whole log, not only the summary box.

## SUSHI build messages

| Message (gist) | Usual cause | Fix |
| --- | --- | --- |
| `Cannot constrain cardinality to 0..*, as it does not fit within the original 1..* cardinality` | A profile tries to loosen its parent. | Remove the rule, or tighten instead (`1..1`). If the parent really is too strict, profile a different base. |
| `Cannot override required binding with example binding` | Weakening a parent's binding. | Keep the parent strength or make it stronger; bind to a subset ValueSet if the codes must narrow. |
| `Code "x" is not defined for system Y` | Example or rule uses a code missing from a local CodeSystem. | Use an existing code, or add the concept to the CodeSystem if it belongs there. |
| `The element or path you referenced does not exist: birthdate` | Path typo or wrong case (`birthDate`), wrong resource, or a slice name that was never declared. | Check the element name in the base resource or parent profile; declare slices with `contains` first. |
| `Element Patient.gender has minimum cardinality 1 but occurs 0 time(s)` | Example misses an element the profile chain requires (here from US Core). | Add the element to the example. Read the parent profile for every `1..` element. |
| `Cannot resolve element from path` / `Cannot find definition for Instance` / unresolved `Parent` | Parent or `InstanceOf` name not found: typo, or the package that defines it is not in `dependencies`. | Use the exact `name`, `id` or canonical URL; add the package to `dependencies` with a version. |
| `Failed to download <package>#<version> from the registry` then `Valid StructureDefinition resource not found` | Network hiccup or a partial download of a large package (for example `hl7.fhir.r4.core`). | Re-run; if it persists, delete that package folder in `~/.fhir/packages` and re-run. Check the version exists on the registry. |
| `No "menu" property or file was found` (warning) | No navigation defined for the rendered guide. | Add `menu:` to `sushi-config.yaml` or provide `input/includes/menu.xml`. |
| Duplicate id or name warnings | Two items of the same type share an `Id`. | Rename one; ids must be unique per resource type. |
| Assigned value conflicts with a pattern or fixed value | Example sets a value that differs from one the profile fixed. | Use the profile's value, or move the fixed value out of the profile if it was wrong. |

When a RuleSet is involved, build with `-p` and read `_preprocessed/` to see the expanded rules
and the line they came from.

## IG Publisher QA report (`output/qa.html`)

The publisher validates every resource and example against its profiles, the FHIR core rules and
(online) terminology servers. Typical findings and where the fix belongs:

| Finding (gist) | Usual cause | Fix |
| --- | --- | --- |
| Constraint failed (an invariant key such as `htest-pat-1` or `us-core-6`) on an example | Example does not meet a FHIRPath rule from the profile chain. | Fix the example data. If the example is right, fix the invariant expression. |
| Code not in value set (required binding) | Example code is outside the bound ValueSet. | Use a member code; do not weaken the binding to pass. |
| Unknown code / unable to check code system | Code typo, wrong system URI, or an offline run (`-tx n/a`). | Check the system alias and code; re-run online before concluding. |
| Unable to resolve reference / canonical | A `Reference(X)` to an instance that does not exist, or a canonical from a missing dependency. | Create the referenced example, fix the id, or add the dependency. |
| Slice not matched / does not match any slice | Example element does not satisfy the slice discriminator (for example a missing fixed code). | Give the element the discriminating value the slice requires. |
| Profile not found for `meta.profile` | `instanceOptions.setMetaProfile` points at a profile that is not in the build or dependencies. | Fix `InstanceOf`, or add the dependency. |
| Broken links (HTML) | Page links to a renamed artifact or a missing page. | Fix the link in `input/pagecontent/`; re-run. |
| Warnings about missing descriptions, publisher, jurisdiction, or experimental | Metadata gaps. | Fill the metadata in FSH (`Description`, caret rules) or `sushi-config.yaml`. |

Suppression: accepted warnings go in `input/ignoreWarnings.txt`, each with a comment line saying
why. Follow the file format the current publisher documents (the file starts with a header line;
the publisher shows the exact message text to copy). Errors are not suppressed.

## Checking examples outside a full IG build

When only the examples need validating (for example in CI without Jekyll), the standalone HL7
FHIR validator (`validator_cli.jar` from <https://github.com/hapifhir/org.hl7.fhir.core/releases>)
can validate `fsh-generated/resources/*.json` against the profiles. Load the guide's own
definitions and dependencies with `-ig` (for example `-ig fsh-generated/resources -ig
hl7.fhir.us.core#6.1.0`) and set `-version 4.0.1`. It needs Java, like the publisher.
