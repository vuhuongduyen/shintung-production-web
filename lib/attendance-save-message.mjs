// Context comes only from the submitted form, never from another Line's records.
export function attendanceSaveMessage(body,error){
 const duty=body.action==='warehouse-duty';
 const kind=duty?'Phụ kho':body.action==='line-absence'&&body.absenceType==='CV khác'?'CV khác':null;
 const reason=error instanceof Error?error.message:'Không thể lưu.';
 if(!kind)return reason;
 const local=iso=>Number.isFinite(Date.parse(iso))?new Date(Date.parse(iso)+7*3600000).toISOString():'';
 const date=duty?body.rows?.[0]?.date:local(body.effectiveAt).slice(0,10);
 const row=duty&&body.rows?.length===1?body.rows[0]:null;
 const start=duty?row?.start:local(body.effectiveAt).slice(11,16);
 const end=duty?row?.end:local(body.endsAt).slice(11,16);
 const context=[kind,'Line '+body.line,date?.split('-').reverse().join('/'),start&&end&&start+'–'+end].filter(Boolean).join(' · ');
 let message=reason;
 if(error?.status===401)message='Phiên đăng nhập đã hết hạn.';
 else if(error?.uncertain||error?.status===429||error?.status>=500||/Unexpected token|<!DOCTYPE|not valid JSON/i.test(reason)){
  const cause=error?.status===429?'Máy chủ đang nhận quá nhiều yêu cầu.':error?.status>=500?'Máy chủ gặp lỗi khi xử lý yêu cầu.':error?.status?'Phản hồi của máy chủ không hợp lệ.':'Không nhận được phản hồi từ máy chủ.';
  message=cause+' Chưa xác nhận được kết quả lưu.';
 }else if(error?.status===403&&!/quyền|QLSX/.test(reason))message='Tài khoản không có quyền ghi nhận trên Line đã chọn.';
 return context+'. '+message;
}
