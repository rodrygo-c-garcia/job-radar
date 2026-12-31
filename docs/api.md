# API

The API answers in JSON at `http://127.0.0.1:3000`. There is no login: it is for this computer only.

| Endpoint                                    | Use                                                      |
| ------------------------------------------- | -------------------------------------------------------- |
| `GET /openings`, `GET /openings/:id`        | [The stored openings](#read-the-openings)                |
| `PUT /openings/:id/mark`                    | [What you think of an opening](#mark-an-opening)         |
| `GET /analyses`, `GET /analyses/:openingId` | [The scores and their reasons](#read-the-analyses)       |
| `GET /sources`                              | [The state of each source](#see-and-control-the-sources) |
| `PUT /sources/:id`                          | [Turn a source off or on](#turn-a-source-off)            |
| `POST /sources/:id/runs`                    | [Read a source now](#read-a-source-now)                  |
| `GET /profile`                              | [The profile that is in use](#see-the-profile)           |
| `GET /health`                               | Whether the API reaches the database                     |

Every request needs [an accepted host](#which-hosts-it-answers-to), and the ones that change something also need [a header](#the-header-x-job-radar).

## Read the openings

Two endpoints answer in JSON. There is no login, so keep the API on your computer. It only answers to [its own names](#which-hosts-it-answers-to).

- `GET /openings`: a page of openings without their description, newest posting first, as `items`, `total`, `limit` and `offset`.
- `GET /openings/:id`: one opening with its description, or 404.

Each opening has in `sameJob` the other postings of the same job, as `{openingId, sourceId, url, postedAt}`, or an empty list. They have its same status: an open one never has closed ones, nor the opposite. The list still has every posting, and its `total` counts all of them. Its `mark` is [what you said of it](#mark-an-opening).

Its `postedAt` is when that posting was published, or null when its source does not say it, although another one of `sameJob` does, and `firstSeenAt` is when job-radar found it, which is always there. The openings of [the analyses](#read-the-analyses) have both too. A date that a source gives later is taken, and one that it stops giving stays. Without a posting date, the order and the filters `from` and `to` use the day it was found.

Its `acceptedCities` are the main cities that its place belongs to, by the list of [accepted places](sources.md#accepted-places): `["Santa Cruz"]` for Montero, `["Cochabamba"]` for Quillacollo, both for "Santa Cruz / Cochabamba", and an empty list for La Paz or LATAM. The filter `city` does not use it: it looks for the published words.

These fields say in which countries it is, and whether it can be done from here. There is no filter for them:

| Field            | Content                                                                                                                                                                                                                                                                                                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `country`        | The ISO code of the job, such as `CL`, or the one of its company when neither its source nor its place says one. It can be `ZZ`                                                                                                                                                                                                                                     |
| `countries`      | The codes of every country where it is or can be done, in alphabetical order. `country` is always there, also in a job for all the region: `["CL", "PE"]`, or `["CL"]` for a company of Chile that accepts all LATAM. `ZZ` is a country that nobody knows: its source names one that the API does not have, or accepts many and does not say the one of its company |
| `region`         | `latam` when it is remote for several countries of the region, for all of it or for the world, and null otherwise, as for the United States and Canada. A job of a company of Bolivia can have it too                                                                                                                                                               |
| `acceptsBolivia` | Whether its source says as data that it can be done from Bolivia: `yes`, `no`, or `unknown` when it does not say it. It goes before the `fromBolivia` of the analysis, which is what the AI understands                                                                                                                                                             |

The first three come from [what the source says as data](sources.md#accepted-places), or else from the words of the place. The openings of [the analyses](#read-the-analyses) have them too.

Every parameter of the list is optional, and an opening must pass all the ones given:

| Parameter    | Default | Use                                                                                          |
| ------------ | ------- | -------------------------------------------------------------------------------------------- |
| `topic`      | all     | `development`, `qa`, `data` (data and AI) or `other`. Several with commas, such as `qa,data` |
| `mark`       | all     | `new`, `seen`, `interested`, `discarded` or `applied`. Several with commas                   |
| `city`       | all     | Part of the published place, whatever its case and accents                                   |
| `status`     | `open`  | `open`, `closed` or `all`                                                                    |
| `from`, `to` | none    | First and last posting day as `YYYY-MM-DD`, both included, in Bolivian time                  |
| `limit`      | `50`    | Openings in the page, from 1 to 100                                                          |
| `offset`     | `0`     | Openings to skip before the page                                                             |

A wrong or unknown parameter answers 400 with its name. Times are ISO 8601 in UTC.

The software openings in Santa Cruz:

```bash
curl 'http://127.0.0.1:3000/openings?topic=development,qa,data&city=santa%20cruz'
```

One opening, with an `id` from the list:

```bash
curl http://127.0.0.1:3000/openings/1
```

## Read the analyses

Two read-only endpoints answer in JSON, like the ones of the openings. They have the low scores too. They are empty until the AI reads the openings.

- `GET /analyses`: a page of analyzed jobs, best score first, as `items`, `total`, `limit` and `offset`. Each one has its score, level and reason, its brakes and a summary of its opening, with the same `acceptedCities`, `country`, `countries`, `region` and `acceptsBolivia` as in [the openings](#read-the-openings).
- `GET /analyses/:openingId`: the analysis of one opening, or 404. It adds the points of each group, the requirements with their evidence, the warnings, what to highlight in the CV and the best case of the portfolio with its address, or null if the current profile does not have it.

| Parameter | Default | Use                                                                          |
| --------- | ------- | ---------------------------------------------------------------------------- |
| `level`   | all     | `apply`, `try` or `low`. Several with commas                                 |
| `mark`    | all     | What you said of the job: [its marks](#mark-an-opening). Several with commas |
| `status`  | `open`  | Status of the opening: `open`, `closed` or `all`                             |
| `limit`   | `50`    | Jobs in the page, from 1 to 100                                              |
| `offset`  | `0`     | Jobs to skip before the page                                                 |

Both have these fields to compare and group the jobs:

| Field               | Content                                                                                                                                                                                                                                                                                                                                                     |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `brakes`            | The [brakes](scoring.md#how-an-opening-is-scored) that lowered the score, as `{name, limit}`, the lowest first                                                                                                                                                                                                                                              |
| `scoreBeforeBrakes` | The score from 0 to 100 that it would have without them                                                                                                                                                                                                                                                                                                     |
| `workplace`         | How and from where it can be done, as `{mode, fromBolivia, evidence}`, or null in an analysis made before the AI said it. `mode` is `remote`, `hybrid`, `on-site` or `unknown`, `fromBolivia` is `yes`, `no` or `unknown`, and `evidence` has the words of the posting. When `acceptsBolivia` of its opening is `yes`, a `no` here does not lower the score |
| `mark`              | What you said of the job, as `{status, reason, changedAt}`. See [its marks](#mark-an-opening)                                                                                                                                                                                                                                                               |
| `sameJob`           | The other postings of the job, as `{openingId, sourceId, url, postedAt}`. Empty when there is only one                                                                                                                                                                                                                                                      |

- **Order:** by `score`, then by `scoreBeforeBrakes`, and then the highest opening id first.
- **A job in several sources is one item:** its newest posting, with the others in `sameJob`. The `total` and the pages count jobs. The detail works with the id of any of them, and answers with the posting that was asked for.
- **Its analysis** is the one of that posting. If it has none, or it was made before the posting changed, it is the one of another posting of the job that did not change since then. When all are old, it is the latest.
- **Open and closed postings are never joined,** as in the alerts, so a closed one does not hide an open one. With `status=all`, a job that closed in one source and is open in another is two items, and `sameJob` has only postings with the same status.

An opening has one analysis for each version of the profile and of the posting, and the endpoints use the latest. `isProfileOutdated` says that the profile is not the one it was made with, or is null without a profile, and `isContentOutdated` says that the posting changed since then.

If a stored reading is damaged, the log says which one. The endpoints use the one of another posting of the job, or leave the job out, although `total` counts it.

The ones worth applying to:

```bash
curl 'http://127.0.0.1:3000/analyses?level=apply,try'
```

## Mark an opening

`PUT /openings/:id/mark` saves what you think of an opening and answers its new mark:

```bash
curl -X PUT http://127.0.0.1:3000/openings/1/mark \
  -H 'X-Job-Radar: panel' -H 'Content-Type: application/json' \
  -d '{"status": "discarded", "reason": "Queda lejos"}'
```

```json
{
  "status": "discarded",
  "reason": "Queda lejos",
  "changedAt": "2026-03-10T15:00:00.000Z"
}
```

| Status       | Use                                                                                                                            |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| `new`        | You did not open it yet: "Sin ver" in the panel. It does not say that the job is recent. Its `reason` and `changedAt` are null |
| `seen`       | You read it                                                                                                                    |
| `interested` | You want to apply                                                                                                              |
| `discarded`  | It is not for you. Only this one accepts a `reason`, of up to 500 characters                                                   |
| `applied`    | You sent your application                                                                                                      |

- **To undo,** send the previous `status` and `reason`. With `new` it is as if you never marked it.
- **It is yours, not of the site.** It stays when the posting changes, closes or opens again. It does not change the score, the analysis nor the alerts, and it is not the `status` of the opening, which says whether it is open.
- **It is of the job.** The postings in `sameJob` always have the same mark: marking one, or undoing it, does it in all. One that arrives later has it too, and keeps it if the first one closes. When two jobs with different marks become one, the most recent change wins.
- **Open and closed postings are not the same job,** as in the rest of the API, so each side keeps its mark and changes alone. If the closed one opens again, the most recent change is the one of both. When both are closed they are one job again, and an older mark does not come back. A job published again after it closed starts as `new`.

A wrong body answers 400, an unknown opening 404, and neither changes anything.

The jobs that you have not decided yet:

```bash
curl 'http://127.0.0.1:3000/analyses?mark=new,seen'
```

## See and control the sources

`GET /sources` has every source, in the order it is read:

```bash
curl http://127.0.0.1:3000/sources
```

```json
[
  {
    "id": "evaluar:bnb",
    "name": "bnb.evaluar.com",
    "country": "BO",
    "enabled": true,
    "lastRun": {
      "status": "ok",
      "startedAt": "2026-03-10T15:00:04.000Z",
      "finishedAt": "2026-03-10T15:00:06.000Z",
      "found": 12,
      "added": 1,
      "closed": 0
    },
    "failingSince": null,
    "isRunning": false,
    "nextRunAt": "2026-03-10T19:00:00.000Z"
  }
]
```

| Field          | Content                                                                                                                                                                                                         |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `url`          | The page of its jobs for people. Only when it is not `https://<name>`                                                                                                                                           |
| `country`      | The ISO code of the country of the source, or null for a site of several countries                                                                                                                              |
| `lastRun`      | The last read, also one by hand, or null. `ok`, `failed`, or `empty` when it suddenly showed no openings, which closes none. The reason of a failure is only in the log                                         |
| `failingSince` | Since when it is down, as in [the warnings](alerts.md#get-the-alerts-on-telegram): the 3 attempts of a scheduled time failed, or a scheduled read was `empty`, and no good read came later. Null when it is not |
| `isRunning`    | Whether it is being read now                                                                                                                                                                                    |
| `nextRunAt`    | Its next visit: the next scheduled time, or now when it is due, which happens within 5 minutes or after the current read. Null when it is off or when the collection is. A read by hand is not in it            |

Both of these need [the header](#the-header-x-job-radar) and answer the source as above. An unknown source answers 404.

### Turn a source off

```bash
curl -X PUT http://127.0.0.1:3000/sources/evaluar:bnb \
  -H 'X-Job-Radar: panel' -H 'Content-Type: application/json' \
  -d '{"enabled": false}'
```

- **It is not visited,** also after a restart, until you send `{"enabled": true}`. If it is being read, that read ends.
- **Its openings stay as they are.** Nobody sees that one was removed, so they stay open. The ones that wait for their analysis or alert still get them.
- **It sends no warnings,** and its `failingSince` is null.
- **When it is on again,** it follows the schedule, so it is read within 5 minutes if it missed the last time. What failed before does not count any more: only new failures send a warning, and the sudden zeros that close its openings are counted again from the first. If you were warned before, the recovery arrives after its first good read.

Sending the value that it already has changes nothing. A wrong body answers 400.

### Read a source now

```bash
curl -X POST http://127.0.0.1:3000/sources/evaluar:bnb/runs -H 'X-Job-Radar: panel'
```

It answers 202 when the read starts, without waiting for its end. `GET /sources` tells how it goes. It can also refuse:

| Answer | When                                                                                                                                      |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 409    | Another collection is running, by the schedule or by hand, the source is off, or `COLLECTION_ENABLED` is `false`                          |
| 429    | Its last read, whatever its result, ended less than 15 minutes ago, to respect the site. The header `Retry-After` has the seconds to wait |

- **A good read is like any other:** its new openings are analyzed and alerted, it ends a warning, and the schedule does not repeat it for the same time.
- **A bad one does not count for the schedule:** it is not one of the 3 attempts, it sends no warning, and the scheduled visit still happens.
- **A sudden zero by hand never closes the openings.** Only 4 scheduled ones in a row do, about one day.

## See the profile

`GET /profile` shows the profile that the app is using, read only:

```bash
curl http://127.0.0.1:3000/profile
```

For the invented person of the examples, with the version and the profile shortened here:

```json
{
  "version": "3f9a1c…",
  "loadedAt": "2026-03-10T11:00:00.000Z",
  "profile": {
    "target": "Desarrolladora backend semi senior",
    "yearsOfExperience": 3,
    "strong": ["Java", "Spring Boot", "PostgreSQL", "Git"],
    "notConfirmed": ["Kubernetes", "AWS"],
    "cases": [{ "id": "inventario-simple", "name": "Inventario Simple" }]
  },
  "caseUrls": { "inventario-simple": "https://inventario.example.com/" },
  "displayName": "Ana",
  "analysis": { "isOn": true, "model": "gemini-3.5-flash-lite" },
  "minimumAlertScore": 50
}
```

| Field               | Content                                                                                                                                          |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `version`           | The one in the log and in the stored analyses                                                                                                    |
| `loadedAt`          | When the app read the files, which is when it started. It is not when they were edited: a change is not here, nor sent, until a restart          |
| `profile`           | Exactly what is sent to the AI, with all its fields. It never has a `note`, `neverSend`, the `url` of a project, nor the fields it does not know |
| `caseUrls`          | The `url` of each project, by the `id` that it has in `profile`. They are apart because the AI never gets them                                   |
| `displayName`       | The setting `DISPLAY_NAME`, or null. It is not a part of the profile, so the AI never gets it                                                    |
| `analysis`          | `isOn` says whether there is a usable profile and a key, so the openings are read. `model` is the one of the settings, also when it is off       |
| `minimumAlertScore` | The lowest [score](scoring.md#how-an-opening-is-scored) that sends an alert                                                                      |

Without a profile, or when one of its files is wrong, `version`, `loadedAt` and `profile` are null, `caseUrls` is empty and the answer is still 200. The log says which of the two it is.

## The header `X-Job-Radar`

Every request that changes something needs the header `X-Job-Radar: panel`, or it answers 403 and does nothing. Only `GET`, `HEAD` and `OPTIONS` go without it.

There is no login, so without it any page open in your browser could send a `PUT` or a `POST` to the API. A browser lets another site send a header like this one only if the API allows it with CORS, which is off. It is not a password: a program on your computer can send it.

## Which hosts it answers to

Every request, also a `GET`, needs one of these names in its `Host` header, with any port. Any other one, or none, gets 403 before anything is read:

| Host                              | Who uses it                                                        |
| --------------------------------- | ------------------------------------------------------------------ |
| `localhost`, `127.0.0.1`, `[::1]` | You, from this computer                                            |
| `api`                             | The other containers of Docker Compose, where it is the API's name |

A page can point the name of its own site to your computer, which is called DNS rebinding. Your browser then believes that the API is part of that site, so CORS and the header above do not stop it, and it could read everything. But the request still has the name of that site, and it is refused.

So the API does not answer to the address of your computer in your network, such as `192.168.0.10`, even if you change `HOST`.
