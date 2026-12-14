# Đặt cọc trước — khách tự đến shop lắp đặt

Ngày triển khai: 08/12/2026. Phạm vi nghiệm thu: desktop/laptop, ứng dụng React/Vite chính và API Express hiện có. Đây là phần mở rộng chức năng; không có booking, calendar, chọn ngày giờ, giữ khung giờ hoặc trạng thái vắng hẹn.

## Chính sách đã được chủ dự án xác nhận

| Mục | Giá trị |
| --- | --- |
| Shop | DTH WORK SHOP |
| Địa chỉ | 1159 Phạm Văn Bạch, Gò Vấp |
| Giờ hoạt động | 8h30–19h30 |
| Cọc | 50% tổng tiền hàng, làm tròn lên đến VND nguyên |
| Công lắp | Báo tại shop, chỉ tính sau khi khách chấp thuận |

Cấu hình công khai ở `backend/commerce/order-payments/dth-shop.config.mjs`. Những giá trị này do chủ dự án cung cấp; chúng không phải địa chỉ hoặc chính sách giả. Adapter thanh toán hiện tại vẫn là **DTH TEST**, không phải chuyển tiền ngân hàng thật. Mức công lắp 200.000 VND trong kiểm thử chỉ là số tiền của kịch bản thử, không phải bảng giá mặc định.

Ở checkout, báo giá đầu tiên chỉ gồm tiền hàng và các khoản đã công khai. `labor:0, laborFinalized:false` có nghĩa **chưa đánh giá công lắp**, không có nghĩa miễn phí. Staff phải tiếp nhận xe, lập báo giá công lắp và khách chấp thuận trước khi bắt đầu công việc. Không tự thêm phí, giảm giá hoặc cam kết giữ hàng/lắp ngay.

## Dữ liệu và các mốc độc lập

- Đơn được tạo trước yêu cầu thanh toán. Backend chốt snapshot SKU, xe, số lượng, giá, báo giá và tham chiếu cấu hình. Khóa idempotency gắn với chủ tài khoản và nội dung đã chấp thuận; retry cùng thao tác trả đúng đơn cũ.
- `commerce.schemaVersion:2` lưu báo giá gốc, các đề xuất và quyết định, cọc, ledger thanh toán/hoàn tiền, thông báo DTH system, tiến độ lắp đặt và bản Build riêng. Đơn v1/đơn demo cũ vẫn đọc được, không được tự chuyển trạng thái hoặc sửa lịch sử.
- Tiền thu ròng = khoản thu đã xác minh − khoản hoàn đã thực hiện. Còn phải thu = `max(tổng báo giá đang được chấp thuận − thu ròng, 0)`. Số nhận dư lưu riêng. Tất cả tiền là số nguyên VND; backend là nguồn tính toán.
- Nhận đủ cọc: **Đã nhận cọc — Chờ khách đến shop**, không phải đã thanh toán đủ. Biên nhận cho biết số đã thu và số còn lại so với báo giá đã chấp thuận; công lắp chưa chốt được ghi rõ.
- Lắp đặt: chờ khách đến → đã tiếp nhận → đang thực hiện → hoàn thành công việc → bàn giao. Bàn giao vật lý yêu cầu công việc hoàn thành, báo giá công lắp đã được khách chấp thuận và số còn lại bằng 0.
- Build số: chờ tiền → chờ Admin review/đang chuẩn bị → phát hành. Chỉ phát hành khi thanh toán đủ báo giá đã chấp thuận và asset hợp lệ; sản phẩm cần review còn yêu cầu hành động Admin có danh tính/thời gian thật. Đây là mốc riêng với tiến độ lắp đặt. Tiền cọc không tự phát hành Build.
- Build là snapshot chỉ đọc gắn với đơn. Sửa Garage/Saved Build hoặc catalog sau đó không sửa phiên bản đã đặt. File được đọc từ asset sẵn có và ghim SHA-256; thiếu/đổi bytes sẽ báo lỗi, không lấy model mới thay vào. Không sao chép/ghi đè GLB nguồn hoặc tạo hiệu chuẩn lắp vật lý giả.

## Chạy lại an toàn bằng dữ liệu riêng

Điều kiện Node/npm/MongoDB và frontend như [hướng dẫn desktop](DTH_DESKTOP_DEMO_GUIDE_20261208.md). Từ application root:

```powershell
node tools/run-desktop-test-api.mjs --payments
```

