# Архитектура «Аэрда · Оружие Войны»

Документ описывает текущее устройство проекта `aerda-companion` версии `0.5.0-beta.2`: контекст, контейнеры, модули, данные, ключевые сценарии, сквозные механизмы и ограничения. Он не заменяет `README.md` (эксплуатация), `docs/DEVELOPMENT.md` (процесс изменений) и `docs/ONLINE_TABLETOP.md` (правила стола), а связывает их в одну картину.

- Стек: Node.js 24.19+, ESM, без сборщика и UI-фреймворка.
- Хранилище: PostgreSQL (Neon) в облаке, SQLite (`node:sqlite`) локально.
- Медиа: S3-совместимое приватное хранилище (Neon Object Storage), опционально.
- Клиент: нативные ES-модули, HTML, CSS; серверный рендеринг отсутствует.

---

## 1. Назначение и границы

Система — спутник игрока D&D 2024 для одной кампании:

- лист персонажа, конструктор, повышение уровня, мультикласс;
- броски, бой, отдых, ресурсы классов и заклинания;
- инвентарь, дневник, журнал событий;
- база знаний мастера с выдачей материалов игрокам;
- мастерская: приглашения, группы, уровни, доступы, обратная связь;
- онлайн-стол: комнаты, мировые карты, сцены, фигурки, инициатива, общие броски.

Вне границ: полный симулятор боя, автоматическое применение эффектов к чужим листам, туман войны, чат, видеосвязь, бестиарий, офлайн-синхронизация, OAuth, почтовое восстановление пароля. Правила 2024 применяются там, где это явно реализовано; спорные эффекты остаются решением мастера.

---

## 2. Контекст (C4 уровень 1)

```mermaid
flowchart LR
  GM["Мастер<br/>браузер"] -->|HTTPS| APP["Аэрда<br/>Node.js"]
  P["Игрок<br/>браузер, телефон"] -->|HTTPS| APP
  D["Демо-посетитель<br/>preview"] -->|HTTPS| APP
  APP -->|SQL| PG[("PostgreSQL<br/>Neon")]
  APP -->|S3 API| OBJ[("Object Storage<br/>карты и токены")]
  APP -->|iframe| YF["Яндекс Формы<br/>необязательно"]
  GH["GitHub<br/>main / preview"] -->|auto deploy| APP
```

| Актор / система | Роль |
| --- | --- |
| Мастер | Создаёт кабинет по коду первого запуска, приглашает игроков, ведёт знания, группы, уровни, стол |
| Игрок | Входит по ID/логину и паролю, ведёт своих персонажей, видит выданные знания, играет за столом |
| Демо-посетитель | Смотрит интерфейс на вымышленных данных без входа и сети; доступно только при `AERDA_PREVIEW=1` |
| Render | Запускает единственный веб-процесс, health check `/health` |
| Neon PostgreSQL | Постоянные аккаунты, сессии, персонажи, знания, комнаты |
| Neon Object Storage | Байты карт и токенов; в БД только метаданные |
| Яндекс Формы | Необязательная внешняя форма обратной связи во фрейме |

Регистрация закрыта: первый пользователь создаётся кодом `AERDA_SETUP_TOKEN`, остальные — одноразовым приглашением.

---

## 3. Контейнеры (C4 уровень 2)

```mermaid
flowchart TB
  subgraph Browser["Браузер"]
    SHEET["Лист персонажа<br/>index.html + app.mjs"]
    TABLE["Игровой стол<br/>tabletop.html + tabletop-ui.mjs"]
    DEMO["Демо / review<br/>demo.html, tabletop-demo.html"]
    RULES_C["Изоморфное ядро правил<br/>public/*.mjs"]
  end

  subgraph Server["Node.js процесс"]
    HTTP["HTTP-сервер и роутер<br/>server.mjs"]
    AUTH["Сессии, CSRF, роли"]
    API["API персонажей, знаний, мастерской"]
    TT["Онлайн-стол<br/>tabletop.mjs"]
    LIB["Библиотека медиа<br/>tabletop-library.mjs"]
    IMG["Обработка изображений<br/>tabletop-images.mjs"]
    RULES_S["То же ядро правил"]
    DB["Адаптер БД<br/>db.mjs"]
    SNAP["Снимки и восстановление<br/>snapshot.mjs"]
  end

  PG[("PostgreSQL / SQLite")]
  S3[("S3-совместимое хранилище")]

  SHEET --> HTTP
  TABLE --> HTTP
  DEMO -. только preview .-> HTTP
  SHEET --> RULES_C
  TABLE --> RULES_C
  RULES_C -. идентичный код .- RULES_S
  HTTP --> AUTH
  HTTP --> API
  HTTP --> TT
  TT --> LIB
  LIB --> IMG
  API --> RULES_S
  TT --> RULES_S
  HTTP --> DB
  DB --> PG
  LIB --> S3
  SNAP --> PG
```

### 3.1 Почему один процесс

Приложение рассчитано на одну кампанию и бесплатный тариф: один Node.js-процесс обслуживает и API, и статику, и SSE. Отдельного фронтенд-сервера, очередей и воркеров нет.

### 3.2 Изоморфное ядро

