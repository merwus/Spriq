import type { ApplicationCase } from './types';

export const rustAddonCases: Record<string, ApplicationCase> = {
  rust_add_tokio_main: {"challenge":"JoinHandle создан через spawn и немедленно отброшен. Гарантировано ли завершение до main?","answer":"Нет: task detached, runtime при shutdown не ждёт все задачи. await handle и обработать JoinError."},
  rust_add_tokio_mpsc: {"challenge":"Потребитель завершился, producer send() продолжает ожидать?","answer":"При drop receiver send().await вернёт Err; ограниченный канал даёт backpressure до этого. Проверить закрытие и контекст отмены."},
  rust_add_axum_router: {"challenge":"GET и POST одного ресурса. Как проверить статус неизвестного метода?","answer":"Router с get/post; oneshot запросы обоих методов; неподдерживаемый метод даст 405, неизвестный путь 404."},
  rust_add_axum_json: {"challenge":"Json<T> получил неверный Content-Type или тип поля. Что произойдёт до handler?","answer":"Extractor вернёт rejection; проверить status/content-type/ошибку для повреждённого и корректного запроса."},
  rust_add_serde_derive: {"challenge":"JSON содержит старую запись без новых полей. Как сделать совместимое additive изменение?","answer":"Новые optional/default поля и deserialize fixture старой версии. Для обязательного поля изменение breaking; не silently менять контракт."},
  rust_add_serde_json: {"challenge":"Serialize→deserialize объекта и неверный JSON. Как отличить дефект от удачного round trip?","answer":"assert_eq! результата для PartialEq модели, отдельный from_str::<Type> с неверным JSON должен is_err(); не unwrap пользовательские данные."},
  rust_add_sqlx_fetch: {"challenge":"Запрос возвращает ноль строк, fetch_one выдаёт Err. Как получить осмысленное отсутствие?","answer":"fetch_optional, match Some/None; bind параметры; тест 0 и 1 строки в отдельной БД."},
  rust_add_sqlx_row: {"challenge":"Модель FromRow ожидает поле score, SQL называет его points. Как исправить?","answer":"SELECT points AS score либо #[sqlx(rename=\"points\")], определить nullability Option, тест с NULL и обычным значением."},
};
