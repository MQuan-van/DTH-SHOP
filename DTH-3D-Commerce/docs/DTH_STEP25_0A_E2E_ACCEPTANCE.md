# DTH Step 25.0A — Nghiệm thu hành trình khách hàng

Kiểm thử trên checkout Windows của `MQuan-van/DTH-SHOP`, nhánh `feat/story-shop-ultra-pc-20261026`, HEAD `12df868` cùng các thay đổi chưa commit có sẵn. Phạm vi gồm Product, Build, Saved Builds, Bag, checkout mô phỏng và lịch sử đơn.

SKU đối chiếu từ catalog hiện tại bằng GET chỉ đọc là `ohlins` (ID và slug), tên **Ohlins TTX**, màu **Yellow - Black**, giá **25.000.000 ₫**, trạng thái **preorder** và tương thích NVX V2 theo catalog. `variantGroup` trống. Dữ liệu kiểm thử dùng bản ghi này trong MongoDB riêng và thay đổi giá chỉ trong lần chạy.

## Các luồng đang chạy

| Chức năng | Route, state và API | Bằng chứng và giới hạn |
| --- | --- | --- |
| Product → Build | `/products/:slug` qua `StoreApp` → `ProductDecisionPage`. Biến thể dùng ID SKU. `BuildDraftProvider244A` nằm trên các route và giữ draft theo tài khoản/xe. `/shop?mode=build` mở `BuildExperience23` và comparison. | Regression của Product/Build, browser fixture và browser commerce riêng. Draft chưa lưu nằm trong bộ nhớ trình duyệt. |
| Saved Builds | `BuildPersistence236` ↔ `/api/shop/account/builds`. My Builds nằm tại `/account?view=vehicle#my-builds`. API kiểm tra owner, đối chiếu revision và đánh giá lại catalog khi đọc. | HTTP với MongoDB riêng, Chrome với hai browser context. PC/laptop vật lý chưa kiểm tra. |
| Build → Bag | `BuildCommerceReview237` → `confirmBuildTransfer`. Bag lưu dòng theo cặp ID sản phẩm và ID xe. Transfer gửi yêu cầu quote, kiểm tra lại trước khi nhập dòng vào Bag. | Regression và browser commerce. Giá cuối cùng theo báo giá và xử lý của server. |
| Bag → Order History | `/bag` → `/checkout`, `POST /api/shop/cart/quote`, `POST /api/shop/orders` và `/api/shop/account/orders/:id`. Checkout kiểm tra phiên, CSRF, total và fingerprint rồi lưu snapshot với idempotency theo owner. | HTTP với MongoDB riêng và Chrome qua API thật. Checkout là mô phỏng. |
| 3D và assembly | Product sử dụng GLB của SKU. Build sử dụng `VehicleStage233` và scene của `createHotspotStage233`. Adapter assembly kiểm tra binding, hash, profile và stock geometry trước khi cho replacement. | Chrome với GLB thật và các lỗi tải dựng có kiểm soát. Replacement NVX V2 thực tế **BLOCKED**. |

## Môi trường và lệnh chạy

Runner integration tự khởi động `mongod` mới trên loopback và cổng tạm. Chỉ kết nối app sau khi đối chiếu bind address, cổng, đường dẫn dbpath và PID với tiến trình con. Tên database riêng theo lần chạy. API và Vite dùng cổng riêng. Inbox/output xử lý asset và Vite cache nằm trong thư mục của test. Runner dừng tiến trình do nó tạo rồi xóa đúng thư mục tạm đã xác nhận. Tests Mongo đời cũ dùng `dropDatabase` được loại khỏi lần nghiệm thu này.

```powershell
node tools/verify-premium24.mjs
node --test tests/saved-builds236.backend.test.mjs tests/cart-quote.route.test.mjs

$env:DTH_CUSTOMER_JOURNEY250A_LOCAL_TEST = '1'
node --test tests/customer-journey250a.mongo.test.mjs

$env:DTH_CUSTOMER_JOURNEY250A_BROWSER = '1'
$env:DTH_CUSTOMER_JOURNEY250A_SCREENSHOTS = '<thư mục ảnh tuyệt đối do bạn chọn>'
$env:DTH_PLAYWRIGHT_MODULE = '<đường dẫn module playwright nếu chưa có trong node_modules>'
$env:DTH_CHROMIUM_EXECUTABLE = '<đường dẫn chrome.exe nếu dùng Chrome đã cài>'
node --test tests/customer-journey250a.mongo.test.mjs
```

