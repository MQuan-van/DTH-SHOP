# DTH Step 25.1 · Release Candidate & Deployment Readiness

**16/11/2026, giờ Việt Nam.** Bản build cùng origin đủ điều kiện kiểm thử nội bộ trên PC. Kiểm tra release trên môi trường riêng và kiểm tra sẵn sàng public là hai cổng độc lập.

**Phạm vi hiện hành từ 06/12/2026:** các bước phát triển/nghiệm thu tiếp theo chỉ dành cho desktop và laptop, theo [checklist hiện hành](DTH_DESKTOP_LAPTOP_ACCEPTANCE.md) và `frontend/PRODUCT.md`. Các kết quả mobile bên dưới là lịch sử của mốc này, không phải yêu cầu cho công việc tiếp theo.

## Checkout

| Mục | Giá trị |
| --- | --- |
| Git root | E:/Greenwich/Final-Project_GRE/DTH-SHOP |
| Application root | E:/Greenwich/Final-Project_GRE/DTH-SHOP/DTH-3D-Commerce |
| Branch | feat/story-shop-ultra-pc-20261026 |
| HEAD khi bắt đầu | 12df868762baf7a63bbee2fe5c160c5da060ea93 |
| Phạm vi nghiệm thu | Worktree có nhiều thay đổi hiện hữu ngoài Step 25.1, bao gồm các milestone 23–25 đang phát triển |

Đã đọc AGENTS.md, README và code của những entry point được chạy. Worktree vẫn ở cùng branch và HEAD, với các thay đổi hiện hữu và patch Step 25.1 chưa commit. Bằng chứng Step 25.0A/25.0B trước đây dùng để xác định phạm vi kiểm tra. Kết quả bên dưới đến từ worktree hiện tại.

| Milestone | Trạng thái |
| --- | --- |
| Step 25.0A · hành trình khách hàng | **IMPLEMENTED / VERIFIED** · Chạy lại runner trên Vite production artifact do Express phục vụ và MongoDB riêng. |
| Step 25.0B · source và web candidates | **IMPLEMENTED / VERIFIED** · Suite preflight chạy lại, source và candidate có bytes/SHA-256. **NOT VERIFIED** đối với việc render lại source/candidate trong Step 25.1. Candidate vẫn chờ duyệt. |
| Saved Builds, Product-to-Build và Build-to-Commerce | **IMPLEMENTED / VERIFIED** · Qua Chrome, API và MongoDB riêng. Gồm owner, revision, catalog review, transfer, quote và checkout mô phỏng. |
| Mounting/replacement | **IMPLEMENTED / VERIFIED** · Contract, calibration và lifecycle qua source/synthetic tests. **BLOCKED** đối với replacement thật. |

## Chạy trên Windows CMD

Mở terminal ở application root. Trên máy staging hoặc checkout mới, dùng Node 22.12+ trong nhánh 22.x hoặc Node 24.x. Checkout cần Git LFS nếu clone từ Git. LFS chỉ khôi phục object đã được đưa lên remote. Các asset chỉ có trong worktree hoặc thư mục runtime cần quy trình chuyển riêng có duyệt.

~~~cmd
cd /d E:\Greenwich\Final-Project_GRE\DTH-SHOP\DTH-3D-Commerce
git lfs pull
npm ci --include=dev
set "VITE_STORE_MODE=api"
set "VITE_SHOP_API_URL=/api/shop"
npm run build
npm run start
~~~

Trên worktree đang làm việc, các dependencies hiện có đã khớp phiên bản trực tiếp trong lockfile. Có thể dùng lại thay cho bước cài nếu Doctor xác nhận. Trước khi chạy backend, cấu hình database dự định sử dụng trong env hiện có. Luồng startup ứng dụng có thể khởi tạo index và AI Asset Studio. Với Atlas dùng chung, chỉ chạy startup thường khi đã đồng ý cho backend làm việc trên database đó.

