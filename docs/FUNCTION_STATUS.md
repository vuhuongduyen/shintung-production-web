## 17/11/2026 — Tiến độ sản xuất: một nơi xác nhận

- Tất cả LSX bỏ cột Mở và checkbox. Bấm LSX xem kế hoạch, lịch sử báo công và sự cố chỉ đọc; không dựng form chọn phiếu/xác nhận tại chi tiết.
- Xác nhận báo công giữ danh sách phiếu theo ngày và quyền/Line hiện có. Bộ lọc Hiển thị, Tra cứu và phân trang không đổi.
- Không thay API, D1/R2, giờ công, số lượng hoặc quyền. Kiểm thử DOM cho luồng chỉ đọc và luồng duyệt riêng; trạng thái triển khai theo PR #48, không suy diễn đã duyệt phiếu thật.

## 17/11/2026 — PR36: cập nhật kiểm thử trước merge

Người dùng đã yêu cầu đẩy GitHub, merge và triển khai MAIN rồi kiểm trực tiếp. CI của e72e587 có 3 lỗi harness: callback Home thiếu ref/setter mới; mock workflow thiếu export compactWorkflowDisplay; dấu vân tay JSX phát hiện đúng hai dòng flush/suspend được thêm ở đăng xuất. Đã bổ sung dependency thật cho mock và chuẩn hóa riêng đúng hai dòng đăng xuất trước khi so dấu vân tay v807, không thay baseline hay bỏ kiểm tra quyền/callback còn lại. 52/52 kiểm thử liên quan đạt; chưa có thay đổi mã ứng dụng so với e72e587. Chờ CI của commit mới và kiểm web sau triển khai.

## 17/11/2026 — Tiếp tục giữ màn hình gần nhất và giảm lượt đọc nền (chưa triển khai)

Bổ sung lưu tab thuộc Hệ thống báo công; Nhật ký giữ hạng mục, bộ lọc và trang; SX báo công giữ bộ lọc/sắp xếp/trang. Chỉ khôi phục sau xác minh tài khoản + quyền + Line; các route được kiểm quyền lại. Đăng xuất chủ động ẩn bộ nhớ và giữ snapshot lần gần nhất trên thiết bị cho lần đăng nhập lại đúng phạm vi; đổi tài khoản/quyền hoặc phản hồi từ chối vẫn loại dữ liệu không phù hợp. Không giữ dialog/bản nháp nghiệp vụ, không cấp quyền ghi từ snapshot.

Giới hạn lưu vẫn 32 MiB/7 ngày; tăng số mục nhỏ từ 12 lên 48 để trang đọc trước và trạng thái menu không đẩy nhau ra quá sớm. Snapshot work bỏ bản sao nguồn dư thừa nhưng giữ giờ, căn cứ V1/V2/thiếu căn cứ, lịch sử sửa và bằng chứng nhân lực dùng để hiển thị. Tổng hợp In Transit/SX dùng một nhóm SELECT theo scope hiện hữu thay bốn nhóm; giới hạn byte/phân trang và kiểm quyền giữ nguyên. Không migration, đổi D1/R2, gửi Kho hoặc ghi dữ liệu nghiệp vụ.

Kiểm local: 89/89 ca targeted (mounted giao diện, ranh giới tài khoản/Line, lịch sử, phân trang, parity và bảo toàn dữ liệu giả), 24/24 hợp đồng CI; TypeScript/build đạt. Mẫu tổng hợp giảm >=8 xuống 2 lượt DB; mẫu 126 lệnh dùng 9 lượt DB. Đây không phải thời gian web thật. Baseline chỉ đọc trên MAIN v833 xác nhận reload mất tab và trở về Dữ liệu cơ bản; mở lại SX có dữ liệu lưu trong lúc tải nền. Một lượt đo DOM trong tab riêng trên v833: dữ liệu lưu có mặt ở lần quan sát đầu sau 1,696 giây, aria-busy chuyển false ở 8,390 giây (gồm độ trễ điều khiển/đọc DOM; không phải chỉ số network hay p95). Chưa đo đủ ma trận mở lại/reload/đổi tài khoản, chưa đối chiếu toàn bộ phiếu thật hoặc kiểm quyền bằng phiên Line A/B. Full CI revision mới, QA Site và nghiệm thu tốc độ còn chờ. Bản sửa đang lưu cục bộ; cần quyền đẩy mã cập nhật PR vào repository công khai. Không merge/deploy MAIN trong checkpoint này.

## 17/11/2026 — Tối ưu lượt đọc tổng hợp sau PR35 (đang kiểm)

Chỉ truyền trường pending cần cho tổng hợp lịch sử; đọc các lô độc lập đồng thời; dùng lại đoạn tính giờ giống nhau trong một request. Không lưu cache tính giờ qua request, không ghi lại phiếu/V1/V2/căn cứ thiếu, không đổi quyền/DB/FILES. Local 54/54 hồi quy và 24/24 hợp đồng đạt bằng dữ liệu giả; TypeScript/build đạt. Bổ sung giữ giờ công chuẩn theo phạm vi đăng nhập đã xác minh cho menu tiền sản lượng; vẫn cập nhật nền, giữ giá trị khi lỗi mạng, xóa khi mất quyền và chặn phản hồi từ phiên cũ. Nhóm mounted bổ sung 11/11 đạt. Full CI của revision cuối và kiểm ứng dụng còn chờ; chưa tuyên bố hoàn tất.

# 17/11/2026 — Sửa lỗi đọc lần đầu sau PR34

PR34 đã merge nhưng MAIN v830 không đạt: Nhật ký hết hạn 15 giây và tự lặp; MAIN đã quay lại v829. Bản sửa tiếp tách `workspace` khỏi tính giờ lũy kế của Nhật ký thời gian; chỉ yêu cầu `journal` khi chọn đúng hạng mục, lưu snapshot riêng và giữ đầy đủ công thức/căn cứ lịch sử khi xem. Gộp SELECT độc lập thành lô nhỏ trong một GET sau xác thực, không lưu cache máy chủ qua request. Poll không thay thế lượt đọc đang chạy hoặc xóa lỗi rồi lặp liên tục; người dùng vẫn có Thử lại.

