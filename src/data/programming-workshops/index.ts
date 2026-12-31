import { pythonWorkshop } from './python';
import { pythonCases } from './pythonCases';
import { sqlWorkshop } from './sql';
import { sqlCases } from './sqlCases';
import { typescriptWorkshop } from './typescript';
import { typescriptCases } from './typescriptCases';
import { goWorkshop } from './go';
import { goCases } from './goCases';
import { rustWorkshop } from './rust';
import { rustCases } from './rustCases';
import { cppWorkshop } from './cpp';
import { cppCases } from './cppCases';
import { javaWorkshop } from './java';
import { javaCases } from './javaCases';
import type { ApplicationCase, LessonWorkshop } from './types';
import { GAP_WORKSHOPS } from './gapTopics';

export const CORE_WORKSHOPS: Record<string, LessonWorkshop> = {
  ...pythonWorkshop, ...sqlWorkshop, ...typescriptWorkshop, ...goWorkshop, ...rustWorkshop, ...cppWorkshop, ...javaWorkshop, ...GAP_WORKSHOPS
};
export const MASTERY_CASES: Record<string, ApplicationCase> = {
  ...pythonCases, ...sqlCases, ...typescriptCases, ...goCases, ...rustCases, ...cppCases, ...javaCases
};
