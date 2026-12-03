# Trải nghiệm 360

Website tĩnh giới thiệu địa danh, văn hóa và tư liệu Việt Nam. Không cần bước build; chạy website qua máy chủ HTTP để tải được JSON và JavaScript.

## Giao diện

Các trang dùng font Be Vietnam Pro, bảng màu đỏ/đỏ rượu vang, nền hồng rất nhạt và chung quy tắc cho điều hướng, tiêu đề, thẻ nội dung, nút và footer. Giao diện dùng Tailwind CSS qua CDN; `style.css` chỉ giữ cuộn mượt. Phần header/footer được lặp trong từng trang, còn `assets/js/header.js` xử lý menu di động và đánh dấu trang hiện tại.

## Cấu trúc dự án

```text
.
├── index.html                     # Trang giới thiệu
├── style.css
├── assets/
│   ├── images/
│   ├── js/
│   │   ├── header.js              # Menu, điều hướng dùng chung
│   │   └── province-detail.js     # Render trang chi tiết tỉnh/thành
│   ├── sounds/
│   │   ├── tinh/                  # Âm thanh tỉnh/thành
│   │   ├── danang/                # Âm thanh xã/phường Đà Nẵng
│   │   └── dantoc/                # Âm thanh dân tộc
│   └── videos/
├── vietnam/
│   ├── index.html                 # Bản đồ 34 tỉnh/thành
│   ├── tinhthanh.html             # Trang chi tiết tỉnh/thành
│   ├── bando.svg                  # Bản đồ SVG, path id VN01..VN34
│   ├── provinces-data.js          # Tên, mô tả, href, zoom cho bản đồ
│   ├── vietnammap.js              # Zoom, kéo, tìm kiếm, panel thông tin
│   └── tinh-thanh.json            # Nội dung 34 tỉnh/thành
├── danang/
│   ├── index.html                 # Bản đồ 94 xã/phường Đà Nẵng
│   ├── xa.svg                     # Bản đồ SVG, path id 1..94
│   ├── da-nang-data.js            # Nội dung 94 xã/phường
│   └── danangmap.js               # Zoom, kéo, tìm kiếm, panel thông tin
├── dantoc/
│   ├── index.html                 # Danh sách 54 dân tộc
│   ├── dan-toc-data.js            # Nội dung 54 dân tộc
│   └── dantoc.js                  # Tìm kiếm, modal chi tiết, âm thanh
└── tulieu/
    ├── index.html                 # Trang tư liệu
    ├── videos.js                  # Danh sách 4 video
    ├── game_tinh/                 # 4 game trắc nghiệm về tỉnh/thành
    └── game_da_nang/              # 4 game trắc nghiệm về Đà Nẵng
```

## Chạy tại máy

Từ thư mục gốc dự án, chạy:

```bash
python -m http.server 8000
```

Mở `http://localhost:8000`. Các trang dùng đường dẫn tuyệt đối bắt đầu bằng `/` và trang chi tiết tỉnh/thành dùng `fetch()` để đọc JSON, nên phải chạy qua HTTP server tại gốc domain; mở trực tiếp bằng `file://` sẽ hỏng CSS, JavaScript và dữ liệu.

Trang chi tiết tỉnh/thành có dạng `vietnam/tinhthanh.html?province=angiang`. Bản đồ Việt Nam không cần tham số; bản đồ Đà Nẵng nhận thêm `?xa=<id>` (số từ 1 đến 94) để mở sẵn thông tin phường/xã tương ứng.

## Dữ liệu

- **Tỉnh/thành:** `vietnam/tinh-thanh.json` chứa 34 bản ghi theo slug, gồm giới thiệu, dữ kiện, địa lý, dân tộc, văn hóa, kinh tế, ảnh, bản đồ và âm thanh (nếu có). `vietnam/provinces-data.js` chứa tên, mô tả, liên kết và thông số zoom của từng path trên bản đồ.
- **Đà Nẵng:** `danang/da-nang-data.js` chứa 94 bản ghi theo khóa số `1..94`; mỗi khóa phải khớp với `id` của một path trong `danang/xa.svg`.
- **Dân tộc:** `dantoc/dan-toc-data.js` chứa 54 bản ghi; ảnh và âm thanh là tùy chọn.
- **Tư liệu:** `tulieu/videos.js` chứa 4 video. Mỗi game trong `tulieu/game_tinh/` và `tulieu/game_da_nang/` là một tệp HTML độc lập, có mảng `quizData` 5 câu hỏi.

## Thêm hoặc sửa nội dung

- **Tỉnh/thành:** thêm bản ghi vào `tinh-thanh.json`, thêm mục tương ứng trong `provinces-data.js` và bảo đảm `bando.svg` có path với `id` trùng khóa `VNxx`.
- **Xã/phường Đà Nẵng:** thêm bản ghi vào `da-nang-data.js` và path có `id` tương ứng trong `xa.svg`; thiếu một trong hai thì địa phương không chọn được trên bản đồ.
- **Dân tộc:** thêm phần tử vào mảng `ethnicGroups` trong `dan-toc-data.js`.
- **Video và game:** thêm mục vào `videos.js` hoặc tạo tệp HTML mới trong thư mục game rồi bổ sung liên kết tại `tulieu/index.html`.

Âm thanh đặt trong `assets/sounds/`, ảnh dùng chung trong `assets/images/`. Các bản ghi có thể dùng ảnh từ URL bên ngoài.

## Kiểm thử

Dự án hiện chưa có bộ kiểm thử tự động. Khi sửa, kiểm tra thủ công các luồng chính: chọn tỉnh trên bản đồ Việt Nam, mở trang chi tiết tỉnh, chọn xã/phường Đà Nẵng, tìm kiếm dân tộc, mở một game và một video.
