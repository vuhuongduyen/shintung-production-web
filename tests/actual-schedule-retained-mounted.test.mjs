import {trackBrowserChannels} from './helpers/browser-channels.mjs';const closeChannels=trackBrowserChannels();
import test,{after} from 'node:test';import assert from 'node:assert/strict';import {JSDOM} from 'jsdom';import {createTestServer} from './helpers/vite-test-server.mjs';
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://synthetic.test'});
for(const name of ['window','document','HTMLElement','Element','HTMLInputElement','HTMLButtonElement','MutationObserver','CustomEvent','Event','Node','NodeFilter','HTMLFormElement','getComputedStyle'])globalThis[name]=dom.window[name];
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=await import('react'),{act}=React,{createRoot}=await import('react-dom/client'),vite=await createTestServer(),originalFetch=globalThis.fetch;
const {default:Production}=await vite.ssrLoadModule('/components/production-management.tsx'),{clearProductionSnapshot}=await vite.ssrLoadModule('/lib/production-workflow-cache.ts'),{productionDisplayStore:store}=await vite.ssrLoadModule('/lib/production-display-store.mjs');
after(async()=>{globalThis.fetch=originalFetch;await vite.close();closeChannels();dom.window.close();});
const week='2026-11-02';
const data={orders:[],reports:[],events:[],employees:[],actualSchedules:[],approvedSchedules:['A','B'].flatMap(line=>[week,'2026-11-09'].map(week=>({key:week+':'+line,line,version:4,days:Array.from({length:7},(_,i)=>({date:new Date(Date.parse(week)+i*86400000).toISOString().slice(0,10),working:i<6,hcStart:'08:00',hcEnd:'17:00',lunchStart:'12:00',lunchEnd:'13:00',note:'SAVED-'+line,ot:false})),roster:[]}))),rights:{manager:true,hr:true,line:null}};
const flush=()=>act(async()=>{await new Promise(r=>setTimeout(r,5));});
async function until(check){for(let i=0;i<150;i++){await flush();if(check())return;}assert.ok(check());}
async function mount(user='TEST',line){const host=document.createElement('div');document.body.append(host);const root=createRoot(host);await act(async()=>root.render(React.createElement(Production,{mode:'schedule',operator:user,preferenceUser:user,sessionLine:line,actualScheduleAllowed:true})));return{host,close:async()=>{await act(async()=>root.unmount());host.remove();}};}
const button=(host,name)=>[...host.querySelectorAll('button')].find(b=>b.textContent.trim()===name||b.getAttribute('aria-label')===name);
async function choose(node,value){await act(async()=>{node.value=value;node.dispatchEvent(new Event('change',{bubbles:true}));});}
async function input(node,value){await act(async()=>{Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(node,value);node.dispatchEvent(new Event('input',{bubbles:true}));});}
const lineSelect=host=>[...host.querySelectorAll('select')].find(s=>s.options.length===2&&s.options[0].value==='A');
async function reset(scope='TEST:grants:all'){store.clear();clearProductionSnapshot();await store.activate(scope);store.put('view:actual-schedule:calendar:TEST:',{week,line:'A'});}

test('calendar restores selected week/Line and saved rows before delayed network, then updates without losing context',async t=>{
 await reset();let calls=0;globalThis.fetch=async()=>{calls++;return Response.json(data);};let screen=await mount();
 try{await until(()=>screen.host.querySelector('.actual-day-note'));await choose(lineSelect(screen.host),'B');await input(screen.host.querySelector('[aria-label="Tuần kế hoạch"]'),'2026-11-09');assert.equal(screen.host.querySelector('.actual-day-note').value,'SAVED-B');await screen.close();clearProductionSnapshot();
  let release;const gate=new Promise(r=>{release=r;});globalThis.fetch=async()=>{calls++;return gate;};const start=performance.now();screen=await mount();const displayMs=performance.now()-start;
  assert.equal(screen.host.querySelector('[aria-label="Tuần kế hoạch"]').value,'2026-11-09');assert.equal(lineSelect(screen.host).value,'B');assert.equal(screen.host.querySelector('.actual-day-note').value,'SAVED-B');assert.equal(button(screen.host,'Lưu thay đổi').getAttribute('aria-disabled'),'true');assert.equal(calls,2);
  const updated={...data,approvedSchedules:data.approvedSchedules.map(s=>({...s,version:5,days:s.days.map(d=>({...d,note:'NEW-'+s.line}))}))};release(Response.json(updated));await until(()=>screen.host.querySelector('.actual-day-note')?.value==='NEW-B');assert.equal(button(screen.host,'Lưu thay đổi').disabled,false);assert.equal(lineSelect(screen.host).value,'B');t.diagnostic(JSON.stringify({synthetic:true,displayMs,newDataMs:performance.now()-start}));
 }finally{await screen.close();store.clear();clearProductionSnapshot();}
});

