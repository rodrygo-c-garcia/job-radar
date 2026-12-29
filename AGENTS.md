# job-radar

Rules for AI agents. job-radar is a personal tool that watches job sources in Bolivia, keeps the software development openings that fit one candidate and alerts him.
The [README](README.md) presents it to people, and [docs/](docs/README.md) has the details of each topic.

Read `docs/PROJECT.md` before any work, if it exists. It is private and stays out of git, so it exists only on the owner's computer. It holds the goal, scope, rules, architecture, verified sources and decisions. Whoever does not have it can work with `docs/`. Never quote it in a public file.

## Commands

| Command                                      | Use                                                                              |
| -------------------------------------------- | -------------------------------------------------------------------------------- |
| `pnpm install`                               | Install. Use pnpm only, never npm or yarn                                        |
| `pnpm check`                                 | Format check, lint, build and unit tests. Run it before every pull request       |
| `cd apps/api && pnpm exec tsc --noEmit`      | Check the types of the API with its tests, which `pnpm check` does not           |
| `pnpm db:up`                                 | Start PostgreSQL, which the end to end tests need                                |
| `pnpm test:e2e`                              | End to end tests of the API. Never at the same time as `pnpm check`              |
| `pnpm format`                                | Format every file                                                                |
| `pnpm dev`                                   | Run the API. [It has real effects](#privacy-and-safety)                          |
| `pnpm --filter @job-radar/web start`         | Run the panel                                                                    |
| `pnpm --filter @job-radar/api migration:run` | Apply the pending migrations, after a build. The API also does it when it starts |

## Architecture

Monorepo with pnpm workspaces: `apps/api` (NestJS) and `apps/web` (Angular). [docs/architecture.md](docs/architecture.md) explains it.

- Modules by business topic in `apps/api/src`: `openings`, `collection`, `analysis` and `notifications`. Each has `domain`, `application`, `infrastructure` and `presentation`, created only when they have content.
- Dependencies point inward, and `domain` is plain TypeScript. The linter enforces it.
- A module uses another only through its `application`.
- `shared` holds technical code used by the whole API, never business rules.
- `domain` holds entities and pure rules. The interfaces that `infrastructure` implements belong to the use cases that need them: they are its ports and live in `application/ports`, as `<name>.port.ts`, with the injection token beside the ones that Nest injects.
- Use cases live in `application/use-cases`, as `<name>.use-case.ts`: one class with one public `execute` and no Nest decorators. The module wires them with `useFactory`.
- Database code lives in `infrastructure/persistence`. Domain types and TypeORM entities (`*.orm-entity.ts`) are separate.
- One adapter per source type. A change in one site must not touch the others.
- In `apps/web`, the `domain` folders are plain TypeScript too, and the linter enforces it.

## Code conventions

- TypeScript in strict mode everywhere.
- Code, commits and docs in English. The panel and the alerts are in Spanish.
- The numbers of the score are in the API and copied in the panel. Change both files, as [docs/scoring.md](docs/scoring.md#change-the-numbers) says.

## Tests

- Test first for parsing, filtering, duplicates and alert rules.
- Tests never use the live sites, Telegram nor Gemini. Source tests run against saved fixtures, the `*.fixture.*` files beside each adapter.
- Unit tests live beside the code as `*.spec.ts`. The end to end tests of the API live in `apps/api/test` as `*.e2e-spec.ts`, and use their own database.
- Never run `pnpm check` and `pnpm test:e2e` at the same time.
- The data of tests, examples and images is invented.

## Database

- The schema changes only through migrations, in `apps/api/src/shared/database/migrations`.
- Every migration has a way back: a `down` that works. A test reverts all of them and applies them again.

## Privacy and safety

- The repository is public. Never commit `config/*.local.json`, `docs/PROJECT.md`, `odd/`, `design/`, secrets, the candidate's contact data or a CV.
- Never open nor print the `.env` file or `config/*.local.json`.
- `pnpm dev` and `docker compose up` have real effects: the API visits the live sites, sends real alerts to Telegram and spends credits of Gemini. `COLLECTION_ENABLED=false` turns off only the visits.
- The requests that change something, such as a mark or a read of a source, change the real data of the owner.
- Follow [the collection rules](docs/sources.md#collection-rules) for every source, and section 5 of `docs/PROJECT.md` if you have it.

## Git

1. `development` is the base of all work. Agents merge only into `development`. Only the owner merges into `master`, by hand: never merge or push to it, even with CI green.
2. Every feature has its own branch, created from an updated `development`, and its own pull request to `development`. It can cover `apps/api` and `apps/web` together.
3. A commit holds one functionality: its code with its tests. Split by responsibility, such as contract, parser, adapter or docs. Around ten files is a sign to split it, except for renames that would break the build halfway.
4. Every commit compiles, and its message follows Conventional Commits.
5. Merge the pull request into `development` when CI is green, with a merge commit so the small commits stay in the history. Never merge with CI red or pending.
6. After merging, switch to `development`, pull and delete the branch. GitHub deletes its copy by itself, and the local one goes with `git branch -d <branch>`. Only `development` and `master` last. Then start the next task.

## Documentation

- The README is short and for people: what it is, how it looks and how to start, in 120 to 150 lines. The details go to `docs/`.
- A change of behavior updates its page in the same pull request.
- Each fact is in one page, and the others link to it.

| What changes                                             | Where it is written                            |
| -------------------------------------------------------- | ---------------------------------------------- |
| A source, the schedule, the accepted places              | [docs/sources.md](docs/sources.md)             |
| What the profile has and what is sent to the AI          | [docs/profile.md](docs/profile.md)             |
| Gemini, its limits and cost, the score                   | [docs/scoring.md](docs/scoring.md)             |
| The messages of Telegram and when they go out            | [docs/alerts.md](docs/alerts.md)               |
| What the panel shows                                     | [docs/panel.md](docs/panel.md)                 |
| An endpoint, its parameters, the headers and hosts       | [docs/api.md](docs/api.md)                     |
| A setting, a port, Docker                                | [docs/configuration.md](docs/configuration.md) |
| Commands, tests, migrations                              | [docs/development.md](docs/development.md)     |
| Modules, layers, tables, main decisions                  | [docs/architecture.md](docs/architecture.md)   |
| Rules for the agents                                     | This file                                      |
| What the project is, how to start, the number of sources | [README.md](README.md)                         |