`public/engine.mjs` и его зависимости импортируются и браузером, и сервером. Это ключевое решение: правила считаются один раз, а сервер применяет те же функции, что показывает клиент. Сервер — источник истины, клиент — представление.

---

## 4. Карта кода

### 4.1 Точки входа

| Файл | Назначение |
| --- | --- |
| `server.mjs` | Запуск, конфигурация, схема, HTTP-роутер, аутентификация, API, статика, SSE-маршруты |
| `public/index.html` + `public/app.mjs` | Основное приложение: вход, кабинет, лист, бой, инвентарь, дневник, знания, мастерская |
| `public/tabletop.html` + `public/tabletop-ui.mjs` | Онлайн-стол |
| `public/demo.html` + `public/demo.mjs` | Демо листа на подменённом `fetch`, только preview |
| `public/tabletop-demo.html` + `public/tabletop-demo.mjs` | Демо стола на локальной памяти, только preview |
| `public/review.html`, `public/tabletop-review.html` | Проверка адаптивных ширин, только preview |
| `scripts/backup.mjs`, `scripts/restore.mjs` | Полная копия и восстановление БД |

### 4.2 Серверные модули

| Модуль | Ответственность |
| --- | --- |
| `server.mjs` | Маршрутизация, тело запроса, лимиты, CSRF, Origin, куки, безопасные заголовки, статика, health |
| `db.mjs` | Единый интерфейс `get/all/run/exec/transaction`, PostgreSQL-пул или SQLite, сериализация записей, схема |
| `groups.mjs` | Группы персонажей мастера: создание, переименование, удаление, перенос, версии |
| `tabletop.mjs` | Комнаты, доступ, ростер, действия стола, SSE, legacy-карты, загрузка JPEG |
| `tabletop-library.mjs` | Библиотека карт/токенов, квоты, загрузка, авторизация чтения, S3 |
| `tabletop-images.mjs` | Проверка формата, `sharp`, превью, пирамида фрагментов карты, упаковка тайлов |
| `snapshot.mjs` | Согласованный снимок всех таблиц и восстановление только в пустую БД |
| `seed/lore.json` | 47 закрытых заметок мастера для первого запуска пустой БД |

### 4.3 Ядро правил (`public/`)

| Группа | Файлы | Что содержит |
| --- | --- | --- |
| Фасад | `engine.mjs` | `derive`, `apply`, `rollTest`, `damage`, `heal`, `rest`, `levelUp`, `requirements`, `weapon`, сериализация/нормализация |
| Мультикласс | `multiclass.mjs` | Уровни классов, слияние полей, ячейки, владения, пределы |
| Базовые классы | `data.mjs`, `progression.mjs`, `subclasses.mjs`, `class-rules.mjs`, `class-ui.mjs` | Классы, подклассы, черты, стили, ресурсы, требования уровня |
| Заклинатели | `caster-*.mjs`, `spells.mjs`, `spell-index.mjs`, `magic-items.mjs` | Таблицы, обучение, подготовка, ячейки, метамагия, воззвания, 391 заклинание |
| Монах | `monk-*.mjs` | Боевые искусства, сосредоточенность, подклассы |
| Создание | `creator.mjs`, `characters.mjs`, `abilities.mjs`, `origins.mjs`, `equipment.mjs`, `catalog.mjs` | Пошаговый конструктор, закупка, предыстории, стартовое снаряжение |
| Прочее | `portrait.mjs`, `choice-menus.mjs`, `gm-groups.mjs` | Портрет, ограничения множественного выбора, представление групп |
| Стол | `tabletop-model.mjs`, `tabletop-ui.mjs`, `tabletop-library-ui.mjs`, `tabletop-tiles.mjs` | Модель состояния, переходы, UI, тайлы |
| Демо | `demo.mjs`, `tabletop-demo.mjs`, `caster-samples.mjs` | Вымышленные данные и подмена API |

### 4.4 Направление зависимостей

```text
data/progression/spells/subclasses/origins/equipment   (статические данные)
        ↓
multiclass, class-rules, caster-*, monk-*               (правила классов)
        ↓
engine.mjs                                              (фасад правил)
        ↓
characters, creator, app, tabletop-model                (сценарии и UI)
        ↓
server.mjs, tabletop.mjs                                (только сервер)
```

Правила не импортируют серверный код и DOM. Серверные модули импортируют ядро, но не наоборот. UI-модули импортируют ядро и данные, но не `server.mjs`.

### 4.5 Размер и стиль

`app.mjs` (~114 КБ) и `tabletop-ui.mjs` (~50 КБ) — сознательные монолиты без фреймворка: состояние в модульной переменной, рендер через шаблонные строки, делегирование событий через `data-action`. Это упрощает запуск без сборки, но повышает цену навигации и UI-тестов.

---

## 5. Ключевые сценарии

### 5.1 Запуск процесса

