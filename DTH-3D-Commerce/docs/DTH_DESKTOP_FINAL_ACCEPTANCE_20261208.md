# Bản chức năng desktop — nghiệm thu xuyên suốt

Ngày: 08/12/2026. Chỉ desktop/laptop; sandbox/TEST, khách cọc rồi tự đến shop. Không có booking. Báo cáo này bổ sung bằng chứng nối Saved Build → đơn và kiểm tra Account/Messages; không coi build frontend là bằng chứng GLB hoặc nghiệp vụ.

## Đối chiếu trạng thái

| Hành trình | Trạng thái | Bằng chứng và phạm vi |
| --- | --- | --- |
| Đăng nhập, phiên và quyền | Đạt | Browser mới đăng nhập khách/Admin, logout/login, refresh; foreign order/build/GLB/Message bị từ chối. |
| Garage: lưu/default/preview/shopping/editor | Đạt | Lưu/default V2, preview V3, chủ động Shop V3 rồi Start Build V2; default không bị đổi ngầm. Guard/clear-default giữ kết quả Garage hiện hành. |
| Saved Build: tạo → reload → Continue → sửa cùng ID | Đạt | Browser lưu rev0, Account refresh/Continue, thay part và save cùng ID rev1; sau đặt đơn sửa tiếp rev2. |
| Saved Build → snapshot đơn, sửa Garage sau đặt đơn | Đạt | Browser xác minh `snapshot.sourceBuild` rev1 và deep equality sau edit rev2. **6/6** Mongo/HTTP PASS gồm replay, stale/foreign và V2 overpayment/refund. [Log](../artifacts/desktop-final-20261208/contracts/build-order-tests.txt). |
| Đơn → cọc → biên nhận → tự đến shop | Đạt | Cùng đơn có Saved Build; nhận cọc khi Admin offline, mở receipt, logout/login còn đúng dữ liệu; không có lịch hẹn. |
| Đề xuất/khách chấp thuận → lắp đặt → thu số còn lại → bill/bàn giao | Đạt | Browser đầy đủ trên cùng đơn; đề xuất chưa duyệt không tăng tổng, chấp thuận rồi mới thực hiện, thu đủ và bàn giao. Tái sử dụng thêm backend v2 13/13. |
| Profile: sửa và lưu thông tin cá nhân | Đạt | Browser Save503 giữ draft → retry ACK → refresh/relogin; **107/107** logic/adapter+Garage/cart, **7/7** Mongo/HTTP. |
| Account Orders/biên nhận/Build bàn giao | Đạt | Chứng từ tải từ backend; mở đúng xe V2/part của đơn, GLB render thật, hash đúng và private ACL. Không khẳng định fitted mounting. |
| Messages khách/Admin trong Account | Đạt | Khách gửi lỗi503/retry đúng một message; Admin Account tìm email/Waiting → cùng thread → trả lời/Active; khách hard reload thấy hai tin. API **40/40 + 6/6 Mongo PASS**. [Báo cáo Messages](../artifacts/desktop-final-20261208/messages/REPORT.md). |
| Lỗi API/draft/retry và duplicate | Đạt | Browser Profile/save Build/send Message503 giữ nội dung, retry; replay đơn/webhook không tạo tiền/bản ghi trùng. Negative ledger/ACL/fault injection còn phù hợp được tái sử dụng. |
| Admin: thao tác khi có GET nền | Đạt | Probe desktop giữ GET cũ, Refreshing vẫn click check-in natively → POST200/DBreceived; thả GET cũ không làm lùi ACK state. |

Không còn lỗi chặn trong các hành trình bắt buộc đã kiểm tra. Đây là nghiệm thu phạm vi desktop TEST đại diện, không phải chứng nhận gateway live, production Atlas, mọi SKU/asset hoặc FPS.

## Sửa đổi và cách xác minh

Khoảng thiếu chức năng được xác nhận từ source là **Profile chỉ đọc**, không có API lưu thông tin cá nhân. Đã bổ sung `GET/PUT /api/shop/account/profile` và form tên hiển thị/số điện thoại trong chính workspace Profile. API tự lấy chủ tài khoản từ session, allowlist đúng hai trường và revision; không nhận user ID, email, role hoặc credentials từ form. CAS/retry cùng giá trị không ghi đè sửa đổi mới hoặc tăng revision hai lần. Store chỉ merge personal fields vào đúng identity epoch; không reset Garage/cart/Build/session. Xem [contract, file và kiểm thử Profile](DTH_PROFILE_SELF_UPDATE_20261208.md).

