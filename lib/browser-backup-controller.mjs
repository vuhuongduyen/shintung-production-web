import {day,history,runCopy} from './browser-full-backup.mjs';

let activeCopies=0;
export function backupRunning(){return activeCopies>0;}
const rw={mode:'readwrite'};
async function preference(login,handle=undefined){
 const db=await new Promise((resolve,reject)=>{
  const open=indexedDB.open('onspa-browser-backup-v1',1);
  open.onupgradeneeded=()=>open.result.createObjectStore('roots');
  open.onsuccess=()=>resolve(open.result);
  open.onerror=()=>reject(open.error);
 });
 try{
  return await new Promise((resolve,reject)=>{
   const tx=db.transaction('roots',handle===undefined?'readonly':'readwrite');
   const roots=tx.objectStore('roots');
   const result=handle===undefined?roots.get(login):handle?roots.put(handle,login):roots.delete(login);
   tx.oncomplete=()=>resolve(result.result);
   tx.onabort=()=>reject(tx.error);
  });
 }finally{db.close();}
}

export function browserBackup(login,notify){
 const abort=new AbortController(),signal=abort.signal;
 let busy=false,lastDay='',nextTry=0;
 const supported=!!(window.showDirectoryPicker&&window.indexedDB&&navigator.locks&&crypto.subtle);
 const report=patch=>{if(!signal.aborted)notify(patch);};
 async function execute(action){
  if(busy||signal.aborted||!supported)return;
  busy=true;
  const auto=action==='auto';
  try{
   // Picker and permission prompt must run in response to a user gesture.
   let picked;
   if(action==='choose'){
    picked=await window.showDirectoryPicker({mode:'readwrite',id:'onspa-backup'});
    if(picked.name.toLowerCase()!=='website onspa')throw Error('Chọn đúng thư mục WEBSITE ONSPA, không chọn thư mục backups bên trong.');
    if(!window.confirm('Bật sao lưu hằng ngày vào WEBSITE ONSPA/backups? Sau khi ghi bản mới thành công, web sẽ xóa trực tiếp các bản ONSPA quá 15 ngày, kể cả bản Windows hợp lệ. Hãy cất riêng mốc cần giữ trước khi bật.'))return;
   }
   await navigator.locks.request('onspa-full-backup-v1',{ifAvailable:true},async lock=>{
    if(!lock){report({message:'Tab khác đang sao lưu. Hãy kiểm tra lại sau.'});return;}
    signal.throwIfAborted();
    if(action==='disconnect'){
     await preference(login,null);
     lastDay='';
     report({connected:false,rows:[],message:'Đã dừng sao lưu qua trình duyệt. Các bản trên máy được giữ nguyên.'});
     return;
    }
    const root=picked||await preference(login);
    if(!root){report({connected:false,rows:[],message:'Chưa chọn thư mục.'});return;}
    if(root.name.toLowerCase()!=='website onspa')throw Error('Hãy chọn lại thư mục WEBSITE ONSPA.');
    report({busy:true,message:'Đang kiểm tra quyền và thư mục…'});
    let permission=await root.queryPermission(rw);
    if(permission!=='granted'&&!auto)permission=await root.requestPermission(rw);
    if(permission!=='granted')throw Error('Chọn Kiểm tra kết nối và cho phép đọc, ghi thư mục.');
    const session=await fetch('/api/auth/session',{cache:'no-store',signal});
    const identity=await session.json();
    if(!session.ok||!identity.authenticated||!identity.user?.isAdmin||identity.user.login!==login)
      throw Error('Cần đăng nhập lại đúng tài khoản quản trị.');
    signal.throwIfAborted();
    const capability=await fetch('/api/storage-capability',{cache:'no-store',signal});
    if(!capability.ok||(await capability.json()).allowed!==true)
      throw Error('Tài khoản không còn quyền Sao lưu & Bàn giao. Đã dừng sao lưu tự động.');
    signal.throwIfAborted();
    const base=await root.getDirectoryHandle('backups',{create:true});
    if(picked){await preference(login,picked);lastDay='';}
    report({connected:true});
    let message='Đã kết nối. Tự động sao lưu mỗi ngày khi mở web.';
    if(action!=='check'){
     activeCopies++;
     let result;
     try{result=await runCopy({base,login,signal,manual:action==='manual',
      progress:(count,total)=>report({message:'Đang sao lưu và kiểm tra tệp '+count+'/'+total+'. Giữ tab này mở.'})});}finally{activeCopies--;}
     message=(result.existing?'Đã xác minh bản hôm nay. ':'Sao lưu thành công. ') +
      'Đã dọn '+result.removed+' bản cũ.'+(result.skipped?' Có '+result.skipped+' thư mục cần kiểm tra.':'');
    }
    const info=await history(base,new Date(),action==='check');
    if(action!=='check')lastDay=info.rows.some(row=>row.date===day(new Date()))?day(new Date()):'';
    report({message,rows:info.rows,skipped:info.skipped});
   });
  }catch(e){
   if(e.name!=='AbortError'){
    const message=e.name==='NotAllowedError'?'Chọn Kiểm tra kết nối để cấp lại quyền thư mục.':
     e.name==='QuotaExceededError'?'Ổ đĩa không đủ chỗ. Giải phóng dung lượng rồi thử lại.':
     e.name==='NotFoundError'?'Thư mục không còn tồn tại. Chọn lại thư mục trên máy.':
     e.name==='TypeError'?'Kiểm tra kết nối mạng và thử lại.':e.message;
    report({connected:false,rows:[],message});
   }
  }finally{busy=false;nextTry=Date.now()+15*60_000;report({busy:false});}
 }
 function tick(){
  if(document.hidden||navigator.onLine===false||lastDay===day(new Date())||Date.now()<nextTry)return;
  void execute('auto');
 }
 function online(){nextTry=0;tick();}
 if(!supported)report({unsupported:true,message:'Dùng Chrome hoặc Edge trên máy tính và mở web qua HTTPS.'});
 else tick();
 const timer=window.setInterval(tick,60_000);
 window.addEventListener('online',online);
 document.addEventListener('visibilitychange',tick);
 return {execute,stop(){
  abort.abort();
  window.clearInterval(timer);
  window.removeEventListener('online',online);
  document.removeEventListener('visibilitychange',tick);
 }};
}
