# DTH Step 24.4A — Product Detail và Product-to-Build

Nhánh `feat/story-shop-ultra-pc-20261026`, HEAD `12df868` lúc bắt đầu. Working tree đã có các thay đổi từ các bước 23.5A, 23.6, 23.7 và các đợt UI trước đó. Tiếp tục trên chính checkout này.

## Route và lỗi đã tái hiện

- `/products/:slug` đi qua `StoreApp → Product → ProductDecisionPage`, lấy SKU đang công khai từ `StoreProvider`. Variant trong dự án là SKU riêng có `product.id` riêng; `variantGroup` chỉ nhóm các SKU để hiển thị. Studio, Shop có bộ lọc và Build đi tới cùng route.
- Chrome với Ohlins TTX trước sửa dựng được GLB, nhưng ở 390 × 844 tiêu đề bắt đầu khoảng y998 CSS px. Khi cho request GLB trả 503, viewer giữ nhãn “Interactive 3D / 360° view”, vùng xem chỉ hiện chữ báo lỗi và ảnh xem trước không được tải.
- Cấu hình Build, Saved Builds và chuyển Build vào Bag đã có trong source. Draft trước đây nằm trong `DiscoveryPage` và unmount khi đi sang Product. Product Detail chỉ có luồng Bag.

## Giao diện và vòng đời viewer

- Desktop dùng một khung xem rộng bên cạnh tên, giá, biến thể, xe, tình trạng bán và hai hành động. Mobile đặt tên và giá trước khung xem, thông tin và nút theo luồng cuộn tự nhiên. Mô tả và xe theo catalog hiển thị trực tiếp. Thông số dài và điều khiển 3D nâng cao giữ native disclosure.
- Viewer hiện ảnh catalog khi chờ, khi chọn Image hoặc khi tải GLB thất bại. Khi ảnh cũng lỗi, dùng placeholder có tên truy cập. Nhãn Interactive 3D xuất hiện sau khi scene báo mesh đã vẽ khung đầu. Data Saver ưu tiên ảnh, nút 3D vẫn cho phép tải chủ động. Retry xóa đúng cache của URL lỗi và đợi thao tác người dùng.
- Phiên viewer gắn với SKU, URL và cấu hình trình bày đã duyệt. Vẫn dùng một R3F Canvas, kiểm tra GLB, ngân sách GPU, `AbortController`, kiểm tra kết quả cũ sau parse và giải phóng scene thuộc lượt load đã tồn tại. Giá, text và quantity không làm tạo một phiên viewer mới.
- Frontend Design và Design System dẫn tới lưới ưu tiên sản phẩm, thang chữ giá và cùng chiều cao nút. UI/UX Pro Max và Web Interface Guidelines dẫn tới feedback có tên truy cập, hành động có lý do khi bị chặn và focus bàn phím. Hướng dẫn Emil áp dụng cho phản hồi thao tác và reduced motion bằng cơ chế hiện có. Three.js/R3F và 3DViz dẫn tới giữ một Canvas, kiểm tra khung vẽ trước khi báo sẵn sàng và phục hồi về ảnh thật. [Web Interface Guidelines](https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md)

## Product → Build và Product → Bag

- `BuildDraftProvider244A` chuyển quyền sở hữu draft hiện có ra khỏi route Shop. Product và Build dùng chung `build-configuration235` với một lựa chọn mỗi danh mục. Draft thuộc đúng tài khoản/phiên và NVX đang chọn, trong bộ nhớ của tab. Saved Build vẫn dùng revision và thao tác Save hiện có. Đổi xe qua bộ chọn của Product hoặc Build hỏi trước nếu thao tác sẽ làm mất draft đang có.
- Add to Build kiểm tra catalog, SKU, NVX, mapping demo và revision hiện tại. Khi có xung đột, dialog nêu tên SKU bị thay và chỉ chấp nhận xác nhận đúng lựa chọn đó. Các danh mục còn lại được giữ. Trạng thái “Selected for build” và liên kết “View build” dựa trên cấu hình đã cập nhật. Liên kết mở draft hiện tại và bỏ tham số yêu cầu nạp Saved Build cũ khi cần.
- Add to Bag giữ `validatePurchase`, `store.add`, giới hạn dòng và số lượng cùng chính sách quote/checkout hiện có. Receipt chỉ hiện khi store trả chấp nhận, gắn với đúng SKU, xe và phiên hiện tại. Hai hành động cập nhật hai hệ thống tương ứng.
- Trạng thái tương thích tách chưa chọn xe, có mapping demo, không có match và dữ liệu chưa xác định. Giá lỗi hoặc SKU hết hàng chặn Bag. Build giữ quy tắc chọn tham chiếu catalog của Step 23.5A; việc đặt hàng và chuyển Build sang Bag vẫn do quote hiện tại quyết định. Không suy luận đơn vị bán từ hai phuộc nhìn thấy trong GLB.
- Back to Studio dùng đích `/`. Back to parts giữ URL Shop hợp lệ với bộ lọc. Back to Build giữ đích Build và draft. SKU ẩn hoặc thiếu có thông báo và đường quay lại. Route, gate đăng nhập và trình kiểm tra URL trả về dùng cơ chế hiện có.

## Tệp thay đổi

