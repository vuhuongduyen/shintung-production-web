// File System Access only. Never enumerate outside the chosen backups directory.
const PROJECT='appgprj_6a8f9b8b6bc48191b07d8293bcb8402a';
const UUID=/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/;
const NAME=/^(?:web-)?(\d{8})-\d{6}-([a-f\d]{8})$/;
const META=['manifest.json','checksums.json','HUONG-DAN-PHUC-HOI.txt','HOAN-TAT.json'];
const two=n=>String(n).padStart(2,'0');
export function day(d){return String(d.getFullYear())+two(d.getMonth()+1)+two(d.getDate());}
function valid(ok){if(!ok)throw Error('Bản sao thiếu tệp, sai kích thước hoặc mã kiểm tra. Hãy kiểm tra ổ đĩa và thử lại.');}
function validate(m){
 valid(m?.projectId===PROJECT&&m.format==='ONSPA-FULL-BACKUP-v1'&&UUID.test(m.id)&&
   Number.isSafeInteger(m.recordCount)&&m.recordCount>=0&&Array.isArray(m.entries)&&
   m.entries.length>=2&&m.entries.length===m.fileCount+2);
 m.entries.forEach((e,i)=>{
  const path=i===0?'database/database.sql':i===1?'source/ONSPA-source.zip':'files/'+String(i-1).padStart(8,'0')+'.bin';
  valid(e.path===path&&Number.isSafeInteger(e.size)&&e.size>=0&&
   (i>=2||e.size>0)&&(!e.sha256||/^[a-f0-9]{64}$/i.test(e.sha256)));
 });
}
async function hash(blob){
 const bytes=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
 return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
}
async function locate(dir,path,create=false){
 const parts=path.split('/');
 if(parts.length===2)dir=await dir.getDirectoryHandle(parts.shift(),{create});
 return dir.getFileHandle(parts[0],{create});
}
async function json(dir,path){
 const file=await (await locate(dir,path)).getFile();
 return JSON.parse((await file.text()).replace(/^\uFEFF/,''));
}
async function inspect(dir){
 const name=NAME.exec(dir.name);
 valid(name);
 const done=await json(dir,META[3]),m=await json(dir,META[0]);
 validate(m);
 const time=new Date(done.completedAt);
 valid(Number.isFinite(time.valueOf())&&done.id===m.id&&m.id.startsWith(name[2])&&(day(time)===name[1]||(dir.name.startsWith('web-')&&day(new Date(time.getTime()-86400000))===name[1]))&&
  done.files===m.fileCount&&done.records===m.recordCount);
 const list=await json(dir,META[1]);
 valid(Array.isArray(list)&&list.length===m.entries.length);
 const paths=new Set(META);
 let bytes=0;
 for(const [i,e] of m.entries.entries()){
  const c=list[i];
  valid(c.path===e.path&&c.size===e.size&&/^[a-f\d]{64}$/i.test(c.sha256)&&
   (!e.sha256||e.sha256.toLowerCase()===c.sha256.toLowerCase()));
  paths.add(e.path);
  bytes+=e.size;
 }
 return {time:time.toISOString(),date:day(time),bytes,files:m.fileCount,records:m.recordCount,
  id:m.id,name:dir.name,paths,entries:m.entries,list};
}
async function checkFiles(dir,copy,verify,signal){
 // Require exactly the recognized structure. No recursive removeEntry calls.
 const remaining=new Set(copy.paths);
 const folders=[];
 for await(const item of dir.values()){
  if(item.kind==='file'){valid(remaining.delete(item.name));continue;}
  valid(['database','files','source'].includes(item.name));
  folders.push(item);
  for await(const child of item.values())valid(child.kind==='file'&&remaining.delete(item.name+'/'+child.name));
 }
 valid(!remaining.size);
 for(const [i,e] of copy.entries.entries()){
  signal.throwIfAborted();
  const file=await (await locate(dir,e.path)).getFile();
  valid(file.size===e.size);
  if(verify)valid(await hash(file)===copy.list[i].sha256.toLowerCase());
 }
 return folders;
}
export async function history(base,now=new Date(),verifyToday=true){
 const rows=[];let windowsBusy=false,skipped=0;
 for await(const dir of base.values()){
  if(dir.kind!=='directory')continue;
  if(/^_dang-tai-/.test(dir.name))windowsBusy=true;
  if(!NAME.test(dir.name))continue;
  try{
   const copy=await inspect(dir);
   if(verifyToday&&copy.date===day(now))await checkFiles(dir,copy,true,new AbortController().signal);
   const {paths,entries,list,...row}=copy;
   rows.push(row);
  }catch{skipped++;}
 }
 return {rows:rows.sort((a,b)=>b.time.localeCompare(a.time)),windowsBusy,skipped};
}
async function prune(base,newId,now,signal){
 const first=new Date(now);first.setDate(first.getDate()-14);
 let removed=0,skipped=0;
 const candidates=[];
 for await(const dir of base.values()){
  const match=NAME.exec(dir.name);
  if(dir.kind==='directory'&&match&&match[1]<day(first))candidates.push(dir);
 }
 for(const dir of candidates){
  signal.throwIfAborted();
  try{
   const old=await inspect(dir);
   if(old.id===newId||old.date>=day(first))continue;
   const folders=await checkFiles(dir,old,true,signal);
   signal.throwIfAborted();
   // Invalidate the completion marker first if removal is interrupted.
   await dir.removeEntry(META[3]);
   for(const e of old.entries){
    const [folder,name]=e.path.split('/');
    await folders.find(f=>f.name===folder).removeEntry(name);
   }
   for(const folder of folders)await dir.removeEntry(folder.name);
   for(const name of META.slice(0,3))await dir.removeEntry(name);
   await base.removeEntry(dir.name);
   removed++;
  }catch{signal.throwIfAborted();skipped++;}
 }
 return {removed,skipped};
}
export async function runCopy({base,login,signal,manual=false,progress=()=>{},request=fetch,now=()=>new Date()}){
 const started=now(),today=day(started);
 const existing=await history(base,started,true);
 if(existing.windowsBusy)throw Error('Có thư mục Windows đang tải. Chờ sao lưu hoàn tất hoặc kiểm tra nhật ký Windows.');
 // Only today's rows have passed the full on-disk hash check in history().
 const verified=existing.rows.find(row=>row.date===today);
 if(!manual&&verified){
  signal.throwIfAborted();
  return {existing:true,...await prune(base,verified.id,started,signal)};
 }
 const api=async(path,body)=>{
  signal.throwIfAborted();
  const response=await request('/api/full-backup/'+path,{signal,credentials:'same-origin',cache:'no-store',redirect:'error',
   method:body?'POST':'GET',headers:{'X-ONSPA-Backup-Login':encodeURIComponent(login),'Content-Type':'application/json'},
   body:body?JSON.stringify(body):undefined});
  if(!response.ok)throw Error(response.status===403?'Cần đăng nhập lại đúng tài khoản quản trị.':
   response.status===409?'Dữ liệu hoặc tệp đã thay đổi. Hãy sao lưu lại.':'Không tải được bản sao (HTTP '+response.status+'). Kiểm tra mạng và thử lại.');
  return response;
 };
 const m=await (await api('start',{})).json();
 validate(m);
 const checks=[],written=[];
 // Stable staging name. An incomplete folder never counts as a daily copy.
 const stamp=now();
 const name='web-'+day(stamp)+'-'+two(stamp.getHours())+two(stamp.getMinutes())+two(stamp.getSeconds())+'-'+m.id.slice(0,8);
 for await(const item of base.values())if(item.name===name)throw Error('Trùng tên bản sao. Hãy thử lại.');
 const dir=await base.getDirectoryHandle(name,{create:true});
 const write=async(path,blob)=>{
  signal.throwIfAborted();
  const file=await locate(dir,path,true);
  const out=await file.createWritable();
  written.push(path);
  try{await out.write(blob);await out.close();}catch(e){await out.abort().catch(()=>{});throw e;}
 };
 let completed=false;
 try{
  for(const [i,e] of m.entries.entries()){
   progress(i+1,m.entries.length);
   const blob=await (await api('item?id='+m.id+'&index='+i)).blob();
   valid(blob.size===e.size);
   const sha256=await hash(blob);
   if(e.sha256)valid(e.sha256.toLowerCase()===sha256);
   await write(e.path,blob);
   checks.push({path:e.path,size:e.size,sha256});
  }
  await write(META[0],JSON.stringify(m));
  await write(META[1],JSON.stringify(checks));
  await write(META[2],m.restoreGuide||'ONSPA FULL BACKUP v1');
  valid(JSON.stringify(await json(dir,META[0]))===JSON.stringify(m));
  valid(JSON.stringify(await json(dir,META[1]))===JSON.stringify(checks));
  for(const [i,e] of m.entries.entries()){
   signal.throwIfAborted();
   const saved=await (await locate(dir,e.path)).getFile();
   valid(saved.size===e.size&&await hash(saved)===checks[i].sha256);
  }
  const ack=await (await api('complete',{id:m.id})).json();
  valid(ack.ok===true&&ack.id===m.id);
  const finished=now();
  await write(META[3],JSON.stringify({id:m.id,completedAt:finished.toISOString(),files:m.fileCount,records:m.recordCount}));
  const copy=await inspect(dir);
  valid(copy.id===m.id);
  completed=true;
  return {name,...await prune(base,m.id,finished,signal)};
 }finally{
  if(!completed){
   // Remove only the files this failed attempt created.
   for(const path of written.reverse()){
    const parts=path.split('/');
    try{
     const parent=parts.length===2?await dir.getDirectoryHandle(parts.shift()):dir;
     await parent.removeEntry(parts[0]);
    }catch{}
   }
   for(const sub of ['database','source','files'])await dir.removeEntry(sub).catch(()=>{});
   await base.removeEntry(name).catch(()=>{});
  }
 }
}

// A stale Windows staging folder otherwise blocks the normal backup checks.
export async function recoverTransfers(base,clean,signal){
 const state=await history(base,new Date(),false);
 if(!state.windowsBusy||!state.rows.length)return 0;
 const dir=await base.getDirectoryHandle(state.rows[0].name);
 const copy=await inspect(dir);
 await checkFiles(dir,copy,true,signal);
 return clean(copy);
}
