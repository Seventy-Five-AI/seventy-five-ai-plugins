Extension: HtestContactPreference
Id: htest-contact-preference
Title: "HTEST Contact Preference"
Description: "How the patient prefers to be contacted. Synthetic example extension."
Context: Patient
* value[x] only CodeableConcept
* valueCodeableConcept 1..1
* valueCodeableConcept from HtestContactPreferenceVS (required)

Invariant: htest-pat-1
Description: "At least one phone or email contact point is present."
Expression: "telecom.where(system = 'phone' or system = 'email').exists()"
Severity: #error

Profile: HtestPatient
Parent: USCorePatientProfile
Id: htest-patient
Title: "HTEST Patient"
Description: "US Core Patient with a required contact point and an optional contact preference. Synthetic example."
* obeys htest-pat-1
* extension contains HtestContactPreference named contactPreference 0..1 MS
* telecom 1..* MS
