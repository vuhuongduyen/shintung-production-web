import {scheduleReadinessMessage} from '../../lib/actual-schedule-readiness.mjs';
import {assertDutyDate} from '../../lib/warehouse-duty-window.mjs';
import {warehouseHelpers,dutyDates,latestDuty,dutyRows} from '../../lib/warehouse-duty.mjs';
import {effectiveAttendance,transferStaffCandidates} from '../../lib/production-attendance.mjs';
const fail=(message,status=422)=>{throw Object.assign(new Error(message),{status});};
const validTime=s=>/^([01]\d|2[0-3]):[0-5]\d$/.test(s);
// Rebuild the weekly display from stored days plus exactly one submitted day.
export function buildWarehouseDuty({body,state,actor,now,canManage,permitted,affectedReport}){
 if(!canManage(actor))fail('Chỉ QLSX được xếp lịch và ghi nhận phụ kho.',403);
 const {week,line}=body;
 if(!['A','B'].includes(line)||!permitted(actor,line))fail('Không có quyền ghi phụ kho cho Line này.',403);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(week||'')||!Number.isFinite(Date.parse(week))||new Date(week).toISOString().slice(0,10)!==week||new Date(week).getUTCDay()!==1)fail('Chọn tuần bắt đầu vào Thứ Hai.');
 const reference=state.approvedSchedules.find(r=>r.key===`${week}:${line}`);
 if(!reference)fail(scheduleReadinessMessage(week,line,state.scheduleReadiness),409);
 const old=latestDuty(state.events,week,line);
 if((body.expectedId||null)!==(old?.id||null))fail('Lịch phụ kho đã thay đổi. Tải lại trước khi lưu.',409);
 const dates=dutyDates(week),active=effectiveAttendance(state.events,true),before=dutyRows(state.events,week,line,active);
 if(!Array.isArray(body.rows)||!body.rows.length||body.rows.length>120)fail('Chọn một ngày phụ kho để lưu.');
 const date=body.rows[0]?.date;
 if(!dates.includes(date)||body.rows.some(row=>row?.date!==date))fail('Mỗi lần chỉ lưu phụ kho cho một ngày trong tuần đang xem.');
 assertDutyDate(date);
 const untouched=before.filter(row=>row.date!==date);
 const ids=body.rows.map(r=>String(r.rowId||r.date));
 if(new Set(ids).size!==ids.length||ids.some(id=>!/^[-a-zA-Z0-9]{1,80}$/.test(id)||untouched.some(row=>row.rowId===id)))fail('Dòng phụ kho không hợp lệ hoặc bị trùng.');
 if(before.some(r=>r.date===date&&r.attendanceId&&!ids.includes(r.rowId)))fail('Dùng Hủy để hủy khoảng phụ kho đã ghi nhận.',409);
 const candidates=warehouseHelpers(state.employees,line,date,state.events,reference),created=[],rows=[];
 for(const input of [...body.rows].sort((a,b)=>a.date.localeCompare(b.date))){
  const date=input.date,rowId=String(input.rowId||date),previous=before.find(r=>r.rowId===rowId);
  if(previous&&previous.date!==date)fail('Không thể đổi ngày của dòng phụ kho.');
  const row={date,rowId,employee:String(input.employee||''),start:String(input.start||''),end:String(input.end||'')};
  if(previous?.attendanceId){
   if(['employee','start','end'].some(k=>row[k]!==previous[k]))fail(`Ngày ${date}: đã ghi giờ thực tế. Dùng Sửa hoặc Hủy bản ghi trong Biến động đã ghi.`,409);
   rows.push({...row,attendanceId:previous.attendanceId});continue;
  }
  // Retain an unchanged saved plan with no actual interval. It is historical
  // scheduling only, not authority to assign that employee or record new hours.
  const unchangedIncomplete=previous&&(!previous.start||!previous.end)&&['employee','start','end'].every(k=>row[k]===String(previous[k]||''));
  if(unchangedIncomplete){rows.push(row);continue;}
  const position=body.rows.indexOf(input)+1;
  const label='Dòng '+position+(row.employee?' · '+row.employee:'')+(row.start&&row.end?' · '+row.start+'–'+row.end:'');
  if(row.employee&&!candidates.some(p=>p.id===row.employee))fail(`Ngày ${date}, dòng ${position}. Chọn nhân viên đang làm việc thuộc Line ${line}. Kiểm tra ngày chuyển và giờ thu hồi nhân sự.`);
  if((row.start||row.end)&&!row.employee)fail(`${label}. Chọn nhân viên trước khi nhập giờ.`);
  if(row.start&&!validTime(row.start)||row.end&&!validTime(row.end)||row.end&&(!row.start||row.end<=row.start))fail(`${label}. Nhập giờ 24h và Đến giờ sau Từ giờ.`);
  if(!row.end){rows.push(row);continue;}
  const effectiveAt=new Date(`${date}T${row.start}:00+07:00`).toISOString(),endsAt=new Date(`${date}T${row.end}:00+07:00`).toISOString();
  const duplicate=[...active,...created].find(e=>['absence','line-absence','attendance-override'].includes(e.kind)&&e.employees?.includes(row.employee)&&Date.parse(e.effectiveAt)<Date.parse(endsAt)&&Date.parse(e.endsAt)>Date.parse(effectiveAt));
  if(duplicate)fail(`${label}. Nhân viên bị trùng khoảng giờ với biến động đã ghi hoặc dòng khác đang nhập. Chưa lưu thay đổi nào.`,409);
  if(!reference?.days?.some(d=>d.date===date&&d.working))fail(`Ngày ${date}: chưa có lịch làm việc được duyệt tại Line ${line}.`,409);
  const eligible=transferStaffCandidates({references:state.approvedSchedules,events:state.events,employees:candidates.filter(p=>p.id===row.employee),line,effectiveAt,endsAt});
  if(!eligible.some(p=>p.id===row.employee))fail(`${label}. Nhân viên không có mặt đủ khoảng giờ tại Line ${line}. Kiểm tra lịch, nghỉ hoặc chuyển Line.`,409);
  const person=candidates.find(p=>p.id===row.employee);
  const event={id:crypto.randomUUID(),kind:'line-absence',absenceType:'Phụ kho',sourceId:null,line,employees:[row.employee],employeeDetails:[{id:person.id,name:person.name}],count:1,effectiveAt,endsAt,approved:true,recordedAt:now,actor:actor.login,reason:'Phụ kho · ghi giờ từ lịch trực tuần',warehouseDutyKey:`${week}:${line}:${rowId}`};
  created.push(event);rows.push({...row,attendanceId:event.id});
 }
 rows.push(...untouched);
 rows.sort((a,b)=>a.date.localeCompare(b.date));
 const event={id:crypto.randomUUID(),kind:'warehouse-duty',week,line,dutyDate:date,sourceId:null,rows,employees:[...new Set(rows.map(r=>r.employee).filter(Boolean))],effectiveAt:new Date(`${week}T00:00:00+07:00`).toISOString(),recordedAt:now,actor:actor.login,reason:'Ghi nhận phụ kho ngày '+date,before:old?.rows||[],previousId:old?.id||null,requestIdempotency:body.requestIdempotency};
 return {event,events:[event,...created],pendingHours:created.some(e=>!e.approved)};
}