Kiểm local: 30 ca lỗi gốc/profile/batch + 71 ca hồi quy/quyền/cache/lịch sử + 24 hợp đồng CI đạt; TypeScript và build đạt. Không đổi DB/FILES, schema, tài khoản hay dữ liệu nghiệp vụ. Full CI và kiểm thời gian thực tế trên bản triển khai còn chờ; chưa tuyên bố đạt toàn bộ yêu cầu hiển thị sẵn/cập nhật nhanh.

# Trạng thái chức năng đang thay đổi


17/11/2026 — PR mới cho dữ liệu hiển thị sẵn và cập nhật nền trong Hệ thống báo công: IndexedDB chỉ khôi phục sau khi máy chủ xác minh cùng tài khoản, Line và tập quyền; đăng xuất/đổi quyền bỏ bản cũ. Màn SX báo công, Lịch SX thực tế, Tiến độ, Nhật ký, Điều chỉnh, Sản lượng/giờ công, Hiệu suất, Capacity và Điều phối dùng bản đã đọc làm dữ liệu xem; thao tác ghi chờ xác minh mới. Đọc nền không có nhãn đang tải; khi lỗi vẫn báo rõ đang giữ dữ liệu trước đó. Có giới hạn thời gian đọc và prewarm tuần tự theo quyền, không tự đọc lệnh hoàn thành/hủy ở Tiến độ. Chi tiết đầy đủ đọc khi mở phiếu.

Bổ sung kiểm CI: cập nhật hợp đồng test Phân công sang profile workspace (chi tiết vẫn full); nhóm liên quan 26/26 đạt. Prewarm Capacity chỉ dùng quyền Capacity thực sự, không suy từ quyền mở Điều phối tại cùng menu. CI đầy đủ của revision cuối được ghi tại PR; chưa merge/deploy.

Checkpoint d1e47c6 đã đạt đủ bốn job CI. Bổ sung tiếp hàng rào nhiều tab: đổi tài khoản/quyền hoặc đăng xuất vô hiệu store cũ; thao tác lưu đang đợi phải kiểm lại scope trước khi ghi IndexedDB, lỗi đến muộn từ tab cũ không xóa bản mới. Các thông báo giữa tab chỉ được vô hiệu hóa dữ liệu xem, không tự cấp quyền hoặc khôi phục phiên. Kiểm thử hồi quy và CI của revision bổ sung được theo dõi riêng trong PR34.

Đường đọc `workspace` rút gọn danh mục và bỏ audit snapshot khỏi phản hồi sau khi kiểm căn cứ lịch sử; không bỏ giờ, ghi chú, lịch sử sửa hoặc anchor V1/V2. Tiến độ dùng lại trạng thái In Transit trong cùng request; Nhật ký tái sử dụng ngữ cảnh tính giờ. Không migration/seed/ghi lại phiếu. Kiểm local: nhóm API/lịch sử 9/9, nhóm client 130 ca (một selector test mới được sửa và kiểm lại đạt trong nhóm 28/28), hợp đồng CI 24/24, TypeScript và build đạt. Đây là kiểm dữ liệu giả/mounted DOM, chưa phải QA trình duyệt trên Site. Số đo dữ liệu giả: Tiến độ 29 lượt DB (PR33 là 37 với cùng fixture); phản hồi workspace 1.449.375 → 9.285 byte. Không quy đổi các số này thành thời gian tải thật. Bản này đang chuẩn bị draft PR vào staging, chưa merge hoặc triển khai; full CI và đo cold/reopen/fresh-data trên Site ứng viên còn cần xác minh.

Bản sửa riêng sau PR12 (09/11/2026): theo quy tắc Duyên xác nhận, Giờ công/SP dùng ngày hiệu lực nếu có; bản cũ chưa có dùng ngày cập nhật từng phiên bản (GMT+7), không áp mức mới lùi ngày. Nguồn menu được dùng cho phiếu mới, đổi ngày sản xuất có preview và Plan chưa chốt; căn cứ phiếu/Plan đã chốt được giữ. Công cụ `scripts/verification/labor-rate-preview.mjs` chỉ đọc export để đề xuất đối chiếu, không backfill. Lần nhập sai/test chưa được đánh dấu không thể tự phân loại bằng trị số; cần kiểm lịch sử và mốc sửa trước phát hành. Đây là nhánh PR nháp, chưa merge/deploy; chưa xác nhận đã khôi phục dữ liệu lịch sử trên QA.

Đợt sửa ngày 09/11 trên nhánh `fix/legacy-earned-effective-history-20261109`: kết quả giờ chuẩn của phiếu cũ dùng định mức đã lưu cùng phiếu hoặc snapshot đúng ngày; không lấy scalar danh mục hiện tại hay ước tính kế hoạch để tính lại lịch sử. Phiếu thiếu hoặc mâu thuẫn căn cứ giữ trạng thái thiếu, không dựng số giờ từ giờ nhân công. Đường đọc lịch sử import giữ `standardUnit` gốc, không chèn mức hiện hành; không ghi/migration dữ liệu. Luồng ghi sản lượng mới vẫn theo ngày sản xuất và snapshot riêng của từng phiếu. Đây là bản sửa qua PR riêng vào staging, chưa merge hoặc triển khai; kiểm thử local, CI đúng commit và nghiệm thu QA là các bước riêng. Bổ sung sau review: Nhật ký/chi tiết mở từ Nhật ký và bảng Giờ công theo LSX cùng export dùng căn cứ từng phiếu, không lấy master hiện tại hoặc mức kế hoạch; tổng nhiều lần theo tổng số lượng × định mức từng lần, thiếu/mâu thuẫn căn cứ có nhãn rõ. Bỏ request danh mục không cần thiết ở hai màn lịch sử, giữ bố cục. Capture presentation dùng raw report evidence để không đóng băng projection sai. Các mốc phía dưới là lịch sử, không thay cho trạng thái PR hiện tại. Cùng đợt sửa, Kho xác nhận cập nhật trạng thái phiếu sản lượng trong cùng batch/CAS với phiếu nhập; không đổi số lượng, định mức, phiên bản nghiệp vụ hoặc phiếu legacy. Chống nguồn đổi/phiếu kho trùng và rollback khi cập nhật nguồn thất bại. Lượt xác nhận lớn nhóm cập nhật nguồn theo lô, vẫn đếm đúng phiếu nhập. Với phiếu đã xác nhận trước bản sửa, chỉ đối chiếu trạng thái trên đường đọc có quyền bằng chứng phiếu kho khớp; không migration/ghi lại lịch sử qua GET. Cần kiểm độc lập và hosted QA trên đúng candidate trước khi merge.