Express tìm frontend/dist tương đối với module backend. Dùng [web local](http://127.0.0.1:5000/) theo PORT/HOST mặc định, hoặc đúng địa chỉ đã cấu hình. Dev vẫn dùng hai lệnh npm run dev:api và npm run dev. Express phục vụ bản build mà không cần mở Vite dev hoặc Vite preview.

## Doctor và release check

~~~cmd
npm run doctor
npm run doctor -- --offline
npm run release:check
npm run release:assets -- --build
npm run release:assets -- --live --build
~~~

- **Doctor** kiểm tra Node/npm, dependencies trực tiếp theo lockfile, cấu hình runtime, frontend env, index build, asset và API liveness. Phần MongoDB dùng đúng config và driver của ứng dụng, chỉ connect/ping. Probe driver có timeout nội bộ và trần 18 giây cho tiến trình con. Health HTTP loopback có timeout 3 giây. Doctor không khởi động Express, không init indexes và không gọi Meshy. --offline bỏ qua ping MongoDB, vẫn kiểm tra HTTP loopback và file local.
- **Startup diagnostics** phân biệt DNS SRV/TXT, DNS hostname, TCP, TLS/chứng chỉ, xác thực và server selection theo lỗi driver quan sát được. Một TLS alert chỉ xác nhận lỗi ở bước handshake. Khi API liveness FAIL nhưng ping PASS, kiểm tra trạng thái tiến trình backend và cổng bind trước. Một lần ping PASS không xác nhận sự cố TLS chập chờn đã hết.
- **Release check** chạy bộ Premium source regression, nhóm test checkout/Saved Builds/assembly/AI assets, build Vite với api và /api/shop, đối chiếu SHA công khai nguồn/dist, rồi bật Step 25.0A trên MongoDB con riêng. Dùng file dữ liệu tạm, cổng loopback động và DB không liên quan đến Atlas. Cổng runtime/site public phải chạy Doctor, --live --build và smoke trên host dự định.
- **Inventory** mặc định kiểm tra cả binding AI runtime; --bundle chỉ kiểm tra bundle cô lập. --build kiểm tra file có mặt và trùng SHA trong dist. --live dùng đúng cổng backend, chỉ GET catalog từ loopback và thất bại nếu không xác minh được catalog. Dùng --json để lấy toàn bộ đường dẫn/tên tham chiếu đã làm sạch, byte, hash, trạng thái, nơi sử dụng và cách chuyển asset. Hãy dùng --silent khi redirect JSON từ npm.
- **Liveness** /api/shop/health dùng để kiểm tra HTTP process. Kiểm tra dữ liệu readiness bằng ping và GET catalog/vehicles thật. Một response liveness không đại diện cho trạng thái DB.

Để chạy thêm Chrome/GLB và HTTPS production-like, dùng mongod.exe đã cài, một module Playwright và Chrome/Chromium có sẵn. Nếu MongoDB khác vị trí mặc định 8.2, đặt DTH_MONGOD_TEST_EXECUTABLE bằng đường dẫn tuyệt đối. Khi yêu cầu một lane mà prerequisite thiếu, lệnh thoát lỗi.

~~~cmd
set "DTH_PLAYWRIGHT_MODULE=C:\path\to\playwright"
set "DTH_CHROMIUM_EXECUTABLE=C:\Program Files\Google\Chrome\Application\chrome.exe"
set "DTH_RELEASE_CERT_DIR=%TEMP%\dth-25-1-cert-%RANDOM%-%RANDOM%"
mkdir "%DTH_RELEASE_CERT_DIR%"
openssl req -x509 -newkey rsa:2048 -nodes -sha256 -days 1 -subj "/CN=127.0.0.1" -addext "subjectAltName=IP:127.0.0.1" -keyout "%DTH_RELEASE_CERT_DIR%\fixture-key.pem" -out "%DTH_RELEASE_CERT_DIR%\fixture-cert.pem"
set "DTH_RELEASE_HTTPS_CERT=%DTH_RELEASE_CERT_DIR%\fixture-cert.pem"
set "DTH_RELEASE_HTTPS_KEY=%DTH_RELEASE_CERT_DIR%\fixture-key.pem"
npm run release:check -- --browser --https
~~~

OpenSSL ở đây là một cách tạo cert fixture. Lần nghiệm thu trên PC tạo cert có IP SAN bằng Windows .NET và truyền cert làm CA riêng cho HTTPS client kiểm thử. Chứng chỉ và key fixture được dọn sau lượt test. Không sử dụng fixture key/cert trên hosting. Ảnh runner mặc định ghi vào test-results/step25-1-journey; có thể đặt DTH_CUSTOMER_JOURNEY250A_SCREENSHOTS để đổi thư mục.

## Inventory

| Nhóm | Kết quả trên PC | Cách phát hành |
| --- | --- | --- |
| A · GLB phụ tùng | 25 file local. Gồm 20 mẫu catalog và 5 AI product GLB đã ở public. Lượt cuối đọc 24 SKU active từ API. Tham chiếu asset của các SKU này được kiểm tra, và các file public chưa có tham chiếu vẫn hiển thị riêng trong inventory. | Hydrate LFS và chuyển các file đã duyệt trong frontend/public cùng release. |
| B · Xe nền | V2 và V3 stock local có mặt. V1 chưa có bundled asset và chưa thấy published slot local. | Bundled stock theo dist. Published override dùng volume runtime riêng và cần xác minh từng đời xe. |
| C · Ảnh/thumbnail | 80 entry assets hỗ trợ, gồm fallback, thumbnail, stills, branding và Story. | Copy qua Vite public; dữ liệu riêng trong inbox dùng volume private. |
| D · Decoder | 6 entry public Draco/Basis/license. Decoder Meshopt dùng trong các module Vite build. | Giữ public decoder files và các chunk JS build cùng phiên bản. |
| E · AI runtime | 10 GLB bên ngoài app root ở lượt kiểm kê cuối. PC đang dùng thư mục ổ đĩa Windows. Runtime override cần volume bền vững. | Chuyển chọn lọc state và bytes đã duyệt, xác minh SHA, giữ inbox/output độc lập ngoài thư mục public. |
| F · Candidate | 4 file Step 25.0B gồm v1/v2 và 2 JSON. | Giữ ở assets/web-candidates cho review. Không đưa vào dist. |

Tổng 127 entry. Đã đối chiếu SHA-256 của 113 file public với bản trong dist.

- NVX V2 stock · 129.837.080 bytes · SHA-256 57040fe8e411c8f4338ddd2672d3842f0cfb01d863ba04bd02f252031e74cadc. NVX V3 stock · 56.563.680 bytes · SHA-256 ac4f05734647df3f514fdf6c5753e3f0087ca062ce414666513c5bf93898ca99.
- Ohlins TTX · 43.225.496 bytes · SHA-256 79d2b2bdf8824a775e5cc8adffce313e2a687fb864fcef540c09eb084d536e98. Test browser dùng đúng GLB này và poster tương ứng.
- **FAIL · published slot NVX V3.** Local state trỏ tới 40762c2a-50bd-4514-a523-1ff523c9a9f0.glb, 38.197.048 bytes, SHA-256 d10bf8d005a9a648135e1b7a3cc2a2a2d3fcd7ed9da6102de98a3ae143acd0f0. Byte trùng với GLB X1R GTR của Studio. Build ưu tiên published path nếu manifest cung cấp. Người dùng cần duyệt gỡ/chỉnh binding hoặc xác nhận stage demo chỉ dùng stock. Không sửa state publish trong Step 25.1.
- **Cần review · published slot NVX V2.** Override runtime 88.456.412 bytes, SHA-256 f005f3e8ed2e2878fca13f4e1b1e9a837037bfde445d39e771307a4d4f63a381. Browser release dùng **stock V2** trong môi trường tách biệt; phải kiểm tra đúng override nếu đưa vào hosting.
- File nguồn 128,35 MiB · 134.582.844 bytes · SHA-256 6c2347b1704a18ff279c45025a71f75797656dddcbb4d77b7d0649baddc750e9. Nguồn private, vượt ngân sách viewer Shop theo Step 25.0B. Candidate v1 91,88 MiB vẫn vượt. Candidate v2 48,05 MiB đã qua preflight Step 25.0B và có SHA-256 5057a960144a26a85a79ed69fe55c4bf5c0534e45f3936ea4e8bba2d6b58e24b. Trạng thái hiện tại vẫn cần review/publish.
- Có một cặp GLB/WebP cùng ID 757e9e8c trong public chưa được track ở checkout đầu lượt. Xác minh bản đã duyệt và đưa vào artifact dự kiến nếu SKU cần nó. Không dựa vào URL trong DB để suy ra file đã có trên server.

[Inventory đầy đủ đã làm sạch](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step25-1-release/asset-inventory.json>) · [Step 25.0B](DTH_STEP25_0B_WEB_READY_ASSETS.md)

## Mẫu cấu hình hosting

Chưa thấy nền tảng hosting đã được duyệt cho release này. Cần một môi trường chạy Node lâu dài, cổng bind phù hợp, HTTPS public, MongoDB có đường kết nối từ host và vùng lưu bền vững nếu dùng AI assets. Bản demo ưu tiên một origin, Express phục vụ cả API và dist. Nếu dùng proxy TLS, cho phép SSE tới /api/shop/chat/events và giữ response streaming.

~~~dotenv
NODE_ENV=production
HOST=127.0.0.1
PORT=5000
SHOP_ORIGINS=https://demo.example.test
TRUST_PROXY=0
MONGO_URI=mongodb+srv://<user>:<password>@<cluster>/<database>
AI_ASSET_INBOX=/srv/dth-private/inbox
AI_ASSET_OUTPUT=/srv/dth-private/generated
MESHY_API_KEY=
MESHY_API_BASE=https://api.meshy.ai
~~~

- Chỉnh HOST theo kiến trúc host. 127.0.0.1 phù hợp reverse proxy trên cùng máy; nếu nền tảng yêu cầu 0.0.0.0, dùng mạng nội bộ/cổng mà nền tảng chỉ đưa ra sau HTTPS. Chỉ đặt TRUST_PROXY=1 với đúng một proxy tin cậy và không cho client truy cập vòng qua proxy.
- Đặt SHOP_ORIGINS bằng origin HTTPS chính xác, gồm scheme và port khi có, không có path hay dấu slash cuối. Credentials CORS chỉ cho origin trong allowlist. Route thay đổi trạng thái kiểm tra Origin và application/json; route yêu cầu đăng nhập kiểm tra CSRF. Cookie production Secure, HttpOnly, SameSite=Lax, Path=/; quyền Admin do API kiểm tra, gồm cả AI asset routes.
- Build với VITE_STORE_MODE=api và VITE_SHOP_API_URL=/api/shop. Mọi VITE_* là dữ liệu public. Chỉ cung cấp database URI và Meshy key ở runtime backend. Dùng tài khoản database đúng quyền cho demo và IP egress của chính host; thử ping từ host trước. Không dùng env production để ghi đè env PC/laptop.
- Nếu định dùng Meshy trong demo, cấp key riêng và mount inbox/output. Lưu state ở AI_ASSET_OUTPUT/.dth-ai-studio/state.json cùng GLB cần giữ. Chỉ một tiến trình có quyền ghi vào state đó. Nếu chỉ xem demo, có thể để key trống. Trước khi sao chép state, duyệt các binding; riêng slot V3 hiện phải xử lý. Export AI sản phẩm ghi frontend/public. Sau cập nhật Prepare for Shop, Express đã phục vụ ngay file export cuối cùng dưới models/ai-products và previews/ai-products. Giữ các file đã duyệt trong volume bền vững hoặc đưa vào bản build tiếp theo. Candidate riêng vẫn ở volume AI_ASSET_OUTPUT. [Luồng Prepare for Shop](DTH_STEP25_0B_WEB_READY_ASSETS.md#prepare-for-shop-trong-ai-asset-studio)

## Kết quả và bằng chứng

| Check | Kết quả | Bằng chứng |
| --- | --- | --- |
| Cài sạch theo lockfile và build | **PASS** | npm ci cài 237 package trong bản sao tạm chỉ có source/manifest/public. Index và 80 chunk cùng tên và SHA-256 với build ở worktree. |
| Unit/source | **PASS** | Premium 1.702 test; nhóm release tập trung 140 test. Có coverage trùng. |
| Express → dist từ working directory khác | **PASS** | Trang gốc, /login, /story, /products/ohlins, /account, /shop?mode=build và Admin deep link trả đúng app shell. API thiếu trả JSON 404. GLB/texture/decoder thiếu trả 404. TTX/V2 trả GLB range và decoder trả MIME WASM. |
| API/database integration | **PASS** | Express thật, private mongod và DB riêng. Catalog, quote, Saved Builds, order history, session và quyền owner chạy lại. |
| Browser với API/database riêng | **PASS** | Desktop/mobile Chrome. Product-to-Build, My Builds, revision conflict, Bag, giá lỗi, idempotency, Order History và expiry chạy qua bundle cùng origin. Story mở và refresh được khi trình duyệt chặn Google Fonts. |
| Browser với GLB thật | **PASS** | Chrome SwiftShader trên PC. TTX render, 404 hiển thị fallback và Retry render lại. NVX V2 stock render trong Build. Catalog lỗi hiện màn hình lỗi API. FPS/GPU phần cứng và override thật chưa đo. |
| Production-like HTTPS | **PASS** | Node HTTPS client xác thực cert fixture, Express NODE_ENV=production, private MongoDB. Login, cookie Secure/HttpOnly/SameSite, Origin, CSRF, Admin gate, logout. Browser cookie qua proxy HTTPS host thật **NOT RUN**. |
| Doctor · Atlas và liveness | **PASS** tại thời điểm đo | Driver connect/ping và API liveness thành công ở lượt cuối. Các lượt đầu chưa có API nghe cổng 5000. Doctor vẫn trả exit 1 vì asset V3. |
| Catalog/xe live và routing chỉ đọc | **PASS** | 24 SKU, 3 xe. Public manifest có override V2/V3. HEAD trang chính, Story, Product và Build trả HTML 200. File thiếu trả plain text 404 và API thiếu trả JSON 404. |
| Runtime published overrides | **FAIL** | Slot V3 khớp hash phụ tùng. Quyết định đưa override nào vào host đang **BLOCKED**. |
| Public deployment | **NOT RUN** | Chưa có host/domain đã duyệt. |
| Real Part Replacement | **BLOCKED** | Chưa có NVX Part-Ready đúng model, stock isolation được duyệt và calibration cho tổ hợp hash thật. |

[Release log](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step25-1-release/release-check.log>) · [Doctor log](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step25-1-release/doctor.log>) · [Build tái lập](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step25-1-release/build-reproducibility.txt>) · [Catalog/xe và routing chỉ đọc](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step25-1-release/live-readonly.json>)

[TTX qua Express](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step25-1-release/browser/00-release-real-ttx.png>) · [NVX V2 stock qua Express](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step25-1-release/browser/00-release-real-nvx-v2.png>) · [Story khi font ngoài bị chặn](<C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/step25-1-release/browser/00-release-story-font-blocked.png>)

## Trước khi public và rollback

1. Chọn host, HTTPS DNS/domain, IP egress và persistent volume nếu cần. Dùng artifact của checkout đã được duyệt, không copy toàn bộ worktree hay thư mục người dùng.
2. Xác nhận Doctor và hai lượt kiểm kê trên host, gồm npm run release:assets -- --live --build. Bật API staging sau khi kết nối MongoDB ổn định và dùng dữ liệu demo được phép. Duyệt slot V3, xác minh slot V2 nếu dùng override, rồi quyết định rõ có cần 3D V1 và candidate lốp trong phạm vi demo hay không.
3. Xác minh Chrome/Edge trên PC/laptop với HTTPS host thật, đăng nhập làm việc, luồng demo và asset lỗi. Đối chiếu data mong đợi, xác minh recovery nếu redeploy.
4. Lưu artifact backend + dist + bảng hash assets trước khi promote. Nếu lỗi, trỏ host về artifact đã nghiệm thu trước, giữ URI, database và volume asset. Với binding/SKU đã thay đổi, chỉ phục hồi đúng phiên bản đã duyệt qua quy trình Admin sau khi xem backup trạng thái. Tránh rollback schema hoặc ghi đè volume đang dùng khi chưa kiểm tra tương thích.
5. Blender cần GLB NVX V2 Part-Ready với stock phuộc sau tách độc lập, xe còn hiển thị khi toggle node, tọa độ/scale NVX thống nhất. Sau đó review stock node indices và calibration theo URL/hash của cả xe lẫn phụ tùng, rồi chạy attach/remove, restoration và kiểm thử thật trước khi mở gate. [Assembly contract](NVX_STEP23_4B0_ASSEMBLY_INTEGRATION.md)

## File Step 25.1

- [package.json](../package.json), [Doctor](../tools/doctor.mjs), [kiểm kê](../tools/release-assets.mjs), [release runner](../tools/release-check.mjs) thêm các lệnh kiểm tra.
- [release-config.mjs](../tools/lib/release-config.mjs), [probe-mongo.mjs](../tools/lib/probe-mongo.mjs), [verify-atlas-backend.mjs](../tools/verify-atlas-backend.mjs) dùng chung cách lấy cấu hình cho kiểm tra và lifecycle driver đọc.
- [app.mjs](../backend/commerce/app.mjs) phục vụ dist/deep link và trả 404 khi file tĩnh thiếu.
- [StoreApp.jsx](../frontend/src/shop/StoreApp.jsx) tải thẳng Story đang dùng. [Story23.jsx](../frontend/src/experience/commerce23/Story23.jsx) tải font riêng sau khi ứng dụng gắn route. Trước sửa, CSS của Story legacy kéo Google Fonts qua @import, khiến Vite báo lỗi preload CSS và Story trống khi font bị chặn. Lần sửa giữ font ưu tiên và fallback hiện có. [React stylesheet behavior](https://react.dev/reference/react-dom/components/link)
- [release-readiness251.test.mjs](../tests/release-readiness251.test.mjs), [release-build-smoke.mjs](../tests/lib/release-build-smoke.mjs), [customer-journey250a.mongo.test.mjs](../tests/customer-journey250a.mongo.test.mjs), [browser/customer-journey250a.mjs](../tests/browser/customer-journey250a.mjs) kiểm tra release và tái sử dụng fixture. Lượt chạy trung gian gặp MongoTopologyClosedError khi private mongod còn khởi động, nên mỗi lần chờ readiness dùng một driver client mới.

Step 25.1 giữ nguyên source GLB, Blender và state publish. Không ghi dữ liệu Atlas, triển khai host, đổi branch hay push remote.
