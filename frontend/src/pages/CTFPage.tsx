import { useEffect, useState } from "react";
import { db } from "../firebase";
import { collection, getDocs, doc, getDoc } from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { CTFOverview } from "./ctf-presentation/CTFOverview";

export default function CTFPage() {
  const [levels, setLevels] = useState<any[]>([]);
  const [userData, setUserData] = useState<any>(null);

  const auth = getAuth();
  const user = auth.currentUser;

  // ── загрузка уровней + пользователя
  useEffect(() => {
    (async () => {
      const snap = await getDocs(collection(db, "ctf_levels"));
      const arr: any[] = [];
      snap.forEach((d) => arr.push({ id: d.id, ...d.data() }));
      setLevels(arr.sort((a, b) => Number(a.id) - Number(b.id)));

      if (user) {
        const ref = doc(db, "users", user.uid);
        const usr = await getDoc(ref);
        usr.exists() && setUserData(usr.data());
      }
    })();
  }, [user]);

  // ── группируем по category
  const grouped = levels.reduce((acc: Record<string, any[]>, lvl) => {
    const cat = (lvl.category || "Прочее").toLowerCase();
    acc[cat] ||= [];
    acc[cat].push(lvl);
    return acc;
  }, {});

  return <CTFOverview grouped={grouped} userData={userData} />;
}
