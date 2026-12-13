CodeSystem: HtestContactPreferenceCS
Id: htest-contact-preference
Title: "HTEST Contact Preference Codes"
Description: "Synthetic local codes for how a patient prefers to be contacted. Example only."
* ^caseSensitive = true
* ^experimental = true
* #phone "Phone" "Contact by phone call."
* #text "Text message" "Contact by SMS text message."
* #portal "Portal" "Contact through the patient portal."

ValueSet: HtestContactPreferenceVS
Id: htest-contact-preference
Title: "HTEST Contact Preference"
Description: "All codes from the synthetic HTEST contact preference code system."
* ^experimental = true
* include codes from system HtestContactPreferenceCS
