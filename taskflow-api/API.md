# TaskFlow REST API — документація

Базова адреса локального Worker: `http://localhost:8787`.

| Метод | URL | Призначення | Успішний код |
|---|---|---|---|
| GET | /api/health | Стан API | 200 |
| GET | /api/tasks | Список завдань | 200 |
| GET | /api/tasks/{id} | Завдання за числовим ID | 200 |
| POST | /api/tasks/validate | Перевірка JSON без збереження | 200 |
| GET | /api/stats | Лічильники демонстраційних задач | 200 |
| OPTIONS | /api/tasks/validate | Попередній CORS-запит | 204 |

## Параметри GET /api/tasks

- status: todo, progress, done.
- q: пошук у назві та описі без урахування регістру.
- priority: low, medium, high.
- limit: невід'ємне ціле число, максимальна кількість елементів у data; за відсутності — без обмеження.
- offset: невід'ємне ціле число, кількість пропущених елементів; за відсутності — 0.
- total: кількість записів після фільтрів, але **до** застосування limit та offset.

Параметри поєднуються. Некоректні значення status, priority, limit та offset (зокрема від'ємні або дробові числа) повертають 422. Порожній status, як у методичці, означає всі статуси. limit=0 дає порожній data, але не змінює total.

```http
GET /api/tasks?priority=high&limit=1&offset=0
```

```json
{
  "data": [
    {
      "id": 2,
      "title": "Реалізувати Kanban-дошку",
      "description": "Налаштувати колонки за статусами",
      "status": "progress",
      "priority": "high"
    }
  ],
  "total": 1
}
```

### Стан і статистика

GET /api/health:

```json
{"status":"ok","service":"taskflow-api"}
```

GET /api/stats:

```json
{"total":3,"todo":1,"progress":1,"done":1}
```

GET /api/tasks/1 повертає об'єкт `{"data":{...}}` з ID 1,
GET /api/tasks/999 — 404.

## POST /api/tasks/validate

Content-Type: application/json; charset=utf-8

```json
{
  "title": "Перевірити HTTP API",
  "status": "todo",
  "priority": "high"
}
```

Назва обов'язкова (1–120 символів після trim), опис необов'язковий (до 500 символів). Статус і пріоритет, якщо не передано, за замовчуванням todo та medium.

Відповідь 200:

```json
{
  "valid": true,
  "normalized": {
    "title": "Перевірити HTTP API",
    "description": "",
    "status": "todo",
    "priority": "high"
  },
  "message": "Дані перевірено. Збереження до D1 буде в роботі № 10."
}
```

Цей запит не створює записів ні на сервері, ні в локальному сховищі.

Наприклад, при порожній назві відповідь 422:

```json
{
  "error": "Validation Error",
  "fields": {
    "title": "Назва повинна містити від 1 до 120 символів."
  }
}
```

## Помилки

| Код | Умова |
|---|---|
| 400 | Некоректний JSON або тіло не є об'єктом |
| 403 | CORS preflight зі стороннього origin |
| 404 | Неіснуючий маршрут або ID |
| 405 | Недопустимий HTTP-метод для маршруту |
| 422 | Помилки полів або параметрів фільтрації |

JSON-відповіді мають Content-Type: application/json; charset=utf-8 та Cache-Control: no-store.
Для міждоменних запитів дозволено http://localhost:5173 та http://127.0.0.1:5173;
дозволені GET, POST, OPTIONS та заголовок Content-Type. CORS не є механізмом авторизації.

## Vue-клієнт

```js
const api = await import('/src/services/taskflowApi.js')
await api.getHealth()
await api.getTasks({status:'done'})
await api.getTasks({search:'kanban'})
await api.getTask(1)
await api.getTasks({priority:'high',limit:1,offset:0})
await api.getStats()
await api.validateTask({title:'Перевірити HTTP API',priority:'high'})
```

Кожен метод має можливість встановити timeout у мілісекундах.
За замовчуванням він становить 10000 мс. Наприклад: `api.getHealth({timeout: 2000})`.
При неуспішній HTTP-відповіді помилка має error.status та error.details.
При тайм-ауті — error.code = 'TIMEOUT' і окреме повідомлення.

Перевірки: запусти Worker, потім `node test-api.cjs` у його каталозі.
