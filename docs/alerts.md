# Telegram alerts

job-radar sends each new opening that fits to one Telegram chat, once, with its score and why. It also warns when a source stops working.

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

## What arrives

What arrives about open development, data or AI openings that [are accepted](sources.md#accepted-places), by their place, language and [specialty](sources.md#specialty):

- **One summary** the first time, with the openings already stored, and another one when a new source starts. It says how many they are and has as many as fit in a message. The rest goes in the next one, and a summary has 3 messages at most. What does not fit in them is only in the panel, and the last message says how many they are. The ones that close within 3 days go first, then the ones of each level by score, and then the ones without a score. Each title is a link that opens the posting, with its score before it, and how long ago it was published if the source says it. Each group is a quote, drawn here with a bar:

  ```text
  📡 3 vacantes para vos

  ⏰ CIERRAN PRONTO
  ┃ 60 · Desarrollador(a) Full Stack Semi Senior
  ┃ Conecta Redes · Santa Cruz
  ┃ 🗓 Publicada hace 1 mes
  ┃ ⏳ Cierra HOY
  ┃ ✋ Piden 5 años y tenés 3

  🟢 APLICÁ YA
  ┃ 95 · Ingeniero de Software
  ┃ Glow · Santa Cruz
  ┃ 🆕 Publicada hace 2 días
  ┃ ⏳ Cierra el 02/01

  🤖 SIN PUNTAJE TODAVÍA
  ┃ Data Engineer
  ┃ Empresa Inventada · Cochabamba

  Tocá un título para abrir el aviso.
  ```

  The level between those two is `🟡 PODÉS INTENTAR`. When no opening has a score, the groups are the topics, such as `💻 DESARROLLO`.

- **One message for each new opening** after that, with its score and why, and a button that opens the posting. The closing date is there only if it is known. The next line says how long ago the job was published, with 🆕 if it was 7 days ago or less and 🗓 if it was before, or "No dice cuándo se publicó" when the source does not say it. A date has its year only when it is more than half a year away:

  ```text
  🟡 60 · PODÉS INTENTAR

  Desarrollador Backend Senior
  🏢 Empresa Inventada
  📍 Cochabamba, Híbrido
  ⏳ Cierra el 02/01, en 7 días
  🗓 Publicada hace 24 días, el 02/12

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

  [ Ver el aviso en trabajito.com.bo ]
  ```

  It starts with 🟢 and "APLICÁ YA" from 75 points. It has up to 5 things that he meets and 4 that he lacks or has only in part, the required ones first. Long texts are cut with "…". ✋ says what limits the score, and 👀 what to know before applying. The place ends with "Remoto", "Híbrido" or "Presencial" when the posting says it. A job of another country says which one in Spanish, as "Santiago, Chile, Remoto", or "Remoto, LATAM" when it is for several, and does not repeat what the place already says. Each line and block is there only if it has something to say. If Telegram refuses the button, the message arrives with a link in its text instead.

- **One message without a score** when the analysis is off, or could not read the opening in time. It starts with "VACANTE NUEVA" only if it was published 7 days ago or less, and with "🔎 VACANTE ENCONTRADA" if it was before or the date is not known:

  ```text
  🆕 VACANTE NUEVA

  Programador Full Stack
  🏢 Empresa Inventada
  📍 Santa Cruz
  💻 Desarrollo
  ⏳ Cierra el 22/12, en 27 días
  🆕 Publicada hoy

  🤖 Sin puntaje todavía

  [ Ver el aviso en trabajito.com.bo ]
  ```

## How the score decides what arrives

- **A low score, under 50, sends nothing.** The opening is stored, and `GET /analyses?level=low` lists it. If its score rises later, for example with a new profile, it arrives then.
- **An opening waits for its score up to 30 minutes** since it was first seen, and then it goes out without one, so a failure of the AI never hides a job. An older one gets 30 minutes since the app finds that it needs an analysis: when you turn the analysis on, change the profile or restart, or when its posting is edited. So the stored ones do not go out all at once while they are being read.
- **The first read of a source can wait longer,** because it can have more openings than [the requests of a day](scoring.md#its-limits). They wait while the analysis can still read them, up to 48 hours since they were first seen, and then they go out without a score.
- **A summary waits until none of its openings is waiting,** so its messages arrive together. A new opening of a source that was already watched does not wait for it: it has its 30 minutes, as always.
- **Without the analysis nothing waits,** and the ones that already had a low score stay silent.
- **Each job arrives once.** A score that arrives or changes after its message sends nothing.

QA openings do not send alerts. They are stored, and `GET /openings?topic=qa` lists them.

Titles and places published all in capitals arrive in normal case. The stored ones do not change.

## The same job in two sources

When two sources publish the same job, it arrives once. In a message of its own it has one button for each site:

```text
[ Ver el aviso en nexocorp.evaluar.com ]
[ Ver el aviso en trabajito.com.bo ]
```

In a summary it counts as one and has the line "🔗 También en trabajito.com.bo". If the second source publishes it after you got the message, nothing else arrives: both openings stay stored, and the second one is saved in the table `notification` as `repeated`. If the first one is already closed, the job was published again and you get a message.

The same title and company in two countries, such as Chile and Peru, are two jobs, unless both are remote for LATAM.

It is the same job when the title, the company and the city match, whatever their case, accents and legal endings such as "S.A.". Two remote jobs count as the same city, and Warnes is not Santa Cruz de la Sierra. The other names of a company are in a short list, such as Farmacorp for NEXOCORP. In doubt both arrive, and two equal openings of one source are always two jobs.

## Warnings about the sources

What arrives about the sources, such as `bnb.evaluar.com`:

- **A warning** (🔌) when one goes down: its 3 attempts of a scheduled time failed, or it suddenly shows no openings although it had some. It says which source, since when and which of the two. The ones that go down together share one message.
- **A recovery** (✅) when a source you were warned about can be read again. A source that keeps showing no openings is believed the fourth time, about one day later: its stored openings are closed and the message says so.

A source that is turned off sends neither, and a read that you ask for only can send the recovery. [See and control the sources](api.md#see-and-control-the-sources) explains both.

## If something fails

Each opening, warning and recovery arrives once. A source that recovers before its warning goes out sends nothing. An opening counts as told only when it was in the text of a message that Telegram got. If a message of a summary fails, or the API stops between two, only the openings that were not told yet go out later. Rarely a message can repeat, when Telegram gets a message and its answer is lost. The API looks for pending messages every minute, except while it reads the sources. Without network, or if Telegram fails, they wait and go out later. If nothing arrives, look at the log of the API: it says whether the alerts are off, or which of the two settings Telegram refuses.