Trên Windows runner mặc định tìm MongoDB 8.2 trong Program Files. Có thể đặt `DTH_MONGOD_TEST_EXECUTABLE` thành đường dẫn tuyệt đối đến `mongod.exe` nếu cài ở thư mục hoặc phiên bản khác. Dùng biến môi trường trên trong shell riêng cho kiểm thử.

Các kiểm thử Chrome riêng cho auth và GLB dùng Playwright/Chrome như trên.

```powershell
node tests/browser/auth-approved.mjs --flows
node tests/browser/product-decision244a.mjs
node tests/browser/product-decision244a.mjs --check checkAssetReliability
node tests/browser/product-decision244a.mjs --check checkAvailability checkCommerce checkRapidSku
node tests/browser/premium-build-studio241.mjs
```

## Kết quả theo lớp

| Lớp | Trạng thái | Phạm vi đã đo |
| --- | --- | --- |
| A · Source regression | **PASS** | `node tools/verify-premium24.mjs` đạt 1.701/1.701 test và build production frontend. Nhóm tập trung vào auth, Support, Product, Build, quote, checkout và assembly đạt 224/224 khi chạy riêng, có suite trùng với runner Premium 24. |
| HTTP với model stub | **PASS** | 9 test riêng từ `saved-builds236.backend.test.mjs` và `cart-quote.route.test.mjs`. |
| B · Express và MongoDB riêng | **PASS** | 4 kiểm tra Node gồm parent suite và 3 nhóm HTTP thật. Tài khoản thử, owner, revision, quote, order và hai phiên SSE. |
| C · Chrome → Express → MongoDB riêng | **PASS** | 5 kiểm tra Node khi bật browser gồm các nhóm HTTP và một hành trình Chrome. Desktop 1440×900, mobile 390×844 với reduced motion và hai browser context. Runner phục vụ catalog/API thật từ môi trường test. Các lỗi mạng chủ đích và GLB bị chặn ở lane này. |
| D · Chrome với GLB thật | **PASS** | Product Ohlins TTX, Build NVX V2, lỗi GLB, WebGL và Retry. Lane dùng API fixture và GLB thật. Chrome dùng SwiftShader. |
| E · Edge/Chrome trên PC và laptop vật lý | **NOT RUN** | Hai viewport và hai browser context trên cùng máy. FPS/GPU thiết bị vật lý chưa đo. |

## Scenarios và bằng chứng

### Commerce và Saved Builds

