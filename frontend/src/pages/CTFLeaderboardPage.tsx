import { collection, getDocs } from "firebase/firestore";
import { useEffect, useState } from "react";
import { db } from "../firebase";
import { LeaderboardView } from "./ctf-leaderboard/LeaderboardView";
import { fromLegacyProfile, LeaderboardEntry } from "./ctf-leaderboard/leaderboardData";
import { useLeaderboardViewer } from "./ctf-leaderboard/useLeaderboardViewer";

/** Reusable view for alternate authenticated score sources; this route remains the legacy ranking. */
export default function CTFLeaderboardPage() {
  const viewer = useLeaderboardViewer();
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!viewer.ready) return;
    let active = true;
    setEntries([]);
    setError(null);
    setLoading(true);
    if (!viewer.uid) {
      setError("Войдите в свой аккаунт, чтобы посмотреть результаты.");
      setLoading(false);
      return;
    }
    getDocs(collection(db, "users"))
      .then(snapshot => {
        if (active) setEntries(snapshot.docs.map(item => fromLegacyProfile(item.id, item.data())));
      })
      .catch(() => {
        if (active) setError("Не удалось получить результаты. Проверьте подключение или попробуйте позже.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [viewer.ready, viewer.uid, attempt]);

  return <LeaderboardView
    entries={entries}
    viewer={viewer}
    loading={!viewer.ready || loading}
    error={error}
    onRetry={() => setAttempt(value => value + 1)}
    sourceLabel="CTF · прежние задания"
    sourceNote="Баллы прежнего раздела CTF (Firestore). Они отображаются отдельно и не суммируются с результатами новых заданий."
  />;
}
