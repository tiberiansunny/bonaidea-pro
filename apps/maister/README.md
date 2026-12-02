# «Майстер з нуля — Електрика» у Telegram

Повноекранна гра (Telegram Mini App) + бот + статистика для розробника.
Хостинг: Cloudflare Workers + D1. На старті все вміщається в безкоштовний тариф.

## Найпростіше розгортання: через GitHub (≈10 хвилин)

Гра буде на `https://maister.bonaidea.pro` — окремий піддомен, основний сайт не чіпається.

1. **Бот.** У @BotFather: `/newbot` → назва і username. Скопіюй токен.
2. **Токен Cloudflare** (той акаунт, де вже живе bonaidea.pro): My Profile → API Tokens → Create Token → шаблон **Edit Cloudflare Workers**. Додай рядок дозволу **Account → D1 → Edit**, у Zone Resources обери `bonaidea.pro` → Create.
3. **Секрети GitHub.** У репозиторії `bonaidea-pro`: Settings → Secrets and variables → Actions → New repository secret:
   - `CLOUDFLARE_API_TOKEN` — токен з кроку 2;
   - `BOT_TOKEN` — токен з кроку 1;
   - `CLOUDFLARE_ACCOUNT_ID` — лише якщо в тебе кілька акаунтів Cloudflare (Workers & Pages → праворуч Account ID).
4. **Запуск.** Actions → «Maister TG — deploy to Cloudflare» → Run workflow. Через 2–3 хвилини в лозі буде «Готово» з посиланням на бота.
5. **Mini App.** У @BotFather: `/mybots` → бот → Bot Settings → Configure Mini App → Enable → `https://maister.bonaidea.pro`.
6. **Статистика.** Напиши боту `/stats` — він відповість твоїм id. Додай його в `ADMIN_IDS` у `apps/maister/worker/wrangler.toml` (або попроси Claude) — після push деплой оновиться сам.

Workflow сам створює базу D1, таблиці, публікує воркер, ставить вебхук, команди й кнопку «Грати». Секрети не потрапляють у код і чат.

## Що всередині

| Шлях | Що це |
|---|---|
| `public/index.html` | Гра, один файл (~640 КБ): курс, 14 симуляцій, TGS-анімації, пам'ять для кожного користувача окремо |
| `public/admin.html` | Панель статистики: користувачі, воронка, утримання, джерела, складні питання, помилки, CSV |
| `public/tgs/*.tgs` | 8 анімованих стікерів (маскот Іскра, рівень, серія, правильно/неправильно) |
| `worker/src/index.js` | Воркер: перевірка initData, API гри, статистика, вебхук бота, нагадування |
| `worker/schema.sql` | Таблиці D1 |
| `tools/` | Збірка гри (`build-tg.js`) і генератор TGS (`tgs-gen.js`) |
| `tests/` | E2E-тест (Playwright, 37 перевірок) і мок Bot API |

Як зберігається прогрес (від швидкого до надійного):
1. DeviceStorage Telegram, окремо для кожного акаунта на пристрої.
2. CloudStorage Telegram: синхронізація між пристроями без сервера.
3. Сервер (D1, таблиця `progress`): відновлення на новому пристрої, рейтинг.

Береться найновіший стан. Двоє людей на одному телефоні не бачать прогресу одне одного.

## Розгортання вручну (wrangler)

Потрібні: акаунт Cloudflare (безкоштовний), Node.js 18+, Telegram.

### 1. Бот
1. У @BotFather: `/newbot` → ім'я та username, напр. `maister_z_nulia_bot`. Збережіть токен.
2. `/setuserpic` — аватар (бейдж `ig/out/avatar.png`).

### 2. База і секрети
```bash
cd worker
npm i -g wrangler          # або npx wrangler …
npx wrangler login
npx wrangler d1 create maister           # скопіюйте database_id у wrangler.toml
npx wrangler d1 execute maister --remote --file=schema.sql
npx wrangler secret put BOT_TOKEN        # токен з BotFather
npx wrangler secret put ADMIN_KEY        # необов'язково: пароль для статистики в браузері
```
У `wrangler.toml` заповніть `BOT_USERNAME` і `ADMIN_IDS` (свій id дасть @userinfobot).

