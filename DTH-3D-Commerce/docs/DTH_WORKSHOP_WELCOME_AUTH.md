# DTH Workshop — Welcome & Scroll Auth

## Luồng tích hợp

`main.jsx` → `AppLoaderGate` → `StoreApp` / `StoreProvider` → `AccessBoundary181` → `AccessScreen181` → `WorkshopShell`. Workshop dùng trạng thái `useStartupCovered()` của Loader hiện có. Welcome bắt đầu ở đường dẫn `/` khi chưa vào Workshop trong phiên tab và không có thông báo khôi phục phiên. Intro vẫn nhận input khi API đang kiểm tra phiên hoặc mất kết nối. Sau chuyển cảnh, Auth hiển thị trạng thái kiểm tra hoặc lỗi kết nối cùng nút thử lại. Deep link hoặc phiên hết hạn mở Auth trực tiếp. Hành động Enter đánh dấu phần giới thiệu đã xem bằng một cờ trình bày.

`AccessScreen181` giữ các field, validation, kiểm tra request cũ/identity epoch và callback xác thực đang dùng. `AccessBoundary181`, phép kiểm tra quyền và lựa chọn return path không đổi. Màn Workshop không tải GLB, không mount Support và không dùng ảnh reference làm nền.

## Bố cục và chuyển động