Báo sản lượng thành phẩm theo ngày đang ở nhánh phát triển riêng, chưa merge/triển khai. Chi tiết source, các kiểm thử, hiệu năng và phần còn chặn nghiệm thu ở [DAILY-OUTPUT-IMPLEMENTATION-STATUS.md](DAILY-OUTPUT-IMPLEMENTATION-STATUS.md).

Luồng mới được khóa mặc định nếu chưa có policy/mốc triển khai được duyệt. Lịch sử/công thức phụ kho và chia tiền cũ được giữ; chưa tuyên bố hoàn tất bảo toàn ngày hiệu lực toàn web. Không coi persisted synthetic TEST hoặc mounted JSDOM là đã nghiệm thu trình duyệt/production.

Source đã có luồng sửa/hủy trước Kho nhận và thu hồi sau Kho nhận, kèm queue/CAS/ACK và giữ lịch sử. Trước nhận cần phiếu gốc đã xuất và kết nối Kho đang hoạt động; chưa kiểm Google Sheets/browser thật hoặc triển khai script/công thức. Đã có helper chốt snapshot theo lô và driver kích hoạt chỉ trong TEST, giữ mốc để policy lỗi không mở lại legacy. Chưa có adapter kích hoạt production; ngày hiệu lực toàn web và QA thật vẫn đang hoàn thiện. Không coi CI xanh là sẵn sàng phát hành.

Các chức năng không thuộc thay đổi này chưa được tái đánh giá toàn diện trong tài liệu này.

Checkpoint publication `2c4ecf8` đã đạt CI 1.699/1.699 (279 file). Source bổ sung tiếp hàng rào phiếu kho quản lý bởi sản lượng ngày: không sửa vòng qua API chung, thu hồi/ACK đúng Sheet gốc, loại phiếu chờ đối soát khỏi xác nhận và bỏ preview stale. Snapshot công đoạn legacy đã được kiểm khi danh mục SKU đổi. Kiểm local và CI của từng checkpoint được tách trong tài liệu triển khai; chưa nghiệm thu browser/Sheet thật, chưa đủ phát hành.

Checkpoint `6a84ffd` đạt CI 1.708/1.708 (281 file). Nhóm đang bổ sung giữ giờ trước ngày cutover ngay trong tháng đó, còn phần sau mốc tiếp tục cập nhật; có đối chiếu HR/lịch và chặn tiền khi sửa ngược cần quyết định, không khóa quyền lưu HR. Ngưng làm việc có ngày rõ sau mốc vẫn dùng công thức hiện có. Mốc cũ thiếu capability tháng cutover không đủ bật policy mới. Đây không phải cơ chế tự chốt mọi tháng hoặc xác nhận toàn web đã có ngày hiệu lực đầy đủ; xem kết quả từng checkpoint và các giới hạn trong tài liệu triển khai.

Checkpoint tháng cutover `a2274d9` đạt CI 1.722/1.722 (283 file). Rà BOM tìm thêm projection dựng lịch sử lấy nhầm đơn vị hiện tại và mẫu số/hao hụt mới; source đã tách căn cứ bản trước duy nhất, thiếu thì báo thiếu thay vì bịa. Kiểm cả SKU thứ hai của phiếu hàng loạt, nhiều mốc ngưng và thứ tự ngày qua tháng; không thay live-source lookup, ghi dữ liệu hoặc quyền. Nhóm BOM local 28/28, TypeScript/build đạt; CI head mới và browser được tách riêng. Chưa đủ nghiệm thu toàn web/production.

Checkpoint BOM `56e6b0c` đạt CI 1.731/1.731 (284 file). Phát hiện và sửa chuyển mode trong cùng workspace vẫn giữ profile work khi vào Payroll: màn cần full nay chờ đúng bản có anchor, lỗi cho thử lại và không fallback current standard từ dữ liệu gọn. Mounted JSDOM 4/4 kiểm cả phản hồi trễ và dùng cache full không fetch lặp; không phải browser QA. Công thức, API và quyền không đổi; xem trạng thái CI head cuối trong PR/tài liệu triển khai.

Kiểm tiếp giữ cảnh báo phiếu legacy đã xác nhận thiếu ngày khi LSX rời đầu vào hoặc đổi Line, không tự mở tính tiền và không bịa ngày. Nhóm liên quan 39/39 local đạt. Đã chuẩn bị harness full Worker/assets loopback với DB/FILES/session giả volatile và auth bình thường để workspace Chromium tự QA; HTTP smoke đạt không đồng nghĩa browser đã nghiệm thu. Các lựa chọn HR/Leadtime/kế hoạch có ví dụ tại DAILY-OUTPUT-DECISIONS-TO-REVIEW.md; không tự chốt hoặc phát hành.

Rà thêm XLSX/trace: các ô report/giờ/tiền/nhãn lịch sử được kiểm sau thay master và thiếu LSX; thiếu anchor vẫn chặn export tháng, không xuất số 0 giả. Chú thích giờ chuẩn nay diễn đạt theo căn cứ từng dòng thay vì luôn nói định mức hiện hành, có VI/EN/ZH; phép tính và quyền không đổi. Đây là thay đổi chữ cần kiểm browser lại trên head mới, không thay gói QA cbaa86d đang được kiểm riêng.

Bổ sung sửa scope lớn: đã tái hiện 10.000 phiếu cùng LSX làm cell JSON aggregate vượt giới hạn D1; source phân trang summary 512 KiB, exact CAS từng khoảng + tail/empty, giữ legacy/Unicode và chống ghi trùng. Budget tổng 8 MiB/32 phần chặn rõ thay vì cắt lịch sử; chưa chứng nhận quy mô không giới hạn/production. Kiểm local và số đo có tách giai đoạn tại tài liệu triển khai. Harness thông báo tái hiện kiểm focus sớm sau Escape, nay chờ đúng focus theo task Radix và giữ đủ assertions; 10 cold-cache lượt 4/4. CI a9bebf9 bị runner shutdown và không chạy đủ, không gọi là đạt. Head bổ sung phải có CI/browser riêng; gói cbaa/a9 cũ không chứa bản phân trang.

