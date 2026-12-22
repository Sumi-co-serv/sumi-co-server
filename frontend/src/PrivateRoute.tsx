import { useState, useEffect, ReactNode } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { Navigate, useLocation } from "react-router-dom";
import { auth } from "./firebase";

type AuthStatus = "checking" | "signed-in" | "signed-out" | "error";

function PrivateRoute({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("checking");
  const location = useLocation();

  useEffect(() => {
    return onAuthStateChanged(
      auth,
      (user) => setStatus(user ? "signed-in" : "signed-out"),
      () => setStatus("error"),
    );
  }, []);

  if (status === "checking") return <div role="status" aria-live="polite">Проверяем вход...</div>;
  if (status === "error") return (
    <div role="alert">
      Не удалось проверить вход. Проверьте подключение к интернету и обновите страницу.
      <button type="button" onClick={() => window.location.reload()}>Обновить</button>
    </div>
  );
  if (status === "signed-in") return <>{children}</>;

  return <Navigate to="/login" replace state={{ from: location.pathname + location.search + location.hash }} />;
}

export default PrivateRoute;
