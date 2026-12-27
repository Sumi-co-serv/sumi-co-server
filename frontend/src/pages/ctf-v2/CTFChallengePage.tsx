import { FormEvent, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Challenge, ctfApi, SubmitResult } from "../../services/ctfV2";
import { ChallengeBadge } from "./CTFTrainingPage";
import "./ctf-v2.css";
export default function CTFChallengePage() {
  const {id}=useParams<{id:string}>();
  const [challenge,setChallenge]=useState<Challenge|null>(null);
  const [answer,setAnswer]=useState("");
  const [status,setStatus]=useState<SubmitResult|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [hints,setHints]=useState(0);
  useEffect(()=>{
    let active=true;
    setLoading(true);setChallenge(null);setStatus(null);setAnswer("");setHints(0);setError("");
    if (!id) {setError("Задание не найдено.");setLoading(false);return;}
    ctfApi.detail(id).then(c=>{if(active)setChallenge(c);}).catch(e=>{if(active)setError(e instanceof Error?e.message:"Ошибка загрузки.");}).finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[id]);
  const solved=Boolean(challenge?.solved)||status?.status==="correct"||status?.status==="already";
  const submit=async(e:FormEvent)=>{
    e.preventDefault();if(!challenge||busy||solved||!answer.trim())return;
    setBusy(true);setError("");setStatus(null);
    try {const result=await ctfApi.submit(challenge.id,answer);setStatus(result);if(result.status!=="wrong"){setChallenge(c=>c?{...c,solved:true}:c);setAnswer("");}}
    catch(e){setError(e instanceof Error?e.message:"Ошибка проверки.");}finally{setBusy(false);}
  };
  return <main className="cv2-shell cv2-detail"><nav className="cv2-nav"><Link to="/ctf">← Все задания</Link><Link to="/ctf/leaderboard">Рейтинг ↗</Link></nav>
    {loading&&<p role="status" className="cv2-notice">Загружаем задание…</p>}
    {!loading&&!challenge&&<div role="alert" className="cv2-notice">{error||"Задание не найдено."}<Link to="/ctf">Вернуться</Link></div>}
    {challenge&&<>
      <header className="cv2-challenge-head"><div><span className="cv2-label">{challenge.legacyLevel?`КЛАССИЧЕСКИЙ УРОВЕНЬ ${challenge.legacyLevel}`:challenge.id.toUpperCase()} · {challenge.category.toUpperCase()}</span><h1>{challenge.title}</h1><p>{challenge.description}</p></div><div><ChallengeBadge difficulty={challenge.difficulty}/><strong className="cv2-xp">{challenge.points} XP</strong></div></header>
      <div className="cv2-detail-grid"><section className="cv2-artifact"><h2>Материалы задания</h2><p>Всё необходимое находится здесь. Не нужно обращаться к внешним адресам или чужим системам.</p>{challenge.artifact?<pre tabIndex={0}>{challenge.artifact}</pre>:<p>Дополнительных материалов не требуется.</p>}
      {Boolean(challenge.hints?.length)&&<div className="cv2-hints"><h3>Подсказки ({hints}/{challenge.hints!.length})</h3>{challenge.hints!.slice(0,hints).map((hint,i)=><p key={i}>{i+1}. {hint}</p>)}{hints<challenge.hints!.length&&<button className="cv2-ghost" onClick={()=>setHints(n=>n+1)}>Открыть подсказку</button>}</div>}</section>
      <aside className="cv2-submit"><h2>Проверка ответа</h2><p>Баллы начисляет сервер. Повторное решение не увеличивает рейтинг.</p>{solved?<div className="cv2-success" role="status">✓ Задание решено{status?.status==="correct"&&<><br/>+{status.points} XP · всего {status.totalPoints}</>}</div>:<form onSubmit={submit}><label htmlFor="ctf-answer">Ответ / флаг</label><input id="ctf-answer" autoComplete="off" spellCheck={false} maxLength={200} value={answer} onChange={e=>setAnswer(e.target.value)} disabled={busy} placeholder="Введите ответ" required/><button type="submit" disabled={busy||!answer.trim()} className="cv2-button">{busy?"Проверяем…":"Проверить ответ"}</button></form>}
      {status?.status==="wrong"&&<p className="cv2-fail" role="status">Ответ неверный. Попробуйте ещё раз.</p>}{error&&<p className="cv2-fail" role="alert">{error}</p>}</aside></div>
    </>}
  </main>;
}