Browser 390 px phát hiện modal sản lượng dịch tâm hai lần. Source sửa scoped translate/transform cho hai Radix modal sản lượng/điều chỉnh, giữ legacy plain và bố cục khác; cần browser pixel desktop/mobile trên head mới. Fixture QA seed thêm quyền bộ phận chuẩn chỉ trong DB volatile để HR/QLSX/Kho thử đúng hành vi, không thay quyền thật/backend. Có HTTP positive/negative và benchmark API xác nhận/sửa/ACK 1.000/10.000 phiếu; phạm vi, số đo và giới hạn ở tài liệu triển khai. Gói 578 giữ làm checkpoint cũ, chưa chứa các bổ sung này.

Browser độc lập b5c822e đã kiểm modal đầy đủ desktop/390 px và lưu/hủy trước lưu/tải lại/retry trên dữ liệu giả; CI đúng b5 đạt 1.750/1.750. Bổ sung sáu kiểm chứng batch kích hoạt TEST (race/rollback/lost response), file publication 16/16 và nhóm lịch sử 46/46 local đạt, không thay runtime/quyền. Checklist bàn giao và các điều kiện còn chặn tại [DAILY-OUTPUT-ACTIVATION-READINESS.md](DAILY-OUTPUT-ACTIVATION-READINESS.md); không đồng nghĩa đã có adapter hoặc kích hoạt production. CI commit bổ sung cần đọc riêng.

Chuẩn bị tiếp phần kiểm đầu vào adapter: inspector nội bộ chỉ đọc, không nối runtime/HTTP/CLI và luôn mayActivate=false. Kiểm build/ngày/capability/nguồn/copy/anchor/policy trong hai SELECT, có fault injection và stale proof; 12/12 mới, nhóm lịch sử 58/58 local, TypeScript/build đạt. Chưa adapter ghi production hoặc quyền kích hoạt; CI head mới kiểm riêng, checkpoint 3b69c00 đã đạt 1.756/1.756. Không thay UI/API, công thức hoặc preview đang dùng.

Đối chiếu guard nguồn phát hiện missing frozen copy vẫn được báo khớp ở bản cũ, đã tái hiện bằng regression fail. Fence SQL nay kiểm đủ frozen count cùng live count/byte/metadata, dùng lại ở finalization và TEST activation; không hot path lưu. Nhóm snapshot/publication/preflight 38/38 local đạt, thêm kiểm không bật dở khi copy mất ngay trước batch. Không tự tái tạo lịch sử thiếu hoặc thao tác production. CI head mới cần đọc riêng.

05/11: đã triển khai theo quyết định mới trên nhánh PR7: Leadtime chốt theo Plan, draft nhiều mức phải tách trước chốt, bấm kết quả giờ xem công thức và nguồn; chốt/transfer giữ basis có CAS, legacy chưa cutover/đã khóa giữ nguyên. Thiếu giờ vẫn theo ngoại lệ close cũ nhưng không bịa mức/0 cho phần mới. Local chính 68/68, UI/VM/search/cache 111/111 giao nhau, TypeScript/build đạt; HTTP fixture mới/CI/browser đọc riêng. GET Plan đo cùng dữ liệu giảm 20→17 SELECT, số đo và giới hạn ở tài liệu triển khai. HR nhập muộn sau cutover đã test qua USER HR, không đổi raw report/prefix; cần xác định trạng thái kỳ để xử lý sửa phần trước mốc mà không đổi kỳ đã chốt/đã trả. Chưa merge/deploy/ghi thật.

Checkpoint 32965d3 đạt CI 1.784/1.784 trong 291 file. Rà Leadtime bổ sung giữ các bậc MOQ tại ngày chốt Plan để mỗi LSX vẫn chọn theo lượng như quy tắc cũ; không đóng băng sai một giá trị của lượng Plan cho mọi LSX. Có regression trước fail và handler Plan→transfer→LSX50/Plan1000→master đổi→đọc2 ngày, nhóm 13/13; TypeScript đạt, build/CI mới đọc riêng. UI/fixture không đổi ở bổ sung này; chưa nghiệm thu browser mới hoặc phát hành.

Siết reader Leadtime: field căn cứ có mặt nhưng null/hỏng không quay về current hoặc crash ở bậc null; field legacy vắng giữ đường cũ. Regression trước fail current99 thay null, sau sửa nhóm14/14. Không ghi/sửa dữ liệu nguồn, không thay UI. CI head cuối phải đọc riêng.


05/11: LSX bổ sung giữ tham chiếu/căn cứ Plan nhưng bắt đầu trống lịch sử riêng; đã tái hiện rồi sửa sao chép nhầm pending200 và mã CSV/ngoại lệ nhập cũ. Đường tạo đọc đúng một nguồn với policy/marker và CAS cùng batch, không quét toàn lịch sử; bốn race không để lại LSX/audit dở. Sau cutover thiếu căn cứ vẫn thiếu, không lấy mức hiện tại; nguồn legacy không bị viết lại. Nhóm local 85/85 và TypeScript đạt, số đo giả 50/500 LSX cùng giới hạn ở DAILY-OUTPUT-IMPLEMENTATION-STATUS.md. Build/CI exact commit và browser đọc riêng; đề nghị kho giả chờ không phải nhận kho/Sheet. Không merge, triển khai hoặc đổi trạng thái kỳ HR.


05/11 bổ sung sau6b: Worker ordinary KHSX và mounted component tái hiện rồi sửa tạo LSX trùng sau mất response. API yêu cầu key, actor/input-bound receipt cùng transaction với LSX/audit; retry không ghi nghiệp vụ mới, concurrency/rollback/corrupt-proof giữ an toàn. UI giữ lượt/draft khi chưa rõ, chống repeated submit, remount cùng trang và cảnh báo rời trang; tại checkpoint8b chưa khôi phục kết quả qua browser reload, được bổ sung journal máy chủ bên dưới. Worker phân quyền và lifecycle nguồn20/dòng mới30/đề nghị kho chờ30 đã kiểm giả; không Google/nhận kho thật. Contract cập nhật các quyết định Plan/Leadtime và bỏ trạng thái triển khai lỗi thời, giữ blocker kỳ HR/production activation. Kết quả CI head bổ sung phải đọc riêng, không lấy1.796 của6b thay thế; không merge/deploy/ghi thật.