- Product và route: `frontend/src/shop/StoreApp.jsx`, `frontend/src/shop/product/{ProductDecisionPage.jsx,ProductDecision.module.css,productDecision.logic.mjs,ProductMedia.jsx,3d/AssetProfileDetails.jsx,3d/modelValidation.mjs}`, `frontend/src/experience/spatial25/StudioSpatial25.jsx` (đánh dấu nguồn link Product).
- Build: `frontend/src/shop/useStore.jsx`, `frontend/src/shop/discovery174/{DiscoveryPage.jsx,BuildDraft244A.jsx,buildDraft244A.logic.mjs}`, `frontend/src/shop/garage/NVXPicker.jsx`, `frontend/src/experience/commerce23/BuildExperience23.jsx`.
- Kiểm thử: `tests/{product-decision,product-build-244a,product-profile,shop17}.test.mjs`, `tests/browser/product-decision244a.mjs`.

## Ảnh và nghiệm thu

| Viewport | Ohlins TTX trên Chrome |
| --- | --- |
| 1440 × 900 | [Trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/product-decision244a/before-ttx-1440.png>) · [Lượt đầu](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/product-decision244a/review-ttx-1440.png>) · [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/product-decision244a/after-ttx-1440.png>) |
| 1366 × 768 | [Trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/product-decision244a/before-ttx-1366.png>) · [Lượt đầu](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/product-decision244a/review-ttx-1366.png>) · [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/product-decision244a/after-ttx-1366.png>) |
| 390 × 844 | [Trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/product-decision244a/before-ttx-390.png>) · [Lượt đầu](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/product-decision244a/review-ttx-390.png>) · [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/product-decision244a/after-ttx-390.png>) |

Sau khi xem lượt đầu, sửa khoảng cách ở màn thấp để nút tránh widget Support, bỏ trùng trạng thái ready cho mắt nhìn, giữ thông báo cho trình đọc màn hình và thêm đường nhảy “Fit & actions” trên mobile. Lượt chụp trực tiếp tránh viền focus tự động quanh H1 khi mở trang mới, còn điều hướng trong ứng dụng vẫn đưa focus đến tiêu đề. [GLB lỗi, hiển thị ảnh](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/product-decision244a/after-ttx-1440-failed.png>) · [GLB và ảnh cùng lỗi](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/product-decision244a/after-ttx-1440-failed-no-image.png>) · [Vector trên cùng viewer](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/product-decision244a/after-vector-1440.png>) · [Số đo trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/product-decision244a/before-metrics.json>) · [Số đo sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/product-decision244a/after-metrics.json>)

- **PASS · Node và build.** `node tools/verify-premium24.mjs` đạt 1.698/1.698. Bộ trọng tâm Product, Build, Saved Builds, Cart, Checkout và Login đạt 454/454, có phần giao với bộ Premium. Production build sau chỉnh CSS cuối đạt trong 6,05 giây. `git diff --check` đạt với các tệp đã theo dõi.
- **PASS · Viewer Chrome với GLB thật.** Ohlins TTX và Vector render trên frontend thật với catalog fixture. Kiểm tra một Canvas, bàn phím, đổi số lượng, đổi SKU lúc request TTX chưa trả lời, Back/Forward, rời route, HTTP 503, fallback, lỗi ảnh đồng thời, Retry và Data Saver.
- **PASS · Luồng thương mại Chrome với API fixture.** Studio, Shop đã lọc và Build đi tới Product và quay lại. Tương thích demo kiểm tra các trạng thái chưa chọn xe, đúng xe, sai xe và dữ liệu chưa xác định. Add to Build, View build, thao tác lặp, modal hủy/thay cùng danh mục, giữ danh mục khác, Add to Bag độc lập, giữ xe của dòng Bag, hủy đổi xe và đổi xe có xác nhận đều được kiểm tra. Browse, load 3D, draft và bag trong lượt test dùng dữ liệu cô lập. [Kết quả browser](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/product-decision244a/after-browser-checks.json>)
- **PASS · Hồi quy Build Chrome.** Build Comparison chạy với GLB xe tổng hợp và API fixture. Một lượt riêng mở Saved Build V2 từ V3 bằng API fixture chỉ đọc.
- **PASS · Vòng chụp cuối.** Mobile có H1 ở y203 so với y998 trước sửa, và liên kết Fit & actions đã đưa tới đúng vùng chọn xe. Ở 1366 × 768, đáy hàng CTA là y695 khi chưa chọn xe và y678 khi khớp NVX V2. Widget Support bắt đầu ở y700. [TTX đã chọn NVX V2](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/product-decision244a/after-ttx-1366-compatible.png>)
- **NOT RUN.** Phiên Atlas thật, trình duyệt trên điện thoại vật lý, FPS trên GPU người dùng hoặc thay thế phuộc trên NVX part-ready.

Chạy lại bằng `node tests/browser/product-decision244a.mjs`, với `DTH_PRODUCT244A_SCREENSHOTS` trỏ đến thư mục ảnh và đường dẫn Playwright/Chrome đã cài nếu cần qua `DTH_PLAYWRIGHT_MODULE` / `DTH_CHROMIUM_EXECUTABLE`.


## Điều kiện 3D còn lại

Scene Build đang hiển thị xe gốc khi chưa có đủ bằng chứng thay thế. NVX V2 cần model part-ready với mesh phuộc zin tách riêng, binding theo đúng URL/SHA-256, phiên bản hệ tọa độ nguồn, profile quaternion đã review và kiểm thử gắn/gỡ trên chính asset đó. TTX trong GLB có hai phuộc và engine cần giữ đúng số thực thể đã được kiểm chứng. Catalog demo không chứng nhận fitment vật lý.
