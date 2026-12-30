/**
 * Безопасное преобразование базового и среднего TypeScript-кода в JavaScript
 * с сохранением строковых литералов, шаблонных строк и комментариев.
 * Обрабатывает: interface, type, generic-параметры, модификаторы доступа,
 * readonly, аннотации типов переменных/параметров/возврата, as Type, satisfies, enum.
 */

export function transpileTypeScriptToJs(source: string): string {
  // 1. Временно защищаем строковые литералы и комментарии
  const saved: string[] = [];
  const mask = (text: string) => {
    const idx = saved.push(text) - 1;
    return `\u0000S${idx}\u0000`;
  };

  let code = source.replace(
    /\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`/g,
    (m) => mask(m),
  );

  // 2. Удаляем export type / import type и обычные import/export (для автономного sandbox)
  code = code.replace(/^\s*import\s+type\b[^;\n]*;?\s*$/gm, '');
  code = code.replace(/^\s*import\s+[^;\n]*from\s+\u0000S\d+\u0000\s*;?\s*$/gm, '');
  code = code.replace(/^\s*export\s+type\b[\s\S]*?(?:;|(?=\n\s*(?:export|const|let|var|function|class|interface|type|enum|\n|$)))/gm, '');

  // 3. Удаляем блоки interface { ... } (с учётом вложенных фигурных скобок)
  code = stripNamedBlocks(code, /^\s*(?:export\s+)?interface\s+[A-Za-z_$][\w$]*(?:<[^>{]*>)?(?:\s+extends\s+[^{]+)?\s*\{/m);

  // 4. Преобразуем простые числовые/строковые enum в объекты JS
  code = code.replace(
    /\b(?:export\s+)?(?:const\s+)?enum\s+([A-Za-z_$][\w$]*)\s*\{([^}]*)\}/g,
    (_, name: string, body: string) => {
      let auto = 0;
      const entries: string[] = [];
      for (const raw of body.split(',')) {
        const part = raw.trim();
        if (!part) continue;
        const eq = part.indexOf('=');
        if (eq === -1) {
          entries.push(`${part}: ${auto++}`);
        } else {
          const k = part.slice(0, eq).trim();
          const v = part.slice(eq + 1).trim();
          entries.push(`${k}: ${v}`);
          if (/^-?\d+$/.test(v)) auto = Number(v) + 1;
        }
      }
      return `const ${name} = { ${entries.join(', ')} };`;
    },
  );

  // 5. Удаляем объявления type X = ...;
  code = code.replace(/^\s*(?:export\s+)?type\s+[A-Za-z_$][\w$]*(?:<[^>=]*>)?\s*=\s*[^;\n]+;?\s*$/gm, '');

  // 6. Убираем implements ..., generic-параметры у функций/классов и модификаторы доступа
  code = code.replace(/\s+implements\s+[A-Za-z_$][\w$<>,\s.]*(?=\{)/g, ' ');
  code = code.replace(/\b(?:public|private|protected|readonly|override|declare)\s+/g, '');
  code = code.replace(/\b(function\s+[A-Za-z_$][\w$]*)\s*<[^<>]+>\s*\(/g, '$1(');
  code = code.replace(/\b(class\s+[A-Za-z_$][\w$]*)\s*<[^<>]+>/g, '$1');

  // 7. Убираем export перед обычными объявлениями
  code = code.replace(/^\s*export\s+(?:default\s+)?(?=(?:async\s+)?(?:function|class|const|let|var)\b)/gm, '');

  // 8. Убираем type assertions: `as const`, `as SomeType`, `satisfies SomeType`
  code = code.replace(/\s+as\s+(?:const|[A-Za-z_$][\w$.<>\[\]|&\s]*?)(?=[;,)\]}\n]|$)/g, '');
  code = code.replace(/\s+satisfies\s+[A-Za-z_$][\w$.<>\[\]|&\s]*?(?=[;,)\]}\n]|$)/g, '');

  // 9. Убираем return types и parameter types (аккуратно, не трогая тернарники и объектные литералы)
  code = code.replace(/\)\s*:\s*(?:readonly\s+)?[A-Za-z_$][\w$.<>\[\]|&\s{}?,]*(?=\s*(?:\{|=>|;))/g, ')');
  code = code.replace(
    /\b(const|let|var)\s+([A-Za-z_$][\w$]*)\s*:\s*[A-Za-z_$][\w$.<>\[\]|&\s{}?,]*(?=\s*=)/g,
    '$1 $2',
  );
  // Аннотации параметров внутри скобок: (a: number, b?: string = 'x')
  code = code.replace(
    /(\(|,\s*)([A-Za-z_$][\w$]*)\??\s*:\s*(?:[A-Za-z_$][\w$.<>\[\]|&\s'"]*|\{[^}]*\})(?=\s*(?:[,)=]|$))/g,
    '$1$2',
  );
  // Убираем non-null assertion `x!` перед точкой/скобкой/запятой
  code = code.replace(/([A-Za-z0-9_$\])])!(?=[.\[,);])/g, '$1');

  // 10. Возвращаем защищённые строки и комментарии
  code = code.replace(/\u0000S(\d+)\u0000/g, (_, idx: string) => saved[Number(idx)] ?? '');

  return code;
}

function stripNamedBlocks(input: string, headerRe: RegExp): string {
  let out = input;
  let guard = 0;
  while (guard++ < 100) {
    const m = headerRe.exec(out);
    if (!m || m.index === undefined) break;
    const openBrace = out.indexOf('{', m.index);
    if (openBrace === -1) break;
    let depth = 1;
    let i = openBrace + 1;
    while (i < out.length && depth > 0) {
      if (out[i] === '{') depth++;
      else if (out[i] === '}') depth--;
      i++;
    }
    out = out.slice(0, m.index) + out.slice(i);
  }
  return out;
}
