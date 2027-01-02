# Giờ công: PDF gốc và nhận diện bảng (02/01/2027)

## Thao tác của nhân viên

1. Giờ công → Cập nhật Giờ công → Chọn file PDF (tối đa 5 MiB, 100 trang).
2. Chọn ngày hiệu lực có căn cứ. Xem số mã thêm/cập nhật/đã khớp và các mã lỗi.
3. Bấm Lưu: lưu file gốc vào FILES và metadata trong D1 trước khi cập nhật mức giờ. Chỉ chọn file chưa gửi dữ liệu lên máy chủ.
4. Mở lại file tại **File PDF gốc**, hoặc mở PDF đúng phiên bản tại **Lịch sử** của mã đã cập nhật.

Hỗ trợ bảng cũ SKU / Giờ công / SP và bảng MÃ SẢN PHẨM / GIỜ CÔNG TIÊU CHUẨN (kể cả tiêu đề nhiều dòng). PDF cần có lớp văn bản; không OCR ảnh. Dùng vị trí cột, không lấy số trong Quy cách/Ghi chú. Ô trống bỏ qua, số 0 hợp lệ. Tên/Line không ghi đè SKU Master.

Thông báo thất bại có màu đỏ, nguyên nhân và hướng xử lý; thiếu ngày, đọc PDF lỗi, lỗi lưu file và lưu một phần được phân biệt. File gốc có thể đã lưu dù cập nhật giờ công thất bại; danh sách file ghi rõ điều này. Các lần nhập cũ không có file gốc không được giả lập liên kết.

## Giới hạn và kiểm tra

- Không thay quyền tài khoản. API lưu file yêu cầu Thêm/Sửa Giờ công; đọc yêu cầu Xem Giờ công. Admin giữ quyền hiện có.
- Không migration, seed/reset, thay binding hay nhập dữ liệu sản xuất. Lưu giờ dùng kiểm tra phiên bản hiện có và giữ lịch sử.
- Mã lần tải giúp thử lại cùng yêu cầu không nhân bản file; ngày/file thay đổi tạo lần tải riêng. Bản ghi chỉ liên kết file module Giờ công đã hoàn tất lưu và đúng ngày hiệu lực.
- Các PDF người dùng cung cấp chỉ được đọc cục bộ để kiểm thử; không commit hoặc tải chúng lên hệ thống.
- Hai mẫu thực tế: mẫu 32 trang đọc 212 mã có giờ + 459 ô trống; mẫu cũ 25 trang đọc 419 mã, gồm 243 giá trị 0.
- Kiểm thử tự động: parser, D1/R2 TEST, phân quyền API, retry/lỗi lưu tệp, tham chiếu lịch sử, CAS chống ghi lặp; giao diện React/DOM kiểm cảnh báo đỏ và không ghi giờ khi chưa lưu được PDF.
- Chưa nghiệm thu trình duyệt thật desktop/mobile; không coi kiểm thử DOM là nghiệm thu UI hoặc đăng nhập thật bằng tài khoản ntnphung. Chưa merge/triển khai thay đổi.
