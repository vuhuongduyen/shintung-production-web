import test from 'node:test';
import assert from 'node:assert/strict';
import {dailyFixture,actor} from './helpers/daily-output-fixture.mjs';
import {records} from '../scripts/local/database.mjs';
import {productionReadBatch} from '../worker/production-read-batch.mjs';
import {workflowReadSnapshot,observeReadDatabase} from '../worker/read-performance.mjs';
import {readProductionPageCatalog,productionOrderPage} from '../scripts/local/production-order-pages.mjs';
import {readDailyOutputPolicy} from '../scripts/local/production-daily-output.mjs';
import {readLegacyPreservation} from '../scripts/local/production-legacy-preservation.mjs';
import {activeProgressDatabase} from '../scripts/local/production-progress-read.mjs';
import {readProductionWorkflow} from '../scripts/local/production-workflow.mjs';
import {readLaborReferences} from '../scripts/local/production-labor-reference.mjs';
import {readRecordPages} from '../scripts/local/production-record-pages.mjs';

async function load(db,user,view){
 if(view==='orders')return productionOrderPage(db,user,new URLSearchParams('page=1&sort=due'),()=>readProductionPageCatalog(db,{ordersOnly:true}));
 const progressRead=view==='progress';
 const {policy}=await readDailyOutputPolicy(db);
 const [catalog,legacyPreservation]=await Promise.all([
  readProductionPageCatalog(db,{includeProcesses:true}),
  readLegacyPreservation(db,policy,user,{full:progressRead,includeMonthly:!progressRead})
 ]);
 const scope=progressRead?await activeProgressDatabase(db,user,catalog,legacyPreservation?.orders):db;
 const workflow=await readProductionWorkflow(workflowReadSnapshot(scope),user,catalog,{
  progressRead,legacyPreservation,transitState:scope.transitState,compactAudit:!progressRead&&!legacyPreservation?.required,
  stageValidation:!progressRead,includeJournalHours:false,includeDerivedHours:false,observationAt:'2026-12-29T08:00:00Z'
 });
 return readLaborReferences(db,workflow);
}

test('synthetic production GETs preserve scoped output and reduce D1 calls',t=>dailyFixture(async c=>{
 const insert=(entity,id,row)=>c.db.prepare('INSERT INTO app_records VALUES(?,?,?,?,?)').bind(entity,id,JSON.stringify(row),'SYNTHETIC','2026-12-01');
 await c.put('sku',c.order.sku,{code:c.order.sku,name:'Fixture'});
 for(let start=0;start<120;start+=20){
  const batch=[];
  for(let i=start;i<start+20;i++){
   const id='TEST-'+i,line=i%2?'B':'A';
   batch.push(insert('in_transit',id,{...c.order,id,line,lsxCode:id,planId:id}),
     insert('production_report',id,{id,line,transitId:id,kind:'completion',reportedQuantity:7,reviewStatus:'Chờ kiểm tra'}));
  }
  await c.db.batch(batch);
 }
 const original=await records(c.db);
 for(const view of ['progress','schedule','orders']){
  const times=[[],[]],calls=[];
  for(let i=0;i<Number(process.env.ONSPA_READ_PAIRS||2);i++){
   const user=i%2?{...actor,login:'LINE_B',line:'B'}:actor;
   const values=[];
   for(const index of (i%2?[1,0]:[0,1])){
    const timer=observeReadDatabase(c.db);
    values[index]=await load(productionReadBatch(timer.database,{inlinePage:!!index}),user,view);
    const stats=timer.summary();
    times[index].push(Math.round(stats.totalMs));
    calls[index]=stats.calls;
   }
   assert.deepEqual(values[1],values[0]);
   assert.ok(values[1].orders.length>0);
   assert.ok(values[1].orders.every(order=>order.line===user.line));
   assert.ok(calls[1]<calls[0],JSON.stringify({view,calls}));
  }
  t.diagnostic(JSON.stringify({view,calls,times}));
 }
 assert.deepEqual(await records(c.db),original);
 await assert.rejects(()=>load(productionReadBatch(c.db,{inlinePage:true}),{login:'DENIED',grants:[]},'schedule'),e=>e.status===403);
 const payload='Đ'.repeat(90000);
 for(let n=0;n<7;n++)await c.put('test_pages',String(n),{payload,n});
 const read=db=>readRecordPages(db,{where:'entity=?',args:['test_pages']});
 assert.deepEqual(await read(productionReadBatch(c.db,{inlinePage:true})),await read(c.db));
}));
