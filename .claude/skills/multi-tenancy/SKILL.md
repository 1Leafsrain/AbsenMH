---
name: multi-tenancy
description: "Tenant isolation between schools for PostgreSQL, Prisma and NestJS. Use whenever designing tables, writing queries, migrations, background jobs, caches, file storage, exports or anything that touches school data."
---

# Multi-tenancy

Isolation between schools is mandatory. A cross-school leak is the most severe class of bug here.

Starting proposal (confirm in an ADR): shared database, shared schema, `school_id` on every tenant-owned row, enforced twice: in the application and by PostgreSQL Row-Level Security (RLS). See also `supabase-postgres-best-practices` (`security-rls-*`); ignore Supabase-only parts such as `auth.uid()`.

## Schema

- Every tenant-owned table has `school_id NOT NULL`. List any global table explicitly and justify it.
- Unique constraints include `school_id`. Foreign keys between tenant tables are composite, `(school_id, parent_id)`, so a row cannot point into another school.
- Indexes for tenant queries normally lead with `school_id`.
- A person may belong to several schools (a guardian with children at two schools, a visiting teacher). Model membership and role per school.

## RLS

```sql
ALTER TABLE student ENABLE ROW LEVEL SECURITY;
ALTER TABLE student FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON student
  USING (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid);
```

- The runtime database role is not the table owner, not a superuser and has no `BYPASSRLS`. Migrations use a different role.
- Set the tenant per transaction: `SELECT set_config('app.school_id', $1, true)`. Session-level `SET` leaks across pooled connections.
- With Prisma, the `set_config` call and the queries must run in the same transaction on the same connection. Wrap this in one tenant-scoped helper and forbid direct client use for tenant data. Verify behaviour against the Prisma version in use.
- No tenant set means no rows.
- Views need `security_invoker = true`; review every `SECURITY DEFINER` function.
- Raw SQL is parameterized and goes through the same helper.

## Beyond the database

- Jobs and outbox messages carry `school_id`; the worker sets tenant context per job and clears nothing by assumption.
- Cache keys, file paths, signed URLs, search results and export files are tenant-scoped.
- Logs carry the tenant ID but no personal data.
- Platform administrator access to a school is a separate, audited, time-limited path, never a hidden flag.

## Required tests

For each tenant-owned resource, with two seeded schools: read, list, update, delete and relate across schools must fail; a query without tenant context returns nothing; a job for school A cannot touch school B. Run them against a real PostgreSQL using the runtime role.