| Scenario | Trạng thái và bằng chứng |
| --- | --- |
| Product → Build → lưu → mở lại → phiên bản mới | **PASS**, Chrome qua MongoDB. Từ Shop chọn V2 và mở TTX đúng tên, giá, màu, xe và ảnh fallback. Add to Build bằng Enter rồi chuyển trang. Bag giữ nguyên dòng Mirror NVX V1. Save revision 0, tải lại My Builds, mở đúng SKU, thay sang Vector ở revision 1 rồi lưu lại TTX ở revision 2. UI chỉ báo đã chọn. |
| Chọn trùng, thay slot, reset và remove | **PASS**, source regression, Chrome fixture Build comparison và Chrome qua MongoDB. Chọn trùng không tạo thêm dòng. Thay cùng slot có xác nhận. Reset và remove dọn lựa chọn. Kiểm tra riêng ranh giới khi chuyển xe hoặc phiên. |
| Lỗi save, mở khi đang có draft và hai phiên chỉnh cùng revision | **PASS**, Chrome qua MongoDB. Chặn một PUT để kiểm tra lỗi mạng, draft vẫn chỉnh tiếp và lưu được. Phiên desktop lưu revision 1, phiên mobile lưu từ revision 0 nhận HTTP 409 và giữ draft. Test riêng lưu bản sao, reset để tạo draft rồi đi qua My Builds. Hủy bỏ draft giữ nguyên bản đang chỉnh. Xác nhận bỏ draft mở đúng bản khác. |
| Ownership và response cũ | **PASS**, HTTP 404 khi B thử đọc, sửa hoặc xóa build của A. Chrome trì hoãn một GET 200 thật chứa build của A đến sau khi đã đăng nhập B. Response đã đến trình duyệt và My Builds của B vẫn trống. |
| Catalog thay đổi | **PASS**, HTTP qua MongoDB mô phỏng đổi giá, đổi fitment, inactive và xóa SKU chính xác. Saved Build giữ ID cũ và hiển thị trạng thái review phù hợp. Chrome fixture chọn đúng biến thể hết hàng rồi xác nhận Bag bị khóa và vẫn cho lập kế hoạch Build. Biến thể inactive biến mất. Khi xóa SKU trước đó và tải lại URL cũ, Product báo không tìm thấy, giữ nguyên Bag và không tự chuyển SKU. Unknown fitment và preorder có test riêng. |
| Transfer và quote | **PASS**, Chrome qua MongoDB. Cancel giữ nguyên Bag; click xác nhận lặp không nhân dòng. Giá TTX đổi khi transfer buộc xác nhận lại. Quote Bag từ API giữ TTX V2 và Mirror V1 đúng ID. Source tests xác nhận không ghi dở dang khi vượt giới hạn hoặc context thay đổi. |
| Checkout và Order History | **PASS**, Chrome qua MongoDB. Catalog đổi giá khi đặt đơn nhận 409 và phải review lại. Mô phỏng mất response sau HTTP 201; Retry dùng cùng idempotency key và nhận HTTP 200 cùng order ID. DB có đúng một đơn cho tài khoản thử, tổng **26.800.000 ₫** cho fixture hai dòng. Snapshot giữ giá khi giá catalog đổi lần nữa. Cấu hình vẫn ở My Builds. |
| Hết session trong checkout | **PASS**, Chrome qua MongoDB. HTTP 401 đưa đến đăng nhập ngay trên checkout. Đăng nhập lại cùng tài khoản khôi phục Bag và đích checkout. Fixture auth kiểm tra thêm lỗi mạng và lỗi phiên được xử lý riêng. |

### Auth và sử dụng bàn phím

- **PASS** · Browser fixture auth xác nhận keyboard, return destination, lỗi kết nối khác session expired và race ở logout.
- **PASS** · Chrome qua MongoDB dùng Enter để đăng nhập, mở chọn xe, xác nhận NVX, Add to Build, View Build và reset. Space chọn nút radio NVX V2. Escape đóng hộp thoại đổi sản phẩm và trả focus về Add to Build. Các bước kiểm chứng dữ liệu còn lại dùng Playwright click. Checklist dưới đây gồm một lượt keyboard-only toàn tuyến trên từng máy.
- **PASS** · Unit + HTTP với MongoDB thật xác nhận logout chỉ đóng SSE của session bị thu hồi.
- **PASS** · Chrome fixture Garage và Build comparison xác nhận keyboard focus, catalog review, failed refresh, rename/delete conflict, reset/remove và trang 390 px. Lệnh `node tests/browser/saved-builds-garage236.mjs` và `node tests/browser/build-comparison235.mjs`.

### Ảnh Chrome qua API và MongoDB

1. [Product TTX và xe NVX V2](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step250a/customer-journey/01-product-nvx-v2-desktop.png>)
2. [Build có lựa chọn](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step250a/customer-journey/02-build-selection-desktop.png>)
3. [Saved Build mở lại](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step250a/customer-journey/03-saved-build-reopened-desktop.png>)
4. [Conflict ở phiên mobile](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step250a/customer-journey/04-saved-build-conflict-mobile.png>)
5. [Bag và quote của server](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step250a/customer-journey/05-bag-server-quote-desktop.png>)
6. [Xác nhận đơn mô phỏng](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step250a/customer-journey/06-order-confirmation-mobile.png>)
7. [Snapshot trong Order History](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step250a/customer-journey/07-order-history-mobile.png>)

[Kết quả browser dạng JSON](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step250a/customer-journey/browser-journey.json>) lưu trạng thái HTTP và ID dữ liệu fixture.

### 3D

