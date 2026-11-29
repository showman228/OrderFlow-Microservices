# OrderFlow Microservices

OrderFlow — учебный интернет-магазин на микросервисах. Через витрину можно посмотреть товары, собрать корзину, зарегистрироваться, оформить заказ, пройти демооплату и увидеть результат в личном кабинете. Проект показывает, как один сценарий покупки проходит через несколько API, отдельные базы данных и брокер сообщений. Оплата учебная, без списания денег.

## Архитектура

Браузер работает с одним адресом. Nginx раздаёт витрину на **React + TypeScript** и направляет запросы `/api/…` в нужный сервис внутри сети Docker Compose. Сборку фронтенда выполняет Vite. Каждый из пяти сервисов работает на **Python и FastAPI** и хранит свои данные в отдельной **PostgreSQL**. Для работы с БД используется асинхронный SQLAlchemy.

| Компонент | За что отвечает |
| --- | --- |
| [frontend](frontend/) | Витрина, вход, корзина, оформление, демооплата и история заказов. [Nginx](frontend/nginx.conf) маршрутизирует запросы к API. |
| [catalog_service](catalog_service/) | Товары, категории, цены и изображения. |
| [user_service](user_service/) | Регистрация и проверка учётных данных через `GET /users/me`. |
| [order_service](order_service/) | Расчёт корзины, создание заказа и обновление его статуса. Redis кэширует заказы и списки заказов пользователя. |
| [payment_service](payment_service/) | Создание платежа и имитация его обработки. Публикует результат в RabbitMQ. |
| [notification_service](notification_service/) | Обрабатывает события заказа, сохраняет уведомления и отдаёт их витрине. |

**HTTP** используется, когда сервису нужен ответ сразу. Например, сервис заказов запрашивает у каталога актуальные товары и цены, а затем просит сервис платежей подготовить платёж. **RabbitMQ** передаёт события о том, что уже произошло. Получатели обрабатывают их отдельно от HTTP-запроса.

Для защищённых маршрутов сервисы используют общий [клиент авторизации](common/auth_client.py). Он передаёт HTTP Basic в `user_service` и получает подтверждённый ID пользователя. API заказов и платежей по этому ID проверяют владельца, а API уведомлений ограничивает выдачу данными пользователя.

## Как проходит покупка

```mermaid
sequenceDiagram
    participant UI as Витрина через Nginx
    participant Orders as Сервис заказов
    participant Catalog as Каталог
    participant Payments as Сервис платежей
    participant MQ as RabbitMQ
    participant Notes as Сервис уведомлений

    UI->>Orders: Оформить заказ
    Orders->>Catalog: Запросить товары и цены
    Catalog-->>Orders: Данные товаров
    Note over Orders: Сохранить заказ со статусом pending
    Orders->>MQ: order.created
    Orders->>Payments: Подготовить платёж
    Payments-->>Orders: Платёж в статусе pending
    Orders-->>UI: Номер и сумма заказа
    MQ-->>Notes: order.created
    Notes->>Orders: Получить состав заказа
    Note over Notes: Сохранить уведомление об оформлении
    UI->>Notes: Запросить уведомления по номеру заказа
    Notes-->>UI: Сообщение об оформлении

    UI->>Payments: Нажать «Купить»
    Note over Payments: processing → paid
    Payments->>MQ: payment.paid
    Payments-->>UI: Платёж подтверждён
    MQ-->>Orders: payment.paid
    Note over Orders: Обновить заказ и сбросить кэш
    Orders->>MQ: order.paid
    MQ-->>Notes: order.paid
    Note over Notes: Сохранить уведомление об оплате
    UI->>Notes: Запросить уведомления по номеру заказа
    Notes-->>UI: Сохранённые сообщения
```

В корзине фронтенд передаёт ID товаров и количество, а `order_service` возвращает позиции и сумму. При оформлении сервис сохраняет в заказе названия и цены на момент покупки. После успешной демооплаты статус платежа меняется сразу, а статус заказа обновляется, когда его сервис обработает `payment.paid`.

Витрина запрашивает `GET /api/store/notifications?order_id=…` после оформления и после оплаты. Каждое полученное сообщение показывается справа на 10 секунд. В личном кабинете история загружается из сервиса заказов.

В RabbitMQ результаты оплаты идут через `payment.events` в очередь `payment.results`. События заказа идут через `order.events` в очередь `notification.orders`. Подписки определены в [обработчике платежей](order_service/app/consumer.py) и [обработчике уведомлений](notification_service/app/consumer.py).

## Локальный запуск

На компьютере нужен **Docker с Compose**. Node.js, npm, Python и Poetry используются внутри образов. Перед первым запуском создай файл `.env` в папке каждого из пяти сервисов. Для всех пяти файлов укажи `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_PORT=5432` и значения из таблицы.

| Файл | `POSTGRES_HOST` | `POSTGRES_DB` |
| --- | --- | --- |
| `catalog_service/.env` | `catalog_db` | `catalog_db` |
| `user_service/.env` | `user_db` | `user_db` |
| `order_service/.env` | `order_db` | `order_db` |
| `payment_service/.env` | `payment_db` | `payment_db` |
| `notification_service/.env` | `notification_db` | `notification_db` |

Таблица соответствует [docker-compose.yml](docker-compose.yml) при запуске без переопределения имён баз. Для первых четырёх БД `POSTGRES_USER` и `POSTGRES_PASSWORD` должны совпадать со значениями в окружении Compose или корневом `.env`. Для БД уведомлений Compose берёт их из `notification_service/.env`.

- В `order_service/.env` добавь `REDIS_HOST=order_redis`, `REDIS_PORT=6379` и `REDIS_PASSWORD`. Пароль должен совпадать со значением `REDIS_PASSWORD`, с которым Compose запускает Redis.
- В файлах заказов, платежей и уведомлений задай `RABBIT_MQ_URL` в формате `amqp://<пользователь>:<пароль>@rabbitmq:5672/`. Используй учётные данные RabbitMQ из настроек Compose (`RABBITMQ_USER` и `RABBITMQ_PASSWORD`).

Запуск из корня репозитория:

```bash
docker compose up -d --build
docker compose ps
```

Открой [витрину](http://127.0.0.1:8080/). На новом компьютере создаются пустые базы. Для проверки покупки сначала добавь категорию и товар через внутренние маршруты каталога `POST /categories/create` и `POST /products/create`. Из сети Compose каталог доступен по адресу `http://catalog_service:8000`.

## Тесты

Бэкенд проверяется через pytest и отдельные тестовые базы. Для запуска pytest на хосте требуются Python 3.14 и Poetry.

```bash
docker compose -p orderflow-test -f docker-compose.test.yml up -d --wait
poetry install --no-root
poetry run python -m pytest -q
```

Для локальной сборки и тестов фронтенда используй Node.js 22.12 или новее.

```bash
npm --prefix frontend ci
npm --prefix frontend test
npm --prefix frontend run build
```
