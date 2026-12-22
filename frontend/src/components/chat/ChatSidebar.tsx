import { FC, useEffect, useState, useRef } from "react";
import { Sidebar } from "primereact/sidebar";
import { InputText } from "primereact/inputtext";
import { Button } from "primereact/button";
import { useRecoilState } from "recoil";
import { ref, push, onValue, query, orderByChild, limitToLast, serverTimestamp } from "firebase/database";
import { getAuth } from "firebase/auth";
import { chatSidebarIsShow } from "../../recoils/chat";
import { ChatMessage } from "../../types/chat";
import { realtimeDb } from "../../firebase";
import { decodeChatText, encodeChatText } from "../../utilities/chatCodec";
import "./chat-sidebar.css";

const MAX_TEXT = 2000;
const chatPath = "Chat/messages";

export const ChatSidebar: FC = () => {
  const [isShow, setIsShow] = useRecoilState(chatSidebarIsShow);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const sendLock = useRef(false);
  const [readError, setReadError] = useState("");
  const [sendError, setSendError] = useState("");
  const currentUser = getAuth().currentUser;
  const myId = currentUser?.email?.split("@")[0] || currentUser?.uid;

  const sendMessage = async () => {
    const user = getAuth().currentUser;
    const text = inputText.trim();
    if (!user || !text || text.length > MAX_TEXT || sendLock.current) return;
    sendLock.current = true;
    setSending(true);
    setSendError("");
    try {
      await push(ref(realtimeDb, chatPath), {
        senderId: user.email?.split("@")[0] || user.uid,
        text: encodeChatText(text),
        timestamp: serverTimestamp(),
      });
      setInputText((draft) => draft.trim() === text ? "" : draft);
    } catch {
      setSendError("Не удалось отправить сообщение. Черновик сохранён, попробуйте снова.");
    } finally {
      sendLock.current = false;
      setSending(false);
    }
  };

  useEffect(() => {
    if (!isShow || !myId) return;
    setLoading(true);
    setReadError("");
    setMessages([]);
    const chatRef = query(ref(realtimeDb, chatPath), orderByChild("timestamp"), limitToLast(100));
    const unsubscribe = onValue(chatRef, (snapshot) => {
      const next: ChatMessage[] = [];
      snapshot.forEach((child) => {
        const value = child.val();
        if (!value || typeof value !== "object") return;
        const id = child.key;
        if (!id) return;
        const sender = typeof value.senderId === "string" && value.senderId.length ? value.senderId : "Неизвестный пользователь";
        const stamp = typeof value.timestamp === "number" && Number.isFinite(value.timestamp) &&
          value.timestamp > 0 && value.timestamp <= 8.64e15 ? value.timestamp : 0;
        next.push({
          id, userID: sender, userName: sender,
          body: decodeChatText(value.text) ?? "Сообщение не удалось прочитать",
          createdAt: new Date(stamp), role: "User",
        });
      });
      next.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
      setMessages(next);
      setLoading(false);
    }, () => {
      setReadError("Не удалось загрузить сообщения. Проверьте подключение и права доступа.");
      setLoading(false);
    });
    return unsubscribe;
  }, [isShow, myId]);

  return (
    <Sidebar visible={isShow} position="right" onHide={() => setIsShow(false)}
      className="sumi-chat-sidebar" header="Чат Sumi-co">
      <div className="sumi-chat">
        <div className="sumi-chat__notice">Общий чат · последние 100 сообщений</div>
        <div className="sumi-chat__messages" role="log" aria-live="polite" aria-label="Сообщения">
          {loading && <p role="status">Загрузка сообщений…</p>}
          {readError && <p role="alert" className="sumi-chat__error">{readError}</p>}
          {!loading && !readError && messages.length === 0 && <p>Сообщений пока нет.</p>}
          {messages.map((msg) => (
            <article key={msg.id} className={`sumi-chat__message ${msg.userID === myId ? "sumi-chat__message--self" : ""}`}>
              <strong>{msg.userID === myId ? "Вы" : msg.userName}</strong>
              <p>{msg.body}</p>
              <small>{msg.createdAt.getTime() ? msg.createdAt.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }) : "Время неизвестно"}</small>
            </article>
          ))}
        </div>
        {sendError && <p role="alert" className="sumi-chat__error">{sendError}</p>}
        <form className="sumi-chat__form" onSubmit={(e) => { e.preventDefault(); void sendMessage(); }}>
          <InputText aria-label="Текст сообщения" value={inputText}
            maxLength={MAX_TEXT} onChange={(e) => setInputText(e.target.value)}
            placeholder="Введите сообщение…" />
          <Button type="submit" icon="pi pi-send" aria-label="Отправить сообщение"
            className="p-button-success" loading={sending} disabled={sending || !inputText.trim() || !myId} />
        </form>
      </div>
    </Sidebar>
  );
};