### 3. Публікація
```bash
npx wrangler deploy
```
Відкрийте один раз: `https://maister.bonaidea.pro/setup?key=<ключ>`, де ключ — перші 48 символів `sha256("maister-webhook:" + BOT_TOKEN)` (або свій `WEBHOOK_SECRET`, якщо задали).
Ця сторінка ставить вебхук, команди, кнопку меню й опис бота.

### 4. Mini App у BotFather
`/mybots` → бот → Bot Settings → Configure Mini App → Enable → URL воркера (або `https://maister.bonaidea.pro`).
Посилання на гру: `https://t.me/<бот>?startapp=<мітка>`.

### 5. Статистика
- У Telegram: `/stats` в боті (для ADMIN_IDS) відкриває панель.
- У браузері: `https://<адреса>/admin.html`, далі введіть ADMIN_KEY.

## Мітки джерел (startapp)
Для кожного каналу трафіку окреме посилання, тоді в панелі «Джерела» видно, звідки прийшли і хто дійшов до першого уроку:
`?startapp=ig_reelA`, `tt_quiz`, `yt_short1`, `ch_<канал>`, `org_<організація>`.
Запрошення друзів формуються автоматично: `ref_<id>`.

## Свій домен і каталог Bonaidea
Зона `bonaidea.pro` уже в Cloudflare, тому `wrangler.toml` одразу публікує гру на власному піддомені:
- гра: `maister.bonaidea.pro` (окремий воркер `maister-tg`);
- майбутній каталог мініігор: `play.bonaidea.pro`, окремий проєкт.

Основний сайт bonaidea.pro не навантажується: ігри й статистика живуть на піддоменах.

## Ліміти безкоштовного тарифу (перевірено 02.12.2026)
- Workers: 100 000 запитів на добу, 10 мс CPU, 50 підзапитів на виклик.
- D1: 5 млн рядків читання і 100 000 рядків запису на добу, 5 ГБ.
  З 1 вересня 2026 запити понад ліміт відхиляються до півночі UTC.
- Через ці ліміти зроблено так:
  - події йдуть пакетами по 20;
  - сервер зберігає стан не частіше ніж раз на 15 с;
  - статистика збирається одним пакетом D1;
  - нагадування — до 20 за запуск, 5 запусків увечері.
- Орієнтир: ~1–2 тис. активних гравців на день без оплати. Далі Workers Paid ($5/міс).

## Нагадування
- Хто вчора займався, а сьогодні ще ні, отримує одне повідомлення ввечері (16:00–20:00 за Києвом).
- `/reminders` у боті вмикає й вимикає нагадування.
- Якщо користувач заблокував бота, він позначається і більше не отримує повідомлень.

## Приватність
- Зберігаються: Telegram id, ім'я, мова, платформа, прогрес, анонімні події навчання.
- Телефони, контакти, повідомлення не зберігаються.
- Статистика: дані з initData підписані Telegram, перевіряються HMAC на сервері; підроблені запити відхиляються.
- Додайте посилання на політику приватності в опис бота (BotFather → Edit Bot → Edit Description).

## Стікерпак (необов'язково)
1. @Stickers → `/newanimated`.
2. Завантажте файли з `public/tgs/` (512×512, 60 fps, ≤3 с, ≤64 КБ — вимоги виконані).
3. Кожному файлу дайте емодзі.

## Розробка локально
```bash
cd worker && cp .dev.vars.example .dev.vars   # тестові значення
npx wrangler d1 execute maister --local --file=schema.sql
node ../tests/mock-tg.js &                    # мок Bot API на :8790
npx wrangler dev --local                      # :8787
node ../tests/e2e.js                          # 37 перевірок
```
Модулі рушія й курсу лежать у `src-engine/src`. Збірка очікує їх у `../src`, тому перед збіркою перемістіть цю папку на рівень вище. Потім: `node tools/build-tg.js`. Анімації: `node tools/tgs-gen.js`.

## Безпека контенту
Курс теоретичний. Дисклеймер про допуск до електроробіт показується в онбордингі, профілі, розділі «Безпека» і в повідомленні /start.
