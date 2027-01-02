import {readRecordPages} from '../scripts/local/production-record-pages.mjs';
import {PlanError} from '../scripts/local/production-plan.mjs';

// Normalization is only for detecting new duplicates. Never rewrite legacy names.
export const groupIdentity=value=>String(value||'').normalize('NFKD').replace(/\p{M}/gu,'').replace(/[đĐ]/g,'d').replace(/\s+/g,' ').trim().toLowerCase();
export function skuGroupPermissions(actor){
 const admin=Boolean(actor?.isAdmin||['ADMIN','SUPER_ADMIN','site-owner','local-owner'].includes(actor?.role));
 const grants=(actor?.grants||[]).map(groupIdentity);
 const has=action=>grants.includes(groupIdentity(`Dữ liệu cơ bản / SKU Master / ${action}`));
 return {view:admin||has('Xem')||has('Thêm')||has('Sửa')||has('Xóa'),create:admin||has('Thêm'),remove:admin||has('Xóa'),move:admin||has('Sửa')};
}
export async function readSkuGroups(db,catalog){
 const stored=(await readRecordPages(db,{where:"entity='sku_group'"})).map(r=>JSON.parse(r.payload));
 const deleted=new Set(stored.filter(row=>row._deleted).map(row=>row.name));
 const names=new Map(stored.filter(row=>!row._deleted).map(row=>[row.name,{...row,skuCount:0}]));
 for(const record of catalog){const sku=record.payload||record;for(const name of new Set([sku.group,sku.currentData?.group])){
  if(typeof name!=='string'||!name.trim()||deleted.has(name))continue;
  if(!names.has(name))names.set(name,{name,source:'legacy',createdBy:null,createdAt:null,skuCount:0});
  if(name===sku.group&&!sku._deleted)names.get(name).skuCount++;
 }}
 return [...names.values()].sort((a,b)=>a.name.localeCompare(b.name,'vi'));
}
export function requireSkuGroup(name,groups){
 if(typeof name!=='string'||!name.trim()||!groups.some(g=>g.name===name))throw new PlanError('Nhóm sản phẩm chưa có trong danh mục. Chọn đúng nhóm đã có; nếu cần nhóm mới, đề nghị người có quyền Thêm SKU Master tạo tại Nhóm sản phẩm trước.',422);
}
export async function createSkuGroup(db,body,actor,catalog){
 if(!skuGroupPermissions(actor).create)throw new PlanError('Không có quyền thêm nhóm sản phẩm.',403);
 const name=typeof body.name==='string'?body.name.normalize('NFC').trim().replace(/\s+/g,' '):'';
 if(!name||name.length>160||/[\x00-\x1f\x7f]/.test(name))throw new PlanError('Nhập tên nhóm sản phẩm từ 1 đến 160 ký tự.',422);
 const groups=await readSkuGroups(db,catalog),identity=groupIdentity(name);
 const duplicate=groups.find(row=>groupIdentity(row.name)===identity);
 if(duplicate)throw new PlanError(`Nhóm đã có: ${duplicate.name}. Vui lòng chọn nhóm này; không tạo tên trùng khác dấu, chữ hoa/thường hoặc khoảng trắng.`,409);
 const now=new Date().toISOString(),key=`name:${encodeURIComponent(identity)}`;
 const payload={name,createdBy:actor.login,createdAt:now,source:'catalog',id:crypto.randomUUID()},raw=JSON.stringify(payload);
 const results=await db.batch([
 db.prepare("INSERT INTO app_records(entity,record_key,payload,updated_by,updated_at) VALUES('sku_group',?,?,?,?) ON CONFLICT(entity,record_key) DO UPDATE SET payload=excluded.payload,updated_by=excluded.updated_by,updated_at=excluded.updated_at WHERE json_extract(app_records.payload,'$._deleted')=1").bind(key,raw,actor.login,now),
 db.prepare("INSERT INTO app_records(entity,record_key,payload,updated_by,updated_at) SELECT 'admin_audit',?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),JSON.stringify({entity:'sku_group',key,action:'create',after:payload,actor:actor.login,at:now}),actor.login,now),
 db.prepare("DELETE FROM app_records WHERE entity='sku_group' AND record_key<>? AND json_extract(payload,'$.name')=? AND json_extract(payload,'$._deleted')=1 AND EXISTS(SELECT 1 FROM app_records WHERE entity='sku_group' AND record_key=? AND payload=?)").bind(key,name,key,raw)
 ]);
 if(results[0].meta.changes!==1)throw new PlanError('Nhóm vừa được người khác tạo. Tải lại danh mục để chọn.',409);
 return {ok:true,group:payload};
}
// Retain old names independently when an explicitly saved SKU leaves its group.
// Conditional writes run in the same transaction as the successful SKU save.
export function retainSkuGroupWrites(db,old,skuKey,saved,actor,now){
 return [...new Set([old?.group,old?.currentData?.group])].filter(name=>typeof name==='string'&&name.trim()).map(name=>db.prepare("INSERT INTO app_records(entity,record_key,payload,updated_by,updated_at) SELECT 'sku_group',?,?,?,? WHERE EXISTS(SELECT 1 FROM app_records WHERE entity='sku' AND record_key=? AND payload=?) ON CONFLICT(entity,record_key) DO NOTHING").bind(`legacy:${encodeURIComponent(name)}`,JSON.stringify({name,source:'legacy',createdBy:null,createdAt:null}),actor,now,skuKey,saved));
}

// The same predicate protects every SKU write against a concurrent group removal.
export const groupNotDeletedSql="NOT EXISTS(SELECT 1 FROM app_records WHERE entity='sku_group' AND json_extract(payload,'$.name')=? AND json_extract(payload,'$._deleted')=1)";
export async function deleteSkuGroup(db,body,actor,catalog){
 if(!skuGroupPermissions(actor).remove)throw new PlanError('Không có quyền xóa nhóm sản phẩm.',403);
 if(body.confirm!==true)throw new PlanError('Xác nhận xóa nhóm trước khi thực hiện.',422);
 const name=body.name;requireSkuGroup(name,await readSkuGroups(db,catalog));
 const used=catalog.filter(row=>{const p=row.payload||row;return p.group===name||p.currentData?.group===name;});
 if(used.length)throw new PlanError(`Không thể xóa nhóm “${name}”: còn ${used.length} SKU sử dụng (kể cả bản chờ xác nhận hoặc đã hủy). Chuyển các SKU sang nhóm phù hợp trước.`,409);
 const now=new Date().toISOString(),key=`deleted:${encodeURIComponent(name)}`;
 const payload={name,_deleted:true,deletedBy:actor.login,deletedAt:now,source:'catalog'};
 const result=await db.batch([
 db.prepare("INSERT INTO app_records(entity,record_key,payload,updated_by,updated_at) SELECT 'sku_group',?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM app_records WHERE entity='sku' AND (json_extract(payload,'$.group')=? OR json_extract(payload,'$.currentData.group')=?)) ON CONFLICT(entity,record_key) DO NOTHING").bind(key,JSON.stringify(payload),actor.login,now,name,name),
 db.prepare("INSERT INTO app_records(entity,record_key,payload,updated_by,updated_at) SELECT 'admin_audit',?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),JSON.stringify({entity:'sku_group',action:'delete',name,actor:actor.login,at:now}),actor.login,now),
 db.prepare("UPDATE app_records SET payload=json_set(payload,'$._deleted',json('true')),updated_by=?,updated_at=? WHERE entity='sku_group' AND json_extract(payload,'$.name')=? AND record_key<>? AND EXISTS(SELECT 1 FROM app_records WHERE entity='sku_group' AND record_key=? AND payload=?)").bind(actor.login,now,name,key,key,JSON.stringify(payload))
 ]);
 if(result[0].meta.changes!==1)throw new PlanError('Nhóm vừa thay đổi hoặc đang có SKU sử dụng. Tải lại danh mục để kiểm tra.',409);
 return {ok:true};
}
export async function moveSkuGroup(db,body,actor,catalog){
 if(!skuGroupPermissions(actor).move)throw new PlanError('Không có quyền sửa nhóm của SKU.',403);
 requireSkuGroup(body.group,await readSkuGroups(db,catalog));
 const key=String(body.key||'').trim().toUpperCase();
 const record=await db.prepare("SELECT payload FROM app_records WHERE entity='sku' AND record_key=?").bind(key).first();
 const old=record?JSON.parse(record.payload):catalog.find(row=>(row.key||row.code)===key)?.payload||catalog.find(row=>row.code===key);
 if(!old||old.cancelled||old._deleted)throw new PlanError('SKU không tồn tại hoặc đã hủy.',409);
 if(body.expectedRevision!==Number(old.revision||0))throw new PlanError('SKU đã thay đổi. Tải lại trước khi chuyển nhóm.',409);
 if(old.group===body.group&&(!old.currentData||old.currentData.group===body.group))throw new PlanError('SKU đã thuộc nhóm này.',422);
 const now=new Date().toISOString(),payload={...old,group:body.group,...(old.currentData?{currentData:{...old.currentData,group:body.group}}:{}),revision:Number(old.revision||0)+1},raw=JSON.stringify(payload);
 const write=record?db.prepare(`UPDATE app_records SET payload=?,updated_by=?,updated_at=? WHERE entity='sku' AND record_key=? AND payload=? AND ${groupNotDeletedSql}`).bind(raw,actor.login,now,key,record.payload,body.group):db.prepare(`INSERT INTO app_records(entity,record_key,payload,updated_by,updated_at) SELECT 'sku',?,?,?,? WHERE ${groupNotDeletedSql} ON CONFLICT(entity,record_key) DO NOTHING`).bind(key,raw,actor.login,now,body.group);
 const result=await db.batch([write,db.prepare("INSERT INTO app_records(entity,record_key,payload,updated_by,updated_at) SELECT 'sku_history',?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),JSON.stringify({sku:key,version:old.version||0,action:'group-change',changedBy:actor.login,changedAt:now,before:old,data:payload}),actor.login,now),...retainSkuGroupWrites(db,old,key,raw,actor.login,now)]);
 if(result[0].meta.changes!==1)throw new PlanError('SKU hoặc nhóm vừa thay đổi. Tải lại và đối chiếu trước khi lưu.',409);
 return {ok:true,payload};
}
