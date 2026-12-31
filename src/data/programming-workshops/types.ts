export interface ApplicationCase {
  challenge: string;
  answer: string;
}

export interface AddonLab extends ApplicationCase { title: string }

export interface LessonWorkshop extends ApplicationCase {
  concept: string;
  example: string;
  result: string;
  pitfall: string;
}
