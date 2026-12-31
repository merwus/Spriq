import type { ApplicationCase } from './types';

export const javaAddonCases: Record<string, ApplicationCase> = {
  java_add_spring_rest: {"challenge":"REST endpoint неизвестного id выдаёт 200 null. Как исправить?","answer":"ResponseEntity.notFound().build() или domain exception/advice, проверить 404 через MockMvc."},
  java_add_spring_service: {"challenge":"Сервис зависит от репозитория. Почему constructor injection лучше new внутри?","answer":"Контракт виден, можно передать fake/mock в unit test, final dependency; сервис не должен требовать контекст Spring для чистой логики."},
  java_add_hib_entity: {"challenge":"Entity id генерируется при persist/flush по стратегии. Как проверить уникальность business field?","answer":"Уникальное ограничение БД отдельно от surrogate id; тест два одинаковых external id через flush, rollback."},
  java_add_hib_tx: {"challenge":"Метод @Transactional вызывает другой transactional метод того же объекта. Сработает ли proxy для внутреннего вызова?","answer":"Обычно self-invocation не проходит proxy Spring; вынести boundary в отдельный bean или разделить ответственность. Проверить rollback тестом."},
  java_add_kafka_listen: {"challenge":"Listener падает после записи в БД, сообщение доставлено повторно. Что делать?","answer":"Идемпотентность по eventId и согласование ack/offset после успешной записи; проверить duplicate fixture и ошибку."},
  java_add_kafka_send: {"challenge":"KafkaTemplate.send возвращает future. Почему недостаточно вызвать метод и считать событие доставленным?","answer":"Проверять завершение future/exception, broker ack policy, timeout; не сообщать успех при отказе публикации."},
  java_add_junit_test: {"challenge":"assertEquals expected/actual перепутаны. Тест всё равно падает, но чем это плохо?","answer":"Диагностика вводит в заблуждение; соблюдайте порядок expected,actual, полезное сообщение и независимые cases."},
  java_add_junit_throws: {"challenge":"Как проверить, что операция при исключении не изменила состояние?","answer":"Снять expected state перед assertThrows, после проверить assertion состояния отдельно. Проверять нужный тип, не общий Throwable."},
};
