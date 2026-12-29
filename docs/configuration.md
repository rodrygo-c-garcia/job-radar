# Configuration

The settings of job-radar and how to run all of it in Docker.

## Run everything in Docker

```bash
docker compose up -d --build
```

Stop `pnpm dev` first: both use port 3000. The panel is at `http://127.0.0.1:8080`. If that port is taken, set another one in `WEB_PORT`.

| Container | What it is                                           | On your computer |
| --------- | ---------------------------------------------------- | ---------------- |
| `db`      | PostgreSQL, with its data in a volume                | `127.0.0.1:5433` |
| `api`     | The API, the collection, the analysis and the alerts | `127.0.0.1:3000` |
| `web`     | The panel, in nginx, which passes `/api` to the API  | `127.0.0.1:8080` |

The three ports are open only to your computer. Inside Docker, Compose sets `HOST`, `PORT`, `POSTGRES_HOST`, `POSTGRES_PORT` and `PROFILE_DIR` for the API.

The API collects from the real sites as soon as it starts, unless `COLLECTION_ENABLED` is `false`.

## Settings

Docker Compose and the API read the same `.env` file.

| Variable             | Default                 | Use                                                                                                                                      |
| -------------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `POSTGRES_USER`      | none, required          | Database user                                                                                                                            |
| `POSTGRES_PASSWORD`  | none, required          | Database password. Keep the single quotes if it has symbols                                                                              |
| `POSTGRES_DB`        | none, required          | Database name                                                                                                                            |
| `POSTGRES_HOST`      | `127.0.0.1`             | Database address for `pnpm dev`                                                                                                          |
| `POSTGRES_PORT`      | `5433`                  | Database port on your computer                                                                                                           |
| `HOST`               | `127.0.0.1`             | Interface the API listens on. Keep it local: there is no login, and it only answers to [its own names](api.md#which-hosts-it-answers-to) |
| `PORT`               | `3000`                  | API port                                                                                                                                 |
| `WEB_PORT`           | `8080`                  | Port of the panel in Docker                                                                                                              |
| `PROFILE_DIR`        | `config` in the root    | Folder with the files of the candidate for `pnpm dev`, as an absolute path                                                               |
| `DISPLAY_NAME`       | none                    | How the panel calls you, up to 40 characters. It is never sent to the AI                                                                 |
| `GEMINI_API_KEY`     | none                    | Secret key of Gemini. Without it the AI is off                                                                                           |
| `GEMINI_MODEL`       | `gemini-3.5-flash-lite` | Model of Gemini that reads the openings                                                                                                  |
| `COLLECTION_ENABLED` | `true`                  | `false` turns off the collection, on start, later and by hand. Other values stop the app                                                 |
| `TELEGRAM_BOT_TOKEN` | none                    | Secret token of the bot that sends the alerts. Without this one and the next, the alerts are off                                         |
| `TELEGRAM_CHAT_ID`   | none                    | Chat that gets the alerts. Setting only one of the two stops the app                                                                     |

PostgreSQL reads the user, password and name only when it creates the database. To change them later, recreate it with `docker compose down -v`, which deletes its data, and then `pnpm db:up`.