test('monthly applied filters survive remount; unapplied toolbar drafts and edit reasons do not persist',async()=>{
 await reset();globalThis.fetch=async()=>Response.json(data);let screen=await mount();
 try{await until(()=>screen.host.querySelector('.actual-day-note'));await input(screen.host.querySelector('#actual-reason'),'UNSAVED');await act(async()=>button(screen.host,'Tổng hợp tháng').click());await choose(screen.host.querySelector('[aria-label="Line tra cứu"]'),'B');await input(screen.host.querySelector('[aria-label="Nhân viên tra cứu"]'),'Synthetic');await act(async()=>button(screen.host,'Tìm kiếm').click());await choose(screen.host.querySelector('[aria-label="Line tra cứu"]'),'A');await screen.close();screen=await mount();
 assert.equal(screen.host.querySelector('[data-actual-calendar]').hidden,true);assert.equal(screen.host.querySelector('[aria-label="Line tra cứu"]').value,'B');assert.equal(screen.host.querySelector('[aria-label="Nhân viên tra cứu"]').value,'Synthetic');const saved=store.get('view:actual-schedule:filters:TEST::A');assert.equal(saved.monthApplied.line,'B');assert.equal(saved.monthDraft.line,'B');await act(async()=>button(screen.host,'Quay lại').click());assert.equal(screen.host.querySelector('#actual-reason').value,'');
 }finally{await screen.close();store.clear();clearProductionSnapshot();}
});

test('changed account/grants/Line cannot restore old rows; 403 removes retained calendar',async()=>{
 await reset();globalThis.fetch=async()=>Response.json(data);let screen=await mount();
 try{await until(()=>screen.host.querySelector('.actual-day-note'));await screen.close();clearProductionSnapshot();await store.activate('OTHER:grants:B');let release;globalThis.fetch=()=>new Promise(r=>{release=r;});screen=await mount('OTHER','B');assert.equal(screen.host.querySelector('.actual-day-note'),null);release(Response.json({...data,approvedSchedules:[],rights:{manager:false,line:'B'}}));await until(()=>screen.host.querySelector('.actual-schedule'));assert.equal(lineSelect(screen.host).value,'B');assert.equal(lineSelect(screen.host).disabled,true);await screen.close();
 await reset();globalThis.fetch=async()=>Response.json(data);screen=await mount();await until(()=>screen.host.querySelector('.actual-day-note'));await screen.close();clearProductionSnapshot();globalThis.fetch=async()=>Response.json({error:'Denied'},{status:403});screen=await mount();await until(()=>screen.host.querySelector('[role="alert"]'));assert.equal(screen.host.querySelector('.actual-day-note'),null);assert.equal(store.active(),false);
 }finally{await screen.close();store.clear();clearProductionSnapshot();}
});

test('background refresh preserves unsaved draft and concurrency version; submit remains server checked',async()=>{
 await reset();let request;globalThis.fetch=async(url,opts)=>{if(opts?.method==='POST'){request=JSON.parse(opts.body);return Response.json({error:'Version changed'},{status:409});}return Response.json(data);};let screen=await mount();
 try{await until(()=>screen.host.querySelector('.actual-day-note'));await input(screen.host.querySelector('.actual-day-note'),'DRAFT');await input(screen.host.querySelector('#actual-reason'),'Synthetic change');await act(async()=>window.dispatchEvent(new CustomEvent('onspa-production-updated')));await flush();assert.equal(screen.host.querySelector('.actual-day-note').value,'DRAFT');await act(async()=>button(screen.host,'Lưu thay đổi').click());assert.equal(request.action,'schedule');assert.equal(request.approvedVersion,4);assert.equal(request.days[0].note,'DRAFT');assert.match(screen.host.textContent,/Version changed/);assert.equal(screen.host.querySelector('.actual-day-note').value,'DRAFT');
 }finally{await screen.close();store.clear();clearProductionSnapshot();}
});

