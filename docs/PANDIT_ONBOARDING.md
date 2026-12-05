# Pandit onboarding and verification

Phase 1 partner onboarding is designed for in-house and verified external Pandits.

## Required application data
- Legal name and public display name
- Verified mobile number and optional email
- Address and service coverage (state, district, city, PIN)
- Qualifications, experience, areas of expertise, languages and Sampradaya/lineage where voluntarily supplied
- Identity, address and qualification document metadata
- Service list, delivery mode, price and weekly availability

## Verification lifecycle
`applied → under_review → verified → active`

A reviewer may instead move an application to `rejected`; an active profile may be `suspended`. A Pandit must never be able to set their own verification status. Only an authorized reviewer/Admin API may approve, reject, activate or suspend a profile. Every transition must be recorded with actor, prior status, new status, reason and timestamp.

## Document security
Migration 0006 stores private object-storage keys and review metadata, not public document URLs or file bytes. Document uploads must use private storage, server-issued upload authorization, strict MIME/size validation, malware scanning and short-lived authorized downloads. Do not expose identity documents on public Pandit profiles.

## Availability and service areas
Service coverage is India-first (state, district, city and six-digit PIN). Offline services must only be offered in areas where an active, verified Pandit has explicitly enabled offline availability. Online services may be offered nationwide where operationally supported.

## Current implementation boundary
Migration 0006 creates the database foundation for Pandit application data, private document metadata, review history and weekly availability. The API workflows, private file upload integration, reviewer UI and end-to-end verification tests are subsequent implementation work. No migration has been applied to a live database because project hosting/database are not provisioned.
