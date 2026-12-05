# Pandit onboarding and verification

Phase 1 partner onboarding is designed for in-house and verified external Pandits.

## Required application data
- Legal name and public display name
- Verified mobile number and optional email
- Address and service coverage (state, district, city, PIN)
- Qualifications, experience, areas of expertise, languages and Sampradaya/lineage where voluntarily supplied
- Qualification and general supporting documents only where necessary and proportionate; avoid collecting identity/financial document copies
- Service list, delivery mode, price and weekly availability

## Phase 1 document collection policy

The Pandit portal is the primary channel for registration and ordinary, non-sensitive supporting documents only. Examples may include a profile photograph and general qualification/supporting material that does not expose highly sensitive personal or financial information. Collect only what is necessary for onboarding and verification.

Additional documents outside this limited portal scope may be requested separately by the verification team and received through the approved business email process during Phase 1. The Admin record must track the request and its progress using these statuses:
- `email_requested`
- `received`
- `under_review`
- `approved`
- `rejected`

Email must not be treated as a secure document vault. Do not request Aadhaar, PAN, bank account details, passwords, OTPs, or other highly sensitive identity/financial information through ordinary email. If such information is legally necessary, pause and establish a dedicated, access-controlled secure collection process with a defined retention/deletion policy first. Prefer verification methods that avoid retaining copies of sensitive identity documents.

The limited Phase 1 policy does not authorize broad document uploads. R2 and malware-scanner upload infrastructure are not provisioned or production-approved; all upload feature flags must remain off. Do not collect real documents through the current upload implementation. Any future expansion to additional portal uploads requires a separate security, privacy, retention, scanner, storage and operational review.

## Verification lifecycle
`applied → under_review → verified → active`

A reviewer may instead move an application to `rejected`; an active profile may be `suspended`. A Pandit must never be able to set their own verification status. Only an authorized reviewer/Admin API may approve, reject, activate or suspend a profile. Every transition must be recorded with actor, prior status, new status, reason and timestamp.

## Document security
Migration 0006 stores private object-storage keys and review metadata, not public document URLs or file bytes. Any future portal upload must use private storage, server-issued upload authorization, strict MIME/size validation, malware scanning and short-lived authorized downloads. Phase 1 portal upload categories are limited to qualification/general documents; identity, address and experience upload categories remain disallowed. Verification requires an approved qualification document, not an identity-document copy. Do not expose documents on public Pandit profiles. Phase 1 collection restrictions above take precedence over the broader future storage design.

## Availability and service areas
Service coverage is India-first (state, district, city and six-digit PIN). Offline services must only be offered in areas where an active, verified Pandit has explicitly enabled offline availability. Online services may be offered nationwide where operationally supported.

## Current implementation boundary
Migration 0006 creates the database foundation for Pandit application data, private document metadata, review history and weekly availability. The API workflows, private file upload integration, reviewer UI and end-to-end verification tests are subsequent implementation work. No migration has been applied to a live database because project hosting/database are not provisioned.
