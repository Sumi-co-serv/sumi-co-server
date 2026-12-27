import {test} from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
import {mkdtemp, readFile, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
const frontend=dirname(dirname(fileURLToPath(import.meta.url)));
const scratch=await mkdtemp(join(tmpdir(),"sumi-ctfv2-"));
const bundle=join(scratch,"api.cjs");
await build({entryPoints:[join(frontend,"src/services/ctfV2.ts")],bundle:true,platform:"node",format:"cjs",outfile:bundle,define:{"import.meta.env":"{}"},plugins:[{name:"test-firebase",setup(b){b.onResolve({filter:/^\.\.\/firebase$/},()=>({path:"test-firebase",namespace:"mock"}));b.onLoad({filter:/.*/,namespace:"mock"},()=>({contents:"export const auth={currentUser:null}"}));}}]});
const {getCTFApiBase,ctfApi}=await import(pathToFileURL(bundle));
const challenge={id:"v2-001",title:"Тест",category:"sql",difficulty:"easy",points:50,description:"Тестовое описание",artifact:"Учебные данные",hints:["Подсказка"],solved:false};
test("validated transport configuration",()=>{
 assert.equal(getCTFApiBase(undefined),null);
 assert.equal(getCTFApiBase("http://evil.example"),null);
 assert.equal(getCTFApiBase("https://a:b@host.example"),null);
 assert.equal(getCTFApiBase("https://host.example/?key=x"),null);
 assert.equal(getCTFApiBase("http://127.0.0.1:8080",true),"http://127.0.0.1:8080/api/ctf");
 assert.equal(getCTFApiBase("https://ctf.example/"),"https://ctf.example/api/ctf");
});
test("server defines score; submission contains only answer; no redirects",async()=>{
 const calls=[];const deps={base:"https://ctf.example/api/ctf",getToken:async()=>"synthetic-token",fetcher:async(url,options)=>{calls.push({url,options});return new Response(JSON.stringify({status:"correct",points:50,totalPoints:170}));}};
 assert.deepEqual(await ctfApi.submit("v2-001"," answer ",deps),{status:"correct",points:50,totalPoints:170});
 assert.equal(calls[0].url,"https://ctf.example/api/ctf/challenges/v2-001/submit");
 assert.deepEqual(JSON.parse(calls[0].options.body),{answer:"answer"});
 assert.equal(calls[0].options.redirect,"error");
 assert.equal(calls[0].options.headers.Authorization,"Bearer synthetic-token");
});
test("no API or auth: no request; malformed server data rejected",async()=>{
 const fetcher=async()=>{throw Error("Must not send");};
 await assert.rejects(ctfApi.list({base:null,getToken:async()=>null,fetcher}),e=>e.code==="unconfigured");
 await assert.rejects(ctfApi.list({base:"https://ctf.example",getToken:async()=>null,fetcher}),e=>e.code==="auth");
 await assert.rejects(ctfApi.submit("v2-001","t".repeat(201),{base:"https://ctf.example",getToken:async()=>"token",fetcher}),e=>e.code==="invalid");
 await assert.rejects(ctfApi.list({base:"https://ctf.example",getToken:async()=>"token",fetcher:async()=>new Response(JSON.stringify({challenges:[{...challenge,points:-1}]}))}),e=>e.code==="invalid");
});
test("detail artifact and list shape; handle rate limit",async()=>{
 const deps={base:"https://ctf.example",getToken:async()=>"token",fetcher:async()=>new Response(JSON.stringify({challenge}))};
 assert.deepEqual(await ctfApi.detail("v2-001",deps),challenge);
 await assert.rejects(ctfApi.submit("v2-001","wrong",{...deps,fetcher:async()=>new Response("",{status:429})}),e=>e.code==="rate");
});
test("preview has exactly 44 metadata-only challenges; unsafe legacy routes absent",async()=>{
 const meta=JSON.parse(await readFile(join(frontend,"src/pages/ctf-v2/catalog.json"),"utf8"));
 assert.equal(meta.length,44);assert.equal(new Set(meta.map(c=>c.id)).size,44);
 for(const c of meta)assert.deepEqual(Object.keys(c).sort(),["id","title","category","difficulty","points","description",...(c.legacyLevel===undefined?[]:["legacyLevel"])].sort());
 const routes=await readFile(join(frontend,"src/main.tsx"),"utf8");
 assert.doesNotMatch(routes,/path=\{PAGES\.CTF\.TEST_WRITE\}/);
 for(const file of ["Level5XSS.tsx","Level6XSSBase64.tsx","LegacySafeWeb.tsx"])assert.doesNotMatch(await readFile(join(frontend,"src/pages/ctf",file),"utf8"),/dangerouslySetInnerHTML/);
 const legacy=await readFile(join(frontend,"src/pages/CTFLevelPage.tsx"),"utf8");
 assert.doesNotMatch(legacy,/setDoc\(/);
});
test.after(async()=>{await rm(scratch,{force:true,recursive:true});});