```text
server.mjs
  → читает PORT/HOST, DATABASE_URL(_UNPOOLED), AERDA_*
  → на Render/require-postgres без DATABASE_URL: exit(1)
  → openDatabase()
      PostgreSQL: пул max 4, SSL вне localhost, statement_timeout 15s
      SQLite: data/aerda.sqlite, WAL, foreign_keys, busy_timeout
  → транзакция: CREATE TABLE IF NOT EXISTS ...; seed lore.json при settings.seeded != true
  → если есть UNPOOLED + DATABASE_URL: схема через прямое, запросы через pooled
  → если пользователей нет: проверить/создать AERDA_SETUP_TOKEN
  → создать комнаты/столы в памяти (SSE-реестр)
  → listen(PORT, 0.0.0.0)
  → SIGTERM: закрыть SSE, HTTP, БД
```

Схема аддитивная: `CREATE TABLE IF NOT EXISTS` и индексы. Отдельного migration-фреймворка нет; новые таблицы добавляются в `schema`/`tabletopSchema`, старые данные не переписываются.

### 5.2 HTTP-запрос и транзакция

```text
запрос
  → общие заголовки безопасности (CSP, nosniff, noindex, Referrer-Policy, X-Frame-Options)
  → /health → {ok, storage, version}
  → /api/*:
      GET/POST only
      POST: Origin должен совпасть с AERDA_PUBLIC_URL или текущим host
      тело: application/json, ≤ 1 МиБ, только объект
      rate limit для login/setup/join
      db.transaction(() => api(...), {write: method !== 'GET'})
      POST → tabletop.broadcast()
      ответ после COMMIT
  → статика:
      только public/, защита от выхода за каталог
      demo/review — 404 вне AERDA_PREVIEW=1
      MIME по расширению, Cache-Control: no-cache
```

Любая мутация API выполняется в транзакции. В PostgreSQL запись берёт `pg_advisory_xact_lock(1979042024)`, поэтому все записи приложения сериализованы между экземплярами. В SQLite — `BEGIN IMMEDIATE`. Чтения в PostgreSQL идут в `REPEATABLE READ READ ONLY`.

### 5.3 Аутентификация и доступ

```mermaid
sequenceDiagram
  participant B as Браузер
  participant S as server.mjs
  participant D as БД

  B->>S: POST /api/setup {token,name,password}
  S->>D: users пуст? token совпал?
  S->>D: INSERT users(role=gm), INSERT sessions
  S-->>B: Set-Cookie aerda_session + csrf

  Note over B,S: Мастер создаёт приглашение
  B->>S: POST /api/gm/invite
  S->>D: INSERT invites(hash, expires=+7д, used=0)
  S-->>B: одноразовый код

  B->>S: POST /api/join {code,name,password}
  S->>D: UPDATE invites SET used=1 WHERE hash=? AND used=0
  S->>D: INSERT users(role=player), INSERT sessions
  S-->>B: Set-Cookie + csrf
```

- Пароль: `scrypt` N=16384, r=8, p=1, соль 16 байт, хеш 64 байта, формат `salt:hash`; сравнение `timingSafeEqual`; для несуществующего пользователя проверяется фиктивный хеш.
- Сессия: 32 случайных байта base64url; в БД только SHA-256; срок 14 дней; кука `HttpOnly; SameSite=Lax; Secure` в облаке.
- CSRF: случайный токен в записи сессии, клиент присылает `X-CSRF-Token`; все POST, кроме login/setup/join, требуют совпадения.
- ID пользователя: `AR-XXXXXXXX`; дополнительный логин 3–32 символа `[a-z0-9_]` хранится как `settings["login:<alias>"] = user.id`.
- Роли: `gm` и `player`. Мастер видит все листы и знания; игрок — только свои листы и выданные знания.
- Деактивация игрока удаляет его сессии; сброс пароля мастером также удаляет сессии.
- Ограничения: 5 персонажей у мастера, 2 у игрока; 100 групп; 10 комнат; 20 сцен; 100 меток; 60 фигурок; 200 файлов библиотеки; 400 МБ медиа.

### 5.4 Действие персонажа

```text
POST /api/characters/:id/action {kind, payload, version}
  → session → user
  → CSRF
  → owned(): мастер читает любого, игрок только своего
  → version === row.version, иначе 409
  → запреты: чужой дневник, undoLevel, delete — только владелец
  → revive — только мастер
  → level: игрок не выше row.allowed
  → state = normalize(JSON.parse(row.state))
  → E.apply(state, kind, payload, settings)
  → UPDATE characters SET state=?, version=version+1 ... WHERE id=? AND version=?
  → changes !== 1 → 409
  → present(): normalize, скрыть notes у чужого листа
  → ответ {character, version, result, message, canUndo}
```

`E.apply` клонирует состояние, применяет действие и возвращает результат; при ошибке состояние не меняется. Действия диспетчеризуются сначала в расширения заклинателей/классов, затем в ядро: `pointBuy`, `edit`, `roll`, `dice`, `damage`, `heal`, `revive`, `rest`, `equip`, `itemUse`, `noteAdd`, `noteDelete`, `level`, `undoLevel` и др.

Игровое состояние персонажа — JSON-документ в `characters.state`; реляционной нормализации предметов, заклинаний и журнала нет. Это ускоряет разработку правил и сохраняет атомарность листа, но ограничивает SQL-аналитику по полям листа.

### 5.5 Повышение уровня и отмена

