import { useSetRecoilState } from "recoil";
import { useEffect, useState } from "react";
import { userRecoilState } from "../recoils/user";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import { firestoreToUser } from "../types/user";

export function useSyncUser() {
  const setUser = useSetRecoilState(userRecoilState);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let request = 0;
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      const token = ++request;
      setLoading(true);
      setUser(null);
      try {
        if (!firebaseUser) return;
        const snapshot = await getDoc(doc(db, "users", firebaseUser.uid));
        if (active && request === token && snapshot.exists()) {
          setUser(firestoreToUser(snapshot.data()));
        }
      } catch {
        // A missing or inaccessible profile is not an authentication failure.
        // Leave the user profile empty; never fabricate account or role data.
      } finally {
        if (active && request === token) setLoading(false);
      }
    }, () => {
      ++request;
      if (active) { setUser(null); setLoading(false); }
    });
    return () => { active = false; ++request; unsubscribe(); };
  }, [setUser]);

  return loading;
}