Review còn phát hiện nguy cơ gõ khi chưa tải được baseline và bị reload mất draft. Inputs hiện disabled cho đến khi GET thành công; save lỗi giữ draft, Reload saved details hỏi xác nhận trước khi bỏ sửa đổi chưa lưu. Đây là sửa từ review source; kiểm tra browser 503/retry được ghi riêng trong kết quả mới, không suy ra từ build.

Sửa nhỏ thứ hai ở `frontend/src/shop/admin/Orders.jsx`: background GET trước đây giữ bản ghi cũ nhưng khóa toàn bộ workflow controls, tạo cửa sổ một click có thể bị chặn giữa pointerdown/up. Hiện các controls của bản ghi cùng chủ đã xác minh tiếp tục dùng được trong GET nền; initial no-order gate, lỗi tải, local mutation latch và backend state/financial/ACL guard giữ nguyên. Không khẳng định cửa sổ đó đã gây ra lần timeout trung gian chỉ từ trace thiếu timing. Probe trì hoãn GET thật sau sửa chứng minh check-in POST200 trước khi GET trả về và ACK không bị lùi.

Các luồng Saved Build và Messages không cần sửa application code sau đối chiếu hiện tại. Bổ sung kiểm thử provenance/order mới thay vì đổi chức năng đang đúng. Code Messages và các vùng callback identity/Garage cũ được so sánh theo hash; whole `useStore` có thêm profile merge nên không được mô tả là byte-identical với baseline.

Lệnh repo đã chạy trong lượt này: `npm run test:account` **57/57 PASS** (bao gồm flow adapter fixture, không phải toàn bộ auth thật); `npm run test:checkout` **7/7 PASS**. Frontend build sau sửa cuối **PASS**, [log](../artifacts/desktop-final-20261208/frontend-build.txt). Hợp đồng Saved Build/đơn **6/6 PASS**, [log](../artifacts/desktop-final-20261208/contracts/build-order-tests.txt), bao gồm nhận 8.600.000 cho tiền hàng8.500.000 → remaining0/overpayment100.000/reconciliation; refund TEST100.000 gửi lặp chỉ trừ một lần, net8.500.000/overpayment0, chưa chốt công lắp vẫn không coi là thanh toán đủ/phát hành Build. Bộ Messages **40/40 + 6/6 Mongo PASS**, sau profile merge thêm **14/14** identity/inbox logic PASS. Order/Admin UI logic **53/53 PASS**, [log](../artifacts/desktop-final-20261208/order-admin-tests.txt). Không cộng các bộ có thể trùng thành một con số coverage.

## Phần thật và phần TEST

### Bằng chứng mới và giới hạn kết luận

Lượt **1366×768 hoàn chỉnh PASS, 42 checks**; lượt **1920×1080 có mục tiêu PASS, 14 checks** kiểm tra Profile/Garage/Build/Checkout và regression Admin GET nền. Lượt wide không được mô tả là hành trình thanh toán đầy đủ thứ hai. [Báo cáo browser](../artifacts/desktop-final-20261208/QA_REPORT.md) và [acceptance JSON](../artifacts/desktop-final-20261208/browser/acceptance.json) ghi rõ scope từng lượt, fixture, actor setup và nguồn dữ liệu.

