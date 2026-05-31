# Product CRUD API

A TypeScript Express microservice for product management with PostgreSQL persistence. Provides full CRUD operations with validation, cursor-based pagination, optimistic locking, filtering, soft deletes, Redis caching, observability (metrics and distributed tracing), health checks, and OpenAPI documentation.

## Overview

| | |
|---|---|
| **What** | REST API for managing products in an e-commerce catalog |
| **Stack** | Node.js 24, TypeScript, Express, PostgreSQL 18, TypeORM, Redis, Zod, Pino, OpenTelemetry, Prometheus |
| **Architecture** | Component-based Clean Architecture (API → Domain → Data Access) |
| **Version** | 1.0.0 |

### Key Features

- **CRUD API** at `/api/v1/products` (create, list, get, update via PUT/PATCH, delete)
- **Optimistic locking** via a `version` field to prevent lost updates
- **Cursor-based pagination** for scalable, consistent listing
- **Filtering** on list: `category`, `isActive`, `minPrice`, `maxPrice`
- **Partial unique constraint** on SKU — allows reuse after soft delete
- **Soft deletes** — products are deactivated, not physically removed
- **Redis caching** — cache-aside for get/list with TTLs and invalidation on writes; circuit breaker degrades to DB when Redis is unavailable
- **PostgreSQL** persistence via TypeORM with migrations
- **Validation** with Zod at API boundaries
- **Structured logging** with Pino and correlation IDs (`x-correlation-id`)
- **Standardized error responses** with error codes and timestamps
- **Observability** — Prometheus metrics at `/metrics`, OpenTelemetry traces (OTLP), `/health/telemetry` status
- **Health checks** at `/health`, `/health/ready`, and `/health/telemetry`
- **OpenAPI docs** at `/api-docs` and `/api/v1/docs`
- **Docker Compose** for local development (app, PostgreSQL, Redis, Jaeger, pgAdmin)
- **Tests** — unit tests with mocked dependencies, integration tests with TestContainers (PostgreSQL)
- **Graceful shutdown** on SIGTERM/SIGINT with connection cleanup

## Prerequisites

- Node.js 24 LTS (see `.nvmrc`)
- Docker and Docker Compose (required for integration tests and local PostgreSQL/Redis)
- npm

Integration tests use **TestContainers** with `postgres:18-alpine`. Ensure Docker is running before testing:

```bash
make docker-check   # verify Docker daemon
make docker-deps    # pull postgres:18-alpine and other images used by tests
```

## Quick Start (Docker)

Starts the API, PostgreSQL, Redis, Jaeger, and pgAdmin:

```bash
cd src/problem5
make up
# or manually:
npm ci
docker compose up -d --build
```

To stop services:

```bash
make down
```

| Service | URL |
|---------|-----|
| API | http://localhost:3000 |
| Swagger UI | http://localhost:3000/api-docs |
| Prometheus metrics | http://localhost:3000/metrics |
| Jaeger UI | http://localhost:16686 |
| pgAdmin | http://localhost:5050 (admin@example.com / admin) |
| Redis | localhost:6379 |

## Local Development

1. Start dependencies:

```bash
docker compose up -d postgres redis
# optional, for trace export:
docker compose up -d jaeger
```

2. Configure environment:

```bash
export DATABASE_URL=postgresql://postgres:password@localhost:5432/products_db
export REDIS_URL=redis://localhost:6379
export PORT=3000
export LOG_LEVEL=debug
export CACHE_TTL_PRODUCT_BY_ID=300   # seconds (default 5 minutes)
export CACHE_TTL_PRODUCT_LIST=60     # seconds (default 1 minute)
# optional tracing (enabled by default unless ENABLE_TRACING=false)
export OTEL_SERVICE_NAME=product-crud-api
export OTEL_EXPORTER_OTLP_TRACES_ENDPOINT=http://localhost:4318/v1/traces
```

3. Install and run:

```bash
npm ci
npm run dev
```

The app uses `CachedProductService` when Redis connects successfully; otherwise it falls back to the base `ProductService` without failing startup.

Migrations run automatically on startup. To manage them manually:

```bash
npm run migration:run     # apply pending migrations
npm run migration:revert  # rollback last migration
```

## Operationnal API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Liveness |
| GET | `/health/ready` | Readiness (database connectivity) |
| GET | `/health/telemetry` | Tracing and metrics status |
| GET | `/metrics` | Prometheus metrics |
| GET | `/api-docs`, `/api/v1/docs` | Swagger UI |

## Testing

```bash
make test-unit        # unit tests only (no Docker)
make test-int         # integration tests (requires Docker)
make test             # all tests
make test-coverage    # coverage report (requires Docker)
make ci               # lint, format check, tests, audit
```

Coverage thresholds are enforced in `jest.config.js` (80% lines/functions/statements, 75% branches).

## Architecture

Component-based structure with a 3-tier layout per bounded context:

```
src/
├── components/products/   # Product bounded context
│   ├── api/               # Controllers, routes, validators
│   ├── domain/            # Entity, service, cached decorator, repository interface
│   └── data-access/       # TypeORM schema and repository
├── libraries/             # Shared infrastructure
│   ├── cache/             # Redis client, cache service, circuit breaker
│   ├── config/            # Zod-validated environment config
│   ├── database/          # TypeORM connection and health checks
│   ├── errors/            # App errors and centralized handler
│   ├── logger/            # Pino logger and correlation middleware
│   ├── middleware/        # Async handler, request validation
│   └── observability/     # Metrics, tracing, HTTP instrumentation
├── api/v1/                # Versioned route aggregation
├── api/docs/              # OpenAPI spec generation
├── migrations/            # TypeORM migrations
├── app.ts                 # Express app factory
└── server.ts              # Entry point with graceful shutdown
```

```mermaid
sequenceDiagram
    participant Client
    participant API as API Layer
    participant Domain as ProductService
    participant Cache as Redis
    participant DB as PostgreSQL

    Client->>API: HTTP request
    API->>API: Zod validation
    API->>Domain: business call
    alt cache hit (get/list)
        Domain->>Cache: read
        Cache-->>Domain: cached data
    else cache miss or write
        Domain->>DB: repository query
        DB-->>Domain: result
        Domain->>Cache: set or invalidate
    end
    Domain-->>API: Product / error
    API-->>Client: JSON response
```

- **API layer** — HTTP controllers and Zod validation (no business logic)
- **Domain layer** — business rules; `CachedProductService` wraps `ProductService` when Redis is available
- **Data-access layer** — TypeORM repository implementation

Cross-cutting concerns (logging, errors, config, cache, observability) live in `libraries/`.

For AI-assisted development conventions, see [AGENTS.md](./AGENTS.md).

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `NODE_ENV` | Runtime environment (`development`, `test`, `production`) | `development` |
| `PORT` | HTTP port | `3000` |
| `DATABASE_URL` | PostgreSQL connection string | **required** |
| `LOG_LEVEL` | Pino log level | `info` |
| `CACHE_TTL_PRODUCT_BY_ID` | Cache TTL for single product (seconds) | `300` |
| `CACHE_TTL_PRODUCT_LIST` | Cache TTL for product lists (seconds) | `60` |
| `REDIS_URL` | Redis connection string | `redis://localhost:6379` |
| `ENABLE_TRACING` | Set to `false` to disable OpenTelemetry | enabled |
| `OTEL_SERVICE_NAME` | Trace service name | `product-crud-api` |
| `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` | OTLP HTTP traces endpoint | `http://localhost:4318/v1/traces` |

Validated config (`DATABASE_URL`, `PORT`, `LOG_LEVEL`, cache TTLs) is loaded via Zod in `libraries/config`. Redis and tracing variables are read directly from the environment where noted above.

## License

MIT