Tool dùng chính `makeApp()`/schema/service hiện tại với MongoDB local và database ngẫu nhiên do nó sở hữu; không đọc `backend/.env`, không truy cập Atlas. Nó dùng cổng API 5000 để khớp Vite proxy, báo lỗi nếu cổng đã bị chiếm, không kill instance khác. Tool từ chối AI Asset mutation để không gọi Meshy. Dữ liệu test tồn tại qua refresh/đăng nhập lại trong lượt demo và được dọn khi dừng tool. Không dùng nó như công cụ migrate hoặc backup production.

Terminal khác, tái sử dụng Vite API đang chạy nếu phù hợp:

```powershell
$env:VITE_STORE_MODE = 'api'
npm run dev --workspace frontend
```

Truy cập `http://127.0.0.1:5173`. Dùng hai profile trình duyệt kiểm thử riêng. Đăng ký customer và admin test qua auth thật; mật khẩu nhập tại UI, không đưa vào report. Tại terminal launcher, `grant-admin email-admin@dth.test` cấp role cho đúng tài khoản test đã đăng ký và thu hồi session cũ; đăng nhập lại. Không có API công khai cấp quyền hoặc nút khách tự xác nhận tiền đã nhận.

`--payments` tạo signing secret ngẫu nhiên chỉ trong tiến trình. Trên backend phát triển riêng, feature cần `DTH_TEST_PAYMENTS=1` cùng private `DTH_TEST_PAYMENT_SECRET` tối thiểu 32 ký tự và `NODE_ENV` khác production. Không ghi secret vào tài liệu, source, frontend hoặc clip. `DTH_TEST_COMMERCE_CONFIG` có thể thay cấu hình bằng JSON rõ ràng; giá trị explicit không hợp lệ sẽ chặn checkout thay vì tự lấy ví dụ hoặc bỏ qua cọc. Khi không đặt override, dùng cấu hình DTH đã xác nhận ở trên. Feature tắt giữ luồng đơn demo lịch sử; không tự bật thanh toán trên backend đang dùng dữ liệu thật.

### Thao tác demo

1. Customer chọn NVX V2 → Shop → sản phẩm có dữ liệu/GLB hợp lệ → giỏ → checkout. Có thể bắt đầu tại `/shop?mode=shop&vehicle=yamaha-nvx-v2` rồi dùng Catalog và tìm **Profender X-Series**, ID `profender`, 8.500.000 VND, in-stock trong catalog snapshot 06/12 của launcher. Kiểm tra tên, giá, xe và tỷ lệ cọc; không có trường ngày giờ hoặc địa chỉ giao hàng. Chấp thuận báo giá và đặt đơn. Lưu mã đơn; phiếu xác nhận chỉ xác nhận đã tiếp nhận, chưa chứng minh tiền. Nếu chọn sản phẩm preorder/cần báo giá khác, Staff phải duyệt đúng điều kiện trước khi hệ thống cho tạo yêu cầu cọc; không sửa trạng thái catalog để bỏ qua bước đó.
2. Account → Orders → đúng đơn → tạo yêu cầu **deposit**. Sao chép reference và số tiền do backend cấp. Tại terminal launcher (đóng session Admin để chứng minh không phụ thuộc Admin online):

   ```text
   test-transfer REFERENCE SO_TIEN_VND_NGUYEN
   ```

   Đây là operator của provider TEST riêng, không phải nút khách báo đã chuyển tiền. Backend kiểm tra sự kiện rồi tạo biên nhận. Refresh/relogin vẫn thấy cọc, số còn lại và địa chỉ/giờ shop. Với 8.500.000 VND tiền hàng: cọc 4.250.000, còn 4.250.000 tiền hàng; công lắp chưa tính.
3. Staff vào `/admin/orders`, chọn queue chờ khách, tra mã → tiếp nhận xe. Tạo đề xuất công lắp kèm lý do và số tiền thực nhập. Customer mở Account Orders → chấp thuận/từ chối. Đề xuất chưa chấp thuận không tăng số phải trả. Ví dụ **test** 200.000 VND được chấp thuận: tổng 8.700.000, còn 4.450.000.
4. Staff cập nhật bắt đầu → hoàn thành công việc. Customer tạo yêu cầu **balance**, dùng reference mới và đúng số tiền còn lại; operator TEST xác minh qua lệnh trên hoặc staff ghi khoản thu thủ công với quyền, bằng chứng và xác nhận rõ. Không nhấn nút báo chuyển tiền rồi coi là đã thu.
5. Mở biên nhận/bill TEST; kiểm tra tổng/thu/hoàn/còn lại. Staff review và phát hành Build nếu chính sách sản phẩm yêu cầu, rồi bàn giao xe khi đủ điều kiện. Customer mở Build của đơn; viewer dùng GLB hiện có, part xem riêng, không khẳng định fitted preview.
6. Đăng xuất/đăng nhập lại và mở Orders/Build. Tài khoản khác không đọc được đơn, giấy tờ hoặc asset riêng này. Preview/sửa Garage không thay snapshot hoặc lựa chọn mua hàng.

