# Phase 1A — Shared Astrology Engineering Foundation

Status: architecture baseline; research/customer features remain disabled until their own acceptance gates pass.

## Objective
Establish one reusable, deterministic, testable foundation for Kundli, Panchang, multi-system prediction and Upaya/Sadhana. Kundli and Panchang are the first customer-facing product scope (Phase 1A). Business operations remain Phase 1B.

## Architectural layers
1. Astronomical kernel — UTC instants, Julian day/time scales, coordinates, IANA timezones, sunrise/sunset/moonrise/moonset, planetary longitudes, ayanamsha and node conventions. Provider and version are explicit.
2. Calendar and chart calculations — Panchang limbs and transition instants; natal chart, houses and divisional charts. Pure deterministic functions wherever possible.
3. Tradition/profile layer — named, versioned rule profiles (Parashari, Jaimini, KP, Tajika/Varshaphal, Lal Kitab, Nadi traditions, Prashna, Samudrik, Muhurta, Rashtriya Panchang and regional Panchang). No silent rule mixing.
4. Interpretation knowledge layer — source-attributed rules, text/edition/chapter/verse references, lineage, reviewer, language and limitations. Classical texts such as Varahamihira's works are searchable sources; a text corpus is not automatically an algorithm.
5. Upaya/Sadhana knowledge layer — separately versioned Satvic Upaya, Mantra, Tantra, Satvic Tantra, Yantra, Puja/Homa/Anushthan and Graha Shanti records. It does not alter astronomical calculations.
6. Application/API layer — validated request/response contracts, saved charts, daily Panchang, report generation and search.
7. Presentation layer — Customer, Pandit, Jyotishi, Admin and Super Admin experiences with role-appropriate actions and privacy boundaries.
8. Audit and provenance layer — calculation profile/version, ephemeris/provider version, inputs, source provenance, actor, timestamp and report history.

## Shared calculation contract
Every calculation/report must record calculation ID and schema version; profile ID and rule-set version; UTC birth/event instant and original local input; IANA timezone and resolved offset; latitude, longitude and elevation provenance; ayanamsha, node and house conventions where applicable; ephemeris/calculation provider and version; rounding and boundary policy; warnings, precision/sensitivity and known limitations; and source references for interpretive rules separately from astronomical data.
Never infer missing coordinates, birth time, timezone, source verses or lineage rules. Return explicit validation errors or uncertainty warnings.

## Separation rules
- Panchang local-location and Rashtriya Central Station profiles are separate and non-interchangeable.
- Natal astronomical calculations are separate from tradition-specific predictions.
- Prediction systems remain independently attributable in single-method, comparison and integrated reports.
- Remedies are separate from predictions and carry their own sources, eligibility and review state.
- Samudrik observations require user-provided inputs; do not infer physical features from a birth chart.
- Role access to a method catalogue does not grant unrestricted access to customer personal data.

## Method and content lifecycle
Use explicit states: research, practitioner_review, approved, enabled, deprecated. A method/remedy cannot be enabled until its source corpus, convention, tests, practitioner approval, report disclosure, permissions and audit coverage pass acceptance. Research items remain discoverable but clearly marked unavailable for authoritative customer predictions.

## Role and security baseline
Pandit, Jyotishi, Admin and Super Admin can discover the complete method/remedy catalogue. Execution, authoring, approval, publication and global configuration are separate permissions. Customer birth data and reports remain protected by assignment, consent and privacy rules. Every report generation, comparison, source/rule change and approval is audit logged.

## Test strategy
- Unit tests for pure calculation functions and exact boundaries (before/at/after).
- Golden fixtures from named authoritative sources and independent ephemeris comparisons.
- Property tests for valid ranges, normalization, timezone conversion and deterministic repeatability.
- Integration tests for API, persistence, report versioning and access control.
- Role matrix tests for all four roles and customer-data isolation.
- Regression fixtures for each tradition/profile; no cross-profile leakage.
- UI acceptance for chart rendering, tables, report exports and mobile layouts.
- Practitioner acceptance for interpretations, festivals, muhurta and remedies.

