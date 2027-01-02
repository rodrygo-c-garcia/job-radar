# job-radar

Architecture, conventions and rules of the project, for AI agents and for whoever works on the code. job-radar is a personal tool that watches job sources in Bolivia, and remote jobs of other countries, keeps the software development openings that fit one candidate and alerts him.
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

A modular monolith in one repository, with pnpm workspaces. It all runs on one computer.

| Part       | What it is                                                                                          |
| ---------- | --------------------------------------------------------------------------------------------------- |
| `apps/api` | NestJS API with **Clean Architecture**: collects, analyzes, alerts and answers the panel            |
| `apps/web` | Angular panel, organized by feature, with its rules in plain TypeScript. It only talks with the API |
| PostgreSQL | The only database, which only the API uses                                                          |
| `config`   | The private profile of the candidate and its public examples                                        |
| `docs`     | The details of each topic                                                                           |

### Main flow

```mermaid
flowchart TD
    schedule[Every 5 minutes: is a source due?] --> read[Read the source with its adapter]
    read --> store[Classify by topic, place, language and specialty, and store]
    store --> db[(PostgreSQL)]
    db --> analyze[Every minute: ask Gemini for the pending openings]
    analyze --> score[Correct the reading and compute the score]
    score --> db
    db --> alert[Every minute: send the pending alerts]
    alert --> telegram[Telegram]
    db --> endpoints[Endpoints]
    endpoints --> panel[Panel]
```