Để thử mất webhook, terminal có `test-transfer-no-webhook REFERENCE AMOUNT`; customer **Recheck** để đối chiếu lại kết quả provider TEST. Retry thông báo/giấy tờ không được cộng tiền lại. `stop` hoặc Ctrl+C dừng và dọn tài nguyên riêng; không dùng lệnh kill toàn bộ node.

## Các API dùng lại/mở rộng

| API | Chức năng |
| --- | --- |
| GET `/api/shop/payment-capabilities` | Feature, version và tình trạng cấu hình; không trả secret |
| POST `/api/shop/order-quote` | Báo giá backend, chính sách cọc, hash để khách chấp thuận |
| POST `/api/shop/orders` | Tạo/replay đơn; v2 yêu cầu hash và tổng đã được chấp thuận |
| POST `/api/shop/orders/:id/payment-request` | Yêu cầu deposit/balance, không nhận claim đã trả tiền |
| POST `/api/shop/orders/:id/payment-recheck` | Đối chiếu lại provider TEST |
| GET `/api/shop/orders/:id/confirmation`, `/receipt`, `/build` | Giấy tờ/Build đúng chủ và điều kiện |
| POST `/api/shop/orders/:id/quote-decision` | Khách quyết định đề xuất cụ thể |
| GET `/api/shop/admin/studio/order-workflow` | Queue/search theo nghiệp vụ |
| POST `/api/shop/admin/studio/orders/:id/installation-action`, `/quote-proposal`, `/manual-payment`, `/refund` | Thao tác staff có phân quyền, kiểm tra trạng thái, lịch sử và idempotency |
| POST `/api/shop/admin/studio/orders/:id/build-action`, `/order-approval`, `/payment-review` | Review thực, không tự suy ra Admin đã duyệt |
| GET `/models/order-builds/:orderId/:asset.glb` | Asset riêng: xác thực chủ, điều kiện Build, hash và validator trước khi trả bytes |

Ledger nhận sự kiện TEST được lưu trước ACK. Dedupe theo provider/environment/transaction, CAS cập nhật đơn và re-read ledger tránh cộng thiếu/đúp khi đồng thời. Sai reference, currency, người nhận, số tiền hoặc thời điểm được lưu cho đối soát, không tự phát hành Build. Các thông báo tự động ghi **DTH system**; lỗi gửi không rollback tiền đã ghi nhận. SSE hiện có chỉ báo thay đổi, UI đọc lại đơn từ API có quyền.

## Giới hạn có chủ đích

- Chưa có ngân hàng/gateway live. Không có SMS/email bên ngoài được cấu hình: giấy tờ và DTH system notices có trong Orders; SSE dùng khi phiên đang kết nối. Không tuyên bố đã gửi email hoặc tiền thật.
- Biên nhận/bill tải về là HTML in được của giao dịch TEST, không phải hóa đơn thuế. Không hứa gửi hàng hoặc giữ phụ tùng.
- Snapshot chỉ mô tả cấu hình hiện được hỗ trợ: một xe, part theo category, tham chiếu Saved Build nếu khớp đúng revision. Nhiều part cùng category/asset thiếu cần preparation/review rõ ràng. Không tự thay GLB khi file đã đổi. Đề xuất giá lưu lịch sử; không có editor thay SKU/asset của bản Build đã chốt.
- Một model xe và model phụ tùng được kiểm tra riêng; chưa có mapping lắp đúng asset không phải lý do để giả fitted preview. Mobile, cinematic camera, shader và nâng cấp animation ngoài mốc này.

## Bằng chứng kiểm thử

