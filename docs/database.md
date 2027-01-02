# Base de datos de Job Radar: esquema actual

Este documento explica la base de datos en términos del proyecto, no solo técnicos: qué guarda cada tabla, para qué se creó y cómo se relaciona con las demás.

**Es una referencia viva.** Quien agrega, quita o cambia una tabla o un campo actualiza esta página en el mismo pull request que trae la migración.

| Dato                         | Valor                                                                      |
| ---------------------------- | -------------------------------------------------------------------------- |
| Motor                        | PostgreSQL 18                                                              |
| Última migración documentada | `1798322400000-add-opening-accepted-from`                                  |
| Quién define el esquema      | Las migraciones, en `apps/api/src/shared/database/migrations`              |
| Quién lo lee desde el código | Las entidades de TypeORM, los archivos `*.orm-entity.ts` de cada módulo    |
| Cómo se cambia               | [Con una migración](development.md#migrations). `synchronize` está apagado |

Una prueba, `apps/api/test/migrations.e2e-spec.ts`, falla si las entidades y las migraciones describen cosas distintas.

## Explicación general

Job Radar lee sitios de empleo, guarda sus vacantes, las compara con el perfil de un candidato y avisa las que encajan. La base acompaña ese recorrido, y cada paso deja su registro:

1. Se lee una fuente, y queda una fila en `source_run`.
2. Cada vacante que publica se guarda en `job_opening`.
3. Se le pide a la IA que lea las que pueden servir. Cada pedido queda en `analysis_attempt`, y cada respuesta válida en `job_analysis`, con su puntaje.
4. Lo que se avisa por Telegram queda en `notification`, para no repetirlo.
5. Lo que el usuario decide sobre una vacante queda en `opening_mark`.

Tres ideas ayudan a leer el resto:

- **`job_opening` es el centro.** Cuatro de las otras tablas hablan de una vacante.
- **Las fuentes y el perfil no tienen tabla.** Las fuentes están en el código, en `job-sources.ts`, y por eso `source_id` es un texto como `evaluar:bnb`. El perfil está en [archivos privados](profile.md), y la base solo guarda la huella de la versión que se usó.
- **Casi nada se borra.** Una vacante que deja de publicarse se cierra con una fecha. Así se conserva la historia, y la IA no vuelve a leer, ni a cobrar, lo que ya leyó.

## Diagrama

Las líneas punteadas son **relaciones lógicas**: existen en los datos y el código las respeta, pero la base no las hace cumplir con una clave foránea. [Más abajo](#lo-que-la-base-no-garantiza-hoy) se explica. Por eso una herramienta como DataGrip no las dibuja.

```mermaid
erDiagram
    job_opening ||..o| opening_mark : "opening_id"
    job_opening ||..o{ job_analysis : "opening_id"
    job_opening ||..o{ analysis_attempt : "opening_id"
    job_opening ||..o| notification : "subject, si kind es opening"
    source_run |o..o{ notification : "subject, si kind es de una fuente"

    job_opening {
        integer id PK
        text source_id UK
        text external_id UK
    }
    opening_mark {
        integer opening_id PK
    }
    job_analysis {
        integer id PK
        integer opening_id UK
        text profile_version UK
        text content_version UK
    }
    analysis_attempt {
        integer id PK
        integer opening_id
    }
    notification {
        integer id PK
        text kind UK
        text subject UK
    }
    source_run {
        integer id PK
        text source_id
    }
    source_setting {
        text source_id PK
    }
    discarded_title {
        text source_id PK
        text url PK
    }
```

## Categorías

| Categoría          | Tablas                                            | Módulo del código |
| ------------------ | ------------------------------------------------- | ----------------- |
| **Vacantes**       | `job_opening`, `opening_mark`                     | `openings`        |
| **Recolección**    | `source_run`, `source_setting`, `discarded_title` | `collection`      |
| **Análisis**       | `job_analysis`, `analysis_attempt`                | `analysis`        |
| **Notificaciones** | `notification`                                    | `notifications`   |
| **Desarrollo**     | `migrations`                                      | `shared`          |

- **Vacantes** es el núcleo del negocio: qué puestos existen y qué piensa el usuario de cada uno. `opening_mark` agrega como máximo una marca a una vacante de `job_opening`.
- **Recolección** cuenta cómo se obtienen las vacantes: cada lectura de un sitio, si el sitio está prendido y qué avisos se descartaron sin abrirlos. Sus tablas comparten `source_id`, que también está en `job_opening`.
- **Análisis** guarda el trabajo de la IA. `analysis_attempt` es el registro de todos los pedidos, buenos y malos, y `job_analysis` solo tiene las lecturas válidas. Las dos apuntan a una vacante.
- **Notificaciones** recuerda qué se le dijo al usuario. Puede hablar de una vacante o de una fuente que dejó de funcionar.
- **Desarrollo** no guarda nada del negocio. Es el historial técnico de los cambios del esquema.

## Tablas en detalle

Cada tabla dice su objetivo, sus campos, sus relaciones y sus índices. **Nulo** indica si el campo puede estar vacío, y el texto dice qué significa. Las fechas son `timestamptz`, así que guardan un instante exacto, sin depender de la zona horaria.

### Vacantes

#### `job_opening`

**Objetivo:** guardar cada vacante publicada por una fuente, de cualquier rubro. Es la tabla principal: sin ella no hay nada que analizar ni avisar.

**Por qué guarda todas y no solo las de software:** al tener registrado lo que ya se vio, la siguiente lectura distingue lo nuevo de lo que cambió o desapareció.

| Campo               | Tipo          | Nulo | Qué guarda                                                                                                                                     |
| ------------------- | ------------- | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                | `integer`     | No   | Identificador propio. Es el que usan las otras tablas                                                                                          |
| `source_id`         | `text`        | No   | La fuente, como `evaluar:bnb`                                                                                                                  |
| `external_id`       | `text`        | No   | El identificador que le da esa fuente. Junto con `source_id` no se repite                                                                      |
| `title`             | `text`        | No   | Título, como lo publica el sitio                                                                                                               |
| `company`           | `text`        | No   | Empresa                                                                                                                                        |
| `location`          | `text`        | No   | Lugar, como lo publica el sitio                                                                                                                |
| `country`           | `text`        | No   | Código ISO del país, como `BO`. `ZZ` si no se conoce                                                                                           |
| `remote`            | `boolean`     | No   | Si la fuente la marca como remota                                                                                                              |
| `description`       | `text`        | No   | Texto del aviso. Vacío si no se visitó su página                                                                                               |
| `posted_at`         | `timestamptz` | No   | Fecha para ordenar y filtrar: la de publicación o, si no se conoce, la del día en que se encontró                                              |
| `has_posted_at`     | `boolean`     | No   | Si `posted_at` es la fecha real de publicación. Evita mostrar como real una que no lo es                                                       |
| `closes_at`         | `timestamptz` | Sí   | Fecha límite para postular. Nulo: el aviso no la dice                                                                                          |
| `url`               | `text`        | No   | Enlace al aviso original                                                                                                                       |
| `topic`             | `text`        | No   | Tema: `development`, `qa`, `data` u `other`. Lo calcula [una regla](sources.md#topic)                                                          |
| `accepted_place`    | `boolean`     | No   | Si pasa los filtros previos a la IA: [lugar](sources.md#accepted-places), [idioma](sources.md#language) y [especialidad](sources.md#specialty) |
| `accepted_from`     | `text[]`      | Sí   | Países desde los que se puede hacer, según la fuente. Nulo: la fuente no lo dice                                                               |
| `first_seen_at`     | `timestamptz` | No   | Cuándo la encontró Job Radar                                                                                                                   |
| `closed_at`         | `timestamptz` | Sí   | Cuándo se cerró. **Nulo: sigue abierta**                                                                                                       |
| `source_updated_at` | `timestamptz` | Sí   | Último cambio según la fuente. Solo lo dan Trabajito y Datec, y evita volver a abrir páginas que no cambiaron                                  |

**Relaciones**

| Con                | Cardinalidad | Significado                                                        |
| ------------------ | ------------ | ------------------------------------------------------------------ |
| `opening_mark`     | 1 a 0 o 1    | Una vacante tiene como máximo una marca                            |
| `job_analysis`     | 1 a muchos   | Una lectura por cada versión del perfil y del aviso                |
| `analysis_attempt` | 1 a muchos   | Todos los pedidos a la IA sobre esa vacante                        |
| `notification`     | 1 a 0 o 1    | Se avisa una sola vez. El vínculo es `subject`, que guarda el `id` |

**Índices:** único en `(source_id, external_id)`. Impide guardar dos veces el mismo aviso y permite actualizarlo en cada lectura.

La misma vacante publicada en dos sitios son **dos filas**. El código las reconoce por su título, empresa y ciudad, y no hay una tabla que las una.

#### `opening_mark`

**Objetivo:** guardar lo que el usuario decidió sobre una vacante. Está separada de `job_opening` porque tiene otro dueño: la vacante la escribe la fuente en cada lectura, y la marca la escribe el usuario. Así una lectura nunca pisa una decisión.

| Campo        | Tipo          | Nulo | Qué guarda                                                                             |
| ------------ | ------------- | ---- | -------------------------------------------------------------------------------------- |
| `opening_id` | `integer`     | No   | La vacante. También es la clave primaria, y por eso hay una sola marca por vacante     |
| `status`     | `text`        | No   | `new`, `seen`, `interested`, `applied` o `discarded`                                   |
| `reason`     | `text`        | Sí   | Motivo, solo al descartar. Nulo: no se dio ninguno                                     |
| `changed_at` | `timestamptz` | No   | Último cambio. Si dos avisos resultan ser la misma vacante, gana la marca más reciente |

**Relaciones:** pertenece a una vacante de `job_opening` (0 o 1 a 1). Una vacante sin fila todavía no se abrió.

### Recolección

#### `source_run`

**Objetivo:** registrar cada lectura de una fuente, salga bien o mal. Con ese historial se sabe qué fuente toca leer, cuál dejó de funcionar y si un sitio que de golpe muestra cero vacantes es creíble.

| Campo         | Tipo          | Nulo | Qué guarda                                                                        |
| ------------- | ------------- | ---- | --------------------------------------------------------------------------------- |
| `id`          | `integer`     | No   | Identificador. También da el orden de las lecturas                                |
| `source_id`   | `text`        | No   | La fuente                                                                         |
| `started_at`  | `timestamptz` | No   | Inicio                                                                            |
| `finished_at` | `timestamptz` | No   | Fin                                                                               |
| `status`      | `text`        | No   | `ok`, `failed` o `empty`, que es un cero repentino. Solo `ok` cambia las vacantes |
| `found`       | `integer`     | No   | Vacantes que publicaba el sitio                                                   |
| `added`       | `integer`     | No   | Las nuevas                                                                        |
| `updated`     | `integer`     | No   | Las que ya estaban y siguen                                                       |
| `closed`      | `integer`     | No   | Las que dejaron de estar                                                          |
| `reopened`    | `integer`     | No   | Las cerradas que volvieron                                                        |
| `error`       | `text`        | Sí   | Motivo del fallo. Nulo: no hubo                                                   |
| `is_manual`   | `boolean`     | No   | Si la pidió el usuario. Una lectura manual que falla no cuenta para el horario    |

**Relaciones:** se vincula con `job_opening`, `source_setting` y `discarded_title` por `source_id`, sin apuntar a sus filas. No se guarda qué lectura trajo cada vacante. Un aviso de `notification` sobre una fuente nombra la lectura que inició el problema.

**Índices:** `(source_id, id)`, para encontrar las últimas lecturas de una fuente.

#### `source_setting`

**Objetivo:** recordar qué fuentes apagó o volvió a prender el usuario. Una fuente **sin fila está prendida**: solo se guarda lo que alguien cambió.

| Campo        | Tipo          | Nulo | Qué guarda                                                              |
| ------------ | ------------- | ---- | ----------------------------------------------------------------------- |
| `source_id`  | `text`        | No   | La fuente. Clave primaria: una fila por fuente                          |
| `enabled`    | `boolean`     | No   | Si se lee                                                               |
| `changed_at` | `timestamptz` | No   | Último cambio. Los fallos anteriores a volver a prenderla ya no cuentan |

**Relaciones:** 0 o 1 por fuente. Se vincula con las demás solo por `source_id`.

#### `discarded_title`

**Objetivo:** medir lo que se pierde. Trabajito publica solo direcciones, y se abre una página únicamente si las palabras de su dirección pueden ser de software. Esta tabla guarda las direcciones que se dejaron afuera, para revisar si el filtro descarta algo bueno. El proceso no depende de ella.

| Campo           | Tipo          | Nulo | Qué guarda                     |
| --------------- | ------------- | ---- | ------------------------------ |
| `source_id`     | `text`        | No   | La fuente                      |
| `url`           | `text`        | No   | La dirección que no se abrió   |
| `first_seen_at` | `timestamptz` | No   | La primera vez que se descartó |

**Relaciones:** ninguna con `job_opening`, porque esos avisos nunca llegan a guardarse como vacantes. La clave primaria es `(source_id, url)`.

### Análisis

#### `job_analysis`

**Objetivo:** guardar lo que la IA entendió de una vacante y el puntaje que calculó el código. Se guardan las dos cosas porque [cumplen funciones distintas](scoring.md#how-an-opening-is-scored): si cambia un peso, los puntajes se recalculan desde la lectura guardada, sin volver a pagar por la IA.

| Campo                 | Tipo               | Nulo | Qué guarda                                                                |
| --------------------- | ------------------ | ---- | ------------------------------------------------------------------------- |
| `id`                  | `integer`          | No   | Identificador                                                             |
| `opening_id`          | `integer`          | No   | La vacante                                                                |
| `profile_version`     | `text`             | No   | Huella del perfil que se usó                                              |
| `content_version`     | `text`             | No   | Huella del texto del aviso que se leyó                                    |
| `model`               | `text`             | No   | Modelo de IA                                                              |
| `years_of_experience` | `double precision` | No   | Años del candidato en ese momento. Hacen falta para recalcular el puntaje |
| `reading`             | `jsonb`            | No   | La lectura completa: requisitos, evidencia, motivo y modalidad            |
| `score`               | `integer`          | No   | Puntaje de 0 a 100                                                        |
| `level`               | `text`             | No   | `apply`, `try` o `low`, según el puntaje                                  |
| `rules_version`       | `integer`          | No   | Versión de las reglas del puntaje. Si es vieja, se recalcula al arrancar  |
| `analyzed_at`         | `timestamptz`      | No   | Cuándo se leyó                                                            |

**Por qué `reading` es `jsonb`:** es un documento que se lee y se escribe entero, con listas de largo variable. Nunca se busca por un requisito suelto, así que separarlo en tablas sumaría complejidad sin dar nada a cambio. El costo es que la base no valida su forma: lo hace el código al leerlo.

**Relaciones:** pertenece a una vacante de `job_opening` (muchos a 1). La versión vigente es la última.

**Índices**

- Único en `(opening_id, profile_version, content_version)`: no se guardan dos lecturas de lo mismo.
- `(opening_id, analyzed_at, id)`, para encontrar la última de una vacante.

#### `analysis_attempt`

**Objetivo:** registrar cada pedido a la IA, también los que fallan. Sirve para tres cosas: saber cuánto se gasta, respetar el límite de 100 pedidos por día y decidir cuándo reintentar. Como está en la base, un reinicio no borra la cuenta.

| Campo             | Tipo          | Nulo | Qué guarda                                                           |
| ----------------- | ------------- | ---- | -------------------------------------------------------------------- |
| `id`              | `integer`     | No   | Identificador                                                        |
| `opening_id`      | `integer`     | No   | La vacante                                                           |
| `profile_version` | `text`        | No   | Huella del perfil                                                    |
| `content_version` | `text`        | No   | Huella del aviso                                                     |
| `model`           | `text`        | No   | Modelo                                                               |
| `result`          | `text`        | No   | `read`, `temporary`, `invalid`, `refused`, `settings` o `unfinished` |
| `input_tokens`    | `integer`     | Sí   | Tokens enviados. Nulo en los tres: la IA no lo informó               |
| `output_tokens`   | `integer`     | Sí   | Tokens de la respuesta                                               |
| `thought_tokens`  | `integer`     | Sí   | Tokens de razonamiento, que también se cobran                        |
| `attempted_at`    | `timestamptz` | No   | Cuándo se hizo                                                       |

**Relaciones:** pertenece a una vacante de `job_opening` (muchos a 1). No apunta a `job_analysis`: comparten la vacante y las dos huellas.

**Índices:** `(opening_id, profile_version)`, para contar los intentos de una vacante, y `(attempted_at)`, para contar los del día.

### Notificaciones

#### `notification`

**Objetivo:** que nada se avise dos veces. Antes de enviar, se busca acá si ya se dijo.

| Campo        | Tipo          | Nulo | Qué guarda                                                                                                                                   |
| ------------ | ------------- | ---- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`         | `integer`     | No   | Identificador                                                                                                                                |
| `kind`       | `text`        | No   | `opening`, `source-down` o `source-recovered`                                                                                                |
| `subject`    | `text`        | No   | De qué habla: el `id` de una vacante, o una fuente y la lectura que inició el problema, como `evaluar:bnb 12`                                |
| `status`     | `text`        | No   | `accepted`: llegó. `rejected`: Telegram no aceptó el contenido. `repeated`: ya se avisó desde otro sitio. `left-out`: no entró en el resumen |
| `created_at` | `timestamptz` | No   | Cuándo se registró                                                                                                                           |

**Relaciones:** con `job_opening` (0 o 1 a 1) cuando `kind` es `opening`, y con una lectura de `source_run` en los otros dos casos. Es una **relación polimórfica**: un mismo campo apunta a tablas distintas según `kind`. Por eso no admite una clave foránea tal como está.

**Índices:** único en `(kind, subject)`. Es la garantía de que no se repite, aunque el código falle.

### Desarrollo

#### `migrations`

**Objetivo:** recordar qué migraciones ya se aplicaron, para no repetirlas. La crea y la escribe TypeORM cada vez que arranca la API. No se modifica a mano.

| Campo       | Tipo      | Nulo | Qué guarda                                 |
| ----------- | --------- | ---- | ------------------------------------------ |
| `id`        | `integer` | No   | Identificador                              |
| `timestamp` | `bigint`  | No   | El número del nombre del archivo: su orden |
| `name`      | `varchar` | No   | Nombre de la migración                     |

**Relaciones:** ninguna.

## Lo que la base no garantiza hoy

Estas reglas las cumple solo el código. Si un error o un cambio a mano las rompe, la base no avisa:

| Qué falta                                                                          | Qué podría pasar                                                                                                 |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| **Claves foráneas** hacia `job_opening`                                            | Que quede una marca, un análisis o un intento de una vacante que no existe                                       |
| **Valores permitidos** en los campos `status`, `topic`, `level`, `kind` y `result` | Que se guarde un valor que el código no conoce                                                                   |
| **Rangos**, como un `score` de 0 a 100                                             | Que se guarde un puntaje imposible                                                                               |
| **Un nombre exacto** en `accepted_place`                                           | Nada en los datos, pero confunde: empezó siendo solo el lugar, y hoy también incluye el idioma y la especialidad |

Las claves foráneas se dejaron afuera para que cada módulo fuera dueño de sus tablas. Es una decisión en revisión.
