# DTH Step 25.0B — GLB lốp cho web

## Prepare for Shop trong AI Asset Studio

Job #00647add là một job khác với #0b6100fa ở phần audit bên dưới. Trên HEAD 12df868, export gọi modelFile với trần mặc định 128 MiB. Ngân sách riêng 64 MiB cho AI Product viewer đã có từ commit 8644e5b ngày 26/10/2026. Step 25.0B bổ sung guard export 64 MiB trong thay đổi local chưa commit để giữ file trong ngân sách viewer. Đây là chỗ luồng trực tiếp dừng đối với nguồn 109,62 MiB. Admin preview giữ trần 160 MiB.

Với một job SUCCEEDED đã xác nhận là Part asset, mở AI Asset Studio và chọn **Prepare for Shop** nếu file gốc vượt 64 MiB. Worker dùng Meshopt đã khóa trong lockfile, kiểm tra lần lượt candidate lossless và phương án giảm mesh có ràng buộc sai số, normal/UV và viền. Quy trình hỗ trợ GLB tĩnh đóng gói một primitive như hai file lốp đã đo. Nếu định dạng nguồn khác hoặc candidate còn vượt ngân sách, chuẩn bị file riêng offline. [Meshoptimizer](https://meshoptimizer.org/#attribute-aware-simplification)

Ứng dụng giữ file gốc, lưu candidate riêng trong AI_ASSET_OUTPUT/.dth-ai-studio/shop-candidates và bind revision theo SHA-256 của nguồn và kết quả. **Preview Shop GLB** đọc asset riêng qua route Admin. Có thể đổi qua lại với **Preview GLB 360°** trên một renderer. **Create Shop Product** export đúng revision đã chọn đến hai đường dẫn public bất biến, rồi mở form nháp. File nhỏ giữ luồng export trực tiếp. Giá và category phải nhập/chọn cho AI draft. Form yêu cầu xác nhận đã review thông tin, fitment và visibility. Bật **Visible in shop** là thao tác riêng trong editor trước khi lưu.

Vite dev và Express bản build đều phục vụ đường dẫn export cuối cùng. Khi chuyển host, giữ file export trong artifact hoặc volume. Candidate riêng chỉ đọc qua API Admin.

Trên job #00647add, nguồn 114.943.408 bytes (109,62 MiB) cho candidate 51.421.644 bytes (49,04 MiB), giảm 55,26%. Candidate có 821.184 vertices, 1.449.994 tam giác và giữ ba texture 2048×2048. SHA-256 nguồn vẫn là 808bebfe9ee7fd3b5ec86f07b00c3a239d394ecbd2fb5a052d2d119a18aff581. Nghiệm thu dùng bản sao đúng bytes và editor nháp trong fixture, bao gồm model cũ 38,29 MiB đi trực tiếp. [Preview candidate thật](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/ai-shop-prepare/shop-candidate-card.png>)

Checkout Windows `MQuan-van/DTH-SHOP`, nhánh `feat/story-shop-ultra-pc-20261026`, HEAD `12df868762baf7a63bbee2fe5c160c5da060ea93` và working tree có sửa đổi từ trước. Toàn bộ nghiệm thu dùng file cục bộ và fixture tách biệt.

## Source và audit trước xử lý

- Job Studio `0b6100fa-d2cb-4a1b-b002-362ec1810427` thuộc task Meshy `01a1dfbd-cea6-74e1-a297-905c43dc06b8`. State ghi `SUCCEEDED` và 30 credits. GLB nguồn có **134.582.844 bytes**, SHA-256 `6c2347b1704a18ff279c45025a71f75797656dddcbb4d77b7d0649baddc750e9`. [GLB nguồn](E:/DTH-AI-Assets/generated/0b6100fa-d2cb-4a1b-b002-362ec1810427.glb).
- Nghiệm thu Admin trước bước này đã dùng đúng byte nguồn qua endpoint thật với phiên fixture trên Edge SwiftShader, đạt render, orbit, zoom và đóng/mở. Download và Admin preview mỗi luồng có trần 160 MiB. Publish NVX giới hạn 128 MiB. Shop AI dùng tối đa 64 MiB, 2 triệu vertices, 1,5 triệu tam giác và 256 MiB dữ liệu buffer giải mã. Product Detail và Studio dùng chung `useProfiledModel` cho đường dẫn `/models/ai-products/`. Admin dùng `aiPreviewLoader.mjs` với trần riêng.
- Hình tổng thể và cận cảnh cho thấy **một cặp lốp không kèm mâm**, với hai dải gai cạnh nhau. Kiểm tra thành phần liên thông sau khi gộp các tọa độ POSITION trùng nhau để đếm cho thấy đúng hai cụm tách nhau theo trục Z trong cả nguồn và v2. GLB 2.0 gồm chunk JSON 2.296 bytes và BIN 134.580.520 bytes, một scene, node ma trận đồng nhất, mesh, primitive và material PBR. Có POSITION, NORMAL, UV0 dạng float. Không thấy anchor hay metadata node cần chuyển. AABB nguồn xấp xỉ `[-0.951984,-0.952019,-0.566264]` → `[0.951039,0.951643,0.567064]` trong source units.
- Ba JPEG nhúng 2048×2048 chứa base color, metallic/roughness và normal map, tổng **7.466.266 bytes**. Phần hình học là khoảng **94,45%** BIN. Material gốc OPAQUE, double-sided, assignment và normal map đều được giữ. Không có số đo cơ khí hay bằng chứng lắp được lên NVX. [Audit JSON](E:/Greenwich/Final-Project_GRE/DTH-SHOP/DTH-3D-Commerce/assets/web-candidates/step25-0b/0b6100fa-source-audit.json).

## Hai bản thử riêng

| Bản | Bytes / MiB | Vertices / tam giác | Texture và codec | Ngân sách viewer khách hàng |
| --- | --- | --- | --- | --- |
| Nguồn | 134.582.844 / 128,35 | 2.307.822 / 4.438.662 | JPEG 2K × 3, GLB thường | **BLOCKED** · dung lượng và geometry |
| v1 | 96.347.388 / 91,88 | 2.307.822 / 4.438.662 | Cùng JPEG, `EXT_meshopt_compression` | **BLOCKED** · vượt 64 MiB và geometry |
| v2 | 50.387.588 / 48,05 | 797.470 / 1.449.998 | Cùng JPEG, GLB thường | **PASS** · Shop AI preflight |

v1 dùng Meshopt giữ nguyên topology và xác minh round-trip byte. v2 giảm topology với Meshopt 1.1.1 đã khóa trong dependency graph, mục tiêu 1.450.000 tam giác, `LockBorder`, trọng số UV và normal, sai số tương đối tối đa 0,0005. v2 không cần decoder nén. Byte texture, transform, hierarchy và material được giữ. Sai số metric simplifier quy đổi khoảng **0,000795 source units**. Sai khác thành phần AABB lớn nhất khoảng **0,000219 source units**. Đo độc lập 4.096 trọng tâm tam giác mỗi chiều với BVH cho khoảng cách bề mặt gần nhất tối đa quan sát **0,000655** từ nguồn sang v2 và **0,000573** theo chiều ngược lại. Đây là các mẫu trong source units. [Meshoptimizer](https://meshoptimizer.org/#attribute-aware-simplification).

[Candidate v2 để duyệt](E:/Greenwich/Final-Project_GRE/DTH-SHOP/DTH-3D-Commerce/assets/web-candidates/step25-0b/0b6100fa-web-v2.glb) · [Candidate v1 đối chứng](E:/Greenwich/Final-Project_GRE/DTH-SHOP/DTH-3D-Commerce/assets/web-candidates/step25-0b/0b6100fa-web-v1.glb) · [Manifest và hash](E:/Greenwich/Final-Project_GRE/DTH-SHOP/DTH-3D-Commerce/assets/web-candidates/step25-0b/0b6100fa-manifest.json)

Thư mục candidate nằm ngoài `frontend/public`. `git check-attr` xác nhận file GLB dùng filter/diff/merge LFS, Git LFS 3.7.1. Candidate vẫn có trạng thái `needs-review`.

## Hướng phát hành sau khi duyệt

AI Asset Studio yêu cầu xác nhận loại asset. **Part** đi qua luồng Shop và **Vehicle** đi qua luồng xe nền NVX. Job cũ hiện **Unclassified** cho tới khi có xác nhận. Bản đồ NVX đã publish vẫn đọc được. Khôi phục phiên bản NVX lịch sử là thao tác riêng, giới hạn ở version đã ghi nhận.

Job nguồn đang vượt ngân sách export Shop. Khi v2 được duyệt, đưa chính bytes từ manifest vào một đường dẫn public bất biến dưới `/models/ai-products/` và dùng **Admin → Products** để tạo draft ẩn hoặc cập nhật draft phù hợp, category **Tires**. Trường **3D model URL** của form hiện có nhận đường dẫn versioned. Dùng SKU, giá, ảnh, bản quyền và fitment đã xác minh trước khi bật **Visible in shop**. Khi rollback, trỏ draft/SKU về URL phiên bản trước đã xác minh.

Không tìm thấy binding đã duyệt cho job lốp này. Nếu dùng làm lốp thay thế trong Build sau này, cần binding riêng gắn với SKU, URL, SHA-256 của candidate, asset xe thực tế và node stock đã cô lập. Workspace Calibration hiện dành cho `yamaha-nvx-v2__ohlins__suspension-rear`. Appearance/hotspot/assembly profile cũ không đi theo hash mới. Hai candidate ở đây không thay xe nền NVX và không cung cấp tọa độ lắp.

## Kết quả nghiệm thu

| Phạm vi | Kết quả |
| --- | --- |
| Source, v1, v2 và GLB cũ 38,29 MiB trong AI Asset Studio | **PASS** · Edge render cả bốn GLB qua route Admin thật trong fixture Express. Byte, SHA, orbit, zoom, đóng/mở đều kiểm tra. Lỗi HTTP 503 phục hồi qua Retry bằng bàn phím. |
| v2 trong Product Detail và Studio | **PASS** · App route thật với catalog và phiên cô lập. Studio render một canvas và link mở đúng Product. Product phục hồi sau 503, chuyển sang SKU khác trong lúc candidate đang tải và loại kết quả cũ. |
| v1 và decoder | **PASS** · Admin thực sự giải mã v1. Cả hai viewer sản phẩm dùng Meshopt decoder của Three.js r184, module có trong build. v1 vẫn **BLOCKED** ở Product Detail và Studio do ngân sách của chúng. v2 chỉ dùng GLB chuẩn. |
| So sánh hình ảnh source/v2 | **PASS** · Camera/ánh sáng/Admin canvas và thao tác zoom như nhau, viewport 1440×1000, reduced motion. Vỏ lốp, mép lỗ tâm, thành lốp và rãnh chính trùng ở hai góc đã xem. Khoảng 0,7% pixel đổi vượt tổng chênh RGB 35 ở góc tổng thể và cận cảnh. |
| Giới hạn, profile và quyền publish | **PASS** · Kiểm thử offline và fixture Admin bao phủ cấu trúc lỗi/LFS, chặn ghi đè, sai hash, chốt tài nguyên, phân loại và rollback. |
| Candidate v2 trên Build/Calibration | **BLOCKED** · Chưa có binding cho lốp trong Build và chưa có calibration đã duyệt cho đúng bytes. |
| Atlas, phiên Admin thật, FPS/GPU máy thật, fitment vật lý | **NOT RUN** · Browser dùng Edge với SwiftShader trên máy kiểm thử, API sản phẩm fixture. |

Trong một lượt browser, từ mở đến ảnh canvas đầu mất khoảng **5,85 s** cho nguồn, **2,03 s** cho v1 và **1,09 s** cho v2. Lần mở đầu của mỗi GLB tải từ loopback cùng phiên Edge, DPR mặc định 1. Số đo gộp thao tác, tải, preflight, parse và chụp canvas. Cache của ứng dụng và decoder được khởi động theo thứ tự runner. [Kết quả trình duyệt](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step25-0b-web-ready/admin-preview-e2e.json>).

[Nguồn cận cảnh](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step25-0b-web-ready/large-128-35-mib-zoomed.png>) · [v2 cận cảnh](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step25-0b-web-ready/tire-web-candidate-zoomed.png>) · [v2 trong Product Detail](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step25-0b-web-ready/tire-web-product.png>) · [v2 trong Studio](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step25-0b-web-ready/tire-web-studio.png>).

## Lệnh chạy và file thay đổi

- Chuẩn bị offline bằng `tools/prepare-web-glb250b.mjs`. Script bảo vệ đường dẫn nguồn kể cả khi Windows trả về đường dẫn alias khác, ghi audit trước khi chuyển đổi và ghi mỗi file bằng chế độ tạo độc quyền. [Tool](E:/Greenwich/Final-Project_GRE/DTH-SHOP/DTH-3D-Commerce/tools/prepare-web-glb250b.mjs).
- Chốt server trong `aiAssets.logic.mjs`, `aiAssets.service.mjs`, `aiAssets.routes.mjs` và `aiProducts.export.mjs`. Điều khiển Admin trong `AIAssetStudio.jsx` và `ai-asset-studio.css`.
- Test trong `web-glb250b.test.mjs`, `ai-assets-publication.test.mjs`, `ai-assets-20.test.mjs`, `ai-assets-download.test.mjs` và hai runner `tests/browser/ai-asset-*.mjs`. Suite tập trung **156/156**. Runner Premium **1.702/1.702** và production build đạt. Hai bộ có test trùng.
- Nghiệm thu không ghi dữ liệu ngoài fixture. Hash GLB nguồn và state job xác nhận trùng trước/sau.

```powershell
node tools/verify-premium24.mjs
node --test --test-timeout=10000 tests/ai-assets-20.test.mjs tests/ai-assets-download.test.mjs tests/ai-assets-publication.test.mjs tests/ai-asset-preview.test.mjs tests/web-glb250b.test.mjs tests/product-profile.test.mjs tests/assembly-contract234b.test.mjs tests/assembly-lifecycle234b.test.mjs tests/mount-calibration242.test.mjs

$env:DTH_AI_PREVIEW_ORIGINALS = 'E:/DTH-AI-Assets/generated'
$env:DTH_WEB_CANDIDATE = (Resolve-Path 'assets/web-candidates/step25-0b/0b6100fa-web-v2.glb').Path
$env:DTH_WEB_LOSSLESS_CONTROL = (Resolve-Path 'assets/web-candidates/step25-0b/0b6100fa-web-v1.glb').Path
node tests/browser/ai-asset-preview.mjs
```

Runner dùng Playwright. Có thể khai báo `DTH_PLAYWRIGHT_MODULE`, `DTH_CHROMIUM_EXECUTABLE` và `DTH_AI_PREVIEW_SCREENSHOTS` khi dùng browser và thư mục ảnh có sẵn.
