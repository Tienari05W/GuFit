# Danh sách yêu cầu và đối chiếu

Bối cảnh kinh doanh: công cụ tư vấn trên **website D2C riêng của một thương hiệu thời trang** (tên minh họa MỘC·LAN). Mọi sản phẩm, giá, bảng size, ngưỡng và trọng số là **số liệu minh họa**.

Cột "Kiểm chứng": **KT** = có kiểm thử tự động (`tests/logic.test.js`), **TD** = đã kiểm tra trên trình duyệt.

| # | Yêu cầu | Cách đáp ứng trong demo | Kiểm chứng |
|---|---|---|---|
| R1 | Quiz phong cách: màu, phong cách, vùng muốn che, vùng muốn khoe | Mục 1, 5 nhóm câu hỏi dạng nút chọn (thêm câu tông ấm/lạnh) | TD |
| R2 | Ảnh tải lên hoặc webcam, MediaPipe Pose lấy điểm mốc | Mục 2: "Tải ảnh lên", "Chụp bằng camera"; MediaPipe Pose Landmarker 33 điểm + mặt nạ cơ thể, chạy trong trình duyệt | TD (ảnh mẫu của MediaPipe: đo được vai/eo/hông, chiều cao px, tông da Monk 6) |
| R3 | Tỉ lệ vai/eo/hông từ ảnh, ngưỡng 5% | Mục 3a: vai = điểm mốc 11–12, eo/hông = mặt nạ; quả lê nếu hông/vai > 1,05, tam giác ngược nếu vai/hông > 1,05; ngưỡng chỉnh được | KT (7 ca) |
| R4 | Nhập chiều cao và vòng ngực/eo/mông (cm), phân loại dáng FFIT | Mục 2 nhập số đo; mục 3b bảng FFIT đủ 8 dáng, hiện từng điều kiện đúng/sai | KT (12 ca) |
| R5 | Người dùng ghi đè dáng | Ô "Bạn tự chọn dáng"; thứ tự ưu tiên ghi đè → FFIT → ảnh | KT (4 ca) |
| R6 | Tông da qua ITA, ánh xạ thang Monk 10 tông | Mục 4: lấy mẫu má → CIELAB → ITA → Monk có góc ITA gần nhất | KT (8 ca) |
| R7 | Người dùng tự chọn lại tông da | 10 ô Monk bấm được, có nút "Dùng lại kết quả máy đo" | TD |
| R8 | Công thức Điểm = 0,5×Sở thích + 0,3×Hợp dáng + 0,2×Size trên catalog mẫu | Mục 5, 14 sản phẩm mẫu; công thức hiển thị trên trang | KT |
| R9 | Có lý do cho từng gợi ý | Mỗi thẻ sản phẩm có danh sách lý do và cảnh báo, thanh chia điểm 3 thành phần | KT |
| R10 | Trọng số chỉnh được | 3 thanh trượt + nút "Trọng số mặc định"; tự chuẩn hóa về thang 0–1 | KT (3 ca) |
| R11 | Tư vấn size kèm độ chắc chắn | Mục 6: size khuyên dùng, độ chắc chắn 0–1 và mức cao/trung bình/thấp, bảng so từng size, xử lý trường hợp nằm giữa 2 size theo form | KT (9 ca) |
| R12 | Lọc sản phẩm hết size | Bước 1 lọc trước khi xếp hạng | KT |
| R13 | Thử đồ AR 2D neo theo điểm mốc (giai đoạn 2) | Mục 7: áo neo vai/khuỷu, quần/váy neo hông/gối/cổ chân; trên ảnh, ma-nơ-canh, và webcam trực tiếp | TD (vẽ đúng trên ảnh và trên luồng video) |
| R14 | Webcam trực tiếp chạy khi mở local bằng Chrome | Chạy qua `http://localhost` (ngữ cảnh an toàn) bằng `chay-demo.bat`; báo lỗi rõ khi bị chặn quyền. Trang `tests/webcam.html` kiểm tra nhanh webcam + MediaPipe | TD (Chrome với camera giả lập: 30/30 khung thấy đủ 33 điểm mốc). Webcam thật cần thử lại trên máy trình bày |
| R15 | Màn hình đồng ý (consent) | Hiện ở lần đầu; 2 lựa chọn "dùng cả ảnh/camera" hoặc "chỉ số đo"; tùy chọn có lưu hay không; mở lại được | KT + TD |
| R16 | Ảnh xử lý trên thiết bị | MediaPipe chạy WebAssembly trong trình duyệt; không có lệnh gửi ảnh đi | KT (quét mã) |
| R17 | Chỉ lưu con số | `localStorage` chỉ chứa số đo, tỉ lệ, mã Monk, lựa chọn; bộ kiểm tra từ chối chuỗi dài/data URL; mục 8 hiện đúng nội dung đang lưu | KT (3 ca) + TD |
| R18 | Nút xóa dữ liệu | Mục 8 "Xóa dữ liệu của tôi": xóa localStorage, ảnh trong bộ nhớ, tắt camera, đặt lại form, hỏi lại sự đồng ý | TD |
| R19 | Ghi rõ dữ liệu và trọng số là minh họa | Nhãn "DEMO · SỐ LIỆU MINH HỌA", ghi chú ở hero, công thức, bảng size, chân trang | KT |
| R20 | Không đưa ra cam kết nào về tỉ lệ hoàn/đổi hàng | Trang, mã và tài liệu không có lời hứa kiểu này; bộ kiểm thử quét 5 file để chặn | KT (quét 5 file) |
| R21 | Dễ chạy trên Windows, cài đặt tối thiểu | File tĩnh + `server.ps1` có sẵn trong Windows; bấm đúp `chay-demo.bat` | TD |
| R22 | README tiếng Việt ngắn | `README.md` | — |
| R23 | Kiểm thử tự động cho logic thuần | `tests/`, chạy bằng `chay-kiem-thu.bat` hoặc mở `/tests/` | KT |
| R24 | Nhất quán với prototype | Giữ nguyên bố cục 7 bước, catalog, bảng size, công thức và cách vẽ AR của prototype; tách logic ra `js/logic.js` để kiểm thử | — |
| R25 | Webcam soi gương trực tiếp, quần áo phủ liên tục (góp ý 13/12) | Hình lật như gương, phủ đồ mỗi khung hình; nút "Chụp để đo dáng" không tắt camera; nút toàn màn hình | TD (luồng video giả lập: phủ đồ liên tục, chụp đo xong vẫn chạy) |
| R26 | Nhận cả người, không chỉ khuôn mặt (góp ý 13/12) | Kiểm tra đầu/vai/hông/gối/chân, khung hướng dẫn và lời nhắc lùi ra; chỉ tự chụp khi đủ người, đếm 3 giây | KT (5 ca) + TD |
| R27 | Dùng ảnh quần áo thật (góp ý 13/12) | Tự lấy ảnh trong `img/sanpham/` theo mã, tự tách nền trắng, cắt khung, neo theo vai/hông; thiếu ảnh thì dùng hình vẽ | KT (4 ca) + TD (ảnh thử nghiệm). Cần ảnh thật có giấy phép |

**Kết quả kiểm thử tự động:** 72/72 trường hợp đạt (FFIT 12, ảnh 5% 7, nguồn dáng 4, ITA→Monk 8, chấm điểm 12, size 10, khung hình 5, ảnh quần áo 4, riêng tư 3, nội dung 7).
