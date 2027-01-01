import type { EgeSourceLink } from './egeCatalog.ts';

type Exam = 'ege' | 'oge';
const official = {
  ege: [
    {id:'fipi_bank_2027',name:'ФИПИ · открытый банк ЕГЭ',url:'https://fipi.ru/ege/otkrytyy-bank-zadaniy-ege'},
    {id:'fipi_published_2026',name:'ФИПИ · открытые КИМ 2026',url:'https://fipi.ru/ege/otkrytyy-bank-zadaniy-ege/otkrytyye-varianty-kim-ege'},
    {id:'umschool_ege_2027',name:'Умскул · пробники по предметам',url:'https://umschool.one/promotions/probnik-ege'},
    {id:'foxford_catalog',name:'Фоксфорд · каталог пробников (разные годы)',url:'https://foxford.ru/catalog/trial-exams'},
  ],
  oge: [
    {id:'fipi_bank_2027',name:'ФИПИ · открытый банк ОГЭ',url:'https://fipi.ru/oge/otkrytyy-bank-zadaniy-oge'},
    {id:'umschool_oge_2027',name:'Умскул · пробники по предметам',url:'https://umschool.one/promotions/probnik-oge'},
    {id:'foxford_catalog',name:'Фоксфорд · каталог пробников (разные годы)',url:'https://foxford.ru/catalog/trial-exams'},
  ],
} satisfies Record<Exam,EgeSourceLink[]>;
const perSubject:Record<string,EgeSourceLink[]> = {
  'ege:math_prof':[
    {id:'mathege_prof_bank',name:'Открытый банк · профильная математика (краткие)',url:'https://prof.mathege.ru/'},
    {id:'yandex_math_2027',name:'Яндекс Учебник · тренажёр математики',url:'https://education.yandex.ru/ege/math-prof'},
  ],
  'ege:math_base':[
    {id:'mathege_base_bank',name:'Открытый банк · базовая математика',url:'https://base.mathege.ru/'},
  ],
  'ege:informatics':[
    {id:'polyakov_ege_generator',name:'К. Поляков · генератор ЕГЭ',url:'https://kpolyakov.spb.ru/school/ege/generate.htm'},
    {id:'yandex_inf_2027',name:'Яндекс Учебник · тренажёр информатики',url:'https://education.yandex.ru/ege/inf'},
  ],
  'oge:math':[
    {id:'mathexam_oge_2027',name:'MathExam · пробники ОГЭ 2027',url:'https://mathexam.space/oge/variants/2027/'},
  ],
  'oge:informatics':[
    {id:'itege_oge_2027',name:'IT ЕГЭ · 24 пробника ОГЭ',url:'https://itege.ru/varianty/oge/'},
    {id:'polyakov_oge_generator',name:'К. Поляков · генератор (в т. ч. прошлых лет)',url:'https://kpolyakov.spb.ru/school/oge/generate.htm'},
  ],
  'ege:english':[
    {id:'fipi_english_training',name:'ФИПИ · комплекты английского 2026',url:'https://doc.fipi.ru/navigator-podgotovki/navigator-ege/2026/aja-tren.pdf'},
    {id:'foxford_english_trials',name:'Фоксфорд · пробники английского (разные годы)',url:'https://foxford.ru/catalog/trial-exams/angliyskiy-yazyk/ege'},
  ],
};
/** Only external links, never claim exams on these sites are authored by SPRIQ or import them without permission. */
export function additionalExamSources(exam:Exam,subjectId:string):EgeSourceLink[] {
  return [...official[exam],...(perSubject[exam+':'+subjectId]??[])];
}
