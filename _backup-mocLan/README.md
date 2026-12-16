# Demo hệ thống gợi ý trang phục theo sở thích, dáng người và size

Bản demo đồ án: công cụ "Tư vấn dáng & size" trên website D2C riêng của một thương hiệu thời trang (tên minh họa **MỘC·LAN**).
Mọi sản phẩm, giá, bảng size, ngưỡng và trọng số đều là **số liệu minh họa**.

## Cách chạy (Windows, không cần cài gì)

1. Bấm đúp **`chay-demo.bat`**. Trình duyệt mở `http://localhost:8000/`.
2. Giữ cửa sổ đen đang mở trong lúc trình bày; đóng nó là tắt demo.
3. Nên dùng **Chrome** (hoặc Edge). Webcam chỉ chạy khi mở qua `http://localhost`, không chạy khi bấm đúp `index.html`.

Lần đầu dùng ảnh/camera, trang tải MediaPipe (~10 MB) từ Internet. Muốn chạy **không cần mạng**, bấm đúp `tai-mediapipe-offline.bat` một lần khi còn mạng; file được lưu vào thư mục `mp\`.

Cách khác nếu máy có Python: `python -m http.server 8000` trong thư mục này rồi mở `http://localhost:8000/`.

## Luồng demo

1. **Đồng ý xử lý dữ liệu**: chọn dùng cả ảnh/camera hoặc chỉ số đo.
2. **Quiz**: màu, phong cách, vùng muốn che/khoe, tông ấm/lạnh.
3. **Ảnh/webcam**: MediaPipe Pose lấy 33 điểm mốc, đo tỉ lệ vai/eo/hông (ngưỡng 5%). Không có ảnh thì bấm "Dùng tỉ lệ ảnh mẫu".
4. **Số đo** chiều cao, ngực/eo/mông (cm) → phân loại dáng theo **FFIT**; tự chọn dáng để ghi đè được.
5. **Tông da**: ITA → thang Monk 10 tông; bấm ô Monk để chọn lại.
6. **Gợi ý**: Điểm = 0,5×Sở thích + 0,3×Hợp dáng + 0,2×Size, có lý do; kéo thanh trượt để đổi trọng số.
7. **Size**: size khuyên dùng và độ chắc chắn.
8. **Thử đồ AR 2D** (giai đoạn 2): trên ảnh, ma-nơ-canh, hoặc webcam trực tiếp.
9. **Dữ liệu của bạn**: xem đúng những con số đang lưu, bấm "Xóa dữ liệu của tôi".

## Soi gương bằng webcam

Bấm "Soi gương trực tiếp (webcam)": hình hiện như soi gương, quần áo đang chọn phủ liên tục theo chuyển động. Khung trắng nét đứt và dòng nhắc ở trên cho biết cần lùi ra hay bước vào; dòng dưới cùng đánh dấu đã thấy Đầu, Vai, Hông, Gối, Chân chưa. Đặt máy ngang hông và lùi ra 2–2,5 m. Bấm "Chụp để đo dáng" thì khi đã thấy đủ người, demo đếm 3 giây rồi tự chụp một khung để đo tỉ lệ và tông da; camera vẫn tiếp tục chạy. Nút "Toàn màn hình" để chiếu lên máy chiếu.

## Ảnh quần áo thật

Bỏ ảnh sản phẩm vào thư mục `img\sanpham\`, đặt tên theo mã sản phẩm: `1.png`, `2.jpg`, … `14.webp` (mã xem trong `js/logic.js`, ví dụ 1 = Áo blouse lụa cổ V, 11 = Quần suông). Nên dùng ảnh chụp phẳng, chính diện. PNG nền trong suốt là tốt nhất; ảnh nền trắng hoặc một màu thì demo tự tách nền. Sản phẩm chưa có ảnh thì dùng hình vẽ. Nếu ảnh đặt lệch vai, thêm `img\sanpham\anchors.json`, ví dụ `{"1": {"sy": 0.06, "sw": 0.5}}` (sy = độ cao đường vai, sw = bề rộng vai so với ảnh; quần dùng `wy`, `ww`, `ay`). Ghi rõ nguồn và giấy phép ảnh trong `img\sanpham\NGUON-ANH.md`.

## Quyền riêng tư

Ảnh và hình camera được xử lý ngay trong trình duyệt, không gửi đi đâu và không được lưu. Trình duyệt chỉ lưu con số (số đo, tỉ lệ, mã tông da, lựa chọn quiz), và chỉ khi bạn cho phép.

## Kiểm thử

Bấm đúp **`chay-kiem-thu.bat`** (dùng Chrome/Edge chạy ngầm), hoặc mở `http://localhost:8000/tests/` khi demo đang chạy để xem bảng kết quả. Bộ kiểm thử gồm 72 trường hợp: FFIT, ngưỡng 5% từ ảnh, ITA→Monk, công thức điểm, size, nhận đủ người trong khung webcam, đặt ảnh quần áo, và quy tắc chỉ lưu số.

Trước buổi trình bày, mở `http://localhost:8000/tests/webcam.html` trên máy sẽ dùng để chắc chắn webcam và MediaPipe chạy được (trang tự bật camera 1–2 giây rồi tắt).

## Cấu trúc

```
index.html            Trang demo
css/style.css         Giao diện
js/logic.js           Logic thuần: FFIT, ITA→Monk, chấm điểm, size, lưu trữ
js/app.js             Giao diện, MediaPipe, AR 2D, đồng ý & xóa dữ liệu
tests/                Kiểm thử tự động
server.ps1            Máy chủ tĩnh localhost (PowerShell có sẵn)
YEU-CAU.md            Danh sách yêu cầu và đối chiếu
```

## Nguồn phương pháp

FFIT (Simmons, Istook & Devarajan; ngưỡng cm theo Lee et al., 2007), ITA (Chardon, 1991), thang Monk Skin Tone (Google, 2022), MediaPipe Pose Landmarker (Google). FFIT xây dựng trên phụ nữ Mỹ nên cần kiểm tra lại với người Việt; ánh sáng và camera làm lệch màu da.
