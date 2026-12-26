import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { db } from "../firebase";
import { doc, getDoc } from "firebase/firestore";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { ParticipantAvatar } from "./ctf-leaderboard/LeaderboardView";
import { formatPoints, fromLegacyProfile, LeaderboardEntry, publicNamePart, publicPoints } from "./ctf-leaderboard/leaderboardData";
import { useLeaderboardViewer } from "./ctf-leaderboard/useLeaderboardViewer";

interface HistoryEntry {
  timestamp: string;
  totalPoints: number;
  failedAttempts: number;
  category: string;
}

interface PublicStats {
  entry: LeaderboardEntry;
  history: HistoryEntry[];
}

type StatsState = {
  uid?: string;
  status: "loading" | "missing" | "error" | "ready";
  data?: PublicStats;
};

function toHistory(data: unknown): HistoryEntry[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((item: unknown) => {
    if (!item || typeof item !== "object") return [];
    const row = item as Record<string, unknown>;
    const timestamp = typeof row.timestamp === "string" && Number.isFinite(Date.parse(row.timestamp))
      ? row.timestamp : "";
    return [{
      timestamp,
      totalPoints: publicPoints(row.totalPoints),
      failedAttempts: publicPoints(row.failedAttempts),
      category: publicNamePart(row.category) || "Прочее",
    }];
  });
}

function dateLabel(value: string): string {
  return value ? new Date(value).toLocaleDateString("ru-RU", { day: "2-digit", month: "short" }) : "—";
}

export default function CTFUserStatsPage() {
  const { uid } = useParams<{ uid: string }>();
  const viewer = useLeaderboardViewer();
  const [state, setState] = useState<StatsState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    if (!viewer.ready) return;
    if (!uid || uid.includes("/") || uid.includes("@")) {
      setState({ uid, status: "missing" });
      return;
    }
    if (!viewer.uid) {
      setState({ uid, status: "error" });
      return;
    }
    setState({ uid, status: "loading" });
    getDoc(doc(db, "users", uid))
      .then(snapshot => {
        if (!active) return;
        if (!snapshot.exists()) {
          setState({ uid, status: "missing" });
          return;
        }
        const data = snapshot.data();
        setState({ uid, status: "ready", data: { entry: fromLegacyProfile(snapshot.id, data), history: toHistory(data.history) } });
      })
      .catch(() => { if (active) setState({ uid, status: "error" }); });
    return () => { active = false; };
  }, [uid, viewer.ready, viewer.uid, attempt]);

  const { data, status } = state.uid === uid && viewer.ready ? state : { status: "loading", data: undefined };
  const history = data?.history;
  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of history || []) counts.set(entry.category, (counts.get(entry.category) || 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ru"));
  }, [history]);
  const failed = history?.reduce((sum, row) => Math.min(Number.MAX_SAFE_INTEGER, sum + row.failedAttempts), 0) || 0;
  const success = history?.length || 0;
  const attempts = failed + success;
  const correctPercent = attempts > 0 ? Math.round(success / attempts * 100) : 0;

  return (
    <section className="lb-page" aria-label="Профиль участника CTF">
      <div className="lb-shell">
        <div className="lb-nav">
          <Link to="/ctf/legacy/leaderboard" className="lb-back"><span aria-hidden="true">←</span> К рейтингу</Link>
          <Link to="/portal" className="lb-back lb-back--secondary">Главная ↗</Link>
        </div>
        {status === "loading" ? (
          <div className="lb-state" role="status" aria-busy="true"><h2>Загружаем профиль…</h2></div>
        ) : status === "missing" ? (
          <div className="lb-state"><h2>Участник не найден</h2><p>Вернитесь к рейтингу и выберите другого участника.</p><Link className="lb-primary" to="/ctf/legacy/leaderboard">К рейтингу</Link></div>
        ) : status === "error" ? (
          <div className="lb-state" role="alert"><h2>Профиль недоступен</h2><p>Не удалось получить данные участника.</p><button type="button" className="lb-primary" onClick={() => setAttempt(value => value + 1)}>Попробовать снова</button></div>
        ) : data && (
          <>
            <div className="lb-profile-hero">
              <ParticipantAvatar entry={data.entry} viewer={viewer} size="profile" />
              <div>
                <h1>{data.entry.name}</h1>
                <p>Участник соревнований · прежний раздел CTF</p>
                {data.entry.uid === viewer.uid && <span className="lb-you">Это ты</span>}
              </div>
              <dl className="lb-profile-metrics">
                <div><dt>Баллы</dt><dd>{formatPoints(data.entry.points)}</dd></div>
                <div><dt>Записей в истории</dt><dd>{formatPoints(success)}</dd></div>
              </dl>
            </div>
            {success === 0 ? (
              <div className="lb-state"><span className="lb-state-icon" aria-hidden="true">↗</span><h2>История решений пока отсутствует</h2><p>Сохранённые баллы показаны выше. История появится после сохранения результатов.</p></div>
            ) : (
              <div className="lb-profile-charts">
                <div className="lb-profile-chart lb-profile-chart--wide">
                  <h2>Динамика баллов</h2>
                  <ResponsiveContainer width="100%" height={260}>
                    <LineChart data={history}>
                      <XAxis dataKey="timestamp" tickFormatter={dateLabel} tick={{ fontSize: 11 }} minTickGap={20} />
                      <YAxis tickFormatter={formatPoints} tick={{ fontSize: 11 }} allowDecimals={false} width={65} />
                      <Tooltip labelFormatter={value => dateLabel(String(value))} formatter={value => [formatPoints(Number(value)), "Баллы"]} />
                      <Line type="monotone" dataKey="totalPoints" stroke="#315b97" strokeWidth={3} dot={{ r: 3 }} isAnimationActive={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                <div className="lb-profile-chart">
                  <h2>Попытки в сохранённой истории</h2>
                  <p>Успешно: <strong>{formatPoints(success)}</strong></p>
                  <p>Ошибки: <strong>{formatPoints(failed)}</strong></p>
                  <p>Доля успешных: <strong>{correctPercent}%</strong></p>
                  <div className="lb-category-track" aria-hidden="true"><span style={{ width: `${correctPercent}%` }} /></div>
                </div>
                <div className="lb-profile-chart">
                  <h2>Категории</h2>
                  <ul className="lb-category-list">
                    {categories.map(([name, count]) => <li className="lb-category-item" key={name}>
                      <span>{name}</span><strong>{count}</strong>
                      <span className="lb-category-track" aria-hidden="true"><span style={{ width: `${count / success * 100}%` }} /></span>
                    </li>)}
                  </ul>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