## Delivery sequence
1. Approve this shared architecture and calculation metadata contract.
2. Inventory existing astrology modules and map them to the layers above.
3. Define source/convention registry and profile versioning.
4. Implement shared validation, time/location and provenance utilities.
5. Build the Kundli Varga and Panchang engines on this foundation.
6. Add prediction and remedy knowledge catalogues after source/permission contracts exist.
7. Complete independent validation and practitioner/customer acceptance.

## Explicit non-goals at this stage
No production feature activation, customer prediction enablement, paid remedy booking, payment activation, production deployment or destructive database changes. No claim of a complete/verified calculation solely because a UI option exists.


## Interpretation knowledge and source provenance registry

Interpretive rules are stored separately from astronomical calculations. Each source record captures a stable source ID, title, author/compiler where known, editor/translator, tradition, language, edition, publisher/year where known, source type, and a precise locator (chapter/verse, page, section, URL, or catalogue identifier). Each rule has its own stable ID and version, named tradition, domain, statement, source IDs, limitations, evidence status, and reviewer decision.

Evidence states are explicit: proposed, needs_locator, partially_verified, reference_only, tradition_specific, verified, and deprecated. A rule may be marked verified only when its referenced source records exist, at least one has a precise locator, and an identified reviewer has approved it with a canonical UTC review timestamp. Structural validation is not scholarly verification. No rules are pre-seeded as verified; source editions and rule statements require actual inspection and subject-matter review.

This registry is provenance metadata, not a prediction engine, a text database, a publication workflow, or an authorization system. Access control, persistence, source-content licensing, and practitioner governance remain separate implementation work.


## Knowledge catalogue authorization and audit policy

The Phase 1A knowledge catalogue has an explicit role/action policy for customer, pandit, jyotishi, admin, and super_admin. All five roles may discover the catalogue and view source/rule records. Pandit and Jyotishi may execute eligible knowledge for authorized workflows. Admin may create and review records but cannot approve or publish. Super Admin alone may approve, publish, and configure calculation profiles. Customer catalogue visibility does not grant access to private customer charts or consultations; those require separate resource-level ownership/assignment checks and consent.

The policy module is a pure authorization decision helper. Production API guards must call it server-side and combine it with authentication, tenant/resource ownership, consent, assignment, and rule lifecycle checks. UI visibility is never an authorization boundary.

The API now includes a durable audit writer and migration `0061_astrology_knowledge_audit.sql`. The table enforces actor/action/target/outcome domains, stores correlation IDs and versions, and rejects UPDATE/DELETE through a database trigger. The writer validates events and uses parameterized INSERT only. Migration execution, live database verification, retention/archival policy, privileged-owner tamper resistance, audit querying/alerting, and end-to-end guard integration remain pending. No audit event should be accepted from a client as proof of authorization.


## API authorization guard implementation

An explicit `RequireKnowledgeAction` route decorator and `KnowledgeAuthorizationGuard` now connect the knowledge role/action policy to authenticated bearer sessions. The guard resolves the actor from the server-side AuthService (never from client-supplied role fields), maps the five portal audiences to the knowledge roles, rejects temporary-password sessions, and records allowed/denied decisions through the durable audit writer. Audit target type is derived from the server-side action (source actions map to source, profile configuration maps to profile, and remaining actions map to rule); request payloads cannot choose the classification. Empty correlation headers fall back to a generated ID, and target identifiers are bounded before persistence. The guard is registered in AstrologyModule for use on explicitly annotated routes. An `allowed` event records the authorization decision before handler execution; it does not claim the underlying business operation completed.

Important integration boundary: adding a guard provider does not automatically protect routes. Each knowledge endpoint must explicitly apply both the guard and its action decorator. Customer-specific chart/consultation endpoints must additionally enforce ownership, assignment and consent in their service/database query; the current guard does not independently resolve those relationships. No existing route was modified or newly exposed in this step. End-to-end guard tests, route-by-route application, database migration execution and staging verification remain pending.


## Existing astrology route security inventory