- `E.requirements(c, subclass, targetClass)` вычисляет следующий уровень, доступные выборы, требования мультикласса.
- `E.levelUp` применяет выборы, черты, стили, экспертизу, заклинания, хиты; хиты фиксированные, случайные или ручные по настройке `hpMode`.
- Перед повышением сервер сохраняет предыдущий `state` в `undo`, а `undo_version = version + 1`.
- `undoLevel` доступен владельцу сразу после повышения и только если `undo_version === version`; после любого другого действия отмена исчезает.
- `allowed` — уровень, разрешённый мастером; игрок не может повыситься выше. Мастер повышает без ограничения.

### 5.6 Знания кампании

| Кто | Что получает |
| --- | --- |
| Мастер | Все заметки: `id, title, category, source, path, body, shared` + список `grants` |
| Игрок | Только `id, title, category, body` заметок, где `shared=1` или есть grant; пустые `body` отфильтрованы |

`source` и `path` закрытых исходников не покидают сервер. Экспорт кампании мастером не включает личные дневники других игроков. Правка заметки и замена `grants` выполняются в одной транзакции.

### 5.7 Онлайн-стол

```mermaid
sequenceDiagram
  participant GM as Мастер
  participant P as Игрок
  participant S as tabletop.mjs
  participant D as БД

  GM->>S: POST /rooms/:id/action {action, payload, version}
  S->>D: roomFor(user) + rosterFor(room)
  S->>S: transition(state, action, payload, {gm, userId, roster})
  S->>D: UPDATE rooms SET state=?, version=version+1 WHERE id=?
  S-->>GM: свежий present()
  S-->>P: SSE event: sync (без данных)
  P->>S: GET /rooms/:id
  S->>S: visibleTable(state, roster, gm=false, userId)
  S-->>P: отфильтрованный снимок
```

Модель комнаты:

```js
{
  world: {
    assetId,
    locations: [{id, name, description, x, y, visible, sceneId}],
    party: {name, x, y, imageId}
  },
  scenes: [{
    id, name, assetId, cols, rows,
    tokens: [{id, characterId?, name, size, x, y, visible,
              hp, maxHp, ac, initiative, bonus, initiativeMode,
              initiativeGroup, imageId}],
    combat: {round, turnId, order}
  }],
  activeSceneId,
  rolls: [{id, name, formula, total, parts, time}]
}
```

Правила видимости:

- игрок видит только `activeSceneId`, только `visible` локации и фигурки;
- параметры героя (`hp/maxHp/ac/speed/conditions`) подставляются из живого листа при каждом чтении;
- `canMove` — только свой герой; во время боя — только в свой ход;
- скрытые сцены, NPC и метки не отправляются клиенту вовсе;
- порядок инициативы очищается от удалённых фигурок;
- броски инициативы и общие броски выполняет сервер через `crypto.randomInt`; клиент не присылает результат;
- изменения только с `version`, иначе 409 и повторная загрузка;
- SSE передаёт лишь сигнал `sync`; сервер перепроверяет сессию и доступ каждые 25 секунд;
- ограничения: 100 слушателей на процесс, 3 на пользователя; резервный опрос — 30 секунд в открытой вкладке;
- горизонтальное масштабирование не поддерживается: реестр SSE и rate limit живут в памяти одного процесса.

### 5.8 Загрузка карты или токена

```text
POST /api/tabletop/library/upload?kind=map|token&name=&folder=
  → только мастер, CSRF, rate limit 20/10 мин
  → content-type PNG/JPEG/WebP, content-length ≤ 160 МБ
  → одна обработка одновременно (processing)
  → reserve(): строка tabletop_library(status=pending), квоты
  → поток на временный диск
  → prepareMedia():
      проверка сигнатуры и метаданных sharp
      256…16 384 px по стороне, ≤ 160 Мп
      token: 512×512 WebP contain, прозрачность
      map:   превью JPEG 1536 + DeepZoom-пирамида 1024
             тайлы пакуются в один файл + index{offset,length}
             оптимизированная карта ≤ 100 МБ
  → S3 PutObject: <key>/preview и <key>/tiles
  → UPDATE status=ready
  → при ошибке: удалить объекты, строку и временные каталоги
```

Чтение: `GET /api/tabletop/media/:id/preview` или `/:level/:x_y?room=`.

- Владелец библиотеки читает всё своё.
- Игрок — только файл, назначенный на видимую ему карту/фигурку в доступной комнате.
- `Range` из S3 отдаёт один фрагмент; сервер проверяет `ContentLength`.
- Старые `tabletop_assets` (JPEG ≤ 3 МБ, 256–4096 px) сохранены для совместимости.

---

## 6. Данные

### 6.1 Схема

