---
name: nextjs-frontend
description: "Project conventions for the Next.js, TypeScript, Tailwind CSS and shadcn/ui frontend. Use when creating or changing pages, layouts, components, forms, data fetching or caching under frontend/."
---

# Next.js frontend conventions

Related skills: `vercel-react-best-practices` (performance), `shadcn` (components), `playwright-cli` (browser checks).

## Version-matched docs first

Next.js APIs change quickly. Check the installed version in `frontend/package.json`, then read the bundled docs in `node_modules/next/dist/docs/` and any `AGENTS.md` the framework generates. Do not rely on memory.

## Rules

- App Router. Server Components by default; add `"use client"` only for interactivity.
- The NestJS API is the only owner of business rules and database access. No Prisma or direct database access from the frontend.
- Hiding a button is not authorization. The backend enforces every permission.
- The frontend never chooses the tenant by trusting a URL, header or body value. The backend verifies membership on each request.
- Caching: data belonging to a school or user must not enter a shared cache unless the cache key includes tenant and permission scope. When unsure, do not cache.
- No tokens or student data in `localStorage`. Prefer secure, HttpOnly, SameSite cookies (final auth design needs an ADR).
- Never put personal data in URLs, analytics events or client logs.
- Generate API types from the OpenAPI document instead of hand-copying them.
- Every data view handles loading, empty, error and forbidden states.
- Forms: validate on the client for usability and again on the server for safety.
- Accessibility: labelled controls, keyboard access, sufficient contrast. Assume low-end phones and slow networks for parents and teachers.
- UI language is expected to be Indonesian (confirm); keep text and date or currency formatting localizable.
