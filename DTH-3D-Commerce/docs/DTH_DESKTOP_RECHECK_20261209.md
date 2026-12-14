# Xác minh lại bản chức năng desktop — 09/12/2026

Phạm vi giữ nguyên: desktop/laptop, thanh toán TEST, cọc rồi tự đến shop; không có lịch hẹn. Không mở thêm chức năng hoặc nâng hiệu ứng 3D. Báo cáo này đối chiếu yêu cầu lặp lại với bản đã nghiệm thu ngày 08/12, giữ nguyên chứng cứ cũ thay vì ghi thành một lượt chạy mới.

## Tình trạng hành trình

| Hành trình | Trạng thái | Bằng chứng |
| --- | --- | --- |
| Đăng nhập, Profile lưu/reload/relogin | Đạt | Browser thật và MongoDB riêng ngày 08/12; source Profile/auth liên quan khớp bản nghiệm thu. |
| Garage: xe lưu/default/preview/shopping/editor | Đạt | Bản08/12 chứng minh preview/Shop/Build riêng. Browser/backend thật09/12 bổ sung Clear default → GET/hard reload → V2 vẫn Saved, default rỗng, shopping V3 không đổi → Set as default → hard reload vẫn đúng. |
| Saved Build tạo → Account refresh → Continue → sửa cùng bản | Đạt | Cùng ID revision0→1→2; đã có browser và MongoDB thật. |
| Chốt đơn từ build, sửa Garage sau đó không đổi đơn | Đạt | `snapshot.sourceBuild` giữ revision1 sau khi Garage chuyển revision2; strict snapshot equality và replay cùng order. |
| Cọc → biên nhận → reload/relogin | Đạt | Nhận 4.250.000 trên tiền hàng8.500.000 khi Admin offline; không coi là đã trả đủ/công lắp miễn phí. |
| Shop tra mã → tiếp nhận → đề xuất được khách duyệt → lắp đặt → thu còn lại → bill/bàn giao | Đạt | Cùng đơn test, công lắp TEST200.000 chỉ cộng sau chấp thuận; còn4.450.000, thu đủ rồi bàn giao/phát hành riêng. |
| Orders/Build bàn giao, GLB chính | Đạt | Model V2 và Profender thực sự render, private bytes đúng hash; không khẳng định fitted mounting. |
| Messages khách/Admin trong Account | Đạt | Cùng thread, gửi503/retry không trùng, Search/Waiting/Active, trả lời và hard reload hai phía. |
| Rủi ro tiền/ACL/draft/API | Đạt trong các contract đã kiểm tra | Duplicate order/webhook, proposal pending, remaining/overpayment/refund, owner ACL, failed Profile/Build/Message drafts; API thật và mock/fixture được phân biệt trong báo cáo gốc. |

## Độ mới của bằng chứng

- **50/50 file chức năng quan trọng** giữ nguyên SHA-256 so với manifest đã chốt08/12. Không có file trong `frontend/src`, `backend/commerce`, `shared` có mtime mới hơn manifest. Mtime là đối chiếu bổ trợ, không thay thế hash.
- **3/3 GLB** NVX V2/V3/Profender giữ đúng bytes/SHA-256 đã kiểm tra trước. Asset không được sửa, thay thế hoặc optimize để chạy test.
- Ảnh, video78 giây, report và acceptance JSON ngày08/12 còn tồn tại. Full browser1366×768:42 checks PASS; targeted1920×1080:14 checks PASS. Đây vẫn là bằng chứng **ngày08/12**, không phải full journey chạy lại09/12.
- [Freshness JSON](../artifacts/desktop-recheck-20261209/freshness.json), [nghiệm thu chi tiết08/12](DTH_DESKTOP_FINAL_ACCEPTANCE_20261208.md), [QA08/12](../artifacts/desktop-final-20261208/QA_REPORT.md).

## Những gì chạy mới ngày 09/12

- `npm run build --workspace frontend`: **PASS**, [log](../artifacts/desktop-recheck-20261209/frontend-build.txt).
- `npm run test:account`: **57/57 PASS**, [log](../artifacts/desktop-recheck-20261209/account-tests.txt). Bao gồm flow adapter fixture, không dùng nó để chứng minh authentication/database thật.
- `npm run test:checkout`: **7/7 PASS**, [log](../artifacts/desktop-recheck-20261209/checkout-tests.txt).
- Review contract độc lập chạy **33/33 PASS** unit/mock adapter liên quan; không gán thành lượt HTTP/Mongo/browser mới và không cộng các bộ trùng thành tổng coverage.
- Browser Garage **PASS**, 7 checks ở1366×768: actual Sign in, Save/default V2, Shop V3, preview V2, native Clear default/POST200, GET+hard reload và native Set as default/restore qua reload. Dùng current React/Vite5173 → proxy native → owned API5000 và MongoDB local riêng. Không có JS error; [acceptance JSON](../artifacts/desktop-recheck-20261209/garage/acceptance.json).

