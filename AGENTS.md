# job-radar

Personal tool that watches job sources in Bolivia, keeps the software development openings that fit one candidate and alerts him.

Read `docs/PROJECT.md` before any work. It is private and stays out of git, so it exists only on the owner's computer. It holds the goal, scope, rules, architecture, verified sources and decisions.

## Working rules

- Monorepo with pnpm workspaces: `apps/api` (NestJS) and `apps/web` (Angular, from phase 3). Use pnpm only, never npm or yarn.
- TypeScript in strict mode everywhere.
- Test first for parsing, filtering, duplicates and alert rules. Source tests run against saved fixtures, never the live sites.
- One adapter per source type. A change in one site must not touch the others.
- The repository is meant to be public. Never commit `config/*.local.json`, `docs/PROJECT.md`, secrets, the candidate's contact data or a CV.
- Follow the collection rules in `docs/PROJECT.md` (section 5) for every source.
- Code, commits and docs in English. The panel and the alerts are in Spanish.
