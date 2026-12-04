# Skill sources

Installed and reviewed on 2026-12-05. External skills are vendored copies; they do not auto-update. Review the diff before updating any of them.

## External

| Skill | Repository | Commit | License | Local changes |
|---|---|---|---|---|
| `nestjs`, `nestjs-feature`, `nestjs-auth`, `nestjs-testing`, `nestjs-production` | https://github.com/nestjs/agent-skills (`plugins/nestjs/skills/`) | `530e2fcc8fc9b02124e3d2445eca8cdb0195cd3f` | MIT | none |
| `prisma-orm-setup`, `prisma-client-api`, `prisma-cli` | https://github.com/prisma/skills | `8bc720f16102b3acce16e789c027f19b26492e87` | MIT | none |
| `supabase-postgres-best-practices` | https://github.com/supabase/agent-skills | `c9be0e931b7930f7d02126d04774d904c381e7d7` | MIT | none |
| `vercel-react-best-practices` | https://github.com/vercel-labs/agent-skills (`skills/react-best-practices`) | `5a37a6329fbad3666c3207392a6a7c0110e92efb` | MIT as declared in the skill's frontmatter and README; no separate license file was copied | folder renamed to match the skill name |
| `shadcn` | https://github.com/shadcn-ui/ui (`skills/shadcn`) | `f171c8ffcd10316e1133fc176d5c67cbe862c03c` | MIT | removed `allowed-tools`, `user-invocable: false` and the auto-run `npx shadcn@latest info --json`; adjusted the related text |
| `playwright-cli` | https://github.com/microsoft/playwright-cli (`skills/playwright-cli`) | `bca79d3697a752a0b7fbfaeb09bcff18b9dab0a2` | Apache-2.0 | removed `allowed-tools`; added a project rules note |
| `k6` | https://github.com/grafana/skills (`skills/grafana-k6/k6`) | `8fb72a527961f05e708f53d2a0500709e12d7970` | Apache-2.0 | none |
| `systematic-debugging` | https://github.com/obra/superpowers | `22f0b463e7a5e579904dd6211a520321035526f7` | MIT | none |
| `owasp-security` | https://github.com/agamm/claude-code-owasp (community, not published by OWASP) | `1ae29cb22518560e3625d77f2ae64f61647d9201` | MIT | none |

## Project-written

`architecture-planning`, `nextjs-frontend`, `api-design`, `multi-tenancy`, `school-data-protection`, `testing-strategy`, `performance-load-testing`, `rfid-integration`, `school-code-review`.

## Known limits of the external copies

- Some link to sibling skills that were not installed: `nestjs-data` (Drizzle/TypeORM, not our ORM), `prisma-postgres-setup`, `prisma-postgres-upgrade`, `prisma-mongodb-upgrade`, `prisma-upgrade-v7`, `k6-browser-test`, `k6-perf-test-website`, `superpowers:test-driven-development`, `superpowers:verification-before-completion`.
- `prisma-cli` and `prisma-client-api` cover Prisma 7. `prisma-orm-setup` defaults new apps to Prisma 8 and loads further guidance with `prisma skills sync`.
- The NestJS skills target NestJS 12 and prefer ESM with Vitest, and suggest NestJS Observe. `CLAUDE.md` overrides both.
- `systematic-debugging` ships a shell script (`find-polluter.sh`) that runs `npm test` per test file; `shadcn` ships a read-only coverage script.

## Considered and not installed

| Candidate | Reason |
|---|---|
| `vercel-labs/next-skills` | Moved; the repository now only points to `vercel/next.js` |
| `vercel/next.js` `skills/` | Narrow adoption and optimization workflows; add later if needed |
| `anthropics/skills` (`webapp-testing`) | Python-based Playwright, not our stack |
| `getsentry/skills` (`security-review`, `code-review`) | Names overlap built-in commands; `code-review` is Sentry-specific |
| `trailofbits/skills` | Review skills checked by name only; not needed for this baseline |
| `wshobson/agents` (`api-design-principles`) | Generic; replaced by `api-design` |
| `grafana/skills` `k6-perf-test-website` | Aimed at public websites with Grafana investigation; too heavy for now |
| `prisma-database-setup` | Deprecated alias |
| Multi-tenant and RFID community skills | No suitable, clearly sourced match for this project; written locally |
