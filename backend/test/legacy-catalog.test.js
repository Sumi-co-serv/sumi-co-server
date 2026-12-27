import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { makeLegacyCatalog } from '../src/legacy-catalog.js';
import { getInstance, asPublic, metadata, challengeIds, normalizeAnswer } from '../src/catalog.js';

const alpha='ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const fromRows=s=>s.trim().split('\n').slice(1).map(l=>l.split(' | '));
const rowsAfter=(a,prefix)=>fromRows(a.split(prefix)[1]);
const field=(a,prefix)=>a.split('\n').find(l=>l.startsWith(prefix)).slice(prefix.length);
const num=s=>Number(s);

// Derive expected responses using only the synthetic artifact and public instructions.
// Never use instance.answer when finding the solution.
export function solveLegacy(id,a) {
  switch(Number(id.slice(3))-20) {
    case 1: return a.split('\n').find(l=>l.includes('data-state="review"')).match(/data-ref="([^"]+)"/)[1];
    case 2: {
      const origin=field(a,'Текущий origin: ');
      const ns=field(a,'Схема ключей: ');
      const row=fromRows(a.split('\n\n')[1]).find(r=>r[0]===origin&&r[1]===ns+'color');
      return row[2];
    }
    case 3: {
      const row=fromRows(a).find(r=>r[1]==='yes'&&r[2]==='Strict'&&num(r[3])>0);
      return row[0]+'-'+row[3];
    }
    case 4: {
      const word=a.match(/^LET word = "([A-Z]+)"$/m)[1], n=num(a.match(/^LET n = (\d+)$/m)[1]), step=num(a.match(/^LET step = (\d+)$/m)[1]);
      return Array.from(word).reverse().join('')+'-'+(n+step);
    }
    case 5: {
      const raw=field(a,'Вход (только литеральный текст): ');
      // Make the expected literal representation character-by-character.
      const enc=[...raw].map(c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]||c)).join('');
      const row=fromRows(a.split('\n\n')[1]).find(r=>r[1]===enc);
      return row[0]+'-'+[...raw].filter(c=>['&','<','>'].includes(c)).length;
    }
    case 6: {
      const raw=Buffer.from(field(a,'Base64: '),'base64').toString('ascii');
      return raw.length+'-'+[...raw].filter(c=>['&','<','>'].includes(c)).length;
    }
    case 7: {
      const request=field(a,'Номер текущего запроса: ');
      const row=fromRows(a.split('\n\n')[1]).find(r=>r[1]===request&&r[2]==='server'&&r[3]==='VERIFIED');
      return row[0];
    }
    case 8: {
      const block=a.split('\n\n').find(b=>b.startsWith('User-agent: LumenBot\n'));
      return block.match(/^Disallow: \/([^/]+)\/$/m)[1];
    }
    case 9: {
      const product=field(a,'product='), quantity=num(field(a,'quantity='));
      const row=fromRows(a.split('\n\n')[1]).find(r=>r[0]===product);
      return String(quantity*num(row[1]));
    }
    case 10: {
      const uid=field(a,'Запрошенный участник: ');
      const row=fromRows(a.split('\n\n')[1]).find(r=>r[1]===uid&&r[2]==='VALID'&&r[3]==='ACTIVE');
      return row[0];
    }
    case 11: {
      const day=field(a,'Нужная дата: ');
      return fromRows(a.split('\n\n')[1]).find(r=>r[0]===day&&r[1]==='#events'&&r[2]==='yes')[3];
    }
    case 12: {
      const row=fromRows(a).filter(r=>r[1]==='published'&&r[2]==='DONE').sort((l,r)=>num(l[0].slice(1))-num(r[0].slice(1)))[0];
      return row[0]+'-'+row[3];
    }
    case 13: {
      const filename=field(a,'Файл: '), group=field(a,'Группа: '), op=field(a,'Операция: ');
      return filename+'-'+(group.includes({read:'r',write:'w',execute:'x'}[op])?'ALLOW':'DENY');
    }
    case 14: {
      const team=field(a,'Команда: ');
      return fromRows(a.split('\n\n')[1]).find(r=>r[0]===team&&r[1]==='official'&&r[2]==='coordinator'&&r[3]==='active')[4];
    }
    case 15: {
      const [id,score]=field(a,'Событие: ').split(' | ');
      const row=fromRows(a.split('\n\n')[1]).find(r=>r[0]===id);
      return row[1]+'-'+score.split(' ')[0];
    }
    case 16: {
      const [,x,y]=a.match(/Старт: X=(\d+), Y=(\d+)/),[,e,n]=a.match(/Шаги: восток (\d+); север (\d+)/);
      const fx=num(x)+num(e),fy=num(y)+num(n);
      const row=fromRows(a.split('\n\n')[1]).find(r=>num(r[0])===fx&&num(r[1])===fy);
      return fx+'-'+fy+'-'+row[2];
    }
    case 17: {
      const mark=field(a,'Целевая контрольная метка: ');
      return fromRows(a.split('\n\n')[1]).filter(r=>r[2]===mark&&r[3]==='yes').sort((l,r)=>num(l[0])-num(r[0]))[0][0];
    }
    case 18: {
      const lines=a.split('\n').filter(l=>/^\d+: /.test(l));
      const grid=Object.fromEntries(lines.map(l=>[l.split(': ')[0],l.split(': ')[1].split(' ')]));
      return field(a,'Пары row-col: ').split(' ').map(pair=>{const [row,col]=pair.split('-');return grid[row][num(col)-1];}).join('');
    }
    case 19: {
      const mode=fromRows(a).filter(r=>r[1]==='mode');
      const i=mode.findIndex(r=>r[2]!=='SAFE');
      return mode[i][0]+'-'+mode.slice(i+1).find(r=>r[2]==='SAFE')[0];
    }
    case 20: {
      const key=parseInt(field(a,'Ключ hex: ').slice(2),16);
      const bytes=Buffer.from(field(a,'Base64: '),'base64');
      return Buffer.from(Array.from(bytes).reverse().map(b=>b^key)).toString('ascii');
    }
    case 21: {
      const s=Buffer.from(field(a,'Base64: '),'base64').toString('ascii');
      return [...s].map(c=>alpha[(alpha.indexOf(c)+13)%26]).join('');
    }
    case 22: {
      const [head,seq]=a.split('\nОбразцы: ');
      const lookup=Object.fromEntries(rowsAfter(head,'Палитра:\n'));
      return seq.split(' ').map(c=>lookup[c]).join('');
    }
    case 23: {
      const [head,grid]=a.split('\nМатрица:\n');
      const lookup=Object.fromEntries(rowsAfter(head,'Таблица переходов:\n'));
      return grid.split(/\s+/).filter(c=>c!=='STOP').map(c=>lookup[c]).join('');
    }
    case 24: {
      const events=fromRows(a).filter(r=>r[1]==='OK').sort((x,y)=>num(x[0])-num(y[0]));
      return Buffer.from(events.map(r=>parseInt(r[2],2))).toString('ascii');
    }
    default: throw new Error('No adapted task solver: '+id);
  }
}

