# Sumi-co CTF v2 — Cloudflare Workers + D1

Вариант для **Cloudflare Workers Free + D1**, не требующий Firebase Blaze, MySQL-сервера, Firebase Admin service-account JSON или изменения существующих Firestore/Realtime Database/правил. Firebase Hosting остаётся раздавать frontend, Firebase Auth — авторизовывать участников, отдельный Worker — проверять ответы и вести подтверждённый SQL-рейтинг. MySQL-вариант в `../backend/` сохранён без изменений.

## Что реализовано

- Каталог из 44 автономных учебных задач: 20 первичных лабораторий и 24 адаптированных исторических уровня. Исходные задания v2-001–020 и их баллы неизменны. Обе коллекции используют общую серверную проверку и D1-журнал; исторический Firestore-рейтинг остаётся отдельным.
- Одна задача генерируется для UID с серверным HMAC-ключом. Список отдаёт только публичную метаинформацию и отметки решения — это экономит CPU бесплатного Worker; артефакт и подсказки выдаются в деталях конкретной задачи. Эталонный ответ и секрет не включаются ни в один ответ.
- Все CTF-запросы требуют Firebase ID token проекта `sumi-co`. Проверяется RS256-подпись по официальным Google X.509 ключам, точный проект и issuer, срок, времена и UID. После этого собственный токен отправляется только на официальный Google Identity Toolkit `accounts:lookup` для проверки текущей учётной записи, `validSince` и её доступности. Если необходимое поле не возвращено (например, неподходящая настройка API key) или Google недоступен, проверка закрыта: сервис не начисляет баллы. Токен и ответ пользователя не сохраняются, email не возвращается. Никаких локальных demo-токенов или перехода на доверие к клиенту.
- D1 содержит только UID, отображаемое имя без email, журнал решённых задач (ID, баллы, время) и окно ограничения попыток. Браузер не имеет D1 binding или API key к SQL. Каждое решение допускается ровно один раз на UID + ID, а итоговый счёт пересчитывается из журнала и сохраняется атомарно с выдачей баллов. Параметризованные запросы SQL, индексированный рейтинг первых 200 записей, 12 попыток/60 секунд на UID через атомарный D1 upsert. Старые Firestore-очки не переносятся и не меняются.
- Origin разрешён строго для `sumi-co.web.app` и `sumi-co.firebaseapp.com`; можно добавить только подтверждённый точный HTTPS origin. Токен передаётся в Authorization Bearer, не query/cookie. CORS не заменяет аутентификацию.
- Задания не используют настоящие ресурсы, реальные цели, эксплойты или намеренно уязвимые сервисы.

## Локальная проверка в облаке

Из каталога `worker` корневого репозитория (нужен Node.js 22+):

```sh
npm ci
WRANGLER_SEND_METRICS=false npm test
```

Тесты собирают Worker в dry-run, запускают локальный Workerd/Miniflare с изолированной D1 и полностью подменёнными ответами Google; реальная Firebase, Cloudflare-учётная запись, удалённая D1 и пользовательские записи не задействуются. Тестовый RSA-ключ создаётся на лету. Дополнительно исходный каталог независимо проверяется командой `cd ../backend && npm test`.

Чтобы вручную проверить локальную схему без удалённого D1: `npm run migrate:local`, затем `npx wrangler d1 migrations list DB --local`. `.dev.vars.example` — только пустой шаблон. Production entrypoint никогда не включает demo-авторизацию. Для входа вручную даже в локальный Worker нужен настоящий token + соответствующий API key, поэтому тесты преднамеренно используют полностью локальные синтетические подмены и не требуют Firebase credentials.

## Размещение (только после авторизованного создания ресурсов)

