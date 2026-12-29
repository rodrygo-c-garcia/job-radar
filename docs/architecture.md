# Architecture

job-radar is a modular monolith: one NestJS API that collects, analyzes and alerts, one PostgreSQL database and one Angular panel that reads the API. It all runs on one computer.

## Main flow

```mermaid
flowchart TD
    schedule[Every 5 minutes: is a source due?] --> read[Read the source with its adapter]
    read --> store[Classify by topic and place, and store]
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
2. **Openings.** New ones are stored with their topic and whether their place is accepted. The ones that changed are updated, and the ones that the source no longer has are closed.
3. **Analysis.** Gemini reads each open opening that fits, and the code turns the reading into a score.
4. **Notifications.** Each opening goes out once, with its score, or without it if the analysis is off or takes too long.

Each step works on what is stored, so a failure in one does not lose the work of the others. [Sources](sources.md), [analysis and score](scoring.md) and [alerts](alerts.md) have the rules of each one.

## Modules of the API

They are in `apps/api/src`, one for each business topic:

| Module          | What it does                                                            | Uses                                 |
| --------------- | ----------------------------------------------------------------------- | ------------------------------------ |
| `openings`      | The openings, their place and topic, which ones are the same job, marks | None                                 |
| `collection`    | The sources, their schedule, their runs and whether they are on         | `openings`                           |
| `analysis`      | The profile, the requests to Gemini, the score                          | `openings`, `collection`             |
| `notifications` | What to alert, when, and the messages of Telegram                       | `openings`, `collection`, `analysis` |

`health` answers whether the database works. `shared` has technical code for the whole API, such as the settings, the database and the checks of each request, and never business rules.

## Layers

Each module has these folders, created only when they have content:

| Folder           | Content                                                                | Can import                                           |
| ---------------- | ---------------------------------------------------------------------- | ---------------------------------------------------- |
| `domain`         | Entities and pure rules, in plain TypeScript                           | Only its own folder                                  |
| `application`    | Use cases, and in `ports` the interfaces that they need                | Its `domain`, and the `application` of other modules |
| `infrastructure` | What implements the ports: database, sites, Gemini, Telegram           | The inner layers                                     |
| `presentation`   | Controllers, scheduled jobs and the shapes of the requests and answers | The inner layers                                     |

- **Dependencies point inward,** and a module uses another only through its `application`. The linter enforces both.
- **A use case** is one class with one public `execute`, without Nest decorators. The module wires it with `useFactory`.
- **A port** is an interface that belongs to the use cases that need it, such as `JobSource`, `JobReader` or `Notifier`. The tests replace what is behind it.
- **The database code** is in `infrastructure/persistence`. The domain types and the TypeORM entities are separate.

## Sources

Every source implements the port `JobSource`, in `collection/infrastructure`. evaluar.com, Workable, Freshteam and Greenhouse have one adapter each for all their companies, and the other sites have their own. A change in one site does not touch the others.

`site-client.ts` makes the requests: it says who it is in the `User-Agent`, waits 2 seconds between two requests to a site and gives up after 30 seconds.

## Panel

`apps/web/src/app` has one folder for each page or topic (`cover`, `openings`, `profile` and `sources`), `core` for what lives as long as the page, such as the theme and the messages, and `shared` for what several use. The rules are in the `domain` folders, in plain TypeScript, as in the API.

The panel asks for `/api`. nginx in Docker, or the Angular server in development, passes it to the API, so the browser sees only one site.

## Data model

| Table              | One row for each                                                         |
| ------------------ | ------------------------------------------------------------------------ |
| `job_opening`      | Opening of a source, with its text, dates, topic and place               |
| `opening_mark`     | Opening that you marked, with the reason                                 |
| `source_run`       | Read of a source, with its result and counts                             |
| `source_setting`   | Source that you turned on or off                                         |
| `discarded_title`  | Address of Trabajito that was left out by its words                      |
| `job_analysis`     | Reading and score of an opening, for each version of profile and posting |
| `analysis_attempt` | Request to Gemini, with its result and tokens                            |
| `notification`     | Thing that was already told, so it is not told again                     |

An opening is unique by its source and its id there. The tables of one module have no foreign key to the ones of another.

## Why it is like this

| Decision                                      | Reason                                                                                                                                                                                   |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The AI reads and the code gives the score     | The same reading always gives the same score, it can be explained point by point, and a change in the rules computes the stored scores again without paying for the AI                   |
| The answer of the AI is checked and corrected | A posting is written by strangers, and a model can say things that the profile or the posting do not                                                                                     |
| The code looks for sources that are due       | The computer can be off or asleep at the scheduled time, so a fixed timer would miss it                                                                                                  |
| A filter comes before the pages and the AI    | It makes fewer visits to the sites and fewer paid requests                                                                                                                               |
| In doubt, an opening passes                   | An extra alert is better than a job that is never told                                                                                                                                   |
| No login, and only for this computer          | It has one user. [The host](api.md#which-hosts-it-answers-to) and [the header](api.md#the-header-x-job-radar) of each request stop the pages of other sites that are open in the browser |
| The profile is in files out of git            | It is private. It is read once, when the API starts, so what the panel shows and what the AI gets are the same                                                                           |
