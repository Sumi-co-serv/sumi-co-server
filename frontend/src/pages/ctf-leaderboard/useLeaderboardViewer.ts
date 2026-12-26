import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../../firebase";
import { profileAvatarKey, PROFILE_AVATAR_CHANGED } from "../../utilities/profilePreferences";
import { LeaderboardViewer, readOwnLeaderboardPhoto } from "./leaderboardData";

export interface ReadyLeaderboardViewer extends LeaderboardViewer {
  ready: boolean;
}

/** Only the actively authenticated browser owner can expose a browser-local avatar. */
export function useLeaderboardViewer(): ReadyLeaderboardViewer {
  const [viewer, setViewer] = useState<ReadyLeaderboardViewer>({ uid: null, photo: null, ready: false });

  useEffect(() => {
    let active = true;
    const refresh = (uid: string | null) => {
      if (!active) return;
      let photo: string | null = null;
      if (uid && auth.currentUser?.uid === uid) {
        try { photo = readOwnLeaderboardPhoto(window.localStorage, uid, uid); } catch { /* Storage may be blocked. */ }
      }
      setViewer({ uid, photo, ready: true });
    };
    const unsubscribe = onAuthStateChanged(auth, user => refresh(user?.uid ?? null), () => refresh(null));
    const onChanged = (event: Event) => {
      const uid = auth.currentUser?.uid;
      if (uid && (event as CustomEvent<string>).detail === uid) refresh(uid);
    };
    const onStorage = (event: StorageEvent) => {
      const uid = auth.currentUser?.uid;
      if (uid && (event.key === profileAvatarKey(uid) || event.key === null)) refresh(uid);
    };
    window.addEventListener(PROFILE_AVATAR_CHANGED, onChanged);
    window.addEventListener("storage", onStorage);
    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener(PROFILE_AVATAR_CHANGED, onChanged);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  return viewer;
}
