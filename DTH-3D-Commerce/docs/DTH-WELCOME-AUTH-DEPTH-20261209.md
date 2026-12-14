# Welcome/Auth — chiều sâu và chuyển form

Ngày09/12/2026. Bản sửa tiếp theo của preview hiện tại, **chưa tích hợp vào Welcome/Auth chính**. Phạm vi desktop/laptop1366×768 và1920×1080.

## Mở preview

<http://127.0.0.1:5173/welcome-auth-preview.html>

Tái sử dụng dev server5173 nếu đang chạy. Nếu chưa có:

```powershell
npm run dev --workspace frontend -- --host 127.0.0.1
```

Preview dùng API xác thực đang cấu hình của frontend. Nếu backend5000 không khả dụng, thông báo **Authentication API unavailable** là trạng thái thật; Welcome, chuyển mode và kiểm tra validation vẫn hoạt động. Không đổi sang mô phỏng thành công hoặc tự khởi động writer trên dữ liệu hiện có.

## Thay đổi

| Before | After | Why |
|---|---|---|
| Hai lựa chọn chủ yếu đổi màu | Chỉ lớp chữ chuyển: active scale1/x0/màu trắng; inactive scale0.95/x−10px/xám xanh,420ms giảm tốc | Có chiều sâu nhưng giữ nguyên hitbox, vị trí và khả năng click/keyboard |
| Diamond bên mục active | Vạch Hyper Blue38px; hover/focus inactive có vạch ngắn và chữ rõ hơn | Phân biệt trạng thái được chọn với dấu hiệu tương tác; hover không đổi mode |
| Khung viền kín, cắt hai góc | Backplate lệch9px ở trên/phải, mặt trước navy đặc với top edge/corner/đoạn side edge | Cấu trúc hai lớp và viền hở; lớp trang trí không nhận pointer hoặc clip focus |
| Input viền bốn phía | Surface chìm với cạnh dưới, focus/autofill riêng, hit area hiện/ẩn mật khẩu48px | Giảm hộp lồng hộp và giữ dữ liệu dễ đọc |
| Submit outlined navy | Bề mặt cobalt, radius24→12 khi tương tác, giữ các mũi tên/nhãn/vòng lan Uiverse | CTA là điểm nhấn trong form; component và credit MIT gốc không đổi |
| Nội dung keyed form biến mất ngay | Hình ảnh DOM không tương tác của nội dung cũ mờ/dịch8px trong180ms; nội dung mới vào sau60ms trong360ms | Tổng420ms, khung chung liên tục, chỉ một form thật nhận focus/submit |
| Chiều cao thay đổi đột ngột | Animate từ chiều cao đang hiển thị tới nội dung mới trong420ms; thao tác mới retarget, không xếp hàng | Chuyển qua lại giữa chừng vẫn liên tục |
| Xóa lỗi khi gõ làm email đang focus dịch xuống13.296875px | Giữ min-height hiện tại trước khi React xóa lỗi; giải phóng khi đổi mode/rời Auth/unmount | Lỗi thực tế đã tái hiện và sửa; kiểm tra lại dịch chuyển0px ở cả hai viewport |

Độ đậm chữ được giữ cố định600 giữa các mode để không làm thay đổi wrap/hitbox. Lớp tối sau nhãn có mask tan về alpha0 tại toàn bộ mép. Không dùng blur khi dừng, không nghiêng/xoay hoặc di chuyển input theo con trỏ.

Khung vẫn theo nội dung: Sign in ngắn hơn Create account. Khoảng trống giữ tạm khi đang sửa lỗi là một sàn chiều cao chống dịch input, không phải min-height500px cố định trước đây. Khi đổi mode, sàn được bỏ trước khi đo chiều cao tự nhiên mới.

## Một nguồn trạng thái; không đổi nghiệp vụ

`useWelcomeAuthProgress` và thứ tự Welcome → Sign in → Create account giữ nguyên: quãng scroll+28%, follower120ms/epsilon3px, phân loại wheel gesture280ms. Không thêm controller scroll hoặc tween smooth-scroll thứ hai.

