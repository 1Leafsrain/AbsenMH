---
name: api-design
description: "REST and OpenAPI design rules for the NestJS API of this multi-tenant school platform. Use when adding or changing endpoints, request or response shapes, errors, pagination, versioning or the OpenAPI document."
---

# API design

Write the contract in `docs/api/` before implementing. For NestJS mechanics use `nestjs-feature`.

## Conventions

- The API serves `/v1`; the web proxies `/api/v1` to it. Plural kebab-case nouns. At most one level of nesting.
- JSON fields in camelCase. Timestamps ISO 8601 in UTC; school-local dates (attendance day) as `YYYY-MM-DD` plus the school's time zone.
- Money as integer minor units or decimal strings with a currency code. Never floating point.
- Public IDs are non-sequential (UUID).

## Tenancy and authorization

- Tenant context comes from the authenticated membership and is verified server-side. Never accept `schoolId` in a body as proof of access.
- A resource of another school returns 404, so existence is not leaked.
- Every route declares its required permission. Default is deny. Public routes are explicit.
- Request validation rejects unknown fields, which prevents mass assignment of `schoolId`, `role` and similar.
- Response DTOs are allowlists. Never return ORM entities directly.

## Behaviour

- Success is `{ success: true, data, meta? }`. Errors are `{ success: false, error: { code, message, details, requestId } }` with a stable `code` (ADR 0005). No stack traces or SQL.
- Lists are paginated, with a maximum page size. Prefer cursor pagination for large tables such as attendance.
- Sorting and filtering fields are allowlisted.
- Payments, RFID ingestion and bulk imports are idempotent (`Idempotency-Key` or a natural event ID, unique per tenant).
- Long work (imports, report cards, bulk messages) returns 202 and runs in the worker.
- Rate limit sign-in, password reset, exports and device ingestion.

## OpenAPI

Generate it from code, document every route, status code and error, and fail CI on undeclared breaking changes once CI exists. Breaking changes need a new version or a migration plan.
