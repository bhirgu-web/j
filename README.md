# कर्म फल ज्योतिष (Karma Phal Jyotish)

An independent, India-first Sanatan Dharma and Jyotish platform. This repository is separate from Silku.

## Applications

- `apps/web` — customer-only Next.js website (root / www domain).
- `apps/mobile` — separate Customer Expo / React Native app.
- `apps/pandit-web` — Pandit-only Next.js web portal (`pandit` subdomain).
- `apps/pandit-mobile` — separate Pandit Expo / React Native app.
- `apps/admin-web` — staff Admin portal (`admin` subdomain).
- `apps/superadmin-web` — privileged Super Admin portal (`superadmin` subdomain).
- `apps/api` — shared NestJS API and PostgreSQL business data.

Admin and Super Admin are web-only in the approved scope. Each portal has its own frontend and host. The API issues audience-scoped sessions for Admin, Super Admin and Pandit; cookies are HttpOnly and portal-specific. The Customer website contains no Admin/Pandit portal UI or privileged API proxy.

## Requirements

- Node.js 22.13+
- pnpm 10+

## Local development

```bash
pnpm install
pnpm dev:web          # customer website :3000
pnpm dev:admin        # admin portal :3000 (run on separate port)
pnpm dev:superadmin   # super admin portal
pnpm dev:pandit-web   # pandit portal
pnpm dev:api
pnpm dev:mobile
pnpm dev:pandit-mobile
```

Configure each Next.js app's port with its normal Next.js `-p` command or deployment start configuration; production subdomains will be configured after domain selection.

The API listens on port 4000 and exposes `GET /api/v1/health/live` and `GET /api/v1/health/ready`.

## Product commitments

- Nationwide customer registration and online services are intended from launch.
- Offline services are offered only where a verified, available pandit has confirmed coverage.
- Pandit and temple profiles require Admin verification before public activation.
- Kundli outputs must disclose calculation settings and use tested calculations.
- Ritual practices may vary by region, sampradaya and family tradition.
- Donations, fees, commissions, refunds and pandit settlements must be transparent.
- No unsupported claim of temple affiliation, certification, tax benefit or guaranteed spiritual outcome.

## Security

Never commit secrets, private customer birth details, identity documents, payment credentials or production data. Configure secrets through the hosting provider's secret manager. The API must enforce portal audience, role and permission; subdomains alone are not a security boundary. Health endpoints are not production-readiness certification.

## Current status

Separate app and portal foundations are in the repository and CI validation is required. Database, authentication provisioning, Pandit onboarding, booking, payment, finance, production hosting and domain are not yet configured or LIVE. No Play Store build or portal deployment has been created.