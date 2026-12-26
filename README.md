# job-radar

Personal tool that watches job sources in Bolivia, keeps the software development openings that fit one candidate and alerts him about each new one.

**Status:** phase 1 in progress. The base project is ready; the source adapters come next.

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
DATABASE_URL=postgres://job_radar:job_radar@127.0.0.1:5433/job_radar
```

Then:

```bash
pnpm install
pnpm db:up
pnpm dev
```

`http://127.0.0.1:3000/health` answers `ok` when the API reaches the database. PostgreSQL uses port 5433 on your computer to avoid clashing with other projects.

## Settings

| Variable            | Default        | Use                                                            |
| ------------------- | -------------- | -------------------------------------------------------------- |
| `DATABASE_URL`      | none, required | PostgreSQL connection for the API                              |
| `HOST`              | `127.0.0.1`    | Interface the API listens on. Keep it local: there is no login |
| `PORT`              | `3000`         | API port                                                       |
| `POSTGRES_PASSWORD` | `job_radar`    | Database password in Docker Compose                            |
| `POSTGRES_PORT`     | `5433`         | Database port on your computer                                 |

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

## License

[MIT](LICENSE)