test('daily warehouse ACK unlocks and displays saved rows while background refresh is still pending',async()=>{
 await reset();const originalNow=Date.now;Date.now=()=>Date.parse('2026-11-02T04:00Z');const employees=[{id:'SYNTHETIC-NV',name:'Quách Chanh Thảo',line:'A',active:true}];
 const initial={...data,employees,dailyOutputPolicy:{active:true}};let posts=0,gets=0,release;
 const gate=new Promise(resolve=>{release=resolve;});
 globalThis.fetch=async(url,options)=>{if(options?.method==='POST'){
  posts++;const input=JSON.parse(options.body);assert.equal(input.action,'warehouse-duty');assert.equal(input.rows.length,1);assert.equal(input.rows[0].date,week);
  return Response.json({event:{id:'ACK-WEEK'},events:[{id:'ACK-WEEK',kind:'warehouse-duty',week,line:'A',rows:input.rows}]});
 }gets++;return gets===1?Response.json(initial):gate;};
 const screen=await mount();
 try{await until(()=>screen.host.querySelector('.actual-day-note'));await act(async()=>button(screen.host,'Phụ kho').click());
  const picker=screen.host.querySelector('.warehouse-duty tbody select');assert.ok(picker);await choose(picker,'SYNTHETIC-NV');
  await act(async()=>button(screen.host,'Lưu ghi nhận').click());
  await until(()=>screen.host.querySelector('.warehouse-duty-note[aria-live]')?.textContent.includes('Đã lưu phụ kho'));
  assert.equal(posts,1);assert.ok([...screen.host.querySelectorAll('.warehouse-duty tbody select')].every(s=>s.value==='SYNTHETIC-NV'));
  const add=button(screen.host,'+ Thêm dòng');assert.ok(add);assert.equal(add.disabled,false);assert.equal(add.classList.contains('primary-button'),false);
  await until(()=>gets>1);assert.equal(add.disabled,false,'background GET is unresolved, but committed save is finished');
  await act(async()=>add.click());assert.equal(screen.host.querySelectorAll('.warehouse-duty tbody tr').length,2);
 }finally{Date.now=originalNow;release(Response.json(initial));await flush();await screen.close();store.clear();clearProductionSnapshot();}
});

test('missing week blocks entry immediately, keeps lookup, and reopens only for the matching approved Line/week',async()=>{
 await reset();let posts=0;globalThis.fetch=async(url,opts)=>{if(opts?.method==='POST')posts++;return Response.json({...data,approvedSchedules:data.approvedSchedules.filter(s=>s.key!==`${week}:A`)});};const screen=await mount();
 try{
  await until(()=>screen.host.querySelector('.actual-schedule-status'));
  const warning=screen.host.querySelector('.actual-schedule-status');assert.match(warning.textContent,/02\/11\/2026.*Line A/);assert.equal(warning.getAttribute('role'),'status');assert.doesNotMatch(warning.textContent,/Chưa có lịch/);
  assert.equal(screen.host.querySelector('.warehouse-duty'),null);assert.equal(screen.host.querySelector('#actual-reason').disabled,true);assert.equal(button(screen.host,'Lưu thay đổi').disabled,true);
  for(const b of screen.host.querySelectorAll('#hr-attendance-launch'))assert.equal(b.disabled,true);
  assert.equal(button(screen.host,'Thu hồi nhân sự'),undefined);
  assert.equal(screen.host.querySelector('[aria-label="Tuần kế hoạch"]').disabled,false);
  await choose(lineSelect(screen.host),'B');await until(()=>screen.host.querySelector('.actual-day-note'));assert.equal(screen.host.querySelector('.actual-schedule-status'),null);
  await act(async()=>button(screen.host,'Phụ kho').click());assert.ok(screen.host.querySelector('.warehouse-duty'));
  await choose(lineSelect(screen.host),'A');await until(()=>screen.host.querySelector('.actual-schedule-status'));assert.equal(screen.host.querySelector('.warehouse-duty'),null);
  await input(screen.host.querySelector('[aria-label="Tuần kế hoạch"]'),'2026-11-09');await until(()=>screen.host.querySelector('.actual-day-note'));assert.equal(screen.host.querySelector('.actual-schedule-status'),null);
  assert.equal(posts,0);
 }finally{await screen.close();store.clear();clearProductionSnapshot();}
});