```mermaid
erDiagram
  users ||--o{ sessions : has
  users ||--o{ characters : owns
  users ||--o{ character_groups : runs
  users ||--o{ tabletop_rooms : runs
  users ||--o{ tabletop_library : owns
  users ||--o{ grants : receives
  users ||--o{ feedback : writes
  characters ||--o{ character_group_members : member
  character_groups ||--o{ character_group_members : contains
  character_groups ||--o{ tabletop_rooms : access
  tabletop_rooms ||--o{ tabletop_assets : legacy
  notes ||--o{ grants : shared

  users {
    text id PK
    text name
    text role
    text password
    int active
  }
  sessions {
    text hash PK
    text user_id FK
    text csrf
    bigint expires
  }
  invites {
    text hash PK
    text label
    bigint expires
    int used
  }
  characters {
    text id PK
    text owner FK
    text state
    int version
    int allowed
    text undo
    int undo_version
  }
  character_groups {
    text id PK
    text gm_id FK
    text name
    text name_key
    int version
  }
  character_group_members {
    text gm_id PK
    text character_id PK
    text group_id
  }
  notes {
    text id PK
    text title
    text category
    text source
    text path
    text body
    int shared
  }
  grants {
    text note_id PK
    text user_id PK
  }
  feedback {
    text id PK
    text user_id
    text kind
    text body
    text time
  }
  settings {
    text key PK
    text value
  }
  tabletop_rooms {
    text id PK
    text gm_id FK
    text group_id FK
    text name
    text state
    int version
  }
  tabletop_assets {
    text id PK
    text room_id FK
    text object_key
    int bytes
    int width
    int height
  }
  tabletop_library {
    text id PK
    text owner_id FK
    text kind
    text name
    text folder
    text object_key
    int bytes
    text metadata
    text status
  }
```

| Таблица | Назначение | Ключевые инварианты |
| --- | --- | --- |
| `users` | Аккаунты мастера и игроков | `id = AR-XXXXXXXX`, `active` управляет входом |
| `sessions` | Серверные сессии | Хранится только хеш токена; `csrf`; TTL 14 дней |
| `invites` | Одноразовые приглашения | Хеш кода, срок 7 дней, атомарное `used=1` |
| `characters` | Агрегат листа | JSON `state`, оптимистичная `version`, `allowed`, один шаг `undo` |
| `character_groups` | Группы мастера | Уникальность имени без регистра и «ё»; `version` |
| `character_group_members` | Состав групп | Один персонаж — одна группа у мастера; каскад при удалении персонажа |
| `notes` | База знаний | `shared`; `source/path` только для мастера |
| `grants` | Адресный доступ к заметке | Пара `note_id + user_id` |
| `feedback` | Обратная связь | Не влияет на игровые данные |
| `settings` | Конфиг и логины | `seeded`, `hpMode`, `formURL`, `login:<alias>` |
| `tabletop_rooms` | Комната стола | JSON `state`, `version`, привязка к группе |
| `tabletop_assets` | Старые карты комнат | Байты в S3, метаданные в БД |
| `tabletop_library` | Библиотека мастера | `status=pending|ready`, JSON `metadata`, квоты |

### 6.2 JSON-агрегаты

**Лист персонажа** (`characters.state`) условно делится на:

- идентичность: `id, name, species, background, alignment, portrait, languages, notes`;
- механика: `class, classLevels, classData, subclass, level, stats, abilityBuild, feats, skills, expertise, tools, items, masteries, style, secondStyle`;
- ресурсы: `hp, temp, hpBonus, hdUsed, hdUsedByDie, slotsUsed, pactUsed, used, concentration, conditions, exhaustion, deaths, inspiration, coins`;
- магия: `spells, cantrips, casting, casterState`;
- журнал: `log` (последние 150), `history` (хиты по уровням), `shortRest`, `effects`;
- происхождение: `origin` (предыстория, черта, магия, источник).

Сервер нормализует лист перед каждым ответом: обновляет предметы по каталогу, снимает несовместимые состояния, чистит истёкшие эффекты.

**Состояние стола** (`tabletop_rooms.state`) описано в 5.7. Сервер не отдаёт клиенту исходный JSON: он проецирует его через `visibleTable`.

**Метаданные медиа** (`tabletop_library.metadata`):

```js
{
  width, height, sourceWidth, sourceHeight,
  tiled, tileSize, minLevel, maxLevel,
  mime,
  index: { "уровень/x_y": {offset, length} }  // только для карт
}
```

### 6.3 Хранилища

| Данные | Где | Почему |
| --- | --- | --- |
| Аккаунты, сессии, листы, знания, комнаты | PostgreSQL (прод) / SQLite (локально) | Транзакции, версии, переносимость |
| Байты карт и токенов | S3-совместимый бакет | Не раздувать БД и JSON-копии |
| Портреты | `data:image/...` внутри листа | Малый размер после обработки (≤ 240 КБ) |
| Логи приложения | stdout процесса | Render собирает журнал |
| Rate limit и SSE-реестр | Память процесса | Достаточно для одного экземпляра |

### 6.4 Резервное копирование

- `scripts/backup.mjs` → JSON `{format:"aerda-database-1", created, tables}`; все таблицы читаются в одной транзакции.
- Без `DATABASE_URL` используется Online Backup SQLite.
- `scripts/restore.mjs` принимает JSON или SQLite и восстанавливает **только в пустую** базу; проверяет формат и набор колонок; сохраняет ID, хеши паролей и сессии.
- Старые копии без таблиц стола дополняются пустыми массивами.
- JSON-копия **не содержит байтов медиа**: для полного восстановления нужна копия бакета.
- Экспорт кампании из мастерской — другой формат, без аккаунтов и чужих дневников; он не предназначен для `restore.mjs`.

---

## 7. Сквозные механизмы

### 7.1 Безопасность

