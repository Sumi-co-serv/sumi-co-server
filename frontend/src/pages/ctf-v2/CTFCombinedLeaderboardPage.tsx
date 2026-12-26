import {useEffect,useState} from "react";
import {Link, useParams} from "react-router-dom";
import {ctfApi,CTFRank,CTF_API_BASE} from "../../services/ctfV2";
import CTFLeaderboardPage from "../CTFLeaderboardPage";
import {LeaderboardView,ParticipantAvatar} from "../ctf-leaderboard/LeaderboardView";
import {useLeaderboardViewer} from "../ctf-leaderboard/useLeaderboardViewer";
import "./ctf-v2.css";

export default function CTFCombinedLeaderboardPage(){
 const viewer=useLeaderboardViewer();
 const [rows,setRows]=useState<CTFRank[]>([]);
 const [error,setError]=useState<string|null>(null);
 const [loading,setLoading]=useState(Boolean(CTF_API_BASE));
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{
  let active=true;
  if(!CTF_API_BASE||!viewer.ready)return;
  setLoading(true);setError(null);
  ctfApi.leaderboard().then(data=>{if(active)setRows(data);}).catch(e=>{if(active)setError(e instanceof Error?e.message:"Не удалось загрузить рейтинг.");}).finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[viewer.ready,viewer.uid,attempt]);
 if(!CTF_API_BASE) return <>
   <div className="cv2-rank-banner" role="status"><strong>Старый рейтинг сохранён.</strong> Проверенные баллы CTF 2.0 появятся после подключения серверной части. <Link to="/ctf">Новые задания →</Link></div>
   <CTFLeaderboardPage/>
 </>;
 return <>
  <div className="cv2-rank-banner"><strong>CTF 2.0: серверный рейтинг</strong><Link to="/ctf/legacy/leaderboard">Исторический рейтинг →</Link></div>
  <LeaderboardView entries={rows.map(r=>({uid:r.uid,name:r.displayName,points:r.points}))} viewer={viewer} loading={loading||!viewer.ready}
    error={error} onRetry={()=>setAttempt(a=>a+1)} title="Рейтинг участников" sourceLabel="CTF 2.0 · проверенные баллы"
    sourceNote="Новые баллы подтверждаются сервером и хранятся отдельно от исторических."
    profilePath={e=>"/ctf/v2/user/"+encodeURIComponent(e.uid)}
  />
 </>;
}
export function CTFVerifiedProfile(){
 const {uid}=useParams<{uid:string}>();
 const viewer=useLeaderboardViewer();
 const [row,setRow]=useState<CTFRank|null>(null);
 const [error,setError]=useState("");
 const [loading,setLoading]=useState(true);
 useEffect(()=>{
  let alive=true;setLoading(true);setError("");setRow(null);
  if(!viewer.ready)return;
  ctfApi.leaderboard().then(rows=>{if(alive){const entry=rows.find(r=>r.uid===uid);if(entry)setRow(entry);else setError("Участник не найден в доступном рейтинге.");}}).catch(e=>{if(alive)setError(e instanceof Error?e.message:"Ошибка загрузки.");}).finally(()=>{if(alive)setLoading(false);});
  return()=>{alive=false;};
 },[uid,viewer.ready]);
 return <main className="cv2-shell cv2-detail">
  <nav className="cv2-nav"><Link to="/ctf/leaderboard">← Рейтинг</Link><Link to="/ctf">Задания</Link></nav>
  {loading?<div role="status" className="cv2-notice">Загрузка профиля…</div>:error?<div role="alert" className="cv2-notice">{error}</div>:row&&
  <header className="cv2-hero"><div><ParticipantAvatar entry={{uid:row.uid,name:row.displayName,points:row.points}} viewer={viewer} size="profile"/><h1>{row.displayName||"Участник"}</h1><p>Публичная статистика нового CTF. Личные данные и история ответов не раскрываются.</p></div><div className="cv2-stats"><div className="cv2-stat"><strong>{row.points}</strong><span>ПРОВЕРЕННЫЕ БАЛЛЫ</span></div><div className="cv2-stat"><strong>{row.solvedCount}</strong><span>РЕШЕНО</span></div></div></header>}
 </main>;
}
