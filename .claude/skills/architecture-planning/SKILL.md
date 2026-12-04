---
name: architecture-planning
description: "System architecture and software planning for this school management platform (modular monolith, multi-tenant, two developers, minimal budget). Use when designing modules, planning features or milestones, writing ADRs, or weighing new infrastructure."
---

# Architecture and planning

Read `CLAUDE.md` and `docs/architecture/` first. `CLAUDE.md` wins over any other skill.

## Planning a feature

1. State the user problem, the roles involved, and what is out of scope. Record it in `docs/requirements/`.
2. Name the owning module and the data it owns.
3. List tenant, authorization, audit and privacy effects (see `multi-tenancy` and `school-data-protection`).
4. Sketch the API contract (see `api-design`) and data changes before code.
5. Split into thin vertical slices, each shippable and testable by one developer in a few days.
6. Define "done": tests, tenant isolation test, docs, migration and rollback notes.

## Modular monolith boundaries

Candidate modules (a proposal, confirm against requirements): `identity-access`, `schools` (tenancy), `people` (students, guardians, staff), `academics`, `attendance`, `grading`, `finance`, `communication`, `devices` (RFID), `audit`.

- A module owns its tables. Other modules call its public service or consume its events, never its tables or repositories.
- No circular module dependencies.
- Cross-module side effects that must not be lost go through the Outbox Pattern.
- One backend codebase; the worker is a second process of the same codebase, not a separate service.

## Adding infrastructure

Do not add microservices, Kubernetes, Kafka, a new datastore or a new paid service without an ADR that contains:

- the measured problem (numbers, how measured);
- simpler options tried or rejected;
- monthly cost and the operational load on two developers;
- how to roll back.

Redis or a queue also needs this. A PostgreSQL-backed outbox/job table is the default first choice.

## ADR format

File `docs/architecture/decisions/NNNN-title.md`: Status (Proposed, Accepted, Superseded), Context, Decision, Consequences, Alternatives. Never mark an ADR Accepted unless the team agreed.
