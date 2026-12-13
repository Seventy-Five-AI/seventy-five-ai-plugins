# HIPAA security risk analysis: what it must cover

Our own summary for building the register. It is not the regulation's text and not legal
advice. Check the official pages linked in the README when a detail matters.

## The requirement

- **45 CFR 164.308(a)(1)(ii)(A), Risk analysis (Required):** an accurate and thorough
  assessment of the potential risks and vulnerabilities to the confidentiality, integrity and
  availability of the electronic protected health information (ePHI) the organization holds.
- **164.308(a)(1)(ii)(B), Risk management (Required):** security measures that bring those
  risks down to a reasonable and appropriate level. The register's treatment columns are the
  risk management plan.
- **164.308(a)(8), Evaluation:** periodic technical and nontechnical evaluation, and again
  after environmental or operational changes.
- **164.316, Documentation:** keep the analysis and plan in written (electronic is fine) form,
  retained six years from creation or from when last in effect, whichever is later.

The Security Rule does not prescribe a method, format or frequency. OCR expects the method to
be documented and the analysis to be kept current.

## OCR's elements of a risk analysis (2010 guidance), and where each lands in the register

| Element | In the register |
| --- | --- |
| Scope: all ePHI the organization creates, receives, maintains or transmits, on every medium and system | Header "Scope"; the asset inventory |
| Data collection: where ePHI lives and flows (systems, vendors, devices, paper that becomes ePHI) | Asset inventory, data-flow notes, sources list |
| Identify and document threats and vulnerabilities that could reasonably be expected | `threat`, `vulnerability` per row |
| Assess current security measures, and whether they are configured and used properly | `existing_controls` with evidence |
| Determine the likelihood of each threat exploiting each vulnerability | `residual_likelihood` |
| Determine the potential impact | `residual_impact` |
| Determine the level of risk for every threat and vulnerability pair | `residual_score`, `sra_level` |
| Finalize documentation | The register file, its header and change log |
| Periodic review and updates | `review_date`, `last_reviewed`, change log |

## Coverage check against the SRA Tool v3.7 sections

The SRA Tool groups its questions in seven sections. Use them as a completeness check: every
section should have at least one asset or risk row, or a line in the header saying why not.
Record the section number in the `sra_section` column. (Section names paraphrased from the
v3.7 user guide.)

1. SRA basics: the security management process itself (is there a current analysis, an
   owner, a method).
2. Security policies, procedures and documentation.
3. Security and the workforce: access provisioning and removal, training, sanctions.
4. Security and the data: technical safeguards (access control, audit, integrity,
   authentication, transmission and storage encryption).
5. Security and the practice: physical safeguards (facility, workstations, devices, media).
6. Security and vendors: business associate agreements and vendor access to ePHI.
7. Contingency planning: backups, disaster recovery, emergency mode, testing.

## Prompts for finding threats and vulnerabilities

Ask these per asset. Each "no" or "don't know" is a candidate vulnerability; pair it with the
threats that would use it. Regulation references are for orientation.

| Area | Ask | Ref |
| --- | --- | --- |
| Access | Unique IDs for every user and service? MFA for admins and remote access? Access removed on the day someone leaves? Least privilege, reviewed on a schedule? | 164.308(a)(3), (a)(4); 164.312(a)(1), (d) |
| Audit | Are reads and changes of ePHI logged with who, what, when? Are logs protected and reviewed? | 164.312(b); 164.308(a)(1)(ii)(D) |
| Integrity | Can ePHI be altered without detection? Are backups protected from ransomware deletion? | 164.312(c)(1) |
| Transmission | TLS everywhere ePHI moves, including internal hops, email and file transfer? | 164.312(e)(1) |
| Storage | Encryption at rest on databases, object storage, backups, laptops and phones? Key access limited? | 164.312(a)(2)(iv) (addressable) |
| Workforce | Security training at hire and yearly? Phishing tested? Sanctions policy applied? | 164.308(a)(5), (a)(1)(ii)(C) |
| Incidents | Written incident procedure, tested? Breach assessment path to the privacy officer? | 164.308(a)(6) |
| Contingency | Backups tested by a real restore? RTO and RPO known? Emergency access? | 164.308(a)(7) |
| Vendors | BAA with every vendor that stores or processes ePHI? Their HIPAA-eligible scope covers what is used? | 164.308(b)(1); 164.314(a) |
| Devices and media | Inventory of devices with ePHI? Lost-device wipe? Media disposal and reuse? | 164.310(c), (d)(1) |
| Facility | Who can enter where servers, records or workstations are? Visitor control? | 164.310(a)(1) |
| Software | Patching cadence, vulnerability scanning, dependency updates, secure SDLC, secrets kept out of code? | 164.308(a)(1), (a)(5)(ii)(B) |
| Change | Are risky changes reviewed? Does a change trigger a register review? | 164.308(a)(8) |

Common threat sources to consider: phishing and credential theft, ransomware, insider misuse
or snooping, misconfigured cloud storage, lost or stolen devices, vendor compromise, software
vulnerabilities, accidental deletion or misdirected disclosure, power, network or cloud region
outage, fire or flood, and loss of key staff.

## Asset inventory columns

`asset_id`, `asset`, `type` (application, database, storage, endpoint, network, vendor
service, paper-to-scan, people), `holds_ephi` (yes/no/unknown), `ephi_volume` (rough count of
people), `location` (cloud region or site, never a secret or internal URL), `owner`,
`vendor_and_baa` (vendor name and BAA status), `notes`.

`unknown` is allowed and becomes a risk row of its own ("ePHI location not confirmed").

## Proposed changes to the Security Rule

HHS proposed a major Security Rule update in a January 2025 NPRM (asset inventory, network
map and more prescriptive risk analysis content among the proposals). As of December 2026 it
is not final and HHS lists final action as projected for 2027. The register follows the rule
in force; if a user asks, it may add the proposed items as optional rows marked "proposed".
Check the rule's status before telling a user it applies.