| Угроза | Мера |
| --- | --- |
| Подбор пароля | `scrypt`, фиктивный хеш, rate limit 15/10 мин и 60/10 мин на вход |
| Кража сессии из БД | В БД только SHA-256 токена |
| CSRF | Заголовок `X-CSRF-Token` + проверка `Origin` |
| XSS | Экранирование через `esc()`; CSP `script-src 'self'`; нет inline-скриптов |
| Кликджекинг | `X-Frame-Options: SAMEORIGIN`, `frame-ancestors 'self'` |
| Обход каталога | `decodeURIComponent` + проверка префикса `public/` |
| Утечка закрытых знаний | Выборка колонок и фильтр по `shared/grants`; `source/path` не отдаются |
| Чужой лист | `owned()` на каждом маршруте; дневник и удаление — только владелец |
| Чужой стол | `roomFor()` проверяет мастера или персонажа в группе; SSE перепроверяет |
| Огромный запрос | JSON ≤ 1 МиБ; карта ≤ 3 МБ (legacy) / 160 МБ источник; тело с лимитом |
| Перебор приглашений | Код 32 байта, хранится хеш, одноразовое атомарное использование |
| Индексация | `X-Robots-Tag: noindex, nofollow` |

Секреты и пароли не пишутся в журнал. Ошибки БД отдаются как 503 без деталей.

### 7.2 Согласованность и конкурентность

- **Оптимистичные версии**: `characters.version`, `character_groups.version`, `tabletop_rooms.version`. Клиент присылает ожидаемую версию; несовпадение → 409 и перезагрузка.
- **Сериализация записей**: глобальный advisory lock в PostgreSQL, `BEGIN IMMEDIATE` в SQLite. Все мутации приложения идут последовательно, что исключает гонки между игроками и экземплярами.
- **Атомарные переходы**: приглашение помечается использованным условным `UPDATE ... WHERE used=0`; удаление персонажа — `WHERE owner=? AND version=?`; повышение — с проверкой `allowed`.
- **Ответ после COMMIT**: клиент видит успех только после фиксации.
- **Квоты медиа** резервируются в короткой транзакции; сетевые операции S3 не держат соединение БД.
- **Резервная копия** читается в одной транзакции.

### 7.3 Надёжность

- `/health` возвращает тип хранилища и версию.
- При недоступности PostgreSQL приложение не переключается на пустую SQLite; временные ошибки отдаются как 503 с просьбой повторить.
- На Render без `DATABASE_URL` процесс завершается.
- SSE: heartbeat 25 с, переподключение, резервный опрос 30 с, скрытая вкладка не опрашивает.
- Загрузка медиа: временные файлы и объекты удаляются при ошибке; незавершённая строка `pending` не видна в библиотеке.
- `SIGTERM`: корректное закрытие SSE, HTTP и БД.
- Ограничения таймаутов: запрос 180 с, заголовки 10 с, PostgreSQL statement 15 с, соединение 20 с.

### 7.4 Производительность

- Нет сборки, бандлинга и фреймворка: статика отдаётся файлами.
- Пул PostgreSQL — 4 соединения; запись сериализована.
- Лист — один JSON: чтение и запись одного агрегата без JOIN.
- Карты больших размеров не грузятся целиком: клиент запрашивает видимые тайлы; превью лёгкое.
- Изображения обрабатываются последовательно (`sharp.concurrency(1)`), чтобы не превысить память бесплатного экземпляра.
- `log` персонажа ограничен 150 записями, броски стола — 30, чтобы JSON не рос бесконечно.

### 7.5 Конфигурация

| Переменная | Назначение |
| --- | --- |
| `PORT`, `HOST` | Порт и адрес прослушивания (по умолчанию 8787 / 0.0.0.0) |
| `DATABASE_URL` | Pooled-подключение PostgreSQL для запросов |
| `DATABASE_URL_UNPOOLED` | Прямое подключение для схемы и резервных копий |
| `AERDA_REQUIRE_POSTGRES=1` | Запрет запуска с временной SQLite |
| `AERDA_SECURE_COOKIE=1` | Флаг `Secure` у куки |
| `AERDA_SETUP_TOKEN` | Код создания первого мастера |
| `AERDA_PUBLIC_URL` | Ожидаемый Origin для POST |
| `AERDA_DATA_DIR` | Каталог локальной SQLite и `setup-token` |
| `AERDA_PREVIEW=1` | Разрешает demo/review-маршруты и баннер тестовой версии |
| `RENDER=true` | Признак облака: требует БД и Secure cookie |
| `AERDA_MAP_BUCKET` | Бакет медиа |
| `AWS_REGION`, `AWS_ENDPOINT_URL_S3`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Доступ к S3-совместимому хранилищу |
| `TEST_DATABASE_URL` | Отдельная ветка PostgreSQL для интеграционных тестов |

Локальный запуск: без `DATABASE_URL` создаётся `data/aerda.sqlite`, код первого запуска печатается в консоль или хранится в `data/setup-token`. Облако: `DATABASE_URL`, `AERDA_REQUIRE_POSTGRES=1`, `AERDA_SECURE_COOKIE=1`, `AERDA_SETUP_TOKEN`.

---

## 8. Развёртывание и CI/CD

