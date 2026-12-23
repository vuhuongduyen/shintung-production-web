import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {openDatabase,migrate,root} from '../scripts/local/database.mjs';
import {passwordRecord} from '../worker/password-auth.mjs';
import {siteApi} from '../worker/site-api.mjs';
import {recordRevision} from '../lib/record-revision.mjs';

test('admin can rename a password ID without moving the account, grants, Line or history',async()=>{
 const base=resolve(root,'.local-data/tests');mkdirSync(base,{recursive:true});
 const c=await openDatabase(mkdtempSync(resolve(base,'rename-')));
 const db=c.db,secret=crypto.randomUUID();
 const call=(path,body,cookie='')=>siteApi(new Request('https://test.invalid/api/'+path,{
  method:body?'POST':'GET',headers:{cookie,origin:'https://test.invalid','content-type':'application/json'},
  ...(body?{body:JSON.stringify(body)}:{})
 }),{DB:db,FILES:c.bucket});
 const login=id=>call('auth/login',{login:id,password:secret});
 const cookie=async id=>(await login(id)).headers.get('set-cookie').split(';')[0];
 const row=(key,entity='users')=>db.prepare('SELECT * FROM app_records WHERE entity=? AND record_key=?').bind(entity,key).first();
 try{
  await migrate(db);
  const pw=await passwordRecord(secret);
  const user={login:'staff1',email:'staff1@example.test',line:'B',name:'Nhân viên thử',department:'QLSX',role:'USER',active:true};
  const insert=(entity,key,data)=>db.prepare('INSERT INTO app_records VALUES(?,?,?,?,?)').bind(entity,key,JSON.stringify(data),'TEST','test');
  for(const account of [user,{login:'boss',role:'SUPER_ADMIN',active:true},{login:'staff2',role:'USER',active:true}]){
   await db.batch([insert('users',account.login,account),db.prepare('INSERT INTO auth_accounts VALUES(?,?,?,?,1,?)').bind(account.login,pw.hash,pw.salt,pw.iterations,'test')]);
  }
  await db.batch([insert('permissions','staff1',{login:'staff1',active:true,permissions:'SX báo công'}),
   insert('production_event','past',{byId:'staff1',line:'B'}),insert('admin_audit','past',{actor:'staff1'})]);
  const admin=await cookie('boss'),staff=await cookie('staff1');
  const snapshot=()=>Promise.all([row('staff1','permissions'),row('past','production_event'),row('past','admin_audit'),db.prepare("SELECT * FROM auth_accounts WHERE login='staff1'").first()]);
  const before=await snapshot();
  const state=async token=>(await(await call('site-session',null,token)).json()).user;
  const original=await state(staff);
  const edit=async (key,id,token=admin)=>call('records',{entity:'users',key,renameLogin:id,payload:{login:key,role:'SUPER_ADMIN'},expectedRevision:await recordRevision((await row(key)).payload)},token);
  assert.equal((await edit('staff1','newid',staff)).status,403);
  for(const id of ['BoSs','STAFF1','LINE_A','SETUP_ADMIN','bad id',''])assert.equal((await edit('staff1',id)).status,409,id);
  assert.equal((await call('auth/admin/line-users',{},admin)).status,200);
  assert.equal((await edit('LINE_B','other')).status,409);
  const oldRevision=await recordRevision((await row('staff1')).payload);
  const result=await edit('staff1','newid');
  assert.equal(result.status,200,await result.text());
  assert.equal((await call('records',{entity:'users',key:'staff1',renameLogin:'oops',payload:user,expectedRevision:oldRevision},admin)).status,409);
  assert.equal((await edit('staff2','NEWID')).status,409);
  assert.equal((await call('records',{entity:'users',key:'newid',payload:{login:'newid'},expectedRevision:null},admin)).status,409);
  assert.equal((await login('staff1')).status,401);
  assert.equal((await login(user.email)).status,200);
  assert.deepEqual(await state(await cookie('NEWID')),original);
  assert.deepEqual(await state(staff),original);
  const saved=JSON.parse((await row('staff1')).payload);
  for(const key of Object.keys(user))assert.equal(saved[key],user[key]);
  assert.equal(saved.loginId,'newid');
  const profile=async payload=>call('records',{entity:'users',key:'staff1',payload,expectedRevision:await recordRevision((await row('staff1')).payload)},admin);
  assert.equal((await profile({...user,loginId:'unverified'})).status,409);
  assert.equal((await profile({...user,name:'New name'})).status,200);
  assert.equal((await login('staff1')).status,401);
  assert.equal((await login('newid')).status,200);
  assert.equal((await edit('staff1','again')).status,200);
  assert.equal((await login('newid')).status,401);
  assert.equal((await login('again')).status,200);
  assert.deepEqual(await snapshot(),before);
  const audit=await db.prepare("SELECT payload FROM app_records WHERE entity='admin_audit' AND json_extract(payload,'$.after.loginId')='again'").first();
  assert.equal(JSON.parse(audit.payload).before.loginId,'newid');
  assert.equal(JSON.parse(audit.payload).actor,'boss');
  const concurrent=await Promise.all([edit('staff1','same'),edit('staff2','same')]);
  assert.deepEqual(concurrent.map(r=>r.status).sort(),[200,409]);
 }finally{await c.close();}
});
