import { FC, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Avatar } from "primereact/avatar";
import { OverlayPanel } from "primereact/overlaypanel";
import { MenuItem } from "primereact/menuitem";
import { Menu } from "primereact/menu";

import { getAuth, onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../firebase";
import logoIcon from "../assets/svg/logo.svg";
import { PAGES } from "../constants/pages.ts";
import { normalizeProfile, profileAvatarKey, readLocalAvatar, PROFILE_AVATAR_CHANGED } from "../utilities/profilePreferences";

export const Header: FC = () => {
  const notificationsOverlayPanel = useRef<OverlayPanel | null>(null);
  const navigate = useNavigate();
  const avatarMenuRef = useRef<Menu | null>(null);

  const [userName, setUserName] = useState("Загрузка...");
  const [points, setPoints] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [avatarEmoji, setAvatarEmoji] = useState("");
  const [avatarPhoto, setAvatarPhoto] = useState<string | null>(null);

  useEffect(() => {
    const auth = getAuth();
    let active = true;
    let request = 0;
    const refresh = async (user: typeof auth.currentUser) => {
      const token = ++request;
      setLoading(true);
      try {
        setAvatarEmoji("");
        let photo: string | null = null;
        if (user) { try { photo = readLocalAvatar(window.localStorage, user.uid); } catch { /* optional local storage */ } }
        setAvatarPhoto(photo);
        if (!user) {
          setUserName("Не авторизован");
          setPoints(null);
          return;
        }
        const userSnap = await getDoc(doc(db, "users", user.uid));
        if (!active || token !== request || auth.currentUser?.uid !== user.uid) return;
        if (userSnap.exists()) {
          const data = userSnap.data();
          setAvatarEmoji(normalizeProfile(data).avatarEmoji);
          const first = typeof data.firstName === "string" ? data.firstName.trim() : "";
          const last = typeof data.lastName === "string" ? data.lastName.trim() : "";
          setUserName([last, first ? first[0] + "." : ""].filter(Boolean).join(" ") || "Ученик");
          setPoints(typeof data.points === "number" ? data.points : 0);
        } else {
          setUserName("Нет данных");
          setPoints(null);
        }
      } catch {
        if (active && token === request) { setUserName("Профиль недоступен"); setPoints(null); }
      } finally {
        if (active && token === request) setLoading(false);
      }
    };
    const unsubscribe = onAuthStateChanged(auth, refresh, () => {
      ++request;
      setAvatarPhoto(null); setAvatarEmoji("");
      if (active) { setUserName("Профиль недоступен"); setPoints(null); setLoading(false); }
    });
    const changed = (event: Event) => {
      const user = auth.currentUser;
      if (user && (event as CustomEvent<string>).detail === user.uid) void refresh(user);
    };
    const storageChanged = (event: StorageEvent) => {
      const user = auth.currentUser;
      if (user && (event.key === profileAvatarKey(user.uid) || event.key === null)) void refresh(user);
    };
    window.addEventListener(PROFILE_AVATAR_CHANGED, changed);
    window.addEventListener("storage", storageChanged);
    return () => { active = false; ++request; unsubscribe();
      window.removeEventListener(PROFILE_AVATAR_CHANGED, changed);
      window.removeEventListener("storage", storageChanged);
    };
  }, []);

  const avatarMenuItems: MenuItem[] = [
    {
      label: "Личный кабинет",
      icon: "pi pi-user",
      command: () => navigate(PAGES.DASHBOARD.PROFILE),
    },
    {
      label: "Выйти",
      icon: "pi pi-sign-out",
      command: async () => {
        const auth = getAuth();
        await auth.signOut();
        navigate("/");
      },
    },
  ];

  return (
    <header className="root-header beautiful-shadow flex justify-content:space-between align-items:center bg:#566F9E padding:15|40">
      <img
        src={logoIcon}
        alt="logo"
        className="w:55 h:55 logo-hover"
        onClick={() => navigate(PAGES.DASHBOARD.PORTAL)}
      />

      <OverlayPanel ref={notificationsOverlayPanel}>
        <div className="value">
          <p className="f:18 f:bold">Уведомление</p>
        </div>
      </OverlayPanel>

      <div className="flex align-items:center gap:25">
        <Menu
          id="popup_avatar_menu"
          model={avatarMenuItems}
          ref={avatarMenuRef}
          popup
          className="f:14"
        />

        <div
          className="username cursor:pointer"
          aria-controls="popup_avatar_menu"
          aria-haspopup
          onClick={(event) => avatarMenuRef.current?.toggle(event)}
        >
          <Avatar
            image={avatarPhoto ?? undefined}
            label={!avatarPhoto && avatarEmoji ? avatarEmoji : undefined}
            icon={!avatarPhoto && !avatarEmoji ? "pi pi-user" : undefined}
            shape="circle"
            className="w:45 h:45 f:#566F9E bg:#fff f:18 mr:10"
          />

          <div className="f:#ffffff f:bold">
            {loading ? "Загрузка..." : userName}
            <div className="f:14 f:normal mt:4">
              ⭐ {loading ? "Загрузка..." : (points !== null ? `${points} очков` : "-")}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
