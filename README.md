# job-radar

Personal tool that watches job sources in Bolivia, keeps the software development openings that fit one candidate and alerts him about each new one.

**Status:** first version. It reads 27 sources, filters them by software and by city, scores each opening against the profile of the candidate with Gemini, alerts on Telegram and shows everything in a panel. It runs on your own computer.

## Structure

| Path       | Content                                                                      |
| ---------- | ---------------------------------------------------------------------------- |
| `apps/api` | NestJS API and collector                                                     |
| `apps/web` | Angular panel                                                                |
| `config`   | Candidate profile and its examples. The `*.local.json` files stay out of git |

## Roadmap

1. **Alerts:** read evaluar.com company sites, software companies and Trabajito, filter by city and software, remove duplicates and alert on Telegram.
2. **AI analysis:** compare each opening with the candidate profile and explain the score.
3. **Panel:** Angular app to review openings and their status.

## Collection rules

- Public pages only: no login, and no bypassing of blocks or captchas.
- Respect each site's robots.txt, with few visits and one request at a time per site.
- Do not store recruiter names or emails.
- Always link to the original posting.

The API visits the sources at 07:00, 11:00, 15:00 and 19:00, Bolivian time, one after another. It looks for sources that missed the latest of those times when it starts and every 5 minutes, so a computer that was off or asleep catches up soon after it wakes up. A source that fails is tried again at the next checks, up to 3 times for each scheduled time. Stopping it waits for the source being read and skips the rest. A long read of job pages ends at once instead, without counting as a failure, and starts again with the API. You can also [read one now, or turn it off](#see-and-control-the-sources).

### evaluar.com

Each company publishes on its own site, which is one source, such as `nexocorp.evaluar.com`. There are eighteen: `bancoganadero`, `bancoeconomico`, `nexocorp`, `bancounion`, `bnb`, `embol`, `grupokantutani`, `bcpbolivia`, `ypfbrefinacion`, `bagobolivia`, `proesa`, `postulate` (Banco Mercantil Santa Cruz), `bancosol`, `bancobisa`, `bancofie`, `tiendas3b`, `sofia` and `unifranz`. To add one, write its name in `evaluar-companies.ts`. One request gives all the openings of a company.

### Software companies

Eight companies that build or sell software, or that hire who builds it, each one a source:

| Source                    | Id                                      | How it is read                                                                                                                                                                                               |
| ------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `assuresoft.com`          | `assuresoft`                            | Its page of open positions, and the page of each software job in an accepted place. The site gives no real posting date, so it is the day that the job was first read                                        |
| `jalasoft.workable.com`   | `workable:jalasoft`                     | The public list of Workable, in one request. To add another company of Workable, write it in `workable-companies.ts`                                                                                         |
| `tugerente.freshteam.com` | `freshteam:tugerente`                   | Its list in Freshteam, and the page of each software job. To add another company of Freshteam, write it in `freshteam-companies.ts`                                                                          |
| `datec.com.bo`            | `datec`                                 | The WordPress API of its site, and the page of each software job, the only one that says the place. Its page `/vacantes/` is not read: it did not change since April 2025 and has no dates, places nor links |
| `contably.co`             | `contably`                              | Its careers page, and the page of each software job in an accepted place. Some jobs have no page: all that they say is in the list                                                                           |
| `DuckWorks`               | `greenhouse:duckworksmillworksolutions` | The public list of Greenhouse, in one request. To add another company of Greenhouse, write it in `greenhouse-companies.ts`                                                                                   |
| `salamancasolutions.com`  | `salamanca`                             | One page with all its jobs and their texts. It says how many there are, and another number is an error                                                                                                       |
| `indatta.com`             | `indatta`                               | Its page of jobs, without its tenders, and the page of each software job in every read: the list keeps jobs that expired, and only their page says it                                                        |

Except in Indatta, a page is visited once. It is visited again only when the list shows another title or place, or another date of change in Datec, so a change in the text of a job of AssureSoft, Freshteam or Contably is not seen. The jobs that are not of software are stored without a visit: without their text and with the day that they were first seen in AssureSoft, Freshteam, Contably and Indatta, and without their place in Datec. Salamanca Solutions gives no dates, so its jobs also have the day that they were first seen.

In these sites, except Indatta, the list has just said that a job is open, so a page that does not exist is an error like any other. One that cannot be read among good ones is left out, and the log says it. When none can be read, not even one that was read before, the read fails: the site may have changed.

### Trabajito

`trabajito.com.bo` has the jobs of many companies, and it is read last. It lists its jobs in a sitemap, only with an address and the date of their last change. To keep the visits few, a job page is downloaded only when the words of its address may be a software job in [an accepted place](#accepted-places), and it is new or changed. The table `discarded_title` keeps the addresses in those places that were left out by their words, and since when, to measure what this misses.

## Accepted places

| Place                                                                                                           | On site | Hybrid | Remote |
| --------------------------------------------------------------------------------------------------------------- | ------- | ------ | ------ |
| Santa Cruz de la Sierra and the cities of its department, such as Montero, Warnes, La Guardia, Cotoca or Camiri | Yes     | Yes    | Yes    |
| Cochabamba, Quillacollo, Sacaba, Tiquipaya, Colcapirhua and Vinto                                               | Yes     | Yes    | Yes    |
| La Paz, El Alto and any other place, or one that is not said                                                    | No      | No     | Yes    |

- **It is remote** when the site marks it, when its place or title say it, or when its text has a phrase such as "trabajo remoto", "teletrabajo" or "home office". "Remoto / Híbrido" is remote too, and "híbrido" alone is not.
- **A remote job of another country is left out** only when its place or title say so by themselves, as "Remote - Mexico" or "Bogotá, Colombia", and do not name Bolivia, LATAM, South America or the world too.
- **The text of a posting never takes a job away.** In doubt it passes, also when it says "must reside in Colombia" or "3 días en la oficina". Then the AI reads it, and [the score](#how-an-opening-is-scored) of a job that cannot be done from here stays low: it is kept with its reason, without an alert.
- **A street is not a city:** "Av. Warnes, La Paz" is La Paz. "Zona Santa Cruz" and "C/ España, Cochabamba" are his cities.

The list is in `apps/api/src/openings/domain/opening-place.ts`. The place of each opening is worked out again in every read of its source.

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

The panel runs apart, in another terminal, and reads the API of `http://127.0.0.1:3000`:

```bash
pnpm --filter @job-radar/web start
```

It is at `http://127.0.0.1:4200` and reloads with each change.

## Get the alerts on Telegram

The alerts are off until you set a bot and a chat.

1. In Telegram, open [@BotFather](https://t.me/BotFather), send `/newbot` and follow its steps. It answers with the token of your bot. Whoever has it controls the bot, so keep it out of chats, screenshots and git. If it leaks, `/revoke` in @BotFather gives you a new one.
2. Open the chat of your new bot and send it any message. A bot cannot write to you before that.
3. Get the id of that chat from your own terminal, not from a browser or another bot, so the token stays out of any history. Paste the token when the first line waits for it, which shows nothing, and press Enter:

   ```bash
   read -rs BOT_TOKEN
   printf 'url = "https://api.telegram.org/bot%s/getUpdates"' "$BOT_TOKEN" | curl -s -K -
   unset BOT_TOKEN
   ```

   The id is the number in `"chat":{"id":123456789`. If `result` is empty, send the bot another message and repeat.

4. Add both to your `.env` file and start the API again (`pnpm dev`, or `docker compose up -d` if it runs in Docker):

   ```ini
   TELEGRAM_BOT_TOKEN=the-token-of-your-bot
   TELEGRAM_CHAT_ID=123456789
   ```

What arrives about open development, data or AI openings in [an accepted place](#accepted-places):

- **One summary** the first time, with the openings already stored, and another one when a new source starts. It says how many they are and has as many as fit in a message. The ones that close within 3 days go first, then the ones of each level by score, and then the ones without a score. Each title is a link that opens the posting, with its score before it. Each group is a quote, drawn here with a bar:

  ```text
  📡 3 vacantes para vos

  ⏰ CIERRAN PRONTO
  ┃ 60 · Desarrollador(a) Full Stack Semi Senior
  ┃ Conecta Redes · Santa Cruz
  ┃ ⏳ Cierra HOY
  ┃ ✋ Piden 5 años y tenés 3

  🟢 APLICÁ YA
  ┃ 95 · Ingeniero de Software
  ┃ Glow · Santa Cruz
  ┃ ⏳ Cierra el 02/01

  🤖 SIN PUNTAJE TODAVÍA
  ┃ Data Engineer
  ┃ Empresa Inventada · Cochabamba

  Tocá un título para abrir el aviso.
  ```

  The level between those two is `🟡 PODÉS INTENTAR`. When no opening has a score, the groups are the topics, such as `💻 DESARROLLO`.

- **One message for each new opening** after that, with its score and why, and a button that opens the posting. The closing date is there only if it is known, and a date has its year only when it is more than half a year away:

  ```text
  🟡 60 · PODÉS INTENTAR

  Desarrollador Backend Senior
  🏢 Empresa Inventada
  📍 Cochabamba, Híbrido
  ⏳ Cierra el 02/01, en 7 días

  ✅ Cumplís
  ┃ • Java
  ┃ • Spring Boot
  ┃ • PostgreSQL

  🧩 Te falta
  ┃ • Kafka
  ┃ • Redis (deseable)

  ✋ Piden 5 años y tenés 3

  👀 Tené en cuenta
  ┃ • Pide viajar una vez al mes

  💬 Tenés las tecnologías principales, pero piden más experiencia.

  🗓 Publicada el 02/12

  [ Ver el aviso en trabajito.com.bo ]
  ```

  It starts with 🟢 and "APLICÁ YA" from 75 points. It has up to 5 things that he meets and 4 that he lacks or has only in part, the required ones first. Long texts are cut with "…". ✋ says what limits the score, and 👀 what to know before applying. The place ends with "Remoto", "Híbrido" or "Presencial" when the posting says it. Each line and block is there only if it has something to say. If Telegram refuses the button, the message arrives with a link in its text instead.

- **One message without a score** when the analysis is off, or could not read the opening in time:

  ```text
  🆕 VACANTE NUEVA

  Programador Full Stack
  🏢 BATEBOL S.A.
  📍 Santa Cruz
  💻 Desarrollo
  ⏳ Cierra el 22/12, en 27 días

  🤖 Sin puntaje todavía

  🗓 Publicada el 25/11

  [ Ver el aviso en trabajito.com.bo ]
  ```

How the score decides what arrives:

- **A low score, under 50, sends nothing.** The opening is stored, and `GET /analyses?level=low` lists it. If its score rises later, for example with a new profile, it arrives then.
- **An opening waits for its score up to 30 minutes** since it was first seen, and then it goes out without one, so a failure of the AI never hides a job. An older one gets 30 minutes since the app finds that it needs an analysis: when you turn the analysis on, change the profile or restart, or when its posting is edited. So the stored ones do not go out all at once while they are being read.
- **A summary waits until none of its openings is waiting,** so it arrives in one piece.
- **Without the analysis nothing waits,** and the ones that already had a low score stay silent.
- **Each job arrives once.** A score that arrives or changes after its message sends nothing.

QA openings do not send alerts. They are stored, and `GET /openings?topic=qa` lists them.

Titles and places published all in capitals arrive in normal case. The stored ones do not change.

When two sources publish the same job, it arrives once. In a message of its own it has one button for each site:

```text
[ Ver el aviso en nexocorp.evaluar.com ]
[ Ver el aviso en trabajito.com.bo ]
```

In a summary it counts as one and has the line "🔗 También en trabajito.com.bo". If the second source publishes it after you got the message, nothing else arrives: both openings stay stored, and the second one is saved in the table `notification` as `repeated`. If the first one is already closed, the job was published again and you get a message.

It is the same job when the title, the company and the city match, whatever their case, accents and legal endings such as "S.A.". Two remote jobs count as the same city, and Warnes is not Santa Cruz de la Sierra. The other names of a company are in a short list, such as Farmacorp for NEXOCORP. In doubt both arrive, and two equal openings of one source are always two jobs.

What arrives about the sources, such as `bnb.evaluar.com`:

- **A warning** (🔌) when one goes down: its 3 attempts of a scheduled time failed, or it suddenly shows no openings although it had some. It says which source, since when and which of the two. The ones that go down together share one message.
- **A recovery** (✅) when a source you were warned about can be read again. A source that keeps showing no openings is believed the fourth time, about one day later: its stored openings are closed and the message says so.

A source that is turned off sends neither, and a read that you ask for only can send the recovery. [See and control the sources](#see-and-control-the-sources) explains both.

Each opening, warning and recovery arrives once. A source that recovers before its warning goes out sends nothing. Rarely a message can repeat, when Telegram gets a message and its answer is lost. The API looks for pending messages every minute, except while it reads the sources. Without network, or if Telegram fails, they wait and go out later. If nothing arrives, look at the log of the API: it says whether the alerts are off, or which of the two settings Telegram refuses.

## Describe the candidate

The analysis of phase 2 compares each opening with one candidate, who is described in three files of `config`. They are private and git ignores them. Start from the examples, which have an invented person:

```bash
for name in profile cv portfolio; do
  cp -n "config/$name.example.json" "config/$name.local.json"
done
```

| File                   | Content                                                                                         |
| ---------------------- | ----------------------------------------------------------------------------------------------- |
| `profile.local.json`   | Goal, confirmed skills, what is not confirmed, limits and languages. It wins over the other two |
| `cv.local.json`        | Jobs, studies and skills. Each `stack` and `value` is a list of names separated by commas       |
| `portfolio.local.json` | Projects, each with what is done (`stack`) and what is only planned (`planned`)                 |

- **What can be sent to the AI:** the fields of the examples, except `note`, `neverSend` and the `url` of a project. The AI knows each project by an id made from its name. Any other field is ignored.
- **What is not a skill:** a name in `notConfirmed` leaves the lists of skills of the three files, however it is written: `C#/.NET` also takes away `ASP.NET Core`, and `AWS (S3, SQS)` takes away `S3`. A related name stays if the profile lists it, as `Spring Boot` when only `Spring` is not confirmed. A name in `planned` works the same way in the `stack` of its project and in the skills of the CV, and there a related name also stays if a job or another project has it. The sentences are not changed.
- **No contact data:** an email, a phone number, a web address or a user name in a text that would be sent turns the analysis off. In doubt it is refused, so a company called `Tienda.com` needs another way to write it.
- **`neverSend`:** the app cannot recognize a name, so write in this list of `profile.local.json` the name of the candidate, his user names and anything else that must stay here. If one appears in a text that would be sent, as whole words and whatever its case and accents, the analysis is off. The list is optional and it is never sent.

The app reads the files when it starts and says in its log which version of the profile it has. The version changes only when something that can be sent changes. Without the three files everything else works, and the log says that the analysis is off. If only some are there, or one is wrong, only the analysis is off: the log names the file and the field, never its value. Restart the API after a change. [`GET /profile`](#see-the-profile) shows what it loaded.

In Docker the folder is mounted read-only, and the image never has the files.

### Refresh the CV and the projects

`cv.local.json` and `portfolio.local.json` are copies of what the portfolio of the candidate says, which is another repository. After a change there, look at what is different and then write it:

```bash
pnpm profile:refresh
pnpm profile:refresh --write
```

The first one writes nothing. Both print only the names of the fields, such as `experience[1].bullets`, never their texts. The portfolio is in `../my_portafolio`, from the root of this repository. For another folder: `pnpm profile:refresh ../another --write`.

| Copy                   | From the portfolio                                                                                             |
| ---------------------- | -------------------------------------------------------------------------------------------------------------- |
| `cv.local.json`        | `cv/data/es.json`: `lang`, `headline`, `experience`, `education`, `skills` and `languages`                     |
| `portfolio.local.json` | The Spanish texts of `src/data/cases.ts`, without the `**` that highlight them. `planned` is its `stackFuture` |

- **Nothing else is copied,** such as the name and the contact, or a field that the script does not know. What a copy has and the portfolio does not is removed, except its `note`. The `url` of a project is its page in the portfolio, with the `site` of `astro.config.mjs`.
- **`profile.local.json` never changes:** you write it by hand.
- **It checks before it writes,** with the rules of the API above. If the analysis would be off, it writes nothing, says which file and field, and ends with code 1, as with any other problem.
- **The previous version** stays in `config` as `cv.previous.local.json` or `portfolio.previous.local.json`, which git and the app ignore. Each write replaces it. To go back, copy it over the current one.
- **Then restart the API.** If something that is sent to the AI changed, every open opening is analyzed again, which has a small cost.

It runs the code of `cases.ts`, so use it only with a portfolio that you trust. It does not read the `.env` file: with another `PROFILE_DIR`, write it before the command, as in `PROFILE_DIR=/my/folder pnpm profile:refresh`.

### See the profile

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
| `minimumAlertScore` | The lowest [score](#how-an-opening-is-scored) that sends an alert                                                                                |

Without a profile, or when one of its files is wrong, `version`, `loadedAt` and `profile` are null, `caseUrls` is empty and the answer is still 200. The log says which of the two it is.

## Ask Gemini

The AI is Gemini, from Google. It is off without `GEMINI_API_KEY` in your `.env` file or without the profile of the candidate, and everything else works. The setting `GEMINI_MODEL` changes the model. When the API starts, its log says whether the analysis is on, with its model, or off and why.

**With both, it starts to spend at once:** within a minute it asks for every open opening that fits. In the first tests a request cost about 0.0033 USD.

```ini
GEMINI_API_KEY=the-key-of-your-project
GEMINI_MODEL=gemini-3.5-flash-lite
```

Create the key in [Google AI Studio](https://aistudio.google.com/apikey) and restart the API. The key is a secret: whoever has it spends your credits. Use a project with billing, because on the free tier Google can use what it gets to improve its products, and set a monthly limit there.

Each request has one opening:

- **Sent:** the profile of the candidate, as explained above, and the title, company, place, remote mark and description of the opening.
- **Not sent:** the `note`, `neverSend` and `url` of the private files, the address and dates of the opening, and any other opening.
- **Not kept as history:** each request asks Google not to store it (`store: false`), which it does by default. The terms of its paid tier say what else it can keep.

The text of an opening is written by strangers, so it goes apart, marked as data, and the model has no tools. Its answer must have the exact shape of a reading. Then the code can correct it with the profile: a requirement that asks only for technologies that are not confirmed, or only planned, is missing, and one that asks for them together with something else is met in part at most. When they are alternatives or examples, as in "Java o C#", what the AI says stays. What has no evidence is missing too.

How a job is done (remote, hybrid or on site) and whether it can be done from Bolivia need the words of the posting that say it: without them, or with words that are not in its title, place or description, it is not known. A reason or a warning that says where the candidate lives is not shown, because the profile does not have it. The key, the profile and the answer are never in an error.

### Which openings, and when

The API looks every minute for open development, data or AI openings in [an accepted place](#accepted-places) that have no analysis for the current profile and content. It reads them one at a time, the newest posting first, and never starts a request while it visits the sources.

- **Once each.** The same job in two sources is read once, and both openings have the analysis. If the second one arrives later, it takes the stored one.
- **Again when something changes.** A posting that is edited is read again. After a change in the profile and a restart, every open opening is. The old analysis stays, marked as outdated, until the new one arrives. If the change is undone, the stored one is used and nothing is asked.
- **Once more for the ones that do not say the place.** The analyses made before the AI said how and from where a job can be done are asked again, one request for each open job, and the log says how many. Until the new one arrives, or if the AI fails, the old one stays as it was, with its score. The closed ones are not asked.
- **The alerts wait for it,** up to 30 minutes. [What arrives](#get-the-alerts-on-telegram) explains it.

### Its limits

| What happens                                                    | What it does                                                                                                                                                                                                                                               |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gemini fails for a while or cannot be reached                   | Everything waits: 1 minute, 10 minutes and then 1 hour between requests, until one works. The next request takes the opening with fewest of these failures, and none is left out. An outage of 12 hours makes 14 requests, whatever the number of openings |
| The answer for an opening is wrong                              | Tries that opening again after 1 minute, 10 minutes and 1 hour. The rest go on. After 4 requests it rests: each one is forgotten after its day and the 3 next ones                                                                                         |
| Gemini blocks the content of an opening                         | Does not try that text again. If another source publishes the same job with another text, it reads that one                                                                                                                                                |
| The key, the model or the billing is wrong                      | Everything waits an hour, and then another opening is tried, in case only that one causes it. The log says it once. A restart tries at once                                                                                                                |
| 100 requests in one day, in Bolivian time                       | Everything waits until midnight. It is a barrier against a mistake of the app: the monthly limit of Google is the one of your account                                                                                                                      |
| The API stops, or the database fails, before an answer is saved | The request may be paid and its answer lost. It counts as one of the 4, and the opening is tried again                                                                                                                                                     |
| The stored reading of an open opening is damaged                | Asks for it again and replaces it                                                                                                                                                                                                                          |

The waits are worked out from the stored requests, so a restart does not change them. A new version of the profile or of the posting, or another model, starts the count of 4 again. When the API stops, it waits up to 15 seconds for the request being made.

### See what it spends

The table `analysis_attempt` has every request, good or bad: its opening, versions, model, result, tokens and time, and nothing of its content. The result is `read`, `temporary`, `invalid`, `refused`, `settings`, or `unfinished` when the answer was lost. The requests and tokens of each day, with the user and the database of your `.env` file:

```bash
docker compose exec db psql -U job_radar -d job_radar -c "
  SELECT (attempted_at AT TIME ZONE 'America/La_Paz')::date AS day, model,
         count(*) AS requests,
         count(*) FILTER (WHERE result <> 'read') AS failed,
         sum(input_tokens) AS input,
         sum(output_tokens) AS output,
         sum(thought_tokens) AS thought
  FROM analysis_attempt GROUP BY 1, 2 ORDER BY 1 DESC, 2"
```

Google charges by tokens: multiply them by the [prices](https://ai.google.dev/gemini-api/docs/pricing) of the model, where what it thought counts as output. A failed request can have no tokens here and still be charged, so the bill of Google is the exact number.

## How an opening is scored

The AI does not give the score. It reads what a job asks for and says what the candidate meets, meets in part or misses. The code turns that into a number from 0 to 100, so the same reading always gives the same score.

**Groups.** Each one is the average of its items: met counts 1, in part counts half and missing counts 0. A group that the job does not mention is left out, and the rest is scaled to 100.

| Group                 | Points | What counts                                                                                                      |
| --------------------- | ------ | ---------------------------------------------------------------------------------------------------------------- |
| Required technologies | 45     | Alternatives such as "Java o C#" are one item                                                                    |
| Years and level       | 25     | His years divided by the ones asked for. Without years, up to semi senior gives all and senior or lead gives 60% |
| Kind of role          | 15     | All for backend and full stack, half for frontend, nothing for the rest                                          |
| Desirable things      | 10     | Of any kind                                                                                                      |
| Conditions            | 5      | What is required and is not a technology, such as a degree or a language                                         |

**Brakes.** Some things matter more than the sum, so they set the highest score that a job can have. The lowest one wins:

| Brake                                                                                               | At most |
| --------------------------------------------------------------------------------------------------- | ------- |
| It cannot be done from Bolivia, or it asks to go to an office out of [his cities](#accepted-places) | 45      |
| The main technology of the job is missing                                                           | 45      |
| An internship that is not paid, or does not say it. A paid one has none                             | 45      |
| 2 or more years short, or senior or lead when no years are given                                    | 60      |
| The job names no technology, so there is nothing to compare                                         | 70      |

The AI says how and from where the job is done, and the code decides with the list of [accepted places](#accepted-places). In his cities the first brake never acts, and what the posting does not say is never a limit. When the place names no city, such as "Bolivia" or an empty one, an office is not a limit if the title or the description names one of his cities.

The main technologies are the required ones of the title and the languages and frameworks of the daily work. When the job asks for two together, such as "Python y JavaScript", missing one is enough for the brake. What the job accepts to be learned, or only prefers, is desirable and never sets it, even when the title names it. The AI marks them, and the code corrects it with the title.

**Levels.** 75 or more is `apply` ("Aplicá ya"), from 50 to 74 is `try` ("Podés intentar") and less than 50 is `low`, which is stored without an alert.

**An example.** The candidate has 3 years and a degree, and knows Java, Angular, PostgreSQL and Docker. A Senior full stack job requires Java, Angular, PostgreSQL, 5 years and a degree, and would like Docker and Kubernetes:

| Group                 | Points   | Why                       |
| --------------------- | -------- | ------------------------- |
| Required technologies | 45 of 45 | He has the three          |
| Years and level       | 15 of 25 | 3 of 5 years              |
| Kind of role          | 15 of 15 | Full stack                |
| Desirable things      | 5 of 10  | Docker yes, Kubernetes no |
| Conditions            | 5 of 5   | He has the degree         |

That is 85, but he is 2 years short, so the brake leaves it at **60**: `try`.

All the numbers are in `apps/api/src/analysis/domain/score-rules.ts`. Change them also in `apps/web/src/app/shared/domain/score-rules.ts`, which the help of the panel shows. Raise its `version` with every change: when the API starts, it computes the stored scores again from the stored readings, without the AI, and its log says how many changed.

## See the openings in the panel

The panel is in Spanish. It runs [in Docker](#run-everything-in-docker) at `http://127.0.0.1:8080`, or [in development](#run-it-for-development). To be greeted by name, set `DISPLAY_NAME` in your `.env` file and restart the API.

- **The cover** says how many jobs there are to apply to now, which ones with 50 points or more close today, when the radar last looked for jobs and when it will again. The logo goes back to it.
- **The desk** starts with one job to look at first: of the ones to decide with 50 points or more, one that closes within 3 days, or else the one with the best score. Next to it are the others with 50 points or more that close within 14 days, the soonest first, and a radar with every open analyzed job, nearer to the center with a better score.
- **The list** below has every job in groups: "Aplicá ya", "Podés intentar", "Sin analizar" and "Guardadas sin avisarte". In each group the highest score goes first, then the highest one without its brakes, and then the one that closes first. A job in two sites is one row. You can search in titles and companies and choose a place and a mark, and the address keeps the filters. The places are Santa Cruz and Cochabamba, each with [all its cities](#accepted-places), and Remoto: a job in Montero is in Santa Cruz, and also in Remoto only when it is remote.
- **The detail** explains a score: each group with what it means, how much of it you meet and its points, what the posting does not mention, the brake that limits it, with the words of the posting when it is for its place, what the job asks for against what the candidate has, the warnings, what to put first in the CV and the project to share. It links to the original posting in each site.
- **The help** says what a score means, in "Qué significa el puntaje" of the desk and "¿Cómo se calcula?" of the detail: the scale with its three zones and what happens in each, an example in steps, what each group weighs and the brakes with their reasons. From a job, its score is marked on the scale. Its numbers are a copy of [the rules of the API](#how-an-opening-is-scored), in `apps/web/src/app/shared/domain/score-rules.ts`, and a test fails when they are not the same.
- **The marks** say what you think of a job: "Me interesa", "Ya me postulé" or "Descartar", with an optional reason. Opening a detail marks a new one as seen. Each change can be undone for 8 seconds, also after marking another job, with up to 3 messages at once. It goes back alone if it could not be saved, and it is saved although you close the tab right after. A closed job stays with its mark, and is never among the ones to decide. They are [the marks of the API](#mark-an-opening).
- **"Fuentes"** has a card for each site. It says first how many of its open jobs fit you, with 50 points or more, or "Ninguna para vos por ahora". Then where that number comes from: how many it publishes, how many of those are of software in [your places](#accepted-places) and how many fit. The ones that fit open from the card, best score first. A job in two sites counts in both, one that you discarded does not count as one that fits, and one you applied to does. After a read that failed, what is not known is left out. The state has the last read, and the next one is there only when it is not the one at the top.
- **The order of the sites** is: with problems, then with jobs that fit you, the most first, then the rest, and last the ones that are off. It stays the same while you are in the page. You can turn one off, with an undo, or read it now: one at a time, and not within 15 minutes of its last read. While a site is being read, the page follows it and says its result. It uses [the endpoints of the sources](#see-and-control-the-sources).
- **"Perfil"** shows what the AI knows of you, read only: what you can do, what is not confirmed, what you look for, your projects, whether the analysis is on and from which score you get an alert. A technology has its logo, from [Simple Icons](https://simpleicons.org), or an icon of its kind when it has none there. Each project links to its page in the portfolio. It is [the profile that the API loaded](#see-the-profile), and without one it says how to add it.
- **The theme** follows the system until you switch it in the header.

It has no login, so it answers only on this computer and only to the names `localhost` and `127.0.0.1`. To use it from another place, [open it from your phone](#open-the-panel-from-your-phone) with a login of Cloudflare before it.

## Read the analyses

Two read-only endpoints answer in JSON, like the ones of the openings. They have the low scores too. They are empty until the AI reads the openings.

- `GET /analyses`: a page of analyzed jobs, best score first, as `items`, `total`, `limit` and `offset`. Each one has its score, level and reason, its brakes and a summary of its opening, with the same `acceptedCities` as in [the openings](#read-the-openings).
- `GET /analyses/:openingId`: the analysis of one opening, or 404. It adds the points of each group, the requirements with their evidence, the warnings, what to highlight in the CV and the best case of the portfolio with its address, or null if the current profile does not have it.

| Parameter | Default | Use                                                                          |
| --------- | ------- | ---------------------------------------------------------------------------- |
| `level`   | all     | `apply`, `try` or `low`. Several with commas                                 |
| `mark`    | all     | What you said of the job: [its marks](#mark-an-opening). Several with commas |
| `status`  | `open`  | Status of the opening: `open`, `closed` or `all`                             |
| `limit`   | `50`    | Jobs in the page, from 1 to 100                                              |
| `offset`  | `0`     | Jobs to skip before the page                                                 |

Both have these fields to compare and group the jobs:

| Field               | Content                                                                                                                                                                                                                                                                |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `brakes`            | The [brakes](#how-an-opening-is-scored) that lowered the score, as `{name, limit}`, the lowest first                                                                                                                                                                   |
| `scoreBeforeBrakes` | The score from 0 to 100 that it would have without them                                                                                                                                                                                                                |
| `workplace`         | How and from where it can be done, as `{mode, fromBolivia, evidence}`, or null in an analysis made before the AI said it. `mode` is `remote`, `hybrid`, `on-site` or `unknown`, `fromBolivia` is `yes`, `no` or `unknown`, and `evidence` has the words of the posting |
| `mark`              | What you said of the job, as `{status, reason, changedAt}`. See [its marks](#mark-an-opening)                                                                                                                                                                          |
| `sameJob`           | The other postings of the job, as `{openingId, sourceId, url}`. Empty when there is only one                                                                                                                                                                           |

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

## Read the openings

Two endpoints answer in JSON. There is no login, so keep the API on your computer. It only answers to [its own names](#which-hosts-it-answers-to).

- `GET /openings`: a page of openings without their description, newest posting first, as `items`, `total`, `limit` and `offset`.
- `GET /openings/:id`: one opening with its description, or 404.

Each opening has in `sameJob` the other postings of the same job, as `{openingId, sourceId, url}`, or an empty list. They have its same status: an open one never has closed ones, nor the opposite. The list still has every posting, and its `total` counts all of them. Its `mark` is [what you said of it](#mark-an-opening).

Its `acceptedCities` are the main cities that its place belongs to, by the list of [accepted places](#accepted-places): `["Santa Cruz"]` for Montero, `["Cochabamba"]` for Quillacollo, both for "Santa Cruz / Cochabamba", and an empty list for La Paz or LATAM. The filter `city` does not use it: it looks for the published words.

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

| Status       | Use                                                                          |
| ------------ | ---------------------------------------------------------------------------- |
| `new`        | Nobody touched it. Its `reason` and `changedAt` are null                     |
| `seen`       | You read it                                                                  |
| `interested` | You want to apply                                                            |
| `discarded`  | It is not for you. Only this one accepts a `reason`, of up to 500 characters |
| `applied`    | You sent your application                                                    |

- **To undo,** send the previous `status` and `reason`. With `new` it is as if you never marked it.
- **It is yours, not of the site.** It stays when the posting changes, closes or opens again. It does not change the score, the analysis nor the alerts, and it is not the `status` of the opening, which says whether it is open.
- **It is of the job.** The postings in `sameJob` always have the same mark: marking one, or undoing it, does it in all. One that arrives later has it too, and keeps it if the first one closes. When two jobs with different marks become one, the most recent change wins.
- **Open and closed postings are not the same job,** as in the rest of the API, so each side keeps its mark and changes alone. If the closed one opens again, the most recent change is the one of both. When both are closed they are one job again, and an older mark does not come back. A job published again after it closed starts as `new`.

A wrong body answers 400, an unknown opening 404, and neither changes anything.

The jobs that you have not decided yet:

```bash
curl 'http://127.0.0.1:3000/analyses?mark=new,seen'
```

### The header `X-Job-Radar`

Every request that changes something needs the header `X-Job-Radar: panel`, or it answers 403 and does nothing. Only `GET`, `HEAD` and `OPTIONS` go without it.

There is no login, so without it any page open in your browser could send a `PUT` or a `POST` to the API. A browser lets another site send a header like this one only if the API allows it with CORS, which is off. It is not a password: a program on your computer can send it.

### Which hosts it answers to

Every request, also a `GET`, needs one of these names in its `Host` header, with any port. Any other one, or none, gets 403 before anything is read:

| Host                              | Who uses it                                                        |
| --------------------------------- | ------------------------------------------------------------------ |
| `localhost`, `127.0.0.1`, `[::1]` | You, from this computer                                            |
| `api`                             | The other containers of Docker Compose, where it is the API's name |

A page can point the name of its own site to your computer, which is called DNS rebinding. Your browser then believes that the API is part of that site, so CORS and the header above do not stop it, and it could read everything. But the request still has the name of that site, and it is refused.

So the API does not answer to the address of your computer in your network, such as `192.168.0.10`, even if you change `HOST`.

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

| Field          | Content                                                                                                                                                                                                |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `url`          | The page of its jobs for people. Only when it is not `https://<name>`                                                                                                                                  |
| `lastRun`      | The last read, also one by hand, or null. `ok`, `failed`, or `empty` when it suddenly showed no openings, which closes none. The reason of a failure is only in the log                                |
| `failingSince` | Since when it is down, as in [the warnings](#get-the-alerts-on-telegram): the 3 attempts of a scheduled time failed, or a scheduled read was `empty`, and no good read came later. Null when it is not |
| `isRunning`    | Whether it is being read now                                                                                                                                                                           |
| `nextRunAt`    | Its next visit: the next scheduled time, or now when it is due, which happens within 5 minutes or after the current read. Null when it is off or when the collection is. A read by hand is not in it   |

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

## Settings

Docker Compose and the API read the same `.env` file.

| Variable             | Default                 | Use                                                                                                                                                                 |
| -------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POSTGRES_USER`      | none, required          | Database user                                                                                                                                                       |
| `POSTGRES_PASSWORD`  | none, required          | Database password. Keep the single quotes if it has symbols                                                                                                         |
| `POSTGRES_DB`        | none, required          | Database name                                                                                                                                                       |
| `POSTGRES_HOST`      | `127.0.0.1`             | Database address for `pnpm dev`                                                                                                                                     |
| `POSTGRES_PORT`      | `5433`                  | Database port on your computer                                                                                                                                      |
| `HOST`               | `127.0.0.1`             | Interface the API listens on. Keep it local: there is no login, and it only answers to [its own names](#which-hosts-it-answers-to)                                  |
| `PORT`               | `3000`                  | API port                                                                                                                                                            |
| `WEB_PORT`           | `8080`                  | Port of the panel in Docker                                                                                                                                         |
| `PROFILE_DIR`        | `config` in the root    | Folder with the files of the candidate for `pnpm dev`, as an absolute path                                                                                          |
| `DISPLAY_NAME`       | none                    | How the panel calls you, up to 40 characters. It is never sent to the AI                                                                                            |
| `GEMINI_API_KEY`     | none                    | Secret key of Gemini. Without it the AI is off                                                                                                                      |
| `GEMINI_MODEL`       | `gemini-3.5-flash-lite` | Model of Gemini that reads the openings                                                                                                                             |
| `COLLECTION_ENABLED` | `true`                  | `false` turns off the collection, on start, later and by hand. Other values stop the app                                                                            |
| `TELEGRAM_BOT_TOKEN` | none                    | Secret token of the bot that sends the alerts. Without this one and the next, the alerts are off                                                                    |
| `TELEGRAM_CHAT_ID`   | none                    | Chat that gets the alerts. Setting only one of the two stops the app                                                                                                |
| `PUBLIC_HOST`        | none                    | One more name that the panel in Docker answers to, such as `radar.example.com`. Only for [the tunnel](#open-the-panel-from-your-phone). A wrong one stops the panel |
| `TUNNEL_TOKEN`       | none                    | Secret token of the tunnel of Cloudflare. Only `docker compose --profile tunnel` uses it                                                                            |

PostgreSQL reads the user, password and name only when it creates the database. To change them later, recreate it with `docker compose down -v`, which deletes its data, and then `pnpm db:up`.

## Run everything in Docker

```bash
docker compose up -d --build
```

Stop `pnpm dev` first: both use port 3000. The panel is at `http://127.0.0.1:8080`. If that port is taken, set another one in `WEB_PORT`.

## Open the panel from your phone

This is optional. The panel gets a public address, such as `https://radar.example.com`, and only you can enter. You need a domain in Cloudflare.

- **Cloudflare Access** is the login. It asks for your email and a code before anything reaches your computer.
- **A tunnel** joins Cloudflare and the panel. The program `cloudflared` runs in Docker and calls out to Cloudflare, so no port of your computer or router is opened. It reaches the panel, and not the API nor the database.

The panel itself has no login, so **the order matters**: the lock goes before the door.

1. **The login.** In Cloudflare Zero Trust, create an Access application of the self-hosted type for `radar.example.com`, the whole site without a path. Give it one policy, which allows only your email, and leave the one-time PIN as the way to log in.
2. **The tunnel.** Create one in Cloudflare and copy its token. The token is a secret: whoever has it can connect in the name of your tunnel. Add it to your `.env` file, still without `PUBLIC_HOST`, and start it:

   ```ini
   TUNNEL_TOKEN=the-token-of-your-tunnel
   ```

   ```bash
   docker compose --profile tunnel up -d --build
   ```

3. **The route.** Add a published application to the tunnel, with the name `radar.example.com` and the service `http://web:8080`. In its settings, turn on **Protect with Access** and choose the application of step 1. Then `cloudflared` checks the signature of each request, and a mistake in Access closes the panel instead of opening it. Leave the setting of the HTTP Host header empty: with `localhost` there, the panel would take every visit as one from this computer, and its own lock would not work.
4. **The name.** Until now the panel refuses the public name. When the three steps above are done, add it and run the same command again:

   ```ini
   PUBLIC_HOST=radar.example.com
   ```

`PUBLIC_HOST` is only the name, without `https://`, a port or symbols. With a wrong one the panel does not start, not even on this computer, and Docker tries again and again until you correct it. The command does not fail, but `docker compose logs web` says why. Without `TUNNEL_TOKEN` the panel starts on this computer but not the tunnel, the command ends with an error that names `tunnel-token-required`, and `docker compose logs tunnel-token-required` says what to do. Without `--profile tunnel` nothing of this runs.

**Check that it is closed** before you use it:

- A private window at `https://radar.example.com` must show the login of Cloudflare, never the panel.
- `https://radar.example.com/api/profile` must show the same login.
- With an email that is not yours, no code arrives. The page does not say that the email is not allowed.

If the panel opens without a login, turn it off at once and look at step 1. For the public name, the panel also answers 403 to a request without the header that Access adds. It is only a second lock, because anyone can invent that header: the real ones are Access and "Protect with Access".

**When the session ends,** the page that is open cannot read or save anything. It says "Fijate que la API esté corriendo" although the API is fine, "Reintentar" does not help, and a mark goes back with "No se pudo guardar". Reload the page and log in again. The duration of the session is a setting of the Access application.

**To turn it off:**

```bash
docker compose --profile tunnel stop cloudflared
```

The panel stays on your computer as always. To remove it, delete the route and the tunnel in Cloudflare, take the two settings out of your `.env` file, stop `cloudflared` with the command above and run `docker compose up -d`. If the token leaks, change it in Cloudflare. Use `--profile tunnel` also with `docker compose down`, so it stops the tunnel too.

## Commands

| Command                                      | What it does                                                                                                                                       |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check`                                 | Format check, lint, build and unit tests                                                                                                           |
| `pnpm test`                                  | Unit tests, no database needed                                                                                                                     |
| `pnpm test:e2e`                              | Tests that need the database running                                                                                                               |
| `pnpm test:nginx`                            | Tests of the names that the panel answers to and of the tunnel without its token, with the real images. It needs Docker and the ports 4390 to 4394 |
| `pnpm profile:refresh`                       | Compares the CV and the projects with [the portfolio](#refresh-the-cv-and-the-projects)                                                            |
| `pnpm --filter @job-radar/api migration:run` | Applies pending migrations, after a build                                                                                                          |

The API also applies pending migrations when it starts.

`pnpm test:e2e` never writes to your data. Each run drops and creates a second database on the same server, named like yours plus `_test`, such as `job_radar_test`. It never visits the sources, writes to Telegram nor asks Gemini either.

`pnpm check` and the CI do not run `pnpm test:nginx`: run it after a change in `compose.yml`, `apps/web/nginx.conf` or `apps/web/Dockerfile`.

## License

[MIT](LICENSE)
