import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {openDatabase,migrate,root} from '../scripts/local/database.mjs';
import {saveLaborPdfSource,laborPdfReference} from '../lib/labor-pdf-source.mjs';
import {buildLaborHoursRevision} from '../lib/labor-hours-revision.mjs';
import {siteApi} from '../worker/site-api.mjs';
import {passwordRecord} from '../worker/password-auth.mjs';

test('isolated PDF archive survives retry, rejects collisions and keeps each revision source',async()=>{
 const base=resolve(root,'.local-data/tests');mkdirSync(base,{recursive:true});const c=await openDatabase(mkdtempSync(resolve(base,'labor-pdf-')));
 try{
  await migrate(c.db);
  const bytes=Buffer.from('%PDF-1.4\nsynthetic test fixture\n%%EOF');const input={uploadId:crypto.randomUUID(),name:'Giờ công.pdf',effectiveFrom:'2027-01-02',base64:bytes.toString('base64')};
  await assert.rejects(saveLaborPdfSource(c.db,{put:async()=>{throw Error('offline');}},input,'fixture'),/offline/);
  await assert.rejects(laborPdfReference(c.db,c.bucket,input.uploadId),/chưa lưu đầy đủ/);
  const f=await saveLaborPdfSource(c.db,c.bucket,input,'fixture');
  assert.equal((await saveLaborPdfSource(c.db,c.bucket,input,'fixture')).file_id,f.file_id);
  assert.equal((await c.db.prepare('SELECT count(*) AS n FROM file_objects').first()).n,1);
  assert.deepEqual(Buffer.from(await(await c.bucket.get(f.object_key)).arrayBuffer()),bytes);
  await assert.rejects(saveLaborPdfSource(c.db,c.bucket,{...input,base64:Buffer.from('%PDF-changed').toString('base64')},'fixture'),/tệp khác/);
  await assert.rejects(saveLaborPdfSource(c.db,c.bucket,input,'other'),/tệp khác/);
  const ref=await laborPdfReference(c.db,c.bucket,f.file_id);
  const first=buildLaborHoursRevision({old:null,sku:'TEST',value:0,effectiveFrom:'2027-01-02',source:'PDF',sourceFile:ref,actor:'fixture',now:'2027-01-02T08:00:00Z',mode:'create',note:''});
  assert.equal(first.history.sourceFile.id,f.file_id);assert.equal(first.current.effectiveVersions[0].sourceFile.id,f.file_id);
  const second=buildLaborHoursRevision({old:first.current,sku:'TEST',value:0.2,effectiveFrom:'2027-01-03',source:'Nhập trực tiếp',actor:'fixture',now:'2027-01-03T08:00:00Z',mode:'edit',reason:'test',note:''});
  assert.equal(second.current.sourceFile,null);assert.equal(first.history.sourceFile.id,f.file_id);
  const cookies={},testPassword=crypto.randomUUID();
  for(const [login,role,actions] of [['writer','USER',['Xem','Thêm','Sửa']],['reader','USER',['Xem']],['admin','SUPER_ADMIN',[]]]){
   const pw=await passwordRecord(testPassword);
   await c.db.batch([c.db.prepare('INSERT INTO app_records VALUES(?,?,?,?,?)').bind('users',login,JSON.stringify({login,role,active:true}),login,'fixture'),c.db.prepare('INSERT INTO app_records VALUES(?,?,?,?,?)').bind('permissions',login,JSON.stringify({login,active:true,permissions:actions.map(a=>'Dữ liệu cơ bản / Giờ công / '+a).join(';')}),login,'fixture'),c.db.prepare('INSERT INTO auth_accounts VALUES(?,?,?,?,1,?)').bind(login,pw.hash,pw.salt,pw.iterations,'fixture')]);
   const r=await siteApi(new Request('https://test.invalid/api/auth/login',{method:'POST',headers:{origin:'https://test.invalid','content-type':'application/json'},body:JSON.stringify({login,password:testPassword})}),{DB:c.db,FILES:c.bucket});assert.equal(r.status,200);cookies[login]=r.headers.get('set-cookie').split(';')[0];
  }
  const call=(route,body,login='writer')=>siteApi(new Request('https://test.invalid'+route,{method:body?'POST':'GET',headers:{Cookie:cookies[login],...(body?{origin:'https://test.invalid','content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})}),{DB:c.db,FILES:c.bucket});
  assert.equal((await call('/api/labor-pdf-sources',{...input,uploadId:crypto.randomUUID()},'reader')).status,403);
  const r=await call('/api/labor-pdf-sources',{...input,uploadId:crypto.randomUUID()});assert.equal(r.status,200,await r.clone().text());const uploaded=(await r.json()).file;
  assert.equal((await call('/api/labor-pdf-sources')).status,200);
  const download=await call('/api/storage-download?id='+uploaded.file_id,null,'reader');assert.equal(download.status,200);assert.deepEqual(Buffer.from(await download.arrayBuffer()),bytes);
  assert.equal((await call('/api/labor-pdf-sources',{...input,uploadId:crypto.randomUUID()},'admin')).status,200);
  await c.db.prepare('INSERT INTO app_records VALUES(?,?,?,?,?)').bind('sku','PDFTEST1',JSON.stringify({code:'PDFTEST1',confirmation_status:'Đã xác nhận',usage_status:'Đang sử dụng'}),'fixture','fixture').run();
  const mutation={sku:'PDFTEST1',mode:'create',expectedVersion:0,laborHour:0.06,source:'PDF',sourceFileId:uploaded.file_id,effectiveFrom:input.effectiveFrom};
  assert.equal((await call('/api/labor-hours',{...mutation,sourceFileId:'missing'})).status,409);
  const saved=await call('/api/labor-hours',mutation);assert.equal(saved.status,200,await saved.clone().text());assert.equal((await saved.json()).history.sourceFile.id,uploaded.file_id);
  assert.equal((await call('/api/labor-hours',mutation)).status,409);
  assert.equal((await c.db.prepare("SELECT count(*) AS n FROM app_records WHERE entity='labor_hours_history'").first()).n,1);
 }finally{await c.close();}
});
