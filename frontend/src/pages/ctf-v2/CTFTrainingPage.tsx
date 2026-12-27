import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Challenge, CTFProgress, CTF_API_BASE, ctfApi, Difficulty } from "../../services/ctfV2";
import catalog from "./catalog.json";
import "./ctf-v2.css";
const difficultyLabel:Record<Difficulty,string> = {easy:"Лёгкий",medium:"Средний",hard:"Сложный"};
const categoryLabel:Record<string,string> = {web:"Web",osint:"OSINT",crypto:"Криптография",sql:"SQL",forensics:"Форензика",pwn:"Binary / Pwn"};
const categoryIcon:Record<string,string>={web:"◎",osint:"⌖",crypto:"◈",sql:"▤",forensics:"⌕",pwn:"▧"};
export function ChallengeBadge({ difficulty }: {difficulty: Difficulty}) {return <span className={`cv2-difficulty cv2-${difficulty}`}>{difficultyLabel[difficulty]}</span>;}
const initialCatalog = catalog as Challenge[];
export default function CTFTrainingPage() {
  const [items,setItems]=useState<Challenge[]>(initialCatalog);
  const [progress,setProgress]=useState<CTFProgress|null>(null);
  const [phase,setPhase]=useState<"loading"|"ready"|"offline">("loading");
  const [error,setError]=useState("");
  const [refresh,setRefresh]=useState(0);
  const [collection,setCollection]=useState<"all"|"modern"|"classic">("all");
  const [category,setCategory]=useState("all");
  const [difficulty,setDifficulty]=useState("all");
  const [query,setQuery]=useState("");
  useEffect(()=>{
    let active=true;
    setPhase("loading");setError("");
    if (!CTF_API_BASE) {setPhase("offline");setError("Серверная проверка ещё не подключена к этому сайту. Ниже доступен каталог будущих заданий; баллы не начисляются.");return;}
    Promise.all([ctfApi.list(),ctfApi.me()]).then(([all,me])=>{if(active){setItems(all);setProgress(me);setPhase("ready");}}).catch(e=>{if(active){setItems(initialCatalog);setProgress(null);setError(e instanceof Error?e.message:"Не удалось загрузить данные.");setPhase("offline");}});
    return ()=>{active=false;};
  },[refresh]);
  const categories=useMemo(()=>Array.from(new Set(items.map(i=>i.category))),[items]);
  const modernCount=items.filter(i=>!i.legacyLevel).length;
  const classicCount=items.length-modernCount;
  const chooseCollection=(value:"all"|"modern"|"classic")=>{setCollection(value);setCategory("all");setDifficulty("all");setQuery("");};
  const filtered=items.filter(i=>(collection==="all"||(collection==="classic"?Boolean(i.legacyLevel):!i.legacyLevel))&&(category==="all"||i.category===category)&&(difficulty==="all"||i.difficulty===difficulty)&&(`${i.title} ${i.description}`.toLowerCase().includes(query.trim().toLowerCase())));
  const completed = new Set(progress?.completed||[]);
  const score = progress?.points;
  return <main className="cv2-shell">
    <nav className="cv2-nav"><Link to="/portal">← Личный кабинет</Link><span className="cv2-tag">SUMI<span>CTF</span> / 02</span><Link to="/ctf/leaderboard">Рейтинг ↗</Link></nav>
    <header className="cv2-hero">
      <div><span className="cv2-label">ПРАКТИКА · CYBER RANGE</span><h1>Проверь себя.<br/><em>Разбери. Реши. Вырасти.</em></h1><p>{items.length} изолированных учебных заданий: новые лаборатории и переработанная классика. Ответы проверяются на сервере, очки начисляются один раз.</p><div className="cv2-actions"><a href="#challenges" className="cv2-button">Выбрать задание ↓</a><a href="#challenges" className="cv2-ghost" onClick={()=>chooseCollection("classic")}>Классический CTF →</a></div></div>
      <div className="cv2-stats"><div className="cv2-stat"><strong>{items.length}</strong><span>ЗАДАНИЙ</span></div><div className="cv2-stat"><strong>{categories.length}</strong><span>КАТЕГОРИЙ</span></div><div className="cv2-stat"><strong>{score === undefined ? "—" : score}</strong><span>ПРОВЕРЕННЫЕ БАЛЛЫ</span></div><div className="cv2-stat"><strong>{progress ? `${progress.solvedCount}/${items.length}`:"—"}</strong><span>РЕШЕНО</span></div></div>
    </header>
    {phase==="loading"&&<p className="cv2-notice" role="status">Загружаем задания…</p>}
    {phase==="offline"&&<div className="cv2-notice" role="status"><strong>Каталог · предварительный просмотр</strong><span>{error}</span>{CTF_API_BASE&&<button onClick={()=>setRefresh(v=>v+1)}>Повторить</button>}</div>}
    <section id="challenges" className="cv2-section"><div className="cv2-section-head"><div><span className="cv2-label">БИБЛИОТЕКА</span><h2>Лаборатория заданий</h2></div><span>{filtered.length} из {items.length}</span></div>
    <div className="cv2-collections" role="group" aria-label="Коллекция заданий">{([ ["all","Все задания",items.length], ["modern","Новые лаборатории",modernCount], ["classic","Классические уровни",classicCount] ] as const).map(([value,label,count])=><button type="button" key={value} aria-pressed={collection===value} onClick={()=>chooseCollection(value)}><span>{label}</span><strong>{count}</strong></button>)}</div>
    <div className="cv2-filters"><label>Поиск<input placeholder="Название или тема" value={query} onChange={e=>setQuery(e.target.value)}/></label><label>Категория<select value={category} onChange={e=>setCategory(e.target.value)}><option value="all">Все категории</option>{categories.map(c=><option key={c} value={c}>{categoryLabel[c]||c}</option>)}</select></label><label>Сложность<select value={difficulty} onChange={e=>setDifficulty(e.target.value)}><option value="all">Все уровни</option>{Object.entries(difficultyLabel).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label></div>
    <div className="cv2-grid">{filtered.map((item,index)=>{
      const solved=phase==="ready"&&(Boolean(item.solved)||completed.has(item.id));
      return <article className={`cv2-card ${solved?"cv2-solved":""}`} key={item.id} style={{animationDelay:`${Math.min(index,12)*24}ms`}}><div className="cv2-card-top"><span className="cv2-icon" aria-hidden="true">{categoryIcon[item.category]||"◇"}</span><ChallengeBadge difficulty={item.difficulty}/></div><span className="cv2-card-category">{categoryLabel[item.category]||item.category} · {item.legacyLevel?`КЛАССИКА ${String(item.legacyLevel).padStart(2,"0")}`:item.id.toUpperCase()}</span><h3>{item.title}</h3><p>{item.description}</p><div className="cv2-card-bottom"><strong>{item.points} XP</strong>{phase==="ready"? <Link className="cv2-card-link" to={`/ctf/challenges/${item.id}`}>{solved?"✓ Решено":"Открыть ↗"}</Link>: <span className="cv2-muted">После подключения</span>}</div></article>;
    })}</div>{filtered.length===0&&<p className="cv2-empty">По этим фильтрам заданий нет.</p>}
    </section>
    <footer className="cv2-footer">Задания предназначены только для безопасной учебной практики на синтетических данных. Исторические баллы не пересчитываются; переработанная классика засчитывается как новые проверенные задания. <Link to="/ctf/legacy">Открыть архив старых уровней →</Link></footer>
  </main>;
}
