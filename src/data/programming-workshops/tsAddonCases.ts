import type { ApplicationCase } from './types';

export const tsAddonCases: Record<string, ApplicationCase> = {
  ts_add_react_props: {"challenge":"Пропс disabled необязателен. Убедитесь, что кнопка с disabled=true не вызывает callback, false вызывает один раз.","answer":"Отрисовать component с обработчиком, user.click; expect mock not called/called once. Не мутировать props внутри."},
  ts_add_react_state: {"challenge":"Три обновления setCount(count+1) в одном событии. Почему прибавление может быть 1, а не 3?","answer":"Snapshot старого state; используйте три setCount(c=>c+1), проверить итог +3 и независимое состояние разных экземпляров."},
  ts_add_next_rsc: {"challenge":"Server Component передаёт функцию обычному клиентскому компоненту как prop. Почему проблема?","answer":"Граница сериализации требует сериализуемые props (или специальную server action). UI callback создать в клиентском компоненте, секретные данные оставить серверу."},
  ts_add_next_route: {"challenge":"Route Handler получает JSON с неверным телом. Что проверить в ответе?","answer":"Status 400/422 при обработанной ошибке ввода, не 200; response body структурирован и не содержит stack, успешный POST 201."},
  ts_add_node_http: {"challenge":"Два клиента запрашивают незнакомый URL. Как убедиться, что HTTP обработчик завершается?","answer":"res.writeHead(404,...);res.end(...); тест на отдельном случайном порту, статус/тело, server.close в finally."},
  ts_add_node_events: {"challenge":"Listener отписывается при закрытии объекта. Почему это важно?","answer":"Emitter хранит ссылки; возвращайте cleanup через emitter.off(event,sameHandler) и тестируйте listenerCount до/после."},
  ts_add_nest_controller: {"challenge":"Путь /items/abc принимает числовой id. Как не передать NaN сервису?","answer":"@Param('id',ParseIntPipe) id:number, тест 400 для abc и нормального вызова для 7."},
  ts_add_nest_service: {"challenge":"Контроллер сам создаёт экземпляр Service. Как тестировать без БД?","answer":"constructor(private readonly service:ItemsService) с provider и TestingModule overrideProvider; тест проверяет взаимодействие."},
  ts_add_zod_schema: {"challenge":"Схема числа и type z.infer. Почему TypeScript не проверит JSON сам?","answer":"z.infer создаёт статический тип; parse/safeParse на unknown проверяет runtime; тест \"42\" против z.number() false."},
  ts_add_zod_parse: {"challenge":"Как отличить успешный safeParse от отказа без cast?","answer":"if (result.success) использовать result.data, else result.error.issues. Дискриминирующее поле сужает тип."},
};
