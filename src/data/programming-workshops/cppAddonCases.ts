import type { ApplicationCase } from './types';

export const cppAddonCases: Record<string, ApplicationCase> = {
  cpp_add_cmake_target: {"challenge":"Почему CXX_STANDARD у одной цели не обязан менять другую цель?","answer":"target_compile_features(target PRIVATE cxx_std_20) локализует требования; PUBLIC у библиотеки распространяет требование потребителям."},
  cpp_add_cmake_lib: {"challenge":"App не линкуется с core. Проверить include недостаточно: что ещё?","answer":"target_link_libraries(app PRIVATE core), реализация функций включена в add_library, видимость include dirs public/private по контракту."},
  cpp_add_asio_io: {"challenge":"io_context.run() вернулся раньше регистрации обработчика. Что делать?","answer":"Зарегистрировать async операцию до run или work_guard; restart после остановленного контекста перед новым run."},
  cpp_add_asio_tcp: {"challenge":"Acceptor закрыт, async_accept callback вызван с error. Что делать с циклом accept?","answer":"Различить operation_aborted, завершить без повторного запуска после shutdown; временную ошибку обработать по политике и логировать."},
  cpp_add_gtest_case: {"challenge":"Строка отличается регистром, EXPECT_EQ сравнивает содержимое std::string. Как проверить C-строки?","answer":"EXPECT_STREQ для const char* (содержимое), EXPECT_EQ для std::string. Добавить отрицательный случай."},
  cpp_add_gtest_float: {"challenge":"expected=0.3, actual=0.1+0.2. Почему точное равенство рискованно?","answer":"IEEE-754 округление; EXPECT_NEAR(actual,expected,epsilon) с epsilon предметной области; отдельно NaN и диапазон."},
  cpp_add_gl_vbo: {"challenge":"VAO хранит связь атрибута с VBO, если буфер unbind после настройки. Когда связь фиксируется?","answer":"При glVertexAttribPointer с текущим GL_ARRAY_BUFFER и VAO; draw с корректным VAO; проверить stride/offset и размер buffer."},
  cpp_add_gl_shader: {"challenge":"Компиляция vertex shader успешна, link failed. Почему?","answer":"Интерфейсы между shader stages могут не совпасть; glGetProgramInfoLog, status отдельно. Не использовать program при ошибочном link."},
};
