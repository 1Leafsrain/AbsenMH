---
name: school-code-review
description: "Project-specific code review checklist for tenant isolation, authorization, audit, data safety and maintainability. Use when reviewing a diff, branch or pull request in this repository."
---

# Project code review

Complements the built-in `/code-review` (general correctness). Use `systematic-debugging` for failures and `owasp-security` for security depth.

## Blockers

- Tenant data reachable without tenant context, or tenant chosen from client input.
- New tenant table without `school_id`, RLS policy and isolation test.
- Route without an explicit permission, or missing record-level scope.
- Sensitive action without an audit entry.
- Secrets, real personal data or tokens in code, logs, fixtures or URLs.
- Destructive or locking migration without a rollout and rollback plan.
- Non-idempotent handling of payments, device events or retried jobs.

## Also check

- Module boundaries respected; no cross-module table access.
- Input validation and response allowlists.
- N+1 queries, unbounded lists, missing indexes.
- Tests cover denied cases, not only success.
- OpenAPI and docs updated.
- New dependency or paid service justified (two developers, small budget).
- Performance claims backed by a recorded measurement.

## Output

Report findings by severity with file and line, a concrete failure scenario and a suggested fix. State what was not verified. The author does not approve their own change when the second developer is available.
