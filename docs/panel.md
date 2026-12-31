# The panel

The panel is a web page to review the openings, see why each one has its score and mark what you think of it. The images have invented data.

![The list of openings of the panel: a greeting to Ana, the job to look at first with 94 points, a radar, the ones that close soon, the search box with its question "¿Dónde?" and the list in groups, with a remote job of Chile](images/panel-desk.png)

## See the openings in the panel

The panel is in Spanish. It runs [in Docker](configuration.md#run-everything-in-docker) at `http://127.0.0.1:8080`, or [in development](development.md#run-it-for-development). To be greeted by name, set `DISPLAY_NAME` in your `.env` file and restart the API.

- **The cover** says how many jobs there are to apply to now, which ones with 50 points or more close today, when the radar last looked for jobs and when it will again. When some of the ones to apply to are of other countries, it also says how many are "en Bolivia" and how many are "remotas de otros países", with a link to each part of the list, and so does the greeting of the desk when there are of both. The logo goes back to it.
- **The desk** starts with one job to look at first: of the ones to decide with 50 points or more, one that closes within 3 days, or else the one with the best score. Next to it are up to 4 of the others with 50 points or more that close within 14 days, the soonest first, and a radar with every open analyzed job, nearer to the center with a better score.
- **The list** below has every job in groups: "Aplicá ya", "Podés intentar", "Sin analizar" and "Guardadas sin avisarte", which has only the ones that you marked with fewer than 50 points. In each group the highest score goes first, then the highest one without its brakes, and then the one that closes first. A job in two sites is one row, with [how long ago it was published](#which-ones-are-recent) and its mark, which is "Sin ver" until you open it. You can search in titles and companies, choose [where](#choose-where) and a mark, and the address keeps the filters. An empty list says why it is empty, and has a button for the nearest search that does have jobs. What limits a score, such as "Te falta la tecnología principal", is there with a warning icon, whatever the score is.
- **The detail** has the exact posting date and, for a job of another country, [whether they accept somebody in Bolivia](#whether-they-accept-somebody-in-bolivia). Then "Análisis de Job Radar" says that what follows is ours and not a part of the posting, which the terms of [Get on Board](sources.md#get-on-board) ask for, and explains the score: each group with what it means, how much of it you meet and its points, what the posting does not mention, the brake that limits it, with the words of the posting when it is for its place, what the job asks for against what the candidate has, the warnings, what to put first in the CV and the project to share. It links to the original posting in each site, by its name, such as "Ver en getonbrd.com".
- **The help** says what a score means, in "Qué significa el puntaje" of the desk and "¿Cómo se calcula?" of the detail: the scale with its three zones and what happens in each, an example in steps, what each group weighs and the brakes with their reasons. From a job, its score is marked on the scale. Its numbers are a copy of [the rules of the API](scoring.md#how-an-opening-is-scored), in `apps/web/src/app/shared/domain/score-rules.ts`, and a test fails when they are not the same.
- **What is not shown** is of no use to you: the jobs with fewer than 50 points, and the ones that [cannot be done from Bolivia or from your cities](scoring.md#how-an-opening-is-scored). They count nowhere in the panel, and a line at the end of the list says how many there are. One that you marked is never hidden, nor one that the AI has not read. They stay in the database, so they are not read nor paid for again, and the API still gives them.
- **The marks** say what you think of a job: "Me interesa", "Ya me postulé" or "Descartar", with an optional reason. One that you did not open yet is "Sin ver", and opening its detail turns it into "Vista". Each change can be undone for 8 seconds, also after marking another job, with up to 3 messages at once. It goes back alone if it could not be saved, and it is saved although you close the tab right after. A closed job stays with its mark, and is never among the ones to decide. They are [the marks of the API](api.md#mark-an-opening).
- **"Fuentes"** has a card for each site, in two sections: "De Bolivia" and "De otros países", where each card says its country, or "Varios países". Each section says how many jobs of its sites fit you, and counts once the ones that are in two of them. It does not say that none fits when a site could not be read and nothing of it is stored. It says first how many of its open jobs fit you, with 50 points or more, or "Ninguna para vos por ahora". Then where that number comes from: how many it publishes, how many of those are of software in [your places](sources.md#accepted-places), and how many fit. The ones that fit open from the card, best score first. A job in two sites counts in both, one that you discarded does not count as one that fits, and one you applied to does. After a read that failed, what is not known is left out. The state has the last read, and the next one is there only when it is not the one at the top.
- **The order of the sites** in each section is: with problems, then with jobs that fit you, the most first, then the rest, and last the ones that are off. It stays the same while you are in the page, also with [the filters](#filter-the-sites). You can turn one off, with an undo, or read it now: one at a time, and not within 15 minutes of its last read. While a site is being read, the page follows it and says its result. It uses [the endpoints of the sources](api.md#see-and-control-the-sources).
- **"Perfil"** shows what the AI knows of you, read only: what you can do, what is not confirmed, what you look for, your projects, whether the analysis is on and from which score you get an alert. A technology has its logo, from [Simple Icons](https://simpleicons.org), or an icon of its kind when it has none there. Each project links to its page in the portfolio. It is [the profile that the API loaded](api.md#see-the-profile), and without one it says how to add it.
- **While a page loads,** it has the shape of what is coming, with a soft light that goes through it, in the place where the data will be. What is already known is there from the start: the titles, the filters of the address and, coming from the list, the title, the place and the score of a job. The filters cannot be used until there is something to filter. The shapes wait 150 ms, so a quick answer does not flash, they are still with reduced motion, and a screen reader hears "Leyendo las vacantes…" in their place. A page that was read before keeps its data while it reads it again, and a failure shows its message.
- **The theme** follows the system until you switch it in the header.

Without a login, it answers only on this computer and only to the names `localhost` and `127.0.0.1`.

### Choose where

"¿Dónde?" is one list with the places that have jobs now, and the number of jobs that you will see with each one and the other filters:

| Group                | Options                                                                                                                                                    |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| For all              | "Cualquier lugar" and "Todo lo remoto"                                                                                                                     |
| Bolivia              | "Toda Bolivia", "Santa Cruz" and "Cochabamba", each with [all its cities](sources.md#accepted-places), and "Remoto"                                        |
| Otros países, remoto | "Todos estos países", Chile, Perú, Colombia and Paraguay, any other country with jobs, and "Remoto LATAM", for the ones of several countries of the region |

- **A job can be in several.** One in Montero is in Santa Cruz, and also in Remoto only when it is remote. One for all LATAM is also in the country of its company, when its site says it, and one of Bolivia for all LATAM is in both.
- **A job of another country says it** everywhere: "Chile, Remoto", "Chile y Perú, Remoto" or, for all the region or more than two countries with several of it, "Remoto LATAM". One of the United States and Canada has their names. The ones of Bolivia have their city as always, except one with a list of cities of several countries when the AI read that it is remote: it says "Remoto LATAM" too, although its site does not mark it as remote. A hybrid one, or one in an office, keeps its cities.
- **The address** has `pais`, which is `bo`, `otros`, `latam` or the code of a country such as `cl`, and `lugar`, which is `santa-cruz`, `cochabamba` or `remoto`. A link with only `lugar` works, and a value that is not known is ignored. A city with another country, as in `pais=cl&lugar=santa-cruz`, shows the country, corrects the address and offers the city.

### Filter the sites

"Fuentes" has the same bar as the list of jobs, and its filters combine and stay in the address too:

![The page of the sources: 6 sites on, when the radar looks again, the bar with the search, "¿De dónde?" and the marks with their numbers, and the cards of the sites of Bolivia, each with the jobs that fit Ana](images/panel-sources.png)

| Filter       | Address | What it has                                                                                                                                                    |
| ------------ | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Search       | `q`     | Words of the name of the site, without accents nor capitals                                                                                                    |
| "¿De dónde?" | `pais`  | "Cualquier país", "Bolivia" (`bo`), "Otros países" (`otros`) and each other country that a site has, by its code, with the number of sites of each one         |
| Marks        | `ver`   | "Todas", "Para vos" (`para-vos`), "Ninguna para vos" (`ninguna-para-vos`), "Con problemas" (`con-problemas`) and "Apagadas" (`apagadas`), each with its number |

- **"Para vos"** has the sites with some job that fits you. One whose jobs could not be counted is in neither of the two marks about them, and one that is off is only in "Todas" and "Apagadas". Until the jobs are known, those two have no number.
- **A site that leaves the mark that you look at**, because you turned it off or it was read, keeps its card there until you change a filter. So you can undo it in the same place. The numbers of the marks do change at once.
- **The sections** count the sites that they show, and the top of the page is always about all of them.
- **When no site passes,** the page says why, and a button shows all of them again.

### Whether they accept somebody in Bolivia

The detail of a job of another country answers "¿Aceptan a alguien de Bolivia?":

| Answer                  | When                                                                                                                                                                                        |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Sí, lo dice el aviso"  | The AI found it in the posting, whose words are there                                                                                                                                       |
| "Sí, podés postular"    | Its site says it as data, and then it says "Lo dice Get on Board" or "Lo dice Himalayas", or the AI understood it without words to quote                                                    |
| "El aviso no lo aclara" | Nobody says it, so ask before you apply. The place does not limit the score                                                                                                                 |
| "No, piden vivir en …"  | They ask to live in another country, or to go to an office there, whatever the score is. It has the words of the posting, and [the limit](scoring.md#how-an-opening-is-scored) of the score |

What the site says goes first: when it says yes, a no of the AI is not shown.

### Which ones are recent

The list, the first job of the desk and the detail say how long ago a job was published, by the date that its site gives and in calendar days of Bolivia:

| Published          | What it says                                                                          |
| ------------------ | ------------------------------------------------------------------------------------- |
| 7 days ago or less | "Publicada hoy", "Publicada ayer" or "Publicada hace 5 días", with the tag "Reciente" |
| Up to 29 days ago  | "Publicada hace 20 días"                                                              |
| Before that        | "Publicada hace 1 mes", "hace 2 meses" and, from 12 months, "hace más de 1 año"       |
| It is not known    | "No dice cuándo se publicó", and in the detail also "La encontramos el 26 dic"        |

- **"Reciente" is not "Sin ver".** The first one is about the date of the job, and the second one only says that you did not open it yet.
- **A job in several sites** has the oldest date that any of them gives, because it is not newer when another one publishes it later. Its date is not known only when none gives it. The alerts do the same.
- **A date in the future** counts as today.
- **An old job is not hidden** and loses no points: its age changes neither the score, the order of the list nor the alerts.

## A score explained

This is the detail of [the example of the score](scoring.md#an-example): it adds up to 85, and the brake of the missing years leaves it at 60.

![The detail of a remote Senior full stack job of Chile and Peru with 60 points: that they accept somebody in Bolivia, the points of each group, the limit for the missing years, what the job asks for against what Ana has, and what to put first in the CV](images/panel-detail.png)
