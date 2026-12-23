// The permanent key owns credentials, grants, Line rules and historical references.
// Only the password sign-in form resolves the mutable ID. Internal lookups keep the key.
export async function signInUser(db,identifier){
 const row=await db.prepare(`SELECT record_key,payload FROM app_records
   WHERE entity='users' AND (
     lower(coalesce(json_extract(payload,'$.loginId'),record_key))=lower(?)
     OR lower(json_extract(payload,'$.email'))=lower(?))
   ORDER BY CASE WHEN lower(coalesce(json_extract(payload,'$.loginId'),record_key))=lower(?) THEN 0 ELSE 1 END LIMIT 1`)
   .bind(identifier,identifier,identifier).first();
 if(!row)return null;
 const user=JSON.parse(row.payload);
 return user.active===true&&!user._deleted?{...user,login:row.record_key}:null;
}

export function prepareUserEdit(body,old){
 const rename=Object.hasOwn(body,'renameLogin');
 if(rename){
  const id=body.renameLogin;
  if(!old||old._deleted||old.authMode==='quick_line'||/^(LINE_[AB]|SETUP_ADMIN)$/i.test(body.key))
   return 'Không thể đổi ID của tài khoản này.';
  if(typeof id!=='string'||!/^[a-z0-9][a-z0-9._-]{0,99}$/i.test(id)||/^(LINE_[AB]|SETUP_ADMIN)$/i.test(id))
   return 'ID cần bắt đầu bằng chữ hoặc số, tối đa 100 ký tự. Chỉ dùng chữ không dấu, số, dấu chấm, gạch ngang hoặc gạch dưới. ID hệ thống được giữ riêng.';
  if(id.toLowerCase()===(old.loginId||body.key).toLowerCase())
   return 'ID mới phải khác ID hiện tại. Hệ thống không phân biệt chữ hoa và chữ thường.';
  if(old.email&&[old.loginId||body.key,id].some(value=>value.toLowerCase()===old.email.toLowerCase()))
   return 'ID trùng email đăng nhập. Hãy cập nhật email riêng trước khi đổi ID.';
  body.payload={...old,loginId:id};
 }else{
  if(body.payload.login!==body.key||Array.isArray(body.payload))return 'ID tài khoản không khớp. Hãy mở lại danh sách.';
  if(Object.hasOwn(body.payload,'loginId')&&body.payload.loginId!==old?.loginId)return 'Hãy đổi ID trong Quản lý người dùng.';
  if(old?.loginId){
   body.payload.loginId=old.loginId;
   if(String(body.payload.email||'').toLowerCase()===body.key.toLowerCase())return 'Email không được trùng ID cũ.';
  }
 }
 return null;
}

// Guard the write itself so concurrent requests cannot claim the same ID.
// Also protect renamed IDs against a new account or a subsequent email edit.
export function userWrite(db,key,oldRow,payload,actor,now){
 const user=JSON.parse(payload);
 // Unchanged legacy identifiers must not block unrelated edits or deactivation.
 const old=oldRow?JSON.parse(oldRow.payload):null;
 const claimed=[!old&&key, user.loginId!==old?.loginId&&user.loginId, user.email!==old?.email&&user.email];
 const ids=JSON.stringify(claimed.filter(Boolean).map(id=>String(id).toLowerCase()));
 const available=`NOT EXISTS (
   SELECT 1 FROM app_records u, json_each(?) id
   WHERE u.entity='users' AND u.record_key<>? AND id.value IN
   (lower(u.record_key),lower(json_extract(u.payload,'$.loginId')),lower(json_extract(u.payload,'$.email')))
 )`;
 return oldRow
  ?db.prepare(`UPDATE app_records SET payload=?,updated_by=?,updated_at=?
     WHERE entity='users' AND record_key=? AND payload=? AND ${available}`)
    .bind(payload,actor,now,key,oldRow.payload,ids,key)
  :db.prepare(`INSERT INTO app_records(entity,record_key,payload,updated_by,updated_at)
     SELECT 'users',?,?,?,? WHERE ${available} ON CONFLICT(entity,record_key) DO NOTHING`)
    .bind(key,payload,actor,now,ids,key);
}