- Saved Build test: `7ac8b564-c4a5-418e-ade6-1b12772ec995`, revision0 → revision1 đã đặt → revision2 chỉnh sau đặt. Đơn đầy đủ: `DTH-20261208-8F58337C`, cấu hình trong đơn vẫn revision1/part đã chốt. Conversation test: `45bddcd7-9e08-4e84-b833-6b5baa7da8e5`, hai tin đã ACK và đọc lại sau reload.
- SKU `sandbox-auto-shock`/`sandbox-review-shock` là hai bản ghi thử riêng dùng dữ liệu và GLB Profender có sẵn, không thay stock/giá/policy của catalog thật. Hash asset đúng snapshot; xe và part render thật, part xem riêng. Một canvas và không draw vào canvas đã detach được kiểm tra; không có JS error chặn hay tràn ngang trong các lượt cuối. Không đo FPS hoặc chứng nhận mounting vật lý.
- [Recording 78 giây](../artifacts/desktop-final-20261208/browser/desktop-final-laptop.webm), [filmstrip đã kiểm tra](../artifacts/desktop-final-20261208/browser/video-review/filmstrip.png).
- Mốc Saved Build: [đã mở lại](../artifacts/desktop-final-20261208/browser/desktop-final-laptop-saved-build-restored.png), [sửa tiếp sau đặt đơn](../artifacts/desktop-final-20261208/browser/desktop-final-laptop-later-build-edit.png).
- Mốc nhận cọc: [Account Orders](../artifacts/desktop-final-20261208/browser/desktop-final-laptop-deposit-received-admin-offline.png), [biên nhận thật tải từ API TEST](../artifacts/desktop-final-20261208/browser/printable-deposit-receipt-TEST.png).
- Mốc shop: [tiếp nhận xe](../artifacts/desktop-final-20261208/browser/desktop-final-laptop-staff-check-in.png), [bàn giao/phát hành](../artifacts/desktop-final-20261208/browser/desktop-final-laptop-admin-handover-release.png), [thao tác khi GET nền chưa xong](../artifacts/desktop-final-20261208/browser/desktop-final-wide-admin-action-with-background-read.png).
- Mốc cuối: [bill TEST](../artifacts/desktop-final-20261208/browser/printable-final-receipt-TEST.png), [Build đúng phiên bản đơn](../artifacts/desktop-final-20261208/browser/desktop-final-laptop-ordered-build-vehicle.png), [Inspect part](../artifacts/desktop-final-20261208/browser/desktop-final-laptop-ordered-build-part.png).
- Messages: [Admin trong Account](../artifacts/desktop-final-20261208/browser/desktop-final-laptop-admin-messages.png), [khách đọc reply sau hard reload](../artifacts/desktop-final-20261208/browser/desktop-final-laptop-customer-reply-after-reload.png). Profile: [đã lưu và tải lại](../artifacts/desktop-final-20261208/browser/desktop-final-laptop-profile-saved.png).

Chứng từ HTML được tải bằng endpoint có quyền rồi mở bằng browser để chụp; không phải ảnh mock. Lỗi giữa các lượt chạy do harness dùng sai view/transient query hoặc chưa chờ category commit được giữ ở `intermediate`, không gán thành lỗi ứng dụng hoặc tính PASS. Có actual Sign in cho khách/Admin và actual Sign out/Sign in của khách; các đổi vai trò sau đó dùng session hợp lệ qua cookie bootstrap QA, không giả lập trạng thái đã thanh toán.

Kết thúc: API5000/MongoDB test đã đóng, thư mục owned-runs rỗng; Vite5173 được giữ chạy. Các ID test trên đã được dọn cùng database riêng, không phải đơn/build còn tồn tại trong production. Muốn tự chạy lại cần bật launcher ở phần dưới. [Manifest source](../artifacts/desktop-final-20261208/source-manifest.json) ghi các file quan trọng của bản đã kiểm tra; không chứa credentials, GLB copy hoặc dữ liệu người dùng.

Ứng dụng chính dùng route/component hiện tại, React/Vite 5173 → Express API 5000 qua proxy native, database MongoDB local riêng. Tài khoản test đăng ký/đăng nhập qua auth thật; Admin test được operator cấp quyền trong database riêng. Model NVX V2 và GLB Profender có sẵn, không generate/sửa/ghi đè asset. Catalog, đơn, build và hội thoại tạo cho kịch bản nằm trong dữ liệu thử riêng; không ghi Atlas hoặc dữ liệu của người dùng.

Tiền do **DTH TEST adapter** xác minh, không phải ngân hàng live. Mức công lắp 200.000 VND là dữ liệu kịch bản. Shop và cọc là chính sách đã xác nhận: DTH WORK SHOP, 1159 Phạm Văn Bạch, Gò Vấp, 8h30–19h30, 50% tiền hàng; công lắp chỉ cộng khi khách đồng ý. DTH system là nguồn của thông báo tự động; actions Admin lưu actor/thời gian thực của tài khoản test. Bill là chứng từ TEST in được, không phải hóa đơn thuế.

## Cách chạy lại

Đọc điều kiện/lệnh trong [hướng dẫn cọc](DTH_DEPOSIT_WALK_IN_20261208.md). Dùng profile trình duyệt riêng, không sử dụng tài khoản thật để thử gửi tin hoặc đặt đơn.

```powershell
node tools/run-desktop-test-api.mjs --payments
```

