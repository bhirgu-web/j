# Role-Based Access Control (RBAC)

Status: reusable authorization primitives added; no business routes are protected yet.

## Route usage

Apply both guards explicitly to each protected controller or route. Authentication must run before role evaluation:

```ts
@UseGuards(AuthGuard, RolesGuard)
@Roles("admin", "super_admin")
@Get("admin-only")
adminOnly() {
  // ...
}
```

Use `@Roles("pandit", "admin", "super_admin")` where any one of those roles is sufficient. The role list is read from the authenticated database-backed session user; request-body or query-string role values are never consulted.

## Current role catalogue

- `customer`: customer account.
- `pandit`: practitioner account; approval workflow is not yet implemented.
- `support`: support operations, subject to explicit route-level scope.
- `operations`: operational access, subject to explicit route-level scope.
- `admin`: administrative access.
- `super_admin`: platform-owner/break-glass role.

## Security boundaries

- Guards are reusable and deliberately not registered globally. Public routes remain public until each controller's policy is explicitly defined.
- `RolesGuard` denies access when role metadata is present but no authenticated user is attached.
- The guard allows a request when at least one required role matches.
- No public endpoint assigns privileged roles. Provisioning, role-change audit, MFA, and super-admin bootstrap controls remain future work.
- Do not treat this foundation as complete authorization until every business endpoint has been inventoried and protected, with tests for both allowed and denied roles.
- Migration `002_super_admin_role.sql` is additive. Apply only to the dedicated Karma Phal Jyotish database after review; no production database has been configured or migrated.
