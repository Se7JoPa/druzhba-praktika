# Дружба практика

Практика по учёту товаров. Начал со схемы базы данных, выбора инструментов и структуры проекта.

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
