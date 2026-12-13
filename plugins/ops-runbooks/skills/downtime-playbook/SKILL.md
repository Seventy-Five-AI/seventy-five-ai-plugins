---
name: downtime-playbook
description: This skill should be used when the user says "the EHR is down", "Epic/Cerner/athena is down", "clearinghouse outage", "payer portal is down", "eligibility checks failing", "claims not going out", "plan EHR downtime", "write a downtime playbook", "downtime procedures", or asks how to run, communicate or recover from a planned or unplanned EHR, payer or clearinghouse outage. Walks through confirm, declare, operate on downtime procedures, recover and reconcile, and can write a site playbook.
---

# Payer and EHR downtime playbook

Guide a team through an EHR, payer or clearinghouse outage, live or planned, and write a
playbook a site can keep. Two modes:

- **Live outage**: work the phases below in order, keep a running UTC log, and keep replies short.
- **Write a playbook**: produce the same phases as a document tailored to the site's systems.

Patient safety comes before revenue. When the EHR is down, clinical workflows (meds,
orders, results, allergies) get attention before billing.

## Phase 1: Confirm and size

1. Confirm it is not local: try a second user, workstation and network; check the vendor or
   payer status page and any clearinghouse notices.
2. Name the scope: which system (EHR, interface engine, clearinghouse, a single payer), which
   functions (login, orders, results, eligibility 270/271, claim status 276/277, claims 837,
   remittance 835, prior auth 278), which sites.
3. Open a vendor or payer ticket and record its number and the time.

## Phase 2: Declare and communicate

1. Declare downtime by the site's threshold (often 15 to 30 minutes of an unplanned outage,
   or immediately for a clinical system). Name an incident lead.
2. Notify: clinical leads, front desk and scheduling, revenue cycle, IT and interface team,
   and leadership. Say what is down, what to do instead, and when the next update comes.
3. Set an update cadence (for example every 30 minutes) and keep it even when nothing changed.

## Phase 3: Operate on downtime procedures

**EHR down:**
- Switch to the read-only downtime viewer or the latest downtime report set (census,
  medication administration records, active orders, allergies, schedules). Note the time the
  reports were generated; anything after that is unknown.
- Use paper or offline downtime forms for orders, notes, medication administration and
  registration. Number forms and track who has which.
- Phone critical results and stat orders; read back and document.
- Register new patients with temporary identifiers per site policy; never reuse numbers.

**Payer or clearinghouse down:**
- Eligibility: use the payer phone line or a second channel; document the reference number.
  Follow the site's policy for seeing patients with unverified coverage.
- Claims: hold and queue; do not resubmit repeatedly. Record the batch IDs that were in
  flight and whether acknowledgements (999, 277CA) came back.
- Prior auth: use payer phone or fax; record auth numbers. Ask the payer whether
  retroactive authorization will be accepted for the outage window.
- Track every affected claim against the payer's timely-filing limit.

Never send PHI to an unapproved channel (personal email, consumer messaging) as a workaround.

## Phase 4: Recover and reconcile

1. Confirm recovery with the vendor or payer and with a real test transaction before
   announcing "up".
2. Back-enter downtime documentation into the EHR, labelled with the actual time of care, in
   priority order: medications and allergies, orders and results, then notes and charges.
3. Merge temporary patient identifiers into the right records; check for duplicates.
4. Replay queued interface messages and claim batches once, in order, and watch for
   rejections and duplicates (compare counts sent against acknowledgements).
5. Reconcile eligibility and auth reference numbers gathered by phone into the record.
6. Announce the end of downtime with what still needs back-entry and who owns it.

## Phase 5: Close out

- Keep the paper forms per the retention policy; they are part of the legal record.
- Write an incident write-up (the `incident-writeup` skill) for unplanned outages, including
  the time downtime reports were last refreshed and any care decisions made without data.
- Feed gaps into the playbook: missing reports, stale contact lists, forms no one could find.

## Writing a site playbook

When asked for a document, gather the site's systems, vendor and payer contact routes
(placeholders, not real numbers, unless the user provides them), downtime report locations,
form locations, the declaration threshold and the roles. Produce the five phases above as
checklists with owners by role, plus a one-page "first 15 minutes" card at the top. Recommend
a review against the ONC SAFER Guide on contingency planning and a scheduled downtime drill.

## Limits

This is an operational checklist, not clinical guidance or a substitute for the site's
approved downtime policy; where the two differ, the site policy wins.
