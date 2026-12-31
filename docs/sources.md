# Sources

job-radar reads 32 sources: 18 company sites of evaluar.com, 8 software companies of Bolivia, 3 of other countries, Get on Board, Himalayas and Trabajito. This page has the rules that it follows to read them, when it does it, how it reads each one and which jobs it accepts, by their place, language, specialty and topic.

## Collection rules

- Public pages only: no login, and no bypassing of blocks or captchas.
- Respect each site's robots.txt, with few visits and one request at a time per site.
- Do not store recruiter names or emails.
- Always link to the original posting.

## When it reads them

The API visits the sources at 07:00, 11:00, 15:00 and 19:00, Bolivian time, one after another. It looks for sources that missed the latest of those times when it starts and every 5 minutes, so a computer that was off or asleep catches up soon after it wakes up. A source that fails is tried again at the next checks, up to 3 times for each scheduled time. Stopping it waits for the source being read and skips the rest. A long read of job pages ends at once instead, without counting as a failure, and starts again with the API. You can also [read one now, or turn it off](api.md#see-and-control-the-sources).

## How it reads each one

### evaluar.com

Each company publishes on its own site, which is one source, such as `nexocorp.evaluar.com`. There are eighteen: `bancoganadero`, `bancoeconomico`, `nexocorp`, `bancounion`, `bnb`, `embol`, `grupokantutani`, `bcpbolivia`, `ypfbrefinacion`, `bagobolivia`, `proesa`, `postulate` (Banco Mercantil Santa Cruz), `bancosol`, `bancobisa`, `bancofie`, `tiendas3b`, `sofia` and `unifranz`. To add one, write its name in `evaluar-companies.ts`. One request gives all the openings of a company.

### Software companies

Eight companies that build or sell software, or that hire who builds it, each one a source:

| Source                    | Id                                      | How it is read                                                                                                                                                                                               |
| ------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `assuresoft.com`          | `assuresoft`                            | Its page of open positions, and the page of each software job in an accepted place. The site gives no real posting date, so it is not known                                                                  |
| `jalasoft.workable.com`   | `workable:jalasoft`                     | The public list of Workable, in one request. To add another company of Workable, write it in `workable-companies.ts`                                                                                         |
| `tugerente.freshteam.com` | `freshteam:tugerente`                   | Its list in Freshteam, and the page of each software job. To add another company of Freshteam, write it in `freshteam-companies.ts`                                                                          |
| `datec.com.bo`            | `datec`                                 | The WordPress API of its site, and the page of each software job, the only one that says the place. Its page `/vacantes/` is not read: it did not change since April 2025 and has no dates, places nor links |
| `contably.co`             | `contably`                              | Its careers page, and the page of each software job in an accepted place. Some jobs have no page: all that they say is in the list                                                                           |
| `DuckWorks`               | `greenhouse:duckworksmillworksolutions` | The public list of Greenhouse, in one request. To add another company of Greenhouse, write it in `greenhouse-companies.ts`                                                                                   |
| `salamancasolutions.com`  | `salamanca`                             | One page with all its jobs and their texts. It says how many there are, and another number is an error                                                                                                       |
| `indatta.com`             | `indatta`                               | Its page of jobs, without its tenders, and the page of each software job in every read: the list keeps jobs that expired, and only their page says it                                                        |

Except in Indatta, a page is visited once. It is visited again only when the list shows another title or place, or another date of change in Datec, so a change in the text of a job of AssureSoft, Freshteam or Contably is not seen. The jobs that are not of software are stored without a visit: without their text and their posting date in AssureSoft, Freshteam, Contably and Indatta, and without their place in Datec. Salamanca Solutions gives no dates, and a job of Greenhouse has one only when the list says when it was first published, because the date of its last change is not that one. [Without a posting date](api.md#read-the-openings), the API says that it is not known.

In these sites, except Indatta, the list has just said that a job is open, so a page that does not exist is an error like any other. One that cannot be read among good ones is left out, and the log says it. When none can be read, not even one that was read before, the read fails: the site may have changed.

### Software companies of other countries

Two companies with jobs in several countries, each one a source without a country. Each job has its own, and has to be [in Spanish](#language) unless it is of Bolivia:

| Source                           | Id                           | How it is read                                                                                                          |
| -------------------------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `Encora`                         | `greenhouse:encora10`        | The public list of Greenhouse, in one request, as DuckWorks. Its jobs say "Coforge", the new name of the company        |
| `joinready.recruitee.com`        | `recruitee:joinready`        | The public list of Recruitee, in one request. To add another company of Recruitee, write it in `recruitee-companies.ts` |
| `easyapplyrekluti.recruitee.com` | `recruitee:easyapplyrekluti` | The same, for Rekluti, which hires for other companies                                                                  |

**Encora** says the place of a job only as a text, which gives its country: "Peru", or "Kuala Lumpur" by the list of cities in `greenhouse-companies.ts`. A place without a known country has the one of the company, the United States. A place that is only a country says neither whether the job is remote nor its city, so its text decides, such as "Mode: Remote":

- "Bolivia" is accepted when the text says that it is remote, in any language.
- "Peru" or "Colombia" is not, also when it is remote, because [its place says another country](#accepted-places). Encora publishes the same job once for each country, and the one of Bolivia is the one that counts.
- "Latin America" is accepted in Spanish.

**Join Ready** says as data whether a job is remote, hybrid or on site, and its places:

- **The places of a remote job do not say who it accepts.** Many name Chile and Peru, and their text says "100% remoto LATAM". So the job passes in doubt, and the AI reads the places together with the text. Only when Bolivia is one of them, it is known that it accepts it. Its country is the first one that the site gives. A place without the code of its country has it by its name, and one that is not known counts as another country.
- **A title can still leave it out,** as "QA Automation Engineer (México)", by [the rule of the places](#accepted-places).
- **A hybrid or on site job is only for the countries of its places.** One in Bolivia follows the rule of the cities.
- **The address where the candidates write,** which comes in each job, is never read.

**Rekluti** is read as Join Ready, with one difference: it names every country that can take a remote job, up to 13 of them. So one without Bolivia is stored as not accepted.

### Get on Board

`getonbrd.com` has jobs of many companies, most of them of Chile, and many remote ones for several countries. It is read with its public API, which needs no key:

- **What is read:** the categories `programming`, `mobile-developer`, `data-science-analytics`, `sysadmin-devops-qa` and `machine-learning-ai`, with 100 jobs in each page. It takes 6 requests, 2 seconds apart, and no page of a job is visited. The parameter `expand` brings the names of the company, countries, regions, level and tags in the same answer.
- **A page that is missing, short or odd is an error,** and so is a job that repeats between two pages of a category, because then another one may be missing. Nothing is closed.
- **Who a remote job accepts is data.** `fully_remote` is for all the world. In `remote_local` the regions and the countries add up: South America is all LATAM here, and another region is its countries. When one of them is not known and none of the others has Bolivia, or when there is none, it is not said, and the job passes in doubt.
- **Hybrid and on site jobs are stored too,** with the countries of their offices, so they are not accepted. They come in the same requests. One in Bolivia follows the rule of the cities.
- **Only jobs in Spanish are accepted,** by [the rule of the language](#language). The field `lang` of the site does not say in which language a job is written: many marked `en` are in Spanish. It is used only when the text is too short to tell.
- **Its category helps to know the topic,** by [the rule of the topic](#topic): `data-science-analytics` and `machine-learning-ai` are of data, and the others of development.
- **The AI reads** the requirements, functions, desirable things and benefits, and before them the level, working day, mode, accepted countries, salary in USD for each month and tags.

Its terms, in the part of the public API (7.1, version 1.4 of December 2026), allow it with some conditions, and this is how they are met:

| Condition                                                      | How                                                                               |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Link to the job, naming the site                               | "Ver el aviso en getonbrd.com" in Telegram, and the name of the site in the panel |
| At most 20 requests every 5 seconds                            | One every 2 seconds                                                               |
| Refresh every 24 hours, and remove what is no longer published | 4 reads a day, and each one closes the jobs that are not there any more           |
| An analysis made with AI is labelled as our own                | The score is of job-radar, apart from the text of the job                         |
| No training of models with its data                            | It is only read, one job in each request                                          |

### Himalayas

`himalayas.app` has remote jobs of companies of all the world. It is read with [its public API](https://himalayas.app/api), which needs no key:

- **What is read:** the search with `country=BO`, `languages=es` and `ai_training=hide`, which are the jobs that accept Bolivia and are in Spanish or ask for it. It gives 20 jobs in each page. In December 2026 it takes 30 requests, 2 seconds apart, for 567 jobs, about a minute. No page of a job is visited.
- **It reads until a page has no jobs,** as its documentation says, because a page in the middle can be short and the total is an estimate. A job that comes twice counts once. The order is by name, because the one of the site is by activity and a job could move while it is read.
- **A page that fails or is odd is an error,** and nothing is closed. So is an end with fewer than three quarters of the total, also in the first page, and a list with more than 60 pages.
- **Who a job accepts is data.** `locationRestrictions` has the names of the countries, and an empty one is all the world. With Bolivia and more than 12 countries, it is all LATAM here. Most of them name the 14 of South America or 45 of America.
- **The country of the company is not known,** and it is never taken as Bolivia. A job for all LATAM or the world has `ZZ` as [its country](api.md#read-the-openings), and the panel says "Remoto LATAM". One for a few countries has the first of them that is not Bolivia, and one only for Bolivia is of Bolivia.
- **Only jobs in Spanish are accepted,** by [the rule of the language](#language). More than half of the list is in English and asks for Spanish.
- **The companies that are read directly are left out:** Rekluti, Join Ready, Jalasoft, AssureSoft and Encora. There they have other names, so the same job would come twice. The list is in `himalayas-companies.ts`, by `companySlug`.
- **It has no posting date.** `pubDate` is the last update, so it is not used, and the panel says "No dice cuándo se publicó". `expiryDate` is the last day in the list, and not the one to apply: it is not shown, and a job is closed when it passes.
- **Its categories are not used** for [the topic](#topic).
- **The AI reads** the text of the job, and before it the level, type of contract, salary and accepted countries.

Its terms, in the part of the users of the API (113), allow it with some conditions, and this is how they are met:

| Condition                                              | How                                                                                  |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| Apply with the `applicationLink` of the API, unchanged | It is the link of the job in the panel and in Telegram, as it comes                  |
| Say that the source is Himalayas, with a visible link  | "Ver en himalayas.app" in the panel, and "Ver el aviso en himalayas.app" in Telegram |
| Show the jobs only in sites and apps of your own       | Only in this panel, which answers on this computer, and in your own Telegram         |
| Remove the jobs that expire                            | 4 reads a day, and each one closes what is not listed any more or expired            |
| Stay in the limits of requests                         | One every 2 seconds, and nothing else                                                |

### Trabajito

`trabajito.com.bo` has the jobs of many companies, and it is read last. It lists its jobs in a sitemap, only with an address and the date of their last change. To keep the visits few, a job page is downloaded only when the words of its address may be a software job in [an accepted place](#accepted-places), and it is new or changed. The table `discarded_title` keeps the addresses in those places that were left out by their words, and since when, to measure what this misses.

## Accepted places

| Place                                                                                                           | On site | Hybrid | Remote |
| --------------------------------------------------------------------------------------------------------------- | ------- | ------ | ------ |
| Santa Cruz de la Sierra and the cities of its department, such as Montero, Warnes, La Guardia, Cotoca or Camiri | Yes     | Yes    | Yes    |
| Cochabamba, Quillacollo, Sacaba, Tiquipaya, Colcapirhua and Vinto                                               | Yes     | Yes    | Yes    |
| La Paz, El Alto and any other place, or one that is not said                                                    | No      | No     | Yes    |

- **It is remote** when the site marks it, when its place or title say it, or when its text has a phrase such as "trabajo remoto", "teletrabajo" or "home office". "Mode: Remote" says it too, and the "remote mode" of a machine does not. "Remoto / Híbrido" is remote too, and "híbrido" alone is not.
- **A remote job of another country is left out** only when its place or title say so by themselves, as "Remote - Mexico" or "Bogotá, Colombia", and do not name Bolivia, LATAM, South America or the world too.
- **What a source says as data goes first.** Some sites have the countries that a remote job accepts, or that it accepts all LATAM or the world. If Bolivia is not among them, the job is stored as not accepted, so it is never analyzed nor alerted, whatever its words say. If it is, a remote job passes without looking at its place. When the site does not say it, as in most of the sources, the other rules of this list decide.
- **The text of a posting never takes a job away.** In doubt it passes, also when it says "must reside in Colombia" or "3 días en la oficina". Then the AI reads it, and [the score](scoring.md#how-an-opening-is-scored) of a job that cannot be done from here stays low: it is kept with its reason, without an alert.
- **A place that names another country is not his city:** "Santa Cruz, Chile" and "La Paz, Honduras" are of that country. "La Paz / Santiago, Chile" names two places, and the first one is in Bolivia. A slash, a semicolon, "o" and "y" separate two places. A comma, a dash or a bracket do not.
- **A street is not a city:** "Av. Warnes, La Paz" is La Paz. "Zona Santa Cruz" and "C/ España, Cochabamba" are his cities.

### Language

A job of a source of other countries, which are Get on Board, Himalayas, Encora, Join Ready and Rekluti, has to be written in Spanish. One in another language is stored as not accepted, like one of another place. The rule is in `apps/api/src/openings/domain/opening-language.ts`:

- **The text decides,** by its most common words, such as "el" or "the", compared with English and Portuguese. The names of technologies do not count. With as many of both, it passes.
- **What the source says is used only when the text is too short to tell.** If it does not say it either, the job passes.
- **A job of Bolivia passes in any language:** one that is only for Bolivia, or in one of [his cities](#accepted-places). One for several countries, or for all LATAM, has to be in Spanish.

The other sources accept any language.

### Specialty

A job whose title says a specialty that the candidate does not have, such as "Data Scientist", "Desarrollador Flutter" or "Salesforce", is stored as not accepted, so the AI never reads it and its requests are left for the others. The rule is in `apps/api/src/openings/domain/opening-specialty.ts`:

- **Only the title says it.** A text names many technologies that the job does not need.
- **One word of his is enough to pass,** such as "Java", "React", "full stack", "backend" or "software": "Desarrollador Java con Oracle" passes.
- **DevOps and cloud pass,** because some fit him. In doubt, a job passes.

It was measured with 125 jobs that the AI had read: it leaves out 40, and none of them had more than 45 points.

## Topic

Each opening is of development, QA, data (with AI) or another thing, and only the ones of development and data are analyzed and alerted. The rule is in `apps/api/src/openings/domain/opening-topic.ts`:

- **The words of the title decide,** and the ones of the text only when the title can be of two things, such as "Analista de Sistemas".
- **A title that sells is another thing,** such as "SDR con experiencia en ventas, Desarrollo de Software", unless it also names a role that builds, such as "Desarrollador" or "Ingeniero".
- **When they find no software, the category of the site does,** if the site has it as data. Today only Get on Board does: a "Cloud Engineer" in its category of programming is of development. In Encora and Join Ready the departments are teams and customers, and "engineering" also has jobs of banks, so they are not used. Neither are the ones of Himalayas: "Developer" also has consultants of SAP and an engineer of roads, and "Data Science" has research assistants.
- **Not when the title clearly names another job:** sales, support, recruiting, networks, or a quality that is not the one of software.

## Where the rules are

All of them are in `apps/api/src/openings/domain`:

| Rule      | File                                                   |
| --------- | ------------------------------------------------------ |
| Places    | `opening-place.ts`, with the names in `place-names.ts` |
| Language  | `opening-language.ts`                                  |
| Specialty | `opening-specialty.ts`                                 |
| Topic     | `opening-topic.ts`                                     |

They are worked out again for each opening in every read of its source, so a change in a rule reaches the stored ones at the next read.
