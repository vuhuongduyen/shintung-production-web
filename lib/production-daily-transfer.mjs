import {transferStaffCandidates, vnMoment, effectiveAttendance} from './production-attendance.mjs';
const upper=value=>String(value||'').trim().toUpperCase();
const clock=value=>/^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const dayMs=86400000;

// Explicit opt-in for NEW requests. Legacy continuous movements stay unchanged.
export function dailyTransferWindows(effectiveAt,endsAt) {
 const start=Date.parse(effectiveAt),end=Date.parse(endsAt);
 if(!Number.isFinite(start)||!Number.isFinite(end))return [];
 const first=vnMoment(start),last=vnMoment(end);
 const from=Date.parse(first.date+'T00:00:00+07:00'),to=Date.parse(last.date+'T00:00:00+07:00');
 if(to<from||to-from>=32*dayMs||last.minute<=first.minute)return [];
 const startTime=String(effectiveAt).includes('T')?new Date(start+7*3600000).toISOString().slice(11,16):'';
 const endTime=new Date(end+7*3600000).toISOString().slice(11,16);
 if(!clock(startTime)||!clock(endTime))return [];
 return Array.from({length:(to-from)/dayMs+1},(_,i)=>{
  const date=vnMoment(from+i*dayMs).date;
  return {date,effectiveAt:`${date}T${startTime}:00+07:00`,endsAt:`${date}T${endTime}:00+07:00`};
 });
}
/** @param {{references?:Record<string,any>[],events?:Record<string,any>[],employees?:Record<string,any>[],line:string,effectiveAt:string,endsAt:string}} options */
export function dailyTransferAvailability({references=[],events=[],employees=[],line,effectiveAt,endsAt}) {
 events=effectiveAttendance(events);
 const windows=dailyTransferWindows(effectiveAt,endsAt);
 if(!windows.length||!line)return {windows:[],allowed:[],blocked:[]};
 const days=windows.map(window=>({...window,ids:new Set(transferStaffCandidates({references,events,employees,line,...window}).map(p=>upper(p.id)))}));
 const relevant=employees.filter(p=>p.active!==false&&(upper(p.line)===upper(line)||days.some(day=>day.ids.has(upper(p.id)))||references.some(r=>(r.line===line||r.key?.endsWith(':'+line))&&r.roster?.some(row=>windows.some(w=>w.date===row.date)&&[...(row.hc||[]),...(row.ot||[])].some(id=>upper(id)===upper(p.id))))||events.some(e=>e.destinationLine===line&&(e.employees||[]).some(id=>upper(id)===upper(p.id))&&Date.parse(e.effectiveAt)<Date.parse(endsAt)&&(!e.endsAt||Date.parse(e.endsAt)>Date.parse(effectiveAt)))));
 const allowed=[],blocked=[];
 for(const person of relevant){
  const conflicts=days.filter(day=>!day.ids.has(upper(person.id))).map(day=>{
   const absence=events.find(e=>!e.voided&&e.approved!==false&&['line-absence','absence'].includes(e.kind)&&(e.employees||[]).some(id=>upper(id)===upper(person.id))&&Date.parse(e.effectiveAt)<Date.parse(day.endsAt)&&Date.parse(e.endsAt)>Date.parse(day.effectiveAt));
   return {date:day.date,reason:absence?`Có ghi nhận ${absence.absenceType||'vắng mặt'} trùng giờ`:`Không có đủ thời gian tại Line ${line}; kiểm tra lịch phân bổ và các lượt mượn`};
  });
  if(conflicts.length)blocked.push({...person,conflicts});else allowed.push(person);
 }
 return {windows,allowed,blocked};
}
