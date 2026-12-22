import { FC, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useRecoilValue } from "recoil";
import { coursesRecoilState } from "../../recoils/course";
import { PAGES } from "../../constants/pages";
import "./courses.css";

export const StudentCoursesPage: FC = () => {
  const courses = useRecoilValue(coursesRecoilState);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("Все");
  const filtered = useMemo(() => {
    const search = query.trim().toLocaleLowerCase("ru");
    return courses.filter(c =>
      (category === "Все" || c.category === category)
      && [c.name, c.description, ...(c.skills ?? [])].join(" ").toLocaleLowerCase("ru").includes(search)
    );
  }, [courses, query, category]);
  const lessonsCount = courses.reduce((count, course) => count + course.lessons.reduce((n, lesson) => n + lesson.subLessons.length, 0), 0);
  return (
    <main className="student-courses-page sz-course-page" aria-labelledby="courses-heading">
      <header className="sz-course-intro">
        <div>
          <span className="sz-course-kicker">SUMI / ОБУЧЕНИЕ</span>
          <h1 id="courses-heading">Курсы</h1>
          <p>Выберите направление, изучите короткие уроки и примените знания в практическом задании. Все примеры доступны прямо в учебных материалах.</p>
        </div>
        <div className="sz-course-metrics" aria-label="Содержание каталога">
          <div><strong>{courses.length}</strong><span>направлений</span></div>
          <div><strong>{lessonsCount}</strong><span>уроков</span></div>
        </div>
      </header>
      <div className="sz-course-toolbar">
        <div className="sz-course-filter" aria-label="Фильтр по направлению">
          {["Все", "Разработка", "Инфраструктура"].map(item => (
            <button type="button" key={item} aria-pressed={category === item}
              onClick={() => setCategory(item)}>{item}</button>
          ))}
        </div>
        <label className="sz-course-search">
          <span aria-hidden="true">⌕</span>
          <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Поиск по курсам" aria-label="Поиск по курсам" />
        </label>
      </div>
      <p className="sz-course-result" aria-live="polite">Найдено: {filtered.length} из {courses.length}</p>
      <div className="sz-course-grid">
        {filtered.map(course => {
          const lessonCount = course.lessons.reduce((n, module) => n + module.subLessons.length, 0);
          const minutes = course.lessons.reduce((n, module) => n + module.subLessons.reduce((t, lesson) => t + (lesson.minutes ?? 0), 0), 0);
          return (
            <article className="sz-course-card" key={course.id}>
              <img className="sz-course-cover" src={course.imageUrl} alt="" loading="lazy" width="600" height="244" />
              <div className="sz-course-card-body">
                <div className="sz-course-tags"><span>{course.category ?? "Курс"}</span><span>{course.level ?? "Начальный"}</span></div>
                <h2>{course.name}</h2>
                <p>{course.description}</p>
                <ul className="sz-course-skills" aria-label="Навыки">{course.skills?.map(skill => <li key={skill}>{skill}</li>)}</ul>
                <div className="sz-course-meta">
                  <span>{course.lessons.length} модуля · {lessonCount} уроков</span>
                  {minutes > 0 && <span>≈ {Math.ceil(minutes / 60)} ч</span>}
                </div>
                <Link className="sz-course-action" to={PAGES.DASHBOARD.STUDENTS.COURSE_LESSONS.replace(":lessonId", String(course.id))}>Открыть курс <span aria-hidden="true">→</span></Link>
              </div>
            </article>
          );
        })}
      </div>
      {!filtered.length && <div className="sz-course-empty"><h2>Курсы не найдены</h2><p>Попробуйте изменить запрос или выбрать все направления.</p><button type="button" onClick={() => { setCategory("Все"); setQuery(""); }}>Сбросить фильтр</button></div>}
    </main>
  );
};
