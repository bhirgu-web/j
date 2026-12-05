# Theme, CMS and Feature Management

## Product rule

Karma Phal Jyotish has one website, one content model and one application. The three visual themes are presentation variants only:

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
