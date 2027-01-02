'use client';
import {createContext,useContext,useEffect,useState,type ReactNode} from 'react';
import {StandardToolbar,toolbar} from './standard-toolbar/StandardToolbar';
import {LOCAL_TEST} from '../lib/runtime';

type Row={time:string;files:number;records:number;bytes:number;name:string};
type State={cleanup?:boolean;login:string;busy:boolean;connected:boolean;unsupported:boolean;message:string;rows:Row[];skipped:number;run:(action:string)=>void};
const BackupContext=createContext<State|null>(null);

export function BrowserBackupProvider({login,children}:{login:string;children:ReactNode}){
 const [state,setState]=useState<State|null>(null);
 useEffect(()=>{
  setState(null);
  if(!login||LOCAL_TEST)return;
  let disposed=false,stop:undefined|(()=>void);
  void import('../lib/browser-backup-controller.mjs').then(({browserBackup})=>{
   if(disposed)return;
   const initial={login,connected:false,busy:false,unsupported:false,rows:[],skipped:0,message:'',run:(action:string)=>void client.execute(action)};
   const client=browserBackup(login,(patch:Partial<State>)=>setState(prev=>({...initial,...(prev?.login===login?prev:{}),...patch})));
   stop=client.stop;
   setState(prev=>prev?.login===login?prev:initial);
  }).catch(()=>{if(!disposed)setState(null);});
  return()=>{disposed=true;stop?.();};
 },[login]);
 return <BackupContext.Provider value={state?.login===login?state:null}>{children}</BackupContext.Provider>;
}

export function BrowserBackupPanel(){
 const state=useContext(BackupContext);
 if(!state)return null;
 const {busy,connected,unsupported,run,rows,message}=state;
 const button=(text:string,action:string)=>toolbar.action({disabled:busy||unsupported,onClick:()=>run(action)},text);
 return <section className="source-sync-panel">
  <h3>Sao lưu tự động qua trình duyệt</h3>
  <p>Chọn <code>C:\WEBSITE ONSPA</code> trên máy riêng. Bản đầy đủ nằm trong <code>backups</code>, gồm dữ liệu, tài khoản, mã nguồn và tệp gốc. Không chia sẻ thư mục này.</p>
  <p>Giữ hôm nay và 14 ngày trước. Chỉ dọn bản cũ sau khi xác minh bản mới. Chỉ cần mở web bằng đúng tài khoản quản trị và còn quyền ghi. Khi máy tắt, mở lại web để sao lưu bù.</p>
  <p>Nếu Windows đã sao lưu hôm nay, web kiểm tra bản đó và tự dọn bản quá hạn khi kiểm tra đạt, không tải thêm bản trùng. Chương trình Windows cũ vẫn có thể tạo thêm bản. Sau khi thử thành công, chỉ nên bật một lịch.</p>
  <StandardToolbar name="SourceSync" items={[button('Chọn thư mục','choose'),button('Kiểm tra kết nối','check'),button('Sao lưu ngay','manual'),button('Ngắt kết nối','disconnect')]}/>
  {connected&&<div>
   <p>Dọn mã nguồn tự động {state.cleanup?'đang bật':'đang tắt'}. Giữ source hiện tại và 3 bản gần nhất trong versions. Chỉ dọn thư mục tạm đã xác minh quá 7 ngày. Không xóa tệp lạ.</p>
   <button type="button" disabled={busy} onClick={()=>run(state.cleanup?'disableCleanup':'enableCleanup')}>{state.cleanup?'Tắt dọn mã nguồn':'Bật dọn mã nguồn và chạy ngay'}</button>
  </div>}
  <p role="status">{connected?'Đã kết nối · WEBSITE ONSPA/backups':'Chưa xác nhận kết nối'} — {message}</p>
  {state.skipped>0&&<p>Có {state.skipped} thư mục chưa xác minh được. Kiểm tra trước khi khôi phục.</p>}
  {rows.length>0&&<details><summary>Gần nhất · {new Date(rows[0].time).toLocaleString('vi-VN')} · {(rows[0].bytes/1048576).toFixed(2)} MiB — Xem lịch sử</summary>
   <ol>{rows.map(row=><li key={row.name}>{new Date(row.time).toLocaleString('vi-VN')} · {row.name.startsWith('web-')?'Trình duyệt':'Windows'} · {(row.bytes/1048576).toFixed(2)} MiB · {row.records} bản ghi · {row.files} tệp gốc</li>)}</ol>
  </details>}
 </section>;
}
