import type { ApplicationCase } from './types';

export const goAddonCases: Record<string, ApplicationCase> = {
  go_add_gin_route: {"challenge":"Незнакомый маршрут должен вернуть 404, знакомый JSON и content-type. Как проверить?","answer":"httptest.NewRecorder + ServeHTTP, status=200/404; json.Unmarshal ожидаемого ответа; не сравнивать пробелы JSON."},
  go_add_gin_mw: {"challenge":"Middleware завершает запрос отказом 401. Как не запустить handler после этого?","answer":"c.AbortWithStatusJSON(401,...);return. Проверить callback сервиса не вызван на отказе."},
  go_add_grpc_proto: {"challenge":"Новое поле добавлено, прежний клиент продолжает работать. Что запрещено при изменении proto?","answer":"Не менять смысл/тип номера существующего поля несовместимо и не переиспользовать зарезервированные номера. Тест сериализации между версиями."},
  go_add_grpc_handler: {"challenge":"Context завершён клиентом. Как обработчик не продолжит дорогой downstream вызов?","answer":"Передать ctx в операции, проверять ctx.Err() и соответствующий status; не использовать context.Background() для запроса."},
  go_add_pg_query: {"challenge":"Пользователь просит id и передаёт кавычки. Как не получить инъекцию?","answer":"Запрос WHERE id=$1 и аргумент отдельно; Scan, проверка ErrNoRows и общее err. Тест с кавычкой на тестовой БД."},
  go_add_pg_tx: {"challenge":"Ошибка второго Exec после первого. Что должен увидеть другой сеанс после rollback?","answer":"Ни одного частичного изменения; begin, deferred rollback, commit только после всех успехов. Проверить в отдельной тестовой БД."},
  go_add_docker_build: {"challenge":"Почему COPY go.mod/go.sum до исходников?","answer":"Кеш слоя зависимостей сохраняется при изменении только исходников; итоговый runtime image без compiler. Проверить сборку из чистого clone."},
  go_add_docker_health: {"challenge":"HEALTHCHECK использует curl, которого нет в runtime image. Как диагностировать?","answer":"docker inspect State.Health.Log покажет exit/error command; включить минимальную probe либо wget если доступен; проверять non-root и отсутствие сетевой публикации вне локальной среды."},
};
