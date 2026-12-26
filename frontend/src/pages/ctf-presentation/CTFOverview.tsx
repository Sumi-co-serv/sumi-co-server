import type { CSSProperties } from "react";
import { Link } from "react-router-dom";
import "./ctf-presentation.css";

type Level = { id: string | number; title?: string };
type Props = {
  grouped: Record<string, Level[]>;
  userData: { completed?: number[] } | null;
};

const palette: Record<string, string> = {
  web: "#ef4444",
  osint: "#22c55e",
  crypto: "#0ea5e9",
  sql: "#8247e5",
  geo: "#f59e0b",
};

function isComplete(level: Level, userData: Props["userData"]) {
  return Boolean(userData?.completed?.includes(Number(level.id)));
}

export function CTFOverview({ grouped, userData }: Props) {
  const categories = Object.entries(grouped);
  const allLevels = categories.flatMap(([, levels]) => levels);
  const completedCount = allLevels.filter((level) => isComplete(level, userData)).length;

  return (
    <main className="ctf-overview">
      <div className="ctf-shell">
        <nav className="ctf-nav" aria-label="Навигация CTF">
          <Link to="/portal" className="ctf-back">← Личный кабинет</Link>
          <span className="ctf-kicker">SUMI-CO / PRACTICE</span>
        </nav>

        <header className="ctf-hero">
          <div>
            <p className="ctf-eyebrow"><span aria-hidden="true" /> УЧЕБНАЯ ПЛАТФОРМА</p>
            <h1>CTF Задания</h1>
            <p className="ctf-hero-copy">
              Архив прежних тренировок. Исторический прогресс сохранён, новые проверенные баллы начисляются в CTF 2.0.
            </p>
          </div>
          <div className="ctf-summary">
            <div><strong>{allLevels.length}</strong><span>Заданий</span></div>
            <div><strong>{categories.length}</strong><span>Категорий</span></div>
            <div className="ctf-summary-completed">
              <strong>{completedCount}<small> / {allLevels.length}</small></strong><span>Пройдено</span>
            </div>
          </div>
        </header>

        <div className="ctf-section-intro"><Link to="/ctf" className="ctf-back">← Новая лаборатория CTF 2.0</Link>
        </div>
        <div className="ctf-section-intro">
          <h2>Категории</h2>
          <span>Выберите уровень, чтобы продолжить</span>
        </div>
        {categories.length === 0 && (
          <div className="ctf-empty" role="status">Пока нет заданий для отображения.</div>
        )}
        {categories.map(([category, levels]) => (
          <section className="ctf-category" key={category}
            style={{ "--ctf-accent": palette[category] || "#64748b" } as CSSProperties}>
            <div className="ctf-category-heading">
              <div className="ctf-category-mark" aria-hidden="true" />
              <h3>{category}</h3>
              <span>{levels.filter((level) => isComplete(level, userData)).length} / {levels.length}</span>
            </div>

            <div className="ctf-card-grid">
              {levels.map((level, index) => {
                const completed = isComplete(level, userData);
                return (
                  <Link key={level.id} to={`/ctf/levels/${level.id}`}
                    className={`ctf-level-card${completed ? " ctf-level-card-complete" : ""}`}>
                    <div className="ctf-card-top">
                      <span className="ctf-level-number">{String(index + 1).padStart(2, "0")}</span>
                      <span className={`ctf-state${completed ? " ctf-state-complete" : ""}`}>
                        {completed ? "✓ Пройдено" : "Не пройдено"}
                      </span>
                    </div>
                    <h4>{level.title || `Уровень ${index + 1}`}</h4>
                    <span className="ctf-card-link">Открыть уровень <span aria-hidden="true">↗</span></span>
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
