import { FC } from "react";
import { Outlet } from "react-router-dom";
import { useSyncUser } from "../hooks/useSyncUser";

import { Header } from "../components/Header.tsx";
import { Footer } from "../components/Footer.tsx";
import { ChatButtonFixed } from "../components/chat/ChatButtonFixed.tsx";
import { ChatSidebar } from "../components/chat/ChatSidebar.tsx";

export const AppLayout: FC = () => {
  const loading = useSyncUser();
  if (loading) return <div role="status" aria-live="polite">Загружаем профиль...</div>;
  return (
    <div className="portal-shell">
      <Header />

      <main className="root-main">
        <Outlet />
      </main>

      <Footer />

      <ChatSidebar />
      <ChatButtonFixed />
    </div>
  );
};
