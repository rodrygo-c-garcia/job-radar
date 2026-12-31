# Development

How to run job-radar from its code, test it and change its database.

## Structure

| Path       | Content                                                                      |
| ---------- | ---------------------------------------------------------------------------- |
| `apps/api` | NestJS API and collector                                                     |
| `apps/web` | Angular panel                                                                |
| `config`   | Candidate profile and its examples. The `*.local.json` files stay out of git |
| `docs`     | This documentation                                                           |

[AGENTS.md](../AGENTS.md#architecture) explains how the code is organized.

## Run it for development

You need Node 24 or newer, pnpm 12 and Docker. Create a `.env` file in the root, which git ignores:

```ini
POSTGRES_USER=job_radar
POSTGRES_PASSWORD='choose-a-password'
POSTGRES_DB=job_radar
```

Then:

```bash
pnpm install
pnpm db:up
pnpm dev
```

`http://127.0.0.1:3000/health` answers `ok` when the API reaches the database. PostgreSQL uses port 5433 on your computer to avoid clashing with other projects.

`pnpm dev` also collects from the live sites. Set `COLLECTION_ENABLED=false` when you do not need that. It also sends the alerts if Telegram is set.

Do not run it while the API of Docker is on: both use port 3000, and with another port they would read the sites, spend the AI and send the alerts twice.

The panel runs apart, in another terminal, and reads the API of `http://127.0.0.1:3000`:

```bash
pnpm --filter @job-radar/web start
```

It is at `http://127.0.0.1:4200` and reloads with each change.

## Commands

| Command                                      | What it does                                                                                      |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `pnpm check`                                 | Format check, lint, build and unit tests                                                          |
| `pnpm test`                                  | Unit tests, no database needed                                                                    |
| `pnpm test:e2e`                              | Tests that need the database running                                                              |
| `pnpm profile:refresh`                       | Compares the CV and the projects with [the portfolio](profile.md#refresh-the-cv-and-the-projects) |
| `pnpm --filter @job-radar/api migration:run` | Applies pending migrations, after a build                                                         |

## Tests

| Kind                        | Where                            | What it needs        |
| --------------------------- | -------------------------------- | -------------------- |
| Unit tests of the API       | `apps/api/src`, next to the code | Nothing              |
| Tests of the panel          | `apps/web/src`, next to the code | Nothing              |
| End to end tests of the API | `apps/api/test`                  | The database running |

`pnpm test:e2e` never writes to your data. Each run drops and creates a second database on the same server, named like yours plus `_test`, such as `job_radar_test`. It never visits the sources, writes to Telegram nor asks Gemini either.

The sources are tested against saved pages, the `*.fixture.*` files next to each adapter. In every test of the API, `fetch` is blocked, so none can leave the computer.

- **Do not run `pnpm check` and `pnpm test:e2e` at the same time.** Run one after the other.
- **`pnpm check` does not check the types of the API tests.** This does:

  ```bash
  cd apps/api && pnpm exec tsc --noEmit
  ```

GitHub runs `pnpm check` and then `pnpm test:e2e` on every pull request, and on every push to `development` and `master`.

## Migrations

The database changes only through migrations, in `apps/api/src/shared/database/migrations`. Each one has an `up` and a `down`, and a test reverts all of them and applies them again. After a build:

```bash
pnpm --filter @job-radar/api migration:show
pnpm --filter @job-radar/api migration:run
pnpm --filter @job-radar/api migration:revert
```

The first one lists them, the second one applies the pending ones and the last one undoes the newest, which can delete data.

The API also applies pending migrations when it starts.
