import { useState } from "react";
import { Link } from "react-router-dom";

/** Isolated static text demonstration. No HTML insertion, JS execution, or secret globals. */
export default function LegacySafeWeb({ variant }: {variant:string}) {
  const [text,setText]=useState("");
  const [show,setShow]=useState(false);
  return <section style={{maxWidth:620,margin:"24px auto",padding:24,background:"white",borderRadius:16}}>
    <h2>Архив · {variant}</h2>
    <p>Старая интерактивная реализация отключена: она могла интерпретировать введённый текст как исполняемое содержимое прямо на сайте портала. Новая проверка ответов доступна в лаборатории CTF 2.0.</p>
    <p>Безопасный пример: введите произвольный текст или символы. Они будут показаны как текст, а не как HTML.</p>
    <label htmlFor="legacy-preview">Пример текста</label>
    <input id="legacy-preview" value={text} maxLength={300} onChange={e=>{setText(e.target.value);setShow(false);}} style={{display:"block",width:"100%",border:"1px solid #becbdd",padding:12,margin:"8px 0"}}/>
    <button type="button" onClick={()=>setShow(true)}>Показать безопасно</button>
    {show&&<pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",background:"#ecf3f8",padding:12}}>{text}</pre>}
    <p><Link to="/ctf">Открыть CTF 2.0 →</Link></p>
  </section>;
}