Checkpoint8b CI chạy đủ1.806test nhưng1.805pass/1fail vì nút đóng bị khóa thiếu disabledExplanation. Source bổ sung lý do theo chuẩn chung, giữ assertion; nhóm liên quan44/44 và TypeScript local đạt. Không coi checkpoint8b là CI xanh; build/CI đúng commit sửa đọc riêng tại PR, chưa nghiệm thu browser/triển khai.

CI ứng dụng a74ace7 đã đạt1.806/1.806 trong294file, TypeScript/ba build/bốn checks success. Chuẩn bị riêng thay đổi workflow để tránh push source-sync trùng PR và đưa quick contracts/TypeScript trước shard; không đổi app/handler/fixtures nghiệp vụ, không bỏ full tests hoặc đổi settings/billing. Kiểm local YAML/trigger/fail-closed gate và fault thiếu reason đã chạy, chi tiết tại CI.md; CI của head tooling mới phải đọc riêng. Gói QA ứng dụng a74 vẫn đúng phạm vi app; không gọi preview là head mới tự cập nhật.


05/11 — bổ sung phục hồi sau reload: cursor/journal theo principal server và CAS cùng batch tạo LSX, không lưu form/note/tài khoản/session vào browser storage. Reload đọc kết quả đã commit, chọn dòng cũ và ACK metadata, không tạo LSX mới; request cũ vẫn stale sau ACK, hai tab không ghi hai lượt. ACK cũ/idempotent/permissions/owner/corrupt proof có hồi quy; ACK không invalidate business cache thêm lần nữa. Nội dung chưa từng lưu cần nhập lại, không auto-submit hoặc bịa draft. Local rộng140/140, Worker WIP2/2, TypeScript đạt; exact SHA build/CI/browser đọc riêng. Số đo có overhead guard/journal, các pha point lookup và giới hạn ở DAILY-OUTPUT-IMPLEMENTATION-STATUS.md. Không đổi công thức, quyền hay dữ liệu thật.


## Điều chỉnh giờ công kế hoạch ngày 05/11 — thay quyết định bắt tách trước đó

Theo yêu cầu mới, Plan dùng mức giờ công/SP có hiệu lực tại ngày chốt GMT+7, không theo khoảng ngày SX, mức scalar hoặc thứ tự cập nhật. Bản nháp xem mức ngày hiện tại; server kiểm lại khi chốt, kể cả đi qua nửa đêm. Lưu giá trị/phiên bản/ngày và người/thời điểm chốt; không thay căn cứ dòng đã chốt/chuyển, không gộp dòng tách cũ. Tách đơn vẫn tùy chọn. Thiếu căn cứ giữ null/cảnh báo theo ngoại lệ hiện có; CAS master/policy/Capacity giữ nguyên. Sản lượng thực tế độc lập theo ngày hoàn thành. Các đoạn lịch sử yêu cầu bắt tách/click từng kết quả ở trên là checkpoint cũ đã được quyết định này thay thế.

Kết quả giờ công không còn button; tiêu đề có ghi chú mũi tên đóng mặc định, mở khi cần. Chi tiết thường vẫn có căn cứ đọc. Kiểm targeted/helper/API/mounted và kết quả cuối ghi riêng sau kiểm; không coi đây là nghiệm thu browser hoặc quyền phát hành. Không thay DB/Sheet thật hoặc policy kích hoạt.


## Adapter Codespace Private — TEST riêng (05/11)

Có adapter explicit trong scripts/verification cho đúng một HTTPS origin/cổng5173 của Codespace cũ, chỉ bind loopback và dùng full compiled Worker/DB/R2 volatile giả. Không được app/Worker/Vite/package scripts nhập; không đổi mã triển khai, quyền, cookie/Origin, port visibility, Site/DB hoặc secrets thật. Không dùng session local-owner làm bằng chứng KHSX; USER giả đi qua auth/permission/audit thật của Worker. Xem docs/CODESPACE-PRIVATE-PREVIEW-TEST.md.

Kiểm local mới 5/5 đầu gồm guards Host/Origin/forwarded/duplicate, exact cookie, auth sai/đúng, KHSX/HR403/audit, reload, asset stream/HEAD, chốt Plan, payload lớn và restart isolation. Một đợt bổ sung phát hiện lỗi socket do body không đọc hết khi trả413; đã sửa đóng kết nối lỗi, không nới guard. Fixture thử UPDATE Plan thẳng bị PLAN_CONFLICT đúng CAS; thay bằng marker TEST độc lập để kiểm restart, không sửa trigger hoặc nghiệp vụ. Kiểm rộng/CI kết thúc ghi riêng sau. Đây là NodeHTTP với Host/Origin ngoài được mô phỏng, không browser hoặc real GitHub forwarding. Kết nối CLI hiện invalid-auth, API Codespaces từngForbidden không được tái thử; chưa launch trên Codespace, chưa gửi link hoạt động, chưa chứng minh quyền KHSX production hay Google Sheet.

Kiểm chốt local: **26/26** (5 adapter + 2 HTTP Worker kế thừa + 19 quick-contract có giao với full CI), TypeScript và build đạt. Header HTTPS được mô phỏng bằng HTTP loopback; có Line A ghi lượng25 và replay đúng một phiếu, mọi raw report cũ bất biến. Guard so toàn bộ business rows và auth accounts/sessions/login-limits trước–sau yêu cầu sai, không so timing metadata của D1 như dữ liệu. Source guard từng từ chối literal mật khẩu giả dài trong test; đổi thành giá trị sai sinh từ passphrase ngẫu nhiên lúc chạy, không nới rule. Có một lượt kiểm phụ thuộc build bị chạy song song khi dist đang được xóa/build; không tính lượt thiếu artifact đó là lỗi sản phẩm hoặc bằng chứng đạt. Lượt26/26 trên chạy sau khi build đã hoàn tất. CI head mới ghi riêng khi terminal; không gán CI8cdebaa cho commit QA mới. Chưa có URL/browser Codespace đã xác minh.


## Sửa transport Private theo probe Codespace thực tế (05/11)

