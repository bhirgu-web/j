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


## Phase 1 Pandit mobile OTP registration

Pandit self-registration uses a dedicated OTP audience and is separate from customer OTP:
- `POST /api/v1/pandit/auth/send-otp` with `{ "phoneNumber": "9876543210" }`
- `POST /api/v1/pandit/auth/verify-otp` with `{ "phoneNumber": "9876543210", "otp": "123456" }`
- Successful verification creates a Pandit-only account (or signs in an existing Pandit-only account) and issues an 8-hour Pandit-audience session.
- The Pandit portal proxy stores the token in its HttpOnly, Secure-in-production, SameSite=Strict cookie; the browser does not receive or persist the bearer token.
- Customer, staff, mixed-role and suspended accounts cannot be converted or used through Pandit OTP.
- OTP is six digits, expires in five minutes, is single-use, permits at most five attempts, has a 60-second resend delay, and uses hashed phone/IP rate-limit keys (5 requests/hour/phone; 20/hour/IP).
- Challenges and rate limits use Pandit-specific tables; raw OTP values are never persisted or logged.
- MSG91 delivery requires private API environment values `MSG91_AUTH_KEY` and `MSG91_OTP_TEMPLATE_ID`; delivery is unavailable until configured. `OTP_HASH_SECRET` (or the existing strong `AUTH_TOKEN_SECRET` fallback) must be at least 32 characters.
- OTP verification creates only the account. The Pandit must still submit the full application and required qualification evidence; Admin review controls verification and activation. No account is automatically marked verified or active.