1. Подтвердить, что нужный Cloudflare-аккаунт использует именно Workers Free. Если база ещё не создана — `npx wrangler d1 create sumi-co-ctf` создаёт отдельную БД (не повторять для существующей). Нельзя автоматически активировать платный тариф.
2. В `wrangler.toml` заменить `database_name` и нулевой `database_id` на имя и UUID **проверенной отдельной** БД. Оставить binding `DB`. Производственный UUID не является секретом; не выбирать другую БД.
3. Проверить `npx wrangler d1 migrations list DB --remote`, затем применить миграцию `npx wrangler d1 migrations apply DB --remote` только к выбранной пустой CTF-БД. Схема из `migrations/0001_ctf.sql` создаёт три таблицы и индекс; не изменяет Firebase.
4. Создать случайный `CTF_SECRET` минимум 32 байт (например `openssl rand -hex 32`) и сохранить **на стороне Worker** через `npx wrangler secret put CTF_SECRET` с защищённым вводом. Секрет не передаётся в командные аргументы, чат, frontend или Git. Сохранить один и тот же ключ при повторных деплоях. Для проекта `sumi-co` также задать `FIREBASE_WEB_API_KEY` через `npx wrangler secret put FIREBASE_WEB_API_KEY` (обычный Web API key из уже существующей Firebase web-конфигурации, не ключ сервисного аккаунта). При создании Worker эти команды могут предложить создать его; выбирать только новый, отдельный `sumi-co-ctf`. Если Web API key ограничен только браузерным referrer/API, реальную проверку нужно подтвердить; не ослаблять чужие настройки без согласования.
5. Публикация `npx wrangler deploy` — только после проверки привязки БД и секретов. Настроить HTTPS адрес, например `https://sumi-co-ctf.<account>.workers.dev`.
6. Проверить `GET /api/ctf/healthz` (liveness) и 401 на `GET /api/ctf/me` без токена; отдельно через **реальные разрешённые тестовые Firebase-аккаунты** проверить выдачу списка/деталей, неверный и правильный ответ, повтор, изоляцию пользователей и рейтинг. Не публиковать и не логировать токены/ответы. Local Workerd не подтверждает реальный Firebase lookup (включая `validSince`), условия API key и реальные CPU-лимиты Cloudflare.
7. Только после тестирования передать frontend `VITE_CTF_API_URL=https://sumi-co-ctf.<account>.workers.dev` **без** суффикса `/api/ctf` и пересобрать существующий frontend. CORS уже настроен на два домена Firebase Hosting. Не включать preview в проде, пока сервер недоступен. Нет необходимости править Firebase Hosting rewrite или Firebase Auth / Firestore rules.

## HTTP контракт

| Метод | Путь | Ответ |
| --- | --- | --- |
| GET | /api/ctf/challenges | `{challenges:[{id,title,category,difficulty,points,description,solved}]}` |
| GET | /api/ctf/challenges/v2-001 | `{challenge:{id,title,category,difficulty,points,description,artifact,solved,hints:[string]}}` |
| POST | /api/ctf/challenges/v2-001/submit | `{"answer":"..."}` → `{status:"correct"|"wrong"|"already",points,totalPoints}` |
| GET | /api/ctf/me | `{points,solvedCount,completed:[id]}` |
| GET | /api/ctf/leaderboard | `{users:[{uid,displayName,points,solvedCount}]}` |
| GET | /api/ctf/healthz (или /healthz) | `{ok:true}` (без токена; liveness, не DB readiness) |

Ошибки `{error,message}`, для 429 дополнительно `retryAfter`. Все пути, кроме health, требуют Authorization Bearer Firebase ID token, POST — JSON только с полем answer, до 4096 байт тела / 200 символов ответа. Регистр не важен, допускается `SUMI{...}`.

## Бесплатные лимиты / ограничения

По официальным документациям Cloudflare на 27 декабря 2026 г.:
- [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) — Free 100 000 запросов/день, CPU 10 мс на запрос.
- [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) — Free 5 000 000 прочитанных строк и 100 000 записанных строк/день; индексы тоже учитываются в записи. При исчерпании бесплатной квоты обслуживание может остановиться. Рейтинг ограничен 200 строками и использует индекс, список задач не строит персональные экземпляры, лимит попыток действует в SQL. Контролировать фактическое использование в Cloudflare dashboard; не считать бесплатный план безлимитным.
- [D1 transactions](https://developers.cloudflare.com/d1/worker-api/d1-database/) — атомарные батчи.
- [Firebase ID token validation](https://firebase.google.com/docs/auth/admin/verify-id-tokens), [account lookup](https://docs.cloud.google.com/identity-platform/docs/reference/rest/v1/accounts/lookup), [validSince / disabled](https://docs.cloud.google.com/identity-platform/docs/reference/rest/v1/UserInfo).
- [Wrangler D1 commands](https://developers.cloudflare.com/workers/wrangler/commands/d1/).

Данные D1 принадлежат отдельному новому CTF: не мигрировать старый рейтинг Firestore как подтверждённые очки без независимой проверки и согласования. Секрет и API key не включены в репозиторий; конфигурация с нулевым UUID не позволяет обратиться к чужому D1. Публикация должна происходить только после проверки с реальным токеном, иначе интерфейс остаётся предварительным.

## Active Cloudflare endpoint (Sumi-co)

The free Worker/D1 deployment uses `https://sumi-co-ctf.sumi-co-ctf-worker.workers.dev`; production frontend builds default to it. The previous Node/MySQL backend remains available for other deployments. CTF_SECRET and Firebase public API key are bound as Worker secrets; never regenerate CTF_SECRET when updating. Firebase Hosting, Auth and existing databases/rules remain unchanged.
