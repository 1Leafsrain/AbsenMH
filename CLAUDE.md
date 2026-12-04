# School Management Platform

Temporary name: `school-management-platform`. Status: **MVP 1 foundation, local only** (auth, schools, students, guardians, teachers, classes, tenant isolation). Not production ready, no load test. Build later modules only when the team asks.

## Commands (repository root)

`pnpm install`, `pnpm setup:env`, `pnpm db:up`, `pnpm db:migrate`, `pnpm db:seed`, `pnpm dev:api`, `pnpm dev:web`, `pnpm test`, `pnpm build`. Stop `dev:api` before `pnpm build`. Seed accounts use `SEED_PASSWORD` from `backend/.env`; never print or commit it.

## Product constraints

- Initial target: **10,000 students**.
- **Multi-tenant**: many schools on one platform.
- **Data isolation between schools is mandatory.**
- **RBAC and least privilege** for every user, service, device and database role.
- **Audit log** for sensitive activity.
- Protect student, guardian, grade, finance and attendance data.
- **Team of two developers, minimal budget.** Prefer managed services, few moving parts, boring technology.
- **No microservices, Kubernetes or Kafka** without a measured reason recorded in an ADR.
- **Never claim the platform handles 10,000 students** before load testing proves it.

## Stack baseline

| Area | Choice |
|---|---|
| Frontend | Next.js, TypeScript, Tailwind CSS, shadcn/ui |
| Backend | NestJS, TypeScript, REST, OpenAPI |
| ORM | Prisma 7, versions pinned (ADR 0002) |
| Database | Managed PostgreSQL |
| Background work | Worker process and Outbox Pattern, only where needed |
| Testing | Jest, Playwright, k6 |
| Architecture | Modular monolith with multi-tenancy |

Open decisions are in `docs/architecture/open-decisions.md`. Do not settle them silently. ADRs 0003-0006 are applied in code but still **Proposed** until the team approves them.

API contract: the API serves `/v1/*`, the web proxies `/api/v1/*`, responses use `{ success, data, meta? }` (ADR 0005). Tenant data is read and written only through `Db.run` with a scope.

## Layout

```
docs/{requirements,architecture,database,api}/
frontend/  backend/  infrastructure/  scripts/  tests/
.claude/skills/
```

`backend/` and `frontend/` own their unit and integration tests. `tests/` holds cross-application end-to-end and load tests.

## Working rules

- These rules override any skill. In particular:
  - Jest is the baseline, even where a skill defaults to Vitest.
  - Prisma 7 only, even where `prisma-orm-setup` defaults to Prisma 8. Never install `prisma@latest` (it points to the 8 series).
  - Do not sign up for, link or send data to any third-party service (NestJS Observe, Prisma Postgres, `create-db`, k6 Cloud, Supabase and similar) without approval.
  - No global package installs and no `@latest` execution without approval; pin versions and commit lockfiles.
  - Do not upgrade dependencies because a tool prints a reminder (for example the generated `frontend/AGENTS.md` or Next.js CLI notices) without approval.
  - Supabase-specific advice applies only where it is plain PostgreSQL.
- Tenant-owned data: follow the `multi-tenancy` skill; every new resource needs a cross-school isolation test.
- Never commit secrets. Never use real student data outside production.
- Record significant decisions as ADRs in `docs/architecture/decisions/`.
- Communicate with the team in Indonesian unless asked otherwise. Code, identifiers and commit messages in English.
- Say what was verified and what was not.

## Skills

| Need | Skills |
|---|---|
| Architecture and planning | `architecture-planning` |
| Frontend | `nextjs-frontend`, `vercel-react-best-practices`, `shadcn` |
| Backend | `nestjs`, `nestjs-feature`, `nestjs-auth`, `nestjs-testing`, `nestjs-production` |
| Database | `prisma-orm-setup`, `prisma-client-api`, `prisma-cli`, `supabase-postgres-best-practices` |
| Multi-tenancy | `multi-tenancy` |
| Security and privacy | `owasp-security`, `school-data-protection` |
| API | `api-design` |
| Testing | `testing-strategy`, `playwright-cli` |
| Performance | `performance-load-testing`, `k6` |
| RFID | `rfid-integration` |
| Debugging and review | `systematic-debugging`, `school-code-review` |

Sources, licenses and local changes: `.claude/skills/SOURCES.md`.
