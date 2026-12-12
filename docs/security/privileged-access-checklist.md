# Privileged access release checklist

A privileged route is not production-ready until every item is true:

- [ ] Route has explicit `AuthGuard` and `RolesGuard` in that order.
- [ ] Role allowlist is the minimum required; `super_admin` is not used as a generic convenience role.
- [ ] Admin and super-admin access requires a valid, recent MFA-authenticated session.
- [ ] Password-only sessions receive 403 on privileged routes.
- [ ] Role changes are performed by an authorized operator and audited.
- [ ] No public endpoint can create or grant admin/super-admin.
- [ ] Session revocation is handled after credential reset or role removal.
- [ ] Recovery codes are single-use, hashed at rest, and rate-limited.
- [ ] Audit events contain actor, target, action, timestamp, and change reference, but no secret, OTP, recovery code, or raw identity document.
- [ ] Integration tests cover allowed and denied roles and MFA state.
- [ ] Database backup and recovery procedure is tested before production rollout.

Until this checklist is satisfied, keep privileged APIs disabled and do not provision production admin accounts.