- **PASS** · Chrome dựng GLB TTX và NVX V2 thật trên desktop/mobile. Product fixture cũng kiểm tra đổi SKU nhanh, Save Data, keyboard, reduced motion và fallback khi ảnh lỗi.
- **PASS** · Product phản hồi phù hợp với GLB 404, Git LFS pointer, HTTP 200 trả HTML và lỗi máy chủ 503. Ảnh fallback giải mã được khi có ảnh. Nút commerce vẫn sử dụng được. Retry yêu cầu lại GLB một lần.
- **PASS** · Product và Build hồi phục từ mất WebGL context về một canvas. Chromium CDP đo listener mất, khôi phục và lỗi khởi tạo context gắn trực tiếp vào canvas. Cả hai route giữ số đếm 2/1/1, canvas cũ còn 0/0/0. [Kết quả Retry trong Chrome](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step25-0a-assets/retry-listeners/after-browser-checks.json>).
- **PASS** · Đổi nhanh V2 → V3 → V2 bỏ qua 503 đến muộn của V3 và giữ cùng canvas cho đến khi mô phỏng mất context. Tắt WebGL trên mobile vẫn chọn được TTX vào Build và giữ dòng Bag hiện có.
- **PASS** · Trên Product, Back/Forward đổi lại SKU đúng và rời route tháo viewer. Chrome qua MongoDB kiểm tra rời Build rồi quay lại giữ đúng draft và cấu hình đã lưu, trong lane tắt tải GLB.
- **NOT RUN** · Đo FPS trên thiết bị thật và đếm mọi loại listener toàn trang qua phiên dùng dài. Phép đo trên áp dụng cho một lần Retry ở mỗi route.

Ảnh và JSON cho các lane độc lập nằm trong [kiểm thử Product và Build 3D](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step25-0a-assets>) và [kiểm thử auth](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step25-0a-auth>).

## Lỗi tích hợp đã sửa

**P1 · Logout trên một thiết bị làm gián đoạn phiên còn hợp lệ trên thiết bị khác.** Tái hiện bằng cách mở hai SSE stream của cùng tài khoản với hai session ID, rồi đăng xuất từ session A. Kỳ vọng A bị thu hồi và B tiếp tục nhận sự kiện. Trước sửa, hub gửi `session-ended` cho cả hai vì group theo user. Client xử lý sự kiện đó như phiên đã hết hạn, có thể làm mất draft chưa lưu trên B. Sau sửa, logout gọi `disconnectSession` theo ID phiên đã thu hồi. Xóa tài khoản vẫn ngắt các stream của cả tài khoản. Regression kiểm tra nhiều stream của cùng phiên, phiên khác cùng chủ, chủ khác và luồng HTTP/SSE thật qua API.

**P1 · Đăng nhập làm mất đích My Builds.** Tái hiện khi chưa đăng nhập bằng cách mở URL My Builds trực tiếp hoặc dùng URL login với `return` trỏ đến My Builds. Kỳ vọng thấy thư viện bản đã lưu. Trước sửa, explicit return rơi vào Story do bộ lọc từ chối mọi fragment, còn direct return vào Garage vì access boundary làm rơi fragment. Sau sửa, đường quay lại giữ `#my-builds` duy nhất với `/account?view=vehicle` và giữ kiểm tra origin, role, query hiện có. Unit test kiểm tra cả hai cách mở và fragment không hợp lệ. Chrome qua API/MongoDB đã đăng nhập lại và hiển thị đúng My Builds.

**P1 · Mở My Builds làm mất draft trước khi người dùng đồng ý bỏ.** Tái hiện sau khi lưu một cấu hình, reset để tạo thay đổi chưa lưu, mở My Builds và chọn một cấu hình khác. Kỳ vọng draft cũ còn cho đến khi xác nhận. Trước sửa, GET Garage của cùng tài khoản gọi `setUser` như lúc đổi phiên. Epoch tăng khiến Build khởi tạo draft mới. `updateGarageProfile` chỉ cập nhật các trường Garage sau khi khớp epoch, người dùng và role. Regression qua Chrome kiểm tra tên draft, revision, hộp thoại xác nhận và cả hai quyết định.

Các file thuộc lần nghiệm thu này:

