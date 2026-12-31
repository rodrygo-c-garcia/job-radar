# job-radar

[![CI](https://github.com/rodrygo-c-garcia/job-radar/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/rodrygo-c-garcia/job-radar/actions/workflows/ci.yml?query=branch%3Amaster)
[![Latest release](https://img.shields.io/github/v/release/rodrygo-c-garcia/job-radar)](https://github.com/rodrygo-c-garcia/job-radar/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

Watches job sources in Bolivia, and remote jobs of other countries, scores software openings with AI and alerts on Telegram

![The panel of job-radar, in Spanish and with invented data: a greeting to Ana, the job to look at first with 94 points of 100, a radar and the ones that close soon](docs/images/panel.png)

Software openings in Bolivia are spread over many company sites and job boards, mixed with every other kind of job. Checking them by hand every day takes time, and it is easy to miss one before it closes. job-radar reads them, keeps the ones that fit one candidate and tells him about each one.

The AI does not decide the score. It reads each posting and gives its evidence, and then fixed rules, which have tests, compute the points, so every score can be explained. It also covers remote jobs of other countries, when somebody in Bolivia can take them. It reads few pages, respects the sites and alerts once for each job.

## Features

- **32 sources:** company sites, software companies of Bolivia and of other countries, a job board of Bolivia, one of Latin America and one of remote jobs, read four times a day.
- **Filters before the AI,** by software, place, language and specialty, so it reads only what can fit. The same job in two sites counts once.
- **A score from 0 to 100** against the profile of the candidate, with what is met, what is missing and what limits it.
- **Telegram alerts** for each new opening that fits, and a warning when a source stops working.
- **A web panel** in Spanish to review the openings by country or city, understand each score and mark them as interesting, applied or discarded. It also shows what each source brings, and what the AI knows of the candidate.
- **It runs on your own computer,** with its data in your own database.

## How it works

1. The collector reads one source at a time, with one adapter for each kind of site.
2. Every opening is stored. Only the software ones go on, when their place is accepted and their title is not of another specialty. The ones of sources of other countries also have to be in Spanish.
3. Gemini compares the posting with the profile: what is met, in part or missing, and why.
4. The code turns that into points and applies the limits, such as too many years asked for.
5. An opening with 50 points or more is sent to Telegram and shown in the panel. The rest stay in the database.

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

It starts to read the real sites at once, so the first openings take some minutes to appear. They have no score and nothing arrives by Telegram yet: the next two parts turn that on, and each one is optional.

### Turn on the score: Gemini

1. In [Google AI Studio](https://aistudio.google.com/apikey), sign in and press "Create API key". Use a project with billing and set a monthly limit there: each opening that it reads [has a small cost](docs/scoring.md#ask-gemini).
2. Add the key to your `.env` file:

   ```ini
   GEMINI_API_KEY=the-key-of-your-project
   ```

3. Describe yourself, because the AI compares each opening with you. Copy the examples and write your data in the three new files, as [Profile](docs/profile.md) explains:

   ```bash
   for name in profile cv portfolio; do
     cp -n "config/$name.example.json" "config/$name.local.json"
   done
   ```

### Turn on the alerts: Telegram

1. In Telegram, open [@BotFather](https://t.me/BotFather) and send `/newbot`. It asks for a name and a username that ends in `bot`, and answers with the **token** of your bot.
2. Open the chat of your new bot and send it any message. Without it, the bot cannot write to you.
3. Get the **id of that chat** with [the command of the alerts guide](docs/alerts.md#get-the-alerts-on-telegram), which keeps the token out of your history.
4. Add both to your `.env` file:

   ```ini
   TELEGRAM_BOT_TOKEN=the-token-of-your-bot
   TELEGRAM_CHAT_ID=123456789
   ```

### Apply the changes

The settings and the profile are read when the API starts, so run this after each change:

```bash
docker compose up -d --force-recreate api
docker compose logs api | grep -E "(is|are) (on|off)"
```

It should say `The analysis is on`. When the score or the alerts are off, a line says which setting is missing.

The key and the token are secrets: never share them. [Configuration](docs/configuration.md) has every setting. The sources, the accepted places and the specialties that are left out are set in the code.

## Development

You also need Node.js 24 or newer and pnpm 12. With the same `.env` file:

```bash
pnpm install
pnpm db:up
pnpm dev                              # API, which also reads the real sites
pnpm --filter @job-radar/web start    # panel, in another terminal
pnpm check                            # format, lint, build and unit tests
```

[Development](docs/development.md) has the rest: the ports, the end to end tests and the migrations. [AGENTS.md](AGENTS.md) has the architecture and the conventions of the code.

## Documentation

| Page                                   | Content                                              |
| -------------------------------------- | ---------------------------------------------------- |
| [Sources](docs/sources.md)             | The sites, how each one is read and what is accepted |
| [Profile](docs/profile.md)             | How to describe the candidate, and what stays here   |
| [Analysis and score](docs/scoring.md)  | Gemini, its limits and cost, and the rules           |
| [Alerts](docs/alerts.md)               | How to set Telegram, and what arrives                |
| [Panel](docs/panel.md)                 | What each page shows                                 |
| [API](docs/api.md)                     | Endpoints, headers and hosts                         |
| [Configuration](docs/configuration.md) | Settings, Docker and ports                           |
| [Development](docs/development.md)     | Commands, tests and migrations                       |

## Privacy and collection rules

- It reads only public pages, without a login and without bypassing blocks or captchas.
- It respects the robots.txt of each site, with few visits and one request at a time.
- It does not store the names or emails of recruiters, and it always links to the original posting.
- The profile stays out of git. With the analysis on, Gemini gets it [without contact data](docs/profile.md#describe-the-candidate).
- There is no login, so the panel and the API answer only on your computer.

## Contributing and license

This is a personal project, made for one candidate. Issues and suggestions are welcome in [GitHub issues](https://github.com/rodrygo-c-garcia/job-radar/issues).

[MIT](LICENSE) © 2026 Ariel Rodrigo Colque Garcia
