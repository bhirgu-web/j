# Theme, CMS and Feature Management

## Product rule

Karma Phal Jyotish has one customer website and one shared content model. The three visual themes are presentation variants only; Admin controls them from the separate Admin portal:

- `traditional`: Premium Traditional
- `modern`: Modern Technology
- `hybrid`: Premium + Modern Hybrid (initial default)

Changing a theme must never duplicate or mutate services, customers, bookings, payments, URLs or SEO content.

## Admin capabilities planned

- Theme preview and activation.
- CMS pages and Hindi/English translations.
- Reorderable page sections with visibility controls.
- Navigation menus and nested menu items.
- Feature registry with independent `is_enabled` and `is_visible` controls.
- Audit-log entry for every administrative change.

## Visibility versus availability

- `is_visible=false`: hide from navigation and public discovery.
- `is_enabled=false`: block new use/booking even if an old URL is known.
- Existing bookings, payments and historical records remain readable and must not be deleted when a feature is disabled.
- In-flight bookings require an explicit operational policy; disabling a feature must not silently cancel them.

## Content versus software development

Admins can create/edit content-backed pages, sections, service listings and menu entries within supported section types. A new calculation engine, payment integration or other new executable capability still requires engineering, security review and tests before it can be enabled.

## Security and publication

All writes must be authenticated, authorized by role/permission, validated server-side and recorded in `audit_logs`. Never expose direct database writes to the browser. Preview changes before publishing. Draft content is not public. Public pages must only resolve published content and enabled/visible features.

## Database

Migration `0002_website_management.sql` adds the data model. Apply it only after `0001_core.sql` on the dedicated Karma Phal Jyotish PostgreSQL database. No database has been provisioned or migrated yet.

## Administrator sign-in

The API exposes administrator authentication at:

- Admin login: `POST /api/v1/admin/auth/login`.
- Super Admin login: `POST /api/v1/super-admin/auth/login`.
- Pandit login: `POST /api/v1/pandit/auth/login`.
- Each login issues a signed audience-specific session; the separate portal proxy stores it in an HttpOnly, SameSite=Strict cookie.
- `GET /api/v1/admin/auth/me` with a Bearer access token.
- `POST /api/v1/admin/auth/change-password` with `currentPassword` and `newPassword`.

The first Super Admin is created only by the one-time `pnpm --filter @karma-phal/api admin:bootstrap` command after migrations are applied. It reads `ADMIN_BOOTSTRAP_USERNAME` and `ADMIN_BOOTSTRAP_PASSWORD` from the private runtime environment, hashes the password with scrypt, assigns only the `super_admin` role and sets `must_change_password=true`. The initial username may be configured privately as `Admin`. Generate a unique, high-entropy temporary password privately at provisioning time; never put its value in source control, documentation, issues or logs.

The initial password is intentionally temporary and weak by normal security standards. Change it immediately on first sign-in to a unique password of at least 12 characters. Password changes revoke all active sessions. The bootstrap command refuses to overwrite an existing username. Never use this shared bootstrap credential for additional administrators; create separate accounts with individual credentials once user administration is implemented.

Before deployment, configure a unique random `AUTH_TOKEN_SECRET` (at least 32 characters) and HTTPS. The bootstrap command cannot run until a dedicated Karma Phal Jyotish database has been provisioned and migrations have been applied.

## Super Admin and staff management

- Admin portal is a separate Next.js application at `apps/admin-web`, intended for the `admin` subdomain.
- Super Admin portal is a separate Next.js application at `apps/superadmin-web`, intended for the `superadmin` subdomain.
- Customer website `apps/web` contains no Admin or Super Admin UI and no privileged Admin API proxy routes.
- API login: `POST /api/v1/admin/auth/login`.
- The initial Super Admin bootstrap username may be configured privately as `Admin`; generate its temporary password privately at provisioning time and never document or commit its value.
- First login forces password rotation to a unique password of at least 12 characters.
- Super Admin can create separate Administrator, Support, Finance and Verification Reviewer accounts, list them, and suspend/reactivate non-Super-Admin accounts.
- New staff accounts must change their temporary password on first login.
- Super Admin account suspension through the ordinary staff endpoint is prohibited to reduce accidental lockout risk.
- Passwords are scrypt-hashed; signed bearer sessions are stored by SHA-256 token hash and revoked when a password changes or an account is suspended.
- Admin account creation/status changes and password changes are written to `audit_logs`.
- Granular permission vocabulary is seeded in migration `0004_admin_permissions.sql`. Role-specific enforcement must be applied to each future module endpoint before that module is exposed to staff.

Set `NEXT_PUBLIC_API_BASE_URL` to the deployed API base including `/api/v1`. For local development it defaults to `http://localhost:4000/api/v1`. Set `WEB_ORIGIN` privately to the exact trusted frontend origin(s) in production; production CORS is closed when it is absent.

## Admin portal session and website controls

- Admin and Super Admin use separate host-scoped `HttpOnly`, `SameSite=Strict` cookies; bearer tokens are not stored in browser JavaScript storage. Pandit uses a third independent cookie.
- Each portal has a server-side Next.js route handler proxy. Set `API_INTERNAL_BASE_URL` privately for each portal deployment.
- Temporary-password sessions may access only the current-user and password-change endpoints. All other guarded Admin APIs reject them until password rotation is complete.
- Theme endpoints: `GET /api/v1/admin/website/themes`, `PATCH /api/v1/admin/website/themes/active`.
- Feature endpoints: `GET /api/v1/admin/website/features`, `PATCH /api/v1/admin/website/features/:key`.
- Public website configuration endpoints: `GET /api/v1/website/theme` and `GET /api/v1/website/features`.
- Theme changes are stored in `site_theme_activation`; the shared site layout reads the active theme setting.
- Feature changes are stored in `site_features`; homepage service visibility is filtered by enabled and visible flags.
- Theme and feature changes are recorded in `audit_logs`.

## CMS page management

- Admin page endpoints: `GET/POST /api/v1/admin/website/pages`, `GET/PATCH /api/v1/admin/website/pages/:id`.
- Page creation supports Hindi and optional English translations, slug, description and draft/published status.
- Publishing requires a Hindi title; all page changes are audit logged.
- CMS pages are stored separately from the visual theme so changing the theme does not change page content.
- The current admin interface provides page creation and draft/publish controls. Rich section editing, SEO field editing, media placement and navigation editing remain subsequent CMS work.
