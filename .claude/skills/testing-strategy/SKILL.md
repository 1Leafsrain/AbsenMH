---
name: testing-strategy
description: "Automated testing strategy with Jest, Playwright and k6 for this project. Use when planning tests, adding test setup, writing unit, integration or end-to-end tests, or preparing CI."
---

# Testing strategy

## Baseline

Jest for unit and integration tests, Playwright for end-to-end, k6 for load. New NestJS 12 scaffolds and the `nestjs-testing` skill default to Vitest; this project keeps Jest unless an ADR changes it. Translate `vi.*` examples to `jest.*`.

## Levels

| Level | Covers | Notes |
|---|---|---|
| Unit | Rules: grading, billing, attendance derivation, permissions | No database |
| Integration | Services and HTTP routes against real PostgreSQL with the runtime role | SQLite or mocks cannot prove RLS |
| End-to-end | A few critical journeys: sign-in, take attendance, publish grades, pay a bill | Playwright, stable role or label locators |
| Load | See `performance-load-testing` | Never part of every commit |

## Always test

- Tenant isolation with two schools (see `multi-tenancy`).
- Each role: allowed and denied cases.
- Idempotency of payments, device events and worker jobs, including retries.
- Audit entries for sensitive actions.
- Time zone and date boundaries.

## Rules

- Synthetic data only.
- Deterministic tests: no fixed sleeps, inject clocks, clean up resources.
- Fix or quarantine flaky tests with an owner; do not just add retries.
- A bug fix starts with a failing test.
- Do not report tests as passing without running them.

For browser exploration use `playwright-cli`; for the project's test suite prefer the locally installed, pinned Playwright.
