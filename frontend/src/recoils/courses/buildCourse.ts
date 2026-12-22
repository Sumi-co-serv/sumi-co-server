import { ILesson, ISubLesson, SubLessonItemType } from "../../types/course";

export const moduleOf = (id: number, title: string, subLessons: ISubLesson[]): ILesson =>
  ({ id, title, subLessons });

export const section = (
  id: number,
  title: string,
  text: string,
  code: string,
  exercise: string,
  expected: string,
  language = "Терминал",
  minutes = 15,
): ISubLesson => ({
  id,
  title,
  minutes,
  items: [
    { id: 1, type: SubLessonItemType.TEXT, text },
    ...(code ? [{ id: 2, type: SubLessonItemType.CODE, text: code, language }] : []),
  ],
  exercise: { task: exercise, expected },
});
