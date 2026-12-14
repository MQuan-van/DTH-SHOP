# DTH Step 24.3 — Private Garage

**Nghiệm thu ngày 2026-11-14.** Bản hiện hành triển khai trên `feat/story-shop-ultra-pc-20261026`, HEAD gốc `12df868`. Mã và ảnh kiểm thử của các bước cũ vẫn được lưu để đối chiếu.

- [Garage](http://127.0.0.1:5173/account) mở thẳng khu trưng bày xe. Địa chỉ `/account?view=vehicle` vẫn mở Garage.
- [Saved Builds](http://127.0.0.1:5173/account?view=vehicle#my-builds) mở danh sách cấu hình độc lập với khung xe. Orders và Profile dùng điều hướng cùng hàng. Địa chỉ `account=classic` vẫn mở giao diện cũ.
- [Đăng nhập](http://127.0.0.1:5173/login) mở cửa vào Private Garage. Phiên đã xác thực điều hướng bằng AccessBoundary181 theo quy tắc sẵn có.

## Audit và thiết kế

Hai bố cục được cân nhắc. **Thư viện cấu hình** đặt các bản lưu ở đầu rồi mở màn xe riêng. **Sân khấu xe** đưa hình dạng NVX và hành động chính lên đầu, sau đó đặt Saved Builds vào màn riêng. Chọn sân khấu xe vì người dùng từ My DTH cần nhận ra xe của mình và vào Build ngay, kể cả khi chưa lưu cấu hình nào.

Desktop dành phần rộng cho NVX, tên xe và nút Build nằm ở cột bên cạnh. Mobile đưa tên xe và nút Build lên trước sân khấu. Nút camera nằm bên dưới khung hình. Saved Vehicles dùng danh sách, còn Saved Builds đọc theo từng hàng gồm tên, phụ tùng, ước tính giá và hành động. Khi chỉ đổi xe để xem, Shopping Vehicle vẫn hiển thị lựa chọn mua sắm hiện tại.

| Trước | Sau | Vì sao |
| --- | --- | --- |
| Desktop 1440 px có phần xe rộng khoảng 237 px, CTA vào Garage nổi hơn CTA Build | Góc trước bên hông rộng khoảng 440 px, nút Start a build cạnh tên xe | Nhìn được hai bánh và nhận ra hành động chính |
| Mobile 390 px phải cuộn qua sân khấu để thấy hành động Build | Nút Start a build ở gần 242 CSS px từ đầu viewport, trên model; nút camera nằm dưới model | Đọc và thao tác sớm, điều khiển nằm ngoài chủ thể |
| Saved Builds ở cuối trang xe, link cuộn qua thanh điều hướng | Saved Builds dùng URL cũ làm màn riêng, tiêu đề nhận focus và danh sách hiện cùng điều hướng | Tìm lại cấu hình nhanh và giữ lối quay về Garage |
| Login desktop đặt Email khoảng y=707 px với model welcome không khả dụng trong fixture | Email khoảng y=385 px, form đứng trước ảnh NVX thật khi đọc trên mobile | Bắt đầu nhập ngay cả khi ảnh không tải được |
| Vòng đầu có khung focus quanh tiêu đề khi vào màn và chữ tối trên CTA Saved Builds | Giữ focus điều hướng theo chương trình, bỏ viền trang trí trên tiêu đề Account, giữ viền ở điều khiển; CTA có chữ trắng. Login chỉ focus tiêu đề khi chọn Skip | Giảm nhiễu thị giác và giữ đường đi bằng bàn phím |

Token dùng chung cho hai bề mặt lấy Manrope, pearl `#f6f9fc` và ink `#162a3d` từ DTH One. Navy `#0c2435`, blue `#1855c6`, muted `#455d70` và line `#cbd8e3` tạo phân cấp. Nút chính cao ít nhất 48 px, cạnh dưới 3 px, mặt nút chuyển 1–2 px trong 140 ms trong cùng vùng bấm. Hiệu ứng ánh sáng giới hạn trong sân khấu. Mobile dùng ảnh NVX cắt gần sau form. Desktop chọn khung ảnh lớn hơn từ cùng hai bản WebP sẵn có.

## Skill evidence

| Skill | Quyết định áp dụng | File/component | Bằng chứng kiểm tra |
| --- | --- | --- | --- |
| UI/UX Pro Max | Chạy `--help` và các truy vấn riêng về visual, typography, authentication, điều hướng Saved Builds và React bằng Python có sẵn. Chọn danh sách dùng được bằng bàn phím, focus rõ và autofill. Giữ Manrope và màu DTH sau khi truy vấn đề xuất Liquid Glass và bộ màu vàng cho ngữ cảnh khác. | `Account23.jsx`, `SavedBuilds236.jsx`, `AccessScreen181.jsx` | Chrome kiểm tra trạng thái chọn, focus, autofill semantics, zoom và ba kích thước |
| Frontend Design | Chọn xe làm chủ thể, vị trí CTA thay đổi theo viewport, ảnh NVX thật cùng form trên desktop | `Account23.jsx`, `private-garage.css`, `private-garage-access.css` | Ảnh Before/After bên dưới |
| Design System | Dùng token thương hiệu và trạng thái nút chung cho Garage, Saved Builds và Login | `private-garage-controls.css` | Tương phản chữ trắng trên blue, kích thước vùng bấm, kiểm tra hover và focus |
| Emil Design Engineering | Đổi chế độ form ngay, tách mặt nút khỏi vùng bấm, chỉnh focus và thứ bậc thao tác ở vòng hai | `AccessScreen181.jsx`, `private-garage-controls.css`, `saved-builds236.css` | Bảng Trước/Sau, tọa độ Email ổn định giữa hai chế độ, Escape trả focus |
| GSAP React và GSAP Performance | Scope bằng `gsap.context()`, dùng hai `quickTo` cho một lớp phản chiếu, gom đọc tọa độ theo khung, tắt khi ẩn, ngoài viewport hoặc reduced motion | `useGarageReflection.js` | Kiểm tra trạng thái reduced motion, vòng đời trình duyệt, và phạm vi transform |
| 3DViz Pro Max, Three.js loaders/interaction/materials/performance | Tính fit theo bounds xe gốc, góc trước bên hông cố định khi đứng yên, dùng cùng renderer cho các xe. Bật xoay/zoom khi người dùng chọn khám phá | `AccountVehicleStage23.jsx`, `createAccountStage23.mjs`, `spatial23.logic.mjs` | Ảnh V2/V3 với GLB thật, test camera math, test một canvas và số lần vẽ khi nghỉ |
| Web Interface Guidelines, React Best Practices và Verification | Link thật cho điều hướng, nút thật cho thao tác, Escape trả focus, nhãn trường và lỗi rõ. Dùng khóa chủ sở hữu sẵn có và chạy fixture API độc lập | `Account23.jsx`, `SavedBuilds236.jsx`, `AccessScreen181.jsx`, kiểm thử browser | Đổi người dùng, hết phiên, lỗi tải, bàn phím, lịch sử và dirty draft. [Web Interface Guidelines](https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md) |

## File trong phạm vi

| Nhóm | File |
| --- | --- |
| Garage và Account | `frontend/src/experience/commerce23/Account23.jsx`, `private-garage.css`, `useGarageReflection.js` |
| Camera Garage | `frontend/src/experience/commerce23/AccountVehicleStage23.jsx`, `createAccountStage23.mjs`, `spatial23.logic.mjs` |
| Saved Builds và nút chung | `frontend/src/shop/account/member/SavedBuilds236.jsx`, `saved-builds236.css`, `frontend/src/shop/account/private-garage-controls.css` |
| Login | `frontend/src/experience/access181/AccessScreen181.jsx`, `private-garage-access.css` |
| Kiểm thử | `tests/spatial-commerce-23.test.mjs`, `tests/browser/private-garage243.mjs`, `tests/browser/saved-builds-garage236.mjs` |

AccessBoundary181, MemberArea, useGarage và các API Saved Builds vẫn là các điểm xử lý phiên và dữ liệu. Trình bày Saved Builds gọi các hàm đọc/sửa hiện có, kiểm tra revision và dùng URL Build cũ để nhận guard bản nháp. Checkout, catalog, GLB/Blender và dữ liệu Atlas nằm ngoài thay đổi này. Working tree ban đầu có các thay đổi từ trước. Toàn bộ bản cập nhật này hiện ở working tree.

## Kiểm thử và ảnh

- **PASS** `node tools/verify-premium24.mjs`. 1.694/1.694 kiểm thử. Lượt production build cuối bằng Vite 6.4.3 hoàn tất trong 7,21 giây.
- **PASS** 75/75 kiểm thử bổ sung cho Access, lưu và mở Saved Builds, cùng Build-to-Commerce. Một bài kiểm thử Saved Builds API cần loopback cho máy chủ in-memory. Sau khi cho phép loopback, lượt chạy đầy đủ đạt. Backend fixture không dùng Atlas.
- **PASS** `tests/browser/private-garage243.mjs` với Chrome và API giả lập ở 1440 × 900, 390 × 844, 2560 × 1440 và zoom trình duyệt 200% (720 × 450 CSS px), không tràn ngang. Đã kiểm tra sai mật khẩu, đăng nhập thành công về đúng trang, password toggle, mode đăng ký, focus lỗi, kết nối thất bại/retry, loading/empty, hết phiên và đăng nhập tài khoản khác.
- **PASS** Garage render GLB V3 tại ba viewport. Đổi sang V2 dùng cùng canvas với dữ liệu demo giữ NVX V3 làm Saved default và Shopping Vehicle. Khi GLB giả lập trả HTTP 503, nút Retry phục hồi model. Mẫu 24 khung trình duyệt sau khi V3 đứng yên ghi nhận thêm 0 lệnh vẽ ở mỗi viewport. Đây là kết quả đếm lệnh trong Chrome SwiftShader. Login không tạo canvas hoặc tải GLB.
- **PASS** Chrome 23.6 kiểm tra giá hiện hành, phụ tùng đã rời catalog, refresh lỗi, đổi tên/xóa có xung đột revision, focus và Garage classic. Luồng tích hợp xác nhận hủy mở Saved Build không ghi đè bản nháp và giỏ hàng.
- **NOT RUN** Nghiệm thu trên Atlas thật, hiệu năng FPS/GPU vật lý, thiết bị cảm ứng vật lý và kiểm tra toàn bộ khả năng truy cập với trình đọc màn hình. Model trong Garage là xe gốc theo asset được công bố; màn Saved Builds trình bày cấu hình bằng danh sách phụ tùng. Người dùng vẫn cần mở Build Studio để tiếp tục cấu hình.

Ảnh giữ cùng fixture và viewport cho từng cặp.

| Màn | 1440 × 900 | 390 × 844 | 2560 × 1440 |
| --- | --- | --- | --- |
| Garage | [Trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/garage243/garage243-before-garage-1440.png>) · [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/garage243/garage243-after-garage-1440.png>) | [Trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/garage243/garage243-before-garage-390.png>) · [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/garage243/garage243-after-garage-390.png>) | [Trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/garage243/garage243-before-garage-2560.png>) · [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/garage243/garage243-after-garage-2560.png>) |
| Saved Builds | [Trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/garage243/garage243-before-builds-1440.png>) · [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/garage243/garage243-after-builds-1440.png>) | [Trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/garage243/garage243-before-builds-390.png>) · [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/garage243/garage243-after-builds-390.png>) | [Trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/garage243/garage243-before-builds-2560.png>) · [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/garage243/garage243-after-builds-2560.png>) |
| Login | [Trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/garage243/garage243-before-login-1440.png>) · [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/garage243/garage243-after-login-1440.png>) | [Trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/garage243/garage243-before-login-390.png>) · [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/garage243/garage243-after-login-390.png>) | [Trước](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/garage243/garage243-before-login-2560.png>) · [Sau](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/garage243/garage243-after-login-2560.png>) |

[NVX V2](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/garage243/garage243-after-garage-v2.png>) · [Lỗi GLB và Retry](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/garage243/garage243-after-garage-model-fallback.png>) · [Garage zoom 200%](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/garage243/garage243-after-zoom200-garage.png>) · [Số đo và kết quả Chrome](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/garage243/garage243-after-metrics.json>).

Để chạy kiểm thử Chrome, đặt `DTH_GARAGE243_SCREENSHOTS` tới thư mục lưu ảnh và dùng `node tests/browser/private-garage243.mjs`. Có thể chỉ định Playwright/Chrome có sẵn bằng `DTH_PLAYWRIGHT_MODULE` và `DTH_CHROMIUM_EXECUTABLE`. Script tự chạy Vite riêng và chặn API bằng fixture. Khi bàn giao, Vite đang phục vụ mã mới ở 5173 và API 5000 đang tắt. Để đăng nhập bằng dữ liệu dự án, chạy `npm run dev --workspace backend` từ thư mục ứng dụng rồi mở Garage.

---

## Bằng chứng lịch sử của Access 24.3 — Machined Light

> Phần dưới lưu kết quả Machined Light trước khi chuyển sang Blue Hour 24.4. Private Garage ở đầu tài liệu là bản hiện hành.

Ngày nghiệm thu: 2026-11-05. Branch hiện có: `feat/story-shop-ultra-pc-20261026`.

## Thay đổi đã áp dụng

Trang đăng nhập thật qua AccessBoundary181 dùng presentation mới: nền pearl liền, chữ navy, nút xanh, hình khối logo DTH 3D và ánh sáng candy-blue phản ứng theo chuột. Form không nằm trong một card riêng. Giữ cả đăng ký, kiểm tra phiên, cấu hình preview và lỗi kết nối. Không thêm route đăng nhập hoặc endpoint mới.

Desktop dùng hình học logo hiện có (956 triangles), vật liệu satin/kim loại và cạnh navy trong một R3F Canvas. Camera cố định; góc phản ứng tổng cộng tối đa 3 độ. Một lượt ánh sáng đầu vào khoảng .78 giây; pointer làm scene thức dậy rồi nghỉ sau khi hội tụ. Không có vòng quay liên tục. CSS aura theo chuột có owner GSAP riêng.

Màn hình <=860 px, reduced motion hoặc Save Data dùng poster tĩnh có chiều sâu và gradient nhẹ; không mount Canvas hoặc tải chunk scene mới. Form không chờ WebGL. Suspense và visual-only error boundary bảo vệ khi chunk lỗi; scene có fallback và watchdog riêng. Lỗi visual không được sở hữu xác thực.

Ở desktop, form thực tế nằm khoảng 67–70% chiều rộng viewport sau khi cân lại với footprint logo. Đây là điều chỉnh so với ý tưởng 58% trong plan; đã kiểm tra bố cục thật ở 1440 và 1366 px. Chưa có nghiên cứu người dùng để gọi đây là phiên bản tối ưu cuối cùng.

Form bổ sung Caps Lock hint, reset trạng thái Show/Hide khi đổi login/register, tiêu đề tab theo mode và cách diễn đạt session-ended phù hợp với màn đăng nhập. Giữ native validation, autocomplete, paste và input name/type. Không thêm password recovery/social login/Remember me khi chưa có API.

Support chỉ hiện cho phiên API đã xác thực xong. Guest, auth-loading/error, preview/flow và login không có launcher/composer. Customer phải chủ động mở chat; open state và thread ràng buộc theo user, role, identity epoch và pathname. Đổi tài khoản/phiên/trang không tái dùng open state hoặc kết quả đến muộn. Giữ nguyên ChatThread, payload API và Inbox Admin.

## File thay đổi

Điểm tích hợp hiện có:

- `frontend/src/experience/access181/AccessScreen181.jsx`
- `frontend/src/experience/refinement232/Support232.jsx`

Module mới:

- `frontend/src/experience/access243/AccessSurface243.jsx`
- `frontend/src/experience/access243/access243.css`
- `frontend/src/experience/access243/access243.logic.mjs`
- `frontend/src/experience/access243/useAccessPolicy243.js`
- `frontend/src/experience/access243/MachinedScene243.jsx`
- `frontend/src/experience/access243/scene243.logic.mjs`
- `frontend/src/experience/access243/support243.logic.mjs`

Kiểm thử/tài liệu:

- `tests/access243.test.mjs`
- `tests/access243-scene.test.mjs`
- `tests/access243-support.test.mjs`
- `docs/DTH-LOGIN-REDESIGN-PLAN.md`
- `docs/DTH-ACCESS243-IMPLEMENTATION.md`

Backup trước khi sửa, được Git ignore:

- `test-results/access243/backups/AccessScreen181.before243.jsx`
- `test-results/access243/backups/support/Support232.jsx`

Không reset Git, không đổi branch, không commit/push. Không sửa Mount Calibration, source GLB, presentation Admin, backend, API payload xác thực, catalog/giá/stock/cart/checkout hay dữ liệu sản phẩm. Không seed/migration. Nghiệm thu có đăng nhập/đăng xuất tài khoản Admin có sẵn, tức sử dụng cơ chế tạo/thu hồi phiên bình thường; không tạo tài khoản mới, đổi role hoặc gửi tin nhắn.

## Logic và build

Lệnh đã chạy sau thay đổi cuối:

```powershell
node --test tests/access243.test.mjs tests/access243-scene.test.mjs tests/access243-support.test.mjs tests/login181.test.mjs tests/refinement-23-2.test.mjs tests/account.test.mjs tests/support.test.mjs tests/header26-live.test.mjs
npm.cmd run build --workspace frontend
```

- **167/167 tests đạt, 0 skip, 0 fail.** Có pure math/policy, guard Support, syntax JSX và source-contract assertions; không gọi chúng là browser tests.
- **Production build đạt**, Vite báo **6.84 giây**.
- Scene lazy chunk khoảng 350.90 kB / 114.87 kB gzip; các chunk Three/Fiber dùng từ dependency hiện có. Không nâng package. Phiên bản thực tế: React19.2.8, Fiber9.8.1, Three0.184.0, GSAP3.15.0.
- Auth submit và switchMode được đối chiếu với backup: validation, request lock, live/serial/identity-epoch checks và verified callback giữ nguyên. AccessBoundary181 và điều hướng theo role/return URL không bị sửa.

Log: `test-results/access243/tests.log`, `test-results/access243/build.log`.

## Kiểm tra trình duyệt thật

Trên ứng dụng tại `http://127.0.0.1:5173/login`, API hiện có ở 5000; không mở server trùng:

- Desktop1440×900: scene `ready`, một Canvas, document client/scroll width1440/1440, guest Support0. Mesh đã thực sự draw trước khi ready.
- Laptop1366×768: toàn bộ login form và disclosure trong viewport; submit54px; document cao768, không tràn ngang.
- Cửa sổ mặc định887×918: một scene, form389.67px, không tràn ngang.
- Mobile390×844: Canvas0, input16px, client/scroll width390/390, Support0. Đã lưu ảnh với ô nhập trống.
- Mobile360×640: client/scroll width345/345 khi có scrollbar; login submit nằm trong viewport. Register dài831px cuộn tự nhiên; Ctrl+End đưa submit vào vùng nhìn thấy.
- Show/Hide dùng dữ liệu UI giả; chuyển mode xóa password/confirm và giữ email quan sát trên màn hình. Đăng ký mismatch hiện lỗi trước request; không tạo tài khoản thử thật.
- Access help mở/đóng; Escape trả focus về nút trợ giúp.
- Pointer trên vùng visual làm counter tăng rồi scene ngủ. Pause đặt running=false, sleeping=true; counter332 giữ nguyên qua lần quan sát sau. Đây là bằng chứng dừng render, **không phải số đo FPS**.
- Đăng nhập Admin có sẵn qua form mới thành công, tới `/admin`; sau đó login scene0, Canvas0 ở Admin. Đã đăng xuất và để lại tab login với các ô trống để xem thiết kế.
- Không thấy lỗi console mới trong lần tải cuối; có cảnh báo dependency `THREE.Clock` deprecated từ bundle Three/Fiber. Không lọc console hoặc nâng dependency để che cảnh báo.

Ảnh/bằng chứng local, được Git ignore:

- `test-results/access243/desktop-final.png`
- `test-results/access243/mobile-final.png`
- `test-results/access243/browser-evidence.json`

Giới hạn chưa chứng minh:

- Chưa benchmark FPS, GPU hoặc bộ nhớ dài hạn. Không cam kết60fps trên mọi máy.
- Mobile là viewport trình duyệt desktop, chưa kiểm tra bàn phím trên điện thoại thật.
- Reduced motion/WebGL failure được kiểm tra bằng logic/source guards; chưa cưỡng bức các điều kiện này trong browser.
- Phím zoom ở browser kiểm thử không đổi viewport/DPR quan sát được; **chưa xác nhận zoom200%**.
- API network timing không được browser bridge cung cấp; guest launcher0 được đo trong DOM, điều kiện không gọi chat được kiểm tra ở logic/source. Không tuyên bố đã audit packet-level network.
- Không gửi chat thực hoặc nghiệm thu lại toàn bộ customer commerce flow. Không chạy các script account cũ có tạo/xóa tài khoản thật.

## Guidance đã áp dụng

Đã đọc frontend-design, UI/UX Pro Max, Web Interface Guidelines, Emil, GSAP React/timeline/performance, animation-performance, Three/R3F/loaders/materials/performance/lighting và3DViz phù hợp. Đã dùng phản biện độc lập, kiểm thử math/guards và ảnh render thật để sửa vật liệu/framing. Không gọi việc đọc SKILL.md là đã chạy audit script. Tra cứu Python của UI/UX skill không chạy được vì Python launcher WindowsApps bị chặn; không cài môi trường mới.

Nguồn checklist UI: [Web Interface Guidelines](https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md).

## Push/pull giữa PC và laptop

Working tree trước bước này đã có nhiều chỉnh sửa và file chưa tracked từ các bước trước. Module mới phụ thuộc baseline đó; chỉ copy thư mục access243 sang laptop có thể thiếu dependency nội bộ. Cần review và commit cả những phần baseline liên quan mà bạn muốn giữ. Không dùng `git add .`, reset hoặc force checkout để xử lý nhanh.

Trên máy đang có bản đầy đủ, từ thư mục dự án:

```powershell
git status --short
git diff -- frontend/src/experience/access181/AccessScreen181.jsx frontend/src/experience/refinement232/Support232.jsx
git add -- frontend/src/experience/access243 tests/access243.test.mjs tests/access243-scene.test.mjs tests/access243-support.test.mjs docs/DTH-ACCESS243-IMPLEMENTATION.md docs/DTH-LOGIN-REDESIGN-PLAN.md
git add -p -- frontend/src/experience/access181/AccessScreen181.jsx frontend/src/experience/refinement232/Support232.jsx
git diff --cached --stat
```

Hai file tích hợp đã có local edits trước bước này. Review hunk được stage và baseline/dependency chưa commit; không coi danh sách lệnh trên là một commit độc lập đã chắc chắn đủ. Sau khi đã stage đúng các thay đổi cần giữ và chạy build/test:

```powershell
git commit -m "Refine DTH access with Machined Light and authenticated support"
git push origin feat/story-shop-ultra-pc-20261026
```

Trên máy còn lại: kiểm tra `git status --short` trước. Nếu có local edits, commit/review chúng trước khi pull; không tự bỏ đi. Khi working tree phù hợp để cập nhật cùng branch:

```powershell
git fetch origin
git pull --ff-only origin feat/story-shop-ultra-pc-20261026
npm ci
```

`.env` và credential không đi qua Git. Hai máy dùng cùng Atlas/store config mới dùng chung tài khoản; giữ secret trong cấu hình local. GLB hiện có phải giữ nguyên.

Nếu chưa có server chạy, mở hai terminal ở thư mục dự án:

```powershell
# Terminal 1
npm run dev --workspace backend
# Terminal 2
npm run dev --workspace frontend
```

Nếu cổng5000/5173 đã có đúng instance dự án chạy thì sử dụng instance đó; không khởi động thêm. Xem giao diện tại `http://127.0.0.1:5173/login`; nếu đã đăng nhập ứng dụng sẽ điều hướng theo session như trước.

Rollback presentation cần so sánh hai backup với source hiện tại và áp patch nhỏ có review. Giữ module cũ nguyên vẹn không đồng nghĩa được phép chép đè toàn bộ file hoặc bỏ local edits mới.