test('removed approval blocks a retained edited calendar after background refresh without saving the draft',async()=>{
 await reset();let approved=true,posts=0;globalThis.fetch=async(url,opts)=>{if(opts?.method==='POST')posts++;return Response.json({...data,approvedSchedules:approved?data.approvedSchedules:[]});};const screen=await mount();
 try{
  await until(()=>screen.host.querySelector('.actual-day-note'));await input(screen.host.querySelector('.actual-day-note'),'UNSAVED');
  approved=false;await act(async()=>window.dispatchEvent(new CustomEvent('onspa-production-updated')));
  await until(()=>screen.host.querySelector('.actual-schedule-status'));
  assert.equal(screen.host.querySelector('.actual-day-note'),null);assert.equal(button(screen.host,'Lưu thay đổi').disabled,true);assert.equal(screen.host.querySelector('.warehouse-duty'),null);
  await act(async()=>button(screen.host,'Lưu thay đổi').click());assert.equal(posts,0);
 }finally{await screen.close();store.clear();clearProductionSnapshot();}
});


test('missing schedule guidance follows the matching persisted workflow stage after refresh',async()=>{
 await reset();const messages=[];const collect=e=>messages.push(e.detail.message);
 window.addEventListener('onspa-action-feedback',collect);
 let stage='draft';globalThis.fetch=async()=>Response.json({...data,approvedSchedules:data.approvedSchedules.filter(s=>s.key!==`${week}:A`),scheduleReadiness:[{key:`${week}:A`,stage},{key:`${week}:B`,stage:'pending'}]});const screen=await mount();
 try{
  for(const [next,pattern] of [['draft',/QLSX chưa xác nhận/],['await-sync',/chưa đồng bộ sang KHSX/],['pending',/Đang chờ KHSX xét duyệt/],['rejected',/KHSX đã từ chối/]]){
   stage=next;await act(async()=>window.dispatchEvent(new CustomEvent('onspa-production-updated')));
   const trigger=()=>button(screen.host,'Lưu thay đổi')?.closest('[data-feedback-button]');
   await until(()=>pattern.test(trigger()?.title||''));
   assert.doesNotMatch(screen.host.textContent, /Chưa có lịch làm việc được duyệt/);
   assert.equal(messages.length,0);
   await act(async()=>trigger().click());
   assert.match(messages.pop(),pattern);
   assert.equal(screen.host.querySelector('.warehouse-duty'),null);assert.equal(button(screen.host,'Lưu thay đổi').disabled,true);
  }
 }finally{window.removeEventListener('onspa-action-feedback',collect);await screen.close();store.clear();clearProductionSnapshot();}
});
test('a 503 HTML response preserves the duty draft and identifies the affected date without retrying',async()=>{
 await reset();const realNow=Date.now;Date.now=()=>Date.parse('2026-11-02T04:00Z');
 const employees=[{id:'SYNTHETIC-NV',name:'Quách Chanh Thảo',line:'A',active:true}];
 let posts=0;
 globalThis.fetch=async(url,options)=>{
  if(options?.method==='POST'){posts++;return new Response('<!DOCTYPE html>',{status:503});}
  return Response.json({...data,employees,dailyOutputPolicy:{active:true}});
 };
 const screen=await mount();
 try{
  await until(()=>screen.host.querySelector('.actual-day-note'));
  await act(async()=>button(screen.host,'Phụ kho').click());
  const picker=screen.host.querySelector('.warehouse-duty tbody select');
  await choose(picker,'SYNTHETIC-NV');
  await act(async()=>button(screen.host,'Lưu ghi nhận').click());
  await until(()=>screen.host.querySelector('[data-production-notice]')?.textContent.includes('Chưa xác nhận'));
  const notice=screen.host.querySelector('[data-production-notice]').textContent;
  assert.match(notice,/Phụ kho · Line A · 02\/11\/2026/);
  assert.doesNotMatch(notice,/DOCTYPE|Unexpected token/);
  assert.equal(picker.value,'SYNTHETIC-NV');
  assert.equal(posts,1);
 }finally{Date.now=realNow;await screen.close();store.clear();clearProductionSnapshot();}
});

test('approved week never flashes missing-week guidance during initial bind or Line change',async()=>{
 await reset();globalThis.fetch=async()=>Response.json(data);
 const alerts=[];
 const observer=new MutationObserver(records=>{
  for(const record of records)for(const node of record.addedNodes){
   if(node.nodeType===1&&/Chưa có lịch làm việc được duyệt/.test(node.textContent))alerts.push(node.textContent);
  }
 });
 observer.observe(document.body,{childList:true,subtree:true});
 const screen=await mount();
 try{
  await until(()=>screen.host.querySelector('.actual-day-note'));
  await choose(lineSelect(screen.host),'B');
  await until(()=>screen.host.querySelector('.actual-day-note')?.value==='SAVED-B');
  assert.deepEqual(alerts,[]);
 }finally{observer.disconnect();await screen.close();store.clear();clearProductionSnapshot();}
});