```text
feature branch
  → npm ci (postinstall = npm test)
  → draft PR с русскими разделами
  → GitHub Actions: npm ci на Ubuntu + Node 24.19
  → preview-ветка → отдельный Render + отдельная Neon-ветка + отдельный бакет
  → проверка пользователем
  → merge в main
  → Render auto deploy
```

- `render.yaml` — шаблон нового сервиса; существующий сервис управляется через Dashboard/API.
- Регион Virginia, план Free, `npm ci`, `npm start`, health `/health`.
- `main` деплоится автоматически; preview-сервис работает с `AERDA_PREVIEW=1`.
- Репозиторий приватный: `seed/lore.json` содержит закрытые исходники мастера.
- `data/`, `.env*`, `backups/`, `node_modules/`, `*.sqlite*` исключены из Git.
- PostgreSQL-тесты используют уникальную временную схему и удаляют только её; production и test ветки обязаны различаться.

---

## 9. Тестирование

| Файл | Покрытие |
| --- | --- |
| `tests/engine.test.mjs` | Броски, урон, отдых, базовые правила |
| `tests/character-creation.test.mjs`, `creation-flow.test.mjs` | Пошаговое создание, закупка, валидация |
| `tests/character-review.test.mjs` | Проверка листа и представления |
| `tests/casters-2024.test.mjs`, `subclasses-2024.test.mjs` | Заклинатели, подклассы, уровни |
| `tests/monk-multiclass.test.mjs` | Монах и мультикласс |
| `tests/groups.test.mjs` | Группы, версии, права |
| `tests/storage.test.mjs` | Снимок и восстановление |
| `tests/server.test.mjs` | HTTP: setup, приглашения, вход, CSRF, владение, знания, версии, уровни, отмена, перезапуск, SQLite и PostgreSQL |
| `tests/tabletop.test.mjs` | Переходы стола, видимость, инициатива |
| `tests/tabletop-http.mjs` | HTTP-сценарий стола |
| `tests/tabletop-storage.test.mjs` | Комнаты, квоты, версии, доступ |
| `tests/tabletop-media.test.mjs` | Изображения, тайлы, метаданные |

Тесты запускаются через `node --test tests/*.test.mjs` и автоматически на `postinstall`, поэтому неудачный тест останавливает сборку Render. Тестовый сервер всегда запускается с отключённым `DATABASE_URL`; PostgreSQL подключается только через `TEST_DATABASE_URL`.

UI проверяется вручную и через preview-страницы (`review.html`, `tabletop-review.html`) на ширинах 320/390/768 px; физическое Android-устройство не входит в автоматизацию.

---

## 10. Архитектурные решения

| Решение | Причина | Следствие |
| --- | --- | --- |
| Один Node.js-процесс без фреймворка | Бесплатный хостинг, простой запуск, минимум зависимостей | Нет горизонтального масштабирования; SSE и rate limit в памяти |
| Изоморфное ядро правил | Один источник формул для сервера и клиента | `public/` нельзя свободно дробить на серверные и клиентские части |
| JSON-агрегаты вместо нормализации | Быстрая эволюция правил, атомарность листа | Сложные SQL-запросы по полям листа невозможны |
| Оптимистичные версии + глобальная блокировка записи | Простые и предсказуемые конфликты для одной кампании | Все записи последовательны; при росте нагрузки станет узким местом |
| Один шаг отмены повышения | Защита от случайного уровня без истории версий | Отмена недоступна после следующего действия |
| Серверный RNG для стола | Нельзя подделать результат броска | Клиент не может бросить локально без запроса |
| Проекция `visibleTable` на сервере | Скрытые сцены и NPC не утекают в браузер | Сервер обязан поддерживать правила видимости при каждом действии |
| Медиа в S3, метаданные в БД | Большие карты не раздувают БД и JSON-копии | Резервная копия БД неполна без копии бакета |
| Аддитивная схема без migration-фреймворка | Совместимость со старыми копиями | Изменения колонок требуют ручной миграции |
| Демо на подменённом `fetch` | Проверка UI без production-данных | Демо не проверяет реальную авторизацию и сервер |

---

## 11. Ограничения и технический долг

1. **UI-монолиты.** `app.mjs` и `tabletop-ui.mjs` растут быстрее, чем их тесты; разбиение на компоненты/контроллеры упростит сопровождение, но потребует сборки или более строгих соглашений.
2. **Нет migration-фреймворка.** `CREATE TABLE IF NOT EXISTS` не умеет менять существующие колонки; сложные изменения схемы делаются вручную и проверяются на копии.
3. **Глобальная сериализация записей.** Advisory lock достаточен для одной кампании, но ограничивает параллелизм и горизонтальное масштабирование.
4. **Состояние в памяти.** Rate limit и SSE-реестр не переживают перезапуск и не общие между экземплярами; при нескольких инстансах нужен внешний брокер или sticky sessions.
5. **Резервная копия медиа отдельная.** JSON-копия не содержит байтов карт; процесс восстановления бакета не автоматизирован.
6. **Нет удаления файлов библиотеки.** Интерфейса удаления нет; возможны «осиротевшие» объекты после прерывания процесса.
7. **Нет самостоятельного восстановления пароля.** Игроку пароль меняет мастер; мастеру нужен доступ к серверу и копии.
8. **Ограниченная автоматизация правил.** Многие эффекты, условия и цели применяются вручную; это заявленное продуктовое ограничение, а не баг.
9. **Один экземпляр Render.** Бесплатный сервис может засыпать; первый запрос после сна медленный; SSE-соединения рвутся при перезапуске.
10. **Демо-маршруты в том же процессе.** Они отключены вне preview, но остаются частью публичного каталога и статики.

