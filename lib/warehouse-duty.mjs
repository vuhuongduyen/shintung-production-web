import {activeStaffMovement,effectiveAttendance} from './production-attendance.mjs';
export const warehouseHelperNames=['Quách Chanh Thảo','Trần Quốc Việt','Huỳnh Vạn Tiền'];
// The legacy names above are retained for historical examples, never eligibility.
const lineCode=value=>String(value||'').trim().toUpperCase();
// People are picked before times are entered. Offer anyone present for part
// of this day's shifts, then validate the entire submitted interval on save.
/** @param {Record<string,any>[]} events @param {Record<string,any>|null} reference */
export function warehouseHelpers(employees,line,date,events=[],reference=null) {
 const target=lineCode(line);
 if(!['A','B'].includes(target))return [];
 const day=reference?.days?.find(d=>d.date===date);
 const instant=time=>Date.parse(`${date}T${time}:00+07:00`);
 const shifts=[[instant(day?.hcStart||'08:00'),instant(day?.hcEnd||'17:00')]];
 if(day?.ot)shifts.push([instant(day.otStart||'17:30'),instant(day.otEnd||'21:00')]);
 const roster=reference?.roster?.find(r=>r.date===date);
 const moves=effectiveAttendance(events.filter(e=>!e.historicalImport))
   .filter(e=>['transfer','line-movement'].includes(e.kind)&&e.destinationLine&&
     shifts.some(([a,b])=>Date.parse(e.effectiveAt)<b&&(!e.endsAt||Date.parse(e.endsAt)>a)));
 const affected=new Set(moves.flatMap(e=>e.employees||[]).map(lineCode));
 return employees.filter(p=>{
   if(p.active===false||p._deleted||p.cancelled)return false;
   const id=lineCode(p.id),home=lineCode(p.line)===target;
   return shifts.some(([start,end],index)=>{
     const assigned=home||roster?.[index?'ot':'hc']?.some(v=>lineCode(v)===id);
     if(!affected.has(id))return assigned;
     const points=[start,...moves.filter(m=>m.employees?.some(v=>lineCode(v)===id))
       .flatMap(m=>[Date.parse(m.effectiveAt),Date.parse(m.endsAt)]).filter(t=>start<t&&t<end)];
     return points.some(t=>{
       const movement=activeStaffMovement(moves,id,t);
       return movement?lineCode(movement.destinationLine)===target:assigned;
     });
   });
 });
}
export const dutyDates=week=>Array.from({length:6},(_,i)=>new Date(Date.parse(`${week}T00:00:00Z`)+i*86400000).toISOString().slice(0,10));
export function latestDuty(events,week,line){
 const plans=events.filter(e=>e.kind==='warehouse-duty'&&e.week===week&&e.line===line&&!e.voided);
 const replaced=new Set(plans.map(e=>e.previousId).filter(Boolean));
 return plans.filter(e=>!replaced.has(e.id)).at(-1)||null;
}
export function dutyRows(events,week,line,attendance){
 const plan=latestDuty(events,week,line);
 return dutyDates(week).flatMap(date=>{
  const planned=plan?.rows?.filter(r=>r.date===date)||[];
  return (planned.length?planned:[{date,employee:'',start:'',end:''}]).map(saved=>{
  const row={...saved,rowId:saved.rowId||date};
  const actual=attendance.find(e=>e.warehouseDutyKey===`${week}:${line}:${row.rowId}`&&e.absenceType==='Phụ kho');
  if(actual)return {...row,employee:actual.employees[0],start:new Date(Date.parse(actual.effectiveAt)+25200000).toISOString().slice(11,16),end:new Date(Date.parse(actual.endsAt)+25200000).toISOString().slice(11,16),attendanceId:actual.id,approved:actual.approved};
  return {...row,...(row.attendanceId?{start:'',end:'',attendanceId:null}:{})};
  });
 });
}
