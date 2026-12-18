import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {engineResponse, planEngines, engineByKey} from '../scripts/local/engine-reads.mjs';

test('Engine index, current version, Plan sources and legacy stream stay below the D1 limit', async () => {
  const sql = new DatabaseSync(':memory:');
  sql.exec('CREATE TABLE app_records(entity TEXT,record_key TEXT PRIMARY KEY,payload TEXT,updated_by TEXT,updated_at TEXT)');
  let max = 0;
  function checked(value) {
    const bytes = Buffer.byteLength(JSON.stringify(value));
    max = Math.max(bytes,max);
    if (bytes > 32*1024*1024) throw Error('RPC exceeds 32 MiB');
    return value;
  }
  const db = {prepare(query) {
    const s = sql.prepare(query);
    return {bind(...args) {
      return {all:async()=>({results:checked(s.all(...args))}), first:async()=>checked(s.get(...args)??null)};
    }};
  }};
  const insert = sql.prepare("INSERT INTO app_records VALUES('production_engine',?,?,'TEST',?)");
  for (let i=0;i<512;i++) {
    const week = i===511?'2026-12-14':i===510?'15/12/2026':'2026-12-07';
    insert.run('v'+i,JSON.stringify({week,rows:[{sku:'TEST'+i}],metrics:['x'.repeat(91000)]}),String(i).padStart(4,'0'));
  }
  const before = performance.now();
  const legacy = sql.prepare("SELECT * FROM app_records WHERE entity='production_engine' ORDER BY updated_at DESC").all();
  assert.throws(()=>checked(legacy),/32 MiB/);
  console.log('Synthetic history MiB',max/1048576,'old rejection ms',performance.now()-before);
  max=0;
  const read = async query => (await (await engineResponse(db,new URLSearchParams(query))).json()).records;
  const start = performance.now();
  const weeks = await read('view=weeks');
  const pivot = performance.now();
  const current = await read('week=2026-12-14');
  console.log('index ms',pivot-start,'week ms',performance.now()-pivot);
  assert.equal(weeks.length,512);
  assert.deepEqual(weeks[0],{key:'v511',payload:{week:'2026-12-14'}});
  assert.deepEqual(current.map(r=>r.key),['v511']);
  assert.equal(current[0].payload.rows[0].sku,'TEST511');
  assert.deepEqual(await read('week=2026-12-21'),[]);
  assert.deepEqual((await planEngines(db,'2026-12-14')).map(r=>r.key),['v511','v510']);
  assert.equal(await engineByKey(db,"x' OR 1=1"),null);
  const all = await read('');
  assert.deepEqual(all.map(r=>r.key),legacy.map(r=>r.record_key));
  assert.deepEqual(all[0],current[0]);
  assert.ok(max<1024*1024);
  sql.close();
});
