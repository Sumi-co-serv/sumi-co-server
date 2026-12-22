export enum SubLessonItemType {
  TEXT,
  IMAGE,
  VIDEO,
  CODE,
}

export interface ISubLessonItem {
  id: number;
  type: SubLessonItemType;
  text?: string;
  imageUrl?: string;
  videoUrl?: string;
  language?: string;
}

export interface IExercise {
  task: string;
  expected: string;
}

export interface ISubLesson {
  id: number;
  title: string;
  items: ISubLessonItem[];
  minutes?: number;
  exercise?: IExercise;
}

export interface ILesson {
  id: number;
  title: string;
  subLessons: ISubLesson[];
}

export interface ICourse {
  id: number;
  name: string;
  description: string;
  imageUrl: string;
  lessons: ILesson[];
  category?: "Разработка" | "Инфраструктура";
  level?: string;
  skills?: string[];
  resources?: { label: string; url: string }[];
}
