import test from 'node:test';
import assert from 'node:assert/strict';
import {dailyFixture,actor} from './helpers/daily-output-fixture.mjs';
import {productionOrderPage} from '../scripts/local/production-order-pages.mjs';
import {productionReadBatch} from '../worker/production-read-batch.mjs';

test('ordered summaries cross both 500 and 1000 boundaries without leaking another Line',()=>dailyFixture(async c=>{
  const insert = (entity,id,row)=>c.db.prepare('INSERT INTO app_records VALUES(?,?,?,?,?)')
    .bind(entity,id,JSON.stringify(row),'TEST','2026-12-01');
  const key = n=>'WINDOW-'+String(n).padStart(4,'0');
  for(let start=0; start<1002; start+=50){
    const statements=[];
    for(let n=start;n<Math.min(1002,start+50);n++){
      const id=key(n);
      statements.push(insert('in_transit',id,{...c.order,id,lsxCode:id,planId:id,line:n===1001?'B':'A'}));
    }
    await c.db.batch(statements);
  }
  for(const n of [499,500,999,1000,1001]){
    await c.put('production_report',key(n),{id:key(n),transitId:key(n),kind:'completion',
      reportedQuantity:7,reviewStatus:'Chờ kiểm tra'});
  }
  let batches=0;
  const db=productionReadBatch({prepare:s=>c.db.prepare(s),batch:group=>{
    batches++;
    return c.db.batch(group);
  }});
  const page=n=>productionOrderPage(db,actor,new URLSearchParams({page:String(n),field:'LSX',query:'WINDOW-'}));
  const last=await page(101);
  assert.equal(last.total,1001);
  assert.equal(last.totals.pending,28);
  assert.deepEqual(last.orders.map(o=>o.id),[key(1000)]);
  assert.equal(last.orders[0].serverSummary.totals.pending,7);
  assert.ok(batches>0 && batches<6,'first two scopes share D1 batch reads');
  const middle=await page(51);
  assert.equal(middle.orders[0].id,key(500));
  assert.deepEqual(middle.totals,last.totals);
}));

test('adjacent summaries contain only matching Line A rows, with exact totals and no extra query',()=>dailyFixture(async c=>{
 for(let i=0;i<18;i++){
  const id='PAGER-'+String(i).padStart(2,'0');
  await c.put('in_transit',id,{...c.order,id,lsxCode:id,line:i===17?'B':'A'});
 }
 const read=page=>productionOrderPage(c.db,actor,new URLSearchParams({field:'LSX',query:'PAGER-',page:String(page)}));
 const first=await read(1),second=await read(2);
 assert.equal(first.total,17);
 assert.deepEqual(first.neighbors,[{page:2,orders:second.orders}]);
 assert.deepEqual(second.neighbors,[{page:1,orders:first.orders}]);
 assert.equal(first.neighbors[0].orders.length,7);
 assert.ok(second.orders.every(o=>o.line==='A'));
 assert.equal((await read(99)).neighbors,undefined);
}));
