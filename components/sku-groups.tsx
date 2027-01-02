"use client";
import {useCallback,useEffect,useRef,useState} from 'react';
import {FeedbackActionButton} from './action-feedback';
import {apiFetch} from '../lib/data-sync';
import {StandardToolbar,toolbar} from './standard-toolbar/StandardToolbar';
import {UiLabel} from './standard-toolbar/UiLabel';
import {DataTable} from './onspa-ui/DataTable';
export type SkuGroup={name:string;source:string;skuCount:number;createdBy:string|null;createdAt:string|null};
export function useSkuGroups(enabled:boolean,identity:string){
 const [groups,setGroups]=useState<SkuGroup[]>([]),[canCreate,setCanCreate]=useState(false),[canDelete,setCanDelete]=useState(false),[canMove,setCanMove]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState('');
 const sequence=useRef(0);
 const refresh=useCallback(async()=>{
  const token=++sequence.current;setLoading(true);setError('');
  try{const response=await apiFetch('/api/sku-groups',{cache:'no-store'}),data=await response.json();if(!response.ok)throw Error(data.error||'Không tải được danh mục nhóm sản phẩm.');if(sequence.current===token){setGroups(data.groups);setCanCreate(data.permissions.create);setCanDelete(!!data.permissions.remove);setCanMove(!!data.permissions.move);}}
  catch(e){if(sequence.current===token){setError(e instanceof Error?e.message:'Không tải được nhóm.');setGroups([]);setCanCreate(false);setCanDelete(false);setCanMove(false);}}
  finally{if(sequence.current===token)setLoading(false);}
 },[identity]);
 useEffect(()=>{setGroups([]);setCanCreate(false);setCanDelete(false);setCanMove(false);setError('');if(enabled)void refresh();return()=>{sequence.current++;};},[enabled,refresh]);
 return {groups,canCreate,canDelete,canMove,loading,error,refresh};
}
export default function SkuGroups({state,onBack}:{state:ReturnType<typeof useSkuGroups>;onBack:()=>void}){
 const [pendingDelete,setPendingDelete]=useState(''),[adding,setAdding]=useState(false),[name,setName]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');const lock=useRef(false);
 async function save(){if(lock.current)return;lock.current=true;setBusy(true);setError('');setMessage('');try{
  const response=await apiFetch('/api/sku-groups',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'create',name})});const data=await response.json();if(!response.ok)throw Error(data.error||'Không lưu được nhóm.');setMessage(`Đã thêm nhóm: ${data.group.name}`);setName('');setAdding(false);await state.refresh();
 }catch(e){setError(e instanceof Error?e.message:'Không lưu được nhóm.');}finally{lock.current=false;setBusy(false);}}
 async function remove(){if(lock.current)return;lock.current=true;setBusy(true);setError('');setMessage('');try{const response=await apiFetch('/api/sku-groups',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'delete',name:pendingDelete,confirm:true})});const data=await response.json();if(!response.ok)throw Error(data.error||'Không xóa được nhóm.');setMessage(`Đã xóa nhóm: ${pendingDelete}`);setPendingDelete('');await state.refresh();}catch(e){setError(e instanceof Error?e.message:'Không xóa được nhóm.');}finally{lock.current=false;setBusy(false);}}
 return <main className="workspace sku-workspace"><section className="data-card master-standard-card" aria-label="Danh mục nhóm sản phẩm">
 <h1><UiLabel>Nhóm sản phẩm</UiLabel></h1>
 <p><UiLabel>Nhóm cũ được giữ nguyên tên, không tự gộp hoặc đổi nhóm của SKU. Nhóm mới chỉ thêm tại đây; khi tạo SKU chọn từ danh mục này.</UiLabel></p>
 <StandardToolbar name="Home" permissionFeedback={false} items={[
 toolbar.action({onClick:()=>{setAdding(true);setError('');},disabled:busy||state.loading,disabledExplanation:'Đang tải hoặc lưu nhóm. Vui lòng chờ.'},'Thêm nhóm',state.canCreate,'action'),
 ...(adding?[toolbar.field('Tên nhóm sản phẩm',[toolbar.input({value:name,onChange:e=>setName(e.target.value),maxLength:160,disabled:busy,'aria-label':'Tên nhóm sản phẩm'})]),toolbar.action({onClick:save,disabled:busy||!name.trim(),disabledExplanation:'Nhập tên nhóm trước khi lưu.'},'Lưu',state.canCreate,'action'),toolbar.action({onClick:()=>{setAdding(false);setName('');setError('');},disabled:busy},'Hủy nhập',true,'action')]:[]),
 toolbar.action({onClick:state.refresh,disabled:busy||state.loading},'Tải lại',true,'action'),
 toolbar.action({onClick:onBack,disabled:busy},'Quay lại',true,'back')
 ]}/>
 {pendingDelete&&<section role="alertdialog" aria-label="Xác nhận xóa nhóm"><p>Xóa nhóm “{pendingDelete}”? Chỉ xóa khi không còn SKU sử dụng. Dữ liệu SKU được giữ nguyên.</p><FeedbackActionButton className="outline-button" disabled={busy} disabledExplanation="Đang xử lý nhóm sản phẩm. Vui lòng chờ hoàn tất." onClick={remove}>Xác nhận xóa</FeedbackActionButton> <FeedbackActionButton className="outline-button" disabled={busy} disabledExplanation="Đang xử lý nhóm sản phẩm. Vui lòng chờ hoàn tất." onClick={()=>setPendingDelete('')}>Quay lại</FeedbackActionButton></section>}
 {(error||state.error)&&<p role="alert" className="leadtime-form-alert error">{error||state.error}</p>}
 {message&&<p role="status">{message}</p>}
 <p>{state.loading?'Đang tải danh mục…':`${state.groups.length} nhóm sản phẩm`}</p>
 <DataTable className="table-wrap"><table><thead><tr><th><UiLabel>Nhóm sản phẩm</UiLabel></th><th><UiLabel>Số SKU</UiLabel></th><th><UiLabel>Nguồn</UiLabel></th><th><UiLabel>Người tạo</UiLabel></th><th><UiLabel>Thời gian tạo</UiLabel></th>{state.canDelete&&<th><UiLabel>Thao tác</UiLabel></th>}</tr></thead><tbody>{state.groups.map(g=><tr key={g.name}><td>{g.name}</td><td>{g.skuCount}</td><td><UiLabel>{g.source==='legacy'?'Nhóm có sẵn trong dữ liệu cũ':'Danh mục nhóm'}</UiLabel></td><td>{g.createdBy||'—'}</td><td>{g.createdAt?new Date(g.createdAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}):'—'}</td>{state.canDelete&&<td><FeedbackActionButton className="outline-button" disabled={busy} disabledExplanation="Đang xử lý nhóm sản phẩm. Vui lòng chờ hoàn tất." onClick={()=>{setPendingDelete(g.name);setError('');}}>Xóa nhóm</FeedbackActionButton></td>}</tr>)}</tbody></table></DataTable>
 </section></main>;
}