---

## 12. Направления развития

Если проект будет расти за пределы одной кампании:

1. Вынести правила и модели в отдельный пакет с типизацией и контрактными тестами.
2. Ввести версионированные миграции БД и проверку схемы на старте.
3. Разделить чтение и запись: убрать глобальную блокировку для чтений, оставить версии для записей.
4. Вынести SSE/pub-sub и rate limit во внешний сервис (Redis/Postgres NOTIFY) для нескольких экземпляров.
5. Нормализовать часто запрашиваемые поля листа в отдельные таблицы-проекции, сохранив JSON как источник истины.
6. Добавить автоматическую проверку бакета в процедуру резервного копирования.
7. Разбить `app.mjs` на маршруты/контроллеры и добавить браузерные тесты (Playwright) для критических сценариев.
8. Добавить управление жизненным циклом медиа: удаление, подсчёт сирот, повторная обработка.

---

## Приложение A. Маршруты API

| Метод и путь | Доступ | Назначение |
| --- | --- | --- |
| `GET /health` | публично | Состояние и тип хранилища |
| `GET /api/session` | публично | Текущий пользователь, CSRF, `setupRequired`, `preview` |
| `POST /api/setup` | по коду | Создать мастера |
| `POST /api/login` | публично | Вход по ID или логину |
| `POST /api/join` | по приглашению | Создать игрока |
| `POST /api/logout` | вход | Закрыть сессию |
| `POST /api/account` | вход | Логин и имя |
| `GET /api/characters` | вход | Список листов, настройки, лимит |
| `POST /api/characters` | вход | Создать персонажа из конструктора |
| `GET /api/characters/:id` | владелец/мастер | Один лист |
| `POST /api/characters/:id` | владелец/мастер | Действие (альтернатива `/action`) |
| `POST /api/characters/:id/action` | владелец/мастер | Действие с версией |
| `POST /api/characters/:id/delete` | владелец | Удалить с подтверждением |
| `GET /api/knowledge` | вход | Заметки по правам |
| `POST /api/feedback` | вход | Обратная связь |
| `GET /api/gm/dashboard` | мастер | Группы, игроки, листы, отзывы, настройки |
| `POST /api/gm/groups/:action` | мастер | `create/rename/delete/move` |
| `POST /api/gm/invite` | мастер | Новое приглашение |
| `POST /api/gm/level` | мастер | Разрешить уровень |
| `POST /api/gm/settings` | мастер | `hpMode`, `formURL` |
| `POST /api/gm/note` | мастер | Создать/изменить заметку и выдачи |
| `POST /api/gm/access` | мастер | Включить/выключить игрока |
| `POST /api/gm/password` | мастер | Сбросить пароль игрока |
| `GET /api/gm/export` | мастер | Экспорт кампании |
| `GET /api/tabletop/rooms` | вход | Список доступных комнат |
| `POST /api/tabletop/rooms` | мастер | Создать комнату |
| `GET /api/tabletop/rooms/:id` | доступ к комнате | Отфильтрованный снимок |
| `POST /api/tabletop/rooms/:id/action` | доступ к комнате | Действие стола |
| `POST /api/tabletop/rooms/:id/settings` | мастер комнаты | Название и группа |
| `GET /api/tabletop/rooms/:id/events` | доступ к комнате | SSE `sync` |
| `POST /api/tabletop/rooms/:id/upload` | мастер комнаты | Legacy-карта JPEG |
| `GET /api/tabletop/assets/:id` | доступ к комнате | Legacy-карта |
| `GET /api/tabletop/library` | мастер | Библиотека |
| `POST /api/tabletop/library/:id` | мастер | Переименовать/папка |
| `POST /api/tabletop/library/upload` | мастер | Загрузка карты/токена |
| `GET /api/tabletop/media/:id/preview` | владелец/видимость | Превью |
| `GET /api/tabletop/media/:id/:level/:x_y` | владелец/видимость | Фрагмент карты |

## Приложение B. Инварианты

1. Ответ об успехе отправляется только после `COMMIT`.
2. Любая запись персонажа/группы/комнаты проверяет `version`.
3. Игрок не может читать или менять чужой лист, дневник и знания без выдачи.
4. Мастер не может удалить чужого персонажа и отключить сам себя.
5. Повышение уровня игрока не выше `allowed`; отмена — только сразу после повышения.
6. Скрытые сцены, метки, NPC и чужие дневники не покидают сервер.
7. Броски стола выполняет сервер; клиент не присылает результаты.
8. Схема и формат полной копии обратно совместимы; восстановление — только в пустую БД.
9. Медиа читается только владельцем или через видимую комнату; квоты проверяются до записи.
10. Секреты, пароли и закрытые исходники не попадают в журнал, демо и экспорт игрокам.
