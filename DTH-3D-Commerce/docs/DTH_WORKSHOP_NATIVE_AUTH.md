# DTH — Welcome / native auth scroll

Ngày kiểm tra: 29/11/2026 (Asia/Saigon). Phạm vi: Welcome, Sign in, Create a new account.

## Luồng thực tế và nguyên nhân

Ứng dụng hiện dùng `main.jsx` (React StrictMode) → `StoreApp` → `AccessBoundary181` → `AccessScreen181` → `WorkshopShell`. Không tạo route hoặc hệ auth mới.

Controller cũ trong `WorkshopShell.jsx` dùng `progress - deltaY / 380`, nên wheel xuống làm giảm tiến độ. Nó còn gọi `preventDefault`, dùng bộ đếm gesture riêng để đổi mode sau intro, và ẩn Welcome sau khi vào auth. Do đó không có một tọa độ cuộn tự nhiên để đi xuôi/ngược toàn luồng. Việc kiểm tra mật khẩu/dirty còn chặn đổi mode khi đang nhập.

Backdrop cũ có shader auth tông ấm và fade/pause theo phase. Bản này bỏ nhánh nền ấm và dùng cùng một LiquidEther/Canvas cho cả ba giai đoạn. Không đổi palette, force hoặc cấu hình idle đã chọn của Welcome.

Trong browser QA đã tìm và sửa thêm hai lỗi màn hình thấp: scene ghim cao khiến nút gửi Sign in ngoài viewport trước khi mode đổi; pseudo-element scrim cuộn khỏi vùng nhìn tạo một đường ngắt ngang. Auth hiện là vùng cuộn native khi nội dung cao hơn phần màn hình khả dụng; scrim là background của chính scrollport.

## Hành vi đã triển khai

- Một listener `scroll` passive đọc vị trí document; không có wheel/touch handler đổi stage hay `preventDefault`. Một GSAP timeline được seek theo cùng tọa độ cho intro xuôi/ngược; không có tween progress độc lập tiếp tục chạy khi dừng cuộn.
- Các anchor theo viewport: Welcome ở 0; Sign in sau đoạn intro; có khoảng giữ Sign in rồi mới blend sang Register. Dead band theo khoảng cách `.42`–`.58` ngăn rung mode tại ranh giới. Click nav/Enter/Back dùng `window.scrollTo` đến các anchor này.
- Chữ từ dưới lên giữa ở intro `0…0.35`, phóng lớn/tách hai bên tiếp theo, auth reveal ở `.80…1`. Welcome giữ trong DOM để chạy ngược; layer không hoạt động có `inert` và `aria-hidden`.
- Desktop: mode nav bên trái, một form active bên phải. Mobile: nav trước form. Bỏ visual xe/model khỏi cây render auth và bỏ import/CSS chỉ phục vụ visual đó; `WorkshopVisual.jsx` cũ không còn được import.
- Giữ email/password/confirmation trong bộ nhớ của component khi đổi mode hoặc quay về Welcome. Chỉ một keyed form được mount; confirmation không tồn tại khi Sign in active. Không lưu draft vào storage.
- Chỉ chuyển focus khi form/layer đang giữ focus sắp bị ẩn. Không autofocus input theo từng scroll. Handler auth, validation, lock gửi lặp, identity epoch và API hiện có được giữ nguyên.
- Viewport thấp/bàn phím: nội dung auth cuộn native, scroll chaining bình thường khi tới mép; tọa độ document vẫn là nguồn duy nhất chọn mode. Giữ anchor khi viewport co trong lúc input đang focus; theo dõi `visualViewport` cho chiều cao vùng auth. Không đo chiều cao từ một box đã bị kéo giãn.
- Một R3F Canvas dùng lại qua Welcome/auth, một scheduler 30 Hz hữu hạn, một pointer listener scoped. Không tạo renderer/RAF WebGL mới. System reduced motion và lỗi WebGL dùng CSS xanh; cleanup GSAP, observer, listener, timer và tài nguyên fluid được giữ.

## Các file chạm trong lượt này

| File | Thay đổi |
| --- | --- |
| `frontend/src/experience/access181/AccessScreen181.jsx` | Nav/form hai cột, bỏ visual, giữ draft, focus trước khi bỏ form |
| `frontend/src/experience/workshop/WorkshopShell.jsx` | Thay gesture controller bằng native scroll director, anchors, timeline đảo chiều, keyboard viewport |
| `frontend/src/experience/workshop/workshop-navigation.mjs` | Hình học/progress/anchor/hysteresis/resize thuần |
| `frontend/src/experience/workshop/workshop.css` | Bố cục responsive, scrollport auth, màu xanh, tương phản heading, scrim không đường nối |
| `frontend/src/experience/workshop/WorkshopBackdrop.jsx` | Một nền chung thay nhánh auth ấm |
| `frontend/src/experience/workshop/WelcomeGradient.jsx` | Underlay/scheduler chung không phụ thuộc mode |
| `frontend/src/experience/workshop/welcome-gradient.css` | Fallback xanh xuyên suốt |
| `frontend/src/experience/workshop/liquidEther/LiquidEther.jsx` | Fluid không pause/reset khi sang auth |
| `frontend/src/experience/workshop/liquid-ether-policy.mjs` | Policy nền chung |
| `frontend/src/experience/workshop/liquidEther/SOURCE.md` | Ghi rõ adaptation/lifecycle và giữ nguồn/license |
| `tests/workshop-navigation.test.mjs` | Regression progress/anchors/đảo chiều/hysteresis/resize |
| `tests/liquid-ether-policy.test.mjs` | Nền chung và idle policy |
| `tests/browser/workshop-native-flow.mjs` | Acceptance thực trên Chrome, fixtures cô lập, ảnh/video |
| `docs/DTH_WORKSHOP_NATIVE_AUTH.md` | Báo cáo này |

