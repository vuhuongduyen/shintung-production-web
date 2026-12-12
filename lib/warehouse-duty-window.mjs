// Calendar dates in Vietnam, inclusive through the second following day.
export function dutyWindow(now=Date.now()){
 const local=now+7*3600000;
 return {first:new Date(local-2*86400000).toISOString().slice(0,10),today:new Date(local).toISOString().slice(0,10)};
}
export function dutyDateError(date,now=Date.now()){
 const {first,today}=dutyWindow(now);
 if(!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)return 'Ngày phụ kho không hợp lệ.';
 if(date>today)return 'Không được ghi trước ngày phụ kho.';
 if(date<first)return 'Chỉ được nhập bù phụ kho trong 2 ngày sau ngày làm việc.';
 return '';
}
export function assertDutyDate(date){
 const message=dutyDateError(date);
 if(message)throw Object.assign(new Error(message),{status:409});
}
