import {validBusinessDate} from './effective-dated-value.mjs';
const fail=(message,status=422)=>Object.assign(Error(message),{status});
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
export async function saveLaborPdfSource(db,bucket,input,actor){
 if(!/^[a-f0-9-]{36}$/i.test(input.uploadId||'')||!validBusinessDate(input.effectiveFrom)||typeof input.name!=='string'||input.name.length>240||!input.name.toLowerCase().endsWith('.pdf'))throw fail('Tên PDF, ngày hiệu lực hoặc mã lần tải không hợp lệ. Chọn lại file và ngày hiệu lực.');
 let bytes;try{bytes=Uint8Array.from(atob(input.base64||''),c=>c.charCodeAt(0));}catch{throw fail('Không đọc được nội dung tệp. Chọn lại PDF.');}
 if(!bytes.length||bytes.length>5*1024*1024||new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-')throw fail('Chọn PDF hợp lệ không quá 5 MiB. Xuất lại PDF dạng văn bản nếu cần.');
 const id=input.uploadId,key=`labor-hours/${id}/source.pdf`,checksum=await digest(bytes),now=new Date().toISOString();
 await db.prepare('INSERT OR IGNORE INTO file_objects VALUES (?,?,?,?,?,?,?,?,?,?,?)').bind(id,key,input.name,'application/pdf',bytes.length,'labor-hours',input.effectiveFrom,actor,now,checksum,'pending').run();
 const row=await db.prepare('SELECT * FROM file_objects WHERE file_id=?').bind(id).first();
 if(!row||row.module!=='labor-hours'||row.uploaded_by!==actor||row.checksum!==checksum||row.record_id!==input.effectiveFrom||row.original_name!==input.name)throw fail('Lần tải này đã gắn với tệp khác. Chọn lại file để tạo lần tải mới.',409);
 if(row.status==='ready')return row;
 await bucket.put(key,bytes,{httpMetadata:{contentType:'application/pdf'}});
 await db.batch([
  db.prepare("UPDATE file_objects SET status='ready' WHERE file_id=? AND status='pending'").bind(id),
  db.prepare("INSERT INTO app_records(entity,record_key,payload,updated_by,updated_at) SELECT 'admin_audit',?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),JSON.stringify({entity:'file_objects',key:id,action:'add',actor,at:now,after:{...row,status:'ready'}}),actor,now)
 ]);
 return {...row,status:'ready'};
}
export async function laborPdfReference(db,bucket,id){
 if(!id)return null;
 const row=await db.prepare("SELECT * FROM file_objects WHERE file_id=? AND module='labor-hours' AND status='ready'").bind(id).first();
 if(!row||!await bucket.head(row.object_key))throw fail('PDF gốc chưa lưu đầy đủ. Chọn lại file và thử Lưu trước khi cập nhật giờ công.',409);
 return {id:row.file_id,name:row.original_name,effectiveFrom:row.record_id};
}
