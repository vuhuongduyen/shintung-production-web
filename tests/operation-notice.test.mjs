import test from 'node:test';import assert from 'node:assert/strict';
import {operationResolution,resultKind} from '../lib/operation-notice.mjs';
test('loading is not success; business failures get actionable remedies',()=>{
 assert.equal(resultKind('Đang tải danh sách','cap-notice','status'),null);
 assert.equal(resultKind('Đã lưu','notice success','status'),'success');
 assert.equal(resultKind('Thiếu ngày','error','alert'),'error');
 assert.match(operationResolution('Nhân viên trùng khoảng giờ'),/khoảng trùng/);
 assert.match(operationResolution('Không có quyền'),/quyền tài khoản/);
 assert.match(operationResolution('Mất kết nối'),/đã lưu chưa/);
 assert.match(operationResolution('Dữ liệu đã thay đổi'),/trạng thái mới nhất/);
 assert.match(operationResolution('Unknown error','en'),/administrator/);
});

import {attendanceSaveMessage} from '../lib/attendance-save-message.mjs';
test('uncertain duty saves direct the operator to verify before retrying',()=>{
 const body={action:'warehouse-duty',line:'B',rows:[{date:'2026-12-11',start:'08:00',end:'08:30'}]};
 const message=attendanceSaveMessage(body,Object.assign(new Error('<!DOCTYPE html>'),{status:503,uncertain:true}));
 assert.match(message,/Phụ kho · Line B · 11\/12\/2026 · 08:00–08:30/);
 assert.doesNotMatch(message,/DOCTYPE/);
 assert.match(operationResolution(message),/Biến động đã ghi.*dòng còn thiếu/);
 assert.match(operationResolution(message,'en'),/missing rows/);
 assert.match(operationResolution(message,'zh'),/缺少/);
});
test('specific guidance for other work, including Vietnam dates and unchanged unrelated errors',()=>{
 const body={action:'line-absence',absenceType:'CV khác',line:'A',effectiveAt:'2026-12-10T18:00:00Z',endsAt:'2026-12-10T19:00:00Z'};
 for(const [reason,action] of [['trùng khoảng giờ',/Bỏ dòng lặp/],['không có quyền',/QLSX/],['chưa có lịch',/KHSX/],['phiên bản',/tải lại lịch/],['đã nghỉ',/lịch ca/],['đăng nhập',/Đăng nhập lại/]]){
  const message=attendanceSaveMessage(body,new Error(reason));
  assert.match(message,/11\/12\/2026 · 01:00–02:00/);
  assert.match(operationResolution(message),action);
 }
 assert.equal(attendanceSaveMessage({action:'schedule'},new Error('test')),'test');
});