Left active state, tiêu đề và form vẫn đọc cùng `mode` thật từ `AccessScreen181View`. Hook mới chỉ trình bày DOM/chiều cao sau khi mode đổi; không gọi API và không sửa mode. Click, scroll và Back to Welcome đi qua director cũ. Việc focus/input vẫn dừng quán tính còn lại; Help và reduced motion giữ input gate hiện có.

Để có outgoing visual mà không giữ form ẩn có thể submit, serializer tạo các DIV trang trí `aria-hidden` +`inert`, không có form/input/button/link, ID, name, value hoặc handler. Password luôn được che bằng số bullet cố định và **không đọc `.value`**, kể cả input đang ở chế độ hiện mật khẩu; password bắt buộc đang rỗng giữ hình ảnh rỗng qua `validity.valueMissing`. Chỉ giữ tối đa một visual tạm và dọn sau exit/unmount. Khi focus/pointer/input bắt đầu trong form mới, phần chuyển động còn lại được kết thúc ngay để việc nhập ổn định.

Không sửa API, validation, quy tắc mật khẩu12–128 ký tự, CSRF bootstrap, Enter submit, loading lock, guard request/identity, redirect, các giá trị đang nhập hoặc lưu mật khẩu vào storage/log. Không sửa shared `AuthSubmitButton` hay attribution của gharsh11032000. Không đổi gradient/shader, Studio hoặc giao diện live.

## Kiểm thử

```powershell
node --test tests/auth-depth-transition.test.mjs tests/welcome-auth-progress-preview.test.mjs tests/workshop-navigation.test.mjs tests/login181.test.mjs
node tests/browser/welcome-auth-depth-20261209.mjs
npm run build --workspace frontend
npm run build --workspace frontend -- --config vite.welcome-auth-preview.config.mjs --outDir ../artifacts/welcome-auth-depth-20261209/build
```

Lượt hồi quy chức năng gốc được chạy vào thư mục bằng chứng mới để giữ lại ảnh/report baseline:

```powershell
$env:DTH_WELCOME_PREVIEW_OUTPUT = 'E:/Greenwich/Final-Project_GRE/DTH-SHOP/DTH-3D-Commerce/artifacts/welcome-auth-depth-20261209/regression'
node tests/browser/welcome-auth-preview-20261209.mjs
Remove-Item Env:DTH_WELCOME_PREVIEW_OUTPUT
```

Đã đạt:

- **88/88 tests PASS**, gồm4 kiểm tra serializer/timing mới và84 kiểm tra controller/guard có sẵn.
- Build ứng dụng chính và build riêng preview **PASS**.
- **18/18 kiểm tra browser riêng cho bản chiều sâu PASS**,0 JavaScript exception. Hai kích thước đều xác nhận ma trận scale/translate/màu, hitbox không đổi, hover không đổi mode, Tab/Enter/Space, input đứng yên, common frame cùng identity, chiều cao trung gian, outgoing visual có opacity và được sanitize, đổi mode liên tiếp, focus/error, reduced motion và cửa sổ thấp.
- Lỗi dịch input sau xóa validation: **x=0/y=0px** sau sửa ở cả1366×768 và1920×1080.
- Manual source detector trên thư mục preview: **0 findings**; tách biệt với quan sát browser và không dùng để chứng nhận cảm giác cuộn.

Lượt hồi quy chức năng đã hoàn tất: **28/28 PASS**,0 failure/JavaScript exception. Tổng hai bộ browser là **46/46 PASS**. Đăng ký thật trả201, context mới đăng nhập trả200, cookie và `auth/me` xác nhận đúng tài khoản test, điều hướng tới returnTo hợp lệ. Các tình huống phản hồi chậm/mất mạng là transport fixture riêng, không phải mô phỏng thành công.

