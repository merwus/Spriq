export interface PlacementItem { prompt: string; right: string; alternative: string; other: string; explanation: string }
export const placementAdditions: Record<string, Record<string, PlacementItem>> = {
  "de": {
    "A0": {
      "prompt": "Sie ___ im Kurs. (Вы на занятии; вежливое обращение.)",
      "right": "sind",
      "alternative": "seid",
      "other": "bist",
      "explanation": "Вежливое Sie требует sind вне зависимости от числа собеседников."
    },
    "A1": {
      "prompt": "Что означает Der Laden ist bis sechs geöffnet?",
      "right": "Магазин открыт до шести.",
      "alternative": "Магазин откроется после шести.",
      "other": "Магазин закрыт ровно шесть дней.",
      "explanation": "Bis указывает предел периода работы."
    },
    "A2": {
      "prompt": "Wir ___ mit dem Zug nach Bonn gefahren.",
      "right": "sind",
      "alternative": "haben",
      "other": "wurden",
      "explanation": "Fahren со сменой места в этом непереходном употреблении образует Perfekt с sein."
    },
    "B1": {
      "prompt": "Закончите Ich rufe an, weil …",
      "right": "mein Termin ausfällt.",
      "alternative": "fällt mein Termin aus.",
      "other": "mein Termin ausfallen.",
      "explanation": "У отделяемого глагола в придаточном личная форма и приставка объединяются и замыкают предложение."
    },
    "B2": {
      "prompt": "Что означает Die Unterlagen hätten früher eintreffen müssen?",
      "right": "Документы должны были прийти раньше, но этого не произошло вовремя.",
      "alternative": "Они наверняка придут завтра.",
      "other": "Они уже пришли досрочно.",
      "explanation": "Konjunktiv II Vergangenheit с müssen ретроспективно описывает нереализованное ожидание."
    },
    "C1": {
      "prompt": "Как отделить неподтверждённое сообщение от установленного факта?",
      "right": "Nach Angaben des Betreibers sei die Störung behoben.",
      "alternative": "Die Störung ist nachweislich und zweifelsfrei behoben.",
      "other": "Wir haben die Behebung selbst geprüft.",
      "explanation": "Атрибуция и Konjunktiv I маркируют чужое сообщение, не добавляя независимой проверки."
    }
  },
  "fr": {
    "A0": {
      "prompt": "Nous ___ au cours de français.",
      "right": "sommes",
      "alternative": "êtes",
      "other": "suis",
      "explanation": "Подлежащее nous требует sommes, тогда как êtes соответствует vous."
    },
    "A1": {
      "prompt": "Выберите естественную просьбу о литре молока.",
      "right": "Un litre de lait, s’il vous plaît.",
      "alternative": "Un litre le lait, s’il vous plaît.",
      "other": "Un litre des lait, s’il vous plaît.",
      "explanation": "После единицы объёма продукт присоединяется через de."
    },
    "A2": {
      "prompt": "Замена дополнения: Tu prends les clés ? Oui, je ___ prends.",
      "right": "les",
      "alternative": "leur",
      "other": "y",
      "explanation": "Prendre принимает прямое дополнение; les заменяет предметы во множественном числе."
    },
    "B1": {
      "prompt": "Что означает Quand je suis arrivé, ils dînaient ?",
      "right": "В момент моего прихода они ужинали.",
      "alternative": "Они поужинали только после моего отъезда.",
      "other": "Я пришёл именно потому, что ужин закончился.",
      "explanation": "Passé composé фиксирует приход на фоне уже идущего ужина в imparfait."
    },
    "B2": {
      "prompt": "Complétez : Bien que le délai ___ court, le dossier est prêt.",
      "right": "soit",
      "alternative": "être",
      "other": "sera",
      "explanation": "После bien que в данном уступительном придаточном употребляется subjonctif."
    },
    "C1": {
      "prompt": "Какой вариант не приписывает автору согласие с чужой гипотезой?",
      "right": "Selon l’équipe, cette mesure aurait contribué au résultat.",
      "alternative": "Cette mesure explique assurément tout le résultat.",
      "other": "Nous avons démontré que cette mesure suffit à elle seule.",
      "explanation": "Указание источника и conditionnel оставляют причинную связь версией команды."
    }
  },
  "es": {
    "A0": {
      "prompt": "Выберите вопрос о фамилии.",
      "right": "¿Cuál es tu apellido?",
      "alternative": "¿Dónde está tu mochila?",
      "other": "¿Cuántos años tienes?",
      "explanation": "Apellido — фамилия, а не место или возраст."
    },
    "A1": {
      "prompt": "A mis hermanos les ___ los domingos tranquilos.",
      "right": "gustan",
      "alternative": "gusta",
      "other": "gusto",
      "explanation": "Форма gustar согласуется с los domingos во множественном числе."
    },
    "A2": {
      "prompt": "Ayer, mientras yo cocinaba, alguien ___ a la puerta.",
      "right": "llamó",
      "alternative": "llamará",
      "other": "llamar",
      "explanation": "Разовый стук воспринимается как событие на фоне готовки; здесь нужен indefinido."
    },
    "B1": {
      "prompt": "Что обозначает para в Necesito el informe para el jueves ?",
      "right": "Крайний срок",
      "alternative": "Причину задержки",
      "other": "Маршрут доставки",
      "explanation": "С датой para может задавать срок, к которому нужен результат."
    },
    "B2": {
      "prompt": "Buscamos a alguien que ___ traducir este texto; aún no conocemos a nadie.",
      "right": "pueda",
      "alternative": "pudo",
      "other": "poder",
      "explanation": "Нужный исполнитель ещё не найден; в относительной части требуется subjuntivo."
    },
    "C1": {
      "prompt": "Как передать опасение без утверждения причины как факта?",
      "right": "Cabe la posibilidad de que el cambio haya influido.",
      "alternative": "El cambio fue sin duda la única causa.",
      "other": "Nadie puede cuestionar el efecto del cambio.",
      "explanation": "Cabe la posibilidad указывает на гипотезу, а не на доказательство исключительной причины."
    }
  },
  "zh": {
    "HSK 1": {
      "prompt": "Как спросить, есть ли у человека книга?",
      "right": "你有书吗？",
      "alternative": "你是书吗？",
      "other": "你叫什么？",
      "explanation": "有 выражает наличие, 吗 превращает утверждение в общий вопрос."
    },
    "HSK 2": {
      "prompt": "昨天下午我___去商店。 Выберите обычное отрицание совершившегося похода.",
      "right": "没",
      "alternative": "别",
      "other": "正在",
      "explanation": "Для отрицания действия в прошлом используется 没(有); 别 употребляется в запретах, 正在 — для процесса."
    },
    "HSK 3": {
      "prompt": "这件衣服比那件衣服贵十块钱。 Что дороже?",
      "right": "Эта вещь, на десять юаней.",
      "alternative": "Та вещь, на десять юаней.",
      "other": "Они стоят по десять юаней.",
      "explanation": "Слева от 比 стоит более дорогая вещь; сумма после 贵 обозначает разницу."
    },
    "HSK 4": {
      "prompt": "Что подчёркивается в 只有提前预约，才能参观 ?",
      "right": "Предварительная запись необходима для посещения.",
      "alternative": "Запись необязательна.",
      "other": "Любая заявка гарантирует приём сегодня.",
      "explanation": "只有…才… формулирует необходимое условие. Это не обещание приёма в конкретный день."
    },
    "HSK 5": {
      "prompt": "Что означает 通知已发出，并不意味着大家都看到了 ?",
      "right": "Отправка уведомления не доказывает, что его все прочли.",
      "alternative": "Уведомление ещё не отправили.",
      "other": "Все подтвердили получение.",
      "explanation": "并不意味着 отделяет исходный факт от необоснованного следствия."
    },
    "HSK 6": {
      "prompt": "Как выразить предварительное, а не окончательное суждение?",
      "right": "在缺乏对照资料的情况下，这一判断只能视为初步推测。",
      "alternative": "证据确凿，不容置疑。",
      "other": "现有记录已经排除了其他一切可能。",
      "explanation": "只能视为初步推测 прямо ограничивает статус вывода из-за нехватки сравнительных данных."
    }
  }
};