Tái sử dụng Vite API đúng workspace nếu đã chạy. Nếu chưa:

```powershell
$env:VITE_STORE_MODE = 'api'
npm run dev --workspace frontend
```

Mở `http://127.0.0.1:5173`. Hai tài khoản test có đuôi `@dth.test`; đăng ký qua UI, cấp Admin bằng `grant-admin email-admin@dth.test` trong terminal launcher rồi đăng nhập lại. Không ghi mật khẩu/secret vào tài liệu. Launcher không đọc `.env`, không dùng Atlas; dữ liệu riêng được giữ qua refresh/relogin trong phiên chạy và dọn khi dừng. Không dùng seed/reset database thật.

1. Profile → sửa tên/số điện thoại → Save → reload xác nhận. Email không được sửa tại đây.
2. Garage → lưu xe/default, preview xe khác → Start a build đúng xe muốn cấu hình. Không lấy preview để tự thay default/shopping.
3. Build V2 → thêm part có dữ liệu (ví dụ Profender từ catalog snapshot của launcher) → Save → Account/Saved builds → reload → Continue → sửa lựa chọn → Save changes. Đối chiếu cùng ID, revision mới.
4. Add Build to Bag → checkout, chấp thuận báo giá → tạo đơn. Sau đó sửa Saved Build trong Garage; đơn vẫn giữ cấu hình đã chốt.
5. Tạo yêu cầu cọc tại Orders. Operator nhập `test-transfer REFERENCE AMOUNT` bằng đúng reference/số VND backend cấp. Mở biên nhận, reload/relogin. Chưa đủ tiền thì Build chưa được phát hành.
6. Admin tra mã đơn → check-in → đề xuất công lắp/lý do → khách đồng ý → Admin cập nhật thực hiện/hoàn thành. Đề xuất chưa duyệt không tăng tiền phải trả.
7. Tạo yêu cầu phần còn lại, xác minh TEST → bill → Admin review/preparation/release nếu cần và bàn giao khi đủ điều kiện. Khách xem kết quả, mở đúng Build của đơn. Parts xem riêng nếu chưa có mapping fitted đã xác minh.
8. Khách gửi tin tại Messages → Admin dùng Account/Messages tìm email/Waiting → đọc/trả lời → Active. Reload hai phía, đối chiếu cùng hội thoại và lịch sử.

## Chủ động để sau

Mobile ngoài phạm vi. Cinematic camera, shader, parallax, nâng cấp animation và thẩm mỹ 3D nằm trong [backlog](DTH_VISUAL_3D_BACKLOG.md). Không biến thiếu hiệu ứng thành lỗi chặn bản chức năng. Không mở thêm gateway live, chức năng đặt lịch, avatar/email editor hoặc thiết kế Account mới.

## File thay đổi trong mốc này

- Profile: `shared/profile.mjs`, `shared/garage.mjs`, `backend/commerce/profile/routes.mjs`, `backend/commerce/{app,models}.mjs`, `frontend/src/shop/{api.js,useStore.jsx}`, `frontend/src/shop/account/accountA/{AccountIntegrated.jsx,ProfileEditor.jsx,profile-editor.css}`. File cũ có backup theo phạm vi dưới `artifacts/profile-update-20261208/before/`.
- Admin: một thay đổi prop disabled cho retained order workflow trong `frontend/src/shop/admin/Orders.jsx`; backup trước sửa trong `artifacts/desktop-final-20261208/messages/`.
- Kiểm thử/bằng chứng: `tests/profile-self.test.mjs`, `tests/profile-self.mongo.test.mjs`, `tests/final-build-order.mongo.test.mjs`, `tests/browser/desktop-final-20261208.mjs`, QA harness tùy chọn thư mục dữ liệu riêng, reports/logs/manifests dưới `artifacts/desktop-final-20261208/` và `artifacts/profile-update-20261208/`.
- Tài liệu: báo cáo này, `docs/DTH_PROFILE_SELF_UPDATE_20261208.md`, `frontend/PRODUCT.md` và link hướng dẫn hiện hành trong `README.md`.

Không thay GLB/published pointer, dữ liệu phục hồi AI, credentials, Atlas hoặc catalog hiện có. Không thêm/nâng dependency, không commit/push/deploy. **Điểm dừng đã đạt trong phạm vi chức năng desktop TEST đã nêu; không có blocker bắt buộc còn mở.**