A route-by-route review found no dedicated knowledge-catalogue, prediction-rule, remedy, or saved-customer-chart API endpoint to attach the new knowledge guard to yet. The existing customer Kundli preview is separately protected by `CustomerAuthGuard`; its controller derives the customer ID only from the authenticated session, forwards only the verified place ID and local birth date/time, and has strict body validation rejecting client-supplied identity/coordinate/timezone/trust fields. The service resolves coordinates and timezone from the persisted verified-place record and the preview is disabled unless the explicit research environment flag is enabled. The preview is not persisted as a customer chart, so it does not currently expose a practitioner chart-sharing/consent workflow.

Existing ephemeris research routes remain under their established professional/admin permission guards. They are research comparison endpoints, not customer chart or knowledge-catalogue endpoints, and are intentionally not being wrapped in the new knowledge guard.

Before saved Kundli, consultation, prediction, or remedy endpoints are introduced, implement service/database-level resource authorization: customer ownership; practitioner assignment plus explicit, scoped, revocable customer consent; and separately audited administrative access. Do not rely on controller-only checks or catalogue visibility. This inventory is based on the current branch source and does not constitute a live deployment security test.


## Customer consent and practitioner assignment foundation

Migration `0062_astrology_customer_consent.sql` introduces separate customer consent grants, practitioner assignments, and append-only consent audit events. Consent is practitioner-specific, role-specific, resource-type-specific, optionally resource-ID-specific, scope-limited, timestamped, and revocable/expirable. Assignment is a separate relationship and can be ended independently. The schema intentionally does not assume a particular user-table foreign-key design.

The pure `customer-consent.policy.ts` access decision requires BOTH a matching active consent grant and a current assignment for Pandit/Jyotishi access. It checks customer, practitioner identity, practitioner role, resource type/ID, requested scope, grant time, expiry, revocation, and ended assignment. Customers can access only their own resource. Admin/Super Admin do not silently bypass this practitioner policy; any administrative access needs a separate audited administrative-access policy.

Important remaining integration work: no API controller/service currently creates, revokes, or queries these grants/assignments; migration 0062 has not been run; the append-only audit table has no writer service yet; and no saved-chart endpoint currently calls this policy. The pure policy tests are authored but not executed. Until those integrations and database-backed tests exist, this is a foundation, not an active production privacy control.


### Consent management service

`CustomerConsentService` now provides transactional grant/revoke consent and create/end assignment operations, plus a database-backed practitioner access decision. Each mutation and access decision writes to the append-only consent audit table in the same transaction. Consent grants are customer-initiated only, limited to the single read scope matching the resource type, and require a stated purpose. Assignment creation/ending is restricted to Admin/Super Admin and requires a reason. Admin access is not implicitly permitted by this practitioner-consent service.

Customer resource access additionally requires the caller to supply a resource owner ID that has already been verified by the persisted resource lookup; without it the service denies access. Controllers must derive actor identity from the authenticated session, never request body fields. They must load the resource and verify its owner before calling `hasAccess`. The current step registers the service in AstrologyModule but does not add HTTP endpoints or wire existing Kundli routes. Database migration 0062 is not applied. Service tests are authored but have not been run; transaction/database integration, migration rollback review, API endpoint authorization, and staging verification remain pending.


### Consent management HTTP boundary

Registered `CustomerConsentController` exposes authenticated customer-only endpoints to list the customer's own grants, grant a practitioner-specific resource/scope consent, and revoke a grant. The customer ID is taken exclusively from `CustomerAuthGuard`'s authenticated session; body-supplied identity fields are rejected. `PractitionerAssignmentController` exposes assignment create/end operations behind the professional portal guard and independently requires an Admin or Super Admin role; support/finance/reviewer roles are not elevated to Admin.

The API currently manages consent and assignments only. It does not expose a general resource-access endpoint and does not make research preview charts shareable. Before any saved Kundli/consultation read endpoint uses `CustomerConsentService.hasAccess`, the service layer must load the requested persisted record, verify its actual owner, and pass that verified owner ID. The service now fails closed unless that owner ID matches the customer ID for both customer and practitioner access. The database migration is still unapplied and no end-to-end HTTP/database tests have run.