| Phần kiểm tra | Kết quả và bằng chứng |
| --- | --- |
| Backend v2 + MongoDB local thật | **13/13 PASS**: 12 tình huống và test cha, gồm toàn vòng cọc/công lắp/số còn lại, concurrent thu/hoàn, retry, ACL, request cũ, lỗi gián đoạn sau chấp thuận báo giá và refund reservation. [Raw log](../artifacts/deposit-walk-in-20261208/backend/mongo-tests.txt) |
| Tương thích v1 và đơn cũ | **8/8 v1 Mongo PASS**, **24/24 legacy PASS** sau các guard cuối. [Báo cáo backend](../artifacts/deposit-walk-in-20261208/backend/BACKEND_REPORT.md) |
| Root regression API/logic | **144/144 PASS**: domain, security, support, cart quote/order HTTP. Lượt sandbox đầu bị `EACCES` loopback; chạy lại với quyền thực thi loopback đã PASS, không sửa code để bỏ kiểm tra. |
| Checkout/snapshot/panel/document | **30/30 PASS** ở lượt cuối đã ghi log, gồm hash/đường dẫn, quote cọc, retry ACK sau đổi báo giá, documents, refresh và eligibility/provider identity. [Raw log](../artifacts/async-payment-build-20261208/targeted-tests.txt) |
| Frontend production build | **PASS**. [Raw log](../artifacts/async-payment-build-20261208/frontend-build.txt). Không suy ra FPS hoặc GLB render từ build. |
| Launcher cô lập | **8/8 PASS**, `--payments --check` thoát hoàn toàn; cleanup khi thành công/lỗi và cổng bị chiếm được kiểm tra. [Báo cáo QA](../artifacts/async-payment-build-20261208/QA_REPORT.md) |
| Browser/GLB thật | **PASS 1366×768 và 1920×1080**, mỗi lượt 28 assertions/checks. Chrome thật → Vite 5173 → API 5000 qua proxy native; MongoDB local riêng. Checkout → cọc Admin offline → đăng nhập lại → staff tiếp nhận → báo công lắp/khách chấp thuận → hoàn thành công việc → thu số còn lại → bàn giao/review/phát hành → viewer model thật. Không có page JS error, overflow ngang hoặc draw vào canvas đã detach trong các lượt này. [Acceptance JSON](../artifacts/async-payment-build-20261208/browser/acceptance.json) |

### Dữ liệu và media của hai lượt cuối

- Xe: `yamaha-nvx-v2`. Product test: `sandbox-review-shock`, bản ghi riêng sao chép dữ liệu/GLB Profender đang có, nguồn catalog `profender`; không sửa stock, giá hoặc release policy của sản phẩm gốc. Shop là thông tin DTH đã xác nhận. Account, đơn và tiền là dữ liệu kiểm thử.
- Laptop order: `DTH-20261208-CAA43AEC`; desktop order: `DTH-20261208-7DE12D48`. Các bản ghi nằm trong database riêng đã dọn khi kết thúc, không phải ID đơn còn dùng được trên backend thật.
- 8.500.000 tiền hàng → 4.250.000 cọc → đề xuất công lắp **TEST** 200.000 chưa tăng nghĩa vụ → khách chấp thuận tổng 8.700.000/còn 4.450.000 → thu đủ/còn 0. Signed webhook lặp không cộng tiền; chữ ký sai bị từ chối. Notifier lỗi được retry, không rollback tiền. Foreign owner bị 404 ở đơn, Build và cả hai GLB riêng.
- NVX V2 và part đều thực sự render; mỗi lượt chỉ có một canvas trong vùng handoff; kéo xoay part dùng renderer hiện có. Bytes của endpoint đúng SHA-256 snapshot. Kiểm tra này không chứng nhận physical fitting hoặc FPS. NVX V2 gốc nặng khoảng 123,82 MiB/4,11 triệu triangles; không tối ưu hoặc thay file trong nhiệm vụ này.
- [Clip laptop 42 giây](../artifacts/async-payment-build-20261208/browser/manual-laptop.webm), [Checkout](../artifacts/async-payment-build-20261208/browser/manual-laptop-checkout.png), [đã nhận cọc](../artifacts/async-payment-build-20261208/browser/manual-laptop-deposit-received-admin-offline.png), [đơn cuối](../artifacts/async-payment-build-20261208/browser/manual-laptop-customer-final.png), [xe của đơn](../artifacts/async-payment-build-20261208/browser/manual-wide-ordered-build-vehicle.png), [Inspect part](../artifacts/async-payment-build-20261208/browser/manual-wide-ordered-build-part.png).
- Kết thúc test: API thử cổng 5000 và MongoDB riêng đã đóng, `owned-runs` rỗng. Vite đúng workspace cổng 5173 được giữ chạy; frontend không tự fallback dữ liệu khi backend đã dừng. Muốn chạy lại đầy đủ, bật launcher `--payments` theo hướng dẫn trên.
- Các lần chạy trung gian thất bại do harness dùng session đã logout, selector cũ hoặc rewrite cross-port làm mất cookie GLB không được dùng để chứng nhận PASS. Hai lượt cuối dùng proxy thật, không rewrite response API/GLB/SSE. Màu chữ của trang handoff đã được sửa từ quan sát màn hình thật, và nội dung private ràng buộc owner/identity epoch; không giữ bytes private trong cache public.

