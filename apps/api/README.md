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

## PostgreSQL

Set `DATABASE_URL` in your local environment after provisioning a dedicated project database. Then run:

```bash
pnpm --filter @karma-phal/api db:migrate
```

The migration runner uses a PostgreSQL advisory lock and records applied migration names in `schema_migrations`. Review migrations and test them against a non-production database before production.

No database URL or production credentials belong in Git.