1. **Collection.** An adapter returns every open position of its source in one common shape, or fails. An empty list always means that the source has none.
2. **Openings.** New ones are stored with their topic and whether they are accepted: by their place, their language in the sources of other countries, and [the specialty of their title](docs/sources.md#specialty). The ones that changed are updated, and the ones that the source no longer has are closed.
3. **Analysis.** Gemini reads each open opening that fits, and the code turns the reading into a score.
4. **Notifications.** Each opening goes out once, with its score, or without it if the analysis is off or takes too long.

Each step works on what is stored, so a failure in one does not lose the work of the others. [Sources](docs/sources.md), [analysis and score](docs/scoring.md) and [alerts](docs/alerts.md) have the rules of each one.

### API: Clean Architecture

The business rules are in the center and know nothing of NestJS, the database, the sites, Gemini or Telegram. Those are details of the outside, which can change without touching a rule. The dependencies always point inward:

```mermaid
flowchart LR
    presentation --> application
    infrastructure --> application
    application --> domain
```

Each business topic is a module with the four layers, created only when they have content:

```text
apps/api/src/openings/
├── domain/                  entities and pure rules
├── application/
│   ├── ports/               the interfaces that the use cases need
│   └── use-cases/           one class for each thing that the app does
├── infrastructure/
│   └── persistence/         TypeORM entities, mappers and repositories
├── presentation/            controllers, requests and answers
└── openings.module.ts       joins the parts
```

| Layer            | Content                                                                | Can import                                           |
| ---------------- | ---------------------------------------------------------------------- | ---------------------------------------------------- |
| `domain`         | Entities and pure rules, in plain TypeScript                           | Only its own folder                                  |
| `application`    | Use cases, and in `ports` the interfaces that they need                | Its `domain`, and the `application` of other modules |
| `infrastructure` | What implements the ports: database, sites, Gemini, Telegram           | The inner layers                                     |
| `presentation`   | Controllers, scheduled jobs and the shapes of the requests and answers | The inner layers                                     |

**An example.** `AnalyzeOpeningsUseCase` needs somebody that reads a posting, so it asks for the port `JobReader`. `GeminiJobReader`, in `infrastructure`, implements it. The use case does not know that Gemini exists, its tests use an invented reader, and another AI would be one more class.

Rules, which the linter enforces when it can:

- **Dependencies point inward,** and `domain` is plain TypeScript.
- **A module uses another only through its `application`.**
- **A use case** lives in `application/use-cases`, as `<name>.use-case.ts`: one class with one public `execute` and no Nest decorators. The module wires it with `useFactory`.
- **A port** is an interface that belongs to the use cases that need it. It lives in `application/ports`, as `<name>.port.ts`, with the injection token beside the ones that Nest injects.
- **Database code** lives in `infrastructure/persistence`. Domain types and TypeORM entities (`*.orm-entity.ts`) are separate.
- **`shared`** holds technical code used by the whole API, never business rules.
- **One adapter per source type,** which implements the port `JobSource`. A change in one site must not touch the others. `site-client.ts` makes every request: it says who it is in the `User-Agent`, waits 2 seconds between two requests to a site and gives up after 30 seconds.

**To add a feature,** go from the inside out: the rule in `domain` with its test, the use case with its ports, the adapter, and last the controller and the module.

The modules:

| Module          | What it does                                                            | Uses                                 |
| --------------- | ----------------------------------------------------------------------- | ------------------------------------ |
| `openings`      | The openings, their place and topic, which ones are the same job, marks | None                                 |
| `collection`    | The sources, their schedule, their runs and whether they are on         | `openings`                           |
| `analysis`      | The profile, the requests to Gemini, the score                          | `openings`, `collection`             |
| `notifications` | What to alert, when, and the messages of Telegram                       | `openings`, `collection`, `analysis` |

`health` answers whether the database works. `shared` has technical code for the whole API, such as the settings, the database and the checks of each request, and never business rules.

### Panel: by feature

`apps/web/src/app` has one folder for each page or topic: `cover`, `openings`, `profile` and `sources`. `core` has what lives as long as the page, such as the theme and the messages, and `shared` what several features use, such as the bar of filters.

- **The rules are in the `domain` folders,** in plain TypeScript without Angular, and the linter enforces it. A component only shows what they answer.
- **`data` folders** ask the API and keep what it answers in signals.
- **Components** are standalone, with `OnPush`.
- **The looks that are shared** are in `apps/web/src/styles`, with the colors and sizes as tokens in `tokens.css`. While a page loads it shows the shapes of `skeleton.css`, with the size of what comes.
- The panel asks for `/api`. nginx in Docker, or the Angular server in development, passes it to the API, so the browser sees only one site.

### Data model

| Table              | One row for each                                                           |
| ------------------ | -------------------------------------------------------------------------- |
| `job_opening`      | Opening of a source, with its text, dates, topic, place and who it accepts |
| `opening_mark`     | Opening that you marked, with the reason                                   |
| `source_run`       | Read of a source, with its result and counts                               |
| `source_setting`   | Source that you turned on or off                                           |
| `discarded_title`  | Address of Trabajito that was left out by its words                        |
| `job_analysis`     | Reading and score of an opening, for each version of profile and posting   |
| `analysis_attempt` | Request to Gemini, with its result and tokens                              |
| `notification`     | Thing that was already told, so it is not told again                       |

[docs/database.md](docs/database.md) explains each one, with its fields and relations. An opening is unique by its source and its id there. The tables of one module have no foreign key to the ones of another.

### Main decisions

| Decision                                      | Reason                                                                                                                                                                                             |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The AI reads and the code gives the score     | The same reading always gives the same score, it can be explained point by point, and a change in the rules computes the stored scores again without paying for the AI                             |
| The answer of the AI is checked and corrected | A posting is written by strangers, and a model can say things that the profile or the posting do not                                                                                               |
| The code looks for sources that are due       | The computer can be off or asleep at the scheduled time, so a fixed timer would miss it                                                                                                            |
| A filter comes before the pages and the AI    | It makes fewer visits to the sites and fewer paid requests, which have a limit each day                                                                                                            |
| In doubt, an opening passes                   | An extra alert is better than a job that is never told                                                                                                                                             |
| No login, and only for this computer          | It has one user. [The host](docs/api.md#which-hosts-it-answers-to) and [the header](docs/api.md#the-header-x-job-radar) of each request stop the pages of other sites that are open in the browser |
| The profile is in files out of git            | It is private. It is read once, when the API starts, so what the panel shows and what the AI gets are the same                                                                                     |

## Code conventions

- TypeScript in strict mode everywhere.
- Code, commits and docs in English. The panel, the alerts and [docs/database.md](docs/database.md) are in Spanish.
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

### Branches

1. `development` is the base of all work. Agents merge only into `development`. Only the owner merges into `master`, by hand: never merge or push to it, even with CI green.
2. Every feature has its own branch, created from an updated `development`, and its own pull request to `development`. It can cover `apps/api` and `apps/web` together. Its name says the type and the topic, such as `feat/job-limits` or `fix/detail-hyphen`.
3. Merge the pull request into `development` when CI is green, with a merge commit so the small commits stay in the history. Never merge with CI red or pending. Before that, ask CodeRabbit for its review with the comment `@coderabbitai review`, because it does not start alone in a repository with fewer than 10 stars, and read what it says: correct what is right, and answer what is not. It is advice, and the tests and the owner decide. When its free limit is reached, go on without it. It does not read a pull request of more than 100 files.
4. After merging, switch to `development`, pull and delete the branch. GitHub deletes its copy by itself, and the local one goes with `git branch -d <branch>`. Only `development` and `master` last. Then start the next task.

### Commits

The messages follow [Conventional Commits](https://www.conventionalcommits.org): `type: what the commit does`, in English, in the imperative, in lower case and without a final dot.

| Type       | For                                               | Example                                                       |
| ---------- | ------------------------------------------------- | ------------------------------------------------------------- |
| `feat`     | Something new that the user or the API can do     | `feat: tag a job as recent by its real date`                  |
| `fix`      | A behavior that was wrong                         | `fix: open the detail of a job with a hyphen in a technology` |
| `refactor` | A change of the code that does the same as before | `refactor: move the ports to the application layer`           |
| `test`     | Only tests                                        | `test: complete the analysis of a response test`              |
| `docs`     | Only documentation                                | `docs: present the project in a short README`                 |
| `chore`    | Tools, dependencies and settings                  | `chore: update the dependencies`                              |

- **A commit holds one functionality:** its code with its tests. Split by responsibility, such as contract, parser, adapter or docs. Around ten files is a sign to split it, except for renames that would break the build halfway.
- **Every commit compiles.**

## Documentation

- The README is short and for people: what it is, how it looks and how to start, in less than 150 lines. The details go to `docs/`.
- A change of behavior updates its page in the same pull request.
- Each fact is in one page, and the others link to it.

| What changes                                             | Where it is written                            |
| -------------------------------------------------------- | ---------------------------------------------- |
| A source, the schedule, which jobs are accepted          | [docs/sources.md](docs/sources.md)             |
| What the profile has and what is sent to the AI          | [docs/profile.md](docs/profile.md)             |
| Gemini, its limits and cost, the score                   | [docs/scoring.md](docs/scoring.md)             |
| The messages of Telegram and when they go out            | [docs/alerts.md](docs/alerts.md)               |
| What the panel shows                                     | [docs/panel.md](docs/panel.md)                 |
| An endpoint, its parameters, the headers and hosts       | [docs/api.md](docs/api.md)                     |
| A setting, a port, Docker                                | [docs/configuration.md](docs/configuration.md) |
| A table, a field or a relation of the database           | [docs/database.md](docs/database.md)           |
| Commands, tests, migrations                              | [docs/development.md](docs/development.md)     |
| Modules, layers, tables, main decisions                  | This file, in [Architecture](#architecture)    |
| Rules for the agents, commits and branches               | This file                                      |
| What the project is, how to start, the number of sources | [README.md](README.md)                         |
