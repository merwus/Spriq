import { pyAddonLabs } from './pyAddonLabs';
import { pyAddonCases } from './pyAddonCases';
import { tsAddonLabs } from './tsAddonLabs';
import { tsAddonCases } from './tsAddonCases';
import { sqlAddonLabs } from './sqlAddonLabs';
import { sqlAddonCases } from './sqlAddonCases';
import { goAddonLabs } from './goAddonLabs';
import { goAddonCases } from './goAddonCases';
import { rustAddonLabs } from './rustAddonLabs';
import { rustAddonCases } from './rustAddonCases';
import { cppAddonLabs } from './cppAddonLabs';
import { cppAddonCases } from './cppAddonCases';
import { javaAddonLabs } from './javaAddonLabs';
import { javaAddonCases } from './javaAddonCases';
import type { ApplicationCase, AddonLab } from './types';

export const ADDON_LABS: Record<string, AddonLab> = {
  ...pyAddonLabs, ...tsAddonLabs, ...sqlAddonLabs, ...goAddonLabs, ...rustAddonLabs, ...cppAddonLabs, ...javaAddonLabs
};
export const ADDON_CASES: Record<string, ApplicationCase> = {
  ...pyAddonCases, ...tsAddonCases, ...sqlAddonCases, ...goAddonCases, ...rustAddonCases, ...cppAddonCases, ...javaAddonCases
};
