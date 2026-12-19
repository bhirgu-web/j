# API application

NestJS + TypeScript API foundation.

## Development

From the repository root:

```bash
pnpm install
pnpm dev:api
```

The API listens on port 4000 by default and uses the `/api/v1` prefix.

## Health endpoints

- `GET /api/v1/health/live` — process liveness; does not require a database.
- `GET /api/v1/health/ready` — readiness; returns HTTP 503 until PostgreSQL is configured and reachable.

Configure the hosting provider's liveness probe to use `/api/v1/health/live` and its readiness probe (if supported) to use `/api/v1/health/ready`. Do not treat a successful liveness response as proof that the database or application dependencies are ready.

## PostgreSQL

Set `DATABASE_URL` in an untracked local environment file or the hosting provider's secret manager only after provisioning a dedicated Karma Phal database. Optional pool settings and safe ranges are documented in `docs/DATABASE.md`.

Then run:

```bash
pnpm --filter @karma-phal/api db:migrate
```

The migration runner uses a PostgreSQL advisory lock and records applied migration names in `schema_migrations`. Review migrations and test them against a non-production database before production. The runner does not provide automatic down-migrations.

No production database connection or hosting configuration is currently established.
