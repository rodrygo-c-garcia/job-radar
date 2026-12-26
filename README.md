# job-radar

Personal tool that watches job sources in Bolivia, keeps the software development openings that fit one candidate and alerts him about each new one.

**Status:** phase 1 in progress. The evaluar.com adapter, the city and software filters, the storage of openings and the run history of each source are ready; schedule and alerts come next.

## Structure

| Path       | Content                                                     |
| ---------- | ----------------------------------------------------------- |
| `apps/api` | NestJS API and collector                                    |
| `apps/web` | Angular panel, added in phase 3                             |
| `config`   | Candidate profile. The `*.local.json` files stay out of git |

## Roadmap

1. **Alerts:** read evaluar.com company sites and Trabajito, filter by city and software, remove duplicates and alert on Telegram.
2. **AI analysis:** compare each opening with the candidate profile and explain the score.
3. **Panel:** Angular app to review openings and their status.

## Collection rules

- Public pages only: no login, and no bypassing of blocks or captchas.
- Respect each site's robots.txt, with few visits and one request at a time per site.
- Do not store recruiter names or emails.
- Always link to the original posting.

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

## Settings

Docker Compose and the API read the same `.env` file.

| Variable            | Default        | Use                                                            |
| ------------------- | -------------- | -------------------------------------------------------------- |
| `POSTGRES_USER`     | none, required | Database user                                                  |
| `POSTGRES_PASSWORD` | none, required | Database password. Keep the single quotes if it has symbols    |
| `POSTGRES_DB`       | none, required | Database name                                                  |
| `POSTGRES_HOST`     | `127.0.0.1`    | Database address for `pnpm dev`                                |
| `POSTGRES_PORT`     | `5433`         | Database port on your computer                                 |
| `HOST`              | `127.0.0.1`    | Interface the API listens on. Keep it local: there is no login |
| `PORT`              | `3000`         | API port                                                       |

PostgreSQL reads the user, password and name only when it creates the database. To change them later, recreate it with `docker compose down -v`, which deletes its data, and then `pnpm db:up`.

## Run everything in Docker

```bash
docker compose up -d --build
```

Stop `pnpm dev` first: both use port 3000.

## Commands

| Command                                      | What it does                              |
| -------------------------------------------- | ----------------------------------------- |
| `pnpm check`                                 | Format check, lint, build and unit tests  |
| `pnpm test`                                  | Unit tests, no database needed            |
| `pnpm test:e2e`                              | Tests that need the database running      |
| `pnpm --filter @job-radar/api migration:run` | Applies pending migrations, after a build |

The API also applies pending migrations when it starts.

`pnpm test:e2e` never writes to your data. Each run drops and creates a second database on the same server, named like yours plus `_test`, such as `job_radar_test`.

## License

[MIT](LICENSE)
