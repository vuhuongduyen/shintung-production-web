import test from 'node:test';
import assert from 'node:assert/strict';
import {warehouseHelpers} from '../lib/warehouse-duty.mjs';
import {scheduleHeadcount} from '../lib/production-schedule-headcount.mjs';
import {stageEmployeeChoices} from '../lib/production-stage-staff.mjs';
import {eligibleStaff} from '../lib/production-attendance.mjs';
import {dailyTransferAvailability} from '../lib/production-daily-transfer.mjs';
import {staffRecallCandidates} from '../lib/production-staff-recall.mjs';

test('Line B → A: same person in actual headcount, duty, other work, stage, onward transfer and home recall',()=>{
 const date='2026-12-23',at=time=>date+'T'+time+':00+07:00';
 const day={date,working:true,hcStart:'08:00',hcEnd:'17:00',lunchStart:'12:00',lunchEnd:'13:00',ot:false};
 const employees=[{id:'B1',line:'B',active:true},{id:'B2',line:'B',active:true}];
 const references=['A','B'].map(line=>({key:'2026-12-21:'+line,line,days:[day],input:{dailySchedule:[day]},roster:[{date,hc:line==='B'?['B1','B2']:[],ot:[]}]}));
 const events=[{id:'loan',kind:'line-movement',line:'B',destinationLine:'A',employees:['B1'],effectiveAt:at('09:00'),endsAt:at('11:00'),approved:true}];
 const context={events,employees,references,line:'A',reference:references[0],day,date};
 const ids=rows=>rows.map(p=>p.id);
 assert.deepEqual(ids(warehouseHelpers(employees,'A',date,events,references[0])),['B1']);
 const windows=scheduleHeadcount(context).windows;
 for(const [hour,expected] of [[8,[]],[9,['B1']],[10,['B1']],[11,[]]]){
  const instant=at(String(hour).padStart(2,'0')+(hour===10?':15':':00')),minute=hour*60+(hour===10?15:0);
  assert.deepEqual(windows.find(w=>w.start<=minute&&w.end>minute).people,expected);
  assert.deepEqual(ids(eligibleStaff({...context,at:minute}).allowed),expected);
  assert.deepEqual(ids(stageEmployeeChoices({...context,schedules:references,effectiveAt:instant})),expected);
  assert.equal(ids(stageEmployeeChoices({...context,schedules:references,line:'B',effectiveAt:instant})).includes('B1'),!expected.length);
 }
 const range={...context,effectiveAt:at('09:00'),endsAt:at('11:00')};
 assert.deepEqual(ids(dailyTransferAvailability(range).allowed),['B1']);
 assert.deepEqual(ids(staffRecallCandidates({...range,homeLine:'B'})),['B1']);
 assert.deepEqual(ids(staffRecallCandidates({...range,homeLine:'A'})),[]);
});