- `backend/commerce/app.mjs` và `backend/commerce/support/hub.mjs` xử lý ngắt SSE theo session.
- `frontend/src/experience/access181/AccessBoundary181.jsx` và `frontend/src/experience/access181/access.logic.mjs` giữ đích quay lại My Builds.
- `frontend/src/shop/useStore.jsx` và `frontend/src/shop/account/member/useGarage.js` giới hạn cập nhật Garage trong session hiện tại để giữ draft.
- `tests/support.test.mjs` bao phủ scope logout và account deletion.
- `tests/login181.test.mjs` bao phủ My Builds return và từ chối các fragment khác.
- `tests/customer-journey250a.mongo.test.mjs` quản lý môi trường kiểm thử riêng, kiểm tra API và đối chiếu kết quả browser trong MongoDB.
- `tests/browser/customer-journey250a.mjs` kiểm tra hành trình khách hàng và ghi ảnh với dữ liệu fixture riêng.
- `tests/browser/product-decision244a.mjs` thêm kiểm thử lỗi phục hồi 3D.
- `docs/DTH_STEP25_0A_E2E_ACCEPTANCE.md` là báo cáo này.

## NVX Part-Ready

**BLOCKED · Replacement thật trên NVX V2.** File gốc `/models/nvx/nvx-v2.glb` (129.837.080 bytes, SHA-256 `57040fe8e411c8f4338ddd2672d3842f0cfb01d863ba04bd02f252031e74cadc`) có một mesh cho xe. Chưa có stock geometry của phuộc sau được xác nhận có thể ẩn độc lập. GLB TTX `0262d0bd-690d-439e-8132-8b07088abadb.glb` (43.225.496 bytes, SHA-256 `79d2b2bdf8824a775e5cc8adffce313e2a687fb864fcef540c09eb084d536e98`) chứa một cặp phuộc và cần được lắp bằng một instance.

Khi `nvx-v2-part-ready-v1.glb` sẵn sàng, chọn nguồn thực tế dùng chung cho Build và Admin rồi xác minh URL/SHA-256 của xe và SKU. Ghi node index phuộc sau vào bản review cô lập stock riêng với bằng chứng reviewer kiểm tra phần thân xe vẫn hiện. Xuất lại profile calibration schema 2 với quaternion và scale đã review trong `vehicle-source-root-v1`, orientation `nvx-config-v1` và framing `normalized-stage-4-v1`. Profile phải mang danh sách node trùng với bản review đã tin cậy. Chạy attach/remove, phục hồi stock khi tháo, đổi xe nhanh và disposal trên asset thật trước khi bật gate. Xem đường tích hợp nguồn public và manifest trong [Assembly Integration](<E:/Greenwich/Final-Project_GRE/DTH-SHOP/DTH-3D-Commerce/docs/NVX_STEP23_4B0_ASSEMBLY_INTEGRATION.md>).

## Kết luận

1. **Commerce mô phỏng** đã đi từ Shop, Product, Build và My Builds đến đơn đã lưu trong MongoDB riêng qua giao diện Chrome.
2. **Saved Builds** đã xác minh qua hai browser context tách phiên, gồm conflict, owner và response cũ. Nghiệm thu trên PC và laptop vật lý còn mở.
3. **Replacement NVX V2** vẫn bị khóa cho đến khi asset Part-Ready, calibration và stock isolation được duyệt trên đúng artifact.

## Checklist PC/laptop

1. Mở từng thiết bị trên cùng môi trường test có dữ liệu riêng. Chạy lần lượt Chrome/Edge vốn dùng hàng ngày với WebGL và GPU của máy.
2. Kiểm tra NVX V2, Product TTX và ảnh fallback khi mạng chậm. Chuyển nhanh qua SKU hoặc đời xe, rời route, quay lại rồi Retry. Kiểm tra keyboard và reduced motion trước khi thao tác Bag.
3. Đăng nhập cùng một tài khoản thử trên hai thiết bị, mở cùng revision, lưu trên PC rồi thử lưu revision cũ trên laptop. Xác nhận conflict giữ draft trên laptop. Đăng xuất PC và kiểm tra laptop vẫn mở được Saved Builds.
4. Từ môi trường riêng, chuyển Build vào Bag có sẵn dòng của xe khác, kiểm tra tổng giá trước khi checkout mô phỏng và xác nhận Saved Build lẫn snapshot đơn trong lịch sử.
