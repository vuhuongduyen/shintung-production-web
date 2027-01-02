import test from 'node:test';
import assert from 'node:assert/strict';
import {runCopy,history} from '../lib/browser-full-backup.mjs';

class File {
 kind='file';
 constructor(name){this.name=name;}
 getFile(){return this.blob;}
 async createWritable(){
  let blob;
  return {write:data=>{blob=new Blob([data]);},close:()=>{this.blob=blob;},abort(){}};
 }
}
class Folder {
 kind='directory';items=new Map();
 constructor(name){this.name=name;}
 values(){return this.items.values();}
 child(name,type,options){
  assert.ok(!name.includes('/')&&name!=='..');
  if(!this.items.has(name)&&options?.create)this.items.set(name,new type(name));
  const item=this.items.get(name);
  if(!(item instanceof type))throw Error('missing or wrong type');
  return item;
 }
 getDirectoryHandle(name,opts){return this.child(name,Folder,opts);}
 getFileHandle(name,opts){return this.child(name,File,opts);}
 async removeEntry(name,opts){
  assert.equal(opts,undefined);
  if(this.items.get(name)?.items?.size)throw Error('nonempty');
  this.items.delete(name);
 }
}
const projectId='appgprj_6a8f9b8b6bc48191b07d8293bcb8402a';
function fixture(){
 const base=new Folder('backups');
 let count=0;
 async function run(days=0,options={}){
  const now=()=>new Date(2027,0,2-days,12,0,0);
  const id=crypto.randomUUID(),controller=new AbortController();
  const entries=['database/database.sql','source/ONSPA-source.zip','files/00000001.bin'].map(path=>({path,size:4}));
  const request=async(url,init)=>{
   assert.equal(init.headers['X-ONSPA-Backup-Login'],'user');
   if(url.endsWith('start')){
    count++;
    return Response.json({format:'ONSPA-FULL-BACKUP-v1',projectId,id,fileCount:1,recordCount:40,entries,...options.manifest});
   }
   if(url.endsWith('complete'))return Response.json({id,ok:true},{status:options.status||200});
   if(options.abort)controller.abort();
   return new Response(options.partial?'bad':'data');
  };
  return runCopy({base,request,login:'user',signal:controller.signal,now,manual:options.manual});
 }
 return {base,run,count:()=>count};
}
test('15 calendar days including today, manual copy, no duplicate daily run',async()=>{
 const {base,run,count}=fixture();
 const old=await run(15),keep=await run(14);
 assert.equal((await run()).removed,1);
 assert.equal(base.items.has(old.name),false);
 assert.ok(base.items.has(keep.name));
 assert.equal((await run()).existing,true);
 assert.equal(count(),3);
 await run(0,{manual:true});
 const saved=await history(base);
 assert.equal(saved.rows.length,3);
 assert.equal(saved.rows[0].bytes,12);
 assert.equal(saved.rows[0].records,40);
});
test('bad data, canceled session, denial and server mismatch never prune',async()=>{
 const {base,run}=fixture();
 const old=await run(30);
 for(const options of [{manifest:{projectId:'HR'}},{manifest:{entries:[{path:'../x'}, {},{}]}},{partial:true},{abort:true},{status:403},{status:409}]){
  await assert.rejects(run(0,options));
  assert.deepEqual([...base.items.keys()],[old.name]);
 }
});
test('unknown content, incomplete copies and malformed manifests are protected',async()=>{
 const {base,run}=fixture();
 const {name}=await run(15);
 const folder=base.items.get(name);
 folder.getFileHandle('personal.txt',{create:true});
 base.getDirectoryHandle('web-20250101-010203-abcdef12',{create:true});
 base.getDirectoryHandle('HR',{create:true});
 const result=await run();
 assert.equal(result.removed,0);
 assert.equal(result.skipped,2);
 assert.ok(folder.items.has('HOAN-TAT.json')&&base.items.has('HR'));
});
test('detects Windows completion and skips concurrent staging folders',async()=>{
 const {base,run,count}=fixture();
 const {name}=await run();
 const folder=base.items.get(name);
 base.items.delete(name);
 folder.name=name.slice(4);
 base.items.set(folder.name,folder);
 assert.equal((await run()).existing,true);
 base.getDirectoryHandle('_dang-tai-test',{create:true});
 await assert.rejects(run(0,{manual:true}),/Windows/);
 assert.equal(count(),1);
});