- Welcome đặt **DTH** và **WORKSHOP** ở đáy màn hình, là text HTML. DTH dùng **Manrope** của hệ thiết kế hiện tại với fallback hệ thống; WORKSHOP dùng **Instrument Serif Italic** từ [Google Fonts](https://github.com/google/fonts/tree/main/ofl/instrumentserif), tự lưu kèm OFL tại `frontend/public/fonts/workshop/`. Đây là lựa chọn cho DTH, không phải nhận diện font từ reference. Hai cỡ chữ được đo độc lập sau khi layout/font sẵn sàng và khi resize; fallback serif italic vẫn dùng được ngay.
- Một timeline GSAP có scope tại Workshop, nhận tiến độ 0–1. Cuộn lên đưa hai chữ từ dưới lên giữa trong khoảng 0–0,35, rồi tách DTH sang trái và WORKSHOP sang phải. Auth hiện dần trong khoảng 0,8–1. Cuộn xuống đảo tiến độ trước khi bàn giao vào Auth, kể cả khi một cử chỉ nhanh đã đưa đích tới cuối timeline. Resize cập nhật vị trí giữa tại tiến độ đang hiển thị. Enter hoàn tất từ tiến độ hiện tại. **Back to Welcome** chạy ngược cùng timeline và trả focus về Enter. Tín hiệu wheel dư được xử lý trước khi Auth nhận một cử chỉ mới. Trong Auth, cuộn ngoài form lên để chọn Sign in, xuống để chọn Create a new account. Form giữ cuộn tự nhiên. Field đang focus, mật khẩu đang nhập, submit, hộp thoại và thao tác zoom được bảo vệ khỏi đổi chế độ ngoài ý muốn.
- Auth có hai hàng chọn chế độ cạnh ảnh Yamaha NVX ở Sign in và poster Ohlins TTX trong Register. Cả hai dùng asset dự án. CSS chuyển ảnh bằng opacity và transform. Register hiển thị thêm ô xác nhận mật khẩu. Đổi bằng nút giữ email và xóa mật khẩu theo logic hiện có. Mobile đưa visual lên trên form và giữ cuộn tự nhiên khi chiều cao giảm.
- Form sử dụng `validateRegistration` chung. Lỗi email, mật khẩu và xác nhận hiển thị cạnh trường tương ứng, liên kết bằng `aria-describedby` và `aria-invalid`, rồi focus trường lỗi đầu tiên. Lỗi xác thực từ server giữ thông báo chung có focus. Lỗi tải mạng khi gửi có thông báo kết nối và cho phép thử lại. Lock đồng bộ cùng trạng thái busy bảo vệ thao tác gửi lặp. Form dùng `noValidate` để validation chung hiển thị trong giao diện.
- Một nền R3F chạy shader procedural qua cả hai màn, tách pointer khỏi điều hướng. Welcome dùng navy gần đen, cobalt và Hyper Blue. Field đổi chậm cả khi không có pointer, phản ứng cục bộ và giảm ảnh hưởng sau khi chuột dừng bên trong scene hoặc rời scene. Canvas demand mode giới hạn khoảng 30 lần cập nhật/giây, buffer tối đa khoảng 540.000 pixel, dừng invalidate khi không hiển thị. Tải phần dựng nền sau Loader. CSS xanh là fallback cho Welcome khi chunk/WebGL lỗi hoặc bật giảm chuyển động. Reduced motion không phát chuyển động chữ hoặc nền liên tục.

Hướng dẫn `frontend-design`, `ui-ux-pro-max`, `design-system` và `web-design-guidelines` được áp dụng cho phân cấp chữ, trạng thái active, contrast, bố cục hẹp, focus và touch targets. Các skill GSAP hướng dẫn scope, timeline, match media và cleanup; triển khai bằng `gsap.context` với GSAP 3.15 hiện có. Các skill Three.js / R3F / shader hướng dẫn một Canvas, giới hạn công việc trong mỗi frame và cleanup. Không thêm dependency.

## File

- `frontend/src/experience/access181/AccessScreen181.jsx`: tích hợp màn Workshop vào form đang chạy.
- `frontend/src/experience/workshop/`: shell, điều khiển gesture, canvas shader, visual và CSS.
- `frontend/public/fonts/workshop/`: Instrument Serif Italic và OFL.
- `tests/workshop-navigation.test.mjs`, `tests/browser/workshop-auth.mjs`: kiểm tra tiến độ, guard và luồng trên app với API fixture.

## Kiểm thử

Lượt hoàn thiện Welcome/Auth kiểm tra các viewport 1440 × 900, 1280 × 720, 390 × 844 và 390 × 465. Chrome xác nhận vòng quay lại Welcome, một listener wheel trong Workshop, dọn listener khi rời Auth, và shader dừng khi tab ẩn. Trường xác nhận nhận focus khi mật khẩu không khớp. Bộ regression đạt 131/131, frontend build thành công và hành trình qua Express/MongoDB cô lập đạt 5/5. Canvas, tải ảnh, các tình huống lỗi form và video được kiểm tra bằng browser fixture riêng. Điện thoại và trackpad vật lý chưa được đo.

### Kết quả nền trước lượt hoàn thiện

- **PASS — 149/149**: kiểm tra gesture, Loader, access, lỗi/return route, identity và saved Build.
- **PASS — frontend production build**: `npm run build --workspace frontend`. Backdrop được tách chunk để màn xác thực không chờ phần dựng shader.
- **PASS — Chrome với ứng dụng thật và API fixture**: một lần Loader bàn giao; shader WebGL2 thay đổi khi idle và khi rê/rời chuột; cuộn mở một phần và đảo lại; Auth đổi mode đúng chiều, giữ email và không đổi mode khi focus, nhập liệu, submit, cuộn trong form, mở hộp thoại hoặc zoom bằng phím bổ trợ. Kiểm tra còn bao gồm keyboard, lỗi xác thực, return tới Product/Build/Checkout, Back/Forward, resize, một canvas qua các pha, fallback khi tắt WebGL, và reduced motion.
- **PASS — layout**: 1440×900, 1366×768, 390×844 và mức zoom 200% của Chrome (viewport CSS 720×450). Tiêu đề nghỉ không bị cắt; các field và nút gửi tiếp cận được bằng bàn phím. Có ảnh Welcome nghỉ, tách chữ, Sign in, Register, mobile và video WebM quay tương tác.
- **Số đo**: ở Chrome WebGL2 dùng SwiftShader, backdrop 1440×900 dùng buffer 929×580 (538.820 pixel). Fixture shader ghi khoảng 30 lượt vẽ trong một giây. Đây là cadence của fixture, chưa phải FPS đo trên GPU vật lý.
- **NOT RUN — xác thực hoặc ghi dữ liệu trên backend/Atlas dùng chung.** Browser test dùng endpoint fixture, không gọi hoặc ghi vào Atlas.

Có thể chạy lại bằng `node tests/browser/workshop-auth.mjs --video` trong thư mục dự án. Để ghi ảnh/video, đặt `DTH_WORKSHOP_SCREENSHOTS` tới thư mục kết quả; nếu môi trường không có Playwright hoặc Chromium mặc định, trỏ `DTH_PLAYWRIGHT_MODULE`/ `DTH_CHROMIUM_EXECUTABLE` tới bản có sẵn. Script dùng Vite trên loopback, tắt proxy API và phục vụ dữ liệu xác thực giả lập ngay trong context kiểm thử.

**Lượt hoàn thiện ngày 21/11/2026**

Lỗi còn lại nằm ở cách trình bày validation. Ràng buộc native chặn submit bằng tooltip của trình duyệt, còn thông báo từ validator chung chưa gắn với ô email hoặc password. Form hiện hiển thị lỗi cạnh đúng trường và focus sau lần gửi. Khi đang nhập, focus được giữ ở trường hiện tại. Lỗi kết nối trong POST auth có thông báo để người dùng thử lại. Trình tự Welcome từ lần sửa trước được kiểm chứng lại và giữ nguyên.

- PASS 156/156 bài regression về entry, auth, Loader, navigation, backend startup và lifecycle script verification. Frontend production build đạt.
- PASS Chrome trên source hiện tại ở tám nhóm gesture, viewport, form, validation, fallback, offline, history và zoom. Viewport desktop 1440×900, laptop 1280×720, mobile 390×844 và chiều cao 465 khi mô phỏng bàn phím. Kiểm tra gồm thứ tự Tab, hiện/ẩn password, lỗi từng ô, giữ dữ liệu sau lỗi mạng và chống gửi lặp.
- PASS nền tiếp tục đổi màu khi idle 10,4 giây. Resize giữa chừng, cuộn ngược và Enter đều được kiểm tra. Qua ba lượt quay lại Welcome, số canvas, wheel listener, shader program và timer tối đa là một. Khi unmount, listener, effect và timer còn sống đều bằng không.
- PASS kiểm tra riêng viewport mobile 390×465 khi đã cuộn trang. Nền WebGL và CSS reduced-motion phủ đúng viewport. Mép ngang ở ảnh chụp toàn trang khi scrollY khác không là hiện tượng của ảnh ghép full-page. Ảnh viewport thực không có đường hở, độ rộng trang vẫn là 390.
- PASS 5/5 bài kiểm tra trong harness MongoDB riêng, gồm một bài Chrome dùng API Express thật. Register trả 201, logout trả 200, password sai trả 401, login đúng trả 200. Hai lần `requestSubmit()` trong cùng thao tác chỉ tạo một request register hoặc login hợp lệ. API `auth/me`, User/Session trong DB riêng, điều hướng Account và phiên sau reload đều được đối chiếu. Không có lỗi JavaScript chặn luồng.
- Kiểm tra browser UI dùng API fixture để điều khiển lỗi mạng và thời gian chờ. Kiểm tra auth thật dùng mongod riêng, database UUID, state tạm và cổng loopback tạm. Bộ test đóng browser, Vite, Express, mongoose và mongod sau khi chạy.
- Tại lúc kiểm tra môi trường ban đầu, cổng 5000 và 5173 đều trống. Script verification được rà lại bằng 14 bài lifecycle nằm trong bộ regression trên. Hash của state phục hồi, recovery candidate và 11 GLB trùng kết quả đã xác minh trước đó.

Các file thay đổi trong lượt này gồm `frontend/src/experience/access181/AccessScreen181.jsx`, `frontend/src/experience/workshop/workshop.css`, `tests/browser/workshop-auth.mjs`, `tests/browser/workshop-live-auth.mjs`, `tests/customer-journey250a.mongo.test.mjs` và báo cáo này.

Kết quả browser được lưu tại `C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/workshop-entry-complete-20261121/`. Video `workshop-loader-welcome-auth.webm` dài 16,4 giây ghi Loader, Welcome nghỉ, chữ lên giữa, tách ngang, Login và Register. Video dùng source DTH với API fixture, còn thư mục `live-api/` chứa bằng chứng auth qua Express/MongoDB thật.

Có thể chạy auth thật trong môi trường cô lập bằng cách đặt `DTH_CUSTOMER_JOURNEY250A_LOCAL_TEST=1`, `DTH_WORKSHOP_LIVE_AUTH=1`, `DTH_MONGOD_TEST_EXECUTABLE` tới mongod cục bộ và `DTH_WORKSHOP_SCREENSHOTS` tới thư mục kết quả, rồi chạy `node --test tests/customer-journey250a.mongo.test.mjs`. Các biến này chỉ áp dụng cho tiến trình thử.

Chưa đo trên điện thoại hoặc trackpad vật lý. MongoDB Atlas và các phiên tài khoản dùng chung chưa được nghiệm thu trong lượt này. File tham khảo `S.mp4` chưa tìm thấy trong workspace, Downloads, attachments và bộ gradient, nên thứ tự chuyển động được đối chiếu với các mốc người dùng mô tả. Phần render GLB trong kiểm thử auth được ghi NOT RUN.

**Nền Welcome Hyper Blue, ngày 21/11/2026**

Đã đối chiếu và tích hợp bộ `E:/DTH_Welcome_Gradient` cập nhật ngày 21/11 lúc 18:13. Shader mới có ba lớp màu `sheetA/B/C` cùng năm màu chính xác `#020617`, `#06113A`, `#0B1F6D`, `#1237CE`, `#2457FF`. Phần thân fragment shader được chuyển sang hàm GLSL của renderer R3F hiện có. CSS fallback dùng đúng tọa độ và màu trong bộ mã. Scrim Welcome tiếp tục dùng sắc navy để giữ chữ rõ.

Ref con trỏ trong `WorkshopBackdrop.jsx` cộng delta chuẩn hóa nhân 2,4 vào vector kéo, giới hạn mỗi trục ±0,45 và bỏ qua cú nhảy đầu tiên. `WelcomeGradient.jsx` nội suy pointer bằng `1 − exp(-dt × 4,5)` và làm vector kéo tiêu tán theo `exp(-dt × 2,4)` trong `useFrame`. Giống bộ mã, pointer amount còn tác động nhẹ khi chuột nằm trong scene, còn vector kéo dịu dần sau khi dừng. Khi rời scene, pointer amount cũng giảm về không. Thời gian tự loang hoạt động độc lập với con trỏ. Canvas được dùng chung với auth, đồng hồ/vector riêng của Welcome dừng khi bàn giao và tài nguyên chung được dọn khi unmount.

Build và 133/133 regression đạt sau khi tích hợp đúng bộ mới. Kết quả browser và video của bộ này nằm riêng trong `workshop-hyperblue-kit-20261121/` tại visualization root. Kiểm thử giao diện dùng API fixture cô lập và kiểm tra vector flow tiêu tán thay cho điều kiện amount của bản thử trước.

Chrome đã xác nhận idle hơn 10 giây, nền xanh kín desktop/mobile 390 px, reduced motion và fallback WebGL. Video mới ghi vector kéo giảm từ khoảng 0,354 xuống 0,000139 khi dừng bên trong Welcome, còn thời gian shader tiếp tục tăng. Các pha lên giữa, tách chữ, vào Auth, đảo chiều và cleanup được chạy lại với shader mới. Chỉ có một canvas và shader program hoạt động trong các vòng chuyển cảnh.