Duyên xác nhận peer loopback, Hostlocalhost:5173, forwarded-host đúng domain/forwarded-protohttps; POST Origin bị đổi thành http://localhost:5173, không có original-origin. Bảnb022 vì thế chặn Host rồi Origin; không phải quyền KHSX hoặc dữ liệu sản lượng lỗi. Test bộ header thực tế fail trước sửa; sau sửa9/9 local gồm hai transport, guard âm, no-write, auth/role/audit/reload, Plan và sản lượng/retry đạt. Nhánh proxy chỉ nhận đúng mapping + Origin nội bộ cố định và bắt Sec-Fetch-Site:same-origin cho thao tác ghi/có Origin; thiếu/cross-site/same-site đều403. Giữ nguyên cookie/Origin/body, auth/CAS/audit Worker; không dùng forwarded như danh tính. Direct HTTPS cũ giữ nguyên. Có error code/metadata nhãn cố định không lộ cookie/token và Vary/redirect an toàn.

Chưa đo propagation Sec-Fetch-Site trên đường GitHub từ probe cũ; chưa nghiệm thu browser bản sửa. Không cho bỏ guard khi thiếu header. Bản sửa là TEST-only, giữ cổng Private; cập nhật chỉ checkoutQA riêng, không checkout cũ/production. Kiểm rộng/CI đúng SHA ghi riêng sau khi kết thúc, không dùng kết quả b022 hoặc local thay thế.

- 05/11/2026, PR #7 đang sửa phản hồi QA: khôi phục bảng/nút SX và danh sách Điều chỉnh theo lệnh từ component gốc; thu gọn thanh số lượng và xác nhận; sửa xuất Nhật ký/chi tiết phiếu ngày; giảm SELECT direct-save từ10 xuống5 bằng snapshot/batch CAS. Chi tiết, giới hạn số đo và bước browser/QA còn chờ tại `docs/DAILY-OUTPUT-IMPLEMENTATION-STATUS.md` mục 05/11. Chưa merge/triển khai và chưa coi mounted/build là nghiệm thu giao diện.
- 05/11, bổ sung candidate sau7056664: badge/hạn/ghi chú KHSX và trạng thái mobile theo work-board gốc; export toàn bộ kết quả đã lọc qua metadata, kể cả khi dùng thẻ mobile, giữ quyền/active-scope. Local42/42 và13/13 bổ sung có giao nhau; TypeScript/build/Worker đạt. Chờ CI đúng head và browser QA, không tự cập nhật Site hay mô tả PR bị chặn.

- 05/11, đính chính Xuất SX: Home baseline vẫn tắt exporter cho report-work/production-report/report-review, toolbar không có nút; các test bật riêng chỉ là kiểm metadata/thành phần, không phải nghiệm thu xuất qua app. Lượt ACK đang sửa projection riêng lệnh đã ghi để200/1000 đi cùng Đang SX ngay cả khi refresh chậm/lỗi; giữ report mới hơn, metadata/order revision/lịch sử và các guard cũ. Không bật xuất hoặc triển khai.

## Synthetic Capacity roster (draft PR, 2026-11-11)

- Added an optional, disabled-by-default roster selector for an existing isolated test week/Line. Selection uses an explicit server-owned allowlist, checks employment dates, replaces dormant names as well as HC/OT names, and changes only the unsaved draft until Save.
- Backend keeps existing permissions, version checks, lifecycle, reservations and compare-and-swap writes. An enabled policy rejects creating a week, writes outside its Line, non-synthetic or out-of-date names, unnamed leave, transfers/cleaning, and replacing confirmed or dependency-bearing rosters.
- No Worker/local API route enables the policy. No QA identity, runtime allowlist, seed, integration setting or deployment change is included. Production behavior remains unchanged.
- **Not live acceptance:** QA overlay wiring and desktop/mobile end-to-end overtime/payroll QA are still pending. See `docs/CAPACITY-TEST-ROSTER.md` for activation contract and verification gates. Do not merge/deploy merely because component/unit checks pass.


## Kho: tách kiểm kết nối và bật trigger (16/11/2026, ứng viên PR riêng)

- Base GitHub staging `6e004e4657eee5072c908c36778ca49f4ca3d70a` sau PR #28. Sites MAIN v824 có source khác, không ghi đè source MAIN từ checkout này. Backend bridge/pending correction/withdrawal đã đối chiếu giống nhau; Apps Script đi kèm MAIN còn cũ.
- `ONSPA_kiemTraKetNoi` và tên tương thích `ONSPA_khoiPhucKetNoi` chỉ ping bằng cấu hình đã lưu. Setup không tự bật lịch. Bật trigger là hàm riêng `ONSPA_batTriggerDongBo`; chưa chạy trên Sheet thật. Giữ code xử lý commandId/commandRevision và các guard từ staging, không đưa thay đổi vào dữ liệu hay cấu hình runtime.
- Local: 34/34 ca Apps Script/formula/index/replay, 17/17 ca backend Kho/pending correction/selected confirm, 24/24 quick contracts và TypeScript đạt. Không cần build Worker cho thay đổi Apps Script/tài liệu này. Chưa có CI remote cho commit mới tại thời điểm ghi.
- Bốn điểm kiểm: (1) source/baseline đã đối chiếu, chưa đọc đủ queue/ACK live theo ID; (2) thử cô lập nhập/sửa/hủy, ACK thất lạc/retry và race nhận hàng đạt trong các suite trên, chưa đủ điều kiện merge vì thiếu đối soát live; (3) chưa đồng bộ QA; (4) chưa nghiệm thu hoặc triển khai Apps Script/MAIN.
- Browser MAIN chỉ kiểm mẫu Admin: thấy nút Báo công, tổng số cập nhật sau tải nền và chuyển được trang. Chưa đo mở mới, chưa kiểm Line A/B thật hoặc chứng nhận tốc độ. Apps Script hiện hiển thị 0 trigger cho tài khoản đang xem; không thay trigger.
- Còn mở: phân loại toàn bộ khác biệt source, kiểm riêng quyền/tốc độ Line A/B, đối soát queue/ACK live trước mọi điều kiện khôi phục, rà công thức theo tháng và nghiệm thu trên Sheet TEST đã được phép. Không kết luận sai lệch tồn thật từ việc chỉ đọc một mẫu công thức.


## Cảnh báo đồng bộ Kho (16/11/2026, ứng viên PR riêng)

