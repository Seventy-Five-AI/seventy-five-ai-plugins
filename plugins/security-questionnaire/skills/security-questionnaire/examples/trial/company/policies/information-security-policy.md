# Information Security Policy

Example Test Co (fictional company, synthetic document for testing). Version 1.2, approved 2026-03-01 by the CTO.

## 1. Access control

1.1 Multi-factor authentication is required for all workforce access to production systems, the cloud console and source control.
1.2 Access to production is granted by role and approved by the system owner.
1.3 Access rights are reviewed every quarter by each system owner; the review record is kept for two years.
1.4 Accounts of departing staff are disabled within one business day of their last working day.

## 2. Encryption

2.1 Customer data at rest is encrypted with AES-256 using keys held in the cloud provider's key management service.
2.2 Customer data in transit over public networks uses TLS 1.2 or higher.
2.3 Encryption keys rotate automatically every year.

## 3. Logging and monitoring

3.1 Security events from production systems are sent to a central log store.
3.2 Security logs are retained for 90 days.

## 4. Secure development

4.1 Every change to production code is reviewed and approved by a second engineer before it merges.
4.2 Dependencies are scanned for known vulnerabilities on every build.

## 5. People

5.1 All staff complete security awareness training when they join and every year after.
