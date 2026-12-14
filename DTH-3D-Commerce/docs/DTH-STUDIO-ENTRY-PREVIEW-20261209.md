# DTH — Studio entry preview · 09/12/2026

Trạng thái: **bản preview tương tác để duyệt**, chưa tích hợp vào trang chủ chính. Phạm vi desktop/laptop: 1366×768 và 1920×1080.

## Mở và thử

- Preview có dữ liệu chụp công khai được ghi rõ ngày: [Studio entry](http://127.0.0.1:5173/studio-entry-preview.html?catalog=snapshot).
- Dùng API catalog hiện có: [Live public catalog](http://127.0.0.1:5173/studio-entry-preview.html). Cần backend hiện có hoạt động ở cổng cấu hình 5000 và frontend ở API mode. API lỗi được hiển thị, không tự thay bằng snapshot.
- Deep link mẫu: [Profender](http://127.0.0.1:5173/studio-entry-preview.html?catalog=snapshot&product=profender). Lần mở mới đi thẳng tới sản phẩm hợp lệ; lịch sử của lần xem sau đó được giữ khi quay lại/tải lại.
- Dùng Vite của `frontend/` đang chạy, không cần một server preview riêng. Nếu chưa chạy: từ repo, `npm run dev --workspace frontend -- --host 127.0.0.1`. Không khởi chạy thêm khi cổng đã có đúng instance.

Lần mở đầu trong session có Loading hiện có, rồi lời chào. Cuộn xuống: đọc đủ câu → cảnh/model chồng lên lời chào → bố cục Suspension. Dừng giữa chừng và cuộn ngược để thử tính liên tục. Tại cuối, thử kéo model, Zoom in/out, Reset view, Previous/Next, chọn danh mục, View details/Escape và liên kết Shop. Sign in chủ động mở Welcome/Auth đã có; Back to Studio hoặc xác thực thành công trả về cùng sản phẩm/tiến độ, không chạy lại intro.

Để xem Loading lại, dùng cửa sổ/session trình duyệt mới. Không cần xóa state ứng dụng hay dữ liệu backend.

## Router, dữ liệu và ranh giới

Luồng chính hiện tại vẫn là `StoreApp` → `StudioEntry` → `HomePage` → `StudioSpatial25`, dưới `AccessBoundary181`. Preview standalone dùng cùng Vite nhưng entry riêng, không sửa canonical `/`, alias, guard hay `safeAccessReturn`. Việc chuyển trang chủ chính thành Studio công khai là bước tích hợp **sau khi duyệt**.

Nguồn mặc định là GET `/api/shop/products` công khai, backend chỉ trả sản phẩm active; adapter tái sử dụng quy tắc catalog/Suspension đang có. GET `/experience/home` chỉ đọc binding đã publish, không lấy draft Admin. Hai request chạy đồng thời; áp dụng mapping một lần để metadata SHA đến muộn không làm tải lại GLB đang xem. Metadata tùy chọn vẫn có timeout 5 giây: trong chế độ API, nó có thể trì hoãn việc hoàn tất mapping đến giới hạn đó; không bỏ quy tắc binding để giả preload nhanh.

`catalog=snapshot` là lựa chọn rõ ràng: dữ liệu chụp 06/12/2026, không phải catalog live mới nhất. Cả hai chế độ dùng đường dẫn GLB thật hiện có. Sản phẩm đầu là `ohlins` / Ohlins TTX, GLB `/models/ai-products/0262d0bd-690d-439e-8132-8b07088abadb.glb` (43.225.496 bytes). Các sản phẩm Suspension tiếp theo giữ thứ tự nguồn. Không suy ra fitment từ tên; disclosure model tham khảo và giá demo của nguồn được giữ.

Trong phiên kiểm tra, backend thường ở 5000 không được khởi động để ghi dữ liệu. Kiểm tra API/auth dùng app backend hiện tại với MongoDB test riêng, cổng OS cấp; browser forwarding chỉ áp dụng trong test. Register 201, session/me 200, guest private API 401 và customer Admin API 403 là phản hồi backend thật trong môi trường cô lập. Không phải mô phỏng xác thực thành công. Các process test được đóng sau kiểm tra. Khi API thường chưa chạy, form preview báo lỗi kết nối đúng trạng thái.

## Chuyển động

| Phần | Giá trị |
|---|---|
| Quãng native scroll | 2H: 1536px / 2160px; sticky track tổng 3H |
| Greeting reveal | p 0–0,30; dòng “Welcome to DTH.” đọc được ngay sau Loading |
| Quãng đọc | p 0,30–0,40, không timer khóa |
| Greeting thoát | p 0,40–0,80; lùi 8vh, scale 1→0,94, opacity 1→0 |
| Scene xuất hiện | p 0,40–0,69; chồng trước khi greeting hết |
| Camera | một cơ chế khoảng cách 2,4×→1×; smoothstep p 0,40–1 |
| Nội dung | category 0,78–0,88; product 0,84–0,94; controls 0,90–1 |
| Handoff | p ≥0,995; viewer nhận orbit/kéo và nút zoom |
| Follower duy nhất | time constant 120ms, chốt sai số 3px |

Không scale model/container để cộng thêm zoom. Header/nút/chữ không phóng theo camera. Wheel vẫn cuộn native; viewer không tranh wheel zoom. Khi đảo chiều sau manual orbit/zoom, camera dùng hướng vừa xem làm mốc, không giật về góc mặc định. Reduced motion giữ tiến trình đọc nhưng bỏ spatial zoom, blur/displacement và chuyển động nền.

Canvas/model bắt đầu chuẩn bị trong Loading/intro, không đợi tới ranh giới Suspension và không tải trước toàn bộ GLB. Một Canvas sản phẩm đi xuyên intro/showcase. Khi mở Auth/details hoặc ẩn tab, render được tạm dừng. Tải muộn dùng ngay progress hiện tại, fade nhẹ sẵn có 480ms; lỗi/timeout có Retry tại vùng model.

## Nguyên nhân và sửa đổi

1. **Khởi tạo GLB quá muộn:** Studio cũ chỉ mount stage khi `studioVisible` (~0,86). Preview giữ stage từ đầu, loader không đợi GLB và chỉ ưu tiên model đầu.
2. **Khoảng trống giữa lớp:** sampler cũ cho greeting hết khoảng 0,82 nhưng scene bắt đầu 0,86. Preview dùng khoảng overlap 0,40–0,80 và một progress cho chữ/nền/camera/nội dung.
3. **Quãng intro cũ dài và blank opening:** thay runway 3,2H bằng quãng 2H; dòng chào đầu rõ ngay, thay vì màn trống chờ gesture.
4. **Catalog Retry tua lại intro:** thực nghiệm 503 → cuộn tới cuối → Retry đã làm p về đầu. Chỉ seed progress lúc mount/deep link; dữ liệu đến muộn không seek về 0.
5. **Trả focus quá sớm:** focus ngay sau `setAuthOpen(false)` vẫn gặp ancestor inert. Đổi sang layout effect sau commit, trả về Sign in/My account.
6. **Reload sau cuộn ngược:** Chrome giữ snapshot history cũ nếu chỉ ghi ở pagehide. Lưu context khi follower đã dừng, không ghi mỗi frame; lựa chọn/tiến độ history ưu tiên hơn query của lần mở đầu.
7. **Điều khiển vô hình có thể nhận focus:** khóa tương tác của cả showcase trước handoff, gồm Retry nếu asset lỗi sớm; việc tải/render vẫn chạy.

Nền Hyper Blue và phản hồi chuột hiện có được tái sử dụng, không đổi sang trắng, không thêm vòng model hoặc cinematic khác.

## Kiểm tra và bằng chứng

- Logic/regression liên quan: **107/107 PASS** bằng `node --test tests/studio-entry-preview.test.mjs tests/statement-intro25.test.mjs tests/loader172.test.mjs tests/app-loader.test.mjs tests/loader-cinematic.test.mjs tests/studio-industrial-preview.test.mjs tests/welcome-auth-progress-preview.test.mjs tests/auth-depth-transition.test.mjs`.
- `npm run build --workspace frontend`: PASS. Build preview riêng: `npm run build --workspace frontend -- --config vite.studio-entry-preview.config.mjs`: PASS; cảnh báo chunk lớn ~1,46MB trước gzip còn được ghi nhận, không phải bằng chứng FPS.
- Chrome thực: **39 kiểm tra PASS** được tổng hợp từ full-run và retest đúng nhánh đã sửa; 0 lỗi JavaScript không được xử lý. Cả hai kích thước; GLB thật đã draw; cùng Canvas qua tiến/lùi, không request GLB mới ở ranh giới; tải chậm 8s, 404, GLB không hợp lệ và Retry; empty category; details/Shop ID; bàn phím; Auth và phục hồi context. Guest `/account` hiện Sign in, `/admin` hiện màn Administrator access required đúng luồng hiện có. Xem [acceptance report](../artifacts/studio-entry-preview-20261209/acceptance-report.json), bao gồm các lỗi ban đầu và retest đã khắc phục; không mô tả một lần chạy full cuối duy nhất là PASS.
- Đo native wheel: phản hồi trong lần lấy mẫu 70ms, settle khoảng **501ms tiến / 475ms lùi**, không đổi thêm sau 300ms idle. Đây là một phép đo tương tác, không phải benchmark FPS/trackpad vật lý.
- Trong lượt full-run: request GLB đầu ở ~1,04s (laptop) / 0,35s (desktop), trước Loading đóng ~3,43s / 3,42s. `maximumStageCanvases=1`; không preventDefault wheel. Các con số thuộc môi trường test cục bộ, không phải SLA mạng.
- Detector trên thư mục mới: `[]`, 0 finding. Review hình độc lập: `ship` cho preview desktop; ảnh tĩnh không chứng nhận nhịp chuyển động/FPS.

Media:

- [Recording native wheel 21,28 giây](../artifacts/studio-entry-preview-20261209/native-wheel-loading-greeting-suspension-reverse.webm): Loading → chào → đọc → overlap → đảo chiều → Suspension → cuộn ngược.
- [Contact sheet từ video thật](../artifacts/studio-entry-preview-20261209/recording-contact-sheet.png).
- 1366×768: [mở đầu](../artifacts/studio-entry-preview-20261209/1366x768-greeting-opening.png), [đọc](../artifacts/studio-entry-preview-20261209/1366x768-greeting-read.png), [Suspension](../artifacts/studio-entry-preview-20261209/1366x768-suspension.png), [details](../artifacts/studio-entry-preview-20261209/1366x768-details.png).
- 1920×1080: [mở đầu](../artifacts/studio-entry-preview-20261209/1920x1080-greeting-opening.png), [đọc](../artifacts/studio-entry-preview-20261209/1920x1080-greeting-read.png), [Suspension](../artifacts/studio-entry-preview-20261209/1920x1080-suspension.png), [details](../artifacts/studio-entry-preview-20261209/1920x1080-details.png).

Chưa chạy: cảm giác trackpad vật lý, browser-toolbar zoom, password-manager UI của hệ điều hành, benchmark FPS/phần cứng. Mobile ngoài phạm vi. Không tuyên bố catalog live trên môi trường người dùng đã sẵn sàng chỉ từ snapshot hoặc API test.

## File trong phạm vi

- Mới: `frontend/src/experience/studioEntryPreview/` — root composition, public catalog adapter, native scroll director, pure sampler, facade camera, CSS và entry StrictMode.
- Mới: `frontend/studio-entry-preview.html`, `frontend/vite.studio-entry-preview.config.mjs`, `tests/studio-entry-preview.test.mjs`, `tests/browser/studio-entry-preview-20261209.mjs`.
- Seam tùy chọn giữ default cũ: `spatial25/StatementIntro25.jsx` (text/lines/heading/scale), `loader/AppLoaderGate.jsx` (session key riêng), `welcomeAuthPreview/WelcomeAuthPreview.jsx` và `WelcomeAuthPreviewShell.jsx` (callback sau xác thực/start section), `studioIndustrialPreview/StudioIndustrialPreview.jsx` (export details/icon), `IndustrialProductStage.jsx` (entry controller mặc định null).
- Báo cáo này, artifact media/test và manifest phạm vi.

Không thêm dependency, sửa API/auth payload, dữ liệu catalog/GLB/presentation, recovery state, Atlas hoặc Publish pointer. Không commit/push/deploy. Preview chờ duyệt trước khi thay luồng trang chủ chính.
