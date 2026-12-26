import { CSSProperties, ReactNode, useId, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  avatarEmoji, avatarImage, formatPoints, initialsFor, LeaderboardEntry, LeaderboardViewer,
  legacyProfilePath, rankEntries,
} from "./leaderboardData";
import "./leaderboard.css";

export interface LeaderboardViewProps {
  entries: readonly LeaderboardEntry[];
  viewer?: LeaderboardViewer;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  title?: string;
  sourceLabel?: string;
  sourceNote?: string;
  /** Return a route for a public profile, or null to show a non-interactive participant. */
  profilePath?: (entry: LeaderboardEntry) => string | null;
  backHref?: string;
  backLabel?: string;
}

export function ParticipantAvatar({ entry, viewer, size = "normal" }: {
  entry: LeaderboardEntry;
  viewer?: LeaderboardViewer;
  size?: "normal" | "large" | "profile";
}) {
  const photo = avatarImage(entry, viewer);
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  const emoji = avatarEmoji(entry);
  return (
    <span className={`lb-avatar lb-avatar--${size}`} aria-hidden="true">
      {photo && failedPhoto !== photo
        ? <img src={photo} alt="" onError={() => setFailedPhoto(photo)} decoding="async" />
        : <span>{emoji || initialsFor(entry.name)}</span>}
    </span>
  );
}

function ParticipantLink({ to, className, label, children, style }: {
  to: string | null;
  className: string;
  label: string;
  children: ReactNode;
  style?: CSSProperties;
}) {
  return to
    ? <Link className={className} to={to} aria-label={label} style={style}>{children}</Link>
    : <div className={className} style={style}>{children}</div>;
}

