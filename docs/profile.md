# The candidate profile

The AI compares each opening with one candidate. This page says how to describe that person, what is sent to the AI and what never is.

## Describe the candidate

The analysis compares each opening with one candidate, who is described in three files of `config`. They are private and git ignores them. Start from the examples, which have an invented person:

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
- **What each list is worth:** the AI compares what a job asks for with them.

  | List                 | It says                              | What it usually counts |
  | -------------------- | ------------------------------------ | ---------------------- |
  | `strong`, `alsoUsed` | Used, in a job or in an own project  | Met                    |
  | `familiarOnly`       | Known by study, practice or concepts | In part, which is half |
  | `notConfirmed`       | Not proved                           | Missing                |

- **What is not a skill:** a name in `notConfirmed` leaves the lists of skills of the three files, however it is written: `C#/.NET` also takes away `ASP.NET Core`, and `AWS (S3, SQS)` takes away `S3`. A related name stays if the profile lists it, as `Spring Boot` when only `Spring` is not confirmed. A name in `planned` works the same way in the `stack` of its project and in the skills of the CV, and there a related name also stays if a job or another project has it. The sentences are not changed.
- **No contact data:** an email, a phone number, a web address or a user name in a text that would be sent turns the analysis off. In doubt it is refused, so a company called `Tienda.com` needs another way to write it.
- **`neverSend`:** the app cannot recognize a name, so write in this list of `profile.local.json` the name of the candidate, his user names and anything else that must stay here. If one appears in a text that would be sent, as whole words and whatever its case and accents, the analysis is off. The list is optional and it is never sent.

The app reads the files when it starts and says in its log which version of the profile it has. The version changes only when something that can be sent changes. Without the three files everything else works, and the log says that the analysis is off. If only some are there, or one is wrong, only the analysis is off: the log names the file and the field, never its value. Restart the API after a change. [`GET /profile`](api.md#see-the-profile) shows what it loaded.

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

- **Nothing else is copied,** such as the name and the contact, or a field that the script does not know. What a copy has and the portfolio does not is removed, except its `note`: also a project that you wrote by hand in `portfolio.local.json`. The `url` of a project is its page in the portfolio, with the `site` of `astro.config.mjs`.
- **`profile.local.json` never changes:** you write it by hand.
- **It checks before it writes,** with the rules of the API above. If the analysis would be off, it writes nothing, says which file and field, and ends with code 1, as with any other problem.
- **The previous version** stays in `config` as `cv.previous.local.json` or `portfolio.previous.local.json`, which git and the app ignore. Each write replaces it. To go back, copy it over the current one.
- **Then restart the API.** If something that is sent to the AI changed, every open opening is analyzed again, which has a small cost.

It runs the code of `cases.ts`, so use it only with a portfolio that you trust. It does not read the `.env` file: with another `PROFILE_DIR`, write it before the command, as in `PROFILE_DIR=/my/folder pnpm profile:refresh`.
