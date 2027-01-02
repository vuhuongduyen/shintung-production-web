// Local only. Never pass an arbitrary path from a manifest to removeEntry.
const project='appgprj_6a8f9b8b6bc48191b07d8293bcb8402a';
const meta='_ONSPA_SOURCE.json';
const version=/^(\d{8}-\d{6})-([0-9a-f]{12})-[0-9a-f]{6}$/;
const stage=/^_source-moi-[0-9a-f]{32}$/;
const backupStage=/^_dang-tai-([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/;
function requireValid(ok){if(!ok)throw Error('Không xác minh được thư mục ONSPA.');}
async function digest(file){
 const bytes=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
 return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
}
async function read(dir,name){return (await dir.getFileHandle(name)).getFile();}
async function json(dir,name){return JSON.parse((await (await read(dir,name)).text()).replace(/^\uFEFF/,''));}
async function source(dir,prefix=''){
 const m=await json(dir,meta);
 requireValid(m.projectId===project&&m.format==='ONSPA-SOURCE-v1'&&Array.isArray(m.files)&&
  m.files.length>0&&m.files.length<=10000&&m.snapshotId.startsWith(prefix)&&
  await digest(new Blob([JSON.stringify(m.files)]))===m.snapshotId);
 return m;
}
async function idle(root,lock){
 // Windows opens these files with FileShare.None throughout the operation.
 const file=await read(await root.getDirectoryHandle('_sync'),lock);
 requireValid(file.size===0);
 await file.arrayBuffer();
}
async function directories(parent,pattern){
 const result=[];
 for await(const item of parent.values())if(item.kind==='directory'&&pattern.test(item.name))result.push(item);
 return result.sort((a,b)=>b.name.localeCompare(a.name));
}
async function verify(dir,entries,signal,cutoff=Infinity,partial=false){
 const files=new Map(),folders=new Set(),plan=[];
 for(const entry of entries){
  const parts=entry.path.split('/');
  requireValid(!files.has(entry.path)&&parts.every(p=>p&&p!=='.'&&p!=='..'&&!p.includes('\\')));
  files.set(entry.path,entry);
  for(let i=1;i<parts.length;i++)folders.add(parts.slice(0,i).join('/'));
 }
 async function walk(parent,prefix){
  for await(const item of parent.values()){
   signal.throwIfAborted();
   const path=prefix+item.name;
   if(item.kind==='directory'){
    requireValid(folders.has(path));
    await walk(item,path+'/');
    plan.push({parent,item});
   }else{
    const entry=files.get(path);
    requireValid(entry);
    const file=await item.getFile();
    requireValid(file.lastModified<cutoff&&entry.size===file.size);
    plan.push({parent,item,file,entry});
    files.delete(path);
   }
  }
 }
 await walk(dir,'');
 requireValid(partial||files.size===0);
 requireValid(plan.some(x=>x.file));
 for(let i=0;i<plan.length;i+=8){
  signal.throwIfAborted();
  await Promise.all(plan.slice(i,i+8).map(async x=>{
   if(x.file)requireValid(await digest(x.file)===x.entry.sha256);
  }));
 }
 return plan;
}
async function sourcePlan(dir,m,signal,cutoff){
 const file=await read(dir,meta);
 requireValid((await source(dir)).snapshotId===m.snapshotId);
 return verify(dir,[...m.files,{path:meta,size:file.size,sha256:await digest(file)}],signal,cutoff);
}
async function erase(parent,dir,plan,signal){
 requireValid(await dir.isSameEntry(await parent.getDirectoryHandle(dir.name)));
 // Only exact entries checked above. Preserve unrecognized files even if added mid-cleanup.
 for(const {parent:folder,item,file} of plan){
  signal.throwIfAborted();
  if(file){
   const latest=await item.getFile();
   requireValid(latest.size===file.size&&latest.lastModified===file.lastModified);
  }
  signal.throwIfAborted();
  await folder.removeEntry(item.name);
 }
 signal.throwIfAborted();
 await parent.removeEntry(dir.name);
}
export async function cleanSources(root,signal,progress=()=>{},now=Date.now()){
 const stats={versions:0,temporary:0,skipped:0};
 const cutoff=now-7*86400000;
 await idle(root,'sync.lock');
 const current=await root.getDirectoryHandle('source');
 const active=await source(current);
 const temp=await directories(root,stage);
 let versions;
 try{versions=await root.getDirectoryHandle('versions');}catch(e){if(e.name!=='NotFoundError')throw e;}
 const all=versions?await directories(versions,version):[];
 if(!temp.length&&all.length<=3)return stats;
 await sourcePlan(current,active,signal);
 let kept=0;
 for(const [i,dir] of [...all,...temp].entries()){
  signal.throwIfAborted();
  const isTemp=i>=all.length;
  progress(i+1,all.length+temp.length);
  try{
   const match=version.exec(dir.name);
   let plan;
   try{
    const m=await source(dir,match?.[2]);
    plan=await sourcePlan(dir,m,signal,isTemp?cutoff:Infinity);
   }catch(e){
    if(!isTemp||e.name!=='NotFoundError')throw e;
    plan=await verify(dir,active.files,signal,cutoff,true);
   }
   if(!isTemp&&kept<3){kept++;continue;}
   requireValid((await source(await root.getDirectoryHandle('source'))).snapshotId===active.snapshotId);
   await idle(root,'sync.lock');
   await erase(isTemp?root:versions,dir,plan,signal);
   if(isTemp)stats.temporary++;else stats.versions++;
  }catch{signal.throwIfAborted();stats.skipped++;}
 }
 return stats;
}
// Only remove interrupted payloads that have a byte-identical verified backup.
// A Windows staging area with completion metadata is preserved for inspection.
export async function cleanTransfers(root,base,verified,signal,now=Date.now()){
 let removed=0;
 for(const dir of await directories(base,backupStage)){
  try{
   await idle(root,'backup.lock');
   const plan=await verify(dir,verified.list,signal,now-7*86400000,true);
   await idle(root,'backup.lock');
   await erase(base,dir,plan,signal);
   removed++;
  }catch{signal.throwIfAborted();}
 }
 return removed;
}
