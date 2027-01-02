import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import test from 'node:test';import assert from 'node:assert/strict';
import {openDatabase,migrate,records} from '../scripts/local/database.mjs';
import {readSkuGroups,createSkuGroup,deleteSkuGroup,moveSkuGroup,requireSkuGroup,skuGroupPermissions} from '../lib/sku-groups.mjs';
import {requestSku} from '../scripts/local/sku-approval.mjs';
test('group catalog preserves exact legacy variants, validates selection, rejects concurrent duplicates, and retains vacated names',async()=>{
 const path=mkdtempSync(join(tmpdir(),'onspa-groups-')),c=await openDatabase(path);try{await migrate(c.db);const actor={login:'fixture',role:'local-owner'};
 const old=[{code:'A',group:'ĐẦU SEN'},{code:'B',group:'DAU SEN'},{code:'C',group:'  Nhóm cũ  '}];
 const before=await records(c.db),groups=await readSkuGroups(c.db,old);
 assert.deepEqual(groups.map(g=>g.name).sort(),old.map(g=>g.group).sort());assert.deepEqual(await records(c.db),before);
 assert.throws(()=>requireSkuGroup('đầu sen',groups),/chưa có/);assert.doesNotThrow(()=>requireSkuGroup('ĐẦU SEN',groups));
 await assert.rejects(createSkuGroup(c.db,{name:'dau  sen'},actor,old),/Nhóm đã có/);
 const outcomes=await Promise.allSettled([createSkuGroup(c.db,{name:'Nhóm mới'},actor,old),createSkuGroup(c.db,{name:'NHOM MOI'},actor,old)]);
 assert.equal(outcomes.filter(r=>r.status==='fulfilled').length,1);
 assert.equal((await records(c.db)).filter(r=>r.entity==='sku_group').length,1);
 assert.equal((await records(c.db)).filter(r=>r.entity==='admin_audit').length,1);
 await requestSku(c.db,{key:'A',operation:'update',currentData:old[0],payload:{code:'A',name:'A',group:'DAU SEN'}},actor);
 const retained=await readSkuGroups(c.db,[{code:'A',group:'DAU SEN'}]);assert.ok(retained.some(g=>g.name==='ĐẦU SEN'));
 assert.equal(old[0].group,'ĐẦU SEN');
 }finally{await c.close();rmSync(path,{recursive:true,force:true});}
});
test('group rights reuse SKU Master add permission without expanding edit/view rights',()=>{
 assert.deepEqual(skuGroupPermissions({isAdmin:true}),{view:true,create:true,remove:true,move:true});
 assert.equal(skuGroupPermissions({grants:['Dữ liệu cơ bản / SKU Master / Xem']}).create,false);
 assert.equal(skuGroupPermissions({grants:['Dữ liệu cơ bản / SKU Master / Sửa']}).create,false);
 assert.equal(skuGroupPermissions({grants:['Dữ liệu cơ bản / SKU Master / Thêm']}).create,true);
 assert.deepEqual(skuGroupPermissions(null),{view:false,create:false,remove:false,move:false});
});

test('delete unused groups and move groups immediately preserve SKU approval, history and other business data',async()=>{
 const path=mkdtempSync(join(tmpdir(),'onspa-group-actions-')),c=await openDatabase(path);try{await migrate(c.db);const actor={login:'admin-test',role:'local-owner'};
 const old={code:'KEEP',name:'Fixture',group:'Cũ',status:'Đã xác nhận',confirmation_status:'Đã xác nhận',confirmedBy:'original',confirmedAt:'2026-01-01',revision:2,version:4,standardHours:0.123};
 await c.db.prepare("INSERT INTO app_records(entity,record_key,payload,updated_by,updated_at) VALUES('sku','KEEP',?,'original','2026-01-01')").bind(JSON.stringify(old)).run();
 await createSkuGroup(c.db,{name:'Mới'},actor,[old]);
 await assert.rejects(deleteSkuGroup(c.db,{name:'Cũ',confirm:true},actor,[old]),/còn 1 SKU/);
 await assert.rejects(moveSkuGroup(c.db,{key:'KEEP',group:'Mới',expectedRevision:2},{login:'viewer'},[old]),/quyền/);
 const moved=await moveSkuGroup(c.db,{key:'KEEP',group:'Mới',expectedRevision:2,payload:{standardHours:99}},actor,[old]);
 assert.deepEqual(moved.payload,{...old,group:'Mới',revision:3});
 await assert.rejects(moveSkuGroup(c.db,{key:'KEEP',group:'Cũ',expectedRevision:2},actor,[moved.payload]),/đã thay đổi/);
 await deleteSkuGroup(c.db,{name:'Cũ',confirm:true},actor,[moved.payload]);
 assert.equal((await readSkuGroups(c.db,[moved.payload])).some(g=>g.name==='Cũ'),false);
 await assert.rejects(moveSkuGroup(c.db,{key:'KEEP',group:'Cũ',expectedRevision:3},actor,[moved.payload]),/chưa có/);
 // A stale read racing deletion cannot write a SKU to the removed group.
 await assert.rejects(requestSku(c.db,{key:'RACE',payload:{code:'RACE',name:'Race',group:'Cũ'}},actor),/vừa được/);
 await createSkuGroup(c.db,{name:'Cũ'},actor,[moved.payload]);assert.ok((await readSkuGroups(c.db,[moved.payload])).some(g=>g.name==='Cũ'));
 const rows=await records(c.db);assert.deepEqual(JSON.parse(rows.find(r=>r.entity==='sku'&&r.record_key==='KEEP').payload),moved.payload);
 const history=rows.find(r=>r.entity==='sku_history');assert.equal(JSON.parse(history.payload).action,'group-change');assert.deepEqual(JSON.parse(history.payload).before,old);
 }finally{await c.close();rmSync(path,{recursive:true,force:true});}
});
