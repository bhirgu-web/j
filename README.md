# कर्म फल ज्योतिष (Karma Phal Jyotish)

An independent, India-first Sanatan Dharma and Jyotish platform. This repository is separate from Silku.

## Workspace

- `apps/web`: Next.js public website and future customer, pandit and admin portals.
- `apps/api`: NestJS API foundation.
- `docs/`: architecture, roadmap and security baselines.

## Requirements

- Node.js 22.11+
- pnpm 10+

## Local development

```bash
pnpm install
pnpm dev:web
pnpm dev:api
```

The web app runs on the Next.js default development port. The API listens on port 4000 and exposes `GET /api/v1/health`.

## Product commitments

- Nationwide customer registration and online services are intended from launch.
- Offline services are offered only where a verified, available pandit has confirmed coverage.
- Pandit and temple profiles require admin verification before public activation.
- Kundli outputs must disclose calculation settings and use tested calculations.
- Ritual practices may vary by region, sampradaya and family tradition.
- Donations, fees, commissions, refunds and pandit settlements must be transparent.
- No unsupported claim of temple affiliation, certification, tax benefit or guaranteed spiritual outcome.

## Security

Never commit secrets, private customer birth details, identity documents, payment credentials or production data. Configure secrets through the deployment provider's secret manager. The health endpoint is an infrastructure check, not a production-readiness certification.

## Current status

This is an initial runnable application scaffold. The authentication branch now contains a customer email/password registration and login API, opaque database-backed sessions, logout/current-user endpoints, and an initial identity schema migration. Email verification delivery, password recovery, pandit registration/review APIs, administrator provisioning/MFA, booking, payment, finance, production hosting and domain are not yet configured or LIVE. Apply migrations only to a dedicated Karma Phal Jyotish database after configuring DATABASE_URL.
