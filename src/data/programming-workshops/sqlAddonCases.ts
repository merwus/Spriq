import type { ApplicationCase } from './types';

export const sqlAddonCases: Record<string, ApplicationCase> = {
  sql_add_dbt_stg: {"challenge":"Почему staging выравнивает имя столбцов, но не должна строить агрегат конечного отчёта?","answer":"Staging сохраняет зерно источника и типы; агрегация в mart через ref. Проверить уникальность первичного ключа и сравнить количество исходных строк."},
  sql_add_dbt_mart: {"challenge":"Два score одного ученика: 70 и 90. Как определить KPI «средний балл»?","answer":"AVG по попыткам=80; по ученикам нужно сначала определить единственный балл на ученика; явно фиксировать grain и denominator."},
  sql_add_airflow_inc: {"challenge":"Батчи [day1,day2), [day2,day3). Событие ровно day2 где обрабатывается?","answer":"Только во втором при >=start AND <end; повтор того же интервала идемпотентен."},
  sql_add_airflow_dq: {"challenge":"Пустая таблица даёт COUNT(invalid)=0. Это успех?","answer":"Не обязательно: добавьте COUNT(*)>0 если договор требует данные; SUM nullable следует обработать явно."},
  sql_add_ch_agg: {"challenge":"Два успешных и одна пропущенная строка. Как различить total и known?","answer":"count()=3, count(score)=2, countIf(score>=60) по фактическим успешным. NULL не считать нулём."},
  sql_add_ch_rank: {"challenge":"Две группы имеют одинаковый средний балл. Как стабильно получить верх списка?","answer":"ORDER BY avg DESC, module ASC для top-N; если обе получают одинаковое место, rank только avg, затем итоговая сортировка module."},
  sql_add_bi_kpi: {"challenge":"В отчёте суммарная доля успеха вычисляется как среднее процентов модулей разных размеров. Почему это ошибка?","answer":"Нужна SUM(success)/NULLIF(SUM(eligible),0) с правильным знаменателем, а не невзвешенное AVG долей."},
  sql_add_bi_buckets: {"challenge":"Нужно распределить баллы 0,59,60,100,NULL. Как убедиться, что корзины не перекрываются?","answer":"CASE с упорядоченными порогами, ELSE и отдельным IS NULL; сверить SUM bucket counts с COUNT(*)."},
};