export function LeaderboardView({
  entries, viewer, loading = false, error = null, onRetry,
  title = "Рейтинг участников", sourceLabel = "CTF · соревнования",
  sourceNote, profilePath = legacyProfilePath, backHref = "/ctf", backLabel = "К заданиям",
}: LeaderboardViewProps) {
  const [search, setSearch] = useState("");
  const titleId = useId();
  const searchId = useId();
  const ranked = useMemo(() => rankEntries(entries), [entries]);
  const query = search.trim().toLocaleLowerCase("ru");
  const filtered = query ? ranked.filter(entry => entry.name.toLocaleLowerCase("ru").includes(query)) : ranked;
  const current = ranked.find(entry => entry.uid === viewer?.uid);
  const leaders = ranked.slice(0, 3);
  const leaderPoints = ranked[0]?.points || 0;

  return (
    <section className="lb-page" aria-labelledby={titleId}>
      <div className="lb-shell">
        <div className="lb-nav">
          <Link to={backHref} className="lb-back"><span aria-hidden="true">←</span> {backLabel}</Link>
          <Link to="/portal" className="lb-back lb-back--secondary">Главная ↗</Link>
        </div>
        <div className="lb-hero">
          <div className="lb-hero-copy">
            <p className="lb-eyebrow"><span aria-hidden="true" />{sourceLabel}</p>
            <h1 id={titleId}>{title}</h1>
            <p>Решай задачи, развивай навыки и поднимайся в таблице. Каждая победа приближает к вершине.</p>
          </div>
          {!loading && !error && (
            <dl className="lb-summary">
              <div><dt>Участников</dt><dd>{formatPoints(ranked.length)}</dd></div>
              <div><dt>Твоё место</dt><dd>{current ? "#" + current.rank : "—"}</dd></div>
              <div><dt>Твои баллы</dt><dd>{current ? formatPoints(current.points) : "—"}</dd></div>
            </dl>
          )}
          <span className="lb-hero-decoration" aria-hidden="true">🏆</span>
        </div>

        {sourceNote && <p className="lb-source-note">{sourceNote}</p>}
        {loading ? (
          <div className="lb-state" role="status" aria-live="polite" aria-busy="true">
            <div className="lb-loader" aria-hidden="true"><span /><span /><span /></div>
            <h2>Загружаем рейтинг…</h2><p>Получаем актуальные результаты участников.</p>
          </div>
        ) : error ? (
          <div className="lb-state" role="alert">
            <span className="lb-state-icon" aria-hidden="true">⚠</span>
            <h2>Рейтинг временно недоступен</h2><p>{error}</p>
            {onRetry && <button type="button" className="lb-primary" onClick={onRetry}>Повторить загрузку</button>}
          </div>
        ) : ranked.length === 0 ? (
          <div className="lb-state">
            <span className="lb-state-icon" aria-hidden="true">◎</span>
            <h2>Рейтинг пока пуст</h2><p>Здесь появятся участники, когда станут доступны результаты.</p>
          </div>
        ) : (
          <>
            <div className="lb-section-heading">
              <div><p className="lb-section-kicker">Вершина таблицы</p><h2>Лидеры соревнования</h2></div>
              <span>Топ {leaders.length}</span>
            </div>

            <div className="lb-podium">
              {leaders.map((entry, index) => {
                const isCurrent = entry.uid === viewer?.uid;
                const medal = ["🥇", "🥈", "🥉"][index];
                const path = profilePath(entry);
                return (
                  <ParticipantLink
                    key={entry.uid}
                    to={path}
                    className={`lb-podium-card lb-podium-card--${index + 1}${isCurrent ? " lb-is-current" : ""}`}
                    label={`Место ${entry.rank}. ${entry.name}, ${formatPoints(entry.points)} баллов${path ? ". Профиль участника" : ""}`}
                    style={{ "--lb-delay": `${index * 70}ms` } as CSSProperties}
                  >
                    <span className="lb-podium-rank"><span aria-hidden="true">{medal}</span> Место {entry.rank}</span>
                    <div className="lb-podium-avatar"><ParticipantAvatar entry={entry} viewer={viewer} size="large" /></div>
                    <h3>{entry.name}</h3>
                    {isCurrent && <span className="lb-you">Это ты</span>}
                    <strong className="lb-podium-points">{formatPoints(entry.points)}</strong>
                    <span className="lb-score-caption">баллов</span>
                    <span className="lb-podium-link"> {path ? "Профиль ↗" : "Участник"}</span>
                  </ParticipantLink>
                );
              })}
            </div>

            <div className="lb-panel">
              <div className="lb-panel-heading">
                <div><p className="lb-section-kicker">Полная таблица</p><h2>Все участники</h2></div>
                <div className="lb-search">
                  <label htmlFor={searchId}>Поиск по имени</label>
                  <div><span aria-hidden="true">⌕</span><input id={searchId} value={search} onChange={event => setSearch(event.target.value)} type="search" placeholder="Введите имя" /></div>
                </div>
              </div>
              <p className="lb-count" role="status" aria-live="polite">{query ? `Найдено: ${filtered.length} из ${ranked.length}` : `Участников: ${ranked.length}`} · При равных баллах — по имени</p>
              <div className="lb-headers" aria-hidden="true"><span>Место</span><span>Участник</span><span>Баллы</span><span /></div>
              {filtered.length === 0 && <p className="lb-no-results">По запросу «{search.trim()}» ничего не найдено.</p>}
              <ol className="lb-list">
                {filtered.map((entry, index) => {
                  const isCurrent = entry.uid === viewer?.uid;
                  const percent = leaderPoints > 0 ? Math.min(100, Math.round(entry.points / leaderPoints * 100)) : 0;
                  const path = profilePath(entry);
                  return (
                    <li key={entry.uid}>
                      <ParticipantLink to={path} className={`lb-row${isCurrent ? " lb-is-current" : ""}`}
                        label={`Место ${entry.rank}. ${entry.name}, ${formatPoints(entry.points)} баллов${path ? ". Профиль участника" : ""}`}
                        style={{ "--lb-delay": `${Math.min(index, 10) * 30}ms` } as CSSProperties}>
                        <span className={`lb-rank${entry.rank <= 3 ? " lb-rank--medal" : ""}`}>#{entry.rank}</span>
                        <span className="lb-person"><ParticipantAvatar entry={entry} viewer={viewer} /><span className="lb-person-name"><strong>{entry.name}</strong>{isCurrent && <span className="lb-you">Это ты</span>}</span></span>
                        <span className="lb-row-score"><strong>{formatPoints(entry.points)}</strong><span className="lb-score-bar" aria-hidden="true"><span style={{ width: `${percent}%` }} /></span></span>
                        {path && <span className="lb-row-arrow" aria-hidden="true">↗</span>}
                      </ParticipantLink>
                    </li>
                  );
                })}
              </ol>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