### Ảnh và bản ghi

- Mới09/12: [sau Clear default và reload](../artifacts/desktop-recheck-20261209/garage/clear-default-after-reload.png), [đặt lại mặc định và reload](../artifacts/desktop-recheck-20261209/garage/restored-default-after-reload.png), [clip Garage](../artifacts/desktop-recheck-20261209/garage/garage-clear-default.webm).
- Các mốc bắt buộc đã nghiệm thu08/12: [Build đã lưu/mở lại](../artifacts/desktop-final-20261208/browser/desktop-final-laptop-saved-build-restored.png), [đơn nhận cọc](../artifacts/desktop-final-20261208/browser/desktop-final-laptop-deposit-received-admin-offline.png), [shop tiếp nhận](../artifacts/desktop-final-20261208/browser/desktop-final-laptop-staff-check-in.png), [bill cuối TEST](../artifacts/desktop-final-20261208/browser/printable-final-receipt-TEST.png), [Build bàn giao](../artifacts/desktop-final-20261208/browser/desktop-final-laptop-ordered-build-vehicle.png), [Messages Admin](../artifacts/desktop-final-20261208/browser/desktop-final-laptop-admin-messages.png), [khách đọc lại sau reload](../artifacts/desktop-final-20261208/browser/desktop-final-laptop-customer-reply-after-reload.png).
- [Recording xuyên suốt78 giây — bằng chứng08/12](../artifacts/desktop-final-20261208/browser/desktop-final-laptop.webm). Không relabel clip này thành lượt chạy mới09/12.

## Sửa lỗi và phạm vi thật/TEST

Không phát hiện regression chức năng mới từ đối chiếu hiện tại; chưa có lý do sửa lại source đã đạt. Các sửa ở bước08/12 gồm self-profile tên/số điện thoại, giữ draft khi lỗi và Admin retained order không bị khóa vì GET nền. Những sửa này được giữ nguyên và có log/browser regression riêng.

**Không còn blocker trong phạm vi hành trình desktop TEST đã kiểm chứng.** Thay đổi lượt09/12 chỉ gồm test Garage, script kiểm tra freshness, logs/media và báo cáo này; không sửa application code. API5000/MongoDB thử đã đóng, `owned-runs` rỗng; Vite5173 được giữ chạy. Dữ liệu test được dọn sau lượt thử, không phải các bản ghi còn tồn tại trên backend/catalog thật.

React/Vite, Express/auth/API và MongoDB local trong các lượt nghiệm thu là thật. Account, SKU, build, đơn và hội thoại là dữ liệu thử riêng; tiền/giao dịch là TEST provider. Shop DTH WORK SHOP, địa chỉ1159 Phạm Văn Bạch, Gò Vấp, giờ8h30–19h30 và mức cọc50% tiền hàng là cấu hình chủ dự án đã xác nhận. Công lắp được báo tại shop và khách chấp thuận. Không có bank live, hóa đơn thuế, email/SMS bên ngoài hoặc lắp đặt vật lý thật được chứng nhận bằng test.

## Tự chạy lại

Tại application root, khởi động API dữ liệu riêng:

```powershell
node tools/run-desktop-test-api.mjs --payments
```

Tái sử dụng Vite API đúng workspace. Nếu chưa chạy:

```powershell
$env:VITE_STORE_MODE = 'api'
npm run dev --workspace frontend
```

Mở `http://127.0.0.1:5173`. Dùng hai tài khoản test riêng; đăng ký qua UI, cấp Admin cho tài khoản `@dth.test` đã đăng ký bằng `grant-admin email-admin@dth.test` trong terminal launcher rồi đăng nhập lại. Không ghi mật khẩu vào tài liệu. Launcher không đọc `.env` hoặc dùng Atlas; database tạm bị dọn khi dừng.

Demo ngắn: Profile lưu → Garage chọn/lưu/default xe → Build thêm part và Save → Account/Saved builds refresh/Continue/chỉnh/Save changes → Add Build to Bag/Checkout → Orders tạo cọc → operator `test-transfer REFERENCE AMOUNT` đúng hướng dẫn backend → Admin tra mã/check-in/đề xuất công lắp → khách chấp thuận → thực hiện/hoàn thành/thu còn lại → bill/bàn giao/Build của đơn → Messages khách gửi/Admin Search/Waiting trả lời/Active → refresh hai phía. Chi tiết và ảnh từng mốc ở [hướng dẫn08/12](DTH_DESKTOP_FINAL_ACCEPTANCE_20261208.md).

Mobile ngoài phạm vi. Cinematic/shader/parallax/animation và nâng thẩm mỹ 3D chủ động hoãn; không coi chúng là blocker chức năng. Không đổi dữ liệu hiện có, credentials, Atlas, AI recovery, GLB hoặc published pointers; không commit/push/deploy.
