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

## Architecture rules

- Modules by business topic in `apps/api/src`: `openings`, `collection` and `notifications`. Each has `domain`, `application`, `infrastructure` and `presentation`, created only when they have content.
- Dependencies point inward, and `domain` is plain TypeScript. The linter enforces it.
- A module uses another only through its `application`.
- `shared` holds technical code used by the whole API, never business rules.
- `domain` holds entities and pure rules. The interfaces that `infrastructure` implements belong to the use cases that need them: they are its ports and live in `application/ports`, as `<name>.port.ts`, with the injection token beside the ones that Nest injects.
- Use cases live in `application/use-cases`, as `<name>.use-case.ts`: one class with one public `execute` and no Nest decorators. The module wires them with `useFactory`.
- Database code lives in `infrastructure/persistence`. Domain types and TypeORM entities (`*.orm-entity.ts`) are separate.

## Git rules

1. `development` is the base of all work. Agents merge only into `development`. Only the owner merges into `master`, by hand: never merge or push to it, even with CI green.
2. Every feature has its own branch, created from an updated `development`, and its own pull request to `development`. It can cover `apps/api` and `apps/web` together.
3. A commit holds one functionality: its code with its tests. Split by responsibility, such as contract, parser, adapter or docs. Around ten files is a sign to split it, except for renames that would break the build halfway.
4. Every commit compiles, and its message follows Conventional Commits.
5. Merge the pull request into `development` when CI is green, with a merge commit so the small commits stay in the history. Never merge with CI red or pending.
6. After merging, switch to `development`, pull, and start the next task.
