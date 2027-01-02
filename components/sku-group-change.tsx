"use client";
import {useRef,useState} from 'react';
import {apiFetch} from '../lib/data-sync';
import {StandardToolbar,toolbar} from './standard-toolbar/StandardToolbar';
import {type SkuGroup} from './sku-groups';
export default function SkuGroupChange({sku,groups,onSaved,onClose}:{sku:{code:string;group:string;revision?:number};groups:SkuGroup[];onSaved:()=>Promise<unknown>;onClose:()=>void}){
 const [group,setGroup]=useState(sku.group),[error,setError]=useState(''),[busy,setBusy]=useState(false);const lock=useRef(false);
 async function save(){if(lock.current)return;lock.current=true;setBusy(true);setError('');try{const response=await apiFetch('/api/sku-group-change',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({key:sku.code,group,expectedRevision:Number(sku.revision||0)})});const data=await response.json();if(!response.ok)throw Error(data.error||'Không chuyển được nhóm.');await onSaved();onClose();}catch(e){setError(e instanceof Error?e.message:'Không chuyển được nhóm.');}finally{lock.current=false;setBusy(false);}}
 return <section className="data-card"><p>Chuyển nhóm cho SKU {sku.code}. Lưu có hiệu lực ngay, giữ nguyên trạng thái xác nhận và thông tin khác của SKU.</p><StandardToolbar permissionFeedback={false} items={[
 toolbar.field('Nhóm sản phẩm',[toolbar.select({value:group,onChange:e=>setGroup(e.target.value),disabled:busy,'aria-label':'Nhóm mới'},groups.map(g=><option key={g.name} value={g.name}>{g.name}</option>))]),
 toolbar.action({onClick:save,disabled:busy||group===sku.group},'Lưu',true,'action'),toolbar.action({onClick:onClose,disabled:busy},'Hủy nhập',true,'action')
 ]}/>{error&&<p role="alert" className="leadtime-form-alert error">{error}</p>}</section>;
}
