import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { metadata, getInstance, asPublic, challengeIds, normalizeAnswer } from '../src/catalog.js';

const alpha='ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const parseRows=block=>block.trim().split('\n').slice(1).map(line=>line.split(' | '));
function sqlSolve(artifact) {
  const db=new DatabaseSync(':memory:');
  try {
    const blocks=artifact.split('\n\n');
    const query=blocks.pop();
    for (const block of blocks) {
      const lines=block.split('\n');
      const table=lines.shift().replace(/^Таблица /,'').replace(/:$/,'');
      assert.match(table,/^[a-z_]+$/);
      const cols=lines.shift().split(' | ');
      for (const c of cols) assert.match(c,/^[a-z_]+$/);
      const rows=lines.map(line=>line.split(' | ').map(value=>/^\d+$/.test(value)?Number(value):value));
      const types=rows[0].map(v=>typeof v==='number'?'INTEGER':'TEXT');
      db.exec(`CREATE TABLE ${table} (${cols.map((c,i)=>c+' '+types[i]).join(',')})`);
      const insert=db.prepare(`INSERT INTO ${table} VALUES (${cols.map(()=>'?').join(',')})`);
      for (const row of rows) insert.run(...row);
    }
    assert.match(query,/^SELECT /);
    const result=db.prepare(query).all();
    assert.equal(result.length,1);
    return Object.values(result[0]).join('-');
  } finally {db.close();}
}

// Independent reference solver: derive answers exclusively from the public artifact;
// never read the hidden answer when calculating the expected value.
export function solveArtifact(id, a) {
  switch (id) {
    case 'v2-001': return Buffer.byteLength(a.split('\n\n')[1],'utf8').toString();
    case 'v2-002': return new URL(a).searchParams.get('code');
    case 'v2-003': {
      const [record,etag,client]=[a.match(/Номер записи: (\d+)/)[1],a.match(/Текущий ETag: "([^"]+)"/)[1],a.match(/If-None-Match: "([^"]+)"/)[1]];
      return `${etag===client?'304':'200'}-${record}`;
    }
    case 'v2-004': return parseRows(a).filter(r=>r[1]==='GET'&&r[2]==='/docs'&&r[3]==='200').sort((x,y)=>x[0].localeCompare(y[0])).at(-1)[4];
    case 'v2-005': return Buffer.from(a,'base64').toString('ascii');
    case 'v2-006': {
      const shift=Number(a.match(/\+(\d+)/)[1]);
      return [...a.split('Шифртекст: ')[1]].map(c=>alpha[(alpha.indexOf(c)-shift+26)%26]).join('');
    }
    case 'v2-007': {
      const key=parseInt(a.match(/0x([0-9A-F]+)/)[1],16);
      const bytes=a.split('Шифртекст (hex): ')[1].split(' ').map(s=>parseInt(s,16)^key);
      return Buffer.from(bytes).toString('ascii');
    }
    case 'v2-008': {
      const [key,cipher]=a.split('\n').map(l=>l.split(': ')[1]);
      return [...cipher].map((c,i)=>alpha[(alpha.indexOf(c)-alpha.indexOf(key[i%key.length])+26)%26]).join('');
    }
    case 'v2-009': {
      const route=a.match(/маршрута (\d+)/)[1];
      const row=parseRows(a.split('\n\n')[1]).find(r=>r[1]==='красный'&&r[2]==='08:40'&&r[3]===route);
      return [row[0],row[3]].join('-');
    }
    case 'v2-010': {
      const [,h,m,s]=a.match(/Локальное событие: (\d+):(\d+), UTC\+(\d+)/);
      const time=`${String(Number(h)-Number(s)).padStart(2,'0')}:${m}`;
      const row=parseRows(a.split('\n\n')[1]).find(r=>r[0]===time);
      return [row[0],row[1]].join('-');
    }
    case 'v2-011': {
      const row=parseRows(a).filter(r=>r[1]==='official'&&r[2]==='VALID').sort((x,y)=>Number(y[3])-Number(x[3]))[0];
      return [row[0],row[4]].join('-');
    }
    case 'v2-012':case 'v2-013':case 'v2-014':case 'v2-015': return sqlSolve(a);
    case 'v2-016': {
      const row=parseRows(a).find(r=>r[2]==='change_policy'&&r[3]==='denied');
      return `${row[1]}-${row[0].split(':')[1]}`;
    }
    case 'v2-017': {
      const [dns,http]=a.split('\n\n').map(block=>parseRows(block.split('\n').slice(1).join('\n')));
      const row=http.find(r=>r[1]==='200'&&dns.some(d=>d[0]===r[0]&&d[1]==='OK'));
      const d=dns.find(r=>r[0]===row[0]);
      return [row[2],...d[2].split('.').slice(-2)].join('-');
    }
    case 'v2-018': return Buffer.from(a.split(': ')[1].split(' ').map(s=>parseInt(s,16))).readUInt32LE().toString();
    case 'v2-019': {
      let bits=parseInt(a.match(/0x([0-9A-F]+)/)[1],16);
      bits=(bits|4)&~1;
      return String(bits);
    }
    case 'v2-020': {
      const bytes=Buffer.from(a.split('\n')[0].split(': ')[1].split(' ').map(s=>parseInt(s,16)));
      const header=bytes.readUInt16LE(0), payload=bytes.readUInt16LE(2), actual=Number(a.match(/Реально получено байт: (\d+)/)[1]);
      return `${header>=4&&header+payload<=actual?'ACCEPT':'REJECT'}-${header+payload}`;
    }
    default: throw new Error('Missing reference solver');
  }
}

test('44 distinct visible metadata records; exported preview has no instances or values',()=>{
  assert.equal(challengeIds.length,44);
  assert.equal(new Set(challengeIds).size,44);
  assert.deepEqual(JSON.parse(readFileSync(new URL('../catalog.public.json', import.meta.url),'utf8')),metadata);
  const categories=new Set(metadata.map(m=>m.category));
  assert.deepEqual([...categories].sort(),['crypto','forensics','osint','pwn','sql','web']);
  for (const c of metadata) {
    assert.deepEqual(Object.keys(c).sort(),['id','title','category','difficulty','points','description',...(c.legacyLevel===undefined?[]:['legacyLevel'])].sort());
    assert.equal(c.legacyLevel,Number(c.id.slice(-3))>20?Number(c.id.slice(-3))-20:undefined);
    assert.equal(c.points,{easy:100,medium:200,hard:300}[c.difficulty]);
  }
});

test('all 20 tasks are independently solvable across 12 distinct fictional users and rotate by secret',()=>{
  for(let n=1;n<=12;n++){
    for (const id of challengeIds.slice(0,20)) {
      const uid='test-'+n;
      const instance=getInstance('independent-test-key',uid,id);
      assert.equal(normalizeAnswer(solveArtifact(id,instance.artifact)),normalizeAnswer(instance.answer),id);
      assert.equal(instance.artifact,getInstance('independent-test-key',uid,id).artifact);
      assert.ok(instance.hints.length>0);
      const pub=asPublic(instance,false,true);
      assert.equal(Object.hasOwn(pub,'answer'),false);
      assert.equal(Object.hasOwn(pub,'create'),false);
      assert.equal(pub.solved,false);
    }
  }
  for(const id of challengeIds.slice(0,20)) {
    const a=getInstance('independent-test-key','alice',id);
    const b=getInstance('independent-other-key','alice',id);
    const c=getInstance('independent-test-key','bob',id);
    assert.notEqual(a.artifact,b.artifact,id+' changed secret');
    assert.notEqual(a.artifact,c.artifact,id+' changed uid');
  }
});