Không thêm dependency hoặc nâng version. Không sửa backend, dữ liệu/catalog, GLB, credentials hoặc production state trong lượt này. Không commit/push/reset.

## Kiểm thử và bằng chứng

`node --test tests/workshop-navigation.test.mjs tests/login181.test.mjs tests/liquid-ether-policy.test.mjs`: **78/78 PASS** (8 native navigation, 65 auth/legacy policy regression, 5 fluid policy). Đây là logic tests, không phải bằng chứng render.

`npm run build --workspace frontend`: **PASS** sau thay đổi cuối.

Browser acceptance dùng Chrome cài trên Windows, Playwright, SwiftShader và Vite cô lập trên cổng OS cấp. API là fixture bị chặn trong browser; không kết nối DB, không tạo tài khoản, không tải GLB và không gọi Meshy. Server/browser đóng trong `finally`.

Browser kết quả cuối cùng được ghi tại `results.json` trong thư mục bằng chứng bên dưới. Các ca đã kiểm tra: intro đi xuôi/ngược; click đúng anchor; chiều cao document ổn định giữa form; drafts giữ nguyên; chỉ form active nhận Tab; dừng ranh giới không tự đổi mode; Ctrl+wheel không bị capture; idle 10 giây; pointer đứng trong trang vẫn tự loang; cùng Canvas qua các giai đoạn; desktop 1440×900/1366×650; mobile giả lập 390×844; viewport keyboard proxy 390×500; cả hai nút submit tới được; không overflow ngang; reduced motion; WebGL unavailable; API offline; validation email/password/confirmation; show/hide password; gửi lặp chỉ một request fixture bị từ chối. Ảnh/video là ứng dụng React DTH thật với API cô lập.

Suite browser cuối: **PASS**, exit 0 cho desktop/responsive/fallback/validation/media. Đã xem ảnh desktop/mobile và xác nhận đường scrim ngang trên 390×500 đã hết. Counters qua cả luồng: tối đa 1 canvas / 1 pointer listener / 1 timer; 0 wheel listener; 0 draw vào canvas đã tách DOM; shader programs giữ 8. Pixel delta trung bình khi idle 10 giây / dừng pointer / ở auth: 46.33 / 35.43 / 6.43 (thang kênh 0–255, chỉ là bằng chứng hình ảnh còn thay đổi). Video cuối dài 36.8 giây, 1440×900, đã decode và play lại.

Giới hạn: **NOT RUN** trackpad vật lý, điện thoại/bàn phím OS thực và đăng nhập/đăng ký thành công với backend thật. Keyboard proxy chỉ là focus input rồi co viewport. Kiểm tra Ctrl+wheel dùng event có modifier, không chứng minh pinch zoom trên trackpad vật lý. SwiftShader không chứng minh FPS trên GPU người dùng. Không dùng fixture để tuyên bố auth production đã thành công.

Thư mục ảnh/video/kết quả máy dự án:

`C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/workshop-native-20261129/`

- `desktop-welcome.png`, `desktop-centered.png`, `desktop-split.png`, `desktop-sign-in.png`, `desktop-register.png`.
- `sign-in-390x844.png`, `register-390x844.png`, `sign-in-390x500.png`, `register-390x500.png`.
- `auth-reduced.png`, `auth-fallback.png`, `auth-api-offline.png`, `auth-registration-validation.png`, `auth-rejected-fixture.png`.
- `welcome-auth-native.webm`: thao tác xuống và ngược lên trên chính DTH; file được decode/play lại để kiểm tra.
- `results.json`: các assertion, pixel delta và counters thực tế. Các ảnh có tên `failure` là bằng chứng thử trước đó, không phải bản bàn giao cuối.
- `browser-qa.md`, `source-hashes.json`: môi trường/giới hạn kiểm thử và hash source được kiểm tra.

Chạy lại browser suite bằng `node tests/browser/workshop-native-flow.mjs`, cung cấp `DTH_PLAYWRIGHT_MODULE`, `DTH_CHROMIUM_EXECUTABLE`, `PLAYWRIGHT_BROWSERS_PATH` theo công cụ đã cài và `DTH_NATIVE_AUTH_EVIDENCE` là thư mục ảnh/video. Không cần chạy backend production.
