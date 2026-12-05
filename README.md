# कर्म फल ज्योतिष (Karma Phal Jyotish)

An independent, India-first Sanatan Dharma and Jyotish platform. This repository is separate from Silku.

## Workspace

- apps/web: customer-facing Next.js website foundation.
- apps/api: shared NestJS API foundation.
- apps/mobile: dedicated Expo / React Native Customer app.
- apps/pandit-mobile: separate Expo / React Native Pandit app.
- docs/: architecture, roadmap, security and app plans.

Production surfaces: customer website on root/www; Pandit web portal on pandit; Admin portal on admin; Super Admin portal on superadmin. Admin and Super Admin are web-only in the approved scope. Customer and Pandit have separate mobile apps.

## Requirements

- Node.js 22.13+
- pnpm 10+

## Local development

```bash
pnpm install
pnpm dev:web
pnpm dev:api
pnpm dev:mobile
pnpm dev:pandit-mobile
```

The API listens on port 4000 and exposes GET /api/v1/health/live and GET /api/v1/health/ready.

## Product commitments

- Nationwide customer registration and online services are intended from launch.
- Offline services are offered only where a verified, available pandit has confirmed coverage.
- Pandit and temple profiles require admin verification before public activation.
- Kundli outputs must disclose calculation settings and use tested calculations.
- Ritual practices may vary by region, sampradaya and family tradition.
- Donations, fees, commissions, refunds and pandit settlements must be transparent.
- No unsupported claim of temple affiliation, certification, tax benefit or guaranteed spiritual outcome.

See docs/MOBILE_APP.md for the separate Customer and Pandit app architecture and release checklist.

## Security

Never commit secrets, private customer birth details, identity documents, payment credentials or production data. Configure secrets through the deployment provider's secret manager. Health endpoints are infrastructure checks, not production-readiness certification.

## Current status

This is an initial runnable scaffold. Database, authentication, booking, payment, finance, production hosting and domain are not yet configured or LIVE. Separate app/portal foundations must pass CI and security review before release.