// Direct factory contract verifies the module even when tested before catalog integration.
const make=(n,title,category,difficulty,description,create)=>({id:'v2-'+String(n).padStart(3,'0'),title,category,difficulty,points:{easy:100,medium:200,hard:300}[difficulty],description,create});
const challenge=(artifact,answer,hints)=>({artifact,answer:String(answer),hints});
const directCatalog=makeLegacyCatalog(make,challenge);
function referenceRng(secret,uid,id) {
  let counter=0;
  return {
    int(min,max) {
      return min+createHmac('sha256',secret).update(JSON.stringify([uid,id,counter++])).digest().readUInt32BE(0)%(max-min+1);
    },
    letters(n) {
      return Array.from({length:n},()=>alpha[this.int(0,25)]).join('');
    },
  };
}
function directInstance(c,secret,uid) {
  const {create,...meta}=c;
  return {...meta,...create(referenceRng(secret,uid,c.id))};
}

test('each adapted old level has its stable ordinal, server difficulty and safe metadata',()=>{
  assert.equal(directCatalog.length,24);
  assert.equal(new Set(directCatalog.map(c=>c.id)).size,24);
  for(const [i,c] of directCatalog.entries()) {
    assert.equal(c.id,'v2-'+String(i+21).padStart(3,'0'));
    assert.equal(c.legacyLevel,i+1);
    assert.equal(c.points,{easy:100,medium:200,hard:300}[c.difficulty]);
    assert.ok(['web','osint','crypto','pwn','sql','forensics'].includes(c.category));
    assert.ok(c.title&&c.description);
  }
});

test('24 adapted exercises can all be solved from artifact alone across 32 fictional UIDs',()=>{
  for(const c of directCatalog) {
    for(let n=0;n<32;n++) {
      const uid='test-legacy-'+n;
      const instance=directInstance(c,'test-legacy-secret',uid);
      const independent=solveLegacy(c.id,instance.artifact);
      assert.ok(typeof independent==='string'&&independent.length>0,c.id+' public solver returned a string');
      assert.equal(normalizeAnswer(independent),normalizeAnswer(instance.answer),c.id+' independent solve');
      assert.deepEqual(instance,directInstance(c,'test-legacy-secret',uid),c.id+' deterministic');
      assert.ok(Array.isArray(instance.hints)&&instance.hints.length>0);
      assert.ok(!instance.artifact.includes('https://')||!instance.artifact.replaceAll(/https:\/\/\S+\.invalid/g,'').includes('https://'),c.id+' no external targets');
      assert.doesNotMatch(instance.artifact,/<script\b|javascript:|onerror\s*=/i,c.id+' static only');
    }
    const a=directInstance(c,'test-legacy-secret','alice');
    const b=directInstance(c,'different-test-legacy-secret','alice');
    const d=directInstance(c,'test-legacy-secret','bob');
    assert.notEqual(a.artifact,b.artifact,c.id+' changed secret');
    assert.notEqual(a.artifact,d.artifact,c.id+' changed UID');
  }
});

test('appended production catalog uses exact same deterministic descriptors and does not expose answers',()=>{
  // Root appends the factory after the untouched initial twenty. Test the real path, too.
  assert.equal(challengeIds.length,44);
  for (const c of directCatalog) {
    const meta=metadata.find(m=>m.id===c.id);
    assert.ok(meta,c.id);
    assert.equal(meta.legacyLevel,c.legacyLevel);
    for(let i=1;i<=12;i++){
      const uid='test-production-'+i;
      const instance=getInstance('test-production-legacy-key',uid,c.id);
      assert.ok(instance,c.id);
      assert.equal(normalizeAnswer(solveLegacy(c.id,instance.artifact)),normalizeAnswer(instance.answer),c.id+' real factory solve');
      assert.deepEqual(instance,directInstance(c,'test-production-legacy-key',uid));
      const pub=asPublic(instance,false,true);
      assert.equal(Object.hasOwn(pub,'answer'),false);
      assert.equal(Object.hasOwn(pub,'create'),false);
      assert.equal(pub.solved,false);
      assert.equal(pub.legacyLevel,c.legacyLevel);
    }
  }
});
