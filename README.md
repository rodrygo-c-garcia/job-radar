# job-radar

[![CI](https://github.com/rodrygo-c-garcia/job-radar/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/rodrygo-c-garcia/job-radar/actions/workflows/ci.yml?query=branch%3Amaster)
[![Latest release](https://img.shields.io/github/v/release/rodrygo-c-garcia/job-radar)](https://github.com/rodrygo-c-garcia/job-radar/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

Watches job sources in Bolivia, scores software openings with AI and alerts on Telegram

![The panel of job-radar, in Spanish and with invented data: a greeting to Ana, the job to look at first with 94 points of 100, a radar and the ones that close soon](docs/images/panel.png)

Software openings in Bolivia are spread over many company sites and job boards, mixed with every other kind of job. Checking them by hand every day takes time, and it is easy to miss one before it closes. job-radar reads them, keeps the ones that fit one candidate and tells him about each one.

The AI does not decide the score. It reads each posting and gives its evidence, and then fixed rules, which have tests, compute the points, so every score can be explained. It reads few pages, respects the sites and alerts once for each job.

## Features

- **27 sources:** company sites, software companies and a job board, read four times a day.
- **Filters** by software and by place, with remote jobs, and the same job in two sites counted once.
- **A score from 0 to 100** against the profile of the candidate, with what is met, what is missing and what limits it.
- **Telegram alerts** for each new opening that fits, and a warning when a source stops working.
- **A web panel** in Spanish to review the openings, understand each score and mark them as interesting, applied or discarded.
- **It runs on your own computer,** with its data in your own database.

## How it works

```mermaid
flowchart LR
    sites[27 job sources] --> collector[Collector]
    collector --> db[(PostgreSQL)]
    db --> filter[Filter by software and place]
    filter --> ai[Gemini reads the posting]
    profile[Private profile] --> ai
    ai --> rules[Fixed rules compute the score]
    rules --> telegram[Telegram alerts]
    rules --> panel[Web panel]
```

1. The collector reads one source at a time, with one adapter for each kind of site.
2. Every opening is stored. Only the software ones in an accepted place go on.
3. Gemini compares the posting with the profile: what is met, in part or missing, and why.
4. The code turns that into points and applies the limits, such as too many years asked for.
5. An opening with 50 points or more is sent to Telegram. The panel also shows the ones with less.

[Architecture](docs/architecture.md) explains the modules, the data and the main decisions.

## Tech stack

| Part     | Technologies                                           |
| -------- | ------------------------------------------------------ |
| API      | Node.js 24, TypeScript, NestJS 12, TypeORM, Zod        |
| Panel    | Angular 22, TypeScript, CSS                            |
| Database | PostgreSQL 18                                          |
| Services | Gemini API, Telegram Bot API                           |
| Quality  | Vitest, oxlint, Prettier, GitHub Actions               |
| Running  | Docker Compose, nginx, pnpm workspaces in one monorepo |

## Getting started

You need Git and Docker with Compose.

1. Get the code:

   ```bash
   git clone https://github.com/rodrygo-c-garcia/job-radar.git
   cd job-radar
   ```

2. Create a `.env` file in that folder, which git ignores:

   ```ini
   POSTGRES_USER=job_radar
   POSTGRES_PASSWORD='choose-a-password'
   POSTGRES_DB=job_radar
   ```

3. Start it, and open `http://127.0.0.1:8080`:

   ```bash
   docker compose up -d --build
   ```

It starts to read the real sites at once, so the first openings take some minutes to appear. The rest is optional:

| Without                                                                    | What happens                                                                          |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| [A Gemini key](docs/scoring.md#ask-gemini) or [a profile](docs/profile.md) | The openings are collected, filtered, shown and alerted, but they do not have a score |
| [A Telegram bot](docs/alerts.md#get-the-alerts-on-telegram)                | There are no alerts. Everything is in the panel                                       |

Gemini has a cost for each opening that it reads. [Configuration](docs/configuration.md) has every setting. The sources and the accepted places, which are Santa Cruz, Cochabamba and remote jobs, are set in the code.

## Development

You also need Node.js 24 or newer and pnpm 12. With the same `.env` file:

```bash
pnpm install
pnpm db:up
pnpm dev                              # API, which also reads the real sites
pnpm --filter @job-radar/web start    # panel, in another terminal
pnpm check                            # format, lint, build and unit tests
```

[Development](docs/development.md) has the rest: the ports, the end to end tests and the migrations.

## Documentation

| Page                                   | Content                                             |
| -------------------------------------- | --------------------------------------------------- |
| [Sources](docs/sources.md)             | The sites, how each one is read and accepted places |
| [Profile](docs/profile.md)             | How to describe the candidate, and what stays here  |
| [Analysis and score](docs/scoring.md)  | Gemini, its limits and cost, and the rules          |
| [Alerts](docs/alerts.md)               | How to set Telegram, and what arrives               |
| [Panel](docs/panel.md)                 | What each page shows                                |
| [API](docs/api.md)                     | Endpoints, headers and hosts                        |
| [Configuration](docs/configuration.md) | Settings, Docker and ports                          |
| [Development](docs/development.md)     | Commands, tests and migrations                      |
| [Architecture](docs/architecture.md)   | Modules, layers, tables and decisions               |

## Privacy and collection rules

- It reads only public pages, without a login and without bypassing blocks or captchas.
- It respects the robots.txt of each site, with few visits and one request at a time.
- It does not store the names or emails of recruiters, and it always links to the original posting.
- The profile stays out of git. With the analysis on, Gemini gets it [without contact data](docs/profile.md#describe-the-candidate).
- There is no login, so the panel and the API answer only on your computer.

## Contributing

This is a personal project, made for one candidate. Issues and suggestions are welcome in [GitHub issues](https://github.com/rodrygo-c-garcia/job-radar/issues).

## License

[MIT](LICENSE) © 2026 Ariel Rodrigo Colque Garcia
