Instance: HtestPatientExample
InstanceOf: HtestPatient
Title: "HTEST Patient Example"
Description: "Synthetic patient. Not a real person."
Usage: #example
* identifier.system = $HtestMRN
* identifier.value = "HTEST-0001"
* name.family = "Htest"
* name.given = "Zaria"
* gender = #female
* birthDate = "1980-01-01"
* telecom.system = #phone
* telecom.value = "555-0101"
* address.state = "ZZ"
* extension[contactPreference].valueCodeableConcept = HtestContactPreferenceCS#text "Text message"
