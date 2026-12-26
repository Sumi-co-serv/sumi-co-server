import { useEffect, useMemo, useState } from "react";
import {
  FiArrowLeft, FiArrowRight, FiCalendar, FiClock, FiFilter, FiMapPin,
  FiMonitor, FiSearch, FiBookmark, FiCheck, FiInfo, FiX, FiUsers,
} from "react-icons/fi";
import { Link } from "react-router-dom";
import { PAGES } from "../../../constants/pages";
import {
  addDays, filterSessions, formatDay, HISTORICAL_SESSIONS, isCalendarDate,
  isDraftable, kazakhstanToday, readDrafts, resolveDraft, startOfWeek,
  storeDrafts, weeklySessions,
} from "./scheduleData";
import type { MeetingMode, MentorSession } from "./scheduleData";
import "./mentor-schedule.css";

type View = "week" | "archive";
const DAY_NAMES = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
const plural = (count: number, forms: [string, string, string]) => {
  const tens = count % 100;
  const ones = count % 10;
  return forms[tens >= 11 && tens <= 19 ? 2 : ones === 1 ? 0 : ones >= 2 && ones <= 4 ? 1 : 2];
};

function initials(name: string) {
  return name.split(/\s+/).map((part) => part[0] ?? "").slice(0, 2).join("").toUpperCase();
}
function formatDate(date: string) { return formatDay(date, { day: "numeric", month: "long" }); }
function weekLabel(week: string) {
  const last = addDays(week, 6);
  const sameMonth = week.slice(0, 7) === last.slice(0, 7);
  const first = formatDay(week, sameMonth ? { day: "numeric" } : { day: "numeric", month: "short" });
  return `${first} – ${formatDay(last, { day: "numeric", month: "long", year: "numeric" })}`;
}

function SessionCard({ session, draft, toggleDraft, disabled }: {
  session: MentorSession; draft: boolean; toggleDraft: (session: MentorSession) => void; disabled: boolean;
}) {
  const archived = session.source === "archive";
  const draftable = isDraftable(session);
  return (
    <article className="mentor-session">
      <div className="mentor-session__time">
        <span>{session.start}</span>
        {session.end && <small>до {session.end}</small>}
      </div>
      <div className="mentor-session__main">
        <div className="mentor-session__tags">
          <span className={`mentor-chip mentor-chip--${session.mode}`}>
            {session.mode === "online" ? <FiMonitor size={13} /> : <FiMapPin size={13} />}
            {session.mode === "online" ? "Онлайн" : "Очно"}
          </span>
          <span className="mentor-chip mentor-chip--muted">{archived ? "Архив" : "Шаблон встречи"}</span>
        </div>
        <h3>{session.title}</h3>
        <div className="mentor-session__meta">
          <span className="mentor-avatar" aria-hidden="true">{initials(session.mentor)}</span>
          <span>{session.mentor}</span>
          <span className="mentor-meta-separator" aria-hidden="true" />
          <span>{session.mode === "online" ? "Ссылка не указана" : session.address}</span>
        </div>
        {archived && session.participants !== undefined && (
          <p className="mentor-session__count"><FiUsers aria-hidden="true" /> {session.participants.toLocaleString("ru-RU")} {plural(session.participants, ["участник", "участника", "участников"])} · старые данные</p>
        )}
      </div>
      <div className="mentor-session__action">
        {archived ? <span className="mentor-session__unavailable">Дата прошла</span> : draft ? (
          <button type="button" className="mentor-button mentor-button--saved" onClick={() => toggleDraft(session)} disabled={disabled}>
            <FiCheck aria-hidden="true" /> Черновик сохранён <FiX className="mentor-button__remove" aria-hidden="true" />
            <span className="mentor-visually-hidden">. Удалить черновик</span>
          </button>
        ) : draftable ? (
          <button type="button" className="mentor-button" onClick={() => toggleDraft(session)} disabled={disabled}>
            <FiBookmark aria-hidden="true" /> Сохранить черновик
          </button>
        ) : <span className="mentor-session__unavailable">Дата прошла</span>}
        {!archived && draftable && <small>Не подтверждённая запись</small>}
      </div>
    </article>
  );
}

