# Дружба практика

Практика по учёту товаров. В приложении можно добавлять, редактировать и архивировать склады, категории и единицы измерения.

## Инструменты

| Назначение | Инструмент |
| --- | --- |
| ОС для разработки | Ubuntu Desktop 24.04 |
| Среда разработки | WebStorm |
| Управление версиями | Git и GitHub |
| Проектирование базы | Draw.io (diagrams.net) |
| Интерфейс | Vue 3.5, Quasar, Vite |
| REST API | Node.js 22, NestJS 10, pg, node-pg-migrate, Joi |
| База данных | PostgreSQL 17 в Docker-контейнере для разработки |

## Структура

```text
druzhba-praktika/
├── api/
│   ├── migrations/         # Миграции PostgreSQL
│   └── src/                # REST API
├── app/
│   └── src/                # Интерфейс Vue
├── containers/
│   ├── api/                # Место для контейнера API
│   └── app/                # Место для контейнера интерфейса
├── docs/
│   ├── database.drawio     # Схема для редактирования
│   └── database.png        # Схема для просмотра
├── .env.example            # Пример локальных настроек
├── .gitignore
├── package.json            # Команды для API и интерфейса
└── README.md
```

[Открыть схему](docs/database.png) · [Скачать файл Draw.io](docs/database.drawio)

![Схема базы данных](docs/database.png)

## Работа с Git

| Действие | Команда | В WebStorm |
| --- | --- | --- |
| Клонировать репозиторий | `git clone https://github.com/Se7JoPa/druzhba-praktika.git` | Get from VCS |
| Посмотреть состояние | `git status` | Commit → Changes |
| Посмотреть изменения | `git diff` | Commit → Show Diff |
| Добавить изменения в коммит | `git add README.md` | Отметить файлы в окне Commit |
| Создать коммит | `git commit -m "Обновить инструкцию запуска"` | Commit |
| Посмотреть историю | `git log --oneline` | Git → Log |
| Получить обновления | `git pull --ff-only` | Git → Pull, затем выбрать `--ff-only` |
| Отправить коммиты | `git push` | Git → Push |

## Этапы

| Неделя | Результат |
| --- | --- |
| 1 | Схема базы, структура проекта, выбранный стек и команды Git. |
| 2 | Создание, просмотр, редактирование и мягкое удаление складов, категорий и единиц измерения. |

## Локальный запуск

Понадобятся Node.js 22.12 или новее, npm и Docker.

1. В корне проекта установите зависимости и создайте файл настроек.

   ```bash
   npm ci
   cp .env.example .env
   ```

2. Запустите PostgreSQL 17 и дождитесь сообщения `accepting connections`.

   ```bash
   docker run -d --name inventory-db \
     -e POSTGRES_DB=inventory \
     -e POSTGRES_USER=inventory \
     -e POSTGRES_PASSWORD=inventory_dev \
     -p 127.0.0.1:5432:5432 \
     -v inventory-postgres:/var/lib/postgresql/data postgres:17
   docker exec inventory-db pg_isready -U inventory -d inventory
   ```

   При повторном запуске достаточно выполнить `docker start inventory-db`. Для уже установленного PostgreSQL создайте пустую базу и укажите её параметры в `DATABASE_URL`.

3. Выполните миграции и запустите API.

   ```bash
   npm run db:migrate
   npm run dev:api
   ```

4. Во втором терминале запустите интерфейс.

   ```bash
   npm run dev:app
   ```

   Откройте [http://localhost:5173](http://localhost:5173). Справочники при первом запуске пустые. Команда `npm run build` собирает API и интерфейс.

## Справочники

| Раздел | Поля |
| --- | --- |
| Склады | Название, уникальный код, адрес, комментарий |
| Категории | Название, родительская категория, комментарий |
| Единицы измерения | Название, уникальное обозначение, комментарий |

В списках можно искать записи, открывать их для редактирования и переносить в архив. При переносе заполняется `deleted_at`, запись остаётся в базе. Категорию с активными подкатегориями можно отправить в архив после переноса или удаления этих подкатегорий.

## REST API

Базовый путь — `/api/dictionaries/{dictionary}`. Значения `dictionary` — `warehouses`, `categories`, `units`.

| Метод | Путь | Результат |
| --- | --- | --- |
| GET | `/` | Список активных записей |
| GET | `/?status=archived` | Список архивных записей |
| GET | `/{id}` | Просмотр записи |
| POST | `/` | Создание, HTTP 201 |
| PUT | `/{id}` | Обновление активной записи |
| DELETE | `/{id}` | Мягкое удаление, HTTP 204 |

Пример создания склада через API при запущенном сервере.

```bash
curl -X POST http://127.0.0.1:3000/api/dictionaries/warehouses \
  -H 'Content-Type: application/json' \
  -d '{"name":"Основной склад","code":"MAIN","address":"ул. Складская, 1"}'
```
