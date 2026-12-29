import {createProductionSnapshotCache} from '../lib/production-snapshot-cache.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {watchProductionRefresh} from '../lib/production-background-refresh.mjs';
import {createRefreshCoordinator} from '../lib/client-refresh-coordinator.mjs';
import {createProductionWorkspaceReader} from '../lib/production-workspace-reader.mjs';

function fixture(){
 const browser=Object.assign(new EventTarget(),{navigator:{onLine:true}});
 const page=Object.assign(new EventTarget(),{hidden:false});
 let now=0, timer, due;
 browser.setInterval=(fn,period)=>{timer=fn;due=now+period;return 1;};
 browser.clearInterval=()=>{timer=null;};
 return {browser,page,now:()=>now,at(time){
  now=time;
  if(timer&&due<=time){due+=15000;timer();}
 }};
}

test('same synthetic timeline: 13s initial request, focus burst and next poll',async t=>{
 async function replay(optimized){
  const clock=fixture(),starts=[];
  let complete,stop;
  const cache=createProductionSnapshotCache({now:clock.now,fetcher:()=>{
   starts.push(clock.now());
   return new Promise(resolve=>{complete=()=>resolve({orders:[]});});
  }});
  const reader=createProductionWorkspaceReader({read:cache.read});
  const flush=()=>new Promise(resolve=>setImmediate(resolve));
  const old=createRefreshCoordinator({now:clock.now});
  if(optimized){
   reader.subscribe(state=>{
    stop?.();
    if(!state.loading&&!state.error)stop=watchProductionRefresh(()=>reader.poll(),clock.browser,clock.page,clock.now);
   });
  }else{
   old.subscribe(()=>reader.refresh(true),{poll:false});
   clock.browser.setInterval(()=>reader.poll(),15000);
  }
  const initial=reader.setActive(true);
  await flush();
  for(let ms=1000;ms<=60000;ms+=1000){
   clock.at(ms);
   if(ms===14000||ms===16000||ms===17000){
    if(optimized)clock.browser.dispatchEvent(new Event('focus'));
    else old.refresh('focus');
   }
   if(starts.at(-1)+13000===ms)complete();
   await flush();
  }
  await initial;
  stop?.();
  return starts;
 }
 const before=await replay(false),after=await replay(true);
 t.diagnostic(JSON.stringify({before,after}));
 assert.deepEqual(after,[0,28000,56000]);
 assert.deepEqual(before,[0,14000,30000,45000,60000]);
});

test('hidden, offline and disposed views do not poll; paired wake events coalesce',()=>{
 const clock=fixture(),{browser,page}=clock;
 let calls=0;
 const stop=watchProductionRefresh(()=>calls++,browser,page,clock.now);
 page.hidden=true;
 clock.at(15000);
 browser.navigator.onLine=false;
 page.hidden=false;
 clock.at(30000);
 assert.equal(calls,0);
 browser.navigator.onLine=true;
 browser.dispatchEvent(new Event('online'));
 page.dispatchEvent(new Event('visibilitychange'));
 browser.dispatchEvent(new Event('focus'));
 assert.equal(calls,1);
 stop();
 clock.at(45000);
 browser.dispatchEvent(new Event('focus'));
 assert.equal(calls,1);
});
