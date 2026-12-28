import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import ts from 'typescript';import {readFileSync} from 'node:fs';
const source=ts.transpileModule(readFileSync(new URL('../lib/client-action-audit.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function fixture(statuses=[]){const calls=[],events={},navigator={onLine:false},exports={};let id=0;const context={TextEncoder,exports,navigator,window:{addEventListener:(type,fn)=>events[type]=fn},document:{querySelector:()=>({textContent:'Lịch SX thực tế'})},crypto:{randomUUID:()=>`12345678-12345678-${++id}`},fetch:async(url,init)=>{calls.push({url,...JSON.parse(init.body)});const status=statuses.shift()??200;return {status,ok:status===200};}};vm.runInNewContext(source,context);return {calls,events,navigator,...exports};}
test('offline client reports retain their timestamp and flush once when online',async()=>{const c=fixture();c.recordClientAttempt({outcome:'ui-blocked',operation:'Lưu',reasonCode:'permission'});assert.equal(c.calls.length,0);c.navigator.onLine=true;c.events.online();await new Promise(r=>setImmediate(r));assert.equal(c.calls.length,1);assert.equal(c.calls[0].reasonCode,'permission');assert.equal(c.calls[0].menu,'Lịch SX thực tế');c.events.online();await new Promise(r=>setImmediate(r));assert.equal(c.calls.length,1);});
test('session change drops old queued reports rather than attributing them to the next user',async()=>{const c=fixture();c.recordClientAttempt({outcome:'ui-blocked',operation:'Lưu'});c.clearClientAttempts();c.navigator.onLine=true;c.events.online();await new Promise(r=>setImmediate(r));assert.equal(c.calls.length,0);});

const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('bound final UTF-8 JSON including keys, numeric arrays, escapes and Vietnamese; preserve attribution',async()=>{
 const c=fixture();c.navigator.onLine=true;
 const rows=Array.from({length:100},()=>Object.fromEntries(Array.from({length:24},(_,i)=>['quantityColumn'+i,1234])));
 for(const submittedInput of [{rows},{name:'ấ'.repeat(16000)},{name:'"'.repeat(22000)}]){
  c.recordClientAttempt({operation:'Lưu',outcome:'attempted',record:'LSX1',requestId:'abc',submittedInput});
  await tick();
  const {url,...body}=c.calls.at(-1);
  assert.ok(Buffer.byteLength(JSON.stringify(body))<=32000);
  assert.equal(body.submittedInput.limited,true);assert.equal(body.record,'LSX1');assert.equal(body.requestId,'abc');
 }
 c.recordClientAttempt({operation:'Tiếp',outcome:'attempted',submittedInput:{qty:2}});
 await tick();assert.equal(c.calls.length,4);assert.equal(c.calls.at(-1).submittedInput.qty,2);
});
test('413 retries only once with same ID and does not block the next receipt even if rejected again',async()=>{
 const c=fixture([413,413,200]);c.navigator.onLine=true;
 c.recordClientAttempt({operation:'first',outcome:'attempted',submittedInput:{qty:1}});
 c.recordClientAttempt({operation:'next',outcome:'attempted'});
 await tick();assert.equal(c.calls.length,3);assert.equal(c.calls[0].id,c.calls[1].id);
 assert.equal(c.calls[1].submittedInput.limited,true);assert.equal(c.calls[2].operation,'next');
});
test('session change during 413 does not send the previous account fallback',async()=>{
 const c=fixture([413,200]);c.navigator.onLine=true;
 c.recordClientAttempt({operation:'old',outcome:'attempted'});c.clearClientAttempts();
 c.recordClientAttempt({operation:'new',outcome:'attempted'});await tick();
 assert.deepEqual(c.calls.map(x=>x.operation),['old','new']);
});

test('real receipt handler accepts the compact event and the next event in order',async()=>{
 const {clientReceipt}=await import('../worker/action-audit.mjs');
 const stored=[];
 const DB={prepare:()=>({bind:(_key,json)=>({run:async()=>stored.push(JSON.parse(json))})})};
 const post=body=>clientReceipt(new Request('https://test.invalid/api/action-audit',{
  method:'POST',headers:{origin:'https://test.invalid','content-type':'application/json'},body:JSON.stringify(body)
 }),{DB},{userId:'synthetic'});
 const rows=Array.from({length:100},()=>Object.fromEntries(Array.from({length:24},(_,i)=>['quantityColumn'+i,1234])));
 const large={operation:'Lưu',outcome:'attempted',requestId:'large-request',submittedInput:{request:{rows}}};
 assert.equal((await post({...large,id:'12345678-12345678'})).status,413);
 const c=fixture();c.navigator.onLine=true;
 c.recordClientAttempt(large);c.recordClientAttempt({operation:'Kiểm tra',outcome:'ui-blocked',submittedInput:{qty:4}});await tick();
 for(const {url,...event} of c.calls)assert.equal((await post(event)).status,200);
 assert.equal(stored.length,2);assert.equal(stored[0].actorId,'synthetic');assert.equal(stored[0].requestId,'large-request');
 assert.equal(stored[0].submittedInput.fields.limited,true);assert.equal(stored[1].submittedInput.fields.qty,4);
});
