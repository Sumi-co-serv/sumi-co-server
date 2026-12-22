import { FC, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useRecoilValue } from "recoil";
import { coursesRecoilState } from "../../recoils/course";
import { ICourse, ISubLessonItem, SubLessonItemType } from "../../types/course";
import { PAGES } from "../../constants/pages";
import "./courses.css";

const LessonBlock: FC<{ item: ISubLessonItem }> = ({ item }) => {
  const [copyStatus, setCopyStatus] = useState("");
  if (item.type === SubLessonItemType.TEXT) return <p className="sz-lesson-text">{item.text}</p>;
  if (item.type === SubLessonItemType.IMAGE && item.imageUrl) return <img className="sz-lesson-image" src={item.imageUrl} alt="Иллюстрация к уроку" />;
  if (item.type === SubLessonItemType.VIDEO && item.videoUrl) return <a href={item.videoUrl} target="_blank" rel="noopener noreferrer">Открыть видео (внешний ресурс)</a>;
  if (item.type === SubLessonItemType.CODE) return (
    <div className="sz-code">
      <div className="sz-code-bar"><span>{item.language ?? "Пример"}</span>
        <button type="button" onClick={async () => {
          try {
            await navigator.clipboard.writeText(item.text ?? "");
            setCopyStatus("Скопировано");
          } catch {
            setCopyStatus("Выделите код вручную");
          }
        }}>Копировать</button></div>
      <pre><code>{item.text}</code></pre>
      <span className="sz-code-status" role="status">{copyStatus}</span>
    </div>
  );
  return null;
};

const CourseContent: FC<{ course: ICourse }> = ({ course }) => {
  const allLessons = course.lessons.flatMap(module => module.subLessons.map(lesson => ({ module, lesson, key: `${module.id}-${lesson.id}` })));
  const [selected, setSelected] = useState(0);
  const [completed, setCompleted] = useState<Set<string>>(new Set());
  const current = allLessons[selected];
  const progress = allLessons.length ? Math.round(completed.size / allLessons.length * 100) : 0;

  if (!current) return <div className="sz-course-empty">Материалы курса ещё готовятся.</div>;

  return (
    <main className="student-course-lessons sz-course-page">
      <Link className="sz-course-back" to={PAGES.DASHBOARD.STUDENTS.COURSES}>← Все курсы</Link>
      <header className="sz-course-detail-intro">
        <img src={course.imageUrl} alt="" width="600" height="244" />
        <div>
          <span className="sz-course-kicker">{course.category ?? "Курс"} / {course.level ?? "Начальный"}</span>
          <h1>{course.name}</h1>
          <p>{course.description}</p>
          <div className="sz-course-progress">
            <span>Выполнено за текущий сеанс: {completed.size} / {allLessons.length} ({progress}%)</span>
            <progress value={completed.size} max={allLessons.length} aria-label="Прогресс за текущий сеанс" />
          </div>
        </div>
      </header>
      <div className="sz-lesson-grid">
        <nav className="sz-lesson-outline" aria-label="Содержание курса">
          <h2>Содержание</h2>
          {course.lessons.map(module => <section key={module.id}>
            <h3>{module.title}</h3>
            {module.subLessons.map(lesson => {
              const key = `${module.id}-${lesson.id}`;
              const index = allLessons.findIndex(item => item.key === key);
              return <button type="button" key={key} aria-current={selected === index ? "step" : undefined}
                className={selected === index ? "is-current" : ""}
                onClick={() => setSelected(index)}>
                <span aria-hidden="true">{completed.has(key) ? "✓" : String(index + 1).padStart(2,"0")}</span>{lesson.title}
              </button>;
            })}
          </section>)}
        </nav>
        <article className="sz-lesson-content" key={current.key}>
          <span className="sz-course-kicker">Урок {selected + 1} из {allLessons.length} · ≈ {current.lesson.minutes ?? 15} мин</span>
          <h2>{current.lesson.title}</h2>
          {current.lesson.items.map(item => <LessonBlock key={item.id} item={item}/>)}
          {current.lesson.exercise && <section className="sz-lesson-practice">
            <span className="sz-course-kicker">ПРАКТИКА</span>
            <h3>Попробуйте самостоятельно</h3>
            <p>{current.lesson.exercise.task}</p>
            <details><summary>Самопроверка: ожидаемый результат</summary><p>{current.lesson.exercise.expected}</p></details>
            <label className="sz-lesson-check">
              <input type="checkbox" checked={completed.has(current.key)} onChange={e => {
                const checked = e.target.checked;
                setCompleted(previous => { const next = new Set(previous); checked ? next.add(current.key) : next.delete(current.key); return next; });
              }} />
              Задание выполнено (самооценка)
            </label>
          </section>}
          <div className="sz-lesson-actions">
            <button type="button" onClick={() => setSelected(index => index - 1)} disabled={selected === 0}>← Назад</button>
            {selected < allLessons.length - 1
              ? <button type="button" onClick={() => setSelected(index => index + 1)}>Следующий урок →</button>
              : <Link to={PAGES.DASHBOARD.STUDENTS.COURSES}>К списку курсов →</Link>}
          </div>
          {course.resources && <section className="sz-lesson-resources">
            <h3>Дополнительные материалы</h3>
            <ul>{course.resources.map(resource => <li key={resource.url}><a href={resource.url} target="_blank" rel="noopener noreferrer">{resource.label} ↗</a></li>)}</ul>
            <p>Ссылки открываются отдельно и требуют интернета. Прогресс текущего сеанса не синхронизируется с профилем.</p>
          </section>}
        </article>
      </div>
    </main>
  );
};

export const StudentCourseLessons: FC = () => {
  const { lessonId } = useParams();
  const courses = useRecoilValue(coursesRecoilState);
  const course = courses.find(item => String(item.id) === lessonId);
  if (!course) return <main className="sz-course-page"><div className="sz-course-empty">
    <h1>Курс не найден</h1><p>Возможно, ссылка устарела.</p>
    <Link className="sz-course-action" to={PAGES.DASHBOARD.STUDENTS.COURSES}>Все курсы →</Link>
  </div></main>;
  return <CourseContent key={course.id} course={course}/>;
};