**Kết luận trong phạm vi:** vòng đặt cọc/lắp đặt/thanh toán TEST và Build số chạy được trên desktop với API/database thật cô lập. Chưa tích hợp tiền ngân hàng/gateway live, email/SMS ngoài hệ thống, hóa đơn thuế hoặc fitted mounting chưa được xác minh. Mobile và nâng cấp hiệu ứng 3D tiếp tục chủ động hoãn.

Lệnh lặp lại backend v2 trong PowerShell: `$env:DTH_DEPOSIT_MONGO_TEST='1'; node --test tests/deposit-walk-in.mongo.test.mjs`. Runner tạo database và cổng riêng, dọn toàn bộ tài nguyên do nó sở hữu và không đọc `.env`. Các tình huống concurrency/fault injection gọi cùng service sau khi route ACL thật đã được kiểm tra, nhằm giữ nguyên rate limit; không giả thành thao tác UI. Các test snapshot dùng GLB fixture tổng hợp không chứng minh NVX fitting. Kết quả browser và GLB thật phải được đọc riêng ở hàng cuối.

## Những điểm chức năng đã bổ sung/sửa

- Luồng cũ chỉ có xác nhận đơn/demo status, không có ledger cọc được xác minh và vòng lắp đặt/thu số còn lại. Thêm workflow versioned opt-in, giữ nguyên đơn cũ và auth/CSRF/session hiện có.
- Checkout trước đây yêu cầu địa chỉ giao hàng và chỉ chấp thuận tổng tiền hàng. Nhánh walk-in dùng contact, báo giá/hash do backend cấp, công lắp pending và cọc; retry xác minh báo giá gốc kể cả sau này có báo giá công lắp mới. Không xóa giỏ trước ACK hợp lệ.
- Các lần xác minh tiền đồng thời phải đọc ledger mới trong từng lần CAS retry; duplicate provider/manual/refund không tạo tiền lần hai. ID transaction được scope theo provider/environment. Quote được chấp thuận cập nhật số tiền và trạng thái trong cùng CAS để không giữ số còn lại cũ.
- Kết nối SSE support hiện có chưa forward loại `order-change`; bổ sung forward và refresh đúng order/chủ/identity epoch, coalesce khi đang mutation. Không thêm kết nối EventSource hoặc polling loop thứ hai.
- Build đã phát hành giữ lịch sử, nhưng truy cập mới bị tạm dừng khi accepted quote/tiền thu ròng không còn đủ, đang đề xuất báo giá, có refund reserved hoặc cần reconciliation. Không thể thu hồi file đã được người dùng tải trước đó.
- Tách trang mở Build của đơn khỏi catalog đang tải/lỗi; chỉ đọc snapshot đã phát hành và asset riêng có quyền. Không để lỗi catalog hiện tại làm mất quyền xem đơn hoặc cấu hình cũ hợp lệ.

### File triển khai chính

- Backend: `backend/commerce/order-payments/{service,deposit,models,routes,dth-shop.config}.mjs`, `backend/commerce/order-build-snapshot.mjs`, tích hợp tại `backend/commerce/{app,models}.mjs` và `backend/commerce/admin/routes.mjs`.
- Contract dùng chung: `shared/{checkout,order-commerce,deposit-commerce}.mjs`.
- Checkout: `frontend/src/shop/checkout/{CheckoutPage.jsx,checkoutIntent.mjs,checkoutDraft.mjs,orderQuote.mjs}` và transport `frontend/src/shop/api.js`.
- Account/Admin/giấy tờ: `frontend/src/shop/orders/`, `frontend/src/shop/account/{AccountPage.jsx,AccountPage.module.css,orderPayment.mjs}`, `frontend/src/shop/admin/{Orders.jsx,orders.css}`, `frontend/src/shop/support/SupportProvider.jsx`, `frontend/src/shop/StoreApp.jsx`.
- Build: `frontend/src/experience/commerce23/{OrderBuildHandoff.jsx,order-build-handoff.css}`, `frontend/src/shop/discovery174/DiscoveryPage.jsx`, `frontend/src/shop/product/3d/useProfiledModel.js`, proxy asset riêng trong `frontend/vite.config.mjs`.
- Kiểm thử: `tests/{deposit-walk-in.mongo,async-order-payments.mongo,order-build-snapshot,order-workflow-ui}.test.mjs`, `tests/browser/async-payment-build-20261208.mjs`, `artifacts/async-payment-build-20261208/qa-harness.mjs`; launcher cô lập `tools/run-desktop-test-api.mjs`.

Không có dependency được thêm/nâng cấp, không sửa GLB/credential/Atlas/recovery state, không commit/push/deploy.