- Bổ sung cảnh báo đọc thuần vào chuông và màn Nhập kho cho phiếu bridge ONSPA: lỗi/sai mã phiên bản ngay, chờ quyết định/ACK quá 5 phút, hủy thiếu bằng chứng loại tồn. Một phiếu một cảnh báo; không tự ghi/sửa/tính lại tồn.
- Giữ quyền đọc hiện tại; dùng tập phiếu của API chuông đã đọc và refresh màn Kho theo cơ chế chung khi active. Không tăng reader SX; không thêm job hoặc bật trigger. Xem phiếu từ cảnh báo chỉ lọc ID, không chọn hay xác nhận.
- Bốn điểm kiểm: baseline 101 phiếu bridge vừa đối soát → chạy bộ đọc mới có 0 cảnh báo và input bất biến; trước merge có 14/14 ca mục tiêu + 24/24 quick, TypeScript/build đạt; chưa đồng bộ QA; chưa nghiệm thu browser/Sheet TEST/MAIN.
- Giới hạn: cảnh báo trạng thái/ACK không phải kiểm lại công thức tồn trực tiếp trên Sheet. Không bảo đảm phát hiện thao tác sửa tay sau ACK; chưa có giám sát khi web đóng. Chi tiết tại docs/WAREHOUSE-SYNC-ALERTS.md.

## 16/11/2026 — ứng viên sửa tải nền/phân trang SX báo công

Đã tái hiện trên MAIN v826: Line A và Admin có lúc khóa phân trang trong khi tải; Admin hiện lại phân trang và chuyển trang được sau khi hoàn tất. Đã rà cấu hình 30 user (17 có quyền menu), chưa đăng nhập thử từng user. Ứng viên riêng từ staging sau PR #30: cache theo phiên/user/Line/bộ lọc, gộp request focus/poll, tải trước một trang, timeout/retry và không khóa phân trang vì cập nhật nền/lỗi đọc; giảm dữ liệu SKU và bỏ đọc Leadtime không dùng. Không đổi tổng/trạng thái/quyền hoặc dữ liệu thật. Chi tiết và giới hạn: `docs/SX-PAGED-LOADING-2026-11-16.md`. Chưa merge/deploy, chưa nghiệm thu tốc độ bản sửa trên web thật.

## 17/11/2026 — ứng viên giữ cache nhiều tab và giảm đọc SX sau PR #36

Nhánh riêng; hợp nhất snapshot theo từng khóa trong cùng phạm vi đã xác minh, chuyển khóa lưu để tab phiên bản cũ không ghi đè. Giảm đọc SKU không liên quan, kế hoạch chưa đồng bộ và lịch sử nhập đã duyệt trong scope tóm tắt SX; giữ dữ liệu và quyền. TypeScript/build cùng kiểm thử cache/API mục tiêu đạt; chưa nghiệm thu tốc độ MAIN sau sửa. Tách khỏi PR #37 Tiến độ sản xuất. Chi tiết: docs/PRODUCTION-CACHE-ISOLATION-20261117.md.

Bổ sung sau MAIN v836: giữ trang/dữ liệu đã xác minh trên trình duyệt, nhưng Admin còn đọc 8–10 giây. Nhánh riêng tiếp tục lọc sớm kế hoạch có nhãn đồng bộ nhưng chưa đủ mã LSX/lượng/ngày mở; không đổi kết quả hoặc dữ liệu. Xem docs/SX-READY-SCAN-20261117.md; chưa nghiệm thu tốc độ bản bổ sung.

## 16/11/2026 — ứng viên giảm thời gian mở SX báo công

Chỉ SX báo công: giảm đọc lặp, giữ snapshot hết TTL khi mở lại để kiểm tra nền. Fixture 126 lệnh: 45 → 17 lượt DB, tổng/dữ liệu lưu giữ nguyên. 37 ca mục tiêu/hồi quy, TypeScript và build đạt. Chưa merge/deploy hoặc nghiệm thu tốc độ end-to-end MAIN. Các menu còn lại giữ nguyên. Chi tiết: docs/SX-FIRST-LOAD-2026-11-16.md.

## 16/11/2026 — ứng viên Tiến độ sản xuất sau PR #32

Tách profile progress, mặc định scoped workflow đang xử lý, loại hoàn thành và HỦY; chỉ đọc lịch sử khi người dùng chọn. Giữ phiếu chờ xác nhận kể cả sản lượng 0. Snapshot active/history riêng, cập nhật nền giữ bảng, timeout có thể thử lại, full detail theo yêu cầu. SQL bỏ bản sao audit nhưng giữ trường reviewSnapshot. Xem docs/PROGRESS-LOAD-2026-11-16.md. Chưa merge/triển khai hoặc nghiệm thu tốc độ trên web thật.

Kiểm chứng ứng viên: 55 test mục tiêu/hồi quy, TypeScript và build đạt; fixture 59→37 lượt DB, 19.064.014→23.209 byte. Chưa coi số liệu test là thời gian người dùng chờ.

## 17/11/2026 — Tiến độ sản xuất: PR độc lập, chưa merge/triển khai

Bổ sung giữ phạm vi/bộ lọc/trang của Tiến độ theo display scope đã xác minh; mỗi lần mở/kích hoạt yêu cầu tải nền ngay, không chờ TTL 30 giây; giảm đọc report/event/history lặp ở progress toàn bộ và tối ưu chọn lệnh đang xử lý. 38 ca liên quan, 24 hợp đồng CI, TypeScript/build đạt; fixture trình duyệt xác nhận giữ trang 2 qua đóng/mở và reload, tải nền cập nhật không đổi trang. Bản ghép cục bộ PR36 đạt 36 ca + TypeScript/build, không xung đột. Khôi phục toàn bộ sau đăng xuất phụ thuộc PR36. Chưa nghiệm thu tốc độ MAIN, phiên Line A/B thật và toàn bộ phiếu thật; không ghi D1/R2/quyền/dữ liệu. Chi tiết nguồn, phạm vi và release gate: [PRODUCTION-PROGRESS-PERFORMANCE-20261117.md](PRODUCTION-PROGRESS-PERFORMANCE-20261117.md).

## 17/11/2026 — PR39: giảm đọc lặp danh sách SX (chưa triển khai)

