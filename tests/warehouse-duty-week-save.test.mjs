import test from 'node:test';
import assert from 'node:assert/strict';
import {workflowGetFixture,manager,hr,week,day} from './helpers/workflow-get-fixture.mjs';
import {activateDailyPolicy} from './helpers/activate-daily-policy.mjs';
import {mutateProductionWorkflow} from '../scripts/local/production-workflow.mjs';
import {dutyDates,dutyRows} from '../lib/warehouse-duty.mjs';
import {effectiveAttendance} from '../lib/production-attendance.mjs';
import {records} from '../scripts/local/database.mjs';
import {mergeProductionSavedResult} from '../lib/production-saved-result.mjs';
const body=(slots=1)=>({action:'warehouse-duty',week,line:'A',expectedId:null,requestIdempotency:crypto.randomUUID(),rows:[week].flatMap(date=>Array.from({length:slots},(_,i)=>({date,rowId:`${date}-${i}`,employee:'SYNTHETIC-NV1',start:`08:${String(i*2).padStart(2,'0')}`,end:`08:${String(i*2+1).padStart(2,'0')}`})))});
async function fixture(run){const c=await workflowGetFixture(20);const realNow=Date.now;Date.now=()=>Date.parse('2026-11-04T16:59:59Z');try{await activateDailyPolicy(c.db,{effectiveFrom:day});await run(c);}finally{Date.now=realNow;await c.close();}}
const history=rows=>rows.filter(r=>['production_report','in_transit','capacity','production_history_import'].includes(r.entity));
test('one day with multiple intervals use one atomic batch, no order reads; ACK matches stored rows and replay never duplicates',()=>fixture(async c=>{
 const before=history(await records(c.db));let batches=0;
 const db=new Proxy(c.db,{get(target,key){if(key==='prepare')return sql=>{assert.doesNotMatch(sql,/entity='in_transit'/,'warehouse save needs no order payloads');return target.prepare(sql);};if(key==='batch')return statements=>{batches++;return target.batch(statements);};const value=target[key];return typeof value==='function'?value.bind(target):value;}});
 const input=body(20),saved=await mutateProductionWorkflow(db,input,manager);assert.equal(saved.events.length,21);assert.equal(batches,1);
 const all=await records(c.db),events=all.filter(r=>r.entity==='production_event').map(r=>({...JSON.parse(r.payload),id:r.record_key}));
 const ack=mergeProductionSavedResult({events:[],orders:[],reports:[]},saved);
 assert.deepEqual(dutyRows(ack.events,week,'A',effectiveAttendance(ack.events,true)),dutyRows(events,week,'A',effectiveAttendance(events,true)));
 assert.equal((await mutateProductionWorkflow(db,input,manager)).replayed,true);assert.equal(batches,1);assert.deepEqual(history(await records(c.db)),before);
}));
test('invalid last row, wrong role/Line and concurrent weekly saves never partially commit',()=>fixture(async c=>{
 const invalid=body(2);invalid.rows.at(-1).end='07:00';await assert.rejects(()=>mutateProductionWorkflow(c.db,invalid,manager),/24h/);
 await assert.rejects(()=>mutateProductionWorkflow(c.db,body(),hr),{status:403});
 await assert.rejects(()=>mutateProductionWorkflow(c.db,body(),{...manager,line:'B'}),{status:403});
 const prior=await records(c.db);assert.equal(prior.filter(r=>r.entity==='production_event'&&JSON.parse(r.payload).kind==='warehouse-duty').length,0);
 const results=await Promise.allSettled([mutateProductionWorkflow(c.db,body(),manager),mutateProductionWorkflow(c.db,body(),manager)]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(results.filter(r=>r.status==='rejected'&&r.reason.status===409).length,1);
 const all=await records(c.db);assert.equal(all.filter(r=>r.entity==='production_event'&&JSON.parse(r.payload).kind==='warehouse-duty').length,1);assert.equal(all.filter(r=>r.entity==='production_event'&&JSON.parse(r.payload).absenceType==='Phụ kho').length,1);
}));
test('one date only, D+2 inclusive in Vietnam, preserving other days across saves',()=>fixture(async c=>{
 const save=input=>mutateProductionWorkflow(c.db,input,manager);
 const forDay=date=>{const input=body();Object.assign(input.rows[0],{date,rowId:date});return input;};
 const mixed=body();mixed.rows.push(...forDay('2026-11-03').rows);
 await assert.rejects(()=>save(mixed),/một ngày/);
 await assert.rejects(()=>save(forDay('2026-11-05')),/ghi trước/);
 const first=await save(forDay(week));
 const next=forDay('2026-11-04');next.expectedId=first.event.id;
 const second=await save(next);
 assert.equal(second.event.rows.find(r=>r.date===week).attendanceId,first.events[1].id);
 assert.equal(second.event.rows.filter(r=>r.attendanceId).length,2);
 const before=await records(c.db);
 Date.now=()=>Date.parse('2026-11-04T17:00:00Z');
 await assert.rejects(()=>save({...forDay(week),expectedId:second.event.id}),/2 ngày/);
 assert.deepEqual(await records(c.db),before);
}));

import {dutyDateError} from '../lib/warehouse-duty-window.mjs';
import {postProductionCommand} from '../lib/production-command.mjs';
test('Monday includes Saturday across a week and year boundary',()=>{
 const monday=Date.parse('2023-01-01T17:00:00Z');
 assert.equal(dutyDateError('2022-12-31',monday),'');
 assert.match(dutyDateError('2022-12-30',monday),/2 ngày/);
});
test('HTML instead of a write acknowledgement reports uncertainty and never auto-retries',async()=>{
 let attempts=0;
 await assert.rejects(()=>postProductionCommand(body(),async()=>{attempts++;return new Response('<!DOCTYPE html>',{status:503});}),{uncertain:true,status:503});
 assert.equal(attempts,1);
});