/** Rendered by both existing schedule routes; uid only scopes local drafts. */
export function MentorSchedule({ uid, initialView = "week" }: { uid: string | null; initialView?: View }) {
  const today = kazakhstanToday();
  const [view, setView] = useState<View>(initialView);
  const [week, setWeek] = useState(() => startOfWeek(today));
  const [day, setDay] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [mentor, setMentor] = useState("");
  const [mode, setMode] = useState<MeetingMode | "all">("all");
  const [draftIds, setDraftIds] = useState<string[]>([]);
  const [draftReady, setDraftReady] = useState(false);
  const [draftOpen, setDraftOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [storageError, setStorageError] = useState("");

  useEffect(() => {
    setDraftReady(false);
    setDraftIds([]);
    setNotice("");
    setStorageError("");
    if (!uid) { setStorageError("Войдите в аккаунт, чтобы сохранять черновики."); return; }
    try {
      setDraftIds(readDrafts(window.localStorage, uid));
      setDraftReady(true);
    } catch {
      setStorageError("Локальное хранилище недоступно — запись не будет сохранена.");
    }
  }, [uid]);

  const sessions = useMemo<readonly MentorSession[]>(() => view === "week" ? weeklySessions(week) : HISTORICAL_SESSIONS, [view, week]);
  const mentors = useMemo(() => Array.from(new Set(sessions.map((item) => item.mentor))).sort((a, b) => a.localeCompare(b)), [sessions]);
  const filtered = useMemo(() => filterSessions(sessions, { query, mentor, mode, day }), [sessions, query, mentor, mode, day]);
  const groups = useMemo(() => {
    const byDate = new Map<string, MentorSession[]>();
    for (const session of filtered) byDate.set(session.date, [...(byDate.get(session.date) ?? []), session]);
    return Array.from(byDate).sort(([a], [b]) => a.localeCompare(b));
  }, [filtered]);
  const savedSessions = useMemo(() => draftIds.map(resolveDraft).filter((item): item is MentorSession => Boolean(item)).sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`)), [draftIds]);

  function selectView(next: View) {
    setView(next); setDay(null); setMentor(""); setMode("all"); setQuery("");
  }
  function changeWeek(next: string) {
    setWeek(startOfWeek(next)); setDay(null);
  }
  function resetFilters() {
    setQuery(""); setMentor(""); setMode("all"); setDay(null);
  }
  function toggleDraft(session: MentorSession) {
    if (!uid || !draftReady) return;
    const already = draftIds.includes(session.id);
    if (!already && !isDraftable(session)) return;
    if (!already && draftIds.length >= 100) {
      setNotice("Сначала удалите лишние черновики (максимум 100).");
      return;
    }
    const next = already ? draftIds.filter((id) => id !== session.id) : [...draftIds, session.id];
    try {
      storeDrafts(window.localStorage, uid, next);
      setDraftIds(next);
      setStorageError("");
      setNotice(already ? "Черновик удалён из этого браузера." : "Черновик сохранён в этом браузере. Ментор не получил заявку.");
    } catch {
      setStorageError("Не удалось изменить черновик: локальное хранилище недоступно.");
    }
  }

  return (
    <section className="mentor-schedule" aria-labelledby="mentor-heading">
      <Link to={PAGES.DASHBOARD.PORTAL} className="mentor-back"><FiArrowLeft aria-hidden="true" /> На главную</Link>
      <header className="mentor-hero">
        <div>
          <div className="mentor-kicker"><FiCalendar aria-hidden="true" /> SUMI-CO / МЕНТОРСТВО</div>
          <h1 id="mentor-heading">График менторов и запись</h1>
          <p>Выбирайте тему, проверяйте время и сохраняйте удобные встречи в личный список.</p>
          <span className="mentor-timezone"><FiClock aria-hidden="true" /> Время Казахстана · UTC+5</span>
        </div>
        <div className="mentor-hero-stat">
          <strong>{HISTORICAL_SESSIONS.length}</strong>
          <span>встреч в архиве</span>
          <div><strong>{draftIds.length}</strong><span>ваших черновиков</span></div>
        </div>
      </header>

      <aside className="mentor-info" role="note">
        <FiInfo aria-hidden="true" /><div><strong>Расписание пока не подключено к серверу записи.</strong>
        <p>Доступны архив и недельный шаблон из прежнего портала. Черновик сохранится только на этом устройстве и не является заявкой или подтверждением встречи.</p></div>
      </aside>

      <div className="mentor-panel">
        <div className="mentor-control-row">
          <div className="mentor-switch" role="group" aria-label="Раздел расписания">
            <button type="button" aria-pressed={view === "week"} onClick={() => selectView("week")}>Недельный шаблон</button>
            <button type="button" aria-pressed={view === "archive"} onClick={() => selectView("archive")}>Архив · 2025</button>
          </div>
          <button type="button" className="mentor-draft-toggle" aria-expanded={draftOpen} onClick={() => setDraftOpen(!draftOpen)}>
            <FiBookmark aria-hidden="true" /> Мои черновики <span>{draftIds.length}</span>
          </button>
        </div>
        {draftOpen && (
          <section className="mentor-draft-list" aria-label="Сохранённые черновики">
            <h2>Мои черновики</h2>
            <p>Только локальные заметки. Они не отправляются ментору.</p>
            {savedSessions.length === 0 ? <p className="mentor-empty-draft">Пока нет сохранённых встреч.</p> : (
              <ul>{savedSessions.map((session) => <li key={session.id}>
                <div><strong>{session.title} · {session.mentor}</strong>
                  <span>{formatDay(session.date, { day: "numeric", month: "long", year: "numeric" })}, {session.start}{session.end ? ` – ${session.end}` : ""}{!isDraftable(session) && " · дата прошла"}</span></div>
                <button type="button" onClick={() => toggleDraft(session)} disabled={!draftReady} aria-label={`Удалить черновик: ${session.title}, ${session.date}, ${session.start}`}><FiX aria-hidden="true" /> Удалить</button>
              </li>)}</ul>
            )}
          </section>
        )}
        {notice && <p className="mentor-notice" role="status">{notice}</p>}
        {storageError && <p className="mentor-storage-error" role="alert">{storageError}</p>}
        {view === "week" ? (
          <div className="mentor-calendar">
            <div className="mentor-calendar__header">
              <div><h2>{weekLabel(week)}</h2><p>Неподтверждённый пример расписания</p></div>
              <div className="mentor-calendar__controls">
                <button type="button" aria-label="Предыдущая неделя" onClick={() => changeWeek(addDays(week, -7))}><FiArrowLeft aria-hidden="true" /></button>
                <button type="button" onClick={() => changeWeek(today)}>Сегодня</button>
                <button type="button" aria-label="Следующая неделя" onClick={() => changeWeek(addDays(week, 7))}><FiArrowRight aria-hidden="true" /></button>
              </div>
            </div>
            <div className="mentor-week" role="group" aria-label="Дни недели">
              {DAY_NAMES.map((name, index) => {
                const date = addDays(week, index);
                const count = sessions.filter((event) => event.date === date).length;
                return <button type="button" key={date} aria-pressed={day === date} aria-current={date === today ? "date" : undefined}
                  onClick={() => setDay(day === date ? null : date)}
                  aria-label={`${formatDay(date, { weekday: "long", day: "numeric", month: "long" })}, ${count} ${plural(count, ["встреча", "встречи", "встреч"])}`}
                  className={day === date ? "is-selected" : ""}>
                  <span>{name}</span><strong>{date.slice(-2).replace(/^0/, "")}</strong>
                  <span className="mentor-week__dots" aria-hidden="true">{Array.from({ length: count }, (_, i) => <i key={i} />)}</span>
                </button>;
              })}
            </div>
            <div className="mentor-calendar__bottom">
              <button type="button" className="mentor-text-button" aria-pressed={!day} onClick={() => setDay(null)}>Показать всю неделю</button>
              <label>Перейти к дате <input type="date" min="1900-01-01" max="2199-12-31" value={day ?? week} onChange={(event) => {
                const date = event.target.value;
                if (isCalendarDate(date)) { setWeek(startOfWeek(date)); setDay(date); }
              }} /></label>
            </div>
            {!sessions.some((session) => isDraftable(session)) && (
              <div className="mentor-week-expired">
                <span>В этом недельном шаблоне все даты уже прошли.</span>
                <button type="button" className="mentor-text-button" onClick={() => changeWeek(addDays(week, 7))}>Следующая неделя <FiArrowRight aria-hidden="true" /></button>
              </div>
            )}
          </div>
        ) : (
          <div className="mentor-archive-heading"><FiCalendar aria-hidden="true" /><div><h2>25 сентября 2025</h2><p>Исторические данные портала. Запись на прошедшие встречи недоступна.</p></div></div>
        )}

        <div className="mentor-filters" aria-label="Фильтры расписания">
          <label className="mentor-search"><FiSearch aria-hidden="true" /><input aria-label="Поиск по теме, ментору или адресу" type="search" placeholder="Поиск по теме, ментору…" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
          <label><span>Ментор</span><select value={mentor} onChange={(event) => setMentor(event.target.value)} aria-label="Ментор"><option value="">Все менторы</option>{mentors.map((name) => <option key={name}>{name}</option>)}</select></label>
          <label><span>Формат</span><select value={mode} onChange={(event) => setMode(event.target.value as MeetingMode | "all")} aria-label="Формат встречи"><option value="all">Все форматы</option><option value="online">Онлайн</option><option value="onsite">Очно</option></select></label>
          <button type="button" className="mentor-reset" onClick={resetFilters}><FiFilter aria-hidden="true" /> Сбросить</button>
        </div>
      </div>

      <div className="mentor-results-title">
        <h2>{view === "week" ? "Встречи недели" : "Прошедшие встречи"}</h2>
        <span aria-live="polite">{filtered.length} {plural(filtered.length, ["встреча", "встречи", "встреч"])}</span>
      </div>
      {groups.length === 0 ? (
        <div className="mentor-empty">
          <FiCalendar aria-hidden="true" />
          <h3>Встречи не найдены</h3>
          <p>Выберите другой день или измените фильтры.</p>
          <button className="mentor-button" type="button" onClick={resetFilters}>Сбросить фильтры</button>
        </div>
      ) : (
        groups.map(([date, events]) => (
          <section className="mentor-day-group" key={date} aria-label={formatDate(date)}>
            <div className="mentor-day-title"><h3>{formatDay(date, { weekday: "long" })}, {formatDate(date)}</h3><span>{events.length} {plural(events.length, ["встреча", "встречи", "встреч"])}</span></div>
            {events.map((session) => <SessionCard key={session.id} session={session} draft={draftIds.includes(session.id)} toggleDraft={toggleDraft} disabled={!draftReady} />)}
          </section>
        ))
      )}
      <p className="mentor-footer-note">Проверьте дату и формат непосредственно у ментора перед участием. Актуальные места и ссылки не подтверждены.</p>
    </section>
  );
}