Bỏ sớm kế hoạch chắc chắn thiếu mã/ngày mở hoặc lượng 0; tổng hợp tối đa 500 ứng viên/lượt thay 100, giữ trang 10 dòng và payload 512 KiB. Không bỏ kiểm tra lệnh hoàn thành bằng trạng thái cũ. 20 kiểm thử trang/byte/legacy/tổng/chờ duyệt đạt, gồm 501 lệnh hoàn thành qua hai cửa sổ; records giữ nguyên. Chờ CI và đo MAIN trước khi kết luận tốc độ đạt.

## 17/11/2026 — khắc phục giới hạn câu SQL sau PR39

Hậu kiểm v837 phát hiện D1 statement too long; đã đưa deployment về v836. Bản sửa riêng dùng ba tham số mảng thay JSON lặp trong SQL của scope, giữ cùng điều kiện đọc/Line và batching. Regression mã dài tái hiện lỗi trước sửa và đạt sau sửa (21.722 byte, 6 tham số), không đổi records. Chưa nghiệm thu tốc độ/triển khai bản sửa.


## 17/11/2026 — Excel vắng mặt và hủy lần nhập (ứng viên, chưa triển khai)

Thêm hai nút trong màn HR, xem trước/đối chiếu và lưu một giao dịch tối đa 100 dòng; lịch sử chọn lần nhập, xem tác động/lý do rồi hủy nguyên lần. Chặn hậu chỉnh sửa, trùng, kỳ khóa và sai quyền; giữ thủ công và lịch sử. Giảm đọc và refresh lặp của lưu thủ công. 81 test mục tiêu/hồi quy cuối, 24 hợp đồng CI local, TypeScript/build đạt. Browser preview bị approval review chặn; chưa QA web thật hoặc đo MAIN, chưa merge/deploy hay đối chiếu phiếu thật. Xem [HR-ABSENCE-EXCEL.md](HR-ABSENCE-EXCEL.md).


17/11: cập nhật yêu cầu TRVS dùng chung “Đi trễ, về sớm”; nhập thủ công chỉ chọn Nghỉ hoặc Đi trễ, về sớm. Bản ghi cũ giữ nguyên payload, gom nhãn khi xem/lọc. Điều chỉnh thứ tự thanh HR theo vị trí đã chọn, bỏ phân trang trùng của lịch sử nhập. Chưa triển khai bản bổ sung này.

17/11 — yêu cầu mới: chọn Excel tự kiểm/lưu dòng hợp lệ trong một request, bỏ thanh kiểm tra/xác nhận/hủy tải và thao tác bỏ dòng. Hủy dùng lịch sử phía trên. Không retry ghi khi lỗi; giữ chống trùng/khóa kỳ/quyền. Tối ưu chuỗi đọc sự kiện tránh quét JSON lặp. Đang kiểm local, chưa QA/deploy bản bổ sung.


## 2026-11-28 — Dated labor updates and payroll diagnostics (PR candidate)

- Existing direct entry/edit and PDF effective-date controls are retained. Editing shows the proposed start and the next known rate boundary.
- First dated publication of a legacy master retains its dated history, so inserting an earlier interval does not replace the current later rate. The write checks the master/history snapshot atomically; operation timestamps and existing report/Plan evidence remain unchanged.
- Payroll diagnostics list authorized Line, SKU, product, work order and production date for missing non-omitted rate evidence. The unrelated blanket calendar instruction is removed. Missing evidence still blocks allocation.
- Synthetic regression coverage: historical interval insertion, later/current rates, source history immutability, report basis preservation, same-day updates, future dates, concurrent writes/history changes, direct/PDF forms, and scoped missing-rate display. TypeScript and production build passed.
- MAIN source inspected: v854 / 128595acf5d23bff48539c5e27f5cb8932e76848; PR base staging 1cd7216cc286f35bb1e84edf6d9a56539885f599. No production data writes, migration, merge or deployment. Real-browser acceptance of the changed code and post-deployment full data comparison remain pending.
- Coordination: PR13 also touches the Worker/local API containers. Apply only the labor-hours route delta; do not replace whole MAIN API files with staging copies.

## 2026-12-05 — Chuyển Line nhiều ngày theo giờ từng ngày (ứng viên PR)

- Nhập mới trong Lịch SX thực tế dùng khung giờ riêng mỗi ngày, tối đa 32 ngày. Giữ nguyên ngữ nghĩa khoảng liên tục của bản ghi/API cũ; không chuyển đổi dữ liệu đã lưu.
- Client và server cùng kiểm điều kiện từng ngày; giao diện ghi rõ nhân viên/ngày bị vướng. Server kiểm lại quyền, lịch và nhân viên, lưu toàn bộ sự kiện từng ngày bằng cơ chế giao dịch/cursor hiện có; gửi lại cùng mã thao tác không tạo thêm bản ghi. Sửa/hủy từng ngày dùng đường lịch sử hiện có.
- Phạm vi: component lịch thực tế, helper mới, nhánh ghi line-movement trong workflow; không đổi schema, D1/R2, auth, cache hoặc API container. Hai tài liệu thiết kế 23/09 được AGENTS dẫn tới không có trong source hiện tại; dựa trên yêu cầu mới và logic đang chạy.
- Base staging 20c7542; MAIN v855, GitHub main d61bf60 có thay đổi riêng (gồm cảnh báo bước lập lịch). PR8/13 đang mở không trùng tệp chức năng của bản sửa. Khi promotion phải ghép delta, không thay nguyên tệp MAIN bằng staging.
- Đã tái hiện lỗi trên MAIN bằng thao tác chỉ đọc; chưa QA bản sửa trên web thử, chưa đối chiếu toàn bộ phiếu thật. Chỉ kiểm ghi trên dữ liệu tổng hợp trong DB thử cô lập. Không merge/deploy hoặc sửa dữ liệu thật trong PR này.
- Kiểm local: 12 kiểm logic chuyển Line, 30 kiểm workflow (29 đạt lượt đầu; test mới sửa khóa đối chiếu fixture record_key rồi đạt khi chạy lại), 10 kiểm giao diện mounted và 24 CI-contract đạt. TypeScript và build đạt. Mounted dùng DOM giả lập, không thay nghiệm thu trình duyệt/web thử. CI GitHub còn chờ khi tạo PR.
