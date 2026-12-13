---
name: vendor-baa-checklist
description: This skill should be used when the user asks "do we need a BAA with this vendor", "review this BAA", "BAA checklist", "onboard a new vendor that will touch PHI", "is this SaaS HIPAA eligible", "vendor security review for PHI", or is about to send PHI to a new cloud service, API, contractor or subcontractor. Decides whether a business associate agreement is needed, checks a BAA against the required HIPAA terms and lists the onboarding steps before any PHI flows.
---

# BAA checklist for a new vendor

Help a team decide whether a new vendor needs a business associate agreement (BAA), check a
draft BAA against the terms HIPAA requires, and list what must be true before PHI flows.
This is a checklist, not legal advice: the final call on a contract belongs to counsel or the
privacy officer. Say so once in the output.

## Step 1: Is a BAA needed?

A BAA is needed when the vendor will create, receive, maintain or transmit PHI on behalf of
a covered entity or another business associate. Ask:

- What data will the vendor see or store? Is it PHI (health information tied to an
  identifiable person), or truly de-identified (Safe Harbor or expert determination)?
- Does the vendor store or process it, even encrypted (cloud hosting, backups, logging,
  analytics, email, support tooling, AI APIs, transcription)? Storage counts even if the
  vendor never looks.
- Is our side a covered entity or a business associate? If a business associate, the vendor
  is a subcontractor and needs a subcontractor BAA with the same restrictions.

Usually **no** BAA: purely a conduit that only transmits without storing beyond transit, data
that is properly de-identified, or a vendor that never touches PHI. Note narrow cases rather
than stretching them; when unsure, recommend a BAA.

Also check the vendor's HIPAA scope: many providers sign a BAA only for specific services or
plans ("HIPAA-eligible services"). Record exactly which services are covered and confirm the
ones we use are on that list.

## Step 2: Check the BAA's required terms (45 CFR 164.504(e))

Mark each `present`, `weak` or `missing`, citing the section of the draft:

1. Permitted and required uses and disclosures of PHI are defined, and the vendor may not use
   or disclose PHI beyond the contract or as required by law.
2. Vendor uses appropriate safeguards and complies with the Security Rule (Subpart C of Part
   164) for electronic PHI.
3. Vendor reports any use or disclosure not provided for by the contract, security incidents,
   and breaches of unsecured PHI (45 CFR 164.410).
4. Subcontractors that handle the PHI agree in writing to the same restrictions.
5. Vendor makes PHI available for individual access (164.524), amendment (164.526) and an
   accounting of disclosures (164.528) as applicable.
6. Where the vendor performs a covered entity's Privacy Rule obligation, it complies with
   the requirements that apply to that obligation.
7. Vendor makes its internal practices, books and records available to HHS.
8. At termination, PHI is returned or destroyed, or, where infeasible, protections extend and
   further use is limited.
9. The covered entity may terminate if the vendor violates a material term.

## Step 3: Check the terms that matter in practice

Not required by the regulation, but flag when absent or weak:

- Breach notification **timeline** shorter than the regulatory outer limit (many teams ask
  for 5 to 10 business days or less) and the content of the notice.
- Data location, encryption at rest and in transit, and who holds the keys.
- Minimum necessary and no use of PHI for the vendor's own purposes (including training
  models or product analytics) unless explicitly allowed.
- Offshore access or storage restrictions, if the organisation has them.
- Indemnification, cyber insurance and cost of breach notification.
- Audit rights or a current SOC 2 Type II or HITRUST report; right to a pen test summary.
- Return or deletion format and timing at exit; deletion certificate.

## Step 4: Onboarding before PHI flows

- [ ] BAA signed by both parties and stored where the privacy officer can find it.
- [ ] Only HIPAA-covered services and plans are enabled; others blocked or not used for PHI.
- [ ] Vendor added to the BAA / vendor inventory with owner, data categories, renewal date.
- [ ] Security review done (questionnaire or report), risks recorded in the risk analysis.
- [ ] Access least privilege: SSO, MFA, named accounts, offboarding path.
- [ ] Logging and audit available for PHI access; retention configured.
- [ ] Data flow diagram updated; minimum necessary data sent.
- [ ] Incident contact on both sides and the notification path tested or documented.
- [ ] Exit plan: how data is returned or deleted.

## Output

Write a short summary: **BAA needed: yes / no / likely (why)**, the covered services, a table
of the nine required terms with status and section, the practical gaps ranked by risk, and
the onboarding checklist with what is still open. Never paste PHI, credentials or the
vendor's confidential pricing into issues or chat; refer to the contract by name and date.
