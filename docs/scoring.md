# Analysis and score

The AI reads each posting and gives its evidence. Fixed rules, which have tests, turn that reading into a score from 0 to 100. This page has both parts, with the limits and the cost of the AI.

## Ask Gemini

The AI is Gemini, from Google. It is off without `GEMINI_API_KEY` in your `.env` file or without the profile of the candidate, and everything else works. The setting `GEMINI_MODEL` changes the model. When the API starts, its log says whether the analysis is on, with its model, or off and why.

**With both, it starts to spend at once:** within a minute it asks for every open opening that fits. In the first tests a request cost about 0.0033 USD, with 5,500 tokens in and 750 out. It grows with the profile and the posting.

```ini
GEMINI_API_KEY=the-key-of-your-project
GEMINI_MODEL=gemini-3.5-flash-lite
```

Create the key in [Google AI Studio](https://aistudio.google.com/apikey) and restart the API. The key is a secret: whoever has it spends your credits. Use a project with billing, because on the free tier Google can use what it gets to improve its products, and set a monthly limit there.

Each request has one opening:

- **Sent:** the profile of the candidate, [without its private fields](profile.md#describe-the-candidate), and the title, company, place, remote mark and description of the opening.
- **Not sent:** the `note`, `neverSend` and `url` of the private files, the address and dates of the opening, and any other opening.
- **Not kept as history:** each request asks Google not to store it (`store: false`), which it does by default. The terms of its paid tier say what else it can keep.

The text of an opening is written by strangers, so it goes apart, marked as data, and the model has no tools. Its answer must have the exact shape of a reading. Then the code can correct it with the profile: a requirement that asks only for technologies that are not confirmed, or only planned, is missing, and one that asks for them together with something else is met in part at most. When they are alternatives or examples, as in "Java o C#", what the AI says stays. What has no evidence is missing too.

How a job is done (remote, hybrid or on site) and whether it can be done from Bolivia need the words of the posting that say it: without them, or with words that are not in its title, place or description, it is not known. A reason or a warning that says where the candidate lives is not shown, because the profile does not have it. The key, the profile and the answer are never in an error.

### Which openings, and when

The API looks every minute for open development, data or AI openings that [are accepted](sources.md#accepted-places), by their place, language and [specialty](sources.md#specialty), and that have no analysis for the current profile and content. It reads them one at a time, the newest posting first, and never starts a request while it visits the sources.

- **Once each.** The same job in two sources is read once, and both openings have the analysis. If the second one arrives later, it takes the stored one.
- **Again when something changes.** A posting that is edited is read again. After a change in the profile and a restart, every open opening is. With more of them than [the requests of a day](#its-limits), it takes several days, so it is better to join the changes. The old analysis stays, marked as outdated, until the new one arrives. If the change is undone, the stored one is used and nothing is asked.
- **Once more for the ones that do not say the place.** The analyses made before the AI said how and from where a job can be done are asked again, one request for each open job, and the log says how many. Until the new one arrives, or if the AI fails, the old one stays as it was, with its score. The closed ones are not asked.
- **The alerts wait for it,** up to 30 minutes. [What arrives](alerts.md#get-the-alerts-on-telegram) explains it.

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

### Groups

Each one is the average of its items: met counts 1, in part counts half and missing counts 0. A group that the job does not mention is left out, and the rest is scaled to 100.

| Group                 | Points | What counts                                                                                                      |
| --------------------- | ------ | ---------------------------------------------------------------------------------------------------------------- |
| Required technologies | 45     | Alternatives such as "Java o C#" are one item                                                                    |
| Years and level       | 25     | His years divided by the ones asked for. Without years, up to semi senior gives all and senior or lead gives 60% |
| Kind of role          | 15     | All for backend and full stack, half for frontend, nothing for the rest                                          |
| Desirable things      | 10     | Of any kind                                                                                                      |
| Conditions            | 5      | What is required and is not a technology, such as a degree or a language                                         |

### Brakes

Some things matter more than the sum, so they set the highest score that a job can have. The lowest one wins:

| Brake                                                                                                         | At most |
| ------------------------------------------------------------------------------------------------------------- | ------- |
| It cannot be done from Bolivia, or it asks to go to an office out of [his cities](sources.md#accepted-places) | 45      |
| The main technology of the job is missing                                                                     | 45      |
| An internship that is not paid, or does not say it. A paid one has none                                       | 45      |
| 2 or more years short, or senior or lead when no years are given                                              | 60      |
| The job names no technology, so there is nothing to compare                                                   | 70      |

The AI says how and from where the job is done, and the code decides with the list of [accepted places](sources.md#accepted-places). When [the source says as data](sources.md#accepted-places) that the job accepts Bolivia, that goes before a "no" of the AI, but an office in another city still sets the brake. In his cities the first brake never acts, and what the posting does not say is never a limit. When the place names no city, such as "Bolivia" or an empty one, an office is not a limit if the title or the description names one of his cities.

The main technologies are the required ones of the title and the languages and frameworks of the daily work. When the job asks for two together, such as "Python y JavaScript", missing one is enough for the brake. What the job accepts to be learned, or only prefers, is desirable and never sets it, even when the title names it. The AI marks them, and the code corrects it with the title.

### Levels

75 or more is `apply` ("Aplicá ya"), from 50 to 74 is `try` ("Podés intentar") and less than 50 is `low`, which is stored without an alert. The panel shows a job from the minimum of `try`, which is `MINIMUM_SHOWN` in its file of rules ([what is not shown](panel.md#see-the-openings-in-the-panel)).

### An example

The candidate has 3 years and a degree, and knows Java, Angular, PostgreSQL and Docker. A Senior full stack job requires Java, Angular, PostgreSQL, 5 years and a degree, and would like Docker and Kubernetes:

| Group                 | Points   | Why                       |
| --------------------- | -------- | ------------------------- |
| Required technologies | 45 of 45 | He has the three          |
| Years and level       | 15 of 25 | 3 of 5 years              |
| Kind of role          | 15 of 15 | Full stack                |
| Desirable things      | 5 of 10  | Docker yes, Kubernetes no |
| Conditions            | 5 of 5   | He has the degree         |

That is 85, but he is 2 years short, so the brake leaves it at **60**: `try`.

### Change the numbers

All the numbers are in `apps/api/src/analysis/domain/score-rules.ts`. Change them also in `apps/web/src/app/shared/domain/score-rules.ts`, which the help of the panel shows. Raise its `version` with every change: when the API starts, it computes the stored scores again from the stored readings, without the AI, and its log says how many changed.