test('controller schedules catch-up, isolates login and does not queue a second tab',async t=>{
 const {browserBackup}=await import('../lib/browser-backup-controller.mjs');
 const saved=new Map(),folder=new Folder('backups'),w=new EventTarget(),page=new EventTarget();
 let allowed=true,locked=false,requests=0,selected=0,permission='granted',tick;
 const root={name:'WEBSITE ONSPA',getDirectoryHandle:async name=>{assert.equal(name,'backups');return folder;},queryPermission:async()=>permission};
 const db={close(){},transaction(){
  const tx={objectStore:()=>({get:key=>({result:saved.get(key)}),put:(value,key)=>{saved.set(key,value);return {};},delete:key=>{saved.delete(key);return {};}})};
  queueMicrotask(()=>tx.oncomplete());
  return tx;
 }};
 const idb={open(){const op={result:db};queueMicrotask(()=>op.onsuccess());return op;}};
 Object.assign(w,{indexedDB:idb,setInterval:fn=>{tick=fn;return 1;},clearInterval(){},showDirectoryPicker:async()=>{selected++;return root;},confirm:()=>true});
 const nav={locks:{request:async(key,opts,cb)=>{assert.equal(opts.ifAvailable,true);return cb(locked?null:{});}},onLine:true};
 const fetcher=async url=>{
  requests++;
  if(url==='/api/storage-capability')return Response.json({allowed});
  if(url==='/api/auth/session')return Response.json({authenticated:true,user:{login:'admin',isAdmin:true}});
  return Response.json({}, {status:409});
 };
 for(const [key,value] of Object.entries({window:w,document:page,navigator:nav,indexedDB:idb,fetch:fetcher})){
  const prev=Object.getOwnPropertyDescriptor(globalThis,key);
  Object.defineProperty(globalThis,key,{configurable:true,value});
  t.after(()=>{if(prev)Object.defineProperty(globalThis,key,prev);else delete globalThis[key];});
 }
 const flush=()=>new Promise(resolve=>setImmediate(resolve));
 const state={};
 const start=login=>browserBackup(login,patch=>Object.assign(state,patch));
 const control=start('admin');
 await flush();
 assert.equal(requests,0);
 await control.execute('choose');
 assert.equal(selected,1);
 assert.equal(saved.get('admin'),root);
 assert.equal(requests,3);
 control.stop();
 const another=start('other');
 await flush();
 assert.equal(requests,3);
 another.stop();
 locked=true;
 const duplicate=start('admin');
 await flush();
 assert.equal(requests,3);
 duplicate.stop();
 locked=false;
 permission='prompt';
 const denied=start('admin');
 await flush();
 assert.equal(requests,3);
 assert.match(state.message,/Kiểm tra kết nối/);
 denied.stop();
 permission='granted';nav.onLine=false;
 const retry=start('admin');
 tick();
 await flush();assert.equal(requests,3);
 nav.onLine=true;
 w.dispatchEvent(new Event('online'));
 await flush();assert.equal(requests,6);
 allowed=false;
 await retry.execute('manual');
 assert.equal(requests,8);
 assert.match(state.message,/không còn quyền/);
 await retry.execute('disconnect');
 assert.equal(saved.has('admin'),false);
 retry.stop();
});

async function addWindows(base,days){
 const other=fixture();
 const {name}=await other.run(days);
 const folder=other.base.items.get(name);
 folder.name=name.slice(4);
 base.items.set(folder.name,folder);
 return folder;
}
test('verified Windows copy prunes 60 expired copies once without downloading',async()=>{
 const {base,run,count}=fixture();
 const latest=await addWindows(base,0),boundary=await addWindows(base,14);
 for(let i=15;i<75;i++)await addWindows(base,i);
 base.getDirectoryHandle('_dang-tai-test',{create:true});
 await assert.rejects(run(),/Windows/);
 assert.equal(base.items.size,63);
 await base.removeEntry('_dang-tai-test');
 assert.deepEqual(await run(),{existing:true,removed:60,skipped:0});
 assert.deepEqual([...base.items.keys()],[latest.name,boundary.name]);
 assert.equal((await run()).removed,0);
 assert.equal(count(),0);
});
test('corrupt Windows file of same size and failed fallback cannot trigger cleanup',async()=>{
 const {base,run}=fixture();
 const old=await addWindows(base,15),latest=await addWindows(base,0);
 latest.getDirectoryHandle('source').getFileHandle('ONSPA-source.zip').blob=new Blob(['oops']);
 await assert.rejects(run(0,{partial:true}));
 assert.ok(base.items.has(old.name)&&old.items.has('HOAN-TAT.json'));
});
test('a verified Windows backup never removes unknown files inside old folders',async()=>{
 const {base,run}=fixture();
 const old=await addWindows(base,15);
 old.getFileHandle('notes.txt',{create:true});
 await addWindows(base,0);
 assert.deepEqual(await run(),{existing:true,removed:0,skipped:1});
 assert.ok(old.items.has('HOAN-TAT.json'));
});