Hai runner đều thoát mã0 và đóng Chrome/API/Mongo test trong `finally`. [Report hồi quy mới](../artifacts/welcome-auth-depth-20261209/regression/browser-report.json) nằm trong thư mục riêng; ảnh và report baseline trước sửa được giữ lại. Không chứng nhận nội dung Account render hoàn tất từ ảnh sau redirect; chứng cứ thuộc phạm vi Auth là URL/phiên thật.

Video chuyển mode dài14.92 giây ở1366×768; đã giải mã và xem các khung Sign in, Create account rồi trở về Sign in. Không coi fps encode là benchmark render. Kiểm tra cuối: URL preview trảHTTP200; chỉ có frontend5173 đang lắng nghe, backend cấu hình5000 hiện tắt. Kết quả201/200 ở trên thuộc backend test cô lập, không phải xác nhận server5000 đang hoạt động.

Các script browser chỉ ghi vào tài khoản/DB test cô lập do `startDesktopTestApi({apiPort:0})` tạo. Request forwarding chỉ nằm trong browser test; không được đưa vào ứng dụng. API/Mongo test phải được đóng trong `finally`. Chưa chứng nhận trackpad vật lý, password manager/autofill UI của hệ điều hành, zoom từ browser toolbar hoặc render FPS. CSS autofill và autocomplete được giữ/kiểm tra ở mức source/attribute; không coi đó là bằng chứng popup autofill thực tế.

## Bằng chứng và tự duyệt

- [Sign in1366×768](../artifacts/welcome-auth-depth-20261209/1366x768-signin-active.png), [Create account](../artifacts/welcome-auth-depth-20261209/1366x768-register-active.png).
- [Sign in1920×1080](../artifacts/welcome-auth-depth-20261209/1920x1080-signin-active.png), [Create account](../artifacts/welcome-auth-depth-20261209/1920x1080-register-active.png).
- [Focus Sign in](../artifacts/welcome-auth-depth-20261209/1366x768-signin-focus.png), [focus Create account](../artifacts/welcome-auth-depth-20261209/1366x768-register-focus.png), [lỗi đăng ký](../artifacts/welcome-auth-depth-20261209/1366x768-register-error.png).
- [Video chuyển mode](../artifacts/welcome-auth-depth-20261209/depth-mode-interactions.webm), [report chiều sâu](../artifacts/welcome-auth-depth-20261209/browser-report.json).

Mở preview → Enter → hover/Tab tới mục chưa chọn → click hai mode qua lại, kể cả khi nội dung đang chuyển → focus và nhập → thử submit email rỗng rồi sửa lỗi → scroll trở lại Welcome. Đánh giá nổi/chìm và nhịp chuyển bằng tương tác/video, không chỉ ảnh tĩnh.

## File thay đổi trong lượt này

- `frontend/src/experience/welcomeAuthPreview/welcome-auth-preview.css`: trạng thái chữ, mask, hai mặt form, input và skin CTA scoped.
- `frontend/src/experience/welcomeAuthPreview/WelcomeAuthPreviewShell.jsx`: gọi hook mới; không đổi director.
- `frontend/src/experience/welcomeAuthPreview/useAuthDepthTransition.js`: chuyển tiếp form/frame, visual tạm đã sanitize, giữ ổn định khi gõ và cleanup.
- `frontend/src/experience/welcomeAuthPreview/authDepthTransition.logic.mjs`: thông số và quy tắc field visual.
- `tests/auth-depth-transition.test.mjs`, `tests/browser/welcome-auth-depth-20261209.mjs`.
- `tests/browser/welcome-auth-preview-20261209.mjs`: chỉ thêm output-directory override; mặc định cũ giữ nguyên. Bản script trước sửa được giữ trong artifact mới.
- Tài liệu này và `artifacts/welcome-auth-depth-20261209/`.
- `docs/DTH-WELCOME-AUTH-PREVIEW-20261209.md`: thêm liên kết tới bản sửa hiện tại, giữ nguyên kết quả lịch sử của bản trước.

Không tích hợp vào route chính, publish, commit/push hay deploy. Chờ người dùng duyệt preview.
