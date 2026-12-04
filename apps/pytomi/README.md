# Питомі слова (@pytomislova_bot)

Telegram Mini App: тест рівня, інтервальні повтори, страйки, дуелі, рейтинг друзів, пропозиції слів, 16 тем.

- `public/` — гра; слова в `public/words.json` як `[слово, значення, приклад, рівень 1-3]`
- `src/index.js` — воркер Cloudflare + D1 + бот
- `tests/e2e.py` — наскрізний тест (wrangler dev + мок Bot API + Playwright)

## Деплой (Cloudflare Workers Builds)
Репо `bonaidea-pro`, Path `/apps/pytomi`.
1. Workers & Pages → Create → Import repository `bonaidea-pro`. Build command порожньо, Deploy command `npx wrangler deploy`.
2. Worker → Settings → Variables and Secrets → секрет `BOT_TOKEN`.
3. Відкрити `https://slova.bonaidea.pro/health` (самоналаштування бота).
4. @BotFather → Mini Apps → Main Mini App → `https://slova.bonaidea.pro`.

## Нові слова
Пропозиції приходять адміну в бот: `/add <id> значення | приклад | рівень` або `/no <id>`.

## Статистика слів
Прихований таймер на кожну відповідь. Правильна, але довга (понад 1,6 власної медіани, ≥6 с) — повтор наступного дня. «Моя статистика → по словах»; адміну /words — найважчі слова загалом.

## Тікети
Меню «Покращити гру». Щодня (перший cron) аналіз: 3 різні людини з однаковим зауваженням → довжина кола (6–14), складність нових слів (±1), приховання слова з помилкою; параметри не частіше разу на тиждень. «Баг» та «ідея» — лише повідомлення адміну.
Адмін у боті: /tickets, /done id, /later id, /reject id, /open id, /analyze, /reset (скасувати автозміни).

## Про гру і донати
Меню «Про гру»: автор, можливості, технології, дані. Донат — Telegram Stars (25/50/100/250). Адмін: /refund id. Команди користувача: /paysupport, /terms.

## Джерела
Нові слова звірені з реєстром mph_ua.db (https://github.com/LinguisticAndInformationSystems/mphdict, ODbL 1.0). Тлумачення й приклади власні.

## Дуель поза Telegram
Посилання /?duel=<id> відкривається в браузері: гість грає під імʼям, без очок; до 30 гостей на дуель, дуель доступна 30 днів. /?ref=<id> — запрошення з кнопкою в Telegram.
