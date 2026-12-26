import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { db } from "../firebase";
import { getAuth } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import "./ctf-presentation/ctf-presentation.css";

export default function CTFLevelPage() {
  const { id } = useParams<{ id: string }>();
  const [level, setLevel] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [flagInput, setFlagInput] = useState("");
  const [status, setStatus] = useState<"idle" | "correct" | "wrong" | "already">("idle");
  const [failCount, setFailCount] = useState(0);
  const [userData, setUserData] = useState<any>(null);

  // Загрузка задания и данных пользователя
  useEffect(() => {
    (async () => {
      if (!id) return;
      setLoading(true);

      try {
        const ref = doc(db, "ctf_levels", id);
        const snap = await getDoc(ref);
        if (snap.exists()) setLevel({ id, ...snap.data() });
        else setLevel(null);

        const auth = getAuth();
        const user = auth.currentUser;
        if (user) {
          const userRef = doc(db, "users", user.uid);
          const usrSnap = await getDoc(userRef);
          if (usrSnap.exists()) setUserData(usrSnap.data());
          else setUserData(null);
        }
      } catch (error) {
        console.error("Ошибка при загрузке данных:", error);
        setLevel(null);
        setUserData(null);
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  // Legacy archive: answers can be checked as practice, but no client-side
  // points/history writes. Verified scoring is available only in CTF v2.
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!level || !getAuth().currentUser) return;
    if (userData?.completed?.includes(Number(id))) {
      setStatus("already");
      return;
    }
    if (typeof level.flag === "string" && flagInput.trim() === level.flag) {
      setStatus("correct");
    } else {
      setStatus("wrong");
      setFailCount(c => c + 1);
    }
  };

  const getColor = (cat: string) => {
    const palette: Record<string, string> = {
      web: "#ef4444",
      osint: "#22c55e",
      crypto: "#0ea5e9",
      sql: "#8247e5",
      geo: "#f59e0b",
    };
    return palette[cat] || "#64748b";
  };

  if (loading) return <div className="ctf-level-detail-page"><p className="ctf-empty" role="status">Загрузка…</p></div>;
  if (!level) return <div className="ctf-level-detail-page"><p className="ctf-empty" role="status">Уровень не найден</p></div>;

  const isCompleted = userData?.completed?.includes(Number(level.id));

  return (
    <main className="ctf-level-detail-page">
    <div className="ctf-level-detail"
      style={{
        padding: 40,
        maxWidth: 560,
        margin: "0 auto",
        fontFamily: "sans-serif",
        background: "#fff",
        borderRadius: 18,
        boxShadow: "0 4px 32px #0001",
        borderTop: `8px solid ${getColor((level.category || "").toLowerCase())}`,
      }}
    >
      <Link to="/ctf/legacy" style={{ color: "#2563eb", textDecoration: "none" }}>
        ← Назад к списку
      </Link>
      <h2 style={{ marginTop: 20 }}>
        🧩 Уровень {level.id}: {level.title}
      </h2>
      <p role="note" style={{color:"#77540d",background:"#fff5dc",padding:12,borderRadius:8}}>Архив: результат здесь проверяется только для тренировки. Новые баллы начисляются сервером в <Link to="/ctf">CTF 2.0</Link>.</p>
      {level.points && (
        <div style={{ marginBottom: 6, color: "#64748b" }}>
          Архивная стоимость: {level.points} очк.
        </div>
      )}
      <div style={{ marginBottom: 12, fontStyle: "italic", color: "#64748b" }}>
        {level.category && <>Категория: {level.category}</>}
      </div>
      {level.description && (
        <p style={{ marginTop: 0, marginBottom: 18 }}>{level.description}</p>
      )}

      {level.component && (
        <Link
          to={`/ctf/do/${level.component}`}
          style={{
            display: "inline-block",
            margin: "18px 0",
            padding: "10px 22px",
            background: "#f1f5f9",
            borderRadius: 8,
            fontWeight: 500,
            color: "#2563eb",
            textDecoration: "none",
            boxShadow: "0 2px 8px #0001",
          }}
        >
          🔗 Перейти к заданию
        </Link>
      )}

      {!isCompleted && (
        <form onSubmit={handleSubmit} style={{ marginTop: 20 }}>
          <input
            type="text"
            value={flagInput}
            onChange={(e) => setFlagInput(e.target.value)}
            placeholder="Флаг…"
            style={{
              width: "100%",
              padding: 10,
              border: "1px solid #cbd5e1",
              borderRadius: 6,
              marginBottom: 10,
              fontSize: 15,
            }}
          />
          <button
            type="submit"
            style={{
              padding: "10px 24px",
              background: "#2563eb",
              color: "#fff",
              border: "none",
              borderRadius: 6,
              cursor: "pointer",
            }}
          >
            Проверить
          </button>
        </form>
      )}

      {(status === "correct" || isCompleted) && (
        <p style={{ color: "green", marginTop: 12 }}>✓ {isCompleted ? "Уровень ранее пройден." : "Верный ответ (тренировка без начисления баллов)."}</p>
      )}
      {status === "wrong" && (
        <p style={{ color: "red", marginTop: 12 }}>
          ❌ Неверный флаг &nbsp;({failCount})
        </p>
      )}
      {status === "already" && (
        <p style={{ color: "gray", marginTop: 12 }}>⚡ Вы уже проходили этот уровень.</p>
      )}
    </div>
    </main>
  );
}
