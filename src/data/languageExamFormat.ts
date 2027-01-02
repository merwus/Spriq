/** Timing/section metadata only. The bank contains independently authored practice. */
import type { ExamKind } from './examCatalog.ts';

export const LANGUAGE_EXAM_SUBJECTS={
  english:{name:'Английский',locale:'en-GB'},
  german:{name:'Немецкий',locale:'de-DE'},
  french:{name:'Французский',locale:'fr-FR'},
  spanish:{name:'Испанский',locale:'es-ES'},
  chinese:{name:'Китайский',locale:'zh-CN'},
} as const;
export type LanguageExamSubject=keyof typeof LANGUAGE_EXAM_SUBJECTS;
export interface ExamLanguageFormat {
  locale:string; writtenTasks:number; oralTasks:number; writtenMinutes:number; oralMinutes:number; writtenMax:number; oralMax:number;
  sections:readonly {label:string;from:number;to:number;goal:string}[];
}
const section=(label:string,from:number,to:number,goal:string)=>({label,from,to,goal});
const listening=(to:number)=>section('Аудирование',1,to,'Слушайте учебные записи, выделяйте смысл и конкретные детали.');
const reading=(from:number,to:number)=>section('Чтение',from,to,'Соотносите тексты, находите информацию и смысловые связи.');
const grammar=(from:number,to:number,zh=false)=>section(zh?'Грамматика, лексика и иероглифика':'Грамматика и лексика',from,to,'Тренируйте языковые формы, лексику и выбор слова по контексту.');
const written=(from:number,to:number)=>section('Письменная речь',from,to,'Составьте самостоятельный ответ и проверьте его по критериям.');
const spoken=(from:number,to:number)=>section('Говорение',from,to,'Произнесите ответ вслух. Баллы за содержание и произношение выставляет человек.');
const ege={writtenTasks:38,oralTasks:4,writtenMinutes:190,oralMinutes:17,writtenMax:62,oralMax:20,
 sections:[listening(9),reading(10,18),grammar(19,36),written(37,38),spoken(39,42)]};
const oge={writtenTasks:35,oralTasks:3,writtenMinutes:120,oralMinutes:15,writtenMax:53,oralMax:15,
 sections:[listening(11),reading(12,19),grammar(20,34),written(35,35),spoken(36,38)]};
const chinese={writtenTasks:29,oralTasks:3,writtenMinutes:180,oralMinutes:14,writtenMax:60,oralMax:20,
 sections:[listening(9),reading(10,14),grammar(15,27,true),written(28,29),spoken(30,32)]};
export function getLanguageExamFormat(exam:ExamKind,subject:string):ExamLanguageFormat|undefined{
  if(!Object.prototype.hasOwnProperty.call(LANGUAGE_EXAM_SUBJECTS,subject)||subject==='chinese'&&exam==='oge')return undefined;
  return {locale:LANGUAGE_EXAM_SUBJECTS[subject as LanguageExamSubject].locale,...(subject==='chinese'?chinese:exam==='ege'?ege:oge)};
}
export function languageExamLocale(subject:string):string|undefined {
  return Object.prototype.hasOwnProperty.call(LANGUAGE_EXAM_SUBJECTS,subject)?LANGUAGE_EXAM_SUBJECTS[subject as LanguageExamSubject].locale:undefined;
}
