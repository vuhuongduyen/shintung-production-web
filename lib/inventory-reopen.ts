import { acceptRecordRevision } from './record-fetch';

export function rememberInventoryCommit(receipt: { snapshot: { id: string }, snapshotRevision?: string }) {
  if (receipt.snapshotRevision) {
    acceptRecordRevision('inventory_snapshot', receipt.snapshot.id, receipt.snapshotRevision);
  }
}

export function reopenFailure(status: number) {
  switch (status) {
    case 401: return 'Phiên đăng nhập đã hết hạn. Sao chép lý do, đăng nhập lại rồi kiểm tra trạng thái bản chốt.';
    case 403: return 'Tài khoản hiện không được phép cập nhật Tồn kho ERP. Kiểm tra tài khoản đang dùng và nhờ người có quyền mở chốt.';
    case 409: return 'Bản chốt đã thay đổi hoặc phiên bản đang xem không còn khớp. Bấm “Kiểm tra bản chốt”, đối chiếu mã và trạng thái trước khi xác nhận lại.';
    case 423: return 'Web đang tạm khóa cập nhật. Chờ hết bảo trì rồi kiểm tra lại bản chốt.';
    case 429: return 'Hệ thống đang nhận quá nhiều yêu cầu. Chờ một lát rồi bấm “Kiểm tra bản chốt”.';
    default: return (status ? 'Máy chủ chưa xác nhận kết quả.' : 'Không nhận được phản hồi hợp lệ. Kiểm tra kết nối mạng.') +
      ' Bấm “Kiểm tra bản chốt” để xem trạng thái trước khi thử lại.';
  }
}

export function canReopen(snapshot: {status: string}) {
  return ['Đã chốt','Đã được Production_engine sử dụng'].includes(snapshot.status);
}